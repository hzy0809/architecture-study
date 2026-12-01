import { chapter01 } from './chapter-01.ts'
import { chapter02 } from './chapter-02.ts'
import { chapter03 } from './chapter-03.ts'
import { chapter04 } from './chapter-04.ts'
import { chapter05 } from './chapter-05.ts'
import { chapter06 } from './chapter-06.ts'
import { chapter07 } from './chapter-07.ts'
import { chapter08 } from './chapter-08.ts'
import { chapter09 } from './chapter-09.ts'
import { chapter10 } from './chapter-10.ts'
import { chapter11 } from './chapter-11.ts'
import { chapter12 } from './chapter-12.ts'
import { chapter13 } from './chapter-13.ts'
import { chapter14 } from './chapter-14.ts'
import { chapter15 } from './chapter-15.ts'
import { chapter16 } from './chapter-16.ts'
import { chapter17 } from './chapter-17.ts'
import { chapter18 } from './chapter-18.ts'
import { chapter19 } from './chapter-19.ts'
import { chapter20 } from './chapter-20.ts'
import type { ChapterLesson } from './types.ts'

export const lessons: ChapterLesson[] = [
  chapter01, chapter02, chapter03, chapter04, chapter05, chapter06, chapter07, chapter08, chapter09, chapter10,
  chapter11, chapter12, chapter13, chapter14, chapter15, chapter16, chapter17, chapter18, chapter19, chapter20,
]
export const chapterExercises = [
  { chapter: 2, sections: ['2.5.2'], topic: 'channel', title: '香农公式演练', kind: '定量演练' },
  { chapter: 2, sections: ['2.9.3'], topic: 'speedup', title: '阿姆达尔定律演练', kind: '定量演练' },
  { chapter: 4, sections: ['4.6', '4.6.1', '4.6.2'], topic: 'authorization', title: '授权与验签演练', kind: '动手实验' },
  { chapter: 4, sections: ['4.5.1'], topic: 'shared-keys', title: '共享密钥数量演练', kind: '定量演练' },
  { chapter: 5, sections: ['5.2.2', '5.2.3', '5.4.2'], topic: 'trace', title: '需求双向追踪演练', kind: '动手实验' },
  { chapter: 6, sections: ['6.2.2', '6.2.3'], topic: 'relations', title: '选择与投影演练', kind: '动手实验' },
  { chapter: 7, sections: ['7.3', '7.3.2', '7.3.3'], topic: 'styles', title: '管道与层次结构对照', kind: '动手实验' },
  { chapter: 8, sections: ['8.1.2', '8.1.3'], topic: 'quality-scenario', title: '质量属性场景六要素', kind: '动手实验' },
  { chapter: 8, sections: ['8.2.1', '8.3.2'], topic: 'tradeoff', title: '安全与时延权衡', kind: '动手实验' },
  { chapter: 9, sections: ['9.1.2', '9.2.2'], topic: 'reliability', title: '可靠度与平均时间', kind: '定量演练' },
  { chapter: 10, sections: ['10.6', ...chapter10.sections.map(s => s.section).filter(id => id.startsWith('10.6.'))], topic: 'stages', title: '大型网站十阶段演化', kind: '动手实验' },
  { chapter: 10, sections: ['10.5.1', '10.5.2', '10.7.4'], topic: 'distance', title: '架构质量属性距离演练', kind: '定量演练' },
  { chapter: 11, sections: ['11.4.1', '11.4.4', '11.4.6'], topic: 'edge', title: '边云分拣时限演练', kind: '动手实验' },
  { chapter: 17, sections: ['17.3.1', '17.5.1'], topic: 'paths', title: '汇聚到核心的路径演练', kind: '动手实验' },
  { chapter: 18, sections: ['18.2', '18.2.2', '18.2.3'], topic: 'security-model', title: 'BLP 与 Biba 读写判定', kind: '动手实验' },
  { chapter: 19, sections: ['19.3.3', '19.4.2', '19.5.1', '19.5.2'], topic: 'replay', title: '历史数据重算演练', kind: '动手实验' },
  { chapter: 20, sections: ['20.2.1', '20.3.3'], topic: 'essay-sequence', title: '论文解答顺序与时间分配', kind: '动手实验' },
] as const
export const lessonModes = [
  { id: 'sections', title: '逐节讲解' },
  { id: 'visuals', title: '交互图表' },
  { id: 'lab', title: '动手实验' },
  { id: 'quiz', title: '章末测验' },
  { id: 'case', title: '案例分析' },
  { id: 'cards', title: '复习闪卡' },
] as const

export type LessonLocation = { chapter: number; topic: string }

export function lessonFor(number: number) {
  return lessons.find(lesson => lesson.chapter === number)
}

export function lessonHref(chapter: number, topic?: string) {
  return `#lesson-${chapter}${topic ? '/' + topic : ''}`
}

export function resolveLesson(chapter: number, topic?: string): LessonLocation | null {
  const lesson = lessonFor(chapter)
  if (!lesson) return null
  if (!topic || topic === 'sections') return { chapter, topic: lesson.sections[0].section }
  if (lesson.sections.some(section => section.section === topic) || lessonModes.some(mode => mode.id === topic)) {
    return { chapter, topic }
  }
  if (chapterExercises.some(lab => lab.chapter === chapter && lab.topic === topic)) return { chapter, topic }
  const match = /^(card|diagram|table)-(\d+)$/.exec(topic)
  if (!match) return null
  const items = match[1] === 'card' ? lesson.cards : match[1] === 'diagram' ? lesson.diagrams : lesson.tables
  return Number(match[2]) > 0 && Number(match[2]) <= items.length ? { chapter, topic } : null
}
