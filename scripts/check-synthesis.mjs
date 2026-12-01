import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'
import { manifestPath } from './course-source.mjs'
import { readSynthesisDraft, saveSynthesisDraft, synthesisEvidence, synthesisKey, synthesisMarkdown } from '../src/retention/synthesis/draft.ts'

const source = JSON.parse(await readFile(manifestPath, 'utf8'))
const book = {
  title: source.source.filename.replace(/\.pdf$/i, ''),
  sha256: source.source.sha256,
  parts: source.parts,
  chapters: source.chapters,
}
const empty = { title: '', project: '', source: { chapter: null, section: '' }, answers: {} }
const title = '同步 / 异步：<管道> [复核] *'
const project = '报表集成项目\n\n我负责对账交付。'
const options = '方案甲：同步管道\n方案乙：异步队列\n\n成本估计：< 500 ms，UTF-8 🧪'
const adr = { title, project, source: { chapter: 7, section: '7.3.2' }, answers: { options } }
const summary = { title: '分层学习', project, source: { chapter: 13, section: '13.2.1' }, answers: { learning: '把表现层职责显式化。' } }
const key = synthesisKey(book.sha256, 'upper', 'adr')
const lowerKey = synthesisKey(book.sha256, 'lower', 'adr')
const upperSummaryKey = synthesisKey(book.sha256, 'upper', 'summary')
const finalKey = synthesisKey('another-textbook', 'upper', 'adr')
const records = new Map()
const storage = () => ({
  getItem: item => records.get(item) ?? null,
  setItem: (item, value) => records.set(item, value),
})
const denied = () => { throw new Error('storage unavailable') }

