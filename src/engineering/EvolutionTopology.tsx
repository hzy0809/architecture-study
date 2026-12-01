import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { EvolutionConfig, simulate } from './evolutionModel'

type DiagramProps = { config: EvolutionConfig; result: ReturnType<typeof simulate> }

function Node({ x, y, width, label, note, warning = false }: {
  x: number; y: number; width: number; label: string; note?: string; warning?: boolean
}) {
  return <g className={'evo-node' + (warning ? ' is-impaired' : '')}>
    <rect x={x - width / 2} y={y - 22} width={width} height="44" rx="8" />
    <text x={x} y={note ? y - 2 : y + 5} textAnchor="middle">{label}</text>
    {note && <text className="evo-node-note" x={x} y={y + 14} textAnchor="middle">{note}</text>}
  </g>
}

export function EvolutionTopology({ config, result }: DiagramProps) {
  const token = useId().replace(/[^a-z0-9]/gi, '')
  const graph = useRef<SVGSVGElement>(null)
  const [width, setWidth] = useState(420)
  useLayoutEffect(() => {
    const svg = graph.current!
    const measure = () => setWidth(Math.min(420, Math.max(240, Math.floor(svg.clientWidth))))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  const has = (id: EvolutionConfig['tactics'][number]) => config.tactics.includes(id)
  const injected = (id: EvolutionConfig['faults'][number]) => config.faults.includes(id)
  const cache = has('cache'), queue = has('queue'), split = has('split'), regions = has('regions')
  const partition = regions && injected('partition'), lost = injected('single')
  const separateRead = split || partition
  const dbY = cache ? 305 : queue ? 245 : 178
  const lastY = dbY + (regions ? 70 : 0)
  const heading = partition ? '地域确认链路中断' : lost ? (regions ? '存活地域接管' : '唯一站点中断')
    : regions ? '两个地域在线' : '单地域部署'
  const db = has('shard') ? '四个主库分片' : '主库'
  const readNode = partition ? '已确认的地域快照' : has('shard') ? '分片只读副本' : '只读副本'
  const nodeWidth = Math.min(168, width / 2 - 10)
  const half = nodeWidth / 2
  const mid = width / 2, left = width / 4, right = width - left
  const edge = (path: string, dashed = false) => <path d={path} className={'evo-edge' + (dashed ? ' is-dashed' : '')}
    markerEnd={'url(#arrow' + token + ')'} />
  const readEnd = separateRead ? left : mid - nodeWidth * .28
  const writeEnd = separateRead ? right : mid + nodeWidth * .28
  const readBranch = 'M' + (mid - half) + ' 91 H' + left
  const writeBranch = 'M' + (mid + half) + ' 91 H' + right
  const readStart = cache ? 'M' + left + ' 250' : readBranch
  const writeStart = queue ? 'M' + right + ' 190' : writeBranch
  const missesBothCaches = injected('penetration') && !has('guard')
  const cacheFault = injected('avalanche') || missesBothCaches
  return <svg ref={graph} className="evo-topology" viewBox={'0 0 ' + width + ' ' + (lastY + 35)} role="img"
    aria-labelledby={'graph-title' + token} aria-describedby={'graph-desc' + token}>
    <title id={'graph-title' + token}>当前架构的读写路径</title>
    <desc id={'graph-desc' + token}>{heading}。读路径经过{cache ? '两级缓存，未命中时进入' : ''}{separateRead ? readNode : db}。
      {partition ? '地域链路分区，新写被拒绝，存储暂停提交。' : '写路径经过' + (queue ? '异步队列和消费者' : '应用') + '进入' + db + '。'}</desc>
    <defs>
      <pattern id={'dots' + token} width="12" height="12" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r=".78" fill="var(--rule-strong)" />
      </pattern>
      <marker id={'arrow' + token} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto">
        <path d="M0,0 L10,5 L0,10 z" fill="var(--accent)" />
      </marker>
    </defs>
    <rect width="100%" height="100%" fill={'url(#dots' + token + ')'} />
    {edge('M' + mid + ' 47 V68')}
    {cache && edge(readBranch + ' V145')}
    {queue && edge(writeBranch + ' V145')}
    {cache && edge('M' + left + ' 191 V205')}
    {edge(readStart + ' V' + (dbY - 39) + ' H' + readEnd + ' V' + (dbY - 23))}
    {edge(writeStart + ' V' + (dbY - 39) + ' H' + writeEnd + ' V' + (dbY - 23), partition)}
    {regions && edge('M' + (separateRead ? right : mid) + ' ' + (dbY + 22) + ' V' + (lastY - 36) + ' H' + mid + ' V' + (lastY - 23), partition || lost)}
    <Node width={nodeWidth} x={mid} y={25} label={has('guard') ? '限流与熔断入口' : '请求入口'} note={heading} warning={lost || partition} />
    <Node width={nodeWidth} x={mid} y={91} label={split || has('shard') ? '业务应用' : '单体应用'} note={lost && !regions ? '站点停服' : '区分读取与写入'} warning={lost && !regions} />
    <text className="evo-branch" x={left - 8} y="133" textAnchor="end">读路径</text><text className="evo-branch" x={right + 8} y="133">写路径</text>
    {cache && <>
      <Node width={nodeWidth} x={left} y={168} label="本地一级缓存" note={injected('avalanche') ? '大量条目同时失效' : missesBothCaches ? '不存在键无法命中' : '命中即返回'} warning={cacheFault} />
      <Node width={nodeWidth} x={left} y={228} label="远端二级缓存" note={missesBothCaches ? '不存在键继续回源' : '未命中再回源'} warning={cacheFault} />
    </>}
    {queue && <Node width={nodeWidth} x={right} y={168} label="有界写队列" note={partition ? '写入暂停' : result.details.queueOverflow > 0 ? '队满时拒绝新写' : '消费者提交后完成'} warning={partition || result.details.queueOverflow > 0} />}
    {separateRead && <Node width={nodeWidth} x={left} y={dbY} label={readNode} note={partition ? '读取已确认版本' : injected('lag') ? '异步复制滞后' : '异步复制'} warning={!partition && injected('lag')} />}
    <Node width={nodeWidth} x={separateRead ? right : mid} y={dbY} label={db} note={partition ? '暂停提交' : lost && !regions ? '不可用' : separateRead ? '持久提交' : '读写共享容量'} warning={partition || (lost && !regions)} />
    {regions && <Node width={nodeWidth} x={mid} y={lastY} label="跨地域提交确认" note={partition ? '链路分区' : lost ? '隔离旧主后单地运行' : '等待另一地域确认'} warning={lost || partition} />}
  </svg>
}
