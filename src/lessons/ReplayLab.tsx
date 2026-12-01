import { useState } from 'react'
import { SourcePages } from './Illustrations'

const orders = [
  { offset: 1, amount: 20 },
  { offset: 2, amount: 70 },
  { offset: 3, amount: 65 },
  { offset: 4, amount: 80 },
  { offset: 5, amount: 35 },
  { offset: 6, amount: 55 },
  { offset: 7, amount: 100 },
]
type Order = (typeof orders)[number]

const batchEnd = 4
const historical = orders.slice(0, batchEnd)

function aggregate(events: Order[], minimum: number) {
  const amounts = events.filter(order => order.amount >= minimum).map(order => order.amount)
  const sum = amounts.reduce((total, amount) => total + amount, 0)
  return { sum, expression: amounts.length > 1 ? amounts.join(' + ') + ' = ' + sum : String(sum) }
}

export function ReplayLab() {
  const [minimum, setMinimum] = useState(50)
  const [earliestOffset, setEarliestOffset] = useState(1)
  const [latestOffset, setLatestOffset] = useState(batchEnd)
  const [lambdaUpdated, setLambdaUpdated] = useState(false)
  const [candidateOffset, setCandidateOffset] = useState(0)
  const [kappaUpdated, setKappaUpdated] = useState(false)

  const latest = orders.slice(batchEnd, latestOffset)
  const arrived = orders.slice(0, latestOffset)
  const rulesLocked = lambdaUpdated || candidateOffset > 0
  const lambdaMinimum = lambdaUpdated ? minimum : 0
  const batch = aggregate(historical, lambdaMinimum)
  const recent = aggregate(latest, lambdaMinimum)
  const livePreview = aggregate(latest, minimum)
  const oldView = aggregate(arrived, 0)
  const candidate = aggregate(orders.slice(earliestOffset - 1, kappaUpdated ? latestOffset : candidateOffset), minimum)
  const unreplayable = aggregate(orders.slice(0, earliestOffset - 1), minimum)
  const covered = earliestOffset === 1
  const caughtUp = candidateOffset === latestOffset
  const endOfLog = latestOffset === orders.length

  function reset() {
    setMinimum(50)
    setEarliestOffset(1)
    setLatestOffset(batchEnd)
    setLambdaUpdated(false)
    setCandidateOffset(0)
    setKappaUpdated(false)
  }

  return <section className="lesson-box lesson-lab lesson-relations" aria-label="历史数据重算演练">
    <h2>历史数据重算演练</h2>
    <p>教学设定：同一份虚构订单日志最初统计所有订单的金额之和，现在只统计达到最低金额的订单。先接收实时订单，观察新规则的试算，再分别重算两种架构的视图。</p>
    <details><summary>查看 7 条订单事件</summary>
      <div className="lesson-table-wrap" tabIndex={0} role="region" aria-label="订单事件表">
        <table aria-label="虚构订单事件">
          <thead><tr><th scope="col">日志位置</th><th scope="col">来源</th><th scope="col">订单金额</th></tr></thead>
          <tbody>{orders.map(order => <tr key={order.offset}>
            <th scope="row">{order.offset}</th>
            <td>{order.offset <= batchEnd ? '历史' : order.offset <= latestOffset ? '已收到的实时事件' : '待输入的实时事件'}</td>
            <td>{order.amount} 元</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
    <div className="lesson-fields">
      <label>新规则 · 最低订单金额
        <select value={minimum} disabled={rulesLocked} onChange={event => setMinimum(Number(event.target.value))}>
          <option value={30}>≥ 30 元</option>
          <option value={50}>≥ 50 元</option>
          <option value={80}>≥ 80 元</option>
        </select>
      </label>
      <label>Kappa 历史日志保留
        <select value={earliestOffset} disabled={rulesLocked} onChange={event => setEarliestOffset(Number(event.target.value))}>
          <option value={1}>完整保留，从位置 1 开始</option>
          <option value={3}>位置 1 和 2 已过期，从位置 3 开始</option>
        </select>
      </label>
    </div>
    <p className="lesson-instruction">两种架构接收相同的实时事件。Lambda 主数据集完整。Kappa 的旧视图已经计入全部历史，原始日志过期只会缩小新作业可重放的范围。第一次重算或重放后会锁定本轮设置。</p>
    <div className="lesson-run-controls">
      <button type="button" className="button" disabled={endOfLog} onClick={() => setLatestOffset(offset => Math.min(offset + 1, orders.length))}>接收下一条实时事件</button>
      <button type="button" className="button" onClick={reset}>重置演练</button>
    </div>
    <div className="lesson-feedback" role="status">
      <p>日志已到位置 {latestOffset}。新规则的实时试算为 <strong>{livePreview.expression} 元</strong>。试算范围为位置 4 之后已收到的事件。</p>
    </div>

    <h3>Lambda · 批视图与实时视图</h3>
    <p>批视图覆盖位置 1–4，实时视图覆盖位置 4 之后已收到的事件。重算时，同步发布按同一规则生成的两个视图。</p>
    <div className="lesson-run-controls">
      <button type="button" className="button" disabled={lambdaUpdated} onClick={() => setLambdaUpdated(true)}>重算 Lambda 批视图</button>
    </div>
    <div className="lesson-feedback" role="status">
      <p>当前查询使用{lambdaUpdated ? '新规则' : '旧规则'}。批视图 {batch.expression} 元，实时视图 {recent.expression} 元。</p>
      <p>Lambda 查询结果：<strong>{batch.sum} + {recent.sum} = {batch.sum + recent.sum} 元</strong>。</p>
    </div>

    <h3>Kappa · 重放、追平与切换</h3>
    <p>新作业从最早可用位置读取，按新规则写入独立视图。旧视图持续服务，直到新视图覆盖要求的全部位置、追平后切换。若收到更多实时事件，可继续重放至最新位置。</p>
    <div className="lesson-run-controls">
      <button type="button" className="button" disabled={kappaUpdated || caughtUp}
        onClick={() => setCandidateOffset(latestOffset)}>重放至当前进度</button>
      <button type="button" className="button" disabled={kappaUpdated || !covered || !caughtUp}
        onClick={() => setKappaUpdated(true)}>切换到新视图</button>
    </div>
    <div className="lesson-feedback" role="status">
      <p>Kappa 当前查询读取{kappaUpdated ? '新视图' : '旧视图'}：<strong>{kappaUpdated ? candidate.sum : oldView.sum} 元</strong>。</p>
      {candidateOffset === 0 ? <p>尚未开始重放，新视图没有结果。</p> : <>
        <p>新视图覆盖位置 {earliestOffset}–{kappaUpdated ? latestOffset : candidateOffset}，结果为 <strong>{candidate.expression} 元</strong>。</p>
        {!covered && <p>位置 1 和 2 已过期，无法从日志恢复。按本练习完整清单手算，这两条本应贡献 <strong>{unreplayable.expression} 元</strong>。即使本规则下贡献为 0，历史覆盖仍不完整，禁止切换全量查询。</p>}
        {covered && !kappaUpdated && <p>{caughtUp ? '新视图已追平，现可切换查询。' : '新视图落后于旧视图，请继续重放。'}</p>}
      </>}
    </div>
    <SourcePages pages={[696, 698, 699, 702, 703, 707]} />
  </section>
}
