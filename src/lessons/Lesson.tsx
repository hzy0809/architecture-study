import { activities } from '../activityCatalog'
import { PartSynthesis } from '../retention/synthesis/PartSynthesis'
import { BookOpen, Check, ChevronLeft, ChevronRight, NotebookPen } from 'lucide-react'
import book from 'virtual:architecture-book'
import { FormulaLab, QualityLab, StyleLab, StudyCards, StudyQuiz } from '../Activities'
import { chapterExercises, lessonFor, lessonHref, lessonModes, lessons } from '../data/chapters'
import type { LessonLocation } from '../data/chapters'
import type { ChapterLesson } from '../data/chapters/types'
import type { Chapter } from '../book-types'
import { readingHref } from '../progress'
import type { Progress, QuizAttempt } from '../progress'
import { InteractiveDiagram, SourcePages } from './Illustrations'
import { ChannelLab, ScenarioLab, SpeedupLab } from './Labs'
import { SharedKeyLab, SignatureLab } from './SecurityLabs'
import { TraceabilityLab } from './TraceabilityLab'
import { RelationalLab } from './RelationalLab'
import { QualityScenarioLab } from './QualityScenarioLab'
import { EvolutionDistanceLab, WebsiteStagesLab } from './EvolutionLabs'
import { EdgeLab } from './EdgeLab'
import { NetworkPathsLab } from './NetworkPathsLab'
import { SecurityModelLab } from './SecurityModelLab'
import { ReplayLab } from './ReplayLab'
import { EssaySequenceLab } from './EssaySequenceLab'
import './lesson.css'

const exerciseViews = {
  channel: ChannelLab, speedup: SpeedupLab, authorization: SignatureLab,
  'shared-keys': SharedKeyLab, trace: TraceabilityLab, relations: RelationalLab,
  styles: StyleLab, 'quality-scenario': QualityScenarioLab, tradeoff: QualityLab, reliability: FormulaLab,
  stages: WebsiteStagesLab, distance: EvolutionDistanceLab, edge: EdgeLab, paths: NetworkPathsLab,
  'security-model': SecurityModelLab, replay: ReplayLab, 'essay-sequence': EssaySequenceLab,
}

type Props = {
  location: LessonLocation
  progress: Progress
  saved: boolean
  onNote: (key: string, text: string) => void
  onToggle: (chapter: number) => void
  onScore: (key: string, correct: number, total: number) => void
  onAttempt: (chapter: number, attempt: QuizAttempt) => void
  onOpenPage: (page: number) => void
}

