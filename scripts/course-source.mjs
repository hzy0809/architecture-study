import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
const cache = join(root, '.cache/chapters')
const readerScans = join(root, '.cache/reader-scans')
export const manifestPath = join(cache, 'manifest.json')
export const digest = (data) => createHash('sha256').update(data).digest('hex')

function normalize(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/^(\d+(?:\.\d+)+)(?=[a-z])/gmu, '$1 ')
    .replace(/\s+/gu, ' ')
    .replace(/(?<![a-z0-9]) | (?![a-z0-9])/gu, '')
}

function countCoverage(terms, chapters, bodyText) {
  const counts = {}
  for (const term of new Set(terms)) {
    const literal = normalize(term)
    const escaped = literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const leftBoundary = /^[a-z0-9]/.test(literal) ? '(?<![a-z0-9])' : ''
    const rightBoundary = /[a-z0-9]$/.test(literal) ? '(?![a-z0-9])' : ''
    const pattern = new RegExp(leftBoundary + escaped + rightBoundary, 'u')
    let pageCount = 0
    const matches = []
    for (const chapter of chapters) {
      const pages = []
      for (let page = chapter.start; page <= chapter.end; page++) {
        if (pattern.test(bodyText[page - 1])) pages.push(page)
      }
      if (pages.length) {
        matches.push({ chapter: chapter.number, pages })
        pageCount += pages.length
      }
    }
    counts[term] = { pageCount, matches }
  }
  return counts
}

export function readCourse(terms = []) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(manifest.validation.checkedPageCount, manifest.pageCount, '请先完成全书 OCR 和分章。')
  assert.equal(manifest.pages.length, manifest.pageCount)
  const scanManifest = join(readerScans, 'manifest.json')
  const alternate = existsSync(scanManifest) ? JSON.parse(readFileSync(scanManifest, 'utf8')) : null
  const originals = alternate?.source === manifest.source.sha256 ? alternate.files : {}
  const scans = new Map()
  const bodyText = []
  const pages = manifest.pages.map((entry, i) => {
    const page = i + 1
    const stem = String(page).padStart(4, '0')
    assert.equal(entry.page, page)
    assert.equal(entry.ocr, 'pages/' + stem + '.json')
    assert.ok(['png', 'jpg'].some(ext => entry.image === 'pages/' + stem + '.' + ext))
    const data = readFileSync(join(cache, entry.ocr))
    assert.equal(digest(data), entry.ocrSha256, '第 ' + page + ' 页 OCR 与清单不符')
    const record = JSON.parse(data)
    assert.equal(record.source_sha256, manifest.source.sha256)
    assert.equal(record.page, page)
    assert.equal(record.lines.length, entry.lineCount)
    // In this scan, running heads and folios occupy the top 6%, above body text.
    const bodyLines = record.lines.filter(line => line.box.reduce((sum, point) => sum + point[1], 0) / 4 >= record.height * 0.07)
    bodyText.push(normalize(bodyLines.map(line => line.text).join('\n')))
    const jpeg = stem + '.jpg'
    const useJpeg = Boolean(originals[jpeg])
    const name = useJpeg ? jpeg : entry.image.slice('pages/'.length)
    scans.set(name, {
      path: useJpeg ? join(readerScans, jpeg) : join(cache, entry.image),
      hash: useJpeg ? originals[jpeg] : entry.imageSha256,
    })
    return { page, label: entry.label, image: 'scans/' + name, lines: record.lines.map(line => line.text) }
  })
  const parts = manifest.parts.map(({ id, title, start, end }) => ({ id, title, start, end }))
  const chapters = manifest.chapters.map(({ number, title, part, start, end, printedStart, printedEnd, sections }) => ({
    number, title, part, start, end, printedStart, printedEnd,
    sections: sections.map(({ number, title, page, level }) => ({ number, title, page, level })),
  }))
  const book = {
    title: manifest.source.filename.replace(/\.pdf$/i, ''),
    sha256: manifest.source.sha256, pageCount: manifest.pageCount, parts, chapters, pages,
    examCoverage: countCoverage(terms, chapters, bodyText),
  }
  return { book, scans }
}
