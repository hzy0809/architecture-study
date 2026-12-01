import { foundations } from './foundations.ts'
import { practice } from './practice.ts'
import type { PrepPanel } from './types.ts'

export type { PrepChapter, PrepPanel } from './types.ts'

export const prepChapters = [...foundations, ...practice].sort((a, b) => a.chapter - b.chapter)

export function hasPrep(chapter: number) {
  return prepChapters.some(item => item.chapter === chapter)
}

export function prepHref(chapter: number, panel: PrepPanel = 'concepts') {
  return `#exam-${chapter}${panel === 'concepts' ? '' : '/' + panel}`
}
