import { useState } from 'react'
import book from 'virtual:architecture-book'
import type { Part } from '../../book-types'
import { lessonHref } from '../../data/chapters'
import { catalog, domains } from './catalog'
import type { Domain, Scope } from './catalog'
import { PartFilter, percent, StorageNotice } from './DiagnosisControls'
import { summarizeQuiz } from './record'
import type { Records } from './record'
import { useQuizDiagnosis } from './useQuizDiagnosis'

type DomainResult = ReturnType<typeof summarizeQuiz> & { domain: Domain }

const centerX = 180
const centerY = 128
const radius = 88

function radarPoint(index: number, axes: number, scale: number) {
  const angle = index * 2 * Math.PI / axes - Math.PI / 2
  return { x: centerX + Math.cos(angle) * radius * scale, y: centerY + Math.sin(angle) * radius * scale }
}

function Radar({ results }: { results: DomainResult[] }) {
  const axes = results.length
  const data = results.map((result, index) => result.accuracy === null ? null : radarPoint(index, axes, result.accuracy))
  const polygon = data.every(point => point !== null) ? data.map(point => `${point.x},${point.y}`).join(' ') : null
  return <figure className="diagnosis-radar">
    <svg viewBox="0 0 360 257" aria-hidden="true">
      {[0.25, 0.5, 0.75, 1].map(scale => <polygon className="diagnosis-radar-grid" key={scale}
        points={results.map((_, index) => {
          const point = radarPoint(index, axes, scale)
          return `${point.x},${point.y}`
        }).join(' ')} />)}
      {results.map(({ domain }, index) => {
        const point = radarPoint(index, axes, 1)
        return <line className="diagnosis-radar-grid" key={domain.id} x1={centerX} y1={centerY} x2={point.x} y2={point.y} />
      })}
      {polygon && <polygon className="diagnosis-radar-area" points={polygon} />}
      {!polygon && data.map((point, index) => {
        const next = data[(index + 1) % axes]
        if (!point || !next) return null
        return <line className="diagnosis-radar-edge" key={results[index].domain.id}
          x1={point.x} x2={next.x} y1={point.y} y2={next.y} />
      })}
      {data.map((point, index) => point &&
        <circle className="diagnosis-radar-dot" key={results[index].domain.id} cx={point.x} cy={point.y} r="4.5" />)}
      {results.map(({ domain, accuracy }, index) => {
        const point = radarPoint(index, axes, 1.19)
        const textAnchor = point.x < centerX - 24 ? 'end' : point.x > centerX + 24 ? 'start' : 'middle'
        const lines = (domain.label.length > 5 && textAnchor !== 'middle' && domain.label.match(/^(.+与)(.+)$/)?.slice(1))
          || [domain.label]
        return <text className="diagnosis-radar-label" data-measured={accuracy !== null} key={domain.id}
          x={point.x} y={point.y + (lines.length === 1 ? 4 : 0)} textAnchor={textAnchor}>
          {lines.map((line, lineIndex) => <tspan key={line} x={point.x} dy={lineIndex === 0 ? 0 : 16}>{line}</tspan>)}
        </text>
      })}
    </svg>
    <figcaption>正确率雷达图 · 每圈 25 个百分点 · 空轴为未测</figcaption>
  </figure>
}

function PartMastery({ part, records }: { part: Part; records: Records }) {
  const results = domains.filter(domain => domain.part === part.id).map(domain => ({
    domain,
    ...summarizeQuiz(catalog.filter(item => item.domain === domain), records),
  }))
  const total = summarizeQuiz(catalog.filter(item => item.domain.part === part.id), records)
  return <section className="diagnosis-part" aria-labelledby={`diagnosis-${part.id}`}>
    <div className="diagnosis-part-head">
      <h2 id={`diagnosis-${part.id}`}>{part.title}</h2>
      <p>{total.measured > 0 ? <>答对 <strong>{total.correct} / {total.measured}</strong></> : <strong>未测</strong>}
        {' · 覆盖 '}<strong>{total.measured} / {total.total}</strong> 题</p>
    </div>
    <Radar results={results} />
    <table className="diagnosis-domain-table" aria-label={`${part.title}各领域答题结果`}>
      <thead><tr><th scope="col">知识领域</th><th scope="col">正确率</th><th scope="col">题库覆盖</th></tr></thead>
      <tbody>{results.map(result => <tr key={result.domain.id}>
        <th scope="row">{result.domain.label}
          <span className="diagnosis-chapter-links">
            {result.domain.chapters.map(chapter => <a key={chapter} href={lessonHref(chapter, 'quiz')} aria-label={`前往第 ${chapter} 章章末测验`}>
              第 {chapter} 章
            </a>)}
          </span>
        </th>
        <td><strong>{percent(result.accuracy)}</strong>{result.measured > 0 && <small>{result.correct} / {result.measured} 题</small>}</td>
        <td>{result.measured} / {result.total} 题<small>{percent(result.coverage)}</small></td>
      </tr>)}</tbody>
    </table>
  </section>
}

export function MasteryView() {
  const [scope, setScope] = useState<Scope>('all')
  const { records, saved, corrupt } = useQuizDiagnosis()
  const parts = book.parts.filter(part => scope === 'all' || part.id === scope)
  const summary = summarizeQuiz(catalog.filter(item => scope === 'all' || item.domain.part === scope), records)
  return <div className="diagnosis-root">
    <header className="diagnosis-heading">
      <div><h1>知识掌握度</h1><p>正确率按每题最近一次提交计算，包含重练。覆盖率是已作答题数占题库的比例。</p></div>
      <a href="#mistakes" className="button">前往错题本</a>
    </header>
    <StorageNotice saved={saved} corrupt={corrupt} />
    <div className="diagnosis-toolbar">
      <PartFilter value={scope} onChange={setScope} />
      <dl className="diagnosis-metrics">
        <div><dt>正确率</dt><dd>{percent(summary.accuracy)}{summary.measured > 0 && <small>{summary.correct} / {summary.measured} 题</small>}</dd></div>
        <div><dt>题库覆盖</dt><dd>{summary.measured} / {summary.total}<small>题 · {percent(summary.coverage)}</small></dd></div>
        <div><dt>待巩固</dt><dd>{summary.pending}<small>题</small></dd></div>
      </dl>
    </div>
    {summary.measured === 0 && <p className="diagnosis-empty-inline">暂无作答记录。提交章末测验或入门小测后，即可查看对应领域的结果。</p>}
    <div className="diagnosis-part-grid">{parts.map(part => <PartMastery key={part.id} part={part} records={records} />)}</div>
  </div>
}
