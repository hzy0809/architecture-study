import { ClipboardPenLine, Download, MoveUpRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import book from 'virtual:architecture-book'
import type { PartId } from '../../book-types'
import { lessonHref, resolveLesson } from '../../data/chapters'
import { pageLabel, readingHref } from '../../progress'
import { readSynthesisDraft, saveSynthesisDraft, synthesisEvidence, synthesisKey, synthesisMarkdown, synthesisModes } from './draft'
import type { SynthesisDraft, SynthesisMode } from './draft'
import './synthesis.css'

type PartSynthesisProps = { part: PartId; chapter?: number }

const draftStorage = () => window.localStorage
const modeChoices = ['adr', 'summary'] as const

function SynthesisEditor({ part, chapter, mode, close }: PartSynthesisProps & { mode: SynthesisMode; close: () => void }) {
  const id = useId()
  const key = synthesisKey(book.sha256, part, mode)
  const spec = synthesisModes[mode]
  const chapters = book.chapters.filter(entry => entry.part === part)
  const [state, setState] = useState(() => readSynthesisDraft(key, draftStorage, {
    title: '',
    project: '',
    source: { chapter: chapters.some(entry => entry.number === chapter) ? chapter ?? null : null, section: '' },
    answers: {},
  }, mode))
  const [downloadStatus, setDownloadStatus] = useState('')
  const { draft, unavailable } = state
  const evidence = synthesisEvidence(book, part, draft.source)
  const markdown = synthesisMarkdown(book, part, mode, draft)

  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === key || event.key === null) {
        setState(previous => readSynthesisDraft(key, draftStorage, previous.draft, mode))
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [key, mode])

  function edit(patch: Partial<SynthesisDraft>) {
    const latest = readSynthesisDraft(key, draftStorage, draft, mode).draft
    const next = {
      ...latest,
      ...patch,
      answers: { ...latest.answers, ...patch.answers },
    }
    setState(saveSynthesisDraft(key, draftStorage, next))
    setDownloadStatus('')
  }

  function followEvidence(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) close()
  }

  function download() {
    if (!markdown) return
    try {
      const blob = new Blob([markdown.content], { type: 'text/markdown;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = markdown.filename
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setDownloadStatus('已发起 Markdown 下载。')
    } catch {
      setDownloadStatus('下载失败，草稿仍在此处，可重试。')
    }
  }

  const page = evidence?.section?.page ?? evidence?.chapter.start
  const lesson = evidence && (resolveLesson(evidence.chapter.number, evidence.section?.number)
    ?? resolveLesson(evidence.chapter.number))

  return (
    <>
      <div className="part-synthesis-fields">
        <label className="part-synthesis-field">
          <span>标题</span>
          <input type="text" value={draft.title} onChange={event => edit({ title: event.target.value })} />
        </label>
        <label className="part-synthesis-field">
          <span id={`${id}-project-label`}>项目与职责</span>
          <small id={`${id}-project`}>选一个你确实参与过的项目，说明目标、当前阶段和你负责的范围。</small>
          <textarea rows={3} value={draft.project} aria-labelledby={`${id}-project-label`} aria-describedby={`${id}-project`}
            onChange={event => edit({ project: event.target.value })} />
        </label>
        <fieldset className="part-synthesis-source">
          <legend>教材依据</legend>
          <div className="part-synthesis-selects">
            <label className="part-synthesis-field">
              <span>关联章节</span>
              <select value={evidence?.chapter.number ?? ''} onChange={event => edit({
                source: { chapter: event.target.value ? Number(event.target.value) : null, section: '' },
              })}>
                <option value="">选择本篇章节</option>
                {chapters.map(entry => (
                  <option key={entry.number} value={entry.number}>第 {entry.number} 章 {entry.title}</option>
                ))}
              </select>
            </label>
            {evidence && <label className="part-synthesis-field">
              <span>教材小节或模式（可选）</span>
              <select value={evidence.section?.number ?? ''} onChange={event => edit({
                source: { chapter: evidence.chapter.number, section: event.target.value },
              })}>
                <option value="">全章</option>
                {evidence.chapter.sections.map(entry => (
                  <option key={entry.number} value={entry.number}>{entry.number} {entry.title}</option>
                ))}
              </select>
            </label>}
          </div>
          {page !== undefined && <div className="part-synthesis-links">
            {lesson && <a href={lessonHref(lesson.chapter, lesson.topic)} onClick={followEvidence}>
              回看章节研习 <MoveUpRight size={13} aria-hidden="true" />
            </a>}
            <a href={readingHref({ page, section: evidence?.section?.number })} onClick={followEvidence}>
              教材原文 · {pageLabel(page)} <MoveUpRight size={13} aria-hidden="true" />
            </a>
          </div>}
        </fieldset>
        {spec.fields.map(field => (
          <label className="part-synthesis-field" key={field.id}>
            <span id={`${id}-${field.id}-label`}>{field.label}</span>
            <small id={`${id}-${field.id}`}>{field.prompt}</small>
            <textarea rows={3} value={draft.answers[field.id] ?? ''}
              aria-labelledby={`${id}-${field.id}-label`} aria-describedby={`${id}-${field.id}`}
              onChange={event => edit({ answers: { [field.id]: event.target.value } })} />
          </label>
        ))}
      </div>
      <footer className="part-synthesis-footer">
        <div className="part-synthesis-notices">
          <p role="status" className={unavailable ? 'part-synthesis-warning' : undefined}>
            {unavailable ? '浏览器暂时无法保存草稿。草稿仍可编辑和导出，请在刷新前导出。' : '草稿自动保存在此浏览器。'}
          </p>
          {downloadStatus && <p role="status">{downloadStatus}</p>}
          {!markdown && <p id={`${id}-download`}>填写项目与职责或任一项正文后可导出。</p>}
        </div>
        <button type="button" onClick={download} className="button button-primary"
          disabled={!markdown} aria-describedby={!markdown ? `${id}-download` : undefined}>
          <Download size={16} aria-hidden="true" /> 导出 Markdown
        </button>
      </footer>
    </>
  )
}

export function PartSynthesis({ part, chapter }: PartSynthesisProps) {
  const id = useId()
  const opener = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [mode, setMode] = useState<SynthesisMode>('adr')
  const [session, setSession] = useState(0)
  const partTitle = book.parts.find(entry => entry.id === part)?.title

  function open() {
    if (!dialog.current || dialog.current.open) return
    setSession(value => value + 1)
    dialog.current.showModal()
    title.current?.focus()
  }

  function close() {
    dialog.current?.close()
  }

  function keepFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return
    const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]',
    )
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title.current)) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  return (
    <>
      <button ref={opener} type="button" className="button button-small part-synthesis-opener"
        aria-haspopup="dialog" aria-controls={id} onClick={open}>
        <ClipboardPenLine size={16} aria-hidden="true" /> 架构决策记录 / 学习总结
      </button>
      <dialog ref={dialog} id={id} className="part-synthesis" aria-labelledby={`${id}-title`}
        onClose={() => opener.current?.focus()} onKeyDown={keepFocus}>
        <div className="part-synthesis-inner">
          <header className="part-synthesis-header">
            <h2 id={`${id}-title`} ref={title} tabIndex={-1}>{partTitle} · {synthesisModes[mode].title}</h2>
            <button type="button" className="part-synthesis-close" aria-label="关闭架构决策记录或学习总结" onClick={close}>
              <X size={21} aria-hidden="true" />
            </button>
          </header>
          <div className="part-synthesis-modes" role="group" aria-label="文档类型">
            {modeChoices.map(choice => (
              <button type="button" className="button button-small" key={choice} aria-pressed={mode === choice}
                onClick={() => setMode(choice)}>{synthesisModes[choice].title}</button>
            ))}
          </div>
          {session > 0 && <SynthesisEditor key={`${session}:${part}:${mode}`} part={part} chapter={chapter}
            mode={mode} close={close} />}
        </div>
      </dialog>
    </>
  )
}
