import { useEffect, useLayoutEffect, useState } from 'react'
import type { MouseEvent } from 'react'
import {
  BookOpen, Calculator, Check, FlaskConical, GitBranch, GraduationCap, LayoutDashboard, Moon,
  Network, Search as SearchIcon, SlidersHorizontal, Sun, Workflow, ClipboardPenLine, Radar, BookMarked,
} from 'lucide-react'
import book from 'virtual:architecture-book'
import { Activities } from './Activities'
import { activities } from './activityCatalog'
import { ExamPrep } from './exam/ExamPrep'
import { Lesson } from './lessons/Lesson'
import { lessonFor, lessonHref, resolveLesson } from './data/chapters'
import type { LessonLocation } from './data/chapters'
import { hasPrep, prepHref } from './exam/catalog'
import type { PrepPanel } from './exam/types'
import { PageLink, Reader } from './Reader'
import { Search } from './Search'
import { TodayReviewBadge, ReviewQueue } from './retention/review/Review'
import { importLegacyAttempts } from './retention/diagnosis/record'
import { useQuizDiagnosis } from './retention/diagnosis/useQuizDiagnosis'
import { MasteryView } from './retention/diagnosis/MasteryView'
import { MistakeNotebook } from './retention/diagnosis/MistakeNotebook'
import { PartSynthesis } from './retention/synthesis/PartSynthesis'
import './retention/learning.css'
import {
  chapterForPage, pageLabel, pageTitle, readProgress, readingHref, readingMinutes, storageKey, validPage,
} from './progress'
import type { Location, Progress } from './progress'

type ActivityId = (typeof activities)[number]['id']
const studyPages = { review: '每日复习', mastery: '掌握雷达', mistakes: '错题本' } as const
type StudyPage = keyof typeof studyPages
type Route =
  | { view: 'overview' }
  | { view: 'reader'; location: Location }
  | { view: 'search' }
  | { view: StudyPage }
  | { view: 'activity'; id: ActivityId }
  | { view: 'exam'; chapter: number; panel: PrepPanel }
  | { view: 'lesson'; location: LessonLocation }

const activityIcons = { style: Network, quality: SlidersHorizontal, formula: Calculator, case: GitBranch, evolution: Workflow, workshop: ClipboardPenLine }
const firstLocation = { page: book.chapters[0].start }
const firstPrepChapter = 7
const sectionCount = book.chapters.reduce((count, chapter) => count + chapter.sections.length, 0)

function hrefForRoute(route: Route) {
  switch (route.view) {
    case 'reader': return readingHref(route.location)
    case 'activity': return `#lab-${route.id}`
    case 'exam': return prepHref(route.chapter, route.panel)
    case 'lesson': return lessonHref(route.location.chapter, route.location.topic)
    case 'review': case 'mastery': case 'mistakes': return '#' + route.view
    case 'search': return '#search'
    case 'overview': return '#overview'
  }
}

function routeFromHash(progress: Progress): Route {
  const hash = window.location.hash
  if (!hash && progress.resumeLesson && progress.lastLesson) return { view: 'lesson', location: progress.lastLesson }
  if (!hash && progress.last) return { view: 'reader', location: progress.last }
  const lessonMatch = /^#lesson-(\d+)(?:\/([\w.-]+))?$/.exec(hash)
  if (lessonMatch) {
    const location = resolveLesson(Number(lessonMatch[1]), lessonMatch[2])
    if (location) return { view: 'lesson', location }
  }
  const studyPage = hash.slice(1)
  if (Object.hasOwn(studyPages, studyPage)) return { view: studyPage as StudyPage }
  if (hash === '#search') return { view: 'search' }
  if (hash === '#exam') return { view: 'exam', chapter: firstPrepChapter, panel: 'concepts' }

  const exam = /^#exam-(\d+)(?:\/(case|project))?$/.exec(hash)
  if (exam && hasPrep(Number(exam[1]))) {
    const panel = exam[2] === 'case' || exam[2] === 'project' ? exam[2] : 'concepts'
    return { view: 'exam', chapter: Number(exam[1]), panel }
  }

  const activity = activities.find(({ id }) => hash === `#lab-${id}`)
  if (activity) return { view: 'activity', id: activity.id }

  const destination = /^#page-(\d+)(?:\/section-([\d.]+))?$/.exec(hash)
  const page = Number(destination?.[1])
  if (validPage(page)) {
    const number = destination?.[2]
    const section = chapterForPage(page)?.sections.find((entry) => entry.page === page && entry.number === number)
    return { view: 'reader', location: { page, section: section?.number } }
  }

  return { view: 'overview' }
}

