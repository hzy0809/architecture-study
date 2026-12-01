import { useState } from 'react'
import { SourcePages } from './Illustrations'

const steps = [
  { name: '选择试题', time: 3, purpose: '核对题目的各个分问，选有本人项目证据的一题。' },
  { name: '论文构思', time: 12, purpose: '把项目事实与每个分问配对，确定论点、取舍和依据。' },
  { name: '写摘要', time: 15, purpose: '用有限篇幅概括项目、本人工作和正文能支持的结论。' },
  { name: '写正文', time: 80, purpose: '逐问展开方法、实施过程和实际结果，交代适用条件。' },
  { name: '检查修改', time: 10, purpose: '核对分问是否齐全，检查摘要与正文的角色、数据和结论。' },
]

export function EssaySequenceLab() {
  const [order, setOrder] = useState([0, 2, 1, 3, 4])
  const [minutes, setMinutes] = useState(steps.map(s => String(s.time)))
  const [checked, setChecked] = useState(false)
  const validTime = minutes.every(s => s.trim() && Number.isSafeInteger(Number(s)) && Number(s) >= 0 && Number(s) <= 120)
  const total = minutes.reduce((sum, v) => sum + Number(v), 0)
  const sequence = order.join('')
  const firstMismatch = order.findIndex((step, i) => step !== i)
  function move(i: number, offset: number) {
    const next = [...order]
    next[i] = order[i + offset]
    next[i + offset] = order[i]
    setOrder(next); setChecked(false)
  }
  return <section className="lesson-box" aria-label="论文解答顺序与时间分配">
    <h2>论文解答顺序与时间分配</h2>
    <p>按教材第 20.2.1 节重排五项工作，再给自己的薄弱环节多留几分钟。这里用教材的 120 分钟答题示例练习。</p>
    <ol className="lesson-essay-steps">{order.map((step, i) =>
      <li key={step}><div><strong>{i + 1}. {steps[step].name}</strong><p>{steps[step].purpose}</p></div>
        <div className="lesson-essay-controls">
          <button type="button" className="button button-small" aria-label={'上移' + steps[step].name} disabled={i === 0} onClick={() => move(i, -1)}>上移</button>
          <button type="button" className="button button-small" aria-label={'下移' + steps[step].name} disabled={i === order.length - 1} onClick={() => move(i, 1)}>下移</button>
          <label><input type="number" min="0" max="120" step="1" aria-label={steps[step].name + '用时（分钟）'} value={minutes[step]}
            onChange={e => setMinutes(minutes.map((old, j) => j === step ? e.target.value : old))} /> 分钟</label>
        </div>
      </li>)}</ol>
    <button type="button" className="button" onClick={() => setChecked(true)}>核对解答顺序</button>
    <div className="lesson-feedback" role="status">
      {checked && <p>{firstMismatch === -1 ? '与第 20.2.1 节的示例顺序一致。' : sequence === '01324'
        ? '你先写正文再写摘要。第 20.3.3 节也讨论这种写法，需要给最后概括正文留下时间。'
        : '与第 20.2.1 节对照，第 ' + (firstMismatch + 1) + ' 步可安排“' + steps[firstMismatch].name + '”。'}</p>}
      {validTime ? <p>合计 {total} 分钟，{total === 120 ? '正好用完本次练习时间。' : total > 120 ? '超出 ' + (total - 120) + ' 分钟。' : '剩余 ' + (120 - total) + ' 分钟。'}</p> :
        <p>请为每一步填写 0 到 120 之间的整分钟数。</p>}
    </div>
    <SourcePages pages={[720, 726]} />
  </section>
}