function SectionReading({ chapter, lesson, topic }: { chapter: Chapter; lesson: ChapterLesson; topic: string }) {
  const index = lesson.sections.findIndex(item => item.section === topic)
  const item = lesson.sections[index]
  const current = chapter.sections.find(s => s.number === item.section)!
  const outline = chapter.sections.map(section => (
    <a key={section.number} href={lessonHref(chapter.number, section.number)}
      aria-current={current.number === section.number ? 'location' : undefined}>
      <small>{section.number}</small> {section.title}
    </a>
  ))
  return <div className="lesson-reading">
    <aside className="lesson-outline">
      <label className="lesson-mobile-outline">选择讲解小节
        <select value={current.number} onChange={e => { window.location.hash = lessonHref(chapter.number, e.target.value) }}>
          {chapter.sections.map(s => <option key={s.number} value={s.number}>{s.number} {s.title}</option>)}
        </select>
      </label>
      <nav aria-label="逐节讲解目录"><h2>本章目录</h2>{outline}</nav>
    </aside>
    <article className="lesson-box lesson-reading-text">
      <p className="lesson-position">第 {index + 1} / {lesson.sections.length} 节</p>
      <h2>{current.number} {current.title}</h2>
      <p>{item.explanation}</p>
      <div className="lesson-example"><h3>应用与判断</h3><p>{item.application}</p></div>
      <SourcePages pages={item.pages} />
      {item.workedExample && <section className="lesson-worked" aria-label={item.workedExample.title}>
        <h3>{item.workedExample.title}</h3>
        {item.workedExample.formula && <p className="lesson-equation">{item.workedExample.formula}</p>}
        <ol>{item.workedExample.steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
        {item.workedExample.code && <pre><code>{item.workedExample.code}</code></pre>}
        {item.workedExample.trace && <pre><samp>{item.workedExample.trace}</samp></pre>}
        <SourcePages pages={item.workedExample.pages} />
      </section>}
      {chapterExercises.filter(lab => lab.chapter === chapter.number && lab.sections.some(s => s === topic)).map(lab =>
        <a className="lesson-exercise-link" href={lessonHref(chapter.number, lab.topic)} key={lab.topic}>
          {lab.kind === '定量演练' ? '动手试算' : '进入实验'} · {lab.title}</a>)}
      {activities.filter(activity => activity.sections?.includes(topic)).map(activity =>
        <a className="lesson-related-lab" href={'#lab-' + activity.id} key={activity.id}>{activity.title}</a>)}
      <nav className="lesson-pagination" aria-label="研习顺序">
        {index > 0 && <a className="button button-small" href={lessonHref(chapter.number, lesson.sections[index - 1].section)}>
          <ChevronLeft size={15} /> 上一节</a>}
        <a className="button button-small" href={lessonHref(chapter.number, lesson.sections[index + 1]?.section ?? 'visuals')}>
          {index + 1 < lesson.sections.length ? '下一节' : '研习交互图表'} <ChevronRight size={15} /></a>
      </nav>
    </article>
  </div>
}

function Visuals({ lesson, topic }: { lesson: ChapterLesson; topic: string }) {
  const value = topic === 'visuals' ? 'diagram-1' : topic
  const index = Number(value.split('-')[1]) - 1
  const diagram = value.startsWith('diagram-') ? lesson.diagrams[index] : undefined
  const table = value.startsWith('table-') ? lesson.tables[index] : undefined
  return <div className="lesson-stack">
    <label className="lesson-chooser">选择图或对照表
      <select value={value} onChange={e => { window.location.hash = lessonHref(lesson.chapter, e.target.value) }}>
        <optgroup label="交互图">{lesson.diagrams.map((d, i) => <option key={d.title} value={'diagram-' + (i + 1)}>{d.title}</option>)}</optgroup>
        <optgroup label="对照表">{lesson.tables.map((t, i) => <option key={t.title} value={'table-' + (i + 1)}>{t.title}</option>)}</optgroup>
      </select>
    </label>
    {diagram && <InteractiveDiagram key={value} diagram={diagram} />}
    {table && <section className="lesson-box"><h2>{table.title}</h2>
      <div className="lesson-table-wrap"><table aria-label={table.title}>
        <thead><tr>{table.columns.map(text => <th scope="col" key={text}>{text}</th>)}<th scope="col">教材出处</th></tr></thead>
        <tbody>{table.rows.map(row => <tr key={row.cells[0]}>
          <th scope="row">{row.cells[0]}</th>{row.cells.slice(1).map((cell, i) => <td key={i}>{cell}</td>)}
          <td><SourcePages pages={[row.page]} /></td>
        </tr>)}</tbody>
      </table></div>
    </section>}
  </div>
}

export function Lesson({ location, progress, saved, onOpenPage, onNote, onScore, onAttempt, onToggle }: Props) {
  const { chapter: number, topic } = location
  const lesson = lessonFor(number)!
  const chapter = book.chapters.find(item => item.number === number)!
  const isSection = lesson.sections.some(item => item.section === topic)
  const exercises = chapterExercises.filter(lab => lab.chapter === number)
  const exercise = exercises.find(lab => lab.topic === topic)
  const Exercise = exercise && exerciseViews[exercise.topic]
  const mode = isSection ? 'sections' : exercise ? 'lab' : /^(table|diagram)-/.test(topic) ? 'visuals' : topic.startsWith('card-') ? 'cards' : topic
  const complete = progress.completed.includes(number)
  const noteKey = 'chapter-' + number
  const source = chapter.sections.find(section => section.number === topic)
  const card = topic.startsWith('card-') ? lesson.cards[Number(topic.slice(5)) - 1] : null
  const storageStatus = saved ? '已启用本地自动保存' : '浏览器存储不可用，本次输入暂存在当前页面。'
  return <div className="lesson-root">
    <header className="lesson-header">
      <div><p className="lesson-position">{book.parts.find(p => p.id === chapter.part)?.title} · 第 {number} 章</p>
        <h1>{chapter.title}</h1><p>{lesson.lead}</p></div>
      <div className="lesson-header-controls">
        <label>选择研习章节<select value={number} onChange={e => { window.location.hash = lessonHref(Number(e.target.value)) }}>
          {lessons.map(l => <option key={l.chapter} value={l.chapter}>
            第 {l.chapter} 章 {book.chapters.find(c => c.number === l.chapter)?.title}
          </option>)}
        </select></label>
        <a href={readingHref({ page: source?.page ?? chapter.start, section: source?.number })}><BookOpen size={16}/> 阅读教材原文</a>
      </div>
    </header>
    <nav className="lesson-modes" aria-label="本章研习">
      {lessonModes.map(m => <a key={m.id} href={lessonHref(number, m.id === 'sections' ? (isSection ? topic : undefined) : m.id)}
        aria-current={mode === m.id ? 'page' : undefined}>{m.title}</a>)}
    </nav>
    {mode === 'sections' && <SectionReading chapter={chapter} lesson={lesson} topic={topic} />}
    {mode === 'visuals' && <Visuals lesson={lesson} topic={topic} />}
    {mode === 'lab' && <div className="lesson-stack">
      {exercises.length > 0 && <label className="lesson-chooser">选择实验
        <select value={topic} onChange={e => { window.location.hash = lessonHref(number, e.target.value) }}>
          <option value="lab">{lesson.lab.title}</option>
          {exercises.map(lab => <option key={lab.topic} value={lab.topic}>{lab.title}</option>)}
        </select>
      </label>}
      {topic === 'lab' && <ScenarioLab lab={lesson.lab} />}
      {Exercise && <div className={Exercise === StyleLab || Exercise === QualityLab || Exercise === FormulaLab ? 'act-root' : undefined}>
        <Exercise onOpenPage={onOpenPage} />
      </div>}
    </div>}
    {mode === 'quiz' && <div className="act-root"><StudyQuiz key={number} kind={'lesson-' + number} title="章末选择题"
      scores={progress.scores} onScore={onScore} initial={progress.lessonAttempts[number]}
      onAttempt={attempt => onAttempt(number, attempt)} onOpenPage={onOpenPage}
      items={lesson.questions.map(q => ({ prompt: q.stem, options: q.options.map(o => o.text), answer: q.answer,
        optionReasons: q.options.map(o => o.why), rationale: '', chapter: number, page: q.pages[0], additionalPages: q.pages.slice(1) }))} /></div>}
    {mode === 'case' && <section className="lesson-box lesson-case">
      <h2>{lesson.caseStudy.title}</h2><p className="lesson-situation">{lesson.caseStudy.situation}</p>
      {lesson.caseStudy.tasks.map((task, i) => {
        const key = 'case-' + number + '-' + i
        return <div className="lesson-case-task" key={key}>
          <label>{i + 1}. {task.ask}<textarea rows={3} value={progress.notes[key] ?? ''}
            onChange={e => onNote(key, e.target.value)} /></label>
          <details><summary>对照参考分析</summary><p>{task.model}</p><SourcePages pages={task.pages} /></details>
        </div>
      })}<small className="muted">{storageStatus}</small>
    </section>}
    {mode === 'cards' && <div className="act-root"><StudyCards key={number + '-' + topic} initialTerm={card?.term}
      items={lesson.cards.map(c => ({ ...c, chapter: number, definition: c.answer }))}
      searchLabel="搜索本章闪卡" onOpenPage={onOpenPage} /></div>}
    <footer className="lesson-record">
      <PartSynthesis part={chapter.part} chapter={number} />
      <details><summary><NotebookPen size={16} /> 本章笔记</summary>
        <label>研习笔记<textarea rows={3} value={progress.notes[noteKey] ?? ''} onChange={e => onNote(noteKey, e.target.value)} /></label>
        <small className="muted">{storageStatus}</small>
      </details>
      <button type="button" className="button" aria-pressed={complete} onClick={() => onToggle(number)}>
        {complete && <Check size={16} />}{complete ? '取消完成标记' : '标记本章完成'}</button>
    </footer>
  </div>
}
