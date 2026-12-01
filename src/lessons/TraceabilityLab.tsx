import { useState } from 'react'
import { SourcePages } from './Illustrations'

const requirements = [
  { id: 'R1', name: '开始前至少 120 分钟可取消预约，恰好 120 分钟也可取消。' },
  { id: 'R2', name: '每笔预约最多允许改期一次。' },
] as const
const artifacts = [
  { id: 'D1', name: '取消时限的设计规则', requirement: 'R1' },
  { id: 'T1', name: '检验 119、120 与 121 分钟时的取消结果', requirement: 'R1' },
  { id: 'D2', name: '改期次数的设计规则', requirement: 'R2' },
  { id: 'T2', name: '检验第二次改期被拒绝', requirement: 'R2' },
] as const
const versions = [
  { id: 'old', title: '旧版 · 至少 24 小时', canCancel: (minutes: number) => minutes >= 1440 },
  { id: 'strict', title: '候选版本甲 · 超过 2 小时', canCancel: (minutes: number) => minutes > 120 },
  { id: 'inclusive', title: '候选版本乙 · 至少 2 小时', canCancel: (minutes: number) => minutes >= 120 },
]
const examples = [{ minutes: 119, expected: false }, { minutes: 120, expected: true }, { minutes: 121, expected: true }]

export function TraceabilityLab() {
  const [links, setLinks] = useState(['R1-D1', 'R2-D2', 'R2-T2'])
  const [version, setVersion] = useState(versions[1])
  const [ran, setRan] = useState(false)
  function toggle(link: string) {
    setLinks(previous => previous.includes(link) ? previous.filter(v => v !== link) : [...previous, link])
  }
  const missing = artifacts.filter(a => !links.includes(a.requirement + '-' + a.id))
  const wrong = links.filter(link => {
    const [req, id] = link.split('-')
    return artifacts.find(a => a.id === id)?.requirement !== req
  })
  const orphans = artifacts.filter(a => !requirements.some(r => links.includes(r.id + '-' + a.id)))
  const wrongSourceOnly = missing.filter(a => !orphans.includes(a))
  const passed = examples.filter(t => version.canCancel(t.minutes) === t.expected).length
  return <section className="lesson-box lesson-trace" aria-label="需求双向追踪演练">
    <h2>需求双向追踪演练</h2>
    <p>自拟预约系统已批准一项变更，取消时限从 24 小时缩短到 2 小时。先按新基线补齐追踪矩阵，再运行用例，检查哪个实现兑现了承诺。</p>
    <ul className="lesson-evidence-list">{requirements.map(r => <li key={r.id}><strong>{r.id}</strong> · {r.name}</li>)}</ul>
    <div className="lesson-table-wrap"><table aria-label="需求与工作成果追踪矩阵">
      <thead><tr><th scope="col">工作成果</th>{requirements.map(r => <th scope="col" key={r.id}>{r.id}</th>)}</tr></thead>
      <tbody>{artifacts.map(a => <tr key={a.id}><th scope="row">{a.id} · {a.name}</th>
        {requirements.map(r => {
          const link = r.id + '-' + a.id
          return <td key={r.id}><label className="lesson-matrix-cell">
            <input type="checkbox" aria-label={r.id + ' 关联 ' + a.id} checked={links.includes(link)} onChange={() => toggle(link)} />
          </label></td>
        })}
      </tr>)}</tbody>
    </table></div>
    <div className="lesson-feedback" role="status" aria-label="追踪结果">
      <p><strong>正向检查</strong> · {missing.length ? '待补关联：' + missing.map(a => a.requirement + ' → ' + a.id).join('、') : '两项需求均可找到相应设计与用例。'}</p>
      <p><strong>逆向检查</strong> · {orphans.length > 0 && orphans.map(a => a.id).join('、') + ' 尚未关联来源需求。'}
        {wrongSourceOnly.length > 0 && wrongSourceOnly.map(a => a.id).join('、') + ' 仅关联了错误的来源需求。'}
        {wrong.length > 0 && '应移除与成果描述不符的关联 ' + wrong.map(link => link.replace('-', ' → ')).join('、') + '。'}
        {missing.length === 0 && wrong.length === 0 && '每份成果均已追溯到正确的来源需求。'}</p>
    </div>
    <h3>执行 R1 的边界用例</h3>
    <div className="lesson-run-controls">
      <label className="lesson-chooser">选择实现版本<select value={version.id} onChange={e => {
        setVersion(versions.find(v => v.id === e.target.value)!)
        setRan(false)
      }}>{versions.map(v => <option key={v.id} value={v.id}>{v.title}</option>)}</select></label>
      <button type="button" className="button" onClick={() => setRan(true)}>运行边界用例</button>
    </div>
    {ran && <div className="lesson-feedback" role="status" aria-label="用例执行结果">
      <strong>R1 边界用例通过 {passed} / {examples.length}</strong>
      <ul>{examples.map(test => {
        const actual = version.canCancel(test.minutes)
        return <li key={test.minutes}>{test.minutes} 分钟 · 预期{test.expected ? '允许' : '拒绝'}，实际{actual ? '允许' : '拒绝'}。</li>
      })}</ul>
    </div>}
    <SourcePages pages={[205, 207, 222]} />
  </section>
}
