export interface LessonSection {
  section: string
  explanation: string
  application: string
  pages: number[]
  workedExample?: {
    title: string
    steps: string[]
    code?: string
    trace?: string
    formula?: string
    pages: number[]
  }
}

export interface LessonDiagram {
  title: string
  question: string
  nodes: { id: string; label: string; x: number; y: number; detail: string; page: number }[]
  links: { from: string; to: string; relation: string }[]
}

export interface LessonTable {
  title: string
  columns: string[]
  rows: { cells: string[]; page: number }[]
}

export interface DecisionLab {
  title: string
  scenarios: {
    name: string
    situation: string
    options: { label: string; feedback: string; best: boolean }[]
    pages: number[]
  }[]
}

export interface LessonQuestion {
  stem: string
  options: { text: string; why: string }[]
  answer: number
  pages: number[]
}

export interface ChapterLesson {
  chapter: number
  lead: string
  sections: LessonSection[]
  diagrams: LessonDiagram[]
  tables: LessonTable[]
  lab: DecisionLab
  questions: LessonQuestion[]
  caseStudy: {
    title: string
    situation: string
    tasks: { ask: string; model: string; pages: number[] }[]
  }
  cards: { term: string; recall: string; answer: string; page: number }[]
}
