import assert from 'node:assert/strict'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { answers } from './full-course-answers.mjs'
import { checkSynthesisBrowser } from './check-synthesis.mjs'

const button = (p, name) => p.getByRole('button', { name, exact: true })
const counts = p => p.locator('.review-counts dd')
async function rate(p, grade) {
  await expect(p.locator('.review-answer')).toHaveCount(0)
  await button(p, '显示答案').click()
  await expect(p.locator('.review-answer > p')).not.toBeEmpty()
  await button(p, grade).click()
  await expect(p.locator('.review-answer')).toHaveCount(0)
}

async function reviewDays(page, url, evidence) {
  await page.clock.install({ time: new Date('2026-11-26T15:30:00Z') })
  await page.goto(url + '#overview')
  await page.getByRole('link', { name: '今日待复习 10 张' }).click()
  await expect(counts(page)).toHaveText(['0','10','0'])
  const first = await page.locator('#current-review-card').innerText()
  await rate(page, '忘记')
  await expect(page.locator('.review-receipt')).toContainText('已加入今日回练。下次到期 2026-11-27')
  const second = await page.locator('#current-review-card').innerText()
  await rate(page, '模糊')
  await page.reload()
  await expect(counts(page)).toHaveText(['0','8','2'])
  for (let i = 0; i < 8; i++) await rate(page, '掌握')
  await expect(page.locator('#current-review-card')).toHaveText(first)
  await rate(page, '掌握')
  await expect(page.locator('.review-receipt')).toContainText('本次复习完成。下次到期 2026-11-27')
  await expect(page.locator('#current-review-card')).toHaveText(second)
  await rate(page, '掌握')
  await expect(page.getByText('今天的队列已完成。')).toBeVisible()
  await page.goto(url + '#overview')
  await expect(page.getByRole('link', { name: '今日待复习 0 张' })).toBeVisible()
  await page.clock.fastForward(31 * 60 * 1000)
  await page.getByRole('link', { name: '今日待复习 20 张' }).click()
  await expect(counts(page)).toHaveText(['10','10','0'])
  await expect(page.locator('#current-review-card')).toHaveText(first)
  await rate(page, '掌握')
  await expect(page.locator('#current-review-card')).toHaveText(second)
  await button(page, '显示答案').click()
  await page.screenshot({ path: join(evidence, 'learning-queue.png') })
  await button(page, '掌握').click()
  await page.goto(url + '#lesson-1/cards')
  for (const [term, due] of [[first,'2026-11-28'],[second,'2026-12-03']]) {
    const card = page.locator('.act-card').filter({ has: page.getByText(term, { exact: true }) }).first()
    await card.locator('button[aria-expanded]').click()
    await expect(card.locator('time')).toHaveAttribute('datetime', due)
    await expect(card.getByRole('button', { name: '掌握', exact: true })).toHaveCount(0)
  }
  // The same dated/sourced term occurs in both the chapter and the older introductory activity.
  await page.goto(url + '#lab-quality')
  const shared = page.locator('.act-card').filter({ has: page.getByText('敏感点', { exact: true }) })
  await shared.locator('button[aria-expanded]').click()
  await button(shared, '掌握').click()
  await page.goto(url + '#lesson-8/cards')
  await shared.locator('button[aria-expanded]').click()
  await expect(shared.locator('time')).toHaveAttribute('datetime', '2026-11-28')
  return { zone: 'Asia/Shanghai', newPerDay: 10, dueAfterMidnight: 10, recoveryDates: ['2026-11-28','2026-12-03'], sharedTerm: '敏感点' }
}

