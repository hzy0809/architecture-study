import { BookOpen, ClipboardList, Download, FileText, LibraryBig, MoveUpRight } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import book from 'virtual:architecture-book'
import { PageLink } from '../Reader'
import { pageLabel } from '../progress'
import { prepChapters } from './catalog'
import type { PrepChapter, PrepPanel } from './types'
import './exam.css'

type ExamProps = {
  chapter: number
  panel: PrepPanel
  onChapter: (chapter: number) => void
  onPanel: (panel: PrepPanel) => void
  onOpenPage: (page: number) => void
}

const panels = [
  { id: 'concepts', label: '高频概念', icon: LibraryBig },
  { id: 'case', label: '案例答题模板', icon: ClipboardList },
  { id: 'project', label: '项目论文提纲', icon: FileText },
] as const

const paperExamples = [
  { page: 721, title: '论软件系统建模方法及其应用', application: '第 3 问写项目中采用的方法与实际应用效果。' },
  { page: 722, title: '论软件架构风格', application: '第 3 问写项目中采用的风格与选用原因。' },
]

type DraftKind = Exclude<PrepPanel, 'concepts'>
type Draft = Record<string, string>
type DraftState = { answers: Draft; storage: 'empty' | 'saved' | 'unavailable' }
type Outline = PrepChapter['caseTemplate'] | PrepChapter['project']

const draftLabels = { case: '案例答题模板', project: '项目论文提纲' }
const pendingFields = new Map<string, string>()

function readDraft(key: string, steps: Outline['steps']): DraftState {
  const answers: Draft = {}
  let unavailable = false
  try {
    for (const { heading } of steps) {
      const value = window.localStorage.getItem(`${key}:${heading}`)
      if (value !== null) answers[heading] = value
    }
  } catch {
    unavailable = true
  }
  for (const { heading } of steps) {
    const pending = pendingFields.get(`${key}:${heading}`)
    if (pending !== undefined) {
      answers[heading] = pending
      unavailable = true
    }
  }
  return { answers, storage: unavailable ? 'unavailable' : Object.keys(answers).length ? 'saved' : 'empty' }
}

function Sources({ pages, onOpenPage }: { pages: readonly number[]; onOpenPage: ExamProps['onOpenPage'] }) {
  return (
    <ul className="exam-sources" aria-label="教材出处">
      {pages.map((page) => (
        <li key={page}>
          <PageLink className="exam-source" location={{ page }} onOpen={({ page: next }) => onOpenPage(next)}>
            {pageLabel(page)} <MoveUpRight size={13} aria-hidden="true" />
          </PageLink>
        </li>
      ))}
    </ul>
  )
}

function ConceptPanel({ entry, onOpenPage, id }: {
  entry: PrepChapter
  onOpenPage: ExamProps['onOpenPage']
  id: string
}) {
  const concepts = entry.concepts
    .map((concept) => ({ ...concept, coverage: book.examCoverage[concept.term] }))
    .sort((first, second) => second.coverage.pageCount - first.coverage.pageCount
      || second.coverage.matches.length - first.coverage.matches.length)

  return (
    <section className="exam-panel" id={id} aria-labelledby={`${id}-heading`}>
      <div className="exam-panel-heading">
        <h2 id={`${id}-heading`}>概念复习</h2>
        <p className="exam-note">
          按术语在全书正文中出现的页数排序，已排除页眉和目录。展开页码可回读原文。统计限于本版教材，历年试题频率未统计。
        </p>
      </div>
      <div className="exam-concept-layout">
        <ul className="exam-concepts">
          {concepts.map(({ term, explanation, prompt, pages, coverage }) => (
            <li className="exam-concept" key={term}>
              <div className="exam-concept-heading">
                <h3>{term}</h3>
                <details className="exam-coverage">
                  <summary aria-label={`${term}在正文中的出现位置，共 ${coverage.pageCount} 页`}>
                    正文出现 <strong>{coverage.pageCount}</strong> 页 · <strong>{coverage.matches.length}</strong> 章
                  </summary>
                  <ul aria-label={`${term}的命中页`}>
                    {coverage.matches.map(({ chapter, pages: matches }) => (
                      <li key={chapter}>
                        <strong>第 {chapter} 章</strong>
                        {matches.map(page => (
                          <PageLink key={page} className="exam-occurrence" location={{ page }}
                            onOpen={({ page: next }) => onOpenPage(next)}>PDF {page}</PageLink>
                        ))}
                      </li>
                    ))}
                  </ul>
                </details>
              </div>
              <p className="exam-concept-explanation">{explanation}</p>
              <p className="exam-concept-prompt"><strong>自测</strong><span>{prompt}</span></p>
              <Sources pages={pages} onOpenPage={onOpenPage} />
            </li>
          ))}
        </ul>
        <aside className="exam-draft-context" aria-label="教材备考依据">
          <section className="exam-brief">
            <h3>教材点名的论文技术</h3>
            <p>第 20 章建议复习架构风格及应用场景、质量属性及提升策略、架构评估、架构建模与描述。</p>
            <Sources pages={[726]} onOpenPage={onOpenPage} />
          </section>
          <PaperEvidence onOpenPage={onOpenPage} />
        </aside>
      </div>
    </section>
  )
}

