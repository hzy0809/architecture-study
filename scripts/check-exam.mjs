import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { root } from './course-source.mjs'

const chapters = [5, 7, 8, 9, 10, 12, 13, 14, 15, 18, 19, 20]
const switcher = '备考章节'
const title = '考试重点与论文框架'

// Independently recount selected Chinese terms from the per-chapter Markdown,
// which has the physical folios and recognisable running heads but no OCR boxes.
function referencePages(terms) {
  const result = Object.fromEntries(terms.map(term => [term, []]))
  for (let chapter = 1; chapter <= 20; chapter++) {
    const path = join(root, '.cache/chapters/chapter-' + String(chapter).padStart(2, '0') + '.md')
    const sections = readFileSync(path, 'utf8').split(/^## PDF 第 (\d+) 页/m)
    for (let index = 1; index < sections.length; index += 2) {
      const source = /^\x60{3}\n([\s\S]*?)\n\x60{3}$/m.exec(sections[index + 1])
      assert.ok(source, '缺少 OCR 段落 ' + sections[index])
      const lines = source[1].split('\n').filter((line, i) =>
        i > 2 || !/^(?:第\d+章|系统架构设计师教程|[0-9]+$)/.test(line))
      const text = lines.join('').normalize('NFKC').replace(/\s+/gu, '')
      for (const term of terms) {
        if (text.includes(term)) result[term].push(Number(sections[index]))
      }
    }
  }
  return result
}

async function sourcePages(links) {
  return links.evaluateAll(anchors => anchors.map(link => {
    const match = /^#page-(\d+)$/.exec(link.hash)
    if (!match) throw new Error('无效教材链接 ' + link.hash)
    return Number(match[1])
  }))
}

async function downloadText(page, button) {
  const ready = page.waitForEvent('download')
  await page.getByRole('button', { name: button, exact: true }).click()
  const download = await ready
  assert.equal(await download.failure(), null)
  assert.ok(download.suggestedFilename().endsWith('.txt'))
  return readFileSync(await download.path(), 'utf8')
}

function storedStudyRecords(page) {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find(name => name.startsWith('architecture-study-v1:'))
    const { notes, completed, scores, theme } = JSON.parse(localStorage.getItem(key))
    return { notes, completed, scores, theme }
  })
}

