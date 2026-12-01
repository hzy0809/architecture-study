import assert from 'node:assert/strict'
import { lessons } from '../src/data/chapters/index.ts'
import { introCards } from '../src/data/introActivities.ts'
import {
  createReviewCatalog, localDay, nextLocalMidnight, parseReviewHistory, rateReview,
  reviewCardId, reviewTicket, selectReviewAgenda,
} from '../src/retention/review/schedule.ts'
import { createReviewStore, isReviewStorageKey, reviewStorageKey } from '../src/retention/review/store.ts'

process.env.TZ = 'America/New_York'

const formal = lessons.flatMap(({ chapter, cards }) => cards.map(({ answer, ...card }) => ({
  ...card, chapter, definition: answer,
})))
const introductory = Object.values(introCards).flat()
const fullCatalog = createReviewCatalog([...formal, ...introductory])
assert.deepEqual(Object.fromEntries(introductory.filter(card => (
  formal.some(lessonCard => reviewCardId(lessonCard) === reviewCardId(card))
)).map(({ term, page }) => [term, page])), { 敏感点: 293, 权衡点: 293, MTTF: 323, MTTR: 323 })
assert.equal(fullCatalog.size, formal.length + introductory.length - 4)
const sharedLesson = formal.find(({ term, page }) => term === 'MTTR' && page === 323)
const sharedIntro = introductory.find(({ term }) => term === 'MTTR')
assert.ok(sharedLesson && sharedIntro)
assert.equal(reviewCardId({ ...sharedLesson, term: ' ＭＴＴＲ ', definition: '更新后的释义' }), reviewCardId(sharedIntro))
assert.notEqual(reviewCardId({ ...sharedLesson, page: 324 }), reviewCardId(sharedIntro))

const date = value => new Date(value)
const lastBeforeMidnight = date('2026-03-07T23:59:50')
assert.equal(lastBeforeMidnight.toISOString().slice(0, 10), '2026-03-08')
assert.equal(localDay(lastBeforeMidnight), '2026-03-07')
assert.equal(nextLocalMidnight(lastBeforeMidnight).getTime() - lastBeforeMidnight.getTime(), 10_000)
const dstSunday = date('2026-03-08T00:00:00')
assert.equal(nextLocalMidnight(dstSunday).getTime() - dstSunday.getTime(), 23 * 3_600_000)
assert.equal(localDay(nextLocalMidnight(dstSunday)), '2026-03-09')

const id = reviewCardId(sharedLesson)
const firstTicket = reviewTicket(id, undefined, localDay(lastBeforeMidnight))
let history = rateReview({}, firstTicket, 5, lastBeforeMidnight)
const schedule = () => {
  const { interval, repetitions, ease, dueOn, retry } = history[id]
  return [interval, repetitions, ease, dueOn, retry]
}
const rate = (when, grade, kind) => {
  const now = date(when)
  const ticket = reviewTicket(id, history[id], localDay(now))
  assert.equal(ticket?.kind, kind)
  const next = rateReview(history, ticket, grade, now)
  assert.notEqual(history, next)
  history = next
}

assert.deepEqual(schedule(), [1, 1, 2.6, '2026-03-08', false])
assert.equal(rateReview(history, firstTicket, 5, lastBeforeMidnight), history, '评分事件重复投递不能再前进')
assert.equal(rateReview(history, firstTicket, 5, dstSunday), history, '跨午夜的已翻面卡须重新回想')
rate('2026-03-08T00:00:01', 5, 'due')
assert.deepEqual(schedule(), [6, 2, 2.7, '2026-03-14', false])
rate('2026-03-14T09:00:00', 3, 'due')
assert.deepEqual(schedule(), [17, 3, 2.56, '2026-03-31', true], '先用旧 EF 向上取整，再用 q=3 调整 EF')
const pendingTicket = reviewTicket(id, history[id], '2026-03-14')
rate('2026-03-14T09:01:00', 0, 'retry')
assert.deepEqual(schedule(), [17, 3, 2.56, '2026-03-31', true], '同一次排程的低分回练不会二次重置')
assert.equal(rateReview(history, pendingTicket, 5, date('2026-03-14T09:02:00')), history)
rate('2026-03-15T08:00:00', 5, 'retry')
assert.deepEqual(schedule(), [17, 3, 2.56, '2026-03-31', false], '回练跨午夜可继续，完成后保留原定日期')
rate('2026-03-31T12:00:00', 0, 'due')
assert.deepEqual(schedule(), [1, 0, 1.76, '2026-04-01', true], '忘记后重启间隔，并按正式评分调整 EF')
rate('2026-04-01T12:00:00', 0, 'due')
assert.deepEqual(schedule(), [1, 0, 1.3, '2026-04-02', true], '下一次到期优先，EF 下限 1.3')
rate('2026-04-01T13:00:00', 5, 'retry')
assert.deepEqual(schedule(), [1, 0, 1.3, '2026-04-02', false])
rate('2026-04-02T12:00:00', 5, 'due')
assert.deepEqual(schedule(), [1, 1, 1.4, '2026-04-03', false])
rate('2026-04-03T12:00:00', 5, 'due')
assert.deepEqual(schedule(), [6, 2, 1.5, '2026-04-09', false])

