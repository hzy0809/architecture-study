import { useDeferredValue, useMemo, useState } from 'react'
import { activities } from './activityCatalog'
import { BookOpen, FileText, GraduationCap, Search as SearchIcon } from 'lucide-react'
import book from 'virtual:architecture-book'
import { chapterExercises, lessonHref, lessons } from './data/chapters'
import { PageLink } from './Reader'
import { chapterForPage, pageLabel, pageTitle, sectionLineIndex } from './progress'
import type { Location } from './progress'

const batchSize = 12

type Heading = { label: string; context: string; location: Location; key: string }
type PageText = { page: number; lines: string[]; fullText: string; offsets: number[] }
type LessonHit = { label: string; context: string; href: string; fullText: string }

function searchable(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/\s+/g, '')
}

function indexLessons(): LessonHit[] {
  return lessons.flatMap(lesson => {
    const chapter = book.chapters.find(ch => ch.number === lesson.chapter)!
    function entry(kind: string, label: string, topic: string, details: string) {
      return { label, context: `第 ${chapter.number} 章 ${chapter.title} · ${kind}`,
        href: lessonHref(chapter.number, topic), fullText: searchable(label + ' ' + details) }
    }
    return [
      ...lesson.sections.map(s => entry('逐节讲解',
        s.section + ' ' + chapter.sections.find(item => item.number === s.section)!.title,
        s.section, [s.explanation, s.application, s.workedExample?.title, s.workedExample?.formula,
          s.workedExample?.code, s.workedExample?.trace, ...(s.workedExample?.steps ?? [])].join(' '))),
      ...lesson.diagrams.map((d, i) => entry('交互图', d.title, 'diagram-' + (i + 1),
        d.nodes.map(n => n.label + ' ' + n.detail).join(' '))),
      ...lesson.tables.map((t, i) => entry('对照表', t.title, 'table-' + (i + 1),
        t.rows.map(row => row.cells.join(' ')).join(' '))),
      entry('动手实验', lesson.lab.title, 'lab', lesson.lab.scenarios.map(s => s.name + ' ' + s.situation).join(' ')),
      ...chapterExercises.filter(lab => lab.chapter === lesson.chapter).map(lab =>
        entry(lab.kind, lab.title, lab.topic, lesson.sections.filter(s => lab.sections.some(id => id === s.section))
          .map(s => s.explanation).join(' '))),
      entry('案例分析', lesson.caseStudy.title, 'case',
        lesson.caseStudy.situation + ' ' + lesson.caseStudy.tasks.map(t => t.ask).join(' ')),
      ...lesson.cards.map((c, i) => entry('复习闪卡', c.term, 'card-' + (i + 1), c.recall + ' ' + c.answer)),
    ]
  })
}

let index: { headings: Heading[]; text: PageText[]; lessons: LessonHit[] } | undefined

function searchIndex() {
  index ??= {
    lessons: [...activities.map(activity => ({
      label: activity.title, context: '互动实验 · ' + activity.description, href: '#lab-' + activity.id,
      fullText: searchable([activity.title, activity.description, activity.keywords].join(' ')),
    })), ...indexLessons()],
    headings: book.chapters.flatMap((chapter) => [
      {
        label: `第 ${chapter.number} 章 ${chapter.title}`,
        context: chapter.part === 'upper' ? '上篇' : '下篇',
        location: { page: chapter.start },
        key: `chapter-${chapter.number}`,
      },
      ...chapter.sections.map((section) => ({
        label: `${section.number} ${section.title}`,
        context: `第 ${chapter.number} 章 ${chapter.title}`,
        location: { page: section.page, section: section.number },
        key: section.number,
      })),
    ]),
    text: book.pages.map(({ page, lines }) => {
      const offsets: number[] = []
      let fullText = ''
      for (const line of lines) {
        offsets.push(fullText.length)
        fullText += searchable(line)
      }
      return { page, lines, fullText, offsets }
    }),
  }
  return index
}

function searchBook(query: string) {
  if (!query) return { headings: [], pages: [], lessons: [] }
  const { headings, text, lessons } = searchIndex()

  return {
    lessons: lessons.filter(hit => hit.fullText.includes(query)),
    headings: headings.filter(({ label }) => searchable(label).includes(query)),
    pages: text.flatMap((entry) => {
      const at = entry.fullText.indexOf(query)
      return at < 0 ? [] : [{ entry, at }]
    }),
  }
}

function matchingLine(entry: PageText, at: number) {
  let lineIndex = 0
  while (lineIndex + 1 < entry.offsets.length && entry.offsets[lineIndex + 1] <= at) lineIndex++
  return lineIndex
}

function pageSnippet(entry: PageText, at: number, query: string) {
  const lineIndex = matchingLine(entry, at)
  let endIndex = lineIndex + 1
  while (endIndex < entry.offsets.length && entry.offsets[endIndex] < at + query.length) endIndex++
  return entry.lines.slice(Math.max(0, lineIndex - 1), Math.max(endIndex, lineIndex + 2)).join(' ')
}

