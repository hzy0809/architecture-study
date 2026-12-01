import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function checkQuality(page, picker, cite) {
  await picker.selectOption('quality-scenario')
  const lab = page.getByRole('region', { name: '质量属性场景六要素' })
  const check = lab.getByRole('button', { name: '核对六要素' })
  for (const [example, refs] of [['0', [289, 290]], ['1', [289]]]) {
    await lab.getByLabel('练习场景').selectOption(example)
    await check.click()
    await expect(lab.getByRole('status')).toContainText('0 / 6')
    const labels = ['刺激源', '刺激', '环境', '制品', '响应', '响应度量']
    const phrases = example === '0' ? ['外部购票用户', '提交场次查询', '售票高峰，服务处于正常模式', '余票查询服务', '返回余票数量', '95% 的查询在 200 毫秒内返回'] :
      ['内部存储节点', '主节点停止响应', '系统正在接受订单', '订单存储服务', '切换至可用副本并恢复接受订单', '从发现故障到恢复服务不超过 30 秒']
    for (const [i, label] of labels.entries()) await lab.getByLabel(label, { exact: true }).selectOption({ label: phrases[i] })
    await check.click()
    await expect(lab.getByRole('status')).toContainText('6 / 6')
    await expect(lab.getByRole('status')).toContainText(phrases[5])
    assert.deepEqual(await cite(lab), refs)
  }
  await picker.selectOption('tradeoff')
  await page.getByRole('button', { name: '提高级别' }).click()
  await page.getByLabel('消息有严格时延要求').check()
  await expect(page.locator('.act-insight')).toContainText('权衡点')
  await cite(page.locator('.act-lab'))
}

async function checkEvolution(page, picker, cite) {
  await picker.selectOption('stages')
  const lab = page.getByRole('region', { name: '大型网站十阶段演化' })
  const phases = lab.getByLabel('选择演化阶段')
  const next = lab.getByRole('button', { name: '下一阶段' })
  const pages = [370, 370, 370, 371, 372, 373, 374, 374, 375, 376]
  await expect(lab.getByRole('button', { name: '上一阶段' })).toBeDisabled()
  for (const [i, physical] of pages.entries()) {
    await expect(phases).toHaveValue(String(i))
    assert.ok((await cite(lab)).includes(physical))
    if (i === 4) await expect(lab.getByRole('list', { name: '请求或数据经过的节点' })).toContainText('复制至从库')
    if (i < pages.length - 1) await next.click()
  }
  await expect(next).toBeDisabled()
  await lab.getByRole('button', { name: '自动播放' }).click()
  await expect(phases).toHaveValue('0')
  await expect(phases).toHaveValue('1', { timeout: 8000 })
  await lab.getByRole('button', { name: '暂停播放' }).click()
  await picker.selectOption('distance')
  const metric = page.getByRole('region', { name: '架构质量属性距离演练' })
  await expect(metric.locator('output')).toHaveText('0.2') // sqrt(((8−12)/(8+12))²)
  await metric.getByLabel('新版 CCN').fill('8')
  await expect(metric.locator('output')).toHaveText('0')
  assert.deepEqual(await cite(metric), [367, 381])
  await metric.getByLabel('选择距离公式').selectOption('reliable')
  for (const [a, b, expected] of [['2', '6', '0.5'], ['6', '2', '0.5'], ['0', '1', '1']]) {
    await metric.getByLabel('旧版 可靠性度量值').fill(a)
    await metric.getByLabel('新版 可靠性度量值').fill(b)
    await expect(metric.locator('output')).toHaveText(expected)
  }
  await metric.getByLabel('新版 可靠性度量值').fill('0')
  await expect(metric.getByRole('status')).toContainText('分母为零')
  await metric.getByLabel('旧版 可靠性度量值').fill('-1')
  await expect(metric.locator('output')).toHaveCount(0)
  assert.deepEqual(await cite(metric), [368])
}

async function checkEdge(page, picker, cite) {
  await picker.selectOption('edge')
  const lab = page.getByRole('region', { name: '边云分拣时限演练' })
  const result = lab.getByRole('status', { name: '时限判定' })
  await expect(lab.locator('output')).toHaveText('22 毫秒')
  await lab.getByLabel('推理位置').selectOption('cloud')
  await expect(result).toContainText('超过时限')
  await expect(lab.locator('output')).toHaveText('72 毫秒')
  await lab.getByLabel('广域网往返（毫秒）').fill('28')
  await expect(result).toContainText('在时限内')
  await expect(lab.locator('output')).toHaveText('40 毫秒')
  await lab.getByLabel('广域网往返（毫秒）').fill('')
  await expect(result).toContainText('请输入')
  await lab.getByLabel('广域网可用').uncheck()
  await expect(result).toContainText('云端路径中断')
  await lab.getByLabel('推理位置').selectOption('edge')
  await expect(result).toContainText('本地继续分拣')
  assert.deepEqual(await cite(lab), [401, 402, 403, 404])
}

