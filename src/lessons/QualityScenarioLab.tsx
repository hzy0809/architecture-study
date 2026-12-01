import { useState } from 'react'
import { SourcePages } from './Illustrations'

const elements = ['刺激源', '刺激', '环境', '制品', '响应', '响应度量']
const examples = [
  { name: '查询性能', page: 290, phrases: ['外部购票用户', '提交场次查询', '售票高峰，服务处于正常模式', '余票查询服务', '返回余票数量', '95% 的查询在 200 毫秒内返回'],
    clues: ['谁发起查询', '发生了什么事件', '请求到达时的运行条件', '被考察的系统部分', '系统应做的事', '如何判断响应达标'] },
  { name: '故障恢复', page: 289, phrases: ['内部存储节点', '主节点停止响应', '系统正在接受订单', '订单存储服务', '切换至可用副本并恢复接受订单', '从发现故障到恢复服务不超过 30 秒'],
    clues: ['故障来自哪里', '哪项变化触发处理', '故障发生时系统在做什么', '谁必须作出响应', '应采取何种行动', '在哪个时间范围内验收'] },
]
const choices = [2, 4, 0, 5, 1, 3]

export function QualityScenarioLab() {
  const [scenario, setScenario] = useState(0)
  const [answers, setAnswers] = useState<string[]>(Array(6).fill(''))
  const [checked, setChecked] = useState(false)
  const current = examples[scenario]
  const count = answers.filter((value, i) => value === String(i)).length
  return <section className="lesson-box" aria-label="质量属性场景六要素">
    <h2>质量属性场景六要素</h2>
    <p>把自拟项目约定中的六条信息填到对应位置。区分谁发起刺激、系统怎样响应，以及什么观测能判定达标。</p>
    <label className="lesson-chooser">练习场景<select value={scenario} onChange={e => {
      setScenario(Number(e.target.value)); setAnswers(Array(6).fill('')); setChecked(false)
    }}>{examples.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}</select></label>
    <div className="lesson-fields lesson-scenario-fields">{elements.map((label, i) =>
      <label key={label}>{label}<select aria-label={label} value={answers[i]} onChange={e => {
        setChecked(false); setAnswers(answers.map((old, j) => j === i ? e.target.value : old))
      }}><option value="">请选择</option>{choices.map(c => <option key={c} value={c}>{current.phrases[c]}</option>)}</select></label>
    )}</div>
    <button type="button" className="button" onClick={() => setChecked(true)}>核对六要素</button>
    {checked && <div className="lesson-feedback" role="status"><h3>已匹配 {count} / 6 项</h3>
      {count === 6 ? <p>{current.phrases[0]}在“{current.phrases[2]}”的条件下触发“{current.phrases[1]}”。由{current.phrases[3]}负责{current.phrases[4]}，验收时确认“{current.phrases[5]}”。</p> :
        <ul className="lesson-evidence-list">{elements.map((label, i) => answers[i] !== String(i) &&
          <li key={label}>{label} · {current.clues[i]}？</li>)}</ul>}</div>}
    <SourcePages pages={[...new Set([289, current.page])]} />
  </section>
}