const sample = Array.from({ length: 15 }, (_, index) => ({
  chapter: 1, page: 20 + index, term: `card-${index}`, definition: `answer-${index}`,
}))
const catalog = createReviewCatalog(sample)
const cards = sample.map(reviewCardId)
const values = new Map()
const memoryStorage = (data, beforeSet) => ({
  get length() { return data.size },
  key: index => [...data.keys()][index] ?? null,
  getItem: key => data.get(key) ?? null,
  removeItem: key => data.delete(key),
  setItem(key, value) {
    beforeSet?.(key, value)
    data.set(key, value)
  },
})
const storage = () => memoryStorage(values)
const key = reviewStorageKey('book-a')
let now = date('2026-11-24T11:00:00')
const clock = () => now
const session = createReviewStore(catalog, key, storage, clock)
const secondEntry = createReviewStore(catalog, key, storage, clock)
const item = (store, id) => reviewTicket(id, store.getSnapshot().history[id], store.getSnapshot().day)
assert.equal(session.getSnapshot().agenda.newCards, 10)
assert.ok(session.rate(item(session, cards[14]), 5), '浏览可以学习队列之外的最后一张新卡')
assert.equal(session.getSnapshot().agenda.newCards, 9, '主动学习占用今日额度')
assert.equal(secondEntry.rate(item(secondEntry, cards[14]), 5), false, '另一入口的旧评分生效前须重新读取')
now = date('2026-11-25T11:00:00')
session.refresh()
assert.ok(session.rate(item(session, cards[13]), 5))
now = date('2026-11-26T11:00:00')
session.refresh()
let agenda = session.getSnapshot().agenda
assert.deepEqual(agenda.items.slice(0, 2).map(({ ticket }) => ticket.id), [cards[14], cards[13]], '逾期先于今日到期，二者先于新卡')
assert.equal(agenda.items.length, agenda.due + agenda.newCards + agenda.retry)
assert.equal(session.rate(agenda.items[2].ticket, 5, 'queue'), false, '队列评分不能跳过优先的到期卡')
assert.ok(session.rate(agenda.items[0].ticket, 3, 'queue'))
agenda = session.getSnapshot().agenda
assert.equal(agenda.retry, 1)
assert.equal(agenda.items.at(-1).ticket.id, cards[14])
assert.equal(agenda.items.filter(({ ticket }) => ticket.id === cards[14]).length, 1)
assert.ok(session.rate(agenda.items[0].ticket, 5, 'queue'))

const staleQueueTicket = session.getSnapshot().agenda.items[0].ticket
for (const card of cards.slice(1, 11)) assert.ok(session.rate(item(session, card), 5, 'browse'))
assert.equal(session.getSnapshot().agenda.newCards, 0)
assert.equal(session.rate(staleQueueTicket, 5, 'queue'), false, '跨入口变化使旧队列资格失效')
assert.ok(session.rate(staleQueueTicket, 5, 'browse'), '用完额度后仍可主动学习未见卡')
const retryTicket = session.getSnapshot().agenda.items[0].ticket
assert.equal(retryTicket.kind, 'retry')
const reloaded = createReviewStore(catalog, key, storage, clock)
assert.deepEqual(reloaded.getSnapshot().agenda, session.getSnapshot().agenda)
assert.ok(reloaded.rate(retryTicket, 5, 'queue'))
assert.equal(reloaded.getSnapshot().agenda.items.length, 0, '清空队列会正确返回零')
assert.equal(createReviewStore(catalog, reviewStorageKey('book-b'), storage, clock).getSnapshot().agenda.newCards, 10)
assert.equal(session.rate(retryTicket, 5), false, '共享持久记录拦截跨入口的重复回练')
assert.equal(session.getSnapshot().agenda.items.length, 0)
now = date('2026-11-27T00:00:00')
session.refresh()
assert.ok(session.getSnapshot().agenda.due > 0)
assert.equal(session.getSnapshot().agenda.newCards, 2, '本地午夜恢复新额度，保留已见新卡历史')

