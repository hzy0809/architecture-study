import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import book from 'virtual:architecture-book'
import { activities } from '../../activityCatalog'
import { lessonHref } from '../../data/chapters'
import { pageLabel, readingHref } from '../../progress'
import { domains } from './catalog'
import type { CatalogItem, Scope } from './catalog'
import { PartFilter, StorageNotice } from './DiagnosisControls'
import { recordMistakeRetry } from './record'
import type { Assessment, ItemRecord } from './record'
import { useQuizDiagnosis } from './useQuizDiagnosis'

const dateFormat = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' })
const chapterTitles = new Map(book.chapters.map(chapter => [chapter.number, chapter.title]))

function QuizSource({ item }: { item: CatalogItem }) {
  const activity = activities.find(entry => entry.id === item.kind)
  return <div className="diagnosis-sources">
    <a href={activity ? `#lab-${activity.id}` : lessonHref(item.chapter, 'quiz')}>
      {activity ? '回到入门小测' : '回到章末测验'}
    </a>
    {item.pages.map(page => <a key={page} href={readingHref({ page })}>{pageLabel(page)}</a>)}
  </div>
}

function AttemptHistory({ record }: { record: ItemRecord }) {
  return <details className="diagnosis-history">
    <summary>作答记录（{record.history.length} 次）</summary>
    <ol>{[...record.history].reverse().map((attempt, index) => <li key={index}>
      <span>{attempt.source === 'legacy' ? '旧章末测验' : attempt.source === 'retry' ? '错题重练' : '测验提交'}</span>
      <strong data-correct={attempt.correct}>{attempt.correct ? '答对' : '答错'}</strong>
      <span>{record.item.options[record.item.choices.indexOf(attempt.choice)]}</span>
      {attempt.at !== null && <time dateTime={new Date(attempt.at).toISOString()}>{dateFormat.format(attempt.at)}</time>}
    </li>)}</ol>
  </details>
}

function PracticeQuestion({ item, headingId, onClose }: { item: CatalogItem; headingId: string; onClose: () => void }) {
  const group = useId()
  const firstOption = useRef<HTMLInputElement>(null)
  const result = useRef<HTMLDivElement>(null)
  const [choice, setChoice] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<Assessment | null>(null)

  useEffect(() => {
    if (feedback) result.current?.focus()
    else firstOption.current?.focus()
  }, [feedback])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (choice !== null && !feedback) setFeedback(recordMistakeRetry(item.id, choice))
  }

  return <form className="diagnosis-practice" onSubmit={submit} aria-labelledby={headingId}>
    {feedback ? <>
      <div ref={result} tabIndex={-1} className="diagnosis-feedback" role="status" data-correct={feedback.correct}>
        <strong>{feedback.correct ? '答对了，已巩固' : '答错了，仍待巩固'}</strong>
        {!feedback.correct && <p>参考答案：{item.options[item.answer]}</p>}
        {item.rationale && <p>{item.rationale}</p>}
        {!feedback.correct && choice !== null && item.optionReasons?.[choice] &&
          <p>所选选项的解析：{item.optionReasons[choice]}</p>}
      </div>
      <QuizSource item={item} />
    </> : <fieldset>
      <legend>选择答案</legend>
      {item.options.map((option, index) => <label key={item.choices[index]}>
        <input ref={index === 0 ? firstOption : undefined} type="radio" name={group} value={index}
          checked={choice === index} onChange={() => setChoice(index)} />
        {option}
      </label>)}
    </fieldset>}
    <div className="diagnosis-practice-actions">
      {feedback
        ? <button type="button" className="button button-primary" onClick={() => { setChoice(null); setFeedback(null) }}>再练一次</button>
        : <button type="submit" disabled={choice === null} className="button button-primary">提交重练</button>}
      <button type="button" className="button" onClick={onClose}>{feedback ? '收起结果' : '取消重练'}</button>
    </div>
  </form>
}