assert.equal(synthesisMarkdown(book, 'upper', 'adr', empty), null)
assert.equal(synthesisMarkdown(book, 'upper', 'adr', { ...empty, title }), null)
assert.equal(synthesisMarkdown(book, 'upper', 'adr', { ...empty, answers: { options: ' \n' } }), null)
const projectOnly = synthesisMarkdown(book, 'upper', 'adr', { ...empty, project })
assert.match(projectOnly.content, /^# 上篇 · 架构决策记录/u)
assert.equal(projectOnly.filename, '上篇-架构决策记录-草稿.md')
assert.ok(projectOnly.content.includes(project))
assert.doesNotMatch(projectOnly.content, /第 \d+ 章|页码/u)
const responseOnly = synthesisMarkdown(book, 'lower', 'summary', { ...empty, answers: summary.answers })
assert.match(responseOnly.content, /^# 下篇 · 学习总结/u)
assert.match(responseOnly.content, /## 学到的观点.*把表现层职责显式化。/su)
assert.doesNotMatch(responseOnly.content, /## 项目与职责|第 \d+ 章/u)
assert.doesNotMatch(synthesisMarkdown(book, 'lower', 'adr', adr).content, /第 7 章|7\.3\.2/u)
assert.doesNotMatch(synthesisMarkdown(book, 'upper', 'summary', adr).content, /## 备选方案/u)
assert.equal(synthesisEvidence(book, 'upper', adr.source)?.section.page, 274)
assert.equal(synthesisEvidence(book, 'lower', summary.source)?.section.page, 468)
assert.equal(synthesisEvidence(book, 'lower', adr.source), null)
assert.equal(synthesisEvidence(book, 'upper', { chapter: 7, section: '13.2.1' })?.section, undefined)

const markdown = synthesisMarkdown(book, 'upper', 'adr', adr)
assert.match(markdown.filename, /^上篇-架构决策记录-.+\.md$/u)
assert.doesNotMatch(markdown.filename, /[<>:"/\\|?*\p{C}]/u)
assert.match(markdown.content, /^# 同步 \/ 异步：\\<管道\\> \\\[复核\\\] \\\*/u)
assert.ok(markdown.content.includes('## 项目与职责\n\n' + project))
assert.ok(markdown.content.includes('## 备选方案\n\n' + options + '\n'))
assert.ok(markdown.content.includes(book.sha256))
assert.match(markdown.content, /上篇 · 第 7 章 系统架构设计基础知识/u)
assert.match(markdown.content, /7\.3\.2 数据流体系结构风格/u)
assert.match(markdown.content, /印刷第 259 页 · PDF 第 274 页/u)
assert.match(synthesisMarkdown(book, 'lower', 'summary', summary).content, /## 学到的观点.*把表现层职责显式化。/su)
assert.match(synthesisMarkdown(book, 'lower', 'summary', summary).content, /印刷第 453 页 · PDF 第 468 页/u)
assert.doesNotMatch(synthesisMarkdown(book, 'lower', 'summary', summary).content, /备选方案/u)

assert.equal(saveSynthesisDraft(key, storage, adr).unavailable, false)
assert.deepEqual(readSynthesisDraft(key, storage, empty, 'adr').draft, adr)
for (const scoped of [lowerKey, upperSummaryKey, finalKey]) {
  assert.deepEqual(readSynthesisDraft(scoped, storage, empty, 'adr').draft, empty)
}
const changed = { ...adr, title: '保存失败后的修订' }
assert.equal(saveSynthesisDraft(key, denied, changed).unavailable, true)
assert.deepEqual(readSynthesisDraft(key, denied, empty, 'adr').draft, changed)
assert.match(synthesisMarkdown(book, 'upper', 'adr', changed).content, /^# 保存失败后的修订/u)
assert.equal(saveSynthesisDraft(key, storage, changed).unavailable, false)
assert.deepEqual(readSynthesisDraft(key, storage, empty, 'adr').draft, changed)
records.set(finalKey, '{')
assert.deepEqual(readSynthesisDraft(finalKey, storage, empty, 'adr'), { draft: empty, unavailable: true })

console.log('综合练习模型通过：两篇与两种模式隔离、真实教材出处、Markdown、多行输入、存储异常')

export async function checkSynthesisBrowser({ page, url, evidence }) {
  const open = page.getByRole('button', { name: '架构决策记录 / 学习总结', exact: true })
  const dialog = page.getByRole('dialog')
  const chapter = dialog.getByRole('combobox', { name: '关联章节' })
  const input = label => dialog.getByRole('textbox', { name: label, exact: true })
  const action = label => dialog.getByRole('button', { name: label, exact: true })
  const download = action('导出 Markdown')

  await page.goto(url + '#overview')
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading')).toBeFocused()
  await page.keyboard.press('Control+k')
  await expect(dialog).toBeVisible()
  assert.ok(page.url().endsWith('#overview'))
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: /关闭/ })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(input('验证与下一步')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('button', { name: /关闭/ })).toBeFocused()
  await expect(download).toBeDisabled()
  await expect(chapter.locator('option[value="13"]')).toHaveCount(0)

  await input('标题').fill(title)
  await input('项目与职责').fill(project)
  await chapter.selectOption('7')
  await dialog.getByRole('combobox', { name: /教材小节或模式/u }).selectOption('7.3.2')
  await expect(dialog.getByRole('link', { name: /教材原文/u })).toHaveAttribute('href', '#page-274/section-7.3.2')
  await expect(dialog.getByRole('link', { name: '回看章节研习' })).toHaveAttribute('href', '#lesson-7/7.3.2')
  await input('备选方案').fill(options)
  if (evidence) await dialog.screenshot({ path: join(evidence, 'learning-adr.png') })
  const [savedFile] = await Promise.all([page.waitForEvent('download'), download.click()])
  assert.equal(savedFile.suggestedFilename(), markdown.filename)
  assert.equal(await readFile(await savedFile.path(), 'utf8'), markdown.content)

  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(open).toBeFocused()
  await open.click()
  await expect(input('备选方案')).toHaveValue(options)
  await action('学习总结').click()
  await expect(input('标题')).toHaveValue('')
  await expect(input('备选方案')).toHaveCount(0)
  await input('标题').fill('上篇总结')
  await page.reload()
  await open.click()
  await expect(input('标题')).toHaveValue(title)
  await action('学习总结').click()
  await expect(input('标题')).toHaveValue('上篇总结')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: /^下篇/u }).click()
  await open.click()
  await expect(input('标题')).toHaveValue('')
  await expect(chapter.locator('option[value="7"]')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.goto(url + '#lesson-13')
  await open.click()
  await expect(dialog.getByRole('heading')).toHaveText('下篇 · 架构决策记录')
  await expect(chapter).toHaveValue('13')
  await action('学习总结').click()
  await input('标题').fill('仓储分层的复盘')
  await input('学到的观点').fill('显示库存与扣减库存，需要不同的确认条件。')
  await dialog.getByRole('combobox', { name: /教材小节或模式/u }).selectOption('13.2.1')
  const [summaryFile] = await Promise.all([page.waitForEvent('download'), download.click()])
  assert.equal(summaryFile.suggestedFilename(), '下篇-学习总结-仓储分层的复盘.md')
  const summaryText = await readFile(await summaryFile.path(), 'utf8')
  assert.match(summaryText, /## 学到的观点\n\n显示库存与扣减库存/)
  assert.match(summaryText, /13\.2\.1/)
  assert.match(summaryText, /PDF 第 468 页/)
  assert.doesNotMatch(summaryText, /## 备选方案|上篇/)
  await action('架构决策记录').click()

  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (name, value) {
      if (name.startsWith('architecture-synthesis-v1:')) throw new Error('test storage unavailable')
      write.call(this, name, value)
    }
  })
  await input('标题').fill('暂存于此页')
  await input('项目与职责').fill(project)
  await input('决定与理由').fill('将表现层的职责显式化。')
  await expect(dialog.getByRole('status')).toHaveText(/浏览器暂时无法保存草稿/u)
  await page.keyboard.press('Escape')
  await open.click()
  await expect(input('标题')).toHaveValue('暂存于此页')
  const [temporaryFile] = await Promise.all([page.waitForEvent('download'), download.click()])
  assert.match(await readFile(await temporaryFile.path(), 'utf8'), /## 决定与理由\n\n将表现层的职责显式化。/u)

  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '切换深色主题' }).click()
  await page.setViewportSize({ width: 375, height: 760 })
  await open.click()
  await expect(dialog).toBeVisible()
  await expect(download).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const bounds = await dialog.boundingBox()
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 375 && bounds.y + bounds.height <= 760)
  assert.equal(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1), true)
  console.log('综合练习浏览器通过：键盘进出与焦点循环、刷新与隔离、章节入口、教材链接、UTF-8 下载、存储异常、深色窄屏')
  return { parts: ['upper', 'lower'], markdownDownloads: [savedFile.suggestedFilename(), summaryFile.suggestedFilename()] }
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv[2]) {
  const browser = await chromium.launch()
  try {
    const url = process.argv[2]
    const page = await browser.newPage({ acceptDownloads: true, offline: url.startsWith('file:'), viewport: { width: 1280, height: 800 } })
    await checkSynthesisBrowser({ page, url })
  } finally { await browser.close() }
}
