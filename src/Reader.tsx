import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { BookOpen, Check, FileText, FlaskConical, GraduationCap, Image, NotebookPen } from 'lucide-react'
import book from 'virtual:architecture-book'
import { activities } from './activityCatalog'
import { hasPrep, prepHref } from './exam/catalog'
import { lessonFor, lessonHref } from './data/chapters'
import {
  chapterForPage, pageLabel, pageTitle, readingHref, readingMinutes, sectionForLocation, sectionLineIndex, validPage,
} from './progress'
import type { Location, Progress } from './progress'

type Props = {
  location: Location
  progress: Progress
  onOpen: (location: Location) => void
  onToggle: (chapter: number) => void
  onNote: (key: string, content: string) => void
  onActivity: (id: (typeof activities)[number]['id']) => void
  saved: boolean
}

type PageLinkProps = {
  location: Location
  onOpen: Props['onOpen']
  children: React.ReactNode
  className?: string
  current?: boolean
  id?: string
}

export function PageLink({ location, onOpen, children, className, current, id }: PageLinkProps) {
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return
    event.preventDefault()
    onOpen(location)
  }

  return (
    <a href={readingHref(location)} onClick={open} className={className} id={id}
      aria-current={current ? 'location' : undefined}>
      {children}
    </a>
  )
}

function PageJump({ page, onOpen }: { page: number; onOpen: Props['onOpen'] }) {
  const [input, setInput] = useState(String(page))
  const [error, setError] = useState(false)

  useEffect(() => {
    setInput(String(page))
    setError(false)
  }, [page])

  function jump(event: FormEvent) {
    event.preventDefault()
    const target = /^\d+$/.test(input.trim()) ? Number(input) : NaN
    if (!validPage(target)) {
      setError(true)
      return
    }
    setInput(String(target))
    setError(false)
    onOpen({ page: target })
  }

  return (
    <form className="page-jump" onSubmit={jump}>
      <label htmlFor="page-jump-input">PDF 页码</label>
      <input id="page-jump-input" inputMode="numeric" value={input}
        onChange={(event) => { setInput(event.target.value); setError(false) }}
        aria-invalid={error} aria-describedby={error ? 'page-jump-error' : undefined} />
      <span className="muted">/ {book.pageCount}</span>
      <button type="submit" className="button button-small">跳转</button>
      {error && <span id="page-jump-error" className="field-error" role="alert">请输入 1–{book.pageCount} 的页码</span>}
    </form>
  )
}

