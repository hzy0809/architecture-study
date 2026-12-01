import book from 'virtual:architecture-book'
import type { Scope } from './catalog'
import './diagnosis.css'

export function PartFilter({ value, onChange }: { value: Scope; onChange: (part: Scope) => void }) {
  return <label className="diagnosis-filter">教材范围
    <select value={value} onChange={event => onChange(event.target.value as Scope)}>
      <option value="all">全书</option>
      {book.parts.map(part => <option key={part.id} value={part.id}>{part.title}</option>)}
    </select>
  </label>
}

export function StorageNotice({ saved, corrupt }: { saved: boolean; corrupt: boolean }) {
  if (saved && !corrupt) return null
  return <p className="diagnosis-notice" role="status">
    {!saved && '浏览器无法完整保存作答记录，未保存的作答在关闭或刷新页面后会丢失。'}
    {corrupt && '部分历史记录无法读取，当前统计只包含有效记录。'}
  </p>
}

export function percent(value: number | null) {
  return value === null ? '未测' : `${Math.round(value * 100)}%`
}