function MistakeEntry({ record, practicing, onPractice, onClose }: {
  record: ItemRecord
  practicing: boolean
  onPractice: () => void
  onClose: () => void
}) {
  const { item } = record
  const heading = useId()
  const retryButton = useRef<HTMLButtonElement>(null)
  const focusOnClose = useRef(false)
  useEffect(() => {
    if (!practicing && focusOnClose.current) {
      retryButton.current?.focus()
      focusOnClose.current = false
    }
  }, [practicing])

  return <article className="diagnosis-mistake" aria-labelledby={heading}>
    <div className="diagnosis-mistake-head">
      <div>
        <p className="diagnosis-mistake-location">第 {item.chapter} 章 {chapterTitles.get(item.chapter)} · {item.domain.label}</p>
        <h2 id={heading}>{item.prompt}</h2>
      </div>
      <div className="diagnosis-mistake-actions">
        <span className="diagnosis-status" data-status={record.status}>{record.status === 'resolved' ? '已巩固' : '待巩固'}</span>
        {!practicing && <button ref={retryButton} className="button button-primary button-small" type="button" onClick={onPractice}>重练</button>}
      </div>
    </div>
    {practicing ? <PracticeQuestion item={item} headingId={heading} onClose={() => {
      focusOnClose.current = true
      onClose()
    }} /> : <>
      <QuizSource item={item} />
      <AttemptHistory record={record} />
    </>}
  </article>
}

export function MistakeNotebook() {
  const [scope, setScope] = useState<Scope>('all')
  const [domain, setDomain] = useState('all')
  const [status, setStatus] = useState<'pending' | 'resolved'>('pending')
  const [practice, setPractice] = useState<string | null>(null)
  const activeStatusButton = useRef<HTMLButtonElement>(null)
  const { records, summary, saved, corrupt } = useQuizDiagnosis()
  const domainOptions = domains.filter(entry => scope === 'all' || entry.part === scope)
  const mistakes = [...records.values()].filter(record => record.status !== 'correct' &&
    (scope === 'all' || record.item.domain.part === scope) && (domain === 'all' || record.item.domain.id === domain))
  const pending = mistakes.filter(record => record.status === 'pending').length
  const showing = mistakes.filter(record => record.status === status || record.item.id === practice)
    .sort((left, right) => (right.latest.at ?? 0) - (left.latest.at ?? 0) || left.item.chapter - right.item.chapter)

  function chooseStatus(next: typeof status) {
    setStatus(next)
    setPractice(null)
  }

  function closePractice(record: ItemRecord) {
    if (record.status !== status) activeStatusButton.current?.focus()
    setPractice(null)
  }

  return <div className="diagnosis-root">
    <header className="diagnosis-heading">
      <div><h1>错题本</h1><p>错题可以单独重练。最近一次答对后移到「已巩固」，再次答错会回到「待巩固」。</p></div>
      <a className="button" href="#mastery">查看知识掌握度</a>
    </header>
    <StorageNotice saved={saved} corrupt={corrupt} />
    <div className="diagnosis-toolbar diagnosis-notebook-toolbar">
      <div className="diagnosis-filters">
        <PartFilter value={scope} onChange={next => { setScope(next); setDomain('all'); setPractice(null) }} />
        <label className="diagnosis-filter">知识领域
          <select value={domain} onChange={event => { setDomain(event.target.value); setPractice(null) }}>
            <option value="all">全部领域</option>
            {domainOptions.map(entry => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
          </select>
        </label>
      </div>
      <div className="diagnosis-status-filter" aria-label="错题状态" role="group">
        <button ref={status === 'pending' ? activeStatusButton : undefined} className="button button-small" type="button"
          aria-pressed={status === 'pending'} onClick={() => chooseStatus('pending')}>待巩固 <span>{pending}</span></button>
        <button ref={status === 'resolved' ? activeStatusButton : undefined} className="button button-small" type="button"
          aria-pressed={status === 'resolved'} onClick={() => chooseStatus('resolved')}>已巩固 <span>{mistakes.length - pending}</span></button>
      </div>
    </div>
    {showing.length > 0 ? <div className="diagnosis-mistake-list">
      {showing.map(record => <MistakeEntry key={record.item.id} record={record} practicing={record.item.id === practice}
        onPractice={() => setPractice(record.item.id)} onClose={() => closePractice(record)} />)}
    </div> : <div className="diagnosis-empty">
      {summary.measured === 0 ? <><h2>还没有作答记录</h2><p>提交一组测验后，答错的题目会出现在这里。</p>
        <a className="button button-primary" href={lessonHref(1, 'quiz')}>去做章末测验</a></>
        : status === 'pending' ? <><h2>当前范围没有待巩固的错题</h2><p>可以切换教材范围、知识领域或查看已巩固错题。</p></>
          : <><h2>当前范围没有已巩固的错题</h2><p>重练答对的错题会出现在这里。</p></>}
    </div>}
  </div>
}
