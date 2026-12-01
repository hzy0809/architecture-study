import { useState } from 'react'
import { SourcePages } from './Illustrations'

const levels = ['低', '中', '高'] as const
type Operation = 'read' | 'write'

const rules = {
  read: {
    blp: { comparison: '≥', name: '简单安全规则（不上读）', reason: '只有机密性级别达到客体密级的主体才能读取，以限制敏感数据的接收者。' },
    biba: { comparison: '≤', name: '简单完整性规则（不下读）', reason: '主体只读取完整性达到自身级别的数据，以避免低完整性输入影响高完整性处理。' },
  },
  write: {
    blp: { comparison: '≤', name: '星属性（不下写）', reason: '主体只向机密性级别达到自身级别的客体写入，以保护数据的保密级别。' },
    biba: { comparison: '≥', name: '星完整性规则（不上写）', reason: '主体只能写入完整性级别至多与自身相等的客体，以保护高完整性数据。' },
  },
} as const

type Rule = (typeof rules)[Operation]['blp' | 'biba']

function ModelResult({ model, rule, subject, object }: { model: string; rule: Rule; subject: number; object: number }) {
  const allowed = rule.comparison === '≥' ? subject >= object : subject <= object
  const actual = subject === object ? '=' : subject > object ? '>' : '<'
  return <div>
    <h3>{model} · {allowed ? '允许' : '拒绝'}</h3>
    <p>{rule.name}要求主体级别 {rule.comparison} 客体级别。本次是 {levels[subject]} {actual} {levels[object]}，{allowed ? '满足' : '违反'}该规则。</p>
    <p>{rule.reason}</p>
  </div>
}

export function SecurityModelLab() {
  const [subject, setSubject] = useState(1)
  const [object, setObject] = useState(2)
  const [operation, setOperation] = useState<Operation>('read')

  return <section className="lesson-box" aria-label="BLP 与 Biba 读写判定">
    <h2>BLP 与 Biba 读写判定</h2>
    <p>改变主体、客体和操作，比较 Bell-LaPadula（BLP）保护机密性与严格 Biba 保护完整性时的决定。</p>
    <p>两个模型分别采用低、中、高的单一全序。在 BLP 中级别表示机密性，在 Biba 中级别表示完整性。练习只比较基本密级读写与严格完整性读写，访问类别、可信主体例外、自主授权、强星属性和程序调用均在练习范围外。</p>
    <div className="lesson-fields">
      <label>主体级别<select value={subject} onChange={event => setSubject(Number(event.target.value))}>
        {levels.map((label, value) => <option key={label} value={value}>{label}</option>)}
      </select></label>
      <label>客体级别<select value={object} onChange={event => setObject(Number(event.target.value))}>
        {levels.map((label, value) => <option key={label} value={value}>{label}</option>)}
      </select></label>
      <label>访问操作<select value={operation} onChange={event => setOperation(event.target.value as Operation)}>
        <option value="read">读取客体</option>
        <option value="write">写入客体</option>
      </select></label>
    </div>
    <div className="lesson-feedback" role="status">
      <p>数据流向为<strong>{operation === 'read' ? '客体 → 主体' : '主体 → 客体'}</strong>。</p>
      <ModelResult model="BLP 机密性" rule={rules[operation].blp} subject={subject} object={object} />
      <ModelResult model="Biba 完整性" rule={rules[operation].biba} subject={subject} object={object} />
    </div>
    <SourcePages pages={[655, 656, 657]} />
  </section>
}
