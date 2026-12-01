import { useState } from 'react'
import { Activity, BookOpen, GitBranch, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { pageLabel, storageKey } from '../progress'
import { EvolutionTopology } from './EvolutionTopology'
import { modelAssumptions, simulate, tradeoffByTactic } from './evolutionModel'
import type { EvolutionConfig, FaultId, TacticId } from './evolutionModel'
import './engineering.css'

const tactics: { id: TacticId; name: string; property: string; pages: number[] }[] = [
  { id: 'split', name: '读写分离', property: '读请求走哪个副本，以及确认版本传播到该副本的时间。', pages: [372] },
  { id: 'cache', name: '多级缓存', property: '一级命中率和一级未命中后的二级命中率。两者共同决定回源量。', pages: [370, 371] },
  { id: 'queue', name: '异步队列削峰', property: '峰值写入持续多久，以及消费者在主库存储预算内实际能提交多少。', pages: [691, 692] },
  { id: 'shard', name: '分库分表', property: '分片键能否均匀分摊访问，以及瓶颈是否确实位于数据层。', pages: [374, 692] },
  { id: 'guard', name: '限流熔断', property: '入口预算、回源慢调用阈值，以及熔断后恢复探测的时机。', pages: [502, 523] },
  { id: 'regions', name: '异地多活', property: '旧主隔离和路由切换所需时间，以及写成功是否要等待另一地域确认。', pages: [502, 505] },
]
const faults: { id: FaultId; name: string }[] = [
  { id: 'single', name: '单点故障' }, { id: 'avalanche', name: '缓存雪崩' },
  { id: 'penetration', name: '缓存穿透' }, { id: 'lag', name: '主从延迟' }, { id: 'partition', name: '网络分区' },
]

type Session = { config: EvolutionConfig; comparison: TacticId[]; focus: TacticId; second: number }
const initial: Session = { config: { load: 100, tactics: [], faults: [] }, comparison: [], focus: 'split', second: 1 }
const sessionKey = storageKey + ':evolution-v1'
const presets = [{ value: 100, label: '100' }, { value: 10_000, label: '1 万' }, { value: 100_000, label: '10 万' }]

function selected<Id extends string>(raw: unknown, known: { id: Id }[]): Id[] {
  return Array.isArray(raw) ? known.map(item => item.id).filter(id => raw.includes(id)) : []
}

function readSession(): Session {
  try {
    const data = JSON.parse(window.localStorage.getItem(sessionKey) ?? 'null')
    if (!data?.config) return initial
    const { load } = data.config
    return {
      config: { load: Number.isInteger(load) && load >= 1 && load <= 100_000 ? load : initial.config.load,
        faults: selected(data.config.faults, faults), tactics: selected(data.config.tactics, tactics) },
      comparison: selected(data.comparison, tactics),
      second: Number.isInteger(data.second) && data.second >= 1 && data.second <= 10 ? data.second : 1,
      focus: tactics.find(item => item.id === data.focus)?.id ?? initial.focus,
    }
  } catch { return initial }
}

function toggle<Id extends string>(items: Id[], id: Id) {
  return items.includes(id) ? items.filter(item => item !== id) : [...items, id]
}

type Result = ReturnType<typeof simulate>
type Metric = { label: string; unit: string; differenceUnit?: string; explain: string; value: (result: Result) => number | null }
const metrics: Metric[] = [
  { label: '吞吐量', unit: '次/秒', explain: '每秒成功读和已提交写的总数', value: r => r.throughput },
  { label: '响应延迟', unit: '毫秒', explain: '成功请求的平均端到端用时', value: r => r.latencyMs },
  { label: '系统可用性', unit: '%', differenceUnit: '个百分点', explain: '窗口内完成请求占全部到达的比例', value: r => r.availability },
  { label: '一致性代价', unit: '%', differenceUnit: '个百分点', explain: '旧版本读取占成功读取的比例', value: r => r.consistency === null ? null : 100 - r.consistency },
  { label: '运维复杂度', unit: '项', explain: '需要发布、监控或演练的职责数', value: r => r.complexity },
]
const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
const num = (value: number) => numberFormat.format(value)

function delta(a: number | null, b: number | null, unit: string) {
  if (a === null || b === null) return '无可比样本'
  const diff = b - a
  if (Math.abs(diff) < 0.0000001) return '持平'
  return (diff > 0 ? '增加 ' : '减少 ') + (Math.abs(diff) < 0.01 ? '不足 0.01' : num(Math.abs(diff))) + ' ' + unit
}

function Pages({ pages }: { pages: number[] }) {
  return <span className="evo-pages">{pages.map(page =>
    <a key={page} href={'#page-' + page}>{pageLabel(page).replace('PDF 第', '扫描第')}</a>)}</span>
}

function jumpTo(id: string) {
  const heading = document.getElementById(id)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start' })
}

function Controls({ session, change, loadText, setLoadText }: {
  session: Session; change: (s: Session) => void; loadText: string; setLoadText: (s: string) => void
}) {
  const { config } = session
  const valid = /^\d+$/.test(loadText) && Number(loadText) >= 1 && Number(loadText) <= 100_000
  function updateLoad(value: string) {
    setLoadText(value)
    if (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 100_000) {
      change({ ...session, config: { ...config, load: Number(value) } })
    }
  }
  return <section className="evo-panel evo-controls" aria-labelledby="evo-input-title">
    <h2 id="evo-input-title" tabIndex={-1}><SlidersHorizontal aria-hidden="true" size={19} />推演条件</h2>
    <fieldset><legend>入口流量</legend>
      <div className="evo-presets">{presets.map(p =>
        <button type="button" key={p.value} aria-label={'每秒 ' + p.label + ' 次请求'}
          aria-pressed={config.load === p.value} onClick={() => updateLoad(String(p.value))}>{p.label}</button>)}</div>
      <label className="evo-load">每秒请求数<input type="number" inputMode="numeric" min="1" max="100000" step="1"
        value={loadText} onChange={e => updateLoad(e.target.value)} aria-invalid={!valid}
        aria-describedby={valid ? undefined : 'evo-load-hint'} /></label>
      {!valid && <p id="evo-load-hint" role="status">请输入 1 至 100,000 的整数。当前按每秒 {num(config.load)} 次推演。</p>}
    </fieldset>
    <fieldset><legend>架构策略</legend>
      <div className="evo-checks">{tactics.map(t =>
        <label key={t.id}><input type="checkbox" checked={config.tactics.includes(t.id)} onChange={() =>
          change({ ...session, focus: t.id, config: { ...config, tactics: toggle(config.tactics, t.id) } })} />{t.name}</label>)}</div>
    </fieldset>
    <fieldset><legend>注入故障</legend>
      <div className="evo-checks evo-fault-controls">{faults.map(f =>
        <label key={f.id}><input type="checkbox" checked={config.faults.includes(f.id)} onChange={() =>
          change({ ...session, config: { ...config, faults: toggle(config.faults, f.id) } })} />{f.name}</label>)}</div>
    </fieldset>
    <button type="button" className="button button-small evo-mobile-jump" onClick={() => jumpTo('evo-results-title')}>查看本次结果</button>
  </section>
}

function Ledger({ result }: { result: Result }) {
  const d = result.details
  const rows = [
    { key: 'complete', name: '已完成', count: d.completed },
    { key: 'defer', name: '待提交', count: d.deferred },
    { key: 'reject', name: '已拒绝', count: d.rejected },
    { key: 'fail', name: '已失败', count: d.failed },
  ]
  return <div className="evo-ledger">
    <div className="evo-ledger-total"><strong>{num(d.offered)}</strong><span>个到达请求</span></div>
    <div className="evo-stacked" aria-hidden="true">{rows.map(row => <span key={row.key} className={'evo-outcome-' + row.key}
      style={{ flexGrow: row.count }} />)}</div>
    <dl className="evo-counts" aria-label="全窗请求去向">{rows.map(row =>
      <div key={row.key}><dt><i className={'evo-outcome-' + row.key} />{row.name}</dt><dd>{num(row.count)}</dd></div>)}</dl>
    <p className="evo-bottleneck"><strong>{d.rejected + d.failed > 0 ? '拦下请求最多的环节' : '观察窗结束时'}</strong>{d.bottleneck}</p>
  </div>
}

function Observations({ config, result }: { config: EvolutionConfig; result: Result }) {
  const d = result.details
  const has = (id: TacticId) => config.tactics.includes(id)
  const rows: [string, string][] = [
    ['业务读写', '成功读 ' + num(d.completedReads) + ' 条，已提交写 ' + num(d.committedWrites) + ' 条，读到旧版本 ' + num(d.staleReads) + ' 条。'],
    ['服务预算', '每秒应用入口 ' + num(d.appBudgetPerSecond) + ' 次，主库 ' + num(d.primaryBudgetPerSecond) + ' 次。' + (d.readMode === 'primary' ? '读写共享主库预算。' : '独立读路径每秒可接受 ' + num(d.readBudgetPerSecond) + ' 次访问。')],
    ['存储路径', '实际回源读 ' + num(d.originReads) + ' 条，其中主库 ' + num(d.primaryReads) + ' 条、读副本 ' + num(d.replicaReads) + ' 条、地域快照 ' + num(d.snapshotReads) + ' 条。'],
  ]
  if (has('cache')) rows.push(['多级缓存', '一级查询 ' + num(d.localCacheLookups) + ' 次、命中 ' + num(d.localCacheHits) + ' 次；二级查询 ' + num(d.remoteCacheLookups) + ' 次、命中 ' + num(d.remoteCacheHits) + ' 次。'])
  if (has('queue')) rows.push(['削峰与积压', '入队 ' + num(d.queueAdmitted) + ' 条，峰值深度 ' + num(d.peakQueue) + ' / ' + num(d.queueCapacity) + ' 条，队满拒绝 ' + num(d.queueOverflow) + ' 条。'])
  if (has('guard')) rows.push(['保护与恢复', '限流 ' + num(d.rateLimited) + ' 条，熔断短路 ' + num(d.circuitRejected) + ' 条。开启 ' + d.breakerOpened + ' 次，经探测恢复 ' + d.breakerRecovered + ' 次，窗末状态为' + d.breakerState + '。'])
  return <section className="evo-panel evo-observations" aria-labelledby="evo-observe-title">
    <h2 id="evo-observe-title">路径观测与故障影响</h2>
    <dl className="evo-detail-rows">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {d.faults.length > 0 && <ul className="evo-incidents">{d.faults.map(f =>
      <li key={f.id}><strong>{faults.find(item => item.id === f.id)?.name} · {f.active ? '故障已注入' : '无适用路径'}</strong>{f.explanation}</li>)}</ul>}
  </section>
}

function Timeline({ result, selectedSecond, onSelect }: {
  result: Result; selectedSecond: number; onSelect: (second: number) => void
}) {
  const ticks = result.details.timeline
  const now = ticks[selectedSecond - 1]
  const peak = Math.max(1, ...ticks.flatMap(t => [t.arrivals, t.completed]))
  return <section className="evo-panel evo-timeline" aria-labelledby="evo-time-title">
    <h2 id="evo-time-title">逐秒回放</h2>
    <div className="evo-chart-legend"><span><i className="evo-demand" />到达</span><span><i className="evo-served" />完成</span></div>
    <div className="evo-ticks" role="group" aria-label="选择观察秒">{ticks.map(tick =>
      <button type="button" key={tick.second} aria-label={'查看第 ' + tick.second + ' 秒'} aria-pressed={tick.second === selectedSecond}
        onClick={() => onSelect(tick.second)}>
        <span className="evo-bars" aria-hidden="true"><i className="evo-demand" style={{ height: tick.arrivals / peak * 100 + '%' }} />
          <i className="evo-served" style={{ height: tick.completed / peak * 100 + '%' }} /></span><span>{tick.second}</span>
      </button>)}</div>
    <p className="evo-tick-reading" aria-live="polite"><strong>第 {selectedSecond} 秒</strong>到达 {num(now.arrivals)} 条，完成 {num(now.completed)} 条（提交写 {num(now.committedWrites)} 条），拒绝 {num(now.rejected)} 条，失败 {num(now.failed)} 条。秒末待写 {num(now.pendingWrites)} 条。{now.breakerState !== '未启用' && '熔断器' + now.breakerState + '。'}</p>
  </section>
}

function sensitivityTrial(config: EvolutionConfig, tactic: TacticId) {
  const faultTrial: Partial<Record<TacticId, { fault: FaultId; change: string; measure: (r: Result) => number }>> = {
    split: { fault: 'lag', change: '注入主从延迟，成功读中的旧版本数', measure: r => r.details.staleReads },
    cache: { fault: 'avalanche', change: '注入缓存雪崩，实际回源读取数', measure: r => r.details.originReads },
    regions: { fault: 'partition', change: '切断地域间确认链路，成功提交的写入数', measure: r => r.details.committedWrites },
  }
  const trial = faultTrial[tactic]
  if (trial) {
    const otherFaults = config.faults.filter(f => f !== trial.fault)
    const before = simulate({ ...config, faults: otherFaults })
    const after = simulate({ ...config, faults: [...otherFaults, trial.fault] })
    return '保持其余条件不变，仅' + trial.change + '由 ' + num(trial.measure(before)) + ' 条变为 ' + num(trial.measure(after)) + ' 条。'
  }
  const lower = config.load <= 50_000 ? config.load : Math.floor(config.load / 2)
  const upper = config.load <= 50_000 ? config.load * 2 : config.load
  const before = simulate({ ...config, load: lower })
  const after = simulate({ ...config, load: upper })
  const increase = '仅将每秒请求数由 ' + num(lower) + ' 调到 ' + num(upper) + '，'
  if (tactic === 'queue') return increase + '秒末积压的峰值由 ' + num(before.details.peakQueue) + ' 条变为 ' + num(after.details.peakQueue) + ' 条。'
  if (tactic === 'guard') return increase + '熔断短路的回源读由 ' + num(before.details.circuitRejected) + ' 条变为 ' + num(after.details.circuitRejected) + ' 条。'
  return increase + '均匀分片下的实际吞吐量由每秒 ' + num(before.throughput) + ' 次变为 ' + num(after.throughput) + ' 次。'
}

function Tradeoff({ session, change }: { session: Session; change: (s: Session) => void }) {
  const selectedTactic = tactics.find(t => t.id === session.focus)!
  const other = session.config.tactics.filter(id => id !== session.focus)
  const off = simulate({ ...session.config, tactics: other })
  const enabled = { ...session.config, tactics: [...other, session.focus] }
  const on = simulate(enabled)
  const d = on.details
  const evidence: Record<TacticId, string> = {
    split: '开启后，读副本实际承接 ' + num(d.replicaReads) + ' 次存储读取，成功读中有 ' + num(d.staleReads) + ' 条旧版本。',
    cache: '开启后，两级共命中 ' + num(d.cacheHits) + ' 次，实际回源由 ' + num(off.details.originReads) + ' 次变为 ' + num(d.originReads) + ' 次。',
    queue: '开启后，写队列峰值为 ' + num(d.peakQueue) + ' 条，窗口截止时待提交 ' + num(d.deferred) + ' 条。',
    shard: '开启后，主库每秒预算由 ' + num(off.details.primaryBudgetPerSecond) + ' 次变为 ' + num(d.primaryBudgetPerSecond) + ' 次。当前主要约束为' + d.bottleneck + '。',
    guard: '开启后，限流 ' + num(d.rateLimited) + ' 条、过滤不存在键 ' + num(d.missingFiltered) + ' 条、熔断短路 ' + num(d.circuitRejected) + ' 条。',
    regions: '开启后，地域切换中断造成 ' + num(d.lostDuringOutage) + ' 条请求失败，确认链路分区拒绝 ' + num(d.partitionRejected) + ' 条写入。',
  }
  return <section className="evo-panel evo-trade" aria-labelledby="evo-trade-title">
    <header className="evo-section-head"><div><h2 id="evo-trade-title"><GitBranch aria-hidden="true" size={19} />架构权衡分析法</h2>
      <p>固定流量、故障和其余策略，单独比较一项策略的关闭与开启。</p></div>
      <label>比较策略<select value={session.focus} onChange={e => change({ ...session, focus: e.target.value as TacticId })}>
        {tactics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></header>
    <div className="evo-trade-grid"><div className="evo-table-wrap"><table>
      <caption>{selectedTactic.name}的单项对照</caption>
      <thead><tr><th scope="col">指标</th><th scope="col">关闭</th><th scope="col">开启</th><th scope="col">变化</th></tr></thead>
      <tbody>{metrics.map(m => {
        const a = m.value(off), b = m.value(on)
        return <tr key={m.label}><th scope="row">{m.label}<small>{m.unit}</small></th><td>{a === null ? '无样本' : num(a)}</td>
          <td>{b === null ? '无样本' : num(b)}</td><td>{delta(a, b, m.differenceUnit ?? m.unit)}</td></tr>
      })}</tbody>
    </table></div>
    <div className="evo-trade-notes">
      <div><h3>敏感点</h3><p>{selectedTactic.property}</p><p>{evidence[session.focus]}</p>
        <details className="evo-trial"><summary>验算这个敏感点</summary><p>启用{selectedTactic.name}。{sensitivityTrial(enabled, session.focus)}</p></details></div>
      <div><h3>权衡点</h3><p>{tradeoffByTactic[session.focus]}</p></div>
      <Pages pages={[293, ...selectedTactic.pages]} />
    </div></div>
  </section>
}

export function EvolutionSimulator() {
  const [session, setSession] = useState(readSession)
  const [loadText, setLoadText] = useState(() => String(session.config.load))
  const [saveFailed, setSaveFailed] = useState(false)
  const { config, comparison } = session
  const result = simulate(config)
  const baseline = simulate({ ...config, tactics: comparison })
  const currentName = config.tactics.length ? config.tactics.map(id => tactics.find(t => t.id === id)!.name).join('、') : '基线单体'
  const referenceName = comparison.length ? comparison.map(id => tactics.find(t => t.id === id)!.name).join('、') : '基线单体'
  function change(next: Session) {
    setSession(next)
    try {
      window.localStorage.setItem(sessionKey, JSON.stringify(next))
      setSaveFailed(false)
    } catch { setSaveFailed(true) }
  }
  return <article className="evo-lab" aria-labelledby="evo-title">
    <header className="evo-lead">
      <div><h1 id="evo-title">系统架构演进与故障推演沙盘</h1>
        <p>从一台应用和数据库同机部署的系统出发。改变一项条件，沿读写路径找到结果变化的原因。</p></div>
      <button className="button button-small" type="button" onClick={() => { change(initial); setLoadText('100') }}>
        <RotateCcw size={15} aria-hidden="true" />重置推演</button></header>
    <section className="evo-summary" aria-labelledby="evo-results-title">
      <header className="evo-summary-head"><div><h2 id="evo-results-title" tabIndex={-1}><Activity size={19} aria-hidden="true" />十秒推演结果</h2>
        <p>教学模型 · 全窗平均每秒 {num(config.load)} 次请求 · 读写比 7∶3</p></div>
        <div className="evo-compare-actions">
          <button type="button" className="evo-mobile-jump" onClick={() => jumpTo('evo-input-title')}>调整推演条件</button>
          <button type="button" onClick={() => change({ ...session, comparison: [...config.tactics] })}>以当前架构为对照</button>
          {comparison.length > 0 && <button type="button" onClick={() => change({ ...session, comparison: [] })}>与单体对照</button>}
        </div></header>
      <dl className="evo-metrics">{metrics.map(m => {
        const v = m.value(result), base = m.value(baseline)
        return <div key={m.label}><dt>{m.label}</dt><dd><strong>{v === null ? '无样本' : num(v)}</strong>{v !== null && <span>{m.unit}</span>}</dd>
          <p>{m.explain}</p><small>对照差值 · {delta(base, v, m.differenceUnit ?? m.unit)}</small></div>
      })}</dl>
      <p className="evo-compare-caption">当前架构 · {currentName}　｜　相同流量与故障设置下的对照 · {referenceName}</p>
    </section>
    {saveFailed && <p role="status">当前浏览器无法保存推演设置，本页内仍可继续实验。</p>}
    <div className="evo-main-grid"><Controls session={session} change={change} loadText={loadText} setLoadText={setLoadText} />
      <section className="evo-panel evo-paths" aria-labelledby="evo-paths-title"><h2 id="evo-paths-title">读写路径与请求去向</h2>
        <div className="evo-path-grid"><EvolutionTopology config={config} result={result} /><Ledger result={result} /></div></section></div>
    <div className="evo-observe-grid"><Timeline result={result} selectedSecond={session.second}
      onSelect={second => change({ ...session, second })} /><Observations config={config} result={result} /></div>
    <Tradeoff session={session} change={change} />
    <details className="evo-panel evo-assumptions"><summary><BookOpen size={18} aria-hidden="true" />模型假设、运维职责与教材出处</summary>
      <h3>推演规则</h3><ul>{modelAssumptions.map(s => <li key={s}>{s}</li>)}</ul>
      <h3>当前运维职责 · {result.complexity} 项</h3><ul>{result.details.complexityItems.map(item => <li key={item}>{item}</li>)}</ul>
      <h3>查阅原书</h3><dl className="evo-detail-rows">
        {[{ name: '架构评估、敏感点与权衡点', pages: [293] }, ...tactics].map(t => <div key={t.name}><dt>{t.name}</dt><dd><Pages pages={t.pages} /></dd></div>)}
      </dl></details>
  </article>
}
