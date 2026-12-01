export type PartId = 'upper' | 'lower'

export interface Part {
  id: PartId
  title: string
  start: number
  end: number
}

export interface Section {
  number: string
  title: string
  page: number
  level: number
}

export interface Chapter {
  number: number
  title: string
  part: PartId
  start: number
  end: number
  printedStart: number
  printedEnd: number
  sections: Section[]
}

export interface BookPage {
  page: number
  label: string | null
  image: string
  lines: string[]
}

export interface Book {
  title: string
  sha256: string
  pageCount: number
  parts: Part[]
  chapters: Chapter[]
  pages: BookPage[]
  examCoverage: Record<string, { pageCount: number; matches: { chapter: number; pages: number[] }[] }>
}
