import assert from 'node:assert/strict'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { checkChapterExercises } from './check-chapter-exercises.mjs'
import { checkAdvancedExercises } from './check-advanced-exercises.mjs'
import { answers as advancedAnswers, scenarios as advancedScenarios } from './full-course-answers.mjs'

// These expectations use the printed TOC and worked answers, independently
// of the runtime lesson catalog and its marked correct options.
const scenarios = {
  ...advancedScenarios,
  1: ['结构模型', '动态模型', '过程模型', '框架模型'],
  2: ['系统上下文切换', '网络时延及抖动', 'Web 响应延迟与并发连接'],
  3: ['TPS', 'MIS', 'DSS'],
  4: ['依据主体、病历和操作检查授权策略', '用可信签发方公钥验证消息和签名', '签名并为预期接收方另行加密', '保存观测并按预案保护关键服务和恢复'],
  5: ['先做限定范围的界面原型并观察、确认规则', '描述提议、分析影响和成本，授权方决定后更新并追踪', '核对语义与性能，评估适配器并做集成验证'],
  6: ['选课关系含学号、课程号及成绩，以两号为组合码', '将学期加入唯一性约束，并确认学期标识语义', '测量查询计划与读写负载，评估课程号索引', 'JDBC配各数据库驱动并测试SQL差异'],
}
const answers = {
  ...advancedAnswers,
  1: [1, 2, 0, 3, 1, 2],
  2: [1, 0, 2, 3, 1, 2, 0, 3, 1, 2, 1],
  3: [1, 0, 2, 3, 1, 0, 1, 2],
  4: [0, 1, 2, 3, 0, 1, 2, 3],
  5: [1, 2, 0, 3, 1, 2, 0],
  6: [1, 2, 0, 3, 1, 0, 2, 1, 2],
}

// One observable consequence and its original PDF page per restored example.
const workedSections = {
  '2.3.4': [54, '105–113'], '2.9.3': [118, '40 + 60/2 = 70'],
  '6.2.3': [248, 'S4'], '8.3.3': [316, '三类涉众各投5票'],
  '10.7.4': [381, '1.538'], '12.3.1': [447, 'R-07 v2'], '12.4.2': [461, '应用确认'],
  '13.4.2': [483, 'allowLegacyFallback'], '13.4.5': [487, 'rollback'],
  '16.2.2': [572, '70–75'], '17.5.1': [643, '1150 Mb/s'],
}

// Textbook comparison tables can span scans or combine rows in the course.
const comparisonExamples = {
  '2/table-6': [4, ['应用层、表示层、会话层', '数据链路层、物理层']],
  '8/table-5': [7, ['概念一致性', '可修改性']],
  '16/table-4': [5, ['分区存储', '虚拟存储']],
  '16/table-5': [4, ['SQLite', 'Berkeley DB', 'Firebird', 'eXtremeDB']],
  '17/table-4': [4, ['倒 U 形', 'VRRP', '三角形']],
}

async function countCitations(container, pages, from, to) {
  const refs = await container.locator('.lesson-sources a, .act-reference').evaluateAll(nodes =>
    nodes.map(node => {
      const physical = Number(/PDF 第 (\d+) 页/.exec(node.textContent)?.[1])
      return { physical, href: node.getAttribute('href') }
    }))
  assert.ok(refs.length > 0, '教材出处缺失')
  for (const { physical, href } of refs) {
    assert.ok(physical >= from && physical <= to, '出处跨出本章 ' + physical)
    if (href) assert.equal(href, '#page-' + physical)
    pages.add(physical)
  }
  return refs.map(ref => ref.physical)
}

