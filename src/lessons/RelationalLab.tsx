import { useState } from 'react'
import { SourcePages } from './Illustrations'

const attributes = {
  Sno: '供应商号', Sname: '供应商名', Status: '状态', City: '城市', Pno: '零件号', Qty: '供货量',
}
type Attribute = keyof typeof attributes
type Supply = Record<Exclude<Attribute, 'Status' | 'Qty'>, string> & { Status: number; Qty: number }

// 原书表 6-2，物理第 247 页。关系名采用表格上方正文中的 FIRST。
const supplies: Supply[] = [
  { Sno: 'S1', Sname: '精益', Status: 20, City: '天津', Pno: 'P1', Qty: 200 },
  { Sno: 'S1', Sname: '精益', Status: 20, City: '天津', Pno: 'P2', Qty: 300 },
  { Sno: 'S1', Sname: '精益', Status: 20, City: '天津', Pno: 'P3', Qty: 480 },
  { Sno: 'S2', Sname: '盛锡', Status: 10, City: '北京', Pno: 'P2', Qty: 168 },
  { Sno: 'S2', Sname: '盛锡', Status: 10, City: '北京', Pno: 'P3', Qty: 500 },
  { Sno: 'S3', Sname: '东方红', Status: 30, City: '北京', Pno: 'P1', Qty: 300 },
  { Sno: 'S3', Sname: '东方红', Status: 30, City: '北京', Pno: 'P2', Qty: 280 },
  { Sno: 'S4', Sname: '泰达', Status: 40, City: '上海', Pno: 'P2', Qty: 460 },
]
const allColumns = Object.keys(attributes) as Attribute[]
const projections: { label: string; columns: Attribute[] }[] = [
  { label: '城市', columns: ['City'] },
  { label: '供应商号', columns: ['Sno'] },
  { label: '城市、零件号', columns: ['City', 'Pno'] },
  { label: '供应商号、零件号、供货量', columns: ['Sno', 'Pno', 'Qty'] },
]

function RelationTable({ title, columns, rows }: { title: string; columns: Attribute[]; rows: (number | string)[][] }) {
  return <div className="lesson-table-wrap"><table aria-label={title}>
    <thead><tr>{columns.map(c => <th key={c} scope="col">{attributes[c]} <small>{c}</small></th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={JSON.stringify(row)}>{row.map((cell, i) => <td key={columns[i]}>{cell}</td>)}</tr>)}</tbody>
  </table></div>
}

export function RelationalLab() {
  const [part, setPart] = useState('P2')
  const [quantity, setQuantity] = useState('0')
  const [projection, setProjection] = useState(0)
  const threshold = quantity.trim() ? Number(quantity) : NaN
  const valid = Number.isFinite(threshold) && threshold >= 0
  const selected = supplies.filter(row => (part === 'all' || row.Pno === part) && row.Qty >= threshold)
  const columns = projections[projection].columns
  const tuples = new Map<string, (number | string)[]>()
  for (const row of selected) {
    const tuple = columns.map(column => row[column])
    tuples.set(JSON.stringify(tuple), tuple)
  }
  return <section className="lesson-box lesson-relations" aria-label="选择与投影演练">
    <h2>选择与投影演练</h2>
    <p>哪些城市的供应商供应 P2？先在表 6-2 中数出符合条件的供货记录，再预测这些记录只保留城市后会有几行。</p>
    <details><summary>展开教材表 6-2 的 8 条供货记录</summary>
      <RelationTable title="教材表 6-2 的供货记录" columns={allColumns} rows={supplies.map(r => allColumns.map(c => r[c]))} />
    </details>
    <div className="lesson-fields">
      <label>选择条件 · 零件号<select value={part} onChange={e => setPart(e.target.value)}>
        <option value="all">全部零件</option>{['P1', 'P2', 'P3'].map(p => <option key={p}>{p}</option>)}
      </select></label>
      <label>选择条件 · 最低供货量<input type="number" min="0" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
      <label>投影保留的属性<select value={projection} onChange={e => setProjection(Number(e.target.value))}>
        {projections.map((p, i) => <option value={i} key={p.label}>{p.label}</option>)}
      </select></label>
    </div>
    {valid ? <>
      <div className="lesson-feedback" role="status">
        <p><strong>选择 σ</strong> · {part === 'all' ? '' : 'Pno = ' + part + ' 且 '}Qty ≥ {threshold}，从 8 条记录中选出 <strong>{selected.length} 条</strong>。</p>
        <p><strong>投影 π</strong> · 保留 {columns.join('、')} 后，按关系的集合语义合并相同元组，得到 <strong>{tuples.size} 条</strong>。</p>
      </div>
      {tuples.size > 0 ? <RelationTable title="投影结果" columns={columns} rows={[...tuples.values()]} />
        : <p>没有元组满足选择条件，投影结果为空关系。</p>}
      {selected.length > 0 && <details><summary>核对选择后的 {selected.length} 条记录</summary>
        <RelationTable title="选择结果" columns={allColumns} rows={selected.map(r => allColumns.map(c => r[c]))} />
      </details>}
    </> : <p className="lesson-feedback" role="status">请输入非负的最低供货量。</p>}
    <SourcePages pages={[242, 243, 247]} />
  </section>
}
