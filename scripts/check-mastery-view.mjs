import assert from 'node:assert/strict'
import { join } from 'node:path'
import { chromium, expect } from '@playwright/test'

const [url = new URL('../dist/index.html', import.meta.url).href, screenshots] = process.argv.slice(2)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 345, height: 790 }, offline: url.startsWith('file:'), isMobile: true, hasTouch: true })
const errors = []
page.on('pageerror', error => errors.push(error.message))

async function noHorizontalOverflow() {
  assert.equal(await page.locator('.diagnosis-root').evaluate(root => root.scrollWidth <= root.clientWidth + 1), true)
}

async function screenshot(name, scope = page) {
  if (screenshots) await scope.screenshot({ path: join(screenshots, name + '.png') })
}

try {
  await page.goto(`${url}#mastery`)
  await expect(page.getByRole('heading', { name: '知识掌握度' })).toBeVisible()
  const upper = page.getByRole('table', { name: '上篇各领域答题结果' })
  const lower = page.getByRole('table', { name: '下篇各领域答题结果' })
  const architectureRow = upper.getByRole('row', { name: /架构与风格/ })
  const radar = page.getByRole('region', { name: '上篇', exact: true }).locator('figure')
  await expect(architectureRow.getByRole('cell').first()).toHaveText('未测')
  await expect(lower).toBeVisible()
  await expect(radar.locator('circle')).toHaveCount(0)
  await noHorizontalOverflow()
  await screenshot('mastery-unmeasured', radar)

  await page.getByRole('link', { name: '前往第 1 章章末测验', exact: true }).click()
  for (const [index, wrong] of [0, 1, 1, 2, 0, 1].entries()) {
    await page.locator('.act-question').nth(index).getByRole('radio').nth(wrong).check()
  }
  await page.getByRole('button', { name: '提交答案' }).click()
  await expect(page.getByRole('status')).toContainText('0 / 6')
  await page.evaluate(() => { window.location.hash = '#mastery' })

  await expect(architectureRow.locator('td strong')).toHaveText('0%')
  await expect(architectureRow.getByRole('cell').first()).toContainText('0 / 6 题')
  await expect(architectureRow.getByRole('cell').last()).toContainText('6 / 15 题')
  await expect(radar.locator('circle')).toHaveCount(1)
  await expect(radar.locator('circle')).toHaveAttribute('cx', '180')
  await expect(radar.locator('circle')).toHaveAttribute('cy', '128')
  await screenshot('mastery-measured-zero', radar)
  await page.getByRole('combobox', { name: '教材范围' }).selectOption('lower')
  await expect(upper).toHaveCount(0)
  await expect(lower).toBeVisible()
  await expect(lower.locator('td strong')).toHaveText(Array(6).fill('未测'))
  await page.getByRole('link', { name: '前往错题本' }).click()

  await expect(page.getByRole('heading', { name: '错题本' })).toBeVisible()
  const entry = page.getByRole('article', { name: '教材所引的架构定义包括哪组内容？' })
  await expect(entry).toBeVisible()
  await entry.getByRole('button', { name: '重练', exact: true }).click()
  await expect(entry.getByRole('status')).toHaveCount(0)
  await expect(entry.getByRole('radio').first()).toBeFocused()
  await expect(entry.getByRole('button', { name: '提交重练' })).toBeDisabled()
  await entry.getByRole('radio').nth(0).check()
  await expect(entry.getByRole('status')).toHaveCount(0)
  await entry.getByRole('button', { name: '提交重练' }).click()
  await expect(entry.getByRole('status')).toContainText('答错了，仍待巩固')
  await expect(entry.getByRole('status')).toContainText('参考答案：系统组件、彼此及环境的关系，以及设计与演化原则')
  await expect(entry.getByRole('link', { name: /PDF 第 19 页/ })).toHaveAttribute('href', '#page-19')
  await entry.getByRole('button', { name: '再练一次' }).click()
  await expect(entry.getByRole('status')).toHaveCount(0)
  await entry.getByRole('radio').nth(1).check()
  await entry.getByRole('button', { name: '提交重练' }).click()
  await expect(entry.getByRole('status')).toContainText('答对了，已巩固')
  await noHorizontalOverflow()
  await screenshot('mistake-corrected', entry)
  await entry.getByRole('button', { name: '收起结果' }).click()
  await expect(entry).toHaveCount(0)
  await page.getByRole('group', { name: '错题状态' }).getByRole('button', { name: '已巩固 1' }).click()
  await expect(entry.locator('summary')).toHaveText('作答记录（3 次）')

  await page.getByRole('link', { name: '查看知识掌握度' }).click()
  await expect(architectureRow.locator('td strong')).toHaveText('17%')
  await expect(architectureRow.getByRole('cell').first()).toContainText('1 / 6 题')
  await page.getByRole('link', { name: '前往第 1 章章末测验', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('0 / 6')
  assert.deepEqual(errors, [])
  console.log('345 px Chromium 移动端检查通过：空轴与实测 0%、教材筛选、重练反馈与出处、作答历史、原测验分数')
} finally {
  await browser.close()
}