export async function checkExam({ page, mobile, url, evidence }) {
  const preserved = await storedStudyRecords(page)
  const terms = ['体系结构风格', '质量属性场景', '微服务', '访问控制', '架构风格']
  const independent = referencePages(terms)
  const checked = new Set()
  const cited = new Set([721, 722, 726])
  let conceptCount = 0
  let cases = 0
  let projects = 0

  await page.goto(url + '#page-18')
  const chapterLink = page.getByRole('link', { name: '本章考试重点与论文框架' })
  for (let n = 1; n <= 20; n++) {
    await page.getByLabel('选择章节').selectOption(String(n))
    if (chapters.includes(n)) await expect(chapterLink).toHaveAttribute('href', '#exam-' + n)
    else await expect(chapterLink).toHaveCount(0)
  }
  await chapterLink.click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await expect(page.getByLabel(switcher)).toHaveValue('20')
  assert.deepEqual(await page.getByLabel(switcher).locator('option').evaluateAll(options =>
    options.map(option => Number(option.value))), chapters)

  for (const chapter of chapters) {
    await page.getByLabel(switcher).selectOption(String(chapter))
    await page.getByRole('button', { name: '高频概念' }).click()
    await expect(page.getByRole('heading', { name: '概念复习' })).toBeVisible()
    const cards = page.locator('.exam-concept')
    const count = await cards.count()
    assert.ok(count >= 3)
    conceptCount += count
    let previous = Infinity
    for (const card of await cards.all()) {
      const term = await card.getByRole('heading').innerText()
      const counts = (await card.locator('summary strong').allTextContents()).map(Number)
      const hits = await sourcePages(card.locator('.exam-occurrence'))
      assert.equal(new Set(hits).size, hits.length)
      assert.equal(hits.length, counts[0])
      assert.equal(await card.locator('.exam-coverage li').count(), counts[1])
      assert.ok(hits.length > 0 && previous >= hits.length)
      previous = hits.length
      if (terms.includes(term)) {
        assert.deepEqual(hits, independent[term], term)
        checked.add(term)
      }
      // Table labels split into separate OCR lines, English substrings and
      // numbered headings are distinct cases in the printed book.
      if (term === 'ATAM') assert.ok(hits.includes(29) && !hits.includes(84) && !hits.includes(236))
      if (term === 'Kappa架构') assert.ok(hits.includes(701))
      const sources = await sourcePages(card.locator('.exam-sources a'))
      assert.ok(sources.some(p => hits.includes(p)), term + ' 缺少原词出处')
      for (const p of sources) cited.add(p)
    }
    for (const panel of ['案例答题模板', '项目论文提纲']) {
      await page.getByRole('button', { name: panel, exact: true }).click()
      const fields = page.getByRole('textbox')
      assert.ok(await fields.count() >= (panel === '案例答题模板' ? 4 : 5))
      for (const field of await fields.all()) {
        assert.ok(await field.evaluate(el => el.labels.length === 1 && el.labels[0].textContent.trim() !== ''))
        await expect(field).toHaveValue('')
      }
      for (const p of await sourcePages(page.locator('.exam-brief .exam-sources a'))) cited.add(p)
      if (panel === '项目论文提纲' && chapter === 13) {
        await expect(page.locator('.exam-brief')).toContainText(/收银机.*智能硬件.*云平台/)
      }
      if (panel === '项目论文提纲' && chapter === 19) {
        await expect(page.locator('.exam-brief')).toContainText(/当日概览.*历史数据.*赛事回顾/)
      }
      if (panel === '案例答题模板') cases++
      else projects++
    }
  }
  assert.equal(checked.size, terms.length)

  // Every teaching citation reaches a loaded local scan in the final file bundle.
  const orderedPages = [...cited].sort((a, b) => a - b)
  await page.goto(url + '#page-' + orderedPages[0])
  await page.getByRole('button', { name: '扫描原图' }).click()
  for (const number of orderedPages) {
    await page.goto(url + '#page-' + number)
    const image = page.getByRole('img', { name: 'PDF 第 ' + number + ' 页扫描原图' })
    await expect.poll(() => image.evaluate(img => img.complete && img.naturalWidth > 500)).toBe(true)
  }

  await page.goto(url + '#exam-15')
  const repeated = page.locator('.exam-concept').filter({ has: page.getByRole('heading', { name: '微服务', exact: true }) })
  await repeated.locator('summary').focus()
  await page.keyboard.press('Enter')
  await repeated.getByRole('link', { name: 'PDF 726', exact: true }).click()
  await expect(page.getByRole('article')).toContainText('质量属性提升策略')
  await page.goBack()
  await expect(page.getByLabel(switcher)).toHaveValue('15')
  for (const [number, name] of [[721, '论软件系统建模方法及其应用'], [722, '论软件架构风格']]) {
    await page.getByRole('link', { name: new RegExp(name) }).click()
    await expect(page.getByLabel('PDF 页码')).toHaveValue(String(number))
    await expect(page.getByRole('article')).toContainText(name)
    await page.goBack()
  }

  await page.getByRole('button', { name: '案例答题模板' }).click()
  const caseText = '合同系统是既有服务提供者。'
  await page.getByRole('textbox').first().fill(caseText)
  await page.getByRole('button', { name: '项目论文提纲' }).click()
  const projectText = '我负责订单与财务之间的接口。\n保留合同号作为核对依据。'
  const secondText = '第二个标签页记录了业务边界。'
  const fields = page.getByRole('textbox')
  await expect(fields.first()).toHaveValue('')
  const otherTab = await page.context().newPage()
  try {
    await otherTab.goto(url + '#exam-15/project')
    await otherTab.getByRole('textbox').nth(1).fill(secondText)
    await fields.first().fill(projectText)
    await expect(fields.nth(1)).toHaveValue(secondText)
    await expect(otherTab.getByRole('textbox').first()).toHaveValue(projectText)
  } finally {
    await otherTab.close()
  }
  await page.getByLabel(switcher).selectOption('14')
  await expect(fields.first()).toHaveValue('')
  await page.getByLabel(switcher).selectOption('15')
  await page.reload()
  await expect(fields.first()).toHaveValue(projectText)
  await expect(fields.nth(1)).toHaveValue(secondText)
  await page.locator('.exam-brief .exam-sources a').first().click()
  await page.goBack()
  await expect(fields.first()).toHaveValue(projectText)
  const draft = await downloadText(page, '导出草稿')
  const blank = await downloadText(page, '导出空白提纲')
  for (const text of [draft, blank]) {
    assert.ok(text.includes('第 15 章') && text.includes('教材出处') && text.includes('PDF 第 527 页'))
    assert.ok(text.includes('适配器层') && text.includes('流程整合层'))
  }
  assert.ok(draft.includes(projectText) && draft.includes(secondText) && !draft.includes(caseText))
  assert.ok(!blank.includes(projectText) && !blank.includes(secondText))
  await page.getByRole('button', { name: '案例答题模板' }).click()
  await expect(fields.first()).toHaveValue(caseText)
  assert.deepEqual(await storedStudyRecords(page), preserved)

  await page.goto(url + '#exam-8')
  await page.getByRole('button', { name: '切换浅色主题' }).click()
  await page.screenshot({ path: join(evidence, 'exam-concepts.png') })
  await mobile.goto(url + '#overview')
  for (const width of [320, 390, 480, 761, 870, 1024, 1365]) {
    await mobile.setViewportSize({ width, height: 844 })
    assert.ok(await mobile.locator('.site-nav').evaluate(nav =>
      nav.scrollWidth <= nav.clientWidth + 1 && document.querySelector('.site-brand').clientHeight < 52))
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  }
  await mobile.setViewportSize({ width: 390, height: 844 })
  await mobile.getByRole('link', { name: title, exact: true }).focus()
  await mobile.keyboard.press('Enter')
  await mobile.getByLabel(switcher).selectOption('8')
  await mobile.getByRole('button', { name: '案例答题模板' }).click()
  await mobile.screenshot({ path: join(evidence, 'exam-draft-mobile.png'), fullPage: true })
  assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
  // Force only the new draft namespace to fail. The page must still export the work.
  await mobile.evaluate(() => {
    const save = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key.startsWith('architecture-exam-')) throw new DOMException('full', 'QuotaExceededError')
      return save.call(this, key, value)
    }
  })
  const pending = '恢复目标由预约业务方确认。'
  await mobile.getByRole('textbox').first().fill(pending)
  await expect(mobile.getByText(/刷新或关闭前请导出草稿/)).toBeVisible()
  await mobile.getByRole('button', { name: '项目论文提纲' }).click()
  await mobile.getByRole('button', { name: '案例答题模板' }).click()
  await expect(mobile.getByRole('textbox').first()).toHaveValue(pending)
  assert.ok((await downloadText(mobile, '导出草稿')).includes(pending))

  return {
    chapters, concepts: conceptCount, caseTemplates: cases, projectOutlines: projects,
    citedPhysicalPagesOpened: orderedPages,
    independentlyRecounted: Object.fromEntries(terms.map(term => [term, independent[term].length])),
    checks: ['20 章上下文入口', '教材样题与重点出处', '正文覆盖与跨章回读', '原稿返回与刷新',
      '案例与论文草稿隔离', '并行标签页编辑不同段落', '草稿及空白 UTF-8 导出', '存储失败后的导出', '响应式导航'],
  }
}
