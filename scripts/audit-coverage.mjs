import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { digest, root } from './course-source.mjs'

const digits = value => String(value).padStart(2, '0')
const sectionId = /^\d+(?:\.\d+)+$/u
const compact = text => text.normalize('NFKC').replace(/\s+/gu, '')
const units = text => (text.normalize('NFKC').match(/[\p{L}\p{N}]/gu) ?? []).length
const equalTitle = (a, b) => a.normalize('NFC').trim() === b.normalize('NFC').trim()
const unique = values => [...new Set(values)]
const orderedNumbers = values => unique(values).sort((a, b) => a - b)
const ratio = (lesson, source, zero = 'NA_ZERO_SOURCE_OBSERVED') => ({
  lesson, source, ratio: source ? Number((lesson / source).toFixed(4)) : null,
  ...(source ? {} : { zero }),
})

function readCache(text, number, where) {
  const lines = text.split(/\r?\n/u)
  const title = new RegExp(`^# 第 ${number} 章 (.+)$`, 'u').exec(lines[0])?.[1]
  assert.ok(title, `${where}: unparseable chapter heading at line 1`)
  const pages = []
  const headings = []
  let page, pendingPage, pendingHeading, fence
  for (const [offset, line] of lines.entries()) {
    const at = `${where}:${offset + 1}`
    if (fence) {
      if (line === fence) fence = null
      else page.ocr.push(line)
      continue
    }
    if (pendingPage !== undefined) {
      const header = /^## PDF 第 (\d+) 页 · 印刷页 (\d+)$/u.exec(line)
      assert.ok(header && Number(header[1]) === pendingPage, `${at}: invalid PDF page heading or anchor`)
      page = { number: pendingPage, printed: Number(header[2]), ocr: [] }
      pages.push(page)
      pendingPage = undefined
      continue
    }
    if (pendingHeading !== undefined) {
      const header = /^(#{3,}) (\d+(?:\.\d+)+) (\S.*)$/u.exec(line)
      assert.ok(header && header[2] === pendingHeading, `${at}: invalid or mismatched section heading`)
      const [, level, id, escaped] = header
      assert.ok(id.startsWith(`${number}.`), `${at}: section ${id} belongs to another chapter`)
      headings.push({ id, title: escaped.replace(/\\([\\[\]])/gu, '$1'), page: page.number, level: level.length - 1 })
      pendingHeading = undefined
      continue
    }
    if (line.startsWith('<a id="pdf-')) {
      const match = /^<a id="pdf-(\d+)"><\/a>$/u.exec(line)
      assert.ok(match, `${at}: invalid PDF page anchor`)
      pendingPage = Number(match[1])
    } else if (line.startsWith('<a id="section-')) {
      const match = /^<a id="section-(\d+(?:\.\d+)+)"><\/a>$/u.exec(line)
      assert.ok(page && match, `${at}: invalid or misplaced section anchor`)
      pendingHeading = match[1]
    } else if (line.startsWith('```')) {
      assert.ok(page && /^`{3,}$/u.test(line) && !page.fenced, `${at}: invalid OCR fence`)
      fence = line
      page.fenced = true
    } else if (/^#+\s/u.test(line) && offset !== 0) {
      assert.fail(`${at}: unexpected heading without a recognized anchor`)
    }
  }
  assert.ok(!fence && pendingPage === undefined && pendingHeading === undefined,
    `${where}: unfinished heading or OCR fence`)
  assert.ok(pages.length, `${where}: no physical pages`)
  return { title, pages, headings }
}

function readTableIndex(text) {
  const tables = new Map()
  let page, active, waitingForBounds = false
  for (const [offset, line] of text.split(/\r?\n/u).entries()) {
    const at = `TABLES.md:${offset + 1}`
    if (/^## 物理页 /u.test(line)) {
      assert.ok(!waitingForBounds, `${at}: previous table bounds missing`)
      page = Number(/^## 物理页 (\d+)$/u.exec(line)?.[1])
      assert.ok(Number.isInteger(page), `${at}: malformed table index page`)
    } else if (/^### /u.test(line)) {
      assert.ok(page && !waitingForBounds, `${at}: misplaced table heading`)
      const numbered = /^### 表 (\d+-\d+) (\S.*)$/u.exec(line)
      if (numbered) {
        const [, id, title] = numbered
        assert.ok(!tables.has(id), `${at}: duplicate numbered table ${id}`)
        active = { id, title, regions: [] }
        tables.set(id, active)
      } else {
        assert.ok(line === '### （续表）' && active?.regions.at(-1)?.page === page - 1,
          `${at}: unparseable table or unmatched continuation`)
      }
      waitingForBounds = true
    } else if (waitingForBounds && line.startsWith('表区约为 ')) {
      const bounds = /x (\d+)–(\d+)、y (\d+)–(\d+) 像素/u.exec(line)
      assert.ok(bounds, `${at}: malformed OCR table bounds`)
      active.regions.push({ page, bounds: bounds.slice(1).map(Number) })
      waitingForBounds = false
    }
  }
  assert.ok(tables.size && !waitingForBounds, 'Table index empty or unfinished')
  return tables
}

function differences(expected, found) {
  const expectedSet = new Set(expected)
  const foundSet = new Set(found)
  const wanted = expected.filter(id => foundSet.has(id))
  const actual = found.filter(id => expectedSet.has(id))
  return {
    missing: expected.filter(id => !foundSet.has(id)),
    extra: unique(found.filter(id => !expectedSet.has(id))),
    duplicates: unique(found.filter((id, index) => found.indexOf(id) !== index)),
    commonOrderMatches: JSON.stringify(wanted) === JSON.stringify(actual),
  }
}

function findHeadingIssues(chapter, cache, lesson) {
  const runtime = chapter.sections.map(({ number: id, title, page, level }) => ({ id, title, page, level }))
  for (const { id, title, page, level } of runtime) {
    assert.ok(sectionId.test(id) && id.startsWith(`${chapter.number}.`) && typeof title === 'string'
      && units(title) && Number.isInteger(page) && page >= chapter.start && page <= chapter.end
      && Number.isInteger(level), `${chapter.id}: invalid manifest section ${id}`)
  }
  assert.equal(new Set(runtime.map(item => item.id)).size, runtime.length, `${chapter.id}: duplicate manifest IDs`)
  const runtimeIds = runtime.map(item => item.id)
  const cacheIds = cache.headings.map(item => item.id)
  const lessonIds = lesson?.sections.map(item => item.section) ?? []
  const byId = new Map(runtime.map(item => [item.id, item]))
  const titlePageOrLevel = cache.headings.flatMap(observed => {
    const expected = byId.get(observed.id)
    if (!expected || (equalTitle(observed.title, expected.title) && observed.page === expected.page &&
      observed.level === expected.level)) return []
    return [{ id: observed.id, manifest: expected, cache: observed }]
  })
  const openingPageNotCited = lesson?.sections.flatMap(({ section, pages }) => {
    const target = byId.get(section)
    return target && !pages.includes(target.page) ? [{ id: section, headingPage: target.page, citedPages: pages }] : []
  }) ?? []
  return {
    headings: {
      source: cache.headings, lessonIds,
      cacheVsManifest: differences(runtimeIds, cacheIds),
      lessonVsCache: differences(cacheIds, lessonIds),
      titlePageOrLevel,
      openingPageNotCited,
    },
    chapterTitleMismatch: equalTitle(chapter.title, cache.title) ? null : { manifest: chapter.title, cache: cache.title },
  }
}

const codeLine = /^(?:<\/?[A-Za-z_][\w.:-]*(?:\s[^<>]*)?\/?>|#include\s*[<"]|(?:public|private|protected|internal|package|import|def|function|class|interface|const|let|var)\s+[\w$]|(?:if|while|for|switch|catch)\s*\(|(?:return\s+\S.*|break|continue)\s*[;}]|(?:try|else|finally|default)\s*[:{]?\s*$|case\s*\S.*:\s*$|(?:[A-Za-z_$][\w$.]*\s+)?[A-Za-z_$][\w$.]*\s*=(?!=)\s*[^;\p{Script=Han}]+;|[\w$.]+\s*\([^;]*\)\s*;|SELECT\s+.+\s+FROM\s+\S|CREATE\s+TABLE\s+\S)/iu
const codeConnector = /^(?:[{}();]+\s*$|\/{1,2}\p{Script=Han}|\/\/|\/\*|\*\/)/u
const comparisons = /比较|对比|对照|差异|区别/u
const exampleCue = /例如|比如|譬如|举例|为例|例题|算例|示例|实例|假设|假定|自拟/u
const pitfallCue = /误区|误解|容易出错|常见错误|避免|切忌|不能只|不能把|不要把|误当|误以为|并不意味着/u
const equationId = /^\((\d+)[\u2010-\u2015\u2212-](\d+)\)$/u
const formula = /(?<![A-Za-z0-9])(?<left>[A-Za-z\p{Script=Greek}][A-Za-z0-9\p{Script=Greek}_.]*(?<args>\([^()\n]{1,28}\))?|[0-9]+(?:\.[0-9]+)?%?|\p{Script=Han}{2,12})\s*(?<relation>=(?!=)|≥|≤|≈|≠|>(?!=)|<(?!=))\s*(?<right>[\p{Script=Latin}\p{Script=Greek}0-9.()+−±%+*/^∑∫√∆△×÷_\- \t]+|[\p{Script=Han}]{2,12}\s*[+−±*/^×÷-]\s*[\p{L}\p{N}().+−±*/^×÷_\- \t]*)/gu

function formulaKeys(text) {
  const candidate = text.normalize('NFKC').replace(/−/gu, '-')
  if (codeLine.test(candidate.trim())) return []
  return [...candidate.matchAll(formula)].flatMap(({ groups: { left, args, relation, right } }) => {
    const value = right.trim().replace(/[.\-+*/^×÷]+$/u, '')
    if (!/[\p{L}\p{N}]/u.test(value)) return []
    // A bare assignment, identifier, or page number is not sufficient evidence of a formula.
    if (!(args || /[+±*/^∑∫√×÷]|(?<=\S)-(?=\S)|(?:log|exp|lim)\s*\(/u.test(right.trim()) ||
      (relation !== '=' && /\d/u.test(left + value)))) return []
    return [compact(left + relation + value)]
  })
}

function candidateCodeRuns(lines) {
  const runs = []
  let run = []
  for (const entry of [...lines, { text: '' }]) {
    const text = entry.text.normalize('NFKC').trim()
    if (codeLine.test(text) || (run.length && codeConnector.test(text))) {
      run.push({ ...entry, syntax: codeLine.test(text) })
    } else {
      if (run.filter(line => line.syntax).length >= 2) runs.push(run)
      run = []
    }
  }
  return runs
}

function collectMatches(index, keys, location) {
  for (const key of unique(keys)) {
    const places = index.get(key) ?? []
    places.push(location)
    index.set(key, places)
  }
}

function markerKeys(text, marker) {
  return text.split(/[。；！？!?]/u).filter(part => marker.test(part) && units(part) >= 6).map(compact)
}

function overview(index) {
  const entries = [...index.values()].flat()
  return {
    count: index.size,
    pages: orderedNumbers(entries.flatMap(entry => entry.pages ?? [])),
    sections: unique(entries.flatMap(entry => entry.section ? [entry.section] : [])),
  }
}

function sourceMetrics(chapter, cache, allPages, tables) {
  const tableRegions = new Map()
  for (const { regions } of tables) {
    for (const { page, bounds } of regions) {
      if (!tableRegions.has(page)) tableRegions.set(page, [])
      tableRegions.get(page).push(bounds)
    }
  }
  const formulas = new Map(), examples = new Map(), pitfalls = new Map(), numbered = new Map()
  const code = new Map(), tableFormulas = new Map()
  const perPage = []
  const headingKeys = new Set(cache.headings.map(({ id, title }) => compact(id + title)))
  for (const page of cache.pages) {
    const entry = allPages[page.number - 1]
    assert.ok(entry?.page === page.number && entry.owner === chapter.id && entry.label === String(page.printed),
      `${chapter.id}: page ${page.number} owner or printed label differs from manifest`)
    const raw = readFileSync(entry.path)
    assert.equal(digest(raw), entry.ocrSha256, `${chapter.id}: raw OCR digest mismatch on page ${page.number}`)
    const record = JSON.parse(raw)
    assert.ok(record.page === page.number && record.height > 0 && Array.isArray(record.lines),
      `${chapter.id}: invalid OCR metadata on page ${page.number}`)
    assert.deepEqual(record.lines.map(line => line.text), page.ocr,
      `${chapter.id}: Markdown OCR and original OCR differ on page ${page.number}`)
    const tableBoxes = tableRegions.get(page.number) ?? []
    const seenAtPosition = new Set()
    const body = record.lines.flatMap(({ text, box }, index) => {
      const [x, y] = [0, 1].map(axis => box.reduce((sum, point) => sum + point[axis], 0) / box.length)
      const key = compact(text)
      const position = `${Math.round(x)}:${Math.round(y)}:${key}`
      const isTableCell = tableBoxes.some(([left, right, top, bottom]) =>
        x >= left && x <= right && y >= top && y <= bottom)
      if (!key || seenAtPosition.has(position) || y < record.height * 0.07 ||
        /^(?:第\d+章|系统架构设计师教程\(第2版\)|\(?续表\)?)$/u.test(key) ||
        key === compact(`第${chapter.number}章${chapter.title}`) ||
        (page.number === chapter.start && key === compact(chapter.title)) ||
        /^图\d+[-–—]\d+/u.test(key) || /^表\d+[-–—]\d+/u.test(key) || headingKeys.has(key)) return []
      seenAtPosition.add(position)
      return [{ text, line: index + 1, isTableCell }]
    })
    const location = { pages: [page.number] }
    collectMatches(tableFormulas, body.filter(line => line.isTableCell).flatMap(line => formulaKeys(line.text)), location)
    const readingBody = body.filter(line => !line.isTableCell)
    const codeRuns = candidateCodeRuns(readingBody)
    const codeLines = new Set(codeRuns.flatMap(run => run.map(line => line.line)))
    for (const run of codeRuns) {
      const key = compact(run.filter(line => line.syntax).map(line => line.text).join('\n'))
      const places = code.get(key) ?? []
      places.push({ page: page.number, fromOcrLine: run[0].line, toOcrLine: run.at(-1).line })
      code.set(key, places)
    }
    const prose = readingBody.filter(line => !codeLines.has(line.line))
    const numberedHere = []
    for (const { text } of prose) {
      const number = equationId.exec(compact(text))
      if (number && Number(number[1]) === chapter.number) numberedHere.push(`${number[1]}-${number[2]}`)
    }
    for (const id of unique(numberedHere)) collectMatches(numbered, [id], location)
    collectMatches(formulas, prose.flatMap(({ text }) => formulaKeys(text)), location)
    const joined = prose.map(({ text }) => text).join('')
    collectMatches(examples, markerKeys(joined, exampleCue), location)
    collectMatches(pitfalls, markerKeys(joined, pitfallCue), location)
    const characters = prose.reduce((sum, { text }) =>
      equationId.test(compact(text)) ? sum : sum + units(text), 0)
    const charactersIncludingCode = characters + codeRuns.flat().reduce((sum, { text }) => sum + units(text), 0)
    perPage.push({ page: page.number, characters, charactersIncludingCode })
  }
  return {
    characters: perPage.reduce((sum, { characters }) => sum + characters, 0),
    charactersIncludingCode: perPage.reduce((sum, page) => sum + page.charactersIncludingCode, 0),
    perPage,
    indexedTables: tables.map(({ id, regions }) => ({ id, pages: regions.map(({ page }) => page) })),
    comparisonTitleTableIds: tables.filter(table => comparisons.test(table.title)).map(table => table.id),
    code: { count: code.size, occurrences: [...code.values()].flat() },
    formula: overview(formulas),
    tableFormula: overview(tableFormulas),
    equationEvidencePages: orderedNumbers([...overview(formulas).pages, ...overview(tableFormulas).pages, ...overview(numbered).pages]),
    numberedEquations: [...numbered].map(([id, locations]) => ({ id, pages: orderedNumbers(locations.flatMap(item => item.pages)) })),
    example: overview(examples),
    pitfall: overview(pitfalls),
  }
}

function lessonMetrics(lesson, chapter) {
  const texts = new Map()
  const exampleTexts = new Map(), pitfalls = new Map(), formulas = new Map()
  const code = new Map(), workedExamples = [], declaredFormulas = new Map(), tableFormulas = new Map()
  const citationsOutsideChapter = []
  const loc = (section, pages) => ({ section, pages })
  const validPages = (pages, where) => {
    assert.ok(Array.isArray(pages) && pages.length > 0 && pages.every(Number.isInteger), `${where}: invalid page references`)
    const invalid = pages.filter(page => page < chapter.start || page > chapter.end)
    if (invalid.length) citationsOutsideChapter.push({ where, pages: invalid })
  }
  const add = (text, location, where, mode = 'prose') => {
    assert.ok(typeof text === 'string' && units(text), `${where}: empty or invalid visible text`)
    const key = compact(text)
    if (mode !== 'code' && !texts.has(key)) texts.set(key, units(text))
    if (mode === 'code') collectMatches(code, [key], location)
    else {
      collectMatches(formulas, formulaKeys(text), location)
      collectMatches(exampleTexts, markerKeys(text, exampleCue), location)
      collectMatches(pitfalls, markerKeys(text, pitfallCue), location)
    }
    if (mode === 'formula') collectMatches(declaredFormulas, [key], location)
  }
  if (lesson) {
    add(lesson.lead, loc(undefined, []), `${chapter.id}.lead`)
    for (const item of lesson.sections) {
      const id = item.section
      assert.ok(typeof id === 'string' && sectionId.test(id), `${chapter.id}: invalid lesson section ID ${id}`)
      validPages(item.pages, id)
      add(item.explanation, loc(id, item.pages), `${id}.explanation`)
      add(item.application, loc(id, item.pages), `${id}.application`)
      if (item.workedExample !== undefined) {
        const { title, steps, pages, code: listing, trace, formula: expression } = item.workedExample
        assert.ok(Array.isArray(steps) && steps.length > 0, `${id}.workedExample: empty or invalid steps`)
        validPages(pages, `${id}.workedExample`)
        const location = loc(id, pages)
        workedExamples.push(location)
        add(title, location, `${id}.workedExample.title`)
        for (const [index, step] of steps.entries()) add(step, location, `${id}.workedExample.steps[${index}]`)
        if (trace !== undefined) add(trace, location, `${id}.workedExample.trace`)
        if (listing !== undefined) add(listing, location, `${id}.workedExample.code`, 'code')
        if (expression !== undefined) add(expression, location, `${id}.workedExample.formula`, 'formula')
      }
    }
  }
  const tables = new Map()
  for (const [index, { title, columns, rows }] of (lesson?.tables ?? []).entries()) {
    const where = `${chapter.id}.tables[${index}]`
    assert.ok(typeof title === 'string' && units(title) && Array.isArray(columns) && columns.length >= 2 &&
      Array.isArray(rows) && rows.length > 0 && rows.every(row => Array.isArray(row.cells) && row.cells.length === columns.length),
    `${where}: invalid visible table`)
    const pages = orderedNumbers(rows.map(row => row.page))
    validPages(pages, where)
    // Formula detection also covers visible cells, but excludes structured comparisons from prose depth.
    for (const { cells, page } of rows) {
      for (const cell of cells) collectMatches(tableFormulas, formulaKeys(cell), loc(undefined, [page]))
    }
    const key = JSON.stringify([columns.map(compact), rows.map(row => row.cells.map(compact))])
    const first = tables.get(key)
    if (first) first.pages = orderedNumbers([...first.pages, ...pages])
    else tables.set(key, { title, pages, rows: rows.length })
  }
  return {
    characters: [...texts.values()].reduce((sum, count) => sum + count, 0),
    charactersIncludingCode: [...texts.values()].reduce((sum, count) => sum + count, 0) +
      [...code.keys()].filter(key => !texts.has(key)).reduce((sum, key) => sum + units(key), 0),
    applicationSections: lesson?.sections.length ?? 0,
    renderedTableCount: lesson?.tables.length ?? 0,
    tables: [...tables.values()],
    comparisonTitleTables: [...tables.values()].filter(table => comparisons.test(table.title)).map(table => table.title),
    code: overview(code),
    formula: overview(formulas),
    declaredFormulas: overview(declaredFormulas),
    tableFormula: overview(tableFormulas),
    equationEvidenceReferencePages: orderedNumbers([...overview(formulas).pages, ...overview(declaredFormulas).pages,
      ...overview(tableFormulas).pages]),
    workedExamples,
    example: overview(exampleTexts),
    pitfall: overview(pitfalls),
    citationsOutsideChapter,
  }
}

const missing = 'NA_NO_SOURCE_SIGNAL_OBSERVED'
const comparison = (source, lesson) => ({
  proseCharacters: ratio(lesson.characters, source.characters),
  readingCharactersIncludingCode: ratio(lesson.charactersIncludingCode, source.charactersIncludingCode),
  codeSignalToRenderedBlock: ratio(lesson.code.count, source.code.count, missing),
  equationTextSignals: ratio(lesson.formula.count, source.formula.count, missing),
  equationEvidencePageOverlap: ratio(source.equationEvidencePages.filter(page =>
    lesson.equationEvidenceReferencePages.includes(page)).length, source.equationEvidencePages.length, missing),
  renderedToIndexedTables: ratio(lesson.tables.length, source.indexedTables.length, 'NA_NO_TABLE_INDEX_ENTRY'),
  comparisonTitleSignals: ratio(lesson.comparisonTitleTables.length, source.comparisonTitleTableIds.length, missing),
  exampleTextSignals: ratio(lesson.example.count, source.example.count, missing),
  pitfallTextSignals: ratio(lesson.pitfall.count, source.pitfall.count, missing),
})

function hasGap(value) {
  return !value.commonOrderMatches || Boolean(value.missing.length || value.extra.length || value.duplicates.length)
}

function shortlist(chapters) {
  return chapters.map(row => {
    const { source, lesson, chapter } = row
    const flags = []
    if (row.structuralIssue) flags.push('structure')
    if (source.code.count && !lesson.code.count) flags.push('source-code-signal-without-lesson-code')
    if (source.equationEvidencePages.length && !(lesson.formula.count || lesson.declaredFormulas.count || lesson.tableFormula.count)) {
      flags.push('source-equation-signal-without-lesson-equation')
    }
    if (source.indexedTables.length && lesson.tables.length * 2 < source.indexedTables.length) {
      flags.push('rendered-tables-below-half-of-source-index')
    }
    if (source.characters && lesson.characters * 10 < source.characters) flags.push('lesson-prose-below-one-tenth-of-source-proxy')
    return { chapter, flags }
  }).filter(row => row.flags.length)
}

function reviewPriority(chapters, triage) {
  const byChapter = new Map(chapters.map(row => [row.chapter, row]))
  return triage.map(({ chapter, flags }) => {
    const row = byChapter.get(chapter)
    return { chapter, flags, structuralIssue: row.structuralIssue,
      missingCode: row.source.code.count > 0 && row.lesson.code.count === 0,
      proseRatio: row.source.characters ? row.lesson.characters / row.source.characters : null }
  }).sort((a, b) => Number(b.structuralIssue) - Number(a.structuralIssue) ||
    Number(b.missingCode) - Number(a.missingCode) || b.flags.length - a.flags.length ||
    (a.proseRatio ?? Infinity) - (b.proseRatio ?? Infinity) || a.chapter - b.chapter)
    .slice(0, 8).map(row => row.chapter)
}

const methods = {
  chapters: 'Chapter Markdown headings and physical pages vs manifest, and ordered lesson section IDs vs chapter Markdown. Runtime derives heading title and opening page from the manifest. A missing opening-page citation is reported separately from a title/page mismatch.',
  prose: 'Counts NFKC Unicode letter/number code points. Source is OCR body once per physical page, using matching raw OCR coordinates and digest. Excludes Markdown, repeated running heads and folios (top 7%), exact outline headings, indexed table rectangles, numbered equation anchors, figure/table caption prefixes, and detected code runs. Residual OCR text can include diagrams, formula tokens and OCR errors. Lesson is distinct whole strings from lead, explanations, applications and worked-example title/steps/formula/trace. The prose ratio excludes code, diagrams, table cells, cases, quizzes, cards and separately implemented labs. The reading-character ratio adds code characters once.',
  code: 'Source: unique syntax-signalled runs of two or more code lines on one page, with brace/comment connector lines. OCR fences are containers only. Listings split at page/prose boundaries may count more than once or be missed. Lesson: unique visible workedExample.code blocks. Ratio compares differently detected counts, with no semantic match.',
  math: 'Unique normalized expression fragments detected by an equality/inequality plus operand and math syntax. Source counts OCR body line signals while lesson checks the same recognizer in visible core strings. Table cell signals, numbered source equation anchors and declared workedExample.formula are independently reported. The page-overlap ratio counts intersections between source equation candidate pages and source citations attached to lesson formula-bearing content. Citation overlap is a location cue. OCR split and symbolic/nonnumeric or text-only formulas can be missed. Reworded or OCR-damaged duplicates can differ. Ratios compare signals, with no equation matching.',
  tables: 'Source is distinct numbered entries in TABLES.md, folding continued pages into their preceding table. Lesson is rendered ChapterLesson.tables entries with distinct normalized columns and cell contents. The raw rendered count is also reported. A narrower title cue (比较/对比/对照/差异/区别) is applied to both. Neither index extraction nor a narrow title cue inventories all physical comparison tables or semantic alignment.',
  examplesAndPitfalls: 'Unique normalized text passages with explicit lexical cues. These are proxies. Application sections and structured worked examples are separately counted. Marker passages can miss implicit examples or include generic warnings. Structured example and pitfall counts are not inferred from every use of the words.',
  ratios: 'lesson/source volume or signal density. Null means the source result is zero under this method. A ratio above 1 is possible. Ratios do not measure fidelity, correctness, or satisfied acceptance.',
  triage: 'Flags observed structural differences, absent lesson code/equation when the source supplies signals, fewer than half as many rendered tables as indexed source entries, and core lesson prose below one tenth of source OCR proxy. reviewPriority samples up to eight flagged chapters in descending order of structural issue, absent code and number of signals, then ascending unrounded prose ratio and chapter number. Thresholds prioritize reading and do not define acceptance.',
}

function fingerprint(base, files) {
  return Object.fromEntries(files.sort().map(file => [file, digest(readFileSync(join(base, file)))]))
}

function lessonFingerprints(directory) {
  return fingerprint(directory, readdirSync(directory).filter(file => file.endsWith('.ts')))
}

function runAudit(cacheDir, lessonDir, loaded) {
  const manifest = JSON.parse(readFileSync(join(cacheDir, 'manifest.json'), 'utf8'))
  assert.ok(Array.isArray(manifest.chapters) && manifest.chapters.length === 20 && Array.isArray(manifest.pages),
    'Unexpected manifest shape or book chapter count')
  assert.ok(Array.isArray(loaded.lessons), 'Lesson registry does not export a lessons array')
  const files = readdirSync(cacheDir).filter(file => /^chapter-\d+\.md$/u.test(file))
  const expectedIds = Array.from({ length: 20 }, (_, index) => index + 1)
  const manifestIds = manifest.chapters.map(chapter => chapter.number)
  const lessonIds = loaded.lessons.map(lesson => {
    assert.ok(Number.isInteger(lesson.chapter) && Array.isArray(lesson.sections) && Array.isArray(lesson.tables),
      'Lesson object is missing a chapter number, sections, or tables')
    return lesson.chapter
  })
  const byLesson = new Map(loaded.lessons.map(lesson => [lesson.chapter, lesson]))
  const tableIndex = readTableIndex(readFileSync(join(cacheDir, 'TABLES.md'), 'utf8'))
  const chapterFiles = differences(expectedIds.map(number => `chapter-${digits(number)}.md`), files.sort())
  const manifestChapters = differences(expectedIds, manifestIds)
  const lessonChapters = differences(expectedIds, lessonIds)
  assert.ok(!manifestChapters.missing.length && !manifestChapters.extra.length && !manifestChapters.duplicates.length,
    'Cannot audit invalid manifest chapter set')
  for (const table of tableIndex.values()) {
    const owner = manifest.chapters.find(chapter => chapter.number === Number(table.id.split('-')[0]))
    assert.ok(owner && table.regions.every(({ page }) => page >= owner.start && page <= owner.end),
      `Table ${table.id} has no matching chapter owner`)
  }
  const pageRecords = manifest.pages.map(entry => ({ ...entry, path: join(cacheDir, entry.ocr) }))
  const chapters = manifest.chapters.map(chapter => {
    const { id, number, start, end } = chapter
    assert.ok(id === `chapter-${digits(number)}` && chapter.file === `${id}.md` &&
      Number.isInteger(start) && Number.isInteger(end) && end >= start && Array.isArray(chapter.sections),
    `Invalid manifest fields for chapter ${number}`)
    const cache = readCache(readFileSync(join(cacheDir, chapter.file), 'utf8'), number, chapter.file)
    assert.deepEqual(cache.pages.map(page => page.number), Array.from({ length: end - start + 1 }, (_, i) => start + i),
      `${chapter.file}: missing, duplicate or out-of-order physical pages`)
    const lessonData = byLesson.get(number)
    const { chapterTitleMismatch, headings } = findHeadingIssues(chapter, cache, lessonData)
    const source = sourceMetrics(chapter, cache, pageRecords,
      [...tableIndex.values()].filter(table => table.id.startsWith(`${number}-`)))
    const lesson = lessonMetrics(lessonData, chapter)
    const structuralIssue = Boolean(chapterTitleMismatch || hasGap(headings.cacheVsManifest) ||
      hasGap(headings.lessonVsCache) || headings.titlePageOrLevel.length || lesson.citationsOutsideChapter.length)
    return { chapter: number, id, title: chapter.title, start, end, headings, chapterTitleMismatch,
      structuralIssue, counts: comparison(source, lesson), source, lesson }
  })
  const structuralIssue = hasGap(chapterFiles) || hasGap(manifestChapters) || hasGap(lessonChapters) ||
    chapters.some(row => row.structuralIssue)
  const triage = shortlist(chapters)
  return {
    schemaVersion: 1,
    methods,
    inputs: {
      sourcePdfSha256FromManifest: manifest.source.sha256,
      cacheSha256: fingerprint(cacheDir, [...files, 'manifest.json', 'TABLES.md']),
      lessonSha256: lessonFingerprints(lessonDir),
    },
    structure: { structuralIssue, manifestIds, lessonIds, cacheFiles: files, chapterFiles, manifestChapters, lessonChapters },
    chapters,
    triage,
    // Sample at most eight flagged chapters for source review. The report records the teaching judgement.
    reviewPriority: reviewPriority(chapters, triage),
  }
}

const { values: args } = parseArgs({ options: {
  cache: { type: 'string' }, lessons: { type: 'string' }, help: { type: 'boolean' },
} })

if (args.help) {
  console.log('node scripts/audit-coverage.mjs [--cache path/to/cache] [--lessons path/to/data/chapters]')
  console.log('Prints stable JSON. Node with TypeScript type stripping is required (tested on Node 24).')
  console.log('Exit status: 0 structural checks passed, 1 structural differences, 2 audit could not run.')
} else {
  const cacheDir = args.cache ? resolve(args.cache) : join(root, '.cache/chapters')
  const lessonDir = args.lessons ? resolve(args.lessons) : join(root, 'src/data/chapters')
  try {
    const before = lessonFingerprints(lessonDir)
    const loaded = await import(pathToFileURL(join(lessonDir, 'index.ts')).href)
    const report = runAudit(cacheDir, lessonDir, loaded)
    assert.deepEqual(report.inputs.lessonSha256, before, 'Lesson modules changed during the audit; rerun with stable inputs')
    console.log(JSON.stringify(report, null, 2))
    process.exitCode = report.structure.structuralIssue ? 1 : 0
  } catch (error) {
    console.error(`Coverage audit failed: ${error.message}`)
    process.exitCode = 2
  }
}