async function checkFormulas(page) {
  const picker = page.getByRole('combobox', { name: '选择实验', exact: true })
  await picker.selectOption('channel')
  const channel = page.getByRole('region', { name: '香农公式演练' })
  const capacity = channel.locator('output')
  await expect(capacity).toHaveText('6,000 b/s')
  await channel.getByLabel('带宽 B（Hz）').fill('6000')
  await expect(capacity).toHaveText('12,000 b/s')
  await channel.getByLabel('信号平均功率 S（W）').fill('0')
  await expect(capacity).toHaveText('0 b/s')
  await channel.getByLabel('噪声平均功率 N（W）').fill('0')
  await expect(channel.getByRole('status')).toContainText('噪声功率必须大于零')
  await expect(capacity).toHaveCount(0)
  await channel.getByRole('button', { name: '输入分贝值' }).click()
  await channel.getByLabel('带宽 B（Hz）').fill('1')
  await channel.getByLabel('信噪比（dB）').fill('0')
  await expect(capacity).toHaveText('1 b/s')
  await channel.getByLabel('信噪比（dB）').fill('-10')
  await expect(capacity).toHaveText('0.1375 b/s')
  await channel.getByLabel('带宽 B（Hz）').fill('0')
  await expect(capacity).toHaveText('0 b/s')
  await channel.getByLabel('带宽 B（Hz）').fill('')
  await expect(capacity).toHaveCount(0)
  await expect(channel.locator('.lesson-sources a')).toHaveAttribute('href', '#page-75')

  await picker.selectOption('speedup')
  const amdahl = page.getByRole('region', { name: '阿姆达尔定律演练' })
  const result = amdahl.locator('output')
  await expect(amdahl.locator('.lesson-feedback')).toContainText('75 秒')
  await expect(result).toHaveText('1.3333 倍')
  await amdahl.getByLabel('增强比例（%）').fill('0')
  await expect(result).toHaveText('1 倍')
  await amdahl.getByLabel('增强比例（%）').fill('100')
  await expect(result).toHaveText('2 倍')
  await amdahl.getByLabel('增强比例（%）').fill('101')
  await expect(result).toHaveCount(0)
  await amdahl.getByLabel('增强比例（%）').fill('50')
  await amdahl.getByLabel('增强部分加速比').fill('0')
  await expect(result).toHaveCount(0)
  await expect(amdahl.locator('.lesson-sources a')).toHaveAttribute('href', '#page-118')
}

