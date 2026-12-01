import { useState } from 'react'
import { SourcePages } from './Illustrations'

const topologies = {
  triangle: [[0, 1], [0, 2], [1, 3], [0, 3], [1, 2]],
  rectangle: [[0, 1], [0, 2], [1, 3], [2, 3]],
}
const names = ['核心甲', '核心乙', '汇聚甲', '汇聚乙']
const positions = [[60, 33], [280, 33], [60, 152], [280, 152]]
const edgeId = ([a, b]: number[]) => a + '-' + b

function findRoute(links: number[][]) {
  const queue = [[2]]
  const seen = new Set([2])
  for (const path of queue) {
    const tail = path[path.length - 1]
    if (tail === 0) return path
    for (const [a, b] of links) {
      const next = a === tail ? b : b === tail ? a : -1
      if (next < 0 || seen.has(next)) continue
      seen.add(next)
      queue.push([...path, next])
    }
  }
  return []
}

export function NetworkPathsLab() {
  const [shape, setShape] = useState<keyof typeof topologies>('triangle')
  const [down, setDown] = useState<string[]>([])
  const edges = topologies[shape]
  const path = findRoute(edges.filter(e => !down.includes(edgeId(e))))
  const onPath = (a: number, b: number) => path.some((n, i) => i && ((path[i - 1] === a && n === b) || (path[i - 1] === b && n === a)))
  return <section className="lesson-box" aria-label="汇聚到核心的路径演练">
    <h2>汇聚到核心的路径演练</h2>
    <p>按图 17-22 比较两种拓扑。勾选一条或多条中断链路，检查汇聚甲能否经其余物理连接到达核心甲。示意图按跳数找路，实际转发还取决于路由、收敛和容量。</p>
    <label className="lesson-chooser">核心与汇聚连接方式<select value={shape} onChange={e => {
      setShape(e.target.value as keyof typeof topologies); setDown([])
    }}><option value="triangle">组网模型一 · 三角形</option><option value="rectangle">组网模型二 · 矩形</option></select></label>
    <svg className="lesson-network" viewBox="0 0 340 185" role="img" aria-label={'四台交换设备，' + (path.length ? '有可达路径' : '无可达路径')}>
      {edges.map(([a, b]) => <line key={edgeId([a, b])} x1={positions[a][0]} y1={positions[a][1]} x2={positions[b][0]} y2={positions[b][1]}
        strokeDasharray={down.includes(edgeId([a, b])) ? '4 5' : undefined}
        stroke={onPath(a, b) ? 'var(--accent)' : 'var(--rule-strong)'} strokeWidth={onPath(a, b) ? 4 : 2} />)}
      {names.map((name, i) => <g key={name}><rect x={positions[i][0] - 34} y={positions[i][1] - 17} width="68" height="34" rx="7" />
        <text x={positions[i][0]} y={positions[i][1] + 5} textAnchor="middle">{name}</text></g>)}
    </svg>
    <fieldset className="lesson-link-controls"><legend>选择中断链路</legend>
      {edges.map(edge => <label key={edgeId(edge)} className="act-checkbox"><input type="checkbox" checked={down.includes(edgeId(edge))}
        onChange={e => setDown(e.target.checked ? [...down, edgeId(edge)] : down.filter(id => id !== edgeId(edge)))} />
        {names[edge[0]]} ↔ {names[edge[1]]}</label>)}
    </fieldset>
    <div className="lesson-feedback" role="status"><h3>{path.length ? '存在物理路径' : '已失去物理连通'}</h3>
      <p>{path.length ? path.map(n => names[n]).join(' → ') + '，经过 ' + (path.length - 1) + ' 条链路。' : '在当前保留的连接上，汇聚甲无法到达核心甲。'}</p>
    </div>
    <SourcePages pages={[643, 644, 645]} />
  </section>
}
