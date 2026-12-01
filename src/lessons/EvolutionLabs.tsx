import { useEffect, useState } from 'react'
import book from 'virtual:architecture-book'
import { chapter10 } from '../data/chapters/chapter-10'
import { SourcePages } from './Illustrations'

const stages = [
  { route: ['浏览器', '单机上的应用', '本机数据库'], pressure: '应用、数据和文件共同争用单机资源。' },
  { route: ['浏览器', '独立应用服务器', '独立数据库服务器'], pressure: '文件也有自己的服务器，热门数据仍可能被反复查询。' },
  { route: ['浏览器', '应用', '命中的缓存'], pressure: '未命中时还要查库。即使命中，业务逻辑仍消耗应用 CPU。' },
  { route: ['浏览器', '负载均衡', '一台应用实例'], pressure: '多个实例能够分摊应用计算，数据库仍须处理持久写和未命中读。' },
  { route: ['应用', '数据访问模块', '主库', '复制至从库'], pressure: '这里追踪一次写。读可以路由到从库，但要考虑复制是否追平。' },
  { route: ['异地用户', '就近 CDN 节点', '命中后返回'], pressure: '未命中时仍需访问源站；中心机房的反向代理也可缓存资源。' },
  { route: ['应用', '数据访问', '对应的数据库分片'], pressure: '数据或文件可分布到多台机器，跨节点访问增加了定位和管理要求。' },
  { route: ['应用', '统一数据访问模块', '搜索引擎'], pressure: '这是检索请求的路径。结构化事务、非关系数据和全文检索可有不同存储。' },
  { route: ['用户', '某个业务应用', '业务所需的数据'], pressure: '不同业务应用可分别发布，仍可能重复实现相同的用户或商品操作。' },
  { route: ['业务应用', '共用业务服务', '服务负责的数据'], pressure: '复用方通过服务接口访问共用能力，还要处理远程调用和服务故障。' },
]
const stageSections = book.chapters.find(c => c.number === 10)!.sections.filter(s => s.number.startsWith('10.6.'))
const stageReadings = chapter10.sections.filter(s => s.section.startsWith('10.6.'))

export function WebsiteStagesLab() {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = stages.length - 1
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === last) setPlaying(false)
    }, 5000)
    return () => window.clearTimeout(timer)
  }, [index, playing, last])
  function goTo(next: number) {
    setPlaying(false)
    setIndex(next)
  }
  const current = stageSections[index]
  const reading = stageReadings[index]
  return <section className="lesson-box" aria-label="大型网站十阶段演化">
    <h2>大型网站十阶段演化</h2>
    <p>沿教材实例追踪一条代表性请求。观察瓶颈从哪个位置移走，以及新增加的组件承担什么代价。</p>
    <label className="lesson-chooser">选择演化阶段<select value={index} onChange={e => goTo(Number(e.target.value))}>
      {stageSections.map((s, i) => <option key={s.number} value={i}>{s.title}</option>)}
    </select></label>
    <div className="lesson-switches">
      <button type="button" className="button" disabled={index === 0} onClick={() => goTo(index - 1)}>上一阶段</button>
      <button type="button" className="button" aria-pressed={playing} onClick={() => {
        if (index === last) setIndex(0)
        setPlaying(!playing)
      }}>{playing ? '暂停播放' : '自动播放'}</button>
      <button type="button" className="button" disabled={index === last} onClick={() => goTo(index + 1)}>下一阶段</button>
    </div>
    <div className="lesson-feedback" aria-live="polite">
      <h3>{current.title}</h3>
      <ol aria-label="请求或数据经过的节点" className="lesson-path">
        {stages[index].route.map(label => <li key={label}>{label}</li>)}
      </ol>
      <p>{reading.explanation}</p><p>{stages[index].pressure}</p>
    </div>
    <SourcePages pages={reading.pages} />
  </section>
}

// 表 10-4 的系统级指标。第二列版本的数值由学习者在教学练习中改变。
const metrics = ['CCN', 'FFC', 'RFC', 'CBO', 'LCC', 'TCC']
const baseline = ['8', '46.154', '1.615', '0.219', '3', '3']
const fmt = (n: number) => Number(n.toPrecision(7)).toString()

export function EvolutionDistanceLab() {
  const [mode, setMode] = useState<'maintain' | 'reliable'>('maintain')
  const [before, setBefore] = useState(baseline)
  const [after, setAfter] = useState(['12', ...baseline.slice(1)])
  const [reliability, setReliability] = useState(['0.8', '0.9'])
  const labels = mode === 'maintain' ? metrics : ['可靠性度量值']
  const a = mode === 'maintain' ? before : [reliability[0]]
  const b = mode === 'maintain' ? after : [reliability[1]]
  function update(side: number, i: number, text: string) {
    if (mode === 'reliable') setReliability(xs => xs.map((x, j) => j === side ? text : x))
    else (side === 0 ? setBefore : setAfter)(xs => xs.map((x, j) => j === i ? text : x))
  }
  const valid = [...a, ...b].every(v => v.trim() && Number.isFinite(Number(v)) && Number(v) >= 0)
  const zero = labels.filter((_, i) => Number(a[i]) === 0 && Number(b[i]) === 0)
  const terms = labels.map((_, i) => {
    const scale = Math.max(Number(a[i]), Number(b[i]))
    if (!scale) return 0
    const x = Number(a[i]) / scale
    const y = Number(b[i]) / scale
    return (x - y) / (x + y)
  })
  return <section className="lesson-box" aria-label="架构质量属性距离演练">
    <h2>架构质量属性距离演练</h2>
    <p>比较同一架构的两个版本。先改一个指标，再交换新旧值，观察距离能否告诉你哪一版更好。</p>
    <label className="lesson-chooser">选择距离公式<select value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
      <option value="maintain">可维护性 · 式 10-1</option><option value="reliable">可靠性 · 式 10-2</option>
    </select></label>
    <p>{mode === 'maintain' ? '旧版初值取自表 10-4 的系统级结果。练习中假设新版只将 CCN 改为 12。' : '输入采用同一口径的两个非负可靠性度量；示例数值为教学设定。'}</p>
    <div className="lesson-table-wrap"><table className="lesson-metric-table"><thead><tr><th>指标</th><th>旧版 a</th><th>新版 b</th></tr></thead>
      <tbody>{labels.map((label, i) => <tr key={label}><th scope="row">{label}</th>{[a, b].map((values, side) =>
        <td key={side}><input type="number" min="0" step="any" aria-label={(side ? '新版 ' : '旧版 ') + label}
          value={values[i]} onChange={e => update(side, i, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
    <div className="lesson-feedback" role="status">{!valid ? <p>两版都需要填写有限的非负度量值。</p> : zero.length
      ? <p>{zero.join('、')} 的两版值均为零，原式分母为零，无法按原式给出距离。</p>
      : <><p>逐项计算 (a − b) / (a + b)，得到 {terms.map(fmt).join('，')}。</p>
        <p>对各分量平方求和再开方，距离约为 <output>{fmt(Math.hypot(...terms))}</output>。</p>
        <p>距离保留差异的大小。判断改善还是退化，需要看各指标的原值、变化方向和质量目标。</p></>}</div>
    <SourcePages pages={mode === 'maintain' ? [367, 381] : [368]} />
  </section>
}
