import { useState } from 'react'
import { SourcePages } from './Illustrations'

export function EdgeLab() {
  const [site, setSite] = useState('edge')
  const [link, setLink] = useState(true)
  const [latency, setLatency] = useState('60')
  const deadline = 40
  const processing = site === 'edge' ? 18 : 8
  const delay = Number(latency)
  const valid = site === 'edge' || (latency.trim() !== '' && Number.isFinite(delay) && delay >= 0)
  const reachable = site === 'edge' || link
  const total = (site === 'cloud' ? delay : 0) + processing + 4
  return <section className="lesson-box" aria-label="边云分拣时限演练">
    <h2>边云分拣时限演练</h2>
    <p>自拟包装线从取得图像到完成分拣最多有 40 毫秒。现场推理用 18 毫秒，云端推理用 8 毫秒，两个方案的现场执行均用 4 毫秒。模型已部署，广域网往返包含上传与返回，暂不计排队。</p>
    <div className="lesson-fields">
      <label>推理位置<select value={site} onChange={e => setSite(e.target.value)}><option value="edge">现场边缘节点</option><option value="cloud">云端</option></select></label>
      <label>广域网往返（毫秒）<input type="number" min="0" step="any" value={latency} onChange={e => setLatency(e.target.value)} /></label>
    </div>
    <label className="act-checkbox"><input type="checkbox" checked={link} onChange={e => setLink(e.target.checked)} />广域网可用</label>
    <div className="lesson-feedback" role="status" aria-label="时限判定">
      {!reachable ? <><h3>云端路径中断</h3><p>现场收不到本次推理结果。恢复连通或改用已部署的本地模型，才能完成这次动作。</p></> :
        !valid ? <p>请输入有限的非负往返时间。</p> :
        <><h3>{total <= deadline ? '在时限内' : '超过时限'}</h3>
          <p>{site === 'edge' ? '现场闭环不经过广域网。' : '云端路径须等待广域网往返。'}
            传输 {site === 'cloud' ? delay : 0} + 推理 {processing} + 执行 4 = <output>{total} 毫秒</output>。</p>
          <p>{site === 'edge' && !link ? '本地继续分拣，训练样本上传和模型下发需等链路恢复。' : '本例按给定时间计算。把排队、抖动和设备动作纳入实测，才能检验现场的时限。'}</p></>}
    </div>
    <SourcePages pages={[401, 402, 403, 404]} />
  </section>
}
