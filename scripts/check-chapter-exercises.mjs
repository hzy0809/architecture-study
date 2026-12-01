import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

async function checkSecurity(page, picker, cites) {
  await picker.selectOption('authorization')
  const lab = page.getByRole('region', { name: '授权与验签演练' })
  const result = lab.getByRole('status')
  // Two independent questions. An intact signed request may still be unauthorized.
  for (const [identity, allowed] of [['经办员', '提交草稿'], ['复核员', '批准发布']]) {
    await lab.getByRole('combobox', { name: '提交者身份' }).selectOption(identity)
    for (const action of ['提交草稿', '批准发布']) {
      await lab.getByRole('combobox', { name: '申请操作' }).selectOption(action)
      for (const material of ['original', 'edited', 'other']) {
        await lab.getByRole('combobox', { name: '收到的签名材料' }).selectOption(material)
        await expect(result).toContainText(action === allowed ? '权限符合' : '权限不足')
        await expect(result).toContainText(material === 'original' ? '验签通过' : '验签失败')
        await expect(result.getByRole('heading')).toHaveText(action === allowed && material === 'original' ? '接受申请' : '拒绝申请')
      }
    }
  }
  assert.deepEqual(await cites(lab), [172, 174, 175])
  await picker.selectOption('shared-keys')
  const keys = page.getByRole('region', { name: '共享密钥数量演练' })
  const users = keys.getByRole('spinbutton')
  for (const [n, pairs] of [['0', '0'], ['1', '0'], ['2', '1'], ['5', '10'], ['8', '28']]) {
    await users.fill(n)
    await expect(keys.getByRole('status').locator('strong')).toHaveText([pairs + ' 把共享密钥', n + ' 把主密钥'])
  }
  for (const invalid of ['', '-1', '1.5']) {
    await users.fill(invalid)
    await expect(keys.getByRole('status')).toContainText('非负整数')
    await expect(keys.getByRole('status').locator('strong')).toHaveCount(0)
  }
  assert.deepEqual(await cites(keys), [169])
}

async function checkTracing(page, picker, cites) {
  await picker.selectOption('trace')
  const lab = page.getByRole('region', { name: '需求双向追踪演练' })
  const coverage = lab.getByRole('status', { name: '追踪结果' })
  const source = name => lab.getByRole('checkbox', { name, exact: true })
  await expect(coverage).toContainText('T1 尚未关联来源需求')
  await source('R2 关联 T1').check()
  await expect(coverage).toContainText('T1 仅关联了错误的来源需求')
  await expect(coverage).toContainText('待补关联：R1 → T1')
  await source('R1 关联 T1').check()
  await expect(coverage).toContainText('两项需求均可找到相应设计与用例')
  await expect(coverage).toContainText('应移除与成果描述不符的关联 R2 → T1')
  await source('R2 关联 T1').uncheck()
  await expect(coverage).toContainText('每份成果均已追溯到正确的来源需求')

  const evidence = lab.getByRole('status', { name: '用例执行结果' })
  for (const [version, passed, exactBoundary] of [['strict', 2, '拒绝'], ['inclusive', 3, '允许'], ['old', 1, '拒绝']]) {
    await lab.getByRole('combobox', { name: '选择实现版本' }).selectOption(version)
    await expect(evidence).toHaveCount(0)
    await lab.getByRole('button', { name: '运行边界用例' }).click()
    await expect(evidence).toContainText('通过 ' + passed + ' / 3')
    await expect(evidence).toContainText('120 分钟 · 预期允许，实际' + exactBoundary)
  }
  assert.deepEqual(await cites(lab), [205, 207, 222])
}

async function checkAlgebra(page, picker, cites) {
  await picker.selectOption('relations')
  const lab = page.getByRole('region', { name: '选择与投影演练' })
  await lab.locator('summary').filter({ hasText: '教材表 6-2' }).click()
  const table = lab.getByRole('table', { name: '教材表 6-2 的供货记录' })
  // Transcribed independently from the original scan, physical p.247.
  const expected = [
    'S1 精益 20 天津 P1 200', 'S1 精益 20 天津 P2 300', 'S1 精益 20 天津 P3 480',
    'S2 盛锡 10 北京 P2 168', 'S2 盛锡 10 北京 P3 500',
    'S3 东方红 30 北京 P1 300', 'S3 东方红 30 北京 P2 280', 'S4 泰达 40 上海 P2 460',
  ]
  assert.deepEqual(await table.locator('tbody tr').evaluateAll(rows => rows.map(row =>
    [...row.cells].map(cell => cell.textContent).join(' '))), expected)
  const result = lab.getByRole('table', { name: '投影结果' })
  const rows = result.locator('tbody tr')
  await expect(rows).toHaveText(['天津', '北京', '上海'])
  const selected = lab.getByRole('status')
  await expect(selected).toContainText('从 8 条记录中选出 4 条')
  // Keep a different attribute and the repeated Beijing tuples split again.
  await lab.getByRole('combobox', { name: '投影保留的属性' }).selectOption({ label: '供应商号' })
  await expect(rows).toHaveText(['S1', 'S2', 'S3', 'S4'])
  await lab.getByRole('combobox', { name: '选择条件 · 零件号' }).selectOption('all')
  await lab.getByRole('combobox', { name: '投影保留的属性' }).selectOption({ label: '供应商号、零件号、供货量' })
  const quantity = lab.getByRole('spinbutton', { name: '选择条件 · 最低供货量' })
  await quantity.fill('500')
  await expect(rows.first().getByRole('cell')).toHaveText(['S2', 'P3', '500'])
  await expect(rows).toHaveCount(1)
  await quantity.fill('501')
  await expect(selected).toContainText('得到 0 条')
  await expect(result).toHaveCount(0)
  for (const bad of ['-1', '']) {
    await quantity.fill(bad)
    await expect(selected).toContainText('请输入非负的最低供货量')
    await expect(result).toHaveCount(0)
  }
  assert.deepEqual(await cites(lab), [242, 243, 247])
}

export async function checkChapterExercises(page, chapter, cites) {
  const picker = page.getByRole('combobox', { name: '选择实验', exact: true })
  if (chapter === 4) await checkSecurity(page, picker, cites)
  if (chapter === 5) await checkTracing(page, picker, cites)
  if (chapter === 6) await checkAlgebra(page, picker, cites)
}
