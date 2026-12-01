import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'
import { digest, manifestPath, ocrPath, root } from './course-source.mjs'
import { checkExam } from './check-exam.mjs'
import { checkLessons } from './check-lessons.mjs'
import { checkLearningEngine } from './check-learning-engine.mjs'
import { checkEngineeringLabs } from './check-engineering-labs.mjs'

const url = pathToFileURL(join(root, 'dist/index.html')).href
const evidence = join(root, '.cache/verification')
const printedToc = JSON.parse(readFileSync(join(root, 'scripts/printed_toc_rows.json'), 'utf8'))
const printedReference = JSON.parse(readFileSync(join(root, 'scripts/printed_reference.json'), 'utf8'))
const printed = printedToc.rows
const printedChapters = printedReference.chapters
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const ocrPages = JSON.parse(readFileSync(ocrPath, 'utf8'))

function checkBookAssets() {
  const pageCount = printedReference.pdf_page_count
  assert.equal(manifest.source.sha256, printedReference.source_sha256)
  assert.equal(manifest.source.sha256, printedToc.source_sha256)
  assert.equal(manifest.pageCount, pageCount)
  assert.equal(manifest.pages.length, pageCount)
  assert.equal(ocrPages.length, pageCount)

  const scans = join(root, 'dist/scans')
  const names = Array.from({ length: pageCount }, (_, index) => String(index + 1).padStart(4, '0') + '.jpg')
  assert.deepEqual(readdirSync(scans).sort(), names, '扫描图须完整覆盖每个物理页')
  const scanDigests = names.map((name, index) => {
    const entry = manifest.pages[index]
    const page = index + 1
    const hash = digest(readFileSync(join(scans, name)))
    assert.equal(entry.page, page)
    assert.equal(entry.image, 'scans/' + name)
    assert.equal(hash, entry.imageSha256, '扫描原图摘要不符：物理第 ' + page + ' 页')
    assert.equal(ocrPages[index].page, page)
    assert.ok(ocrPages[index].lines.length > 0, '物理第 ' + page + ' 页缺少 OCR 文本')
    assert.equal(ocrPages[index].lines.length, entry.lineCount, '物理第 ' + page + ' 页 OCR 行数不符')
    return [name, hash]
  })

  const ocrSha256 = digest(JSON.stringify(ocrPages.map(({ lines }) => lines)))
  const scansSha256 = digest(JSON.stringify(scanDigests))
  // Fingerprints measured from the original OCR output and the reader JPEGs
  // before publication, using line arrays and [filename, hash] pairs in page order.
  assert.equal(ocrSha256, '1f503f2688d58e56d42ade2f16617859781ea63c86df700fc96978fc65c6114f', '全书 OCR 内容摘要不符')
  assert.equal(scansSha256, '928b8dd6938098639561501790af86d3e45116ca4b5ab58fa3895b63d7a30106', '全书扫描图摘要不符')
  const ocrLines = ocrPages.reduce((total, { lines }) => total + lines.length, 0)
  assert.equal(ocrLines, 31513)
  return { physicalPages: pageCount, ocrLines, ocrSha256, scanFilesChecked: names.length, scansSha256 }
}

async function checkBookText(page) {
  await page.goto(url + '#page-1')
  await page.getByRole('button', { name: '识别文本', exact: true }).click()
  for (const { page: number, lines } of ocrPages) {
    if (number > 1) await page.goto(url + '#page-' + number)
    const article = page.getByRole('article', { name: 'PDF 第 ' + number + ' 页识别文本', exact: true })
    await expect(article).toBeVisible()
    assert.deepEqual(await article.locator('p').allTextContents(), lines, '浏览器 OCR 文本不符：物理第 ' + number + ' 页')
  }
  await page.context().close()
  return ocrPages.length
}

const bookAssets = checkBookAssets()
mkdirSync(evidence, { recursive: true })
const browser = await chromium.launch()
const errors = []
const network = []

async function offlinePage(width, height, timezoneId) {
  const context = await browser.newContext({ viewport: { width, height }, offline: true, timezoneId })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (/^https?:/.test(request.url())) network.push(request.url())
  })
  return page
}

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '页面出现水平溢出')
}