function ChapterOutline({ location, onOpen }: Pick<Props, 'location' | 'onOpen'>) {
  const chapter = chapterForPage(location.page)
  const activeSection = sectionForLocation(location)
  const active = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(() => !window.matchMedia('(max-width: 760px)').matches)

  useLayoutEffect(() => {
    const list = active.current
    const selected = list?.querySelector('[aria-current="location"]')
    if (list && selected && list.clientHeight < list.scrollHeight) {
      const delta = selected.getBoundingClientRect().top - list.getBoundingClientRect().top
      list.scrollTop = Math.max(0, list.scrollTop + delta - 54)
    }
  }, [activeSection?.number, chapter?.number, expanded])

  return (
    <aside className="reader-outline" aria-label="阅读目录">
      <div className="side-heading"><BookOpen size={17} /> 阅读目录</div>
      <div className="outline-controls">
        <label htmlFor="chapter-picker">选择章节</label>
        <select id="chapter-picker" value={chapter?.number ?? 'outside'}
          onChange={(event) => {
            const next = book.chapters.find((entry) => entry.number === Number(event.target.value))
            onOpen({ page: next?.start ?? 1 })
          }}>
          <option value="outside">卷首与分隔页</option>
          {book.parts.map((part) => (
            <optgroup key={part.id} label={part.title}>
              {book.chapters.filter((entry) => entry.part === part.id).map((entry) => (
                <option key={entry.number} value={entry.number}>第 {entry.number} 章 {entry.title}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      {chapter ? (
        <details className="outline-details" open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
          <summary>本章小节 <span>{chapter.sections.length} 节</span></summary>
          <div className="outline-list" ref={active}>
            {chapter.sections.map((section) => (
              <PageLink key={section.number} className={`outline-link outline-level-${section.level}`}
                location={{ page: section.page, section: section.number }} onOpen={onOpen}
                current={section.number === activeSection?.number}>
                <span className="outline-number">{section.number}</span>
                <span>{section.title}</span>
              </PageLink>
            ))}
          </div>
        </details>
      ) : (
        <div className="outline-list front-links">
          {[
            { page: 1, title: '封面' }, { page: 4, title: '前言' }, { page: 6, title: '印刷目录' },
            ...book.parts.map((part) => ({ page: part.start - 2, title: `${part.title}分隔页` })),
            { page: book.pageCount, title: '封底' },
          ].map(({ page, title }) => (
            <PageLink key={page} location={{ page }} onOpen={onOpen} current={location.page === page}
              className="outline-link">{title}</PageLink>
          ))}
        </div>
      )}
    </aside>
  )
}

function PageNavigation({ page, onOpen }: { page: number; onOpen: Props['onOpen'] }) {
  return (
    <nav className="page-navigation" aria-label="PDF 翻页">
      <button type="button" className="button button-small" disabled={page === 1}
        onClick={() => onOpen({ page: page - 1 })}>上一页</button>
      <button type="button" className="button button-small" disabled={page === book.pageCount}
        onClick={() => onOpen({ page: page + 1 })}>下一页</button>
    </nav>
  )
}

export function Reader({ location, progress, onOpen, onToggle, onNote, onActivity, saved }: Props) {
  const [mode, setMode] = useState<'text' | 'scan'>(() =>
    location.page === 1 || location.page === book.pageCount ? 'scan' : 'text',
  )
  const { page } = location
  const entry = book.pages[page - 1]
  const chapter = chapterForPage(page)
  const section = sectionForLocation(location)
  const chapterDone = Boolean(chapter && progress.completed.includes(chapter.number))
  const noteKey = chapter ? `chapter-${chapter.number}` : `page-${page}`
  const inChapter = chapter ? progress.visited.filter((p) => p >= chapter.start && p <= chapter.end).length : 0
  const chapterLength = chapter ? chapter.end - chapter.start + 1 : 0
  const chapterActivities = activities.filter((activity) => activity.chapter === chapter?.number)
  const anchor = useRef<HTMLParagraphElement>(null)
  const currentLine = section && page === section.page ? sectionLineIndex(entry.lines, section) : -1

  useEffect(() => {
    if (mode !== 'text' || !location.section) return
    anchor.current?.scrollIntoView({ block: 'start' })
  }, [location, mode])

  return (
    <div className="reader-grid">
      <ChapterOutline location={location} onOpen={onOpen} />
      <section className="reader-main" aria-labelledby="reader-title">
        <header className="reader-heading">
          <div className="reader-path">{chapter ? book.parts.find((part) => part.id === chapter.part)?.title : '教材原文'}</div>
          <h1 id="reader-title">{pageTitle(page)}</h1>
          {section && <p className="reader-section-name">{section.number} {section.title}</p>}
          <div className="reader-metadata">
            <span>{pageLabel(page)}</span>
            {chapter && <span>本章预计 {readingMinutes(chapterLength)} 分钟</span>}
          </div>
        </header>
        <div className="reader-toolbar">
          <div className="segmented" aria-label="页内容显示方式">
            <button type="button" aria-pressed={mode === 'text'} onClick={() => setMode('text')}>
              <FileText size={17} /> 识别文本
            </button>
            <button type="button" aria-pressed={mode === 'scan'} onClick={() => setMode('scan')}>
              <Image size={17} /> 扫描原图
            </button>
          </div>
          {chapter && lessonFor(chapter.number) && <a className="reader-prep-link"
            href={lessonHref(chapter.number, section?.number)}><BookOpen size={17} /> 进入本节研习</a>}
          {chapter && hasPrep(chapter.number) && (
            <a className="reader-prep-link" href={prepHref(chapter.number)}>
              <GraduationCap size={17} /> 本章考试重点与论文框架
            </a>
          )}
          <a className="mobile-note-link" href="#reader-notes" onClick={(event) => {
            event.preventDefault()
            document.getElementById('study-note')?.focus()
          }}><NotebookPen size={16} /> 笔记</a>
        </div>
        <div className="reader-page-tools">
          <PageNavigation page={page} onOpen={onOpen} />
          <PageJump page={page} onOpen={onOpen} />
        </div>
        {mode === 'text' ? (
          <div className="document-panel">
            <p className="document-notice">OCR 识别文本 · 图表、公式和疑似错字请查阅扫描原图。</p>
            {entry.lines.length ? (
              <article className="ocr-text" aria-label={`PDF 第 ${page} 页识别文本`}>
                {entry.lines.map((line, index) => (
                  <p key={index} ref={index === currentLine ? anchor : undefined}
                    className={index === currentLine ? 'selected-line' : undefined}>{line}</p>
                ))}
              </article>
            ) : <p className="document-empty">此页没有识别文本。可切换到扫描原图阅读。</p>}
          </div>
        ) : (
          <figure className="document-panel document-scan">
            <img src={`${import.meta.env.BASE_URL}${entry.image}`} alt={`PDF 第 ${page} 页扫描原图`} />
            <figcaption>{pageLabel(page)}</figcaption>
          </figure>
        )}
        <div className="bottom-page-navigation"><PageNavigation page={page} onOpen={onOpen} /></div>
      </section>
      <aside className="reader-aside" aria-label="本页学习记录">
        {chapter && (
          <section className="reader-side-card">
            <h2>本章进度</h2>
            <span className="muted">已打开 {inChapter} / {chapterLength} 页</span>
            <progress aria-label="本章已打开页数" max={chapterLength} value={inChapter} />
            <button type="button" className={`button completion-toggle ${chapterDone ? 'is-complete' : ''}`}
              aria-pressed={chapterDone} onClick={() => onToggle(chapter.number)}>
              {chapterDone && <Check size={17} />}
              {chapterDone ? '取消完成标记' : '标记本章完成'}
            </button>
          </section>
        )}
        <section className="reader-side-card" id="reader-notes">
          <h2><NotebookPen size={18} /><label htmlFor="study-note">{chapter ? '本章笔记' : '本页笔记'}</label></h2>
          <textarea id="study-note" value={progress.notes[noteKey] ?? ''}
            placeholder={chapter ? '记录这章的要点或疑问…' : '记录这一页的内容…'}
            onChange={(event) => onNote(noteKey, event.target.value)} />
          <small className="muted" aria-live="polite">
            {saved ? '自动保存到当前浏览器' : '浏览器存储不可用，当前笔记暂未保存。'}
          </small>
        </section>
        {chapterActivities.length > 0 && (
          <section className="reader-side-card">
            <h2><FlaskConical size={18} /> 本章实验</h2>
            {chapterActivities.map((activity) => (
              <button className="button chapter-activity" type="button" key={activity.id}
                onClick={() => onActivity(activity.id)}>{activity.title}</button>
            ))}
          </section>
        )}
      </aside>
    </div>
  )
}
