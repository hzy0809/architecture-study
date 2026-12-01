export type ReviewCard = { chapter: number; page: number; term: string; definition: string; recall?: string }
export type ReviewGrade = 0 | 3 | 5
export type ReviewKind = 'due' | 'new' | 'retry'

type ReviewRecord = {
  ease: number
  interval: number
  repetitions: number
  dueOn: string
  firstReviewedOn: string
  lastReviewedOn: string
  lastAttemptAt: number
  attempts: number
  retry: boolean
}

export type ReviewHistory = Record<string, ReviewRecord>
export type ReviewTicket = { id: string; day: string; kind: ReviewKind; version: number }
export type ReviewItem = { card: ReviewCard; ticket: ReviewTicket }

const LAST_DAY = '9999-12-31'
const DAY_MS = 86_400_000
const LAST_DAY_MS = Date.parse(`${LAST_DAY}T00:00:00Z`)
const MAX_INTERVAL = (LAST_DAY_MS - Date.parse('0000-01-01T00:00:00Z')) / DAY_MS
export const DAILY_NEW_LIMIT = 10

export function reviewCardId({ chapter, page, term }: ReviewCard) {
  return JSON.stringify([chapter, page, term.normalize('NFKC').trim().replace(/\s+/g, ' ')])
}

export function localDay(date: Date) {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function nextLocalMidnight(date: Date) {
  const midnight = new Date(date)
  midnight.setHours(24, 0, 0, 0)
  return midnight
}

function addCalendarDays(day: string, interval: number) {
  const stamp = Date.parse(`${day}T00:00:00Z`) + interval * DAY_MS
  return new Date(Math.min(stamp, LAST_DAY_MS)).toISOString().slice(0, 10)
}

export function createReviewCatalog(cards: readonly ReviewCard[]) {
  const catalog = new Map<string, ReviewCard>()
  for (const card of cards) {
    const id = reviewCardId(card)
    if (!catalog.has(id)) catalog.set(id, card)
  }
  return catalog
}

export function reviewTicket(id: string, record: ReviewRecord | undefined, day: string): ReviewTicket | undefined {
  if (!record) return { id, day, kind: 'new', version: 0 }
  if (record.lastReviewedOn !== day && record.dueOn <= day) {
    return { id, day, kind: 'due', version: record.attempts }
  }
  if (record.retry) return { id, day, kind: 'retry', version: record.attempts }
}

export function ticketKey(ticket: ReviewTicket | undefined) {
  return ticket && JSON.stringify([ticket.id, ticket.day, ticket.kind, ticket.version])
}

export function selectReviewAgenda(catalog: ReadonlyMap<string, ReviewCard>, history: ReviewHistory, day: string) {
  const due: ReviewItem[] = []
  const fresh: ReviewItem[] = []
  const retries: ReviewItem[] = []
  let introducedToday = 0

  for (const [id, card] of catalog) {
    const record = history[id]
    if (record?.firstReviewedOn === day) introducedToday++
    const ticket = reviewTicket(id, record, day)
    if (ticket?.kind === 'due') due.push({ card, ticket })
    if (ticket?.kind === 'new') fresh.push({ card, ticket })
    if (ticket?.kind === 'retry') retries.push({ card, ticket })
  }

  due.sort((a, b) => history[a.ticket.id].dueOn.localeCompare(history[b.ticket.id].dueOn))
  retries.sort((a, b) => history[a.ticket.id].lastAttemptAt - history[b.ticket.id].lastAttemptAt)
  const newToday = fresh.slice(0, Math.max(0, DAILY_NEW_LIMIT - introducedToday))
  return { items: [...due, ...newToday, ...retries], due: due.length, newCards: newToday.length, retry: retries.length }
}

export function rateReview(history: ReviewHistory, ticket: ReviewTicket, grade: ReviewGrade, date: Date): ReviewHistory {
  const previous = history[ticket.id]
  const day = localDay(date)
  if (ticketKey(ticket) !== ticketKey(reviewTicket(ticket.id, previous, day))) return history

  const attempt = {
    attempts: (previous?.attempts ?? 0) + 1,
    lastAttemptAt: date.getTime(),
    retry: grade < 4,
  }
  // A check on an already scheduled card only clears or renews its recovery requirement.
  if (ticket.kind === 'retry' && previous) return { ...history, [ticket.id]: { ...previous, ...attempt } }

  // SM-2 schedules from the preceding ease, applies this grade's adjustment, and retains it on reset.
  const succeeding = grade >= 3
  const repetitions = succeeding ? (previous?.repetitions ?? 0) + 1 : 0
  const ease = Math.round((previous?.ease ?? 2.5) * 100)
  const interval = repetitions < 2 ? 1 : repetitions === 2 ? 6
    : Math.min(MAX_INTERVAL, Math.ceil((previous?.interval ?? 1) * ease / 100))
  const gap = 5 - grade
  const newEase = Math.max(130, ease + 10 - gap * (8 + gap * 2)) / 100

  return {
    ...history,
    [ticket.id]: {
      ...attempt,
      ease: newEase,
      interval,
      repetitions,
      dueOn: addCalendarDays(day, interval),
      firstReviewedOn: previous?.firstReviewedOn ?? day,
      lastReviewedOn: day,
    },
  }
}

function isValidDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function isReviewRecord(value: unknown): value is ReviewRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as ReviewRecord
  return Number.isSafeInteger(record.attempts) && record.attempts > 0
    && Number.isFinite(record.ease) && record.ease >= 1.3 && record.ease <= 2.5 + record.attempts / 10
    && Number.isSafeInteger(record.interval) && record.interval >= 1 && record.interval <= MAX_INTERVAL
    && Number.isSafeInteger(record.repetitions) && record.repetitions >= 0 && record.repetitions <= record.attempts
    && Number.isFinite(record.lastAttemptAt) && typeof record.retry === 'boolean'
    && isValidDay(record.firstReviewedOn) && isValidDay(record.lastReviewedOn) && isValidDay(record.dueOn)
    && record.firstReviewedOn <= record.lastReviewedOn && record.dueOn === addCalendarDays(record.lastReviewedOn, record.interval)
}

export function parseReviewRecord(raw: string): ReviewRecord | undefined {
  try {
    const value: unknown = JSON.parse(raw)
    return isReviewRecord(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function parseReviewHistory(raw: string | null, catalog: ReadonlyMap<string, ReviewCard>): ReviewHistory {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter(([id, record]) => catalog.has(id) && isReviewRecord(record)))
  } catch {
    return {}
  }
}