function Header({ route, last, theme, onNavigate, onTheme }: {
  route: Route
  last: Location | null
  theme: Progress['theme']
  onNavigate: (route: Route) => void
  onTheme: () => void
}) {
  const overview: Route = { view: 'overview' }
  const reader: Route = { view: 'reader', location: last ?? firstLocation }
  const lab: Route = { view: 'activity', id: route.view === 'activity' ? route.id : 'style' }
  const readingChapter = route.view === 'lesson' ? route.location.chapter : chapterForPage(last?.page ?? 0)?.number
  const exam: Route = route.view === 'exam' ? route : {
    view: 'exam', chapter: readingChapter && hasPrep(readingChapter) ? readingChapter : firstPrepChapter, panel: 'concepts',
  }
  const search: Route = { view: 'search' }

  function open(event: MouseEvent<HTMLAnchorElement>, destination: Route) {
    if (event.button !== 0 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    onNavigate(destination)
  }

  const navigation = [
    { label: '学习概览', route: overview, icon: LayoutDashboard },
    { label: '阅读教材', route: reader, icon: BookOpen },
    { label: '互动实验', route: lab, icon: FlaskConical },
    { label: '考试重点与论文框架', route: exam, icon: GraduationCap },
  ] as const

  return (
    <header className="site-header">
      <div className="site-header-inner">
        <a className="site-brand" href={hrefForRoute(overview)} onClick={(event) => open(event, overview)}>
          <span className="brand-mark"><BookOpen size={20} strokeWidth={1.8} /></span>
          <span>系统架构师互动研习平台</span>
        </a>
        <nav className="site-nav" aria-label="主导航">
          {navigation.map(({ label, route: item, icon: Icon }) => (
            <a key={item.view} href={hrefForRoute(item)} aria-current={route.view === item.view ? 'page' : undefined}
              onClick={(event) => open(event, item)}>
              <Icon size={17} strokeWidth={1.8} /> {label}
            </a>
          ))}
        </nav>
        <div className="header-actions">
          <a className="header-search" href={hrefForRoute(search)} onClick={(event) => open(event, search)}
            aria-label="全书搜索" aria-keyshortcuts="Control+k Meta+k"
            aria-current={route.view === 'search' ? 'page' : undefined}>
            <SearchIcon size={17} strokeWidth={1.9} /> <span>搜索</span><kbd>Ctrl K</kbd>
          </a>
          <button type="button" className="theme-button"
            aria-label={theme === 'light' ? '切换深色主题' : '切换浅色主题'} onClick={onTheme}>
            {theme === 'light' ? <Moon size={19} strokeWidth={1.75} /> : <Sun size={20} strokeWidth={1.8} />}
          </button>
        </div>
      </div>
    </header>
  )
}

function Dashboard({ progress, onOpen, onActivity }: {
  progress: Progress
  onOpen: (location: Location) => void
  onActivity: (id: ActivityId) => void
}) {
  const [part, setPart] = useState(book.parts[0].id)
  const { summary } = useQuizDiagnosis()
  const chapterTotal = book.chapters.length
  const completed = progress.completed.length
  const completedPercent = Math.round(completed / chapterTotal * 100)
  const scores = Object.values(progress.scores)
  const answered = scores.reduce((count, score) => count + score.total, 0)
  const correct = scores.reduce((count, score) => count + score.correct, 0)
  const chapters = book.chapters.filter((chapter) => chapter.part === part)
  const resume = progress.last ?? firstLocation

  return (
    <div className="dashboard">
      <div className="dashboard-top">
        <section className="study-hero" aria-labelledby="book-title">
          <div className="hero-copy">
            <p className="hero-label"><BookOpen size={16} strokeWidth={1.8} /> 教材研读 · 第 2 版</p>
            <h1 id="book-title"><span>系统架构</span><wbr /><span>设计师教程</span></h1>
            <p className="hero-byline">叶宏主编 · 清华大学出版社</p>
            <div className="hero-actions">
              <a className="button button-primary" href={lessonHref(progress.lastLesson?.chapter ?? 1, progress.lastLesson?.topic)}>
                {progress.lastLesson ? '继续研习' : '开始研习'}
              </a>
              <PageLink className="button button-hero-secondary" location={resume} onOpen={onOpen}>
                <BookOpen size={18} /> {progress.last ? '继续阅读' : '开始阅读'}
              </PageLink>
              <a href="#chapter-directory" className="button button-hero-secondary" onClick={(event) => {
                event.preventDefault()
                document.getElementById('chapter-directory')?.focus()
              }}>查看目录</a>
            </div>
            {progress.last && <p className="resume-position">{pageTitle(resume.page)} · PDF 第 {resume.page} 页</p>}
          </div>
          <PageLink className="book-cover-link" location={{ page: 1 }} onOpen={onOpen}>
            <img src={`${import.meta.env.BASE_URL}${book.pages[0].image}`}
              alt={`打开《${book.title}》封面`} width="1245" height="1445" />
          </PageLink>
        </section>
        <section className="progress-card" aria-labelledby="progress-title">
          <div className="study-progress-heading"><h2 id="progress-title">学习进度</h2><TodayReviewBadge /></div>
          <div className="progress-primary">
            <div className="progress-ring" style={{ '--progress': `${completedPercent}%` } as React.CSSProperties}
              role="img" aria-label={`已完成 ${completedPercent}%`}>
              <span>{completedPercent}%</span>
            </div>
            <div>
              <strong>{completed}<span> / {chapterTotal}</span></strong>
              <p>已完成章节</p>
            </div>
          </div>
          <div className="metric-lines">
            <div>
              <div className="metric-label"><span>已打开教材页</span><strong>{progress.visited.length} / {book.pageCount}</strong></div>
              <progress aria-label="已打开教材页" max={book.pageCount} value={progress.visited.length} />
            </div>
            <div className="metric-label"><span>最近测验汇总</span><strong>{answered ? `${correct} / ${answered}` : '暂无成绩'}</strong></div>
          </div>
          <nav className="study-snapshot" aria-label="测验复盘">
            <a href="#mastery"><Radar size={17} aria-hidden="true" /><span>掌握雷达</span><small>已测 {summary.measured} 题</small></a>
            <a href="#mistakes"><BookMarked size={17} aria-hidden="true" /><span>错题本</span><small>{summary.pending} 题待重练</small></a>
          </nav>
        </section>
      </div>

      <div className="dashboard-body">
        <section className="chapter-directory" id="chapter-directory" tabIndex={-1} aria-labelledby="directory-title">
          <div className="section-head">
            <h2 id="directory-title">教材目录</h2>
            <span className="muted">{chapterTotal} 章 · {sectionCount} 小节</span>
          </div>
          <div className="directory-panel">
            <div className="directory-parts" role="group" aria-label="选择上下篇">
              {book.parts.map((entry) => (
                <button type="button" key={entry.id} aria-pressed={part === entry.id}
                  onClick={() => setPart(entry.id)}>
                  <span>{entry.title}</span>
                  <small>{book.chapters.filter((chapter) => chapter.part === entry.id).length} 章</small>
                </button>
              ))}
            </div>
            <div className="part-project-entry">
              <span>{book.parts.find(entry => entry.id === part)?.title} · 项目实践</span><PartSynthesis part={part} />
            </div>
            <ul className="chapter-list">
              {chapters.map((chapter) => (
                <li key={chapter.number}>
                  <PageLink className="chapter-link" location={{ page: chapter.start }} onOpen={onOpen}>
                    <span className="chapter-index">{String(chapter.number).padStart(2, '0')}</span>
                    <span className="chapter-description">
                      <strong>{chapter.title}</strong>
                      <small>{chapter.sections.length} 小节 · 印刷页 {chapter.printedStart}–{chapter.printedEnd}</small>
                    </span>
                    {progress.completed.includes(chapter.number)
                      ? <span className="chapter-done"><Check size={16} /> 已完成</span>
                      : <span className="chapter-time">约 {readingMinutes(chapter.end - chapter.start + 1)} 分钟</span>}
                  </PageLink>
                  {lessonFor(chapter.number) && <a className="chapter-lesson-link" href={lessonHref(chapter.number)}
                    aria-label={`研习第 ${chapter.number} 章 ${chapter.title}`}>研习</a>}
                </li>
              ))}
            </ul>
            <p className="directory-estimate">预计阅读时间按每页 2 分钟估算。</p>
          </div>
        </section>
        <section className="activity-directory" aria-labelledby="activity-directory-title">
          <div className="section-head">
            <h2 id="activity-directory-title">互动实验</h2>
          </div>
          <div className="activity-list">
            {activities.map((activity) => {
              const Icon = activityIcons[activity.id]
              return (
                <button type="button" className="activity-tile" key={activity.id} onClick={() => onActivity(activity.id)}>
                  <span className="activity-tile-icon"><Icon size={20} strokeWidth={1.75} /></span>
                  <span className="activity-tile-content">
                    <strong>{activity.title}</strong>
                    <span>{activity.description}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}

function StudyWorkspace({ view }: { view: StudyPage }) {
  return <div className="study-workspace">
    <nav className="study-workspace-nav" aria-label="学习复盘导航">
      <a href="#overview">学习概览</a><span aria-hidden="true">/</span>
      {Object.entries(studyPages).map(([id, label]) =>
        <a href={'#' + id} key={id} aria-current={view === id ? 'page' : undefined}>{label}</a>)}
    </nav>
    {view === 'review' && <ReviewQueue />}
    {view === 'mastery' && <MasteryView />}
    {view === 'mistakes' && <MistakeNotebook />}
  </div>
}

export default function App() {
  const [progress, setProgress] = useState(readProgress)
  const [route, setRoute] = useState<Route>(() => routeFromHash(progress))
  const [query, setQuery] = useState('')
  const [saved, setSaved] = useState(true)
  const engineeringLab = route.view === 'activity' && (route.id === 'evolution' || route.id === 'workshop')

  function navigate(destination: Route) {
    const hash = hrefForRoute(destination)
    if (window.location.hash !== hash) window.history.pushState(null, '', hash)
    setRoute(destination)
  }

  function openReader(location: Location) {
    if (validPage(location.page)) navigate({ view: 'reader', location })
  }

  function openActivity(id: ActivityId) {
    navigate({ view: 'activity', id })
  }

  useLayoutEffect(() => {
    const previous = readProgress()
    importLegacyAttempts(previous.lessonAttempts, previous.scores)
  }, [])

  useEffect(() => {
    function restoreRoute() {
      setRoute(routeFromHash(readProgress()))
    }
    window.addEventListener('hashchange', restoreRoute)
    window.addEventListener('popstate', restoreRoute)
    return () => {
      window.removeEventListener('hashchange', restoreRoute)
      window.removeEventListener('popstate', restoreRoute)
    }
  }, [])

  useEffect(() => {
    function find(event: KeyboardEvent) {
      if (event.defaultPrevented || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (window.location.hash !== '#search') window.history.pushState(null, '', '#search')
        setRoute({ view: 'search' })
        document.getElementById('book-search')?.focus()
      }
    }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [route])

  useLayoutEffect(() => {
    if (route.view === 'lesson') {
      const location = route.location
      setProgress(previous => previous.resumeLesson && previous.lastLesson?.chapter === location.chapter &&
        previous.lastLesson.topic === location.topic ? previous : { ...previous, lastLesson: location, resumeLesson: true })
    }
    if (route.view !== 'reader') return
    const location = route.location
    setProgress((previous) => (
      previous.last?.page === location.page && previous.last.section === location.section &&
      previous.visited.includes(location.page) && !previous.resumeLesson
        ? previous
        : {
          ...previous,
          last: location,
          resumeLesson: false,
          visited: previous.visited.includes(location.page) ? previous.visited : [...previous.visited, location.page],
        }
    ))
  }, [route])

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = progress.theme
  }, [progress.theme])

  useLayoutEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(progress))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [progress])

  function toggleCompletion(chapter: number) {
    setProgress((previous) => ({
      ...previous,
      completed: previous.completed.includes(chapter)
        ? previous.completed.filter((number) => number !== chapter)
        : [...previous.completed, chapter],
    }))
  }

  function saveNote(key: string, content: string) {
    setProgress((previous) => ({ ...previous, notes: { ...previous.notes, [key]: content } }))
  }

  function saveScore(id: string, correct: number, total: number) {
    setProgress((previous) => ({ ...previous, scores: { ...previous.scores, [id]: { correct, total } } }))
  }

  return (
    <>
      <Header route={route} last={progress.last} theme={progress.theme} onNavigate={navigate}
        onTheme={() => setProgress((previous) => ({
          ...previous,
          theme: previous.theme === 'light' ? 'dark' : 'light',
        }))} />
      <main className="site-main">
        {route.view === 'overview' && <Dashboard progress={progress} onOpen={openReader} onActivity={openActivity} />}
        {(route.view === 'review' || route.view === 'mastery' || route.view === 'mistakes') && <StudyWorkspace view={route.view} />}
        {route.view === 'reader' && (
          <Reader location={route.location} progress={progress} onOpen={openReader}
            onToggle={toggleCompletion} onNote={saveNote} onActivity={openActivity} saved={saved} />
        )}
        {route.view === 'search' && <Search query={query} onQuery={setQuery} onOpen={openReader} />}
        {route.view === 'lesson' && <Lesson key={route.location.chapter} location={route.location} progress={progress} saved={saved}
          onOpenPage={page => openReader({ page })} onNote={saveNote} onToggle={toggleCompletion} onScore={saveScore}
          onAttempt={(chapter, attempt) => setProgress(previous => ({
            ...previous, lessonAttempts: { ...previous.lessonAttempts, [chapter]: attempt },
          }))} />}
        {route.view === 'exam' && (
          <ExamPrep chapter={route.chapter} panel={route.panel}
            onChapter={(chapter) => navigate({ ...route, chapter })}
            onPanel={(panel) => navigate({ ...route, panel })}
            onOpenPage={(page) => openReader({ page })} />
        )}
        {route.view === 'activity' && (
          <div className={engineeringLab ? 'engineering-workbench' : 'activity-workbench'}>
            {engineeringLab ? <nav className="engineering-nav" aria-label="实验导航">
              <a href="#overview">学习概览</a><span aria-hidden="true">/</span><span>互动实验</span>
              <label>切换实验<select value={route.id} onChange={e => openActivity(e.target.value as ActivityId)}>
                {activities.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
              </select></label>
            </nav> : <><h1>互动实验</h1>
            <nav aria-label="实验选择" className="activity-switcher">
              {activities.map((activity) => {
                const Icon = activityIcons[activity.id]
                return (
                  <button className="button" type="button" key={activity.id}
                    aria-pressed={route.id === activity.id} onClick={() => openActivity(activity.id)}>
                    <Icon size={18} /> {activity.title}
                  </button>
                )
              })}
            </nav></>}
            <Activities key={route.id} kind={route.id} scores={progress.scores}
              onOpenPage={(page) => openReader({ page })} onScore={saveScore} />
            {!engineeringLab && activities.filter((entry) => entry.id === route.id).map((activity) => (
              <p className="activity-source" key={activity.id}>
                <PageLink location={{ page: activity.page }} onOpen={openReader}>
                  教材出处 · 第 {activity.chapter} 章 · {pageLabel(activity.page)}
                </PageLink>
              </p>
            ))}
          </div>
        )}
      </main>
    </>
  )
}
