import { useRef, useState, useSyncExternalStore } from 'react'
import type { Ref } from 'react'
import book from 'virtual:architecture-book'
import { lessons } from '../../data/chapters'
import { introCards } from '../../data/introActivities'
import {
  createReviewCatalog, DAILY_NEW_LIMIT, nextLocalMidnight, reviewCardId, reviewTicket, ticketKey,
} from './schedule'
import type { ReviewCard, ReviewGrade, ReviewItem, ReviewTicket } from './schedule'
import { createReviewStore, isReviewStorageKey, reviewStorageKey } from './store'
import type { ReviewEntry } from './store'
import './review.css'

const catalog = createReviewCatalog([
  ...lessons.flatMap(({ chapter, cards }) => cards.map(({ term, recall, answer, page }) => ({
    chapter, page, term, recall, definition: answer,
  }))),
  ...Object.values(introCards).flat(),
])
const storageKey = reviewStorageKey(book.sha256)
const reviewStore = createReviewStore(catalog, storageKey, () => window.localStorage)

let subscribers = 0
let stopClock: (() => void) | undefined

function observeReviewDay() {
  let timer = 0
  function refresh() {
    reviewStore.refresh()
    window.clearTimeout(timer)
    const now = new Date()
    const delay = nextLocalMidnight(now).getTime() - now.getTime()
    // The shorter check also catches clock and time-zone changes while the page stays open.
    timer = window.setTimeout(refresh, Math.min(60_000, delay))
  }
  function syncStorage(event: StorageEvent) {
    if (isReviewStorageKey(storageKey, event.key)) refresh()
  }
  window.addEventListener('focus', refresh)
  window.addEventListener('pageshow', refresh)
  window.addEventListener('storage', syncStorage)
  document.addEventListener('visibilitychange', refresh)
  refresh()

  return () => {
    window.clearTimeout(timer)
    window.removeEventListener('focus', refresh)
    window.removeEventListener('pageshow', refresh)
    window.removeEventListener('storage', syncStorage)
    document.removeEventListener('visibilitychange', refresh)
  }
}

function subscribe(listener: () => void) {
  const unsubscribe = reviewStore.subscribe(listener)
  if (++subscribers === 1) stopClock = observeReviewDay()
  return () => {
    unsubscribe()
    if (--subscribers === 0) stopClock?.()
  }
}

function useReview() {
  return useSyncExternalStore(subscribe, reviewStore.getSnapshot)
}

async function submitReview(ticket: ReviewTicket, grade: ReviewGrade, entry: ReviewEntry) {
  const gradeCard = () => reviewStore.rate(ticket, grade, entry)
  let entered = false
  try {
    if (navigator.locks) return await navigator.locks.request(storageKey, () => {
      entered = true
      return gradeCard()
    })
  } catch (error) {
    if (entered) throw error
  }
  return gradeCard()
}

const kindLabels = { due: '到期复习', new: '新卡', retry: '回练' }
const grades = [[0, '忘记'], [3, '模糊'], [5, '掌握']] as const

