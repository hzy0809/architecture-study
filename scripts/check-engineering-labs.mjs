import assert from 'node:assert/strict'
import { join } from 'node:path'
import { expect } from '@playwright/test'

const simulator = '系统架构演进与故障推演沙盘'
const workshop = '案例分析与架构决策实战工坊'
const workshopKeys = [
  { title: '网站更新后读到旧状态', clues: [/主库事务已提交/, /从库只读到第 23 版/, /确认页必须显示/, /公开列表需支撑每秒/],
    strategy: 'targeted-read', test: 'delay-and-load', pages: [289, 290, 370, 372] },
  { title: '检验单的业务确认', clues: [/实验室业务消费者当时暂停/, /仍未收到应用确认/, /业务单号保持不变/, /一张单最多落地一份任务/],
    strategy: 'business-state', test: 'lost-confirmation', pages: [289, 459, 460, 461] },
  { title: '主备接管与双写风险', clues: [/心跳链路连续丢了/, /旧主机的存量会话/, /原子授予新的独占写入令牌/, /写权不明转只读/],
    strategy: 'exclusive-writer', test: 'partition-and-crash', pages: [289, 290, 336] },
]

async function fits(page) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '窄屏页面超出视口')
}

async function chinese(page) {
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-CN')
  const copy = await page.locator('.engineering-workbench').evaluate(element => [
    element.innerText, ...[...element.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')),
    ...[...element.querySelectorAll('svg title, svg desc, svg text')].map(e => e.textContent),
  ].join(' '))
  assert.doesNotMatch(copy, /[a-zA-Z\uFFFD]/, '新实验出现未翻译文案或乱码')
  assert.match(copy, /[\p{Script=Han}]{3}/u)
}

async function checkDiagram(page) {
  const diagram = page.getByRole('img', { name: '当前架构的读写路径' })
  await expect(diagram).toBeVisible()
  const state = await diagram.evaluate(svg => {
    const nodes = [...svg.querySelectorAll('.evo-node')]
    const boxes = nodes.map(node => node.querySelector('rect').getBBox())
    const labelsFit = nodes.every((node, index) => [...node.querySelectorAll('text')].every(text => {
      const t = text.getBBox(), r = boxes[index]
      return t.width > 0 && t.height > 0 && t.x >= r.x && t.x + t.width <= r.x + r.width &&
        t.y >= r.y && t.y + t.height <= r.y + r.height + 1
    }))
    const edges = [...svg.querySelectorAll('.evo-edge')]
    const connected = edges.every(edge => {
      const end = edge.getPointAtLength(edge.getTotalLength())
      const id = edge.getAttribute('marker-end')?.match(/^url\(#(.+)\)$/)?.[1]
      return id && svg.querySelector('marker[id="' + id + '"]') && edge.getTotalLength() > 0 &&
        boxes.some(r => end.x >= r.x && end.x <= r.x + r.width && Math.abs(end.y - r.y) <= 2)
    })
    const label = svg.querySelector('.evo-node text')
    const labelPixels = parseFloat(getComputedStyle(label).fontSize) * label.getScreenCTM().a
    return { nodes: nodes.length, edges: edges.length, labelsFit, connected, labelPixels, width: svg.getBoundingClientRect().width }
  })
  assert.ok(state.nodes >= 3 && state.edges >= state.nodes - 1 && state.width > 160)
  assert.ok(state.labelPixels >= 12, '窄屏图示的构件名称须保持可读字号')
  assert.ok(state.labelsFit, '图中中文文字超出节点')
  assert.ok(state.connected, '连线须有本图内的箭头，终点须落在下游构件上沿')
  return state
}

async function scan(page, source) {
  await expect(page.getByLabel('PDF 页码')).toHaveValue(String(source))
  await page.getByRole('button', { name: '扫描原图' }).click()
  await expect.poll(() => page.getByRole('img', { name: 'PDF 第 ' + source + ' 页扫描原图' })
    .evaluate(img => img.complete ? img.naturalWidth : 0)).toBeGreaterThan(500)
}

function button(page, name) { return page.getByRole('button', { name, exact: true }) }
function check(page, name) { return page.getByRole('checkbox', { name, exact: true }) }
function metric(page, name) {
  return page.locator('.evo-metrics > div').filter({ has: page.getByText(name, { exact: true }) }).locator('dd strong')
}
async function ledger(page, expected) {
  const values = await page.locator('.evo-counts dd').allInnerTexts()
  assert.deepEqual(values.map(s => Number(s.replaceAll(',', ''))), expected, '完成、待提交、拒绝、失败四项归账')
}

async function checkSimulator(page, url, evidence) {
  const diagrams = {}
  await page.goto(url + '#overview')
  await page.getByRole('button', { name: new RegExp(simulator) }).click()
  await expect(page.getByRole('heading', { name: simulator, level: 1 })).toBeVisible()
  await chinese(page)
  await ledger(page, [1000, 0, 0, 0])
  diagrams.baseline = await checkDiagram(page)
  await expect(metric(page, '吞吐量')).toHaveText('100')
  await button(page, '每秒 1 万 次请求').click()
  await expect(metric(page, '吞吐量')).toHaveText('1,600')
  await expect(metric(page, '系统可用性')).toHaveText('16')
  await button(page, '每秒 10 万 次请求').click()
  await expect(metric(page, '系统可用性')).toHaveText('1.6')
  await ledger(page, [16000, 0, 0, 984000])
  await page.getByLabel('每秒请求数', { exact: true }).fill('100001')
  await expect(page.getByRole('status')).toContainText('当前按每秒 100,000 次推演')
  await page.getByLabel('每秒请求数', { exact: true }).fill('101')
  await ledger(page, [1010, 0, 0, 0])
  await button(page, '重置推演').click()

  await check(page, '缓存雪崩').check()
  await expect(page.locator('.evo-incidents')).toContainText('无适用路径')
  await check(page, '多级缓存').check()
  await expect(page.locator('.evo-observations')).toContainText('实际回源读 645 条')
  await expect(page.locator('svg.evo-topology .is-impaired')).toHaveCount(2)
  diagrams.cache = await checkDiagram(page)
  await check(page, '缓存雪崩').uncheck()
  await expect(page.locator('.evo-observations')).toContainText('一级查询 700 次、命中 350 次；二级查询 350 次、命中 210 次')
  await check(page, '缓存穿透').check()
  await expect(page.locator('.evo-incidents')).toContainText('实际查到存储 245 条')
  await check(page, '限流熔断').check()
  await expect(page.locator('.evo-incidents')).toContainText('入口拦下 245 条，实际查到存储 0 条')
  await button(page, '重置推演').click()

  await check(page, '读写分离').check()
  await check(page, '主从延迟').check()
  await expect(metric(page, '一致性代价')).toHaveText('60')
  await button(page, '以当前架构为对照').click()
  await check(page, '多级缓存').check()
  await expect(metric(page, '一致性代价')).toHaveText('12')
  await expect(page.locator('.evo-metrics > div').filter({ hasText: '一致性代价' })).toContainText('减少 48 个百分点')
  await page.getByLabel('比较策略').selectOption('cache')
  const cost = page.getByRole('row', { name: /一致性代价/ })
  await expect(cost.getByRole('cell')).toHaveText(['60', '12', '减少 48 个百分点'])
  await expect(page.locator('.evo-trade-notes')).toContainText('实际回源由 700 次变为 140 次')
  await page.getByText('验算这个敏感点', { exact: true }).click()
  await expect(page.locator('.evo-trial')).toContainText('由 140 条变为 645 条')
  await page.reload()
  await expect(page.locator('.evo-compare-caption')).toContainText('相同流量与故障设置下的对照 · 读写分离')
  await expect(metric(page, '一致性代价')).toHaveText('12')
  await check(page, '异步队列削峰').check()
  await check(page, '异地多活').check()
  await check(page, '网络分区').check()
  await ledger(page, [700, 0, 300, 0])
  await expect(metric(page, '一致性代价')).toHaveText('0')
  await expect(page.locator('.evo-observations')).toContainText('地域快照 140 条')
  await expect(page.locator('.evo-observations')).toContainText('入队 0 条')
  diagrams.partition = await checkDiagram(page)
  await button(page, '重置推演').click()
  await check(page, '单点故障').check()
  await ledger(page, [0, 0, 0, 1000])
  await expect(metric(page, '响应延迟')).toHaveText('无样本')
  await expect(metric(page, '一致性代价')).toHaveText('无样本')
  await check(page, '异地多活').check()
  await ledger(page, [740, 0, 0, 260])
  await button(page, '查看第 2 秒').click()
  await expect(page.locator('.evo-tick-reading')).toContainText('失败 130 条')
  await button(page, '查看第 3 秒').click()
  await expect(page.locator('.evo-tick-reading')).toContainText('到达 92 条，完成 92 条')
  await button(page, '重置推演').click()
  await check(page, '异步队列削峰').check()
  await ledger(page, [977, 23, 0, 0])
  await button(page, '查看第 3 秒').click()
  await expect(page.locator('.evo-tick-reading')).toContainText('到达 92 条，完成 130 条（提交写 60 条）')
  await page.reload()
  await expect(button(page, '查看第 3 秒')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '重置推演').click()
  await expect(button(page, '查看第 1 秒')).toHaveAttribute('aria-pressed', 'true')
  await button(page, '每秒 1 万 次请求').click()
  await check(page, '限流熔断').check()
  await expect(page.locator('.evo-observations')).toContainText('开启 2 次')
  await expect(page.locator('.evo-observations')).toContainText(/熔断短路 [1-9]/)

  for (const t of ['读写分离', '多级缓存', '异步队列削峰', '分库分表', '异地多活', '缓存雪崩', '主从延迟']) await check(page, t).check()
  await expect(page.locator('.evo-topology')).toContainText('四个主库分片')
  await expect(metric(page, '运维复杂度')).toHaveText('16')
  diagrams.allTactics = await checkDiagram(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: join(evidence, 'engineering-evolution.png') })
  await fits(page)
  await page.locator('.evo-assumptions summary').click()
  await chinese(page)
  const sources = await page.locator('.evo-assumptions a').evaluateAll(links =>
    [...new Set(links.map(a => Number(a.hash.slice(6))))].sort((a, b) => a - b))
  assert.deepEqual(sources, [293, 370, 371, 372, 374, 502, 505, 523, 691, 692])
  for (const source of sources) {
    const assumptions = page.locator('.evo-assumptions')
    if (!(await assumptions.evaluate(d => d.open))) await assumptions.locator('summary').click()
    await assumptions.locator('a[href="#page-' + source + '"]').first().click()
    await scan(page, source)
    await page.goBack()
    await expect(metric(page, '运维复杂度')).toHaveText('16')
  }
  return { diagrams, sources, controls: { presetLoads: [100, 10_000, 100_000], faultSwitches: 5, tacticSwitches: 6 } }
}

async function checkWorkshop(page, url, evidence) {
  await page.getByLabel('切换实验').selectOption('workshop')
  await expect(page.getByRole('heading', { name: workshop, level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '评分与反馈' })).toHaveCount(0)
  await button(page, '提交决策').click()
  await expect(page.getByRole('alert')).toHaveText('请选择架构策略。')
  const first = page.getByRole('button', { name: workshopKeys[0].clues[0] })
  await first.focus()
  await page.keyboard.press('Space')
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  const reasoning = '比较相同负载下的版本、确认状态和存储记录，出现反例就重新选择。'
  await page.getByLabel('决策理由', { exact: true }).fill(reasoning)
  await button(page, workshopKeys[1].title).click()
  await expect(page.getByLabel('决策理由', { exact: true })).toHaveValue('')
  await button(page, workshopKeys[0].title).click()
  await page.reload()
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('决策理由', { exact: true })).toHaveValue(reasoning)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: join(evidence, 'engineering-workshop.png') })
  const sources = new Set()
  const cases = []
  for (const c of workshopKeys) {
    await button(page, c.title).click()
    await chinese(page)
    const clues = page.locator('.workshop-clue')
    await expect(clues).toHaveCount(6)
    for (const clue of await clues.all()) if ((await clue.getAttribute('aria-pressed')) === 'false') await clue.click()
    await page.locator('input[value="' + c.strategy + '"]').check()
    await page.locator('input[value="' + c.test + '"]').check()
    await page.getByLabel('决策理由', { exact: true }).fill('  ')
    await button(page, '提交决策').click()
    await expect(page.getByRole('alert')).toHaveText('请先写下决策理由。')
    await page.getByLabel('决策理由', { exact: true }).fill(reasoning)
    await button(page, '提交决策').click()
    await expect(page.getByLabel('得分 6 分，满分 8 分')).toBeVisible()
    await expect(page.getByText('误标背景信息', { exact: true })).toHaveCount(2)
    await button(page, '修改后重试').click()
    for (const clue of await clues.all()) {
      const label = await clue.innerText()
      if (!c.clues.some(pattern => pattern.test(label))) await clue.click()
    }
    await button(page, '提交决策').click()
    await expect(page.getByLabel('得分 8 分，满分 8 分')).toBeVisible()
    await expect(page.locator('.workshop-learner-reasoning')).toHaveText(reasoning)
    await expect(page.locator('.workshop-reflection li')).toHaveCount(3)
    await chinese(page)
    const caseSources = await page.locator('.workshop-feedback a').evaluateAll(links =>
      [...new Set(links.map(a => Number(a.hash.slice(6))))].sort((a, b) => a - b))
    assert.deepEqual(caseSources, c.pages)
    for (const source of caseSources) {
      if (sources.has(source)) continue
      await page.locator('.workshop-feedback a[href="#page-' + source + '"]').first().click()
      await scan(page, source)
      await page.goBack()
      await expect(page.getByLabel('得分 8 分，满分 8 分')).toBeVisible()
      await expect(page.locator('.workshop-learner-reasoning')).toHaveText(reasoning)
      sources.add(source)
    }
    cases.push({ title: c.title, clues: c.clues.length, bothChoicesCorrect: true, allMarkedScore: 6, correctedScore: 8, caseSources })
  }
  await button(page, '修改后重试').click()
  for (const clue of await page.locator('.workshop-clue').all()) {
    if ((await clue.getAttribute('aria-pressed')) === 'true') await clue.click()
  }
  await page.locator('input[value="probe-count"]').check()
  await page.locator('.workshop-decisions fieldset').first().getByRole('radio').first().check()
  await button(page, '提交决策').click()
  await expect(page.getByLabel('得分 0 分，满分 8 分')).toBeVisible()
  await expect(page.getByText('漏掉关键线索', { exact: true })).toHaveCount(4)
  await expect(page.getByText('参考选择', { exact: true })).toHaveCount(2)
  await chinese(page)
  await page.goto(url + '#search')
  await page.getByRole('searchbox').fill('业务确认')
  await page.locator('a[href="#lab-workshop"]').click()
  await expect(page.getByRole('heading', { name: workshop, level: 1 })).toBeVisible()
  const chapterSections = [
    ['8.2.1', simulator], ['10.6', simulator], ['10.6.3', simulator], ['10.6.7', simulator],
    ['14.2.2', simulator], ['19.1', simulator], ['8.1.3', workshop], ['9.4', workshop],
    ['9.4.4', workshop], ['12.4.2', workshop], ['10.6.5', workshop], ['10.6.5', simulator],
  ]
  for (const [section, title] of chapterSections) {
    await page.goto(url + '#lesson-' + section.split('.')[0] + '/' + section)
    await expect(page.getByRole('link', { name: title })).toHaveAttribute('href', title === simulator ? '#lab-evolution' : '#lab-workshop')
  }
  await page.getByRole('link', { name: simulator }).click()
  await expect(page.getByRole('heading', { name: simulator, level: 1 })).toBeVisible()
  return { cases, sources: [...sources].sort((a, b) => a - b) }
}