function PaperEvidence({ onOpenPage }: Pick<ExamProps, 'onOpenPage'>) {
  return (
    <section className="exam-paper-evidence">
      <h3>本书所列两道论文题</h3>
      <p><strong>2 / 2</strong> 道要求交代项目与本人职责，并说明常用建模方法或架构风格。第 3 问都要回到所参与的项目。</p>
      <ul className="exam-paper-sources" aria-label="论文题实例出处">
        {paperExamples.map(({ page, title, application }) => (
          <li key={page}>
            <PageLink className="exam-source exam-paper-source" location={{ page }} onOpen={({ page: next }) => onOpenPage(next)}>
              <span>{title}<small>{pageLabel(page)}</small></span><MoveUpRight size={14} aria-hidden="true" />
            </PageLink>
            <p>{application}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function outlineText(outline: Outline, label: string, chapterTitle: string, answers?: Draft) {
  const steps = outline.steps.map(({ heading, prompt }, index) =>
    `${index + 1}. ${heading}\n${prompt}\n\n${answers?.[heading] || '【待填写】'}`)
  return [
    `${label} · ${answers ? '草稿' : '空白提纲'}`,
    chapterTitle,
    outline.title,
    outline.scenario,
    `教材出处\n${outline.pages.map(pageLabel).join('\n')}`,
    ...steps,
  ].join('\n\n') + '\n'
}

function DraftEditor({ kind, entry, chapterTitle, onOpenPage, id }: {
  kind: DraftKind
  entry: PrepChapter
  chapterTitle: string
  onOpenPage: ExamProps['onOpenPage']
  id: string
}) {
  const outline = kind === 'case' ? entry.caseTemplate : entry.project
  const key = `architecture-exam-v1:${book.sha256}:${entry.chapter}:${kind}`
  const [draft, setDraft] = useState(() => readDraft(key, outline.steps))
  const [exportMessage, setExportMessage] = useState('')

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(key + ':')) setDraft(readDraft(key, outline.steps))
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [key, outline])

  function edit(heading: string, value: string) {
    const field = `${key}:${heading}`
    try {
      window.localStorage.setItem(field, value)
      pendingFields.delete(field)
    } catch {
      pendingFields.set(field, value)
    }
    const next = readDraft(key, outline.steps)
    if (next.storage === 'unavailable') next.answers = { ...draft.answers, ...next.answers, [heading]: value }
    setDraft(next)
  }

  function download(type: 'draft' | 'blank') {
    try {
      const answers = type === 'draft' ? draft.answers : undefined
      const content = outlineText(outline, draftLabels[kind], chapterTitle, answers)
      const file = new Blob([content], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = `第${entry.chapter}章-${draftLabels[kind]}-${type === 'draft' ? '草稿' : '空白提纲'}.txt`
      document.body.append(link)
      try {
        link.click()
      } finally {
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
      setExportMessage(`${type === 'draft' ? '草稿' : '空白提纲'}已发起下载。`)
    } catch {
      setExportMessage('无法下载文本，请保留此页并重试。')
    }
  }

  return (
    <section className="exam-panel" id={id} aria-labelledby={`${id}-heading`}>
      <div className="exam-panel-heading">
        <h2 id={`${id}-heading`}>{outline.title}</h2>
        <div className="exam-export">
          <div className="exam-export-actions">
            <button type="button" className="button button-small" onClick={() => download('blank')}>导出空白提纲</button>
            <button type="button" className="button button-primary button-small" onClick={() => download('draft')}>
              <Download size={16} aria-hidden="true" /> 导出草稿
            </button>
          </div>
          <p className="exam-export-status" role="status">{exportMessage}</p>
        </div>
      </div>
      <div className="exam-draft-layout">
        <div className="exam-draft-context">
          <section className="exam-brief">
            <h3>{kind === 'case' ? '案例情境' : '项目写作任务'}</h3>
            <p>{outline.scenario}</p>
            <Sources pages={outline.pages} onOpenPage={onOpenPage} />
          </section>
          {kind === 'project' && <PaperEvidence onOpenPage={onOpenPage} />}
        </div>
        <div className="exam-draft-editor">
          <div className="exam-draft-heading">
            <h3>{kind === 'case' ? '答题步骤' : '论文段落'}</h3>
            <p role="status" className={draft.storage === 'unavailable' ? 'exam-storage-error' : 'exam-note'}>
              {draft.storage === 'saved' && '草稿已保存到此浏览器。'}
              {draft.storage === 'empty' && '填写后自动保存到此浏览器。'}
              {draft.storage === 'unavailable' && '本地草稿无法读取或保存。当前输入暂存在此页面会话，刷新或关闭前请导出草稿。'}
            </p>
          </div>
          <ol className="exam-draft-steps">
            {outline.steps.map(({ heading, prompt }, index) => {
              const fieldId = `${id}-${index}`
              return (
                <li className="exam-draft-step" key={heading}>
                  <label htmlFor={fieldId}>{heading}</label>
                  <p id={`${fieldId}-prompt`}>{prompt}</p>
                  <textarea id={fieldId} aria-describedby={`${fieldId}-prompt`} rows={3}
                    value={draft.answers[heading] ?? ''} onChange={(event) => edit(heading, event.target.value)} />
                </li>
              )
            })}
          </ol>
        </div>
      </div>
    </section>
  )
}

export function ExamPrep({ chapter, panel, onChapter, onPanel, onOpenPage }: ExamProps) {
  const id = useId()
  const entry = prepChapters.find((item) => item.chapter === chapter) ?? prepChapters[0]
  const currentChapter = book.chapters.find((item) => item.number === entry.chapter)!
  const panelId = `${id}-panel`

  return (
    <div className="exam-root">
      <div className="exam-hero">
        <div>
          <h1>考试重点与论文框架</h1>
          <p>{entry.focus}</p>
        </div>
        <div className="exam-chapter-control">
          <label htmlFor={`${id}-chapter`}>备考章节</label>
          <select id={`${id}-chapter`} value={entry.chapter} onChange={(event) => onChapter(Number(event.target.value))}>
            {book.chapters.filter(({ number }) => prepChapters.some((item) => item.chapter === number))
              .map(({ number, title }) => <option key={number} value={number}>第 {number} 章 {title}</option>)}
          </select>
          <PageLink className="exam-source" location={{ page: currentChapter.start }} onOpen={({ page }) => onOpenPage(page)}>
            <BookOpen size={15} aria-hidden="true" /> 阅读本章
          </PageLink>
        </div>
      </div>
      <div className="exam-controls" role="group" aria-label="备考练习类型">
        {panels.map(({ id: mode, label, icon: Icon }) => (
          <button key={mode} type="button" aria-pressed={panel === mode} aria-controls={panelId}
            onClick={() => onPanel(mode)}><Icon size={18} strokeWidth={1.8} aria-hidden="true" /> {label}</button>
        ))}
      </div>
      {panel === 'concepts'
        ? <ConceptPanel entry={entry} onOpenPage={onOpenPage} id={panelId} />
        : <DraftEditor key={`${entry.chapter}-${panel}`} kind={panel} entry={entry}
            chapterTitle={`第 ${currentChapter.number} 章 ${currentChapter.title}`} onOpenPage={onOpenPage} id={panelId} />}
    </div>
  )
}
