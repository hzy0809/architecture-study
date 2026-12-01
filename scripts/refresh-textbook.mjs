import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { digest, readCourse, root, textbookDir } from './course-source.mjs'

const chaptersCache = join(root, '.cache/chapters')
const readerScans = join(root, '.cache/reader-scans')

function prepare(directory) {
  const manifest = JSON.parse(readFileSync(join(chaptersCache, 'manifest.json'), 'utf8'))
  assert.equal(manifest.validation.checkedPageCount, manifest.pageCount, '请先完成全书 OCR 和分章。')
  assert.equal(manifest.pages.length, manifest.pageCount)
  const alternate = JSON.parse(readFileSync(join(readerScans, 'manifest.json'), 'utf8'))
  assert.equal(alternate.source, manifest.source.sha256, '扫描缓存与章节缓存的来源不一致。')
  const unusedJpegs = new Set(Object.keys(alternate.files))

  mkdirSync(join(directory, 'scans'), { recursive: true })
  const records = []
  const pages = manifest.pages.map((entry, index) => {
    const page = index + 1
    const stem = String(page).padStart(4, '0')
    assert.equal(entry.page, page)
    assert.equal(entry.ocr, `pages/${stem}.json`)
    assert.ok(['jpg', 'png'].some(ext => entry.image === `pages/${stem}.${ext}`))
    const raw = readFileSync(join(chaptersCache, entry.ocr))
    assert.equal(digest(raw), entry.ocrSha256, '第 ' + page + ' 页 OCR 与缓存清单不符')
    const record = JSON.parse(raw)
    assert.equal(record.page, page)
    assert.equal(record.source_sha256, manifest.source.sha256)
    assert.equal(record.run_id, manifest.ocr.run_id)
    assert.equal(record.lines.length, entry.lineCount)

    // Keep the original search boundary without shipping the OCR coordinates.
    const headerLines = []
    const lines = record.lines.map(({ box, text }, lineIndex) => {
      const centerY = box.reduce((sum, point) => sum + point[1], 0) / 4
      if (centerY < record.height * 0.07) headerLines.push(lineIndex)
      return text
    })
    records.push({ page, lines, headerLines })

    const jpeg = `${stem}.jpg`
    const useJpeg = unusedJpegs.delete(jpeg)
    const image = `scans/${useJpeg ? jpeg : basename(entry.image)}`
    const imageSha256 = useJpeg ? alternate.files[jpeg] : entry.imageSha256
    const scanPath = useJpeg ? join(readerScans, jpeg) : join(chaptersCache, entry.image)
    copyFileSync(scanPath, join(directory, image))
    return { page, label: entry.label, image, imageSha256, lineCount: lines.length }
  })
  assert.equal(unusedJpegs.size, 0, '扫描缓存清单包含未知的物理页。')

  const parts = manifest.parts.map(({ id, title, start, end }) => ({ id, title, start, end }))
  const chapters = manifest.chapters.map(({ number, title, part, start, end, printedStart, printedEnd, sections }) => ({
    number, title, part, start, end, printedStart, printedEnd,
    sections: sections.map(({ number, title, page, level }) => ({ number, title, page, level })),
  }))
  const ocr = '[\n' + records.map(record => JSON.stringify(record)).join(',\n') + '\n]\n'
  const { source, pageCount, validation } = manifest
  const prepared = { version: 1, source, pageCount, parts, chapters, pages, validation, ocrSha256: digest(ocr) }
  writeFileSync(join(directory, 'ocr.json'), ocr)
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify(prepared, null, 2) + '\n')
}

const staging = join(root, '.textbook-refresh')
const next = join(staging, 'next')
const previous = join(staging, 'previous')
mkdirSync(staging)
let published = false
try {
  prepare(next)
  const { book } = readCourse([], next)
  if (existsSync(textbookDir)) renameSync(textbookDir, previous)
  try {
    renameSync(next, textbookDir)
    published = true
  } catch (error) {
    if (existsSync(previous)) {
      try {
        renameSync(previous, textbookDir)
      } catch (restoreError) {
        throw new AggregateError([error, restoreError], '旧教材保留在 ' + previous)
      }
    }
    throw error
  }
  console.log(`教材资源已刷新，共 ${book.pageCount} 个物理页。`)
} finally {
  if (published || !existsSync(previous)) rmSync(staging, { recursive: true, force: true })
}
