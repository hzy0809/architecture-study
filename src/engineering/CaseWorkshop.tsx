import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { pageLabel, readingHref, storageKey } from '../progress'
import { canSubmitWorkshop, referenceCases, scoreWorkshop } from './workshopCases'
import type { WorkshopCase, WorkshopDraft } from './workshopCases'
import './workshop.css'

const workshopStorageKey = `${storageKey}:case-workshop-v1`
const emptyDraft: WorkshopDraft = { marked: [], choices: {}, reasoning: '', submitted: false }

function readCaseId() {
  try {
    const saved = window.localStorage.getItem(workshopStorageKey)
    return referenceCases.find(item => item.id === saved)?.id ?? referenceCases[0].id
  } catch {
    return referenceCases[0].id
  }
}

function draftKey(current: WorkshopCase) {
  return `${workshopStorageKey}:${current.id}`
}

function readDraft(current: WorkshopCase): WorkshopDraft {
  try {
    const saved = JSON.parse(window.localStorage.getItem(draftKey(current)) ?? 'null') as Partial<WorkshopDraft> | null
    if (!saved || typeof saved !== 'object') return emptyDraft

    const savedMarks = Array.isArray(saved.marked) ? new Set(saved.marked) : new Set()
    const marked = current.observations.filter(item => savedMarks.has(item.id)).map(item => item.id)
    const choices: WorkshopDraft['choices'] = {}
    for (const decision of current.decisions) {
      const option = decision.options.find(item => item.id === saved.choices?.[decision.id])
      if (option) choices[decision.id] = option.id
    }
    const reasoning = typeof saved.reasoning === 'string' ? saved.reasoning : ''
    const draft = { marked, choices, reasoning, submitted: false }
    return { ...draft, submitted: saved.submitted === true && canSubmitWorkshop(current, draft) }
  } catch {
    return emptyDraft
  }
}

function Pages({ pages }: { pages: number[] }) {
  return <div className="workshop-pages" role="group" aria-label="教材出处">
    {pages.map(page => <a key={page} href={readingHref({ page })}>{pageLabel(page).replace('PDF 第', '扫描第')}</a>)}
  </div>
}

type WorkshopScore = ReturnType<typeof scoreWorkshop>

function ObservationFeedback({ item }: { item: WorkshopScore['observations'][number] }) {
  const status = item.decisive
    ? (item.marked ? '抓到关键线索' : '漏掉关键线索')
    : (item.marked ? '误标背景信息' : '已排除背景信息')
  return <li data-tone={item.decisive === item.marked ? (item.marked ? 'positive' : 'neutral') : 'warning'}>
    <div className="workshop-feedback-label">
      <span>{status}</span>
      <span>{item.points === 1 ? '＋1 分' : item.points === -1 ? '−1 分' : '0 分'}</span>
    </div>
    <strong>{item.clue}</strong>
    <p>{item.why}</p>
    <Pages pages={item.pages} />
  </li>
}

function DecisionFeedback({ item }: { item: WorkshopScore['decisions'][number] }) {
  return <li data-tone={item.points ? 'positive' : 'warning'}>
    <div className="workshop-feedback-label"><span>{item.label}</span><span>{item.points} / 2 分</span></div>
    {item.points ? <p><strong>你的选择符合题设</strong> · {item.expected.title}</p> : <>
      <p><strong>你的选择</strong> · {item.selected?.title}</p>
      <p>{item.selected?.why}</p>
      <p><strong>参考选择</strong> · {item.expected.title}</p>
    </>}
    <p>{item.expected.why}</p>
    <Pages pages={item.pages} />
  </li>
}