function RatingChoices({ ticket, entry, onRated }: { ticket: ReviewTicket; entry: ReviewEntry; onRated?: () => void }) {
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)

  async function rate(grade: ReviewGrade) {
    if (pending.current) return
    pending.current = true
    setSaving(true)
    try {
      if (await submitReview(ticket, grade, entry)) onRated?.()
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <div className="review-choices" role="group" aria-label="评价回想结果">
    {grades.map(([grade, label]) => (
      <button className={grade === 5 ? 'button button-primary' : 'button'} type="button"
        disabled={saving} key={grade} onClick={() => void rate(grade)}>{label}</button>
    ))}
  </div>
}

export function CardReviewActions({ card }: { card: ReviewCard }) {
  const { day, history, storageAvailable } = useReview()
  const id = reviewCardId(card)
  const record = history[id]
  const ticket = reviewTicket(id, record, day)
  const revealedTicket = useRef(ticketKey(ticket))
  const feedback = useRef<HTMLDivElement>(null)
  const canRate = ticket && ticketKey(ticket) === revealedTicket.current && catalog.has(id)

  return <div className="card-review-actions">
    {canRate && <RatingChoices ticket={ticket} entry="browse" onRated={() => feedback.current?.focus()} />}
    <div ref={feedback} tabIndex={-1} className="review-card-status" aria-live="polite">
      {!canRate && ticket?.kind === 'retry' && <p>本卡需要回练。收起卡片，重新回想后再查看释义。</p>}
      {!canRate && ticket && ticket.kind !== 'retry' && <p>请收起卡片，重新回想后再查看释义并评分。</p>}
      {!canRate && record && record.dueOn > day && <p>下次复习 <time dateTime={record.dueOn}>{record.dueOn}</time></p>}
      {!storageAvailable && <p className="review-warning">本次评分仅保留在当前标签页，刷新或关闭后会丢失。</p>}
    </div>
  </div>
}

export function TodayReviewBadge({ active = false }: { active?: boolean } = {}) {
  const { agenda } = useReview()
  const total = agenda.items.length

  return <a className="review-badge" href="#review" aria-current={active ? 'page' : undefined}
    aria-label={`今日待复习 ${total} 张`}
    title={`到期 ${agenda.due} 张，新卡 ${agenda.newCards} 张，回练 ${agenda.retry} 张`}>
    今日待复习 <span>{total}</span>
  </a>
}

function QueuedReviewCard({ item: { card, ticket }, revealButton, onRated }: {
  item: ReviewItem; revealButton: Ref<HTMLButtonElement>; onRated: () => void
}) {
  const [revealed, setRevealed] = useState(false)

  return <article className="review-current" aria-labelledby="current-review-card">
    <div className="review-card-meta">
      <span>{kindLabels[ticket.kind]}</span>
      <a href={`#page-${card.page}`}>第 {card.chapter} 章 · PDF 第 {card.page} 页</a>
    </div>
    <h2 id="current-review-card">{card.term}</h2>
    {card.recall && <p className="review-prompt">{card.recall}</p>}
    <button ref={revealButton} className="button" type="button" aria-expanded={revealed} aria-describedby="current-review-card"
      onClick={() => setRevealed(!revealed)}>{revealed ? '收起答案' : '显示答案'}</button>
    {revealed && <div className="review-answer">
      <p>{card.definition}</p>
      <RatingChoices ticket={ticket} entry="queue" onRated={onRated} />
    </div>}
  </article>
}

export function ReviewQueue() {
  const { agenda, history, day, storageAvailable } = useReview()
  const [lastCard, setLastCard] = useState<ReviewCard | null>(null)
  const revealButton = useRef<HTMLButtonElement>(null)
  const completeMessage = useRef<HTMLParagraphElement>(null)
  const next = agenda.items[0]
  const nextDue = Object.values(history).map(record => record.dueOn).filter(due => due > day).sort()[0]
  const lastReview = lastCard && history[reviewCardId(lastCard)]

  function focusNext() {
    if (next) setLastCard(next.card)
    window.requestAnimationFrame(() => (revealButton.current ?? completeMessage.current)?.focus())
  }

  return <section id="review" className="review-queue" aria-labelledby="review-title">
    <header className="review-heading">
      <h1 id="review-title">每日复习</h1>
      <p>先回想，再翻面。评分决定下次复习安排。</p>
    </header>
    <dl className="review-counts" aria-label="剩余卡片">
      <div><dt>到期（含逾期）</dt><dd>{agenda.due}</dd></div>
      <div><dt>今日新卡</dt><dd>{agenda.newCards}</dd></div>
      <div><dt>待回练</dt><dd>{agenda.retry}</dd></div>
    </dl>
    {!storageAvailable && <p className="review-warning" role="status">本次评分仅保留在当前标签页，刷新或关闭后会丢失。</p>}
    {next ? <QueuedReviewCard item={next} key={ticketKey(next.ticket)} revealButton={revealButton} onRated={focusNext} />
    : <div className="review-current">
      <p ref={completeMessage} tabIndex={-1} role="status">今天的队列已完成。</p>
      {nextDue && <p className="review-prompt">下次到期 <time dateTime={nextDue}>{nextDue}</time></p>}
    </div>}
    <p className="review-receipt" role="status">{lastCard && lastReview?.lastReviewedOn === day && <>
      「{lastCard.term}」{lastReview.retry ? '已加入今日回练' : '本次复习完成'}。下次到期 <time dateTime={lastReview.dueOn}>{lastReview.dueOn}</time>。
    </>}</p>
    <details className="review-rules">
      <summary>复习规则</summary>
      <p>到期卡优先。队列每天最多引入 {DAILY_NEW_LIMIT} 张新卡，章节和实验中主动学习的新卡也计入当天已学数量。</p>
      <p>忘记或模糊会安排回练。回练达到掌握后移出队列，原定的下次复习日期保留。</p>
      <a href="https://super-memory.com/english/ol/sm2.htm">SM‑2 算法原文</a>
    </details>
  </section>
}