function matchingLocation(entry: PageText, at: number): Location {
  const match = matchingLine(entry, at)
  const sections = chapterForPage(entry.page)?.sections ?? []
  let closestLine = -1
  let closestSection: string | undefined
  for (const section of sections) {
    if (section.page !== entry.page) continue
    const index = sectionLineIndex(entry.lines, section)
    if (index <= match && index > closestLine) {
      closestLine = index
      closestSection = section.number
    }
  }
  return { page: entry.page, section: closestSection }
}

function Highlight({ text, query }: { text: string; query: string }) {
  const start = text.toLocaleLowerCase('zh-CN').indexOf(query.toLocaleLowerCase('zh-CN'))
  return start === -1 ? text : (
    <>{text.slice(0, start)}<mark>{text.slice(start, start + query.length)}</mark>{text.slice(start + query.length)}</>
  )
}

export function Search({ query, onQuery, onOpen }: {
  query: string
  onQuery: (query: string) => void
  onOpen: (location: Location) => void
}) {
  const normalized = searchable(query.trim())
  const deferred = useDeferredValue(normalized)
  const results = useMemo(() => searchBook(deferred), [deferred])
  const [headingLimit, setHeadingLimit] = useState(batchSize)
  const [pageLimit, setPageLimit] = useState(batchSize)
  const [lessonLimit, setLessonLimit] = useState(batchSize)

  return (
    <section className="search-layout" aria-labelledby="search-title">
      <h1 id="search-title">全书搜索</h1>
      <label htmlFor="book-search" className="form-label">输入章节、术语、案例或教材原文</label>
      <div className="search-field">
        <SearchIcon size={22} />
        <input id="book-search" autoFocus type="search" placeholder="例如：软件架构风格"
          value={query} onChange={(event) => {
            onQuery(event.target.value)
            setHeadingLimit(batchSize)
            setPageLimit(batchSize)
            setLessonLimit(batchSize)
          }} autoComplete="off" />
      </div>
      <div className="search-results" aria-busy={normalized !== deferred}>
        <p className="search-summary" aria-live="polite">
          {deferred
            ? `匹配 ${results.lessons.length} 条研习内容、${results.headings.length} 个目录条目、${results.pages.length} 个教材识别页。`
            : `可查找研习内容、章节标题和全书 ${book.pageCount} 页识别文本。`}
        </p>
        {deferred && results.headings.length + results.pages.length + results.lessons.length === 0 && (
          <p className="empty-results">没有匹配结果。可以试试较短的关键词。</p>
        )}
        {results.lessons.length > 0 && (
          <section aria-labelledby="search-lessons" className="search-group">
            <h2 id="search-lessons"><GraduationCap size={19} /> 研习内容</h2>
            <ul>{results.lessons.slice(0, lessonLimit).map(hit => <li key={hit.href}>
              <a className="search-hit" href={hit.href}><strong><Highlight text={hit.label} query={query.trim()} /></strong>
                <span>{hit.context}</span></a>
            </li>)}</ul>
            {lessonLimit < results.lessons.length && <button type="button" className="button search-more"
              onClick={() => setLessonLimit(n => n + batchSize)}>显示更多研习结果</button>}
          </section>
        )}
        {results.headings.length > 0 && (
          <section aria-labelledby="search-headings" className="search-group">
            <h2 id="search-headings"><BookOpen size={19} /> 目录</h2>
            <ul>
              {results.headings.slice(0, headingLimit).map(({ label, context, location, key }) => (
                <li key={key}>
                  <PageLink location={location} onOpen={onOpen} className="search-hit">
                    <strong><Highlight text={label} query={query.trim()} /></strong>
                    <span>{context} · {pageLabel(location.page)}</span>
                  </PageLink>
                </li>
              ))}
            </ul>
            {headingLimit < results.headings.length && (
              <button type="button" className="button search-more" onClick={() => setHeadingLimit((n) => n + batchSize)}>
                显示更多目录结果
              </button>
            )}
          </section>
        )}
        {results.pages.length > 0 && (
          <section aria-labelledby="search-pages" className="search-group">
            <h2 id="search-pages"><FileText size={19} /> 识别文本</h2>
            <ul>
              {results.pages.slice(0, pageLimit).map(({ entry, at }) => (
                <li key={entry.page}>
                  <PageLink location={matchingLocation(entry, at)} onOpen={onOpen} className="search-hit">
                    <strong>{pageTitle(entry.page)} · {pageLabel(entry.page)}</strong>
                    <span><Highlight text={pageSnippet(entry, at, deferred)} query={query.trim()} /></span>
                  </PageLink>
                </li>
              ))}
            </ul>
            {pageLimit < results.pages.length && (
              <button type="button" className="button search-more" onClick={() => setPageLimit((n) => n + batchSize)}>
                显示更多识别结果
              </button>
            )}
          </section>
        )}
      </div>
    </section>
  )
}