export function CaseWorkshop() {
  const id = useId()
  const [caseId, setCaseId] = useState(readCaseId)
  const [drafts, setDrafts] = useState(() => Object.fromEntries(referenceCases.map(item => [item.id, readDraft(item)])))
  const [saveFailed, setSaveFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const feedbackHeading = useRef<HTMLHeadingElement>(null)
  const clueHeading = useRef<HTMLHeadingElement>(null)
  const reasoningField = useRef<HTMLTextAreaElement>(null)
  const form = useRef<HTMLFormElement>(null)
  const current = referenceCases.find(item => item.id === caseId)!
  const draft = drafts[caseId]
  const feedback = draft.submitted ? scoreWorkshop(current, draft) : null

  function save(key: string, value: string) {
    try {
      window.localStorage.setItem(key, value)
    } catch {
      setSaveFailed(true)
    }
  }

  function openCase(selected: WorkshopCase) {
    setCaseId(selected.id)
    setNotice('')
    save(workshopStorageKey, selected.id)
  }

  function updateDraft(next: WorkshopDraft) {
    setDrafts(previous => ({ ...previous, [caseId]: next }))
    setNotice('')
    save(draftKey(current), JSON.stringify(next))
  }

  function toggleClue(clueId: string) {
    const marked = draft.marked.includes(clueId)
      ? draft.marked.filter(key => key !== clueId)
      : [...draft.marked, clueId]
    updateDraft({ ...draft, marked })
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (draft.submitted) return
    if (!canSubmitWorkshop(current, draft)) {
      const missing = current.decisions.find(decision => !draft.choices[decision.id])
      setNotice(missing ? `请选择${missing.label}。` : '请先写下决策理由。')
      if (missing) form.current?.querySelector<HTMLInputElement>(`[name="${id}-${missing.id}"]`)?.focus()
      else reasoningField.current?.focus()
      return
    }
    updateDraft({ ...draft, submitted: true })
    requestAnimationFrame(() => feedbackHeading.current?.focus())
  }

  function retry() {
    updateDraft({ ...draft, submitted: false })
    requestAnimationFrame(() => clueHeading.current?.focus())
  }

  return <section className="case-workshop" aria-labelledby={`${id}-title`}>
    <header className="workshop-header">
      <h1 id={`${id}-title`}>案例分析与架构决策实战工坊</h1>
      <p>从现场记录标记线索，选定策略和验证方式，写下理由后再与参考分析对照。</p>
    </header>

    <div className="workshop-cases" role="group" aria-label="选择案例">
      {referenceCases.map(item => <button type="button" key={item.id} aria-pressed={item.id === caseId}
        aria-label={item.title} aria-describedby={`${id}-${item.id}-chapter`}
        aria-controls={`${id}-case`} onClick={() => openCase(item)}>
        <span id={`${id}-${item.id}-chapter`}>{item.chapter}</span><strong>{item.title}</strong>
      </button>)}
    </div>

    <article id={`${id}-case`} className="workshop-case" aria-labelledby={`${id}-case-title`}>
      <header className="workshop-brief">
        <div><h2 id={`${id}-case-title`}>{current.title}</h2><span>教学设定</span></div>
        <p>{current.brief}</p>
      </header>

      <form ref={form} noValidate onSubmit={submit} className="workshop-form">
        <div className="workshop-workspace">
          <section className="workshop-evidence" aria-labelledby={`${id}-clues`}>
            <h3 ref={clueHeading} tabIndex={-1} id={`${id}-clues`}>标记关键线索</h3>
            <p>选择记录中带下划线的片段。标记能改变你的判断或验证方式的事实，再选一次可以取消。</p>
            <ul className="workshop-observations">
              {current.observations.map(item => <li key={item.id}>
                <strong>{item.label}</strong>
                <p>{item.before}<button type="button" className="workshop-clue" disabled={draft.submitted}
                  aria-pressed={draft.marked.includes(item.id)} onClick={() => toggleClue(item.id)}>{item.clue}</button>{item.after}</p>
              </li>)}
            </ul>
            <p className="workshop-marked" aria-live="polite">已标记 {draft.marked.length} 条线索</p>
          </section>

          <div className="workshop-decisions">
            {current.decisions.map(decision => <fieldset key={`${caseId}-${decision.id}`} disabled={draft.submitted}
              aria-describedby={`${id}-${decision.id}-prompt`}>
              <legend>{decision.label}</legend>
              <p id={`${id}-${decision.id}-prompt`}>{decision.prompt}</p>
              {decision.options.map(option => <label key={option.id} className="workshop-choice">
                <input type="radio" name={`${id}-${decision.id}`} value={option.id}
                  checked={draft.choices[decision.id] === option.id} required
                  aria-label={option.title} aria-describedby={`${id}-${option.id}-detail`}
                  onChange={() => updateDraft({ ...draft, choices: { ...draft.choices, [decision.id]: option.id } })} />
                <span><strong>{option.title}</strong><span id={`${id}-${option.id}-detail`}>{option.detail}</span></span>
              </label>)}
            </fieldset>)}
          </div>
        </div>

        {!draft.submitted && <div className="workshop-write">
          <label htmlFor={`${id}-reasoning`}>决策理由</label>
          <p id={`${id}-reflection`}>{current.reflection}</p>
          <textarea ref={reasoningField} id={`${id}-reasoning`} aria-describedby={`${id}-reflection ${id}-draft-hint`}
            rows={4} required value={draft.reasoning}
            onChange={event => updateDraft({ ...draft, reasoning: event.target.value })} />
          <div className="workshop-submit">
            <button type="submit" className="button button-primary">提交决策</button>
            <p id={`${id}-draft-hint`}>草稿保存在当前浏览器。评分只计算线索和选择，决策理由留作自评。</p>
          </div>
          {notice && <p className="workshop-notice" role="alert">{notice}</p>}
        </div>}
        {saveFailed && <p className="workshop-notice" role="status">浏览器未能保存部分修改。当前页面仍可继续作答。</p>}
      </form>

      {feedback && <section className="workshop-feedback" aria-labelledby={`${id}-feedback`}>
        <header className="workshop-feedback-head">
          <div>
            <h3 ref={feedbackHeading} tabIndex={-1} id={`${id}-feedback`}>评分与反馈</h3>
            <p>关键线索每条加 1 分，误标每条扣 1 分，线索小计最低为 0。策略和验证方式各占 2 分。</p>
          </div>
          <output className="workshop-score" aria-label={`得分 ${feedback.total} 分，满分 ${feedback.limit} 分`}>
            <strong>{feedback.total}</strong><span> / {feedback.limit} 分</span>
          </output>
        </header>

        <section aria-labelledby={`${id}-evidence-score`}>
          <h4 id={`${id}-evidence-score`}>线索小计 {feedback.evidenceScore} / {feedback.evidenceLimit} 分</h4>
          <ul className="workshop-rubric workshop-rubric-observations">
            {feedback.observations.map(item => <ObservationFeedback key={item.id} item={item} />)}
          </ul>
        </section>

        <section aria-labelledby={`${id}-choice-score`}>
          <h4 id={`${id}-choice-score`}>策略和验证</h4>
          <ul className="workshop-rubric workshop-rubric-decisions">
            {feedback.decisions.map(item => <DecisionFeedback key={item.id} item={item} />)}
          </ul>
        </section>

        <section className="workshop-reflection" aria-labelledby={`${id}-self-check`}>
          <h4 id={`${id}-self-check`}>自评决策理由</h4>
          <div className="workshop-compare">
            <div><h5>你写的理由</h5><p className="workshop-learner-reasoning">{draft.reasoning}</p></div>
            <div><h5>参考分析</h5><p>{current.reference}</p></div>
          </div>
          <ul>{current.selfCheck.map(item => <li key={item.why}><p>{item.why}</p><Pages pages={item.pages} /></li>)}</ul>
        </section>
        <div className="workshop-retry">
          <button type="button" className="button button-primary" onClick={retry}>修改后重试</button>
          <p>会保留本次标记、选择和理由，便于逐项修订。</p>
        </div>
      </section>}
    </article>
  </section>
}
