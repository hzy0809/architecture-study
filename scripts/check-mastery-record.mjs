import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { manifestPath } from './course-source.mjs'

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const book = {
  sha256: manifest.source.sha256,
  chapters: manifest.chapters.map(({ number, part }) => ({ number, part })),
}
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'virtual:architecture-book') {
      return { url: 'data:text/javascript,' + encodeURIComponent('export default ' + JSON.stringify(book)), shortCircuit: true }
    }
    if (specifier.startsWith('.') && context.parentURL?.endsWith('/diagnosis/record.ts') && specifier === './catalog') {
      return next('./catalog.ts', context)
    }
    if (specifier === '../../data/introActivities' && context.parentURL?.endsWith('/diagnosis/catalog.ts')) {
      return next(specifier + '.ts', context)
    }
    return next(specifier, context)
  },
})
const { catalog, domains, itemsForQuiz, questionIdentity } = await import('../src/retention/diagnosis/catalog.ts')
const { importLegacyAttempts, readQuizSummary, recordMistakeRetry, recordQuizSubmission, summarizeQuiz } =
  await import('../src/retention/diagnosis/record.ts')
hook.deregister()

const data = new Map()
let blocked = false
let failWrite = false
const storage = {
  get length() { return data.size },
  key: index => [...data.keys()][index] ?? null,
  getItem: key => data.get(key) ?? null,
  setItem(key, value) {
    if (failWrite) throw new DOMException('Quota exceeded', 'QuotaExceededError')
    data.set(key, value)
  },
}
globalThis.window = { get localStorage() {
  if (blocked) throw new DOMException('Access denied', 'SecurityError')
  return storage
} }

const chosen = variants => Object.fromEntries(variants.map((choice, index) => [index, choice]))
const chapterOne = chosen([1, 2, 0, 3, 1, 2])
const allMissed = chosen([0, 1, 1, 2, 0, 1])
const first = itemsForQuiz('lesson-1')[0]
const other = itemsForQuiz('lesson-1')[1]
const upper = catalog.filter(item => item.domain.part === 'upper')
const lower = catalog.filter(item => item.domain.part === 'lower')
const scopeSummary = items => summarizeQuiz(items, readQuizSummary().records)
const legacy = { 1: { submitted: true, answers: allMissed } }
const legacyScores = { 'lesson-1': { correct: 0, total: 6 } }

assert.equal(catalog.length, 169)
assert.equal(upper.length, 97)
assert.equal(lower.length, 72)
assert.equal(catalog.filter(item => item.kind.startsWith('lesson-')).length, 161)
assert.deepEqual([...new Set(domains.flatMap(domain => domain.chapters))].sort((a, b) => a - b),
  Array.from({ length: 20 }, (_, index) => index + 1))
assert.equal(questionIdentity(first.prompt, first.options), questionIdentity(first.prompt, [...first.options].reverse()))
assert.equal(questionIdentity('e\u0301   题', [' X ', 'Y']), questionIdentity('é 题', ['Y', 'X']))
assert.notEqual(questionIdentity(first.prompt, first.options), questionIdentity(first.prompt, [...first.options, '新选项']))

const progressKey = `architecture-study-v1:${book.sha256}`
storage.setItem(progressKey, JSON.stringify({ scores: legacyScores, lessonAttempts: legacy }))
const progressBefore = storage.getItem(progressKey)
assert.deepEqual(readQuizSummary().summary, {
  total: 169, measured: 0, correct: 0, pending: 0, resolved: 0, accuracy: null, coverage: 0,
})
assert.equal(recordQuizSubmission('lesson-1', { 0: 1 }), false)
assert.equal(recordQuizSubmission('lesson-1', { ...chapterOne, 5: 8 }), false)
assert.equal(recordQuizSubmission('lesson-1', Object.create(chapterOne)), false)
assert.equal(recordQuizSubmission('other', chapterOne), false)
assert.equal(importLegacyAttempts({ 1: { submitted: false, answers: chapterOne } }, {}), 0)
assert.equal(importLegacyAttempts({ 1: { submitted: true, answers: { 0: 1 } } }, {}), 0)
assert.equal(importLegacyAttempts(legacy, { 'lesson-1': { correct: 4, total: 6 } }), 0)
assert.equal(importLegacyAttempts(legacy, { 'lesson-1': { correct: 0, total: 7 } }), 0)