async function diagnostics(page, url, evidence, sha) {
  await page.goto(url + '#mastery')
  await expect(page.locator('.diagnosis-domain-table tbody tr')).toHaveCount(11)
  await expect(page.locator('.diagnosis-radar-dot')).toHaveCount(0)
  const key = 'architecture-study-v1:' + sha
  const previous = { lessonAttempts: { 7: { submitted: true, answers: { ...answers[7], 0: 0 } }, 12: { submitted:false, answers:{0:1} } }, scores: { 'lesson-7': {correct:6,total:7}, formula:{correct:2,total:2} } }
  await page.evaluate(({ key, previous }) => localStorage.setItem(key, JSON.stringify(previous)), { key, previous })
  await page.reload()
  await expect(page.locator('.diagnosis-metrics')).toContainText('6 / 7 题')
  await expect(page.locator('.diagnosis-metrics')).toContainText('7 / 169')
  await expect(page.locator('.diagnosis-radar-dot')).toHaveCount(1)
  const notebook = () => page.goto(url + '#mistakes')
  await notebook()
  const entries = page.locator('.diagnosis-mistake')
  await expect(entries).toHaveCount(1)
  await button(entries,'重练').click()
  await expect(entries.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(entries.locator('.diagnosis-feedback')).toHaveCount(0)
  await entries.getByRole('radio').nth(0).check()
  await button(entries,'提交重练').click()
  await expect(entries.locator('.diagnosis-feedback')).toContainText('仍待巩固')
  await button(entries,'再练一次').click()
  await entries.getByRole('radio').nth(1).check()
  await button(entries,'提交重练').click()
  await expect(entries.locator('.diagnosis-feedback')).toContainText('已巩固')
  await page.reload()
  await expect(entries).toHaveCount(0)
  await page.getByRole('button', { name:/已巩固/ }).click()
  await expect(entries).toHaveCount(1)
  await expect(entries.locator('summary')).toContainText('3 次')
  await page.goto(url + '#lesson-7/quiz')
  await expect(page.getByText('本次成绩：6 / 7')).toBeVisible()
  await page.goto(url + '#lab-formula')
  for (const name of ['1 + F(t)', '0.2']) await page.getByRole('radio', { name, exact:true }).check()
  await button(page,'提交答案').click()
  await page.goto(url + '#lesson-12/quiz')
  const questions = page.locator('fieldset.act-question')
  for (const [i, choice] of answers[12].entries()) await questions.nth(i).getByRole('radio').nth(choice).check()
  await button(page, '提交答案').click()
  await page.goto(url + '#mastery')
  await expect(page.locator('.diagnosis-metrics')).toContainText('18 / 169')
  await expect(page.locator('.diagnosis-metrics')).toContainText('16 / 18')
  const quality = page.getByRole('row', { name:/质量与演化/ })
  await expect(quality.getByRole('cell').first()).toHaveText('0%0 / 2 题')
  await expect(page.getByRole('row', {name:/安全基础/}).getByRole('cell').first()).toHaveText('未测')
  await expect(page.locator('.diagnosis-radar-dot')).toHaveCount(3)
  await page.getByLabel('教材范围').selectOption('lower')
  await expect(page.locator('.diagnosis-metrics')).toContainText('9 / 72')
  await expect(page.locator('.diagnosis-part')).toHaveCount(1)
  await page.goto(url + '#overview')
  await expect(page.locator('.study-snapshot')).toContainText('2 题待重练')
  await expect(page.locator('.study-snapshot')).toContainText('已测 18 题')

  // Exercise the six lower-Part axes through actual lesson submissions and compare
  // each plotted distance with its independently chosen number of correct answers.
  const sample = [[12, answers[12].length], [14, 3], [16, 1], [18, 0], [19, answers[19].length - 1], [20, 2]]
  for (const [chapter, correct] of sample.slice(1)) {
    await page.goto(url + '#lesson-' + chapter + '/quiz')
    const fields = page.locator('fieldset.act-question')
    for (const [index, answer] of answers[chapter].entries()) {
      const choice = index < correct ? answer : answer === 0 ? 1 : 0
      await fields.nth(index).getByRole('radio').nth(choice).check()
    }
    await button(page, '提交答案').click()
    await expect(page.getByText('本次成绩：' + correct + ' / ' + answers[chapter].length)).toBeVisible()
  }
  await page.goto(url + '#mastery')
  const chart = page.getByRole('region', { name:'下篇', exact:true })
  await expect(chart.locator('.diagnosis-radar-area')).toHaveCount(1)
  const fractions = await chart.locator('svg').evaluate(svg => {
    const polygon = svg.querySelector('.diagnosis-radar-area').points
    return Array.from(svg.querySelectorAll('line.diagnosis-radar-grid'), (axis, index) => {
      const { x, y } = polygon.getItem(index)
      const cx = axis.x1.baseVal.value, cy = axis.y1.baseVal.value
      return Math.hypot(x - cx, y - cy) / Math.hypot(axis.x2.baseVal.value - cx, axis.y2.baseVal.value - cy)
    })
  })
  const lowerRadar = sample.map(([chapter, correct]) => ({ chapter, correct, total: answers[chapter].length }))
  assert.equal(fractions.length, lowerRadar.length)
  lowerRadar.forEach(({ correct, total }, i) => assert.ok(Math.abs(fractions[i] - correct / total) < 0.001))
  await page.screenshot({ path:join(evidence,'learning-mastery.png') })
  return { imported: 7, measured:18, correct:16, pending:2, chapterOriginalGrade:[6,7], total:169, domains:11, lowerRadar }
}

export async function checkLearningEngine({ offlinePage, url, evidence, sha }) {
  const review = await reviewDays(await offlinePage(1280, 850, 'Asia/Shanghai'), url, evidence)
  const mastery = await diagnostics(await offlinePage(1365, 900), url, evidence, sha)
  const synthesis = await checkSynthesisBrowser({page:await offlinePage(1280,800),url,evidence})
  return { review, mastery, synthesis }
}
