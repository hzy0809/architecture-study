import type { Book, PartId } from '../../book-types'

export const synthesisModes = {
  adr: {
    title: '架构决策记录',
    fields: [
      { id: 'context', label: '决策背景', prompt: '哪个现状、约束或质量目标让这个决定现在必须做？' },
      { id: 'options', label: '备选方案', prompt: '写下至少两个可行方案，可包括维持现状。用同一组约束比较它们。' },
      { id: 'decision', label: '决定与理由', prompt: '选择哪一个方案？哪一条证据或约束改变了你的选择？' },
      { id: 'tradeoffs', label: '收益、代价与风险', prompt: '哪些指标会改善？哪些代价、限制或风险需要接受？' },
      { id: 'validation', label: '验证与下一步', prompt: '怎样验证这个选择？写出验证场景、可观察的成功条件和应重审的信号。' },
    ],
  },
  summary: {
    title: '学习总结',
    fields: [
      { id: 'learning', label: '学到的观点', prompt: '用自己的话解释这个章节或模式如何解决一种具体问题。' },
      { id: 'application', label: '项目中的应用', prompt: '这个思路可以用在项目的哪个场景？写出可以执行的第一步。' },
      { id: 'limits', label: '适用条件与边界', prompt: '哪些前提成立时才适用？在什么条件下你会换一种做法？' },
      { id: 'next', label: '下一步与观察', prompt: '你还要验证什么？写下能支持或推翻当前判断的结果。' },
    ],
  },
} as const

export type SynthesisMode = keyof typeof synthesisModes
type BookSource = Pick<Book, 'title' | 'sha256' | 'parts' | 'chapters'>

export type SynthesisDraft = {
  title: string
  project: string
  source: { chapter: number | null; section: string }
  answers: Record<string, string>
}

type DraftState = { draft: SynthesisDraft; unavailable: boolean }
type DraftStorage = () => Pick<Storage, 'getItem' | 'setItem'>

const unsavedDrafts = new Map<string, SynthesisDraft>()

export function synthesisKey(sha256: string, part: PartId, mode: SynthesisMode) {
  return `architecture-synthesis-v1:${sha256}:${part}:${mode}`
}

export function synthesisEvidence(book: BookSource, part: PartId, source: SynthesisDraft['source']) {
  const chapter = book.chapters.find(entry => entry.part === part && entry.number === source.chapter)
  if (!chapter) return null
  return { chapter, section: chapter.sections.find(entry => entry.number === source.section) }
}

export function readSynthesisDraft(key: string, storage: DraftStorage, fallback: SynthesisDraft, mode: SynthesisMode): DraftState {
  const pending = unsavedDrafts.get(key)
  if (pending) return { draft: pending, unavailable: true }
  try {
    const raw = storage().getItem(key)
    if (!raw) return { draft: fallback, unavailable: false }
    const stored = JSON.parse(raw) as Partial<SynthesisDraft> | null
    const draft = {
      title: typeof stored?.title === 'string' ? stored.title : '',
      project: typeof stored?.project === 'string' ? stored.project : '',
      source: {
        chapter: typeof stored?.source?.chapter === 'number' ? stored.source.chapter : null,
        section: typeof stored?.source?.section === 'string' ? stored.source.section : '',
      },
      answers: Object.fromEntries(synthesisModes[mode].fields.flatMap(({ id }) => {
        const value = stored?.answers?.[id]
        return typeof value === 'string' ? [[id, value]] : []
      })),
    }
    return { draft, unavailable: false }
  } catch {
    return { draft: fallback, unavailable: true }
  }
}

export function saveSynthesisDraft(key: string, storage: DraftStorage, draft: SynthesisDraft): DraftState {
  try {
    storage().setItem(key, JSON.stringify(draft))
    unsavedDrafts.delete(key)
    return { draft, unavailable: false }
  } catch {
    unsavedDrafts.set(key, draft)
    return { draft, unavailable: true }
  }
}

function filenameTitle(title: string) {
  const safe = title.replace(/[<>:"/\\|?*\p{C}]/gu, '-').replace(/\s+/gu, ' ').replace(/^[. ]+|[. ]+$/gu, '')
  return Array.from(safe).slice(0, 45).join('').replace(/[. ]+$/u, '') || '草稿'
}

export function synthesisMarkdown(book: BookSource, part: PartId, mode: SynthesisMode, draft: SynthesisDraft) {
  const partTitle = book.parts.find(entry => entry.id === part)?.title
  const evidence = synthesisEvidence(book, part, draft.source)
  const spec = synthesisModes[mode]
  const sections = spec.fields.flatMap(({ id, label }) => {
    const value = draft.answers[id]
    return value?.trim() ? [`## ${label}\n\n${value}`] : []
  })
  const project = draft.project.trim() ? [`## 项目与职责\n\n${draft.project}`] : []
  if (!partTitle || (!project.length && !sections.length)) return null

  const source = [
    `- 教材：《${book.title}》`,
    `- 版本 SHA-256：${book.sha256}`,
    `- 篇章：${partTitle}`,
  ]
  if (evidence) {
    const { chapter, section } = evidence
    source[2] += ` · 第 ${chapter.number} 章 ${chapter.title}`
    if (section) {
      source.push(`- 教材小节：${section.number} ${section.title}`)
      source.push(`- 页码：印刷第 ${chapter.printedStart + section.page - chapter.start} 页 · PDF 第 ${section.page} 页`)
    } else {
      source.push(`- 页码：印刷第 ${chapter.printedStart}–${chapter.printedEnd} 页 · PDF 第 ${chapter.start}–${chapter.end} 页`)
    }
  }

  const title = draft.title.trim().replace(/[\r\n]+/gu, ' ').replace(/[\\`*_{}\[\]<>()#+\-.!|&]/gu, '\\$&')

  return {
    filename: `${partTitle}-${spec.title}-${filenameTitle(draft.title)}.md`,
    content: [
      `# ${title || `${partTitle} · ${spec.title}`}`,
      `文档类型：${spec.title}`,
      ...project,
      `## 教材依据\n\n${source.join('\n')}`,
      ...sections,
    ].join('\n\n') + '\n',
  }
}