const saved = structuredClone(session.getSnapshot().history)
saved[cards[13]].attempts = { valueOf: null }
saved[cards[14]].dueOn = '2026-02-31'
saved.unknown = saved[cards[0]]
const repaired = parseReviewHistory(JSON.stringify(saved), catalog)
assert.ok(repaired[cards[0]])
assert.equal(repaired[cards[13]], undefined)
assert.equal(repaired[cards[14]], undefined)
assert.equal(repaired.unknown, undefined)
assert.deepEqual(parseReviewHistory('{broken', catalog), {})
assert.deepEqual(parseReviewHistory('[]', catalog), {})
assert.deepEqual(parseReviewHistory('null', catalog), {})

const inaccessible = createReviewStore(catalog, key, () => { throw new Error('denied') }, clock)
assert.equal(inaccessible.getSnapshot().storageAvailable, false)
assert.ok(inaccessible.rate(item(inaccessible, cards[0]), 5))
assert.equal(inaccessible.getSnapshot().agenda.newCards, 9)
const writeDenied = createReviewStore(catalog, key, () => ({
  ...storage(),
  setItem() { throw new Error('quota') },
}), clock)
assert.equal(writeDenied.getSnapshot().storageAvailable, true)
assert.ok(writeDenied.rate(item(writeDenied, cards[12]), 5))
assert.equal(writeDenied.getSnapshot().storageAvailable, false)
writeDenied.refresh()
assert.ok(writeDenied.getSnapshot().history[cards[12]], '写失败后，刷新计时不可覆盖会话内评分')
assert.deepEqual(selectReviewAgenda(fullCatalog, {}, '2026-11-26').items.map(({ ticket }) => ticket.kind), Array(10).fill('new'))

const overlappingData = new Map()
const overlappingKey = reviewStorageKey('overlapping')
const secondWriter = createReviewStore(catalog, overlappingKey, () => memoryStorage(overlappingData), clock)
let overlap
const firstWriter = createReviewStore(catalog, overlappingKey, () => memoryStorage(overlappingData, (key) => {
  assert.ok(isReviewStorageKey(overlappingKey, key), '版本记录属于该教材的存储事件')
  overlap()
}), clock)
overlap = () => assert.ok(secondWriter.rate(item(secondWriter, cards[2]), 3))
assert.ok(firstWriter.rate(item(firstWriter, cards[1]), 5))
const reopened = createReviewStore(catalog, overlappingKey, () => memoryStorage(overlappingData), clock)
assert.equal(reopened.getSnapshot().history[cards[1]].attempts, 1, '无锁 A 卡评分在交错提交后可恢复')
assert.equal(reopened.getSnapshot().history[cards[2]].attempts, 1, '无锁 B 卡评分在交错提交后可恢复')
assert.equal(reopened.getSnapshot().agenda.retry, 1)
assert.equal(reopened.getSnapshot().agenda.newCards, 8)
assert.ok(isReviewStorageKey(overlappingKey, null), '清除存储事件也触发重读')
assert.equal(isReviewStorageKey(overlappingKey, reviewStorageKey('another')), false)

overlap = () => {
  assert.ok(secondWriter.rate(item(secondWriter, cards[3]), 3))
  assert.ok(secondWriter.rate(item(secondWriter, cards[3]), 5))
}
assert.equal(firstWriter.rate(item(firstWriter, cards[3]), 0), false, '同卡迟到的第 1 次评分不能覆盖第 2 次回练')
reopened.refresh()
assert.deepEqual([
  reopened.getSnapshot().history[cards[3]].attempts,
  reopened.getSnapshot().history[cards[3]].repetitions,
  reopened.getSnapshot().history[cards[3]].retry,
], [2, 1, false])
assert.equal(overlappingData.size, 3, '被新版本取代的记录可以清理')

overlappingData.set(`${overlappingKey}:card:${cards[4]}:1`, '{malformed')
reopened.refresh()
assert.ok(reopened.rate(item(reopened, cards[4]), 5), '损坏的同版本占位不会阻塞有效评分')
assert.equal(reopened.getSnapshot().history[cards[4]].attempts, 1)

const legacyData = new Map([[key, JSON.stringify({ [cards[0]]: saved[cards[0]] })]])
const legacy = createReviewStore(catalog, key, () => memoryStorage(legacyData), clock)
const legacyAttempts = saved[cards[0]].attempts
assert.equal(legacy.getSnapshot().history[cards[0]].attempts, legacyAttempts)
assert.ok(legacy.rate(item(legacy, cards[0]), 5))
const reopenedLegacy = createReviewStore(catalog, key, () => memoryStorage(legacyData), clock)
assert.equal(reopenedLegacy.getSnapshot().history[cards[0]].attempts, legacyAttempts + 1)
assert.equal(JSON.parse(legacyData.get(key))[cards[0]].attempts, legacyAttempts, '保留旧聚合键作为读取基线')

console.log(`SM-2 verified on ${fullCatalog.size} course cards, with calendar, reload, and overlapping lockless storage checks.`)
