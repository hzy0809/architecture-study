import { useState } from 'react'
import { SourcePages } from './Illustrations'

const permissions = {
  经办员: ['提交草稿'],
  复核员: ['批准发布'],
}
type Role = keyof typeof permissions

export function SignatureLab() {
  const [role, setRole] = useState<Role>('经办员')
  const [operation, setOperation] = useState('批准发布')
  const [documentState, setDocumentState] = useState('original')
  const permitted = permissions[role].includes(operation)
  const verified = documentState === 'original'
  return <section className="lesson-box" aria-label="授权与验签演练">
    <h2>授权与验签演练</h2>
    <p>在这项自拟审批练习中，经办员可提交草稿，复核员可批准发布。签署的正文含审批单编号和本次申请操作。双方的身份和公钥已核实，系统要求权限符合且验签通过。</p>
    <div className="lesson-fields">
      <label>提交者身份<select value={role} onChange={e => setRole(e.target.value as Role)}>
        {Object.keys(permissions).map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>申请操作<select value={operation} onChange={e => setOperation(e.target.value)}>
        <option>提交草稿</option><option>批准发布</option>
      </select></label>
      <label>收到的签名材料<select value={documentState} onChange={e => setDocumentState(e.target.value)}>
        <option value="original">提交者签署的原文</option>
        <option value="edited">提交者签署后正文已更改</option>
        <option value="other">由另一人签署的原文</option>
      </select></label>
    </div>
    <div className="lesson-feedback" role="status">
      <h3>{permitted && verified ? '接受申请' : '拒绝申请'}</h3>
      <p><strong>{permitted ? '权限符合' : '权限不足'}</strong> · {role}对审批单拥有“{permissions[role][0]}”权限，本次申请“{operation}”。</p>
      <p><strong>{verified ? '验签通过' : '验签失败'}</strong> · {verified
        ? '提交者用自己的私钥签署原文，收到的正文和签名可用其公钥验证。'
        : documentState === 'edited' ? '收到正文的摘要已改变，原签名无法验证这份正文。'
        : '系统使用提交者已核实的公钥验签，签名与这把公钥不对应。'}</p>
    </div>
    <p className="lesson-instruction">这里只推演签名和授权的判定。若审批单还需保密，传输和存储环节应另行保护正文。</p>
    <SourcePages pages={[172, 174, 175]} />
  </section>
}

export function SharedKeyLab() {
  const [users, setUsers] = useState('5')
  const size = users.trim() ? Number(users) : NaN
  const valid = Number.isSafeInteger(size) && size >= 0
  const n = valid ? BigInt(size) : 0n
  const pairs = n * (n - 1n) / 2n
  return <section className="lesson-box" aria-label="共享密钥数量演练">
    <h2>共享密钥数量演练</h2>
    <p>假设每一对用户都需要保密通信。比较两两预置独立共享密钥，以及每人只与密钥分配中心（KDC）预置一把主密钥，两种方式各需维护多少把长期密钥。</p>
    <div className="lesson-fields"><label>用户数 N<input type="number" min="0" step="1" value={users}
      onChange={e => setUsers(e.target.value)} /></label></div>
    <div className="lesson-feedback" role="status">
      {valid ? <>
        <p>两两预置时，同一对用户只计一次。N × (N − 1) / 2 = <strong>{pairs.toLocaleString('zh-CN')} 把共享密钥</strong>。</p>
        <p>使用 KDC 时，{n.toLocaleString('zh-CN')} 名用户各与中心共享一把，共需 <strong>{n.toLocaleString('zh-CN')} 把主密钥</strong>。</p>
        <p>此时再加入一人，两两预置要增加 {n.toLocaleString('zh-CN')} 把长期密钥，KDC 方式增加 1 把。通信时还需分配会话密钥，其实际数量随会话而变。</p>
      </> : <p>请输入可精确表示的非负整数。</p>}
    </div>
    <SourcePages pages={[169]} />
  </section>
}
