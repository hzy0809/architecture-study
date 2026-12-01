import book from 'virtual:architecture-book'
import type { PartId } from '../../book-types'
import { lessons } from '../../data/chapters/index.ts'
import { introQuestions } from '../../data/introActivities'

export type Domain = {
  id: string
  label: string
  part: PartId
  chapters: number[]
}

export const domains: Domain[] = [
  { id: 'architecture', label: '架构与风格', part: 'upper', chapters: [1, 7] },
  { id: 'systems', label: '计算与信息系统', part: 'upper', chapters: [2, 3, 11] },
  { id: 'security', label: '安全基础', part: 'upper', chapters: [4] },
  { id: 'engineering', label: '软件与数据工程', part: 'upper', chapters: [5, 6] },
  { id: 'quality', label: '质量与演化', part: 'upper', chapters: [8, 9, 10] },
  { id: 'enterprise', label: '信息与分层架构', part: 'lower', chapters: [12, 13] },
  { id: 'services', label: '云原生与服务', part: 'lower', chapters: [14, 15] },
  { id: 'embedded', label: '嵌入式与通信', part: 'lower', chapters: [16, 17] },
  { id: 'secure-design', label: '安全架构', part: 'lower', chapters: [18] },
  { id: 'data', label: '大数据架构', part: 'lower', chapters: [19] },
  { id: 'essay', label: '论文写作', part: 'lower', chapters: [20] },
]

export type Scope = 'all' | PartId

type Question = {
  prompt: string
  options: string[]
  answer: number
  rationale: string
  optionReasons?: string[]
  chapter: number
  pages: number[]
}

export type CatalogItem = Question & {
  id: string
  kind: string
  domain: Domain
  choices: string[]
}

function choiceKey(option: string) {
  return option.normalize('NFC').trim().replace(/\s+/g, ' ')
}

export function questionIdentity(prompt: string, options: readonly string[]) {
  const semantics = JSON.stringify([choiceKey(prompt), options.map(choiceKey).sort()])
  let hash = 0xcbf29ce484222325n
  for (let index = 0; index < semantics.length; index++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(semantics.charCodeAt(index))) * 0x100000001b3n)
  }
  return hash.toString(16).padStart(16, '0')
}

const byChapter = new Map(domains.flatMap(domain => domain.chapters.map(chapter => [chapter, domain] as const)))
const chapters = new Map(book.chapters.map(chapter => [chapter.number, chapter]))

function catalogItem(kind: string, question: Question): CatalogItem {
  const domain = byChapter.get(question.chapter)
  if (!domain || domain.part !== chapters.get(question.chapter)?.part) {
    throw new Error(`缺少第 ${question.chapter} 章所属的知识领域`)
  }
  const choices = question.options.map(choiceKey)
  if (new Set(choices).size !== choices.length) throw new Error(`题目选项重复：${question.prompt}`)
  return { ...question, kind, domain, id: questionIdentity(question.prompt, choices), choices }
}

const byQuiz = new Map<string, CatalogItem[]>()
for (const lesson of lessons) {
  const kind = `lesson-${lesson.chapter}`
  byQuiz.set(kind, lesson.questions.map(question => catalogItem(kind, {
    prompt: question.stem,
    options: question.options.map(option => option.text),
    answer: question.answer,
    rationale: question.options[question.answer].why,
    optionReasons: question.options.map(option => option.why),
    chapter: lesson.chapter,
    pages: question.pages,
  })))
}
for (const [kind, questions] of Object.entries(introQuestions)) {
  byQuiz.set(kind, questions.map(question => catalogItem(kind, { ...question, pages: [question.page] })))
}

export const catalog = [...byQuiz.values()].flat()
const byId = new Map(catalog.map(item => [item.id, item]))
if (catalog.length !== byId.size) throw new Error('题库中存在重复的题目身份')

export function itemsForQuiz(kind: string) {
  return byQuiz.get(kind)
}

export function findItem(id: string) {
  return byId.get(id)
}
