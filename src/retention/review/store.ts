import { localDay, parseReviewHistory, parseReviewRecord, rateReview, selectReviewAgenda } from './schedule.ts'
import type { ReviewCard, ReviewGrade, ReviewHistory, ReviewTicket } from './schedule.ts'

type PersistedStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>
type SavedCard = { key: string; raw: string; record: ReviewHistory[string] }
type Snapshot = {
  day: string
  history: ReviewHistory
  agenda: ReturnType<typeof selectReviewAgenda>
  storageAvailable: boolean
}

export function reviewStorageKey(sha256: string) {
  return `architecture-sm2-v1:${sha256}`
}

function cardKeyPrefix(storageKey: string) {
  return `${storageKey}:card:`
}

export function isReviewStorageKey(storageKey: string, changedKey: string | null) {
  return changedKey === null || changedKey === storageKey || changedKey.startsWith(cardKeyPrefix(storageKey))
}

export type ReviewEntry = 'browse' | 'queue'

export function createReviewStore(
  catalog: ReadonlyMap<string, ReviewCard>,
  storageKey: string,
  getStorage: () => PersistedStorage,
  now = () => new Date(),
) {
  const listeners = new Set<() => void>()
  const prefix = cardKeyPrefix(storageKey)
  let history: ReviewHistory = {}
  let storageAvailable = true
  let savedBookRaw: string | null | undefined
  let savedBook: ReviewHistory = {}
  let savedCards = new Map<string, SavedCard>()
  let snapshot: Snapshot

  function read(existingStorage?: PersistedStorage) {
    if (!storageAvailable) return
    try {
      const storage = existingStorage ?? getStorage()
      const bookRaw = storage.getItem(storageKey)
      const cards = new Map<string, SavedCard>()
      const length = storage.length
      for (let index = 0; index < length; index++) {
        const key = storage.key(index)
        if (!key?.startsWith(prefix)) continue
        const separator = key.lastIndexOf(':')
        const id = key.slice(prefix.length, separator)
        if (!catalog.has(id)) continue
        const raw = storage.getItem(key)
        if (raw === null) continue
        const previous = savedCards.get(id)
        const record = previous?.key === key && previous.raw === raw ? previous.record : parseReviewRecord(raw)
        if (!record || String(record.attempts) !== key.slice(separator + 1)) continue
        if (record.attempts > (cards.get(id)?.record.attempts ?? 0)) cards.set(id, { key, raw, record })
      }

      const bookChanged = bookRaw !== savedBookRaw
      if (bookChanged) {
        savedBook = parseReviewHistory(bookRaw, catalog)
        savedBookRaw = bookRaw
      }
      const cardsChanged = cards.size !== savedCards.size
        || [...cards].some(([id, card]) => savedCards.get(id)?.raw !== card.raw)
      if (bookChanged || cardsChanged) {
        history = { ...savedBook }
        for (const [id, { record }] of cards) {
          if (record.attempts >= (history[id]?.attempts ?? 0)) history[id] = record
        }
      }
      savedCards = cards
      return storage
    } catch {
      storageAvailable = false
    }
  }

  function publish(day: string) {
    if (snapshot?.day === day && snapshot.history === history && snapshot.storageAvailable === storageAvailable) return
    snapshot = { day, history, storageAvailable, agenda: selectReviewAgenda(catalog, history, day) }
    for (const listener of listeners) listener()
  }

  function refresh() {
    read()
    publish(localDay(now()))
  }

  function save(storage: PersistedStorage, next: ReviewHistory, id: string) {
    const previous = savedCards.get(id)
    const record = next[id]
    const key = `${prefix}${id}:${record.attempts}`
    const raw = JSON.stringify(record)

    try {
      // The revision suffix keeps a late writer from replacing a newer attempt when Web Locks is unavailable.
      const occupied = storage.getItem(key)
      const competing = occupied !== null && parseReviewRecord(occupied)?.attempts === record.attempts
      if (!competing && (!previous || storage.getItem(previous.key) === previous.raw)) {
        storage.setItem(key, raw)
        const wrote = storage.getItem(key) === raw
        if (!read(storage)) {
          if (wrote) history = next
          return wrote
        }

        const latest = history[id]
        if (!wrote || !latest || latest.attempts < record.attempts) return false

        const obsoleteKey = latest.attempts > record.attempts ? key : previous?.key
        // Removing an older version is safe once a higher one has been read back.
        if (obsoleteKey) {
          try { storage.removeItem(obsoleteKey) } catch { /* The current version was already saved. */ }
        }
        return latest.attempts === record.attempts && savedCards.get(id)?.raw === raw
      }
      read(storage)
      return false
    } catch {
      storageAvailable = false
      history = next
      return true
    }
  }

  function rate(ticket: ReviewTicket, grade: ReviewGrade, entry: ReviewEntry = 'browse') {
    const storage = read()
    const date = now()
    const day = localDay(date)
    const atQueueFront = entry === 'browse' || selectReviewAgenda(catalog, history, day).items[0]?.ticket.id === ticket.id
    const next = atQueueFront && catalog.has(ticket.id) ? rateReview(history, ticket, grade, date) : history
    let accepted = history !== next

    if (accepted) {
      if (storage) accepted = save(storage, next, ticket.id)
      else history = next
    }

    publish(day)
    return accepted
  }

  refresh()

  return {
    rate,
    refresh,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