async function checkPaths(page, picker, cite) {
  await picker.selectOption('paths')
  const lab = page.getByRole('region', { name: '汇聚到核心的路径演练' })
  const result = lab.getByRole('status')
  const direct = lab.getByLabel('核心甲 ↔ 汇聚甲')
  await expect(result).toContainText('汇聚甲 → 核心甲，经过 1 条')
  await direct.check()
  await expect(result).toContainText('汇聚甲 → 核心乙 → 核心甲')
  await lab.getByLabel('核心乙 ↔ 汇聚甲').check()
  await expect(result).toContainText('已失去物理连通')
  await lab.getByLabel('核心与汇聚连接方式').selectOption('rectangle')
  await expect(direct).not.toBeChecked()
  await direct.check()
  await expect(result).toContainText('汇聚甲 → 汇聚乙 → 核心乙 → 核心甲')
  await lab.getByLabel('汇聚甲 ↔ 汇聚乙').check()
  await expect(result).toContainText('已失去物理连通')
  assert.deepEqual(await cite(lab), [643, 644, 645])
}

async function checkModels(page, picker, cite) {
  await picker.selectOption('security-model')
  const lab = page.getByRole('region', { name: 'BLP 与 Biba 读写判定' })
  // An information flow from low to high satisfies basic confidentiality.
  // Strict integrity permits the reverse direction. At equality both allow it.
  for (const op of ['read', 'write']) {
    await lab.getByLabel('访问操作').selectOption(op)
    for (let subject = 0; subject < 3; subject++) {
      await lab.getByLabel('主体级别').selectOption(String(subject))
      for (let object = 0; object < 3; object++) {
        await lab.getByLabel('客体级别').selectOption(String(object))
        const [source, target] = op === 'read' ? [object, subject] : [subject, object]
        await expect(lab.getByRole('status').getByRole('heading')).toHaveText([
          'BLP 机密性 · ' + (source <= target ? '允许' : '拒绝'),
          'Biba 完整性 · ' + (source >= target ? '允许' : '拒绝'),
        ])
      }
    }
  }
  assert.deepEqual(await cite(lab), [655, 656, 657])
}

async function checkReplay(page, picker, cite) {
  await picker.selectOption('replay')
  const lab = page.getByRole('region', { name: '历史数据重算演练' })
  const add = lab.getByRole('button', { name: '接收下一条实时事件' })
  const replay = lab.getByRole('button', { name: '重放至当前进度' })
  const switchView = lab.getByRole('button', { name: '切换到新视图' })
  const lambda = lab.getByRole('status').nth(1)
  const kappa = lab.getByRole('status').nth(2)
  await expect(switchView).toBeDisabled()
  await add.click(); await add.click()
  await expect(lambda).toContainText('235 + 90 = 325 元')
  await lab.getByRole('button', { name: '重算 Lambda 批视图' }).click()
  await expect(lambda).toContainText('215 + 55 = 270 元')
  await replay.click()
  await expect(kappa).toContainText('旧视图：325 元')
  await expect(switchView).toBeEnabled()
  await add.click()
  await expect(add).toBeDisabled()
  await expect(switchView).toBeDisabled()
  await replay.click(); await switchView.click()
  await expect(kappa).toContainText('新视图：370 元')
  await lab.getByRole('button', { name: '重置演练' }).click()
  await lab.getByLabel('Kappa 历史日志保留').selectOption('3')
  await add.click(); await add.click(); await add.click(); await replay.click()
  await expect(kappa).toContainText('300 元')
  await expect(kappa).toContainText('70 元')
  await expect(switchView).toBeDisabled()
  assert.deepEqual(await cite(lab), [696, 698, 699, 702, 703, 707])
}

async function checkEssay(page, picker, cite) {
  await picker.selectOption('essay-sequence')
  const lab = page.getByRole('region', { name: '论文解答顺序与时间分配' })
  const check = lab.getByRole('button', { name: '核对解答顺序' })
  await check.click()
  const status = lab.getByRole('status')
  await expect(status).toContainText('第 2 步可安排“论文构思”')
  await lab.getByRole('button', { name: '上移论文构思' }).click()
  await check.click()
  await expect(status).toContainText('示例顺序一致')
  await lab.getByRole('button', { name: '上移写正文' }).click()
  await check.click()
  await expect(status).toContainText('先写正文再写摘要')
  await lab.getByLabel('选择试题用时（分钟）').fill('6')
  await expect(status).toContainText('超出 3 分钟')
  await lab.getByLabel('写正文用时（分钟）').fill('')
  await expect(status).toContainText('整分钟数')
  assert.deepEqual(await cite(lab), [720, 726])
}

export async function checkAdvancedExercises(page, chapter, cite) {
  const picker = page.getByRole('combobox', { name: '选择实验', exact: true })
  if (chapter === 7) {
    await picker.selectOption('styles')
    await page.getByRole('button', { name: '查看管道', exact: true }).click()
    await page.getByRole('button', { name: '层次型', exact: true }).click()
    await expect(page.getByRole('button', { name: '查看中层' })).toHaveAttribute('aria-pressed', 'true')
    await cite(page.locator('.act-lab'))
  }
  if (chapter === 9) {
    await picker.selectOption('reliability')
    await page.getByLabel('到 t 为止的失效概率 F(t)').fill('0.125')
    await expect(page.locator('.act-result strong')).toHaveText('0.875 （87.5%）')
    await page.getByLabel('MTTR 平均恢复前时间（小时）').fill('12')
    await expect(page.locator('.act-calculation')).toContainText('112 小时')
    assert.deepEqual(await cite(page.locator('.act-lab')), [322, 323])
  }
  const checks = { 8: checkQuality, 10: checkEvolution, 11: checkEdge, 17: checkPaths, 18: checkModels, 19: checkReplay, 20: checkEssay }
  if (checks[chapter]) await checks[chapter](page, picker, cite)
}