assert.equal(importLegacyAttempts(legacy, legacyScores), 6)
assert.equal(importLegacyAttempts(legacy, legacyScores), 0)
assert.deepEqual(scopeSummary(upper), {
  total: 97, measured: 6, correct: 0, pending: 6, resolved: 0, accuracy: 0, coverage: 6 / 97,
})
assert.equal(scopeSummary(lower).accuracy, null)
assert.deepEqual(readQuizSummary().records.get(first.id).history.map(event => [event.source, event.at]), [['legacy', null]])
assert.equal(recordMistakeRetry(first.id, 0).correct, false)
assert.equal(readQuizSummary().records.get(first.id).status, 'pending')
assert.equal(recordMistakeRetry(first.id, 1).correct, true)
assert.equal(readQuizSummary().records.get(first.id).status, 'resolved')
assert.equal(importLegacyAttempts(legacy, legacyScores), 0)
assert.deepEqual(readQuizSummary().records.get(first.id).history.map(event => event.correct), [false, false, true])
assert.equal(readQuizSummary().records.get(other.id).history.length, 1)
assert.equal(storage.getItem(progressKey), progressBefore)

assert.equal(recordQuizSubmission('lesson-1', allMissed), true)
assert.equal(readQuizSummary().records.get(first.id).status, 'pending')
assert.equal(recordQuizSubmission('lesson-1', chapterOne), true)
assert.equal(recordQuizSubmission('lesson-1', chapterOne), true)
assert.equal(readQuizSummary().records.get(first.id).history.length, 6)
assert.equal(readQuizSummary().summary.measured, 6)
assert.equal(readQuizSummary().summary.correct, 6)
assert.equal(readQuizSummary().summary.resolved, 6)

assert.equal(recordQuizSubmission('lesson-12', chosen([1, 2, 0, 3, 1, 2, 0, 3, 1])), true)
assert.equal(recordQuizSubmission('style', { 0: 1, 1: 0 }), true)
assert.equal(recordQuizSubmission('quality', { 0: 0, 1: 1 }), true)
assert.equal(recordQuizSubmission('formula', { 0: 0, 1: 1 }), true)
assert.equal(recordQuizSubmission('case', { 0: 0, 1: 0 }), true)
assert.equal(scopeSummary(upper).correct, 14)
assert.equal(scopeSummary(lower).correct, 9)
assert.equal(scopeSummary(lower).coverage, 9 / 72)

const keyPrefix = `architecture-study-diagnosis-v1:${book.sha256}:`
storage.setItem(`${keyPrefix}${first.id}:invalid`, '{invalid')
storage.setItem(`${keyPrefix}${other.id}:invalid`, JSON.stringify({ source: 'quiz', at: Date.now(), choice: '已删除的选项' }))
storage.setItem(`architecture-study-diagnosis-v1:${'a'.repeat(64)}:${first.id}:other-book`,
  JSON.stringify({ source: 'quiz', at: Date.now() + 10, choice: first.choices[0] }))
assert.equal(readQuizSummary().corrupt, true)
assert.equal(readQuizSummary().summary.correct, 23)

failWrite = true
assert.equal(recordMistakeRetry(first.id, 0).correct, false)
assert.equal(readQuizSummary().saved, false)
assert.equal(readQuizSummary().records.get(first.id).status, 'pending')
assert.equal(readQuizSummary().records.get(first.id).history.length, 7)
assert.equal(readQuizSummary().summary.correct, 22)
blocked = true
assert.equal(readQuizSummary().saved, false)
assert.equal(recordQuizSubmission('style', { 0: 1, 1: 0 }), true)
assert.equal(readQuizSummary().summary.measured, 3)
assert.equal(readQuizSummary().summary.correct, 2)
assert.equal(readQuizSummary().summary.pending, 1)
assert.equal([...data.keys()].filter(key => key.startsWith(`${keyPrefix}${first.id}:`)).length, 7)
assert.equal(storage.getItem(progressKey), progressBefore)
blocked = false
failWrite = false
assert.equal(recordMistakeRetry(first.id, 1).correct, true)
assert.equal(readQuizSummary().saved, true)
assert.equal(readQuizSummary().summary.correct, 23)
assert.equal(readQuizSummary().records.get(first.id).history.length, 8)
assert.equal([...data.keys()].filter(key => key.startsWith(`${keyPrefix}${first.id}:`)).length, 9)
console.log('诊断记录检查通过：169 题、上篇 97 / 下篇 72、未测与 0%、旧记录幂等、重复提交、纠错再错、损坏记录及拒绝写入')