try {
  const page = await offlinePage(1365, 900)
  await page.goto(url)
  await expect(page.getByRole('heading', { name: '系统架构设计师教程', exact: true })).toBeVisible()
  await expect.poll(() => page.locator('.book-cover-link img').evaluate(img => img.naturalWidth)).toBeGreaterThan(500)
  await page.screenshot({ path: join(evidence, 'overview.png') })
  await fits(page)
  await page.getByRole('button', { name: /下篇/ }).click()
  await expect(page.locator('.chapter-list li')).toHaveCount(9)
  await page.getByRole('link', { name: '开始阅读' }).click()

  // 以逐栏目视校对的印刷目录为独立对照，核对每章各节的实际浏览器跳转目标。
  for (let n = 1; n <= 20; n++) {
    await page.getByLabel('选择章节').selectOption(String(n))
    const source = printed.filter(row => row.number.startsWith(n + '.'))
    const links = page.locator('.outline-link[href*="section-"]')
    await expect(links).toHaveCount(source.length)
    const got = await links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href')))
    assert.deepEqual(got, source.map(row => '#page-' + (row.printed_page + 15) + '/section-' + row.number))
  }
  await page.getByRole('link', { name: '全书搜索' }).click()
  const search = page.getByRole('searchbox')
  await search.fill('2.2.4')
  await page.getByRole('region', { name: '目录', exact: true })
    .locator('a[href="#page-42/section-2.2.4"]').click()
  await expect(page.getByRole('article')).toContainText('总线')
  await page.getByRole('button', { name: '扫描原图' }).click()
  const scan = page.getByRole('img', { name: 'PDF 第 42 页扫描原图' })
  await expect.poll(() => scan.evaluate(img => img.naturalWidth)).toBeGreaterThan(500)
  await page.getByLabel('本章笔记').fill('已核对总线的印刷页 27。')
  await page.getByRole('button', { name: '标记本章完成' }).click()
  await page.getByRole('button', { name: '切换深色主题' }).click()
  await page.reload()
  await expect(page.getByLabel('本章笔记')).toHaveValue('已核对总线的印刷页 27。')
  await expect(page.getByRole('button', { name: '取消完成标记' })).toBeVisible()
  await expect(page.getByRole('button', { name: '切换浅色主题' })).toBeVisible()
  await page.goto(url)
  await expect(page.getByLabel('PDF 页码')).toHaveValue('42')
  await page.getByRole('link', { name: '全书搜索' }).click()
  await search.fill('S4泰达40上海P2460')
  await page.locator('.search-hit[href^="#page-247"]').click()
  await expect(page.getByLabel('PDF 页码')).toHaveValue('247')
  await page.getByLabel('PDF 页码').fill('729')
  await page.getByRole('button', { name: '跳转' }).click()
  await expect(page.getByRole('alert')).toContainText('728')
  await page.getByLabel('PDF 页码').fill('728')
  await page.getByRole('button', { name: '跳转' }).click()
  await expect(page.getByRole('button', { name: '下一页', exact: true }).first()).toBeDisabled()
  await page.getByRole('link', { name: '互动实验', exact: true }).click()
  const darkCard = await page.locator('.act-lab').evaluate(element => {
    const rgb = getComputedStyle(element).backgroundColor.match(/\d+/g).map(Number)
    return Math.max(...rgb.slice(0, 3)) < 105
  })
  assert.ok(darkCard, '深色主题应应用于实验区域')
  await page.getByRole('button', { name: '查看管道', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: '查看管道', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '层次型', exact: true }).click()
  await expect(page.getByRole('button', { name: '查看中层', exact: true })).toBeVisible()
  await page.getByRole('button', { name: '质量属性与架构权衡模拟器', exact: true }).click()
  await page.getByRole('button', { name: '提高级别' }).click()
  await page.getByLabel('消息有严格时延要求').check()
  await expect(page.locator('.act-quality-grid')).toContainText('可能耗时更多')
  await expect(page.locator('.act-insight')).toContainText('权衡点')
  await page.getByRole('button', { name: '定量计算交互演练器', exact: true }).click()
  const probability = page.getByLabel('到 t 为止的失效概率 F(t)')
  for (const [input, output] of [['0', '1 （100%）'], ['1', '0 （0%）'], ['0.35', '0.65 （65%）']]) {
    await probability.fill(input)
    await expect(page.locator('.act-result strong')).toHaveText(output)
  }
  await probability.fill('1.1')
  await expect(page.locator('.act-result')).toContainText('0 至 1')
  await expect(page.locator('.act-result strong')).toHaveCount(0)
  await expect(page.locator('.act-calculation')).toContainText('105 小时')
  await page.getByRole('radio', { name: '1 − F(t)', exact: true }).check()
  await page.getByRole('radio', { name: '0.8', exact: true }).check()
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.getByRole('status').filter({ hasText: '本次成绩' })).toContainText('2 / 2')
  await page.reload()
  await expect(page.getByText(/上次成绩.*2 \/ 2/)).toBeVisible()
  await page.getByLabel('搜索本活动的概念').fill('可靠度')
  const card = page.locator('.act-card').first()
  await card.getByRole('button').first().click()
  await expect(card.locator('.study-card-definition')).toContainText('概率')
  await page.getByRole('button', { name: '架构案例决策沙盘', exact: true }).click()
  await page.getByRole('button', { name: '应用并发', exact: true }).click()
  await page.getByRole('button', { name: '缓存热点数据', exact: true }).click()
  await expect(page.locator('.act-insight')).toContainText('再看瓶颈')
  await page.getByRole('button', { name: '应用服务器集群与负载均衡', exact: true }).click()
  await expect(page.locator('.act-insight')).toContainText('符合此情境')
  await page.locator('.act-lab').getByRole('button', { name: /PDF 第 371 页/ }).click()
  await expect(page.getByLabel('PDF 页码')).toHaveValue('371')

  const mobile = await offlinePage(390, 844)
  await mobile.goto(url)
  await expect(mobile.getByRole('link', { name: '开始阅读' })).toBeVisible()
  await fits(mobile)
  await mobile.screenshot({ path: join(evidence, 'mobile.png') })
  await mobile.getByRole('link', { name: '开始阅读' }).click()
  await fits(mobile)
  await mobile.getByRole('button', { name: '扫描原图' }).click()
  await expect(mobile.getByRole('img', { name: 'PDF 第 18 页扫描原图' })).toBeVisible()
  await mobile.getByRole('link', { name: '互动实验', exact: true }).click()
  await fits(mobile)

  bookAssets.ocrPagesOpened = await checkBookText(await offlinePage(1365, 900))
  const sha = manifest.source.sha256
  const learningEngine = await checkLearningEngine({ offlinePage, url, evidence, sha })
  const engineering = await checkEngineeringLabs({ page: await offlinePage(1365, 900), mobile: await offlinePage(320, 840), url, evidence })
  const examPrep = await checkExam({ page, mobile, url, evidence, printedChapters, ocrPages })
  const lessons = await checkLessons({ page: await offlinePage(1365, 900), mobile, url, evidence, printed, printedChapters })
  assert.deepEqual(errors, [], '浏览器脚本错误')
  assert.deepEqual(network, [], '离线版发起了网络请求')
  writeFileSync(join(evidence, 'browser.json'), JSON.stringify({
    entry: 'dist/index.html', offline: true, browser: browser.version(), sectionTargetsChecked: 503,
    verifiedAt: new Date().toISOString(), entrySha256: digest(readFileSync(join(root, 'dist/index.html'))),
    bookSha256: sha, bookAssets,
    cases: ['目录与边界', '中文全文搜索', '原图', '笔记与进度恢复', '主题恢复', '键盘图示',
      '权衡点', '公式边界', '决策反馈', '测验成绩恢复', '闪卡', '移动端'],
    learningEngine, engineering, examPrep, lessons, errors, network,
  }, null, 2))
  console.log('通过离线浏览器检查。已核对 503 个目录跳转、四类交互样例、两项工程实验、' + examPrep.chapters.length + ' 章备考、' +
    lessons.chapters.reduce((sum, c) => sum + c.sections, 0) + ' 个正式课程小节，以及 ' +
    bookAssets.physicalPages + ' 页 OCR 和扫描原图。')
} finally {
  await browser.close()
}
