import book from 'virtual:architecture-book'
import type { Section } from './book-types'
import { lessons, resolveLesson } from './data/chapters'
import type { LessonLocation } from './data/chapters'

export type Location = { page: number; section?: string }
export type Score = { correct: number; total: number }
export type Theme = 'light' | 'dark'
export type QuizAttempt = { answers: Record<number, number>; submitted: boolean }
export type Progress = {
  last: Location | null
  lastLesson: LessonLocation | null
  resumeLesson: boolean
  lessonAttempts: Record<number, QuizAttempt>
  visited: number[]
  completed: number[]
  notes: Record<string, string>
  scores: Record<string, Score>
  theme: Theme
}

export const storageKey = `architecture-study-v1:${book.sha256}`

export function chapterForPage(page: number) {
  return book.chapters.find((chapter) => page >= chapter.start && page <= chapter.end)
}

export function sectionForLocation(location: Location) {
  const sections = chapterForPage(location.page)?.sections ?? []
  const selected = sections.find((section) => section.page === location.page && section.number === location.section)
  if (selected) return selected

  for (let index = sections.length - 1; index >= 0; index--) {
    if (sections[index].page <= location.page) return sections[index]
  }
  return undefined
}

export function sectionLineIndex(lines: string[], section: Section) {
  const number = section.number.replaceAll('.', '\\.')
  const numberedHeading = new RegExp(`^${number}(?![.\\d])`)
  const title = section.title.normalize('NFKC').replace(/\s+/g, '')

  return lines.findIndex((line) => {
    const compact = line.normalize('NFKC').replace(/\s+/g, '')
    return numberedHeading.test(compact) || compact === title
  })
}

export function validPage(page: unknown): page is number {
  return typeof page === 'number' && Number.isInteger(page) && page >= 1 && page <= book.pageCount
}

export function readProgress(): Progress {
  const defaults: Progress = {
    last: null,
    lastLesson: null,
    resumeLesson: false,
    lessonAttempts: {},
    visited: [],
    completed: [],
    notes: {},
    scores: {},
    theme: 'light',
  }

  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return defaults

    const saved = JSON.parse(raw) as Partial<Progress> | null
    const location = saved?.last
    const previousLesson = saved?.lastLesson
    const lastLesson = previousLesson && typeof previousLesson.topic === 'string'
      ? resolveLesson(previousLesson.chapter, previousLesson.topic) : null
    const lessonAttempts: Record<number, QuizAttempt> = {}
    for (const lesson of lessons) {
      const attempt = saved?.lessonAttempts?.[lesson.chapter]
      if (!attempt || !attempt.answers || typeof attempt.answers !== 'object') continue
      const answers: Record<number, number> = {}
      lesson.questions.forEach((question, index) => {
        const choice = attempt.answers[index]
        if (Number.isInteger(choice) && choice >= 0 && choice < question.options.length) answers[index] = choice
      })
      lessonAttempts[lesson.chapter] = {
        answers, submitted: attempt.submitted === true && Object.keys(answers).length === lesson.questions.length,
      }
    }
    const chapterNumbers = new Set(book.chapters.map((chapter) => chapter.number))
    const notes = Object.fromEntries(
      Object.entries(saved?.notes ?? {}).filter(([key, value]) =>
        /^(?:(?:chapter|page)-[1-9]\d*|case-[1-9]\d*-\d+)$/.test(key) && typeof value === 'string',
      ),
    )
    const scores = Object.fromEntries(
      Object.entries(saved?.scores ?? {}).filter(([, score]) =>
        Number.isInteger(score?.correct) && Number.isInteger(score?.total) &&
        score.total > 0 && score.correct >= 0 && score.correct <= score.total,
      ),
    )

    return {
      last: location && validPage(location.page) ? location : null,
      lastLesson, resumeLesson: Boolean(saved?.resumeLesson && lastLesson), lessonAttempts,
      visited: Array.isArray(saved?.visited) ? [...new Set(saved.visited.filter(validPage))] : [],
      completed: Array.isArray(saved?.completed)
        ? [...new Set(saved.completed.filter((number) => chapterNumbers.has(number)))]
        : [],
      notes,
      scores,
      theme: saved?.theme === 'dark' ? 'dark' : 'light',
    }
  } catch {
    return defaults
  }
}

export function readingMinutes(pages: number) {
  return pages * 2
}

export function pageTitle(page: number) {
  const chapter = chapterForPage(page)
  if (chapter) return `第 ${chapter.number} 章 ${chapter.title}`

  switch (page) {
    case 1: return '封面'
    case book.pageCount: return '封底'
    default: {
      const divider = book.parts.find((part) => page >= part.start - 2 && page < part.start)
      if (divider) return `${divider.title}分隔页`
      if (page >= 6 && page <= 15) return '印刷目录'
      if (page >= 4 && page <= 5) return '前言'
      return '书名与版权页'
    }
  }
}

export function pageLabel(page: number) {
  const chapter = chapterForPage(page)
  return chapter
    ? `印刷第 ${chapter.printedStart + page - chapter.start} 页 · PDF 第 ${page} 页`
    : `PDF 第 ${page} 页`
}

export function readingHref(location: Location) {
  const section = location.section ? `/section-${location.section}` : ''
  return `#page-${location.page}${section}`
}