export async function checkEngineeringLabs({ page, mobile, url, evidence }) {
  const evolution = await checkSimulator(page, url, evidence)
  const diagnosis = await checkWorkshop(page, url, evidence)
  await mobile.goto(url + '#lab-evolution')
  await button(mobile, '切换深色主题').click()
  await expect(mobile.locator('html')).toHaveAttribute('data-theme', 'dark')
  for (const name of ['主从延迟', '读写分离', '异地多活', '多级缓存']) await check(mobile, name).check()
  await expect(metric(mobile, '一致性代价')).toHaveText('12')
  await button(mobile, '查看本次结果').click()
  await expect(mobile.locator('#evo-results-title')).toBeFocused()
  await button(mobile, '调整推演条件').click()
  await expect(mobile.locator('#evo-input-title')).toBeFocused()
  await checkDiagram(mobile)
  await fits(mobile)
  await chinese(mobile)
  await mobile.locator('.evo-paths').screenshot({ path: join(evidence, 'engineering-topology-mobile.png') })
  await mobile.getByLabel('切换实验').selectOption('workshop')
  await button(mobile, workshopKeys[2].title).click()
  await mobile.getByRole('button', { name: workshopKeys[2].clues[0] }).click()
  await expect(mobile.locator('.workshop-marked')).toHaveText('已标记 1 条线索')
  await fits(mobile)
  await chinese(mobile)
  return { evolution, diagnosis, locale: 'zh-CN', desktopWidth: page.viewportSize().width, mobileWidth: mobile.viewportSize().width }
}
