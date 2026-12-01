import book from 'virtual:architecture-book'
import type { Progress, QuizAttempt } from '../../progress'
import { catalog, findItem, itemsForQuiz } from './catalog'
import type { CatalogItem } from './catalog'

type AttemptSource = 'legacy' | 'quiz' | 'retry'

type StoredAttempt = {
  choice: string
  source: AttemptSource
  at: number | null
}

export type Assessment = StoredAttempt & { correct: boolean }

export type ItemRecord = {
  item: CatalogItem
  history: Assessment[]
  latest: Assessment
  status: 'pending' | 'resolved' | 'correct'
}

export type Records = ReadonlyMap<string, ItemRecord>

const keyPrefix = `architecture-study-diagnosis-v1:${book.sha256}:`
const unsavedEvents = new Map<string, StoredAttempt>()
const subscribers = new Set<() => void>()
let revision = 0
let lastTime = 0
let sequence = 0

function assessmentBatch() {
  const at = Math.max(Date.now(), lastTime)
  sequence = at === lastTime ? sequence + 1 : 0
  lastTime = at
  return {
    at,
    id: `${at.toString(36).padStart(10, '0')}-${sequence.toString(36).padStart(6, '0')}-${Math.random().toString(36).slice(2)}`,
  }
}

function notify() {
  revision++
  for (const subscriber of subscribers) subscriber()
}

function onExternalStorage(event: StorageEvent) {
  if (event.key === null || event.key.startsWith(keyPrefix)) notify()
}

export function subscribeToQuizDiagnosis(subscriber: () => void) {
  if (subscribers.size === 0) window.addEventListener('storage', onExternalStorage)
  subscribers.add(subscriber)
  return () => {
    subscribers.delete(subscriber)
    if (subscribers.size === 0) window.removeEventListener('storage', onExternalStorage)
  }
}

export function diagnosisRevision() {
  return revision
}

function decodeAttempt(raw: string, item: CatalogItem, eventId: string): StoredAttempt | null {
  try {
    const value = JSON.parse(raw) as Partial<StoredAttempt> | null
    if (!value || typeof value.choice !== 'string' || !item.choices.includes(value.choice)) return null
    if (eventId === 'legacy' && value.source === 'legacy' && value.at === null) {
      return { choice: value.choice, source: value.source, at: null }
    }
    if (eventId !== 'legacy' && (value.source === 'quiz' || value.source === 'retry') &&
      typeof value.at === 'number' && Number.isSafeInteger(value.at) && value.at >= 0 && value.at <= 8.64e15) {
      return { choice: value.choice, source: value.source, at: value.at }
    }
    return null
  } catch {
    return null
  }
}

export function readQuizDiagnosis() {
  const grouped = new Map<string, { key: string; attempt: StoredAttempt }[]>()
  const known = new Set<string>()
  let storageAvailable = true
  let corrupt = false

  function collect(key: string, raw: string) {
    const [id, eventId] = key.slice(keyPrefix.length).split(':')
    const item = findItem(id)
    if (!item || !eventId) return
    const attempt = decodeAttempt(raw, item, eventId)
    if (!attempt) {
      corrupt = true
      return
    }
    known.add(key)
    const events = grouped.get(id) ?? []
    events.push({ key, attempt })
    grouped.set(id, events)
  }

  try {
    const storage = window.localStorage
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index)
      if (!key?.startsWith(keyPrefix)) continue
      const raw = storage.getItem(key)
      if (raw !== null) collect(key, raw)
    }
  } catch {
    storageAvailable = false
  }
  for (const [key, attempt] of unsavedEvents) {
    if (!known.has(key)) collect(key, JSON.stringify(attempt))
  }

  const records = new Map<string, ItemRecord>()
  for (const [id, events] of grouped) {
    const item = findItem(id)!
    events.sort((left, right) => (left.attempt.at ?? -1) - (right.attempt.at ?? -1) ||
      (left.key < right.key ? -1 : 1))
    const history = events.map(({ attempt }) => ({ ...attempt, correct: attempt.choice === item.choices[item.answer] }))
    const latest = history[history.length - 1]
    const status = !latest.correct ? 'pending' : history.some(attempt => !attempt.correct) ? 'resolved' : 'correct'
    records.set(id, { item, history, latest, status })
  }

  return { records, saved: storageAvailable && unsavedEvents.size === 0, corrupt }
}

