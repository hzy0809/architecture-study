import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = fileURLToPath(new URL('../', import.meta.url))
export const textbookDir = join(root, 'textbook')
export const manifestPath = join(textbookDir, 'manifest.json')
export const ocrPath = join(textbookDir, 'ocr.json')
export const digest = (data) => createHash('sha256').update(data).digest('hex')

export function readScan({ path, hash }) {
  const bytes = readFileSync(path)
  assert.equal(digest(bytes), hash, '教材扫描图与清单不符 ' + path)
  return bytes
}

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

export function readCourse(terms = [], directory = textbookDir) {
  const manifest = JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8'))
  assert.equal(manifest.version, 1, '无法识别教材资源清单版本')
  assert.match(manifest.source.sha256, /^[a-f0-9]{64}$/u)
  assert.ok(Number.isSafeInteger(manifest.pageCount) && manifest.pageCount > 0)
  assert.equal(manifest.source.pageCount, manifest.pageCount)
  assert.equal(manifest.validation.checkedPageCount, manifest.pageCount, '教材 OCR 页数不完整')
  assert.equal(manifest.pages.length, manifest.pageCount)

  const data = readFileSync(join(directory, 'ocr.json'))
  assert.equal(digest(data), manifest.ocrSha256, '教材 OCR 与清单不符')
  const records = JSON.parse(data)
  assert.ok(Array.isArray(records))
  assert.equal(records.length, manifest.pageCount)

  const scans = new Map()
  const bodyText = []
  const pages = manifest.pages.map((entry, i) => {
    const page = i + 1
    const stem = String(page).padStart(4, '0')
    assert.equal(entry.page, page)
    assert.ok(['jpg', 'png'].some(ext => entry.image === `scans/${stem}.${ext}`), '教材扫描图路径无效 ' + page)
    const record = records[i]
    assert.equal(record.page, page)
    assert.ok(Array.isArray(record.lines) && record.lines.every(line => typeof line === 'string'))
    assert.equal(record.lines.length, entry.lineCount)
    assert.ok(Array.isArray(record.headerLines) && record.headerLines.every((index, offset, indices) =>
      Number.isInteger(index) && index >= 0 && index < entry.lineCount && (offset === 0 || index > indices[offset - 1])),
    '教材 OCR 页眉行号无效 ' + page)
    bodyText.push(normalize(record.lines.filter((_, index) => !record.headerLines.includes(index)).join('\n')))

    const scan = { path: join(directory, entry.image), hash: entry.imageSha256 }
    readScan(scan)
    scans.set(entry.image.slice('scans/'.length), scan)
    return { page, label: entry.label, image: entry.image, lines: record.lines }
  })
  const { parts, chapters } = manifest
  assert.equal(parts.length, manifest.validation.parts)
  assert.equal(chapters.length, manifest.validation.chapters)
  assert.equal(chapters.reduce((total, chapter) => total + chapter.sections.length, 0), manifest.validation.sections)
  assert.equal(pages.reduce((total, page) => total + page.lines.length, 0), manifest.validation.ocrLines)
  const book = {
    title: manifest.source.filename.replace(/\.pdf$/i, ''),
    sha256: manifest.source.sha256, pageCount: manifest.pageCount, parts, chapters, pages,
    examCoverage: countCoverage(terms, chapters, bodyText),
  }
  return { book, scans }
}
