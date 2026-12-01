export type PrepPanel = 'concepts' | 'case' | 'project'

export interface PrepConcept {
  term: string
  explanation: string
  prompt: string
  pages: number[]
}

export interface PrepTemplate {
  title: string
  scenario: string
  steps: { heading: string; prompt: string }[]
  pages: number[]
}

export interface PrepChapter {
  chapter: number
  focus: string
  concepts: PrepConcept[]
  caseTemplate: PrepTemplate
  project: PrepTemplate
}