function storeAttempt(item: CatalogItem, eventId: string, attempt: StoredAttempt) {
  // Each event has its own key. A submission cannot overwrite another tab's
  // answers to another item, or erase an earlier attempt at the same item.
  const key = `${keyPrefix}${item.id}:${eventId}`
  try {
    window.localStorage.setItem(key, JSON.stringify(attempt))
  } catch {
    unsavedEvents.set(key, attempt)
  }
}

function retryUnsavedAttempts() {
  if (!unsavedEvents.size) return
  try {
    const storage = window.localStorage
    for (const [key, attempt] of unsavedEvents) {
      const [id, eventId] = key.slice(keyPrefix.length).split(':')
      const existing = eventId === 'legacy' ? storage.getItem(key) : null
      if (existing === null || !decodeAttempt(existing, findItem(id)!, eventId)) {
        storage.setItem(key, JSON.stringify(attempt))
      }
      unsavedEvents.delete(key)
    }
  } catch {
    // Keep the unsaved events visible in the current page if storage is still unavailable.
  }
}

function completedQuiz(kind: string, answers: Record<number, number>) {
  const items = itemsForQuiz(kind)
  if (!items?.length || !answers || typeof answers !== 'object') return null
  const choices = items.map((item, index) => {
    const choice = answers[index]
    return Object.hasOwn(answers, index) && Number.isInteger(choice) ? item.choices[choice] : undefined
  })
  return choices.every(choice => choice !== undefined) ? { items, choices } : null
}

export function recordQuizSubmission(kind: string, answers: Record<number, number>) {
  const quiz = completedQuiz(kind, answers)
  if (!quiz) return false
  const { at, id } = assessmentBatch()
  quiz.items.forEach((item, index) => storeAttempt(item, id, { choice: quiz.choices[index], source: 'quiz', at }))
  retryUnsavedAttempts()
  notify()
  return true
}

export function importLegacyAttempts(lessonAttempts: Record<number, QuizAttempt>, scores: Progress['scores']) {
  const { records } = readQuizDiagnosis()
  let imported = 0
  for (const [chapter, attempt] of Object.entries(lessonAttempts)) {
    if (attempt?.submitted !== true) continue
    const quiz = completedQuiz(`lesson-${chapter}`, attempt.answers)
    if (!quiz) continue
    const savedScore = scores[`lesson-${chapter}`]
    if (savedScore && (savedScore.total !== quiz.items.length || savedScore.correct !==
      quiz.items.filter((item, index) => quiz.choices[index] === item.choices[item.answer]).length)) continue
    quiz.items.forEach((item, index) => {
      if (records.has(item.id)) return
      // Legacy storage has a single positional answer set and no timestamp.
      // Its deterministic key makes a repeated startup or a second tab safe.
      storeAttempt(item, 'legacy', { choice: quiz.choices[index], source: 'legacy', at: null })
      imported++
    })
  }
  if (imported) notify()
  return imported
}

export function recordMistakeRetry(itemId: string, option: number): Assessment | null {
  const item = findItem(itemId)
  if (!Number.isInteger(option) || !item?.choices[option]) return null
  const { at, id } = assessmentBatch()
  const attempt: StoredAttempt = { choice: item.choices[option], source: 'retry', at }
  storeAttempt(item, id, attempt)
  retryUnsavedAttempts()
  notify()
  return { ...attempt, correct: item.answer === option }
}

export function summarizeQuiz(items: readonly CatalogItem[], records: Records) {
  let measured = 0
  let correct = 0
  let pending = 0
  let resolved = 0
  for (const item of items) {
    const record = records.get(item.id)
    if (!record) continue
    measured++
    if (record.latest.correct) correct++
    if (record.status === 'pending') pending++
    if (record.status === 'resolved') resolved++
  }
  return {
    total: items.length, measured, correct, pending, resolved,
    accuracy: measured ? correct / measured : null,
    coverage: items.length ? measured / items.length : 0,
  }
}

export function readQuizSummary() {
  const diagnosis = readQuizDiagnosis()
  return { ...diagnosis, summary: summarizeQuiz(catalog, diagnosis.records) }
}