export async function checkLessons({ page, mobile, url, evidence, printed, printedChapters }) {
  const counts = []
  const cited = new Set()
  const visitedWorkedSections = []
  const visitedComparisons = []
  // Seed the older storage shape that predates chapter lessons.
  await page.goto(url)
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find(k => k.startsWith('architecture-study-v1:'))
    localStorage.setItem(key, JSON.stringify({
      last: { page: 264 }, visited: [264], completed: [7],
      notes: { 'chapter-7': '上批阅读笔记。' }, scores: { style: { correct: 1, total: 2 } }, theme: 'dark',
    }))
  })
  await page.reload()
  await expect(page.getByLabel('PDF 页码')).toHaveValue('264')
  await expect(page.getByLabel('本章笔记')).toHaveValue('上批阅读笔记。')
  await expect(page.getByRole('button', { name: '取消完成标记' })).toBeVisible()
  // Also restore a submitted attempt from the previous seven-question edition.
  const oldChoices = [1, 2, 3, 0, 2, 3, 1]
  await page.evaluate(oldChoices => {
    const key = Object.keys(localStorage).find(k => k.startsWith('architecture-study-v1:'))
    const saved = JSON.parse(localStorage.getItem(key))
    saved.scores['lesson-8'] = { correct: 6, total: 7 }
    saved.lessonAttempts = { 8: { answers: Object.fromEntries(oldChoices.entries()), submitted: true } }
    localStorage.setItem(key, JSON.stringify(saved))
  }, oldChoices)
  await page.reload()
  await page.getByRole('link', { name: '学习概览' }).click()
  for (const [part, name] of [['upper', '上篇'], ['lower', '下篇']]) {
    await page.getByRole('button', { name: new RegExp(name) }).click()
    const displayed = await page.locator('.chapter-lesson-link').evaluateAll(links => links.map(a => a.getAttribute('href')))
    assert.deepEqual(displayed, printedChapters.filter(c => c.part === part).map(c => '#lesson-' + c.number))
  }
  await page.getByRole('link', { name: '开始研习', exact: true }).click()
  const surface = await page.locator('.lesson-reading-text').evaluate(el => getComputedStyle(el).backgroundColor)
  assert.ok(Math.max(...surface.match(/\d+/g).map(Number)) < 105, '研习正文应恢复深色主题')
  await page.getByRole('button', { name: '切换浅色主题' }).click()
  for (const { number: n, start_physical: start, end_physical: end } of printedChapters) {
    const source = printed.filter(s => s.number.startsWith(n + '.'))
    const inChapter = container => countCitations(container, cited, start, end)
    await page.getByLabel('选择研习章节').selectOption(String(n))
    const outline = page.getByRole('navigation', { name: '逐节讲解目录' })
    const links = outline.getByRole('link')
    assert.deepEqual(await links.evaluateAll(nodes => nodes.map(a => a.getAttribute('href'))),
      source.map(s => '#lesson-' + n + '/' + s.number))
    for (const [i, item] of source.entries()) {
      await links.nth(i).click()
      const article = page.getByRole('article')
      await expect(article.getByRole('heading', { level: 2 })).toHaveText(item.number + ' ' + item.title)
      await expect(article).toContainText('应用与判断')
      const pages = await inChapter(article)
      if (Object.hasOwn(workedSections, item.number)) {
        const [evidencePage, expected] = workedSections[item.number]
        const example = article.locator('section.lesson-worked')
        await expect(example.getByRole('heading', { level: 3 })).toBeVisible()
        await expect(example).toContainText(expected)
        await expect(example.locator('a[href="#page-' + evidencePage + '"]')).toBeVisible()
        assert.ok(await example.getByRole('listitem').count() >= 2, item.number)
        visitedWorkedSections.push(item.number)
      }
      const next = source.slice(i + 1).find(s => s.number.split('.').length <= item.number.split('.').length)
      assert.ok(pages.some(p => p >= item.printed_page + 15 && p <= (next ? next.printed_page + 15 : end)), item.number)
      if (n >= 7) assert.ok(pages.includes(item.printed_page + 15), '讲解缺少本节起始页 ' + item.number)
    }
    const chapterNav = page.getByRole('navigation', { name: '本章研习' })
    await chapterNav.getByRole('link', { name: '交互图表' }).click()
    const picker = page.getByLabel('选择图或对照表')
    const figures = await picker.locator('option').evaluateAll(nodes => nodes.map(o => [o.value, o.textContent]))
    let diagrams = 0, tables = 0, diagramNodes = 0
    for (const [value, title] of figures) {
      await picker.selectOption(value)
      await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
      if (value.startsWith('table')) {
        const table = page.getByRole('table', { name: title })
        const key = n + '/' + value
        if (Object.hasOwn(comparisonExamples, key)) {
          const [rowCount, terms] = comparisonExamples[key]
          await expect(table.locator('tbody tr')).toHaveCount(rowCount)
          for (const term of terms) await expect(table).toContainText(term)
          visitedComparisons.push(key)
        }
        for (const row of await table.locator('tbody tr').all()) await inChapter(row)
        tables++
      } else {
        const buttons = page.locator('.lesson-graph button')
        for (const button of await buttons.all()) {
          await button.focus()
          await page.keyboard.press('Enter')
          await expect(button).toHaveAttribute('aria-pressed', 'true')
          const detail = page.locator('.lesson-node-detail')
          await expect(detail.getByRole('heading')).toHaveText(await button.textContent())
          await inChapter(detail)
          diagramNodes++
        }
        diagrams++
      }
    }
    await chapterNav.getByRole('link', { name: '动手实验' }).click()
    const choices = page.getByRole('group', { name: '选择方案' })
    const switches = await page.getByRole('group', { name: '选择实验情境' }).getByRole('button').all()
    assert.equal(switches.length, scenarios[n].length)
    for (const [i, button] of switches.entries()) {
      await button.click()
      await expect(page.locator('.lesson-lab [role=status]')).toHaveCount(0)
      const feedback = new Set()
      for (const option of await choices.getByRole('button').all()) {
        await option.click()
        const status = page.locator('.lesson-lab [role=status]')
        assert.equal(await status.locator('strong').innerText(),
          (await option.innerText()) === scenarios[n][i] ? '符合情境' : '再比较题设条件')
        feedback.add(await status.locator('p').innerText())
      }
      assert.equal(feedback.size, await choices.getByRole('button').count())
      await inChapter(page.locator('.lesson-lab'))
    }
    if (n === 2) await checkFormulas(page)
    if (n >= 4 && n <= 6) await checkChapterExercises(page, n, inChapter)
    if (n >= 7) await checkAdvancedExercises(page, n, inChapter)
    await chapterNav.getByRole('link', { name: '章末测验' }).click()
    const questions = page.locator('fieldset.act-question')
    await expect(questions).toHaveCount(answers[n].length)
    await expect(page.getByRole('button', { name: '提交答案' })).toBeDisabled()
    if (n === 8) {
      await expect(page.getByText(/上次成绩：6 \/ 7/)).toBeVisible()
      await expect(questions.locator(':checked')).toHaveCount(oldChoices.length)
      for (const [i, oldChoice] of oldChoices.entries()) {
        await expect(questions.nth(i).getByRole('radio').nth(oldChoice)).toBeChecked()
      }
      await expect(questions.locator('.act-answer')).toHaveCount(0)
    }
    const first = questions.first().getByRole('radio').nth(answers[n][0])
    await first.check()
    await page.reload()
    await expect(first).toBeChecked()
    for (const [i, key] of answers[n].entries()) {
      const deliberatelyWrong = n === 2 && i === 4
      await questions.nth(i).getByRole('radio').nth(deliberatelyWrong ? 0 : key).check()
    }
    await page.getByRole('button', { name: '提交答案' }).click()
    const total = answers[n].length
    const score = (n === 2 ? total - 1 : total) + ' / ' + total
    await expect(page.getByText('本次成绩：' + score)).toBeVisible()
    await page.reload()
    await expect(page.getByText('本次成绩：' + score)).toBeVisible()
    for (const q of await questions.all()) {
      assert.equal(await q.locator('.lesson-reasons li').count(), await q.getByRole('radio').count())
      await inChapter(q)
    }
    if (n === 2) await expect(questions.nth(4).locator('.act-answer')).toContainText('本题参考答案为1')
    await questions.first().locator('.act-reference').first().click()
    await page.goBack()
    await expect(page.getByText('本次成绩：' + score)).toBeVisible()
    await page.getByRole('button', { name: '重新作答' }).click()
    await expect(page.getByRole('button', { name: '提交答案' })).toBeDisabled()
    await chapterNav.getByRole('link', { name: '案例分析' }).click()
    const tasks = page.locator('.lesson-case-task')
    const caseTasks = await tasks.count()
    assert.ok(caseTasks >= 3)
    for (const [i, task] of (await tasks.all()).entries()) {
      await expect(task.getByRole('textbox')).toHaveValue('')
      await task.getByRole('textbox').fill('第 ' + n + ' 章第 ' + (i + 1) + ' 问的练习。')
      await task.locator('summary').click()
      await inChapter(task)
    }
    await page.reload()
    await expect(tasks.first().getByRole('textbox')).toHaveValue('第 ' + n + ' 章第 1 问的练习。')
    await chapterNav.getByRole('link', { name: '复习闪卡' }).click()
    const cards = page.locator('.act-card')
    for (const card of await cards.all()) {
      await card.locator('button[aria-expanded]').click()
      await expect(card.locator('.study-card-definition')).not.toBeEmpty()
      await inChapter(card)
    }
    counts.push({ chapter: n, sections: source.length, diagrams, diagramNodes, tables,
      scenarios: switches.length, questions: total, caseTasks, cards: await cards.count() })
  }

  await page.getByRole('link', { name: '全书搜索' }).click()
  const search = page.getByRole('searchbox')
  await search.fill('ERP三流')
  await page.locator('.search-group a[href^="#lesson-3/card-"]').click()
  await expect(page.getByLabel('搜索本章闪卡')).toHaveValue('ERP三流')
  await expect(page.locator('.act-card')).toHaveCount(1)
  await page.getByRole('link', { name: '全书搜索' }).click()
  await search.fill('跨馆借阅')
  await page.locator('.search-group a[href="#lesson-1/case"]').click()
  await expect(page.locator('.lesson-case textarea').first()).toHaveValue('第 1 章第 1 问的练习。')
  await page.getByRole('link', { name: '全书搜索' }).click()
  await search.fill('Missing connection string')
  await page.locator('.search-hit[href="#lesson-13/13.4.2"]').click()
  await expect(page.locator('article pre code')).toContainText('Missing connection string')
  await page.goto(url + '#lesson-2/2.5.2')
  await page.getByRole('link', { name: /动手试算/ }).click()
  await expect(page.getByRole('heading', { name: '香农公式演练' })).toBeVisible()
  await page.goto(url)
  await expect(page.getByRole('heading', { name: '香农公式演练' })).toBeVisible()
  await page.getByRole('button', { name: '标记本章完成' }).click()
  await page.locator('.lesson-record summary').click()
  await page.getByLabel('研习笔记').fill('信号和噪声功率单位相同。')
  await page.locator('.lesson-channel .lesson-sources a').click()
  await expect(page.getByLabel('本章笔记')).toHaveValue('信号和噪声功率单位相同。')
  await expect(page.getByRole('button', { name: '取消完成标记' })).toBeVisible()
  await page.getByRole('button', { name: '扫描原图' }).click()
  cited.add(75)
  cited.add(118)
  for (const p of [...cited].sort((a, b) => a - b)) {
    await page.goto(url + '#page-' + p)
    const image = page.getByRole('img', { name: 'PDF 第 ' + p + ' 页扫描原图' })
    await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(500)
    assert.match(await image.getAttribute('src'), new RegExp('/' + String(p).padStart(4, '0') + '\\.(jpg|png)$'))
  }
  await page.goto(url + '#lesson-1/diagram-2')
  await page.getByRole('button', { name: '新增格式插件' }).click()
  await page.screenshot({ path: join(evidence, 'lesson-diagram.png') })

  await mobile.setViewportSize({ width: 320, height: 800 })
  for (const [n, section, selector] of [[13, '13.4.2', 'pre code'], [16, '16.2.2', 'pre samp'], [17, '17.5.1', '.lesson-equation']]) {
    await mobile.goto(url + '#lesson-' + n + '/' + section)
    await expect(mobile.locator('.lesson-worked ' + selector)).toBeVisible()
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '窄屏例题溢出 ' + section)
  }
  await mobile.goto(url + '#lesson-2')
  await mobile.getByLabel('选择讲解小节').selectOption('2.9.3')
  await expect(mobile.getByRole('heading', { name: /2\.9\.3/ })).toBeVisible()
  await mobile.getByRole('link', { name: /动手试算/ }).click()
  await expect(mobile.locator('output')).toHaveText('1.3333 倍')
  for (const topic of ['visuals', 'table-1', 'lab', 'case', 'quiz', 'cards']) {
    await mobile.goto(url + '#lesson-3/' + topic)
    await expect(mobile.locator('.lesson-root')).toBeVisible()
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '窄屏溢出 ' + topic)
  }
  await mobile.goto(url + '#lesson-3/diagram-3')
  await mobile.getByRole('button', { name: '分销资源管理' }).click()
  await expect(mobile.locator('.lesson-node-detail h3')).toHaveText('分销资源管理')
  await mobile.screenshot({ path: join(evidence, 'lesson-mobile.png') })
  for (const [chapter, section, topic] of [[4, '4.6.2', 'authorization'], [4, '4.5.1', 'shared-keys'],
    [5, '5.2.3', 'trace'], [6, '6.2.2', 'relations']]) {
    await mobile.goto(url + '#lesson-' + chapter + '/' + section)
    await mobile.locator('article .lesson-exercise-link').click()
    await expect(mobile.getByRole('combobox', { name: '选择实验', exact: true })).toHaveValue(topic)
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '窄屏实验溢出 ' + topic)
  }
  await mobile.getByRole('combobox', { name: '投影保留的属性' }).selectOption({ label: '供应商号' })
  await expect(mobile.getByRole('table', { name: '投影结果' }).locator('tbody tr')).toHaveCount(4)
  await mobile.screenshot({ path: join(evidence, 'relations-mobile.png') })
  await page.goto(url + '#lesson-5/5.2.2')
  await page.getByRole('link', { name: '考试重点与论文框架', exact: true }).click()
  await expect(page.getByLabel('备考章节')).toHaveValue('5')
  await page.goBack()
  await expect(page.getByRole('article').getByRole('heading', { level: 2 })).toContainText('5.2.2')
  await page.getByRole('link', { name: '全书搜索' }).click()
  await page.getByRole('searchbox').fill('需求双向追踪演练')
  await page.locator('.search-hit[href="#lesson-5/trace"]').click()
  await expect(page.getByRole('table', { name: '需求与工作成果追踪矩阵' })).toBeVisible()
  await page.screenshot({ path: join(evidence, 'requirements-trace.png') })
  for (const [n, section, topic] of [[7, '7.3.2', 'styles'], [8, '8.1.3', 'quality-scenario'], [8, '8.2.1', 'tradeoff'],
    [9, '9.1.2', 'reliability'], [10, '10.5.1', 'distance'], [10, '10.6.5', 'stages'], [11, '11.4.4', 'edge'],
    [17, '17.5.1', 'paths'], [18, '18.2.3', 'security-model'], [19, '19.4.2', 'replay'], [20, '20.2.1', 'essay-sequence']]) {
    await mobile.goto(url + '#lesson-' + n + '/' + section)
    await mobile.locator('article .lesson-exercise-link').click()
    await expect(mobile.getByRole('combobox', { name: '选择实验', exact: true })).toHaveValue(topic)
    assert.ok(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '窄屏实验溢出 ' + topic)
  }
  await page.goto(url + '#lesson-19/replay')
  await page.getByRole('button', { name: '接收下一条实时事件' }).click()
  await page.getByRole('button', { name: '重放至当前进度' }).click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.screenshot({ path: join(evidence, 'replay.png'), fullPage: true })
  await mobile.goto(url + '#lesson-17/paths')
  await mobile.getByLabel('核心甲 ↔ 汇聚甲').check()
  await mobile.evaluate(() => window.scrollTo(0, 0))
  await mobile.screenshot({ path: join(evidence, 'network-mobile.png'), fullPage: true })
  assert.deepEqual(visitedWorkedSections, Object.keys(workedSections))
  assert.deepEqual(visitedComparisons, Object.keys(comparisonExamples))
  return { chapters: counts, workedSections: visitedWorkedSections, comparisonTables: visitedComparisons,
    restoredAttempt: { chapter: 8, previousQuestions: 7 },
    formulaExercises: ['香农公式', '阿姆达尔定律', '共享密钥数量', '可靠度与平均时间', '架构质量属性距离'],
    decisionExercises: ['授权与验签', '需求双向追踪', '选择与投影', '管道与层次结构对照', '质量属性场景六要素', '安全与时延权衡',
      '大型网站十阶段演化', '边云分拣时限', '汇聚到核心的路径', 'BLP 与 Biba 读写判定', '历史数据重算', '论文解答顺序与时间分配'],
    citedPhysicalPagesOpened: [...cited].sort((a, b) => a - b) }
}
