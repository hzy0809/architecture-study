import { useId, useState } from 'react'
import { pageLabel, readingHref } from '../progress'
import type { LessonDiagram } from '../data/chapters/types'

export function SourcePages({ pages }: { pages: number[] }) {
  return <div className="lesson-sources" aria-label="教材出处">
    {pages.map(page => <a key={page} href={readingHref({ page })}>{pageLabel(page)}</a>)}
  </div>
}

type Node = LessonDiagram['nodes'][number]

function arrow(from: Node, to: Node, nodes: Node[], paired: boolean) {
  const dx = (to.x - from.x) * 200
  const dy = (to.y - from.y) * 100
  const cut = Math.min(77 / Math.abs(dx || 0), 25 / Math.abs(dy || 0))
  const sx = 100 + from.x * 200 + dx * cut
  const sy = 50 + from.y * 100 + dy * cut
  const ex = 100 + to.x * 200 - dx * cut
  const ey = 50 + to.y * 100 - dy * cut
  // A line that skips a node bends into the gutter. Reverse arrows take opposite sides.
  const blocked = nodes.some(n => n !== from && n !== to &&
    (n.x - from.x) * (to.y - from.y) === (n.y - from.y) * (to.x - from.x) &&
    (n.x - from.x) * (n.x - to.x) + (n.y - from.y) * (n.y - to.y) < 0)
  const curve = blocked ? (dx ? 82 : 176) : paired ? 32 : 0
  const length = Math.hypot(dx, dy)
  const mx = (sx + ex) / 2 - dy / length * curve
  const my = (sy + ey) / 2 + dx / length * curve
  return 'M ' + sx + ' ' + sy + ' Q ' + mx + ' ' + my + ' ' + ex + ' ' + ey
}

export function InteractiveDiagram({ diagram }: { diagram: LessonDiagram }) {
  const [active, setActive] = useState(diagram.nodes[0].id)
  const marker = useId().replace(/[^a-z\d-]/gi, '') + '-arrow'
  const selected = diagram.nodes.find(node => node.id === active)!
  const named = new Map(diagram.nodes.map(node => [node.id, node]))
  const width = (1 + Math.max(...diagram.nodes.map(node => node.x))) * 200
  const height = (1 + Math.max(...diagram.nodes.map(node => node.y))) * 100
  const related = diagram.links.filter(link => link.from === active || link.to === active)
  return (
    <section className="lesson-box lesson-figure" aria-label={diagram.title}>
      <h2>{diagram.title}</h2>
      <p className="lesson-instruction">{diagram.question}</p>
      <div className="lesson-graph" style={{ height }}>
        <svg viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 z" fill="var(--accent)" />
            </marker>
          </defs>
          {diagram.links.map(link => {
            const from = named.get(link.from)!
            const to = named.get(link.to)!
            const paired = diagram.links.some(other => other.from === link.to && other.to === link.from)
            return <path key={link.from + '-' + link.to} d={arrow(from, to, diagram.nodes, paired)}
              fill="none" stroke="var(--accent)" strokeWidth="2" opacity={related.includes(link) ? 1 : 0.48}
              markerEnd={'url(#' + marker + ')'} />
          })}
        </svg>
        {diagram.nodes.map(node => (
          <button type="button" key={node.id} aria-pressed={node.id === active}
            style={{ left: ((100 + 200 * node.x) / width * 100) + '%', top: 50 + 100 * node.y, width: (150 / width * 100) + '%' }}
            onClick={() => setActive(node.id)}>{node.label}</button>
        ))}
      </div>
      <div className="lesson-node-detail" aria-live="polite">
        <h3>{selected.label}</h3><p>{selected.detail}</p>
        {related.length > 0 && <ul>{related.map(link => <li key={link.from + '-' + link.to}>
          <strong>{named.get(link.from)!.label} → {named.get(link.to)!.label}</strong> · {link.relation}
        </li>)}</ul>}
        <SourcePages pages={[selected.page]} />
      </div>
    </section>
  )
}
