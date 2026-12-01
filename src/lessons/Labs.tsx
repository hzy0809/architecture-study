import { useState } from 'react'
import type { DecisionLab } from '../data/chapters/types'
import { SourcePages } from './Illustrations'

export function ScenarioLab({ lab }: { lab: DecisionLab }) {
  const [index, setIndex] = useState(0)
  const [choice, setChoice] = useState<number | null>(null)
  const scenario = lab.scenarios[index]
  const selected = choice === null ? null : scenario.options[choice]
  return (
    <section className="lesson-box lesson-lab" aria-label={lab.title}>
      <h2>{lab.title}</h2>
      <div className="lesson-switches" role="group" aria-label="选择实验情境">
        {lab.scenarios.map((item, i) => <button type="button" className="button" aria-pressed={i === index}
          key={item.name} onClick={() => { setIndex(i); setChoice(null) }}>{item.name}</button>)}
      </div>
      <p className="lesson-situation">{scenario.situation}</p>
      <div className="lesson-options" role="group" aria-label="选择方案">
        {scenario.options.map((option, i) => <button type="button" className="button" key={option.label}
          aria-pressed={i === choice} onClick={() => setChoice(i)}>{option.label}</button>)}
      </div>
      {selected && <div className="lesson-feedback" role="status">
        <strong>{selected.best ? '符合情境' : '再比较题设条件'}</strong><p>{selected.feedback}</p>
      </div>}
      <SourcePages pages={scenario.pages} />
    </section>
  )
}

function displayNumber(value: number) {
  if (value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e9)) return value.toExponential(4)
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 }).format(value)
}

export function ChannelLab() {
  const [bandwidth, setBandwidth] = useState('3000')
  const [signal, setSignal] = useState('3')
  const [noise, setNoise] = useState('1')
  const [mode, setMode] = useState<'power' | 'db'>('power')
  const [decibels, setDecibels] = useState('0')
  const [b, s, n, d] = [bandwidth, signal, noise, decibels].map(inputNumber)
  const validRatio = mode === 'db' ? Number.isFinite(d) : [s, n].every(Number.isFinite) && s >= 0 && n > 0
  const valid = Number.isFinite(b) && b >= 0 && validRatio
  const ratio = mode === 'db' ? 10 ** (d / 10) : s / n
  const gain = Math.log1p(ratio) / Math.LN2
  const capacity = b * gain
  return (
    <section className="lesson-box lesson-channel" aria-labelledby="lesson-channel-title">
      <h2 id="lesson-channel-title">香农公式演练</h2>
      <p>保持信号和噪声功率不变，将带宽加倍，再观察理论信道容量如何变化。</p>
      <div className="lesson-switches" role="group" aria-label="信噪比输入方式">
        <button type="button" className="button" aria-pressed={mode === 'power'} onClick={() => setMode('power')}>输入平均功率</button>
        <button type="button" className="button" aria-pressed={mode === 'db'} onClick={() => setMode('db')}>输入分贝值</button>
      </div>
      <div className="lesson-fields">
        <label>带宽 B（Hz）<input type="number" min="0" step="any" value={bandwidth} onChange={e => setBandwidth(e.target.value)} /></label>
        {mode === 'db' ? <label>信噪比（dB）<input type="number" step="any" value={decibels} onChange={e => setDecibels(e.target.value)} /></label> : <>
          <label>信号平均功率 S（W）<input type="number" min="0" step="any" value={signal} onChange={e => setSignal(e.target.value)} /></label>
          <label>噪声平均功率 N（W）<input type="number" min="0" step="any" value={noise} onChange={e => setNoise(e.target.value)} /></label>
        </>}
      </div>
      <div className="lesson-feedback" role="status">
        {!valid ? <p>{mode === 'db' ? '请输入非负带宽和有限的分贝值。' : '请输入有限数值。带宽与信号功率可以为零，噪声功率必须大于零。'}</p>
          : !Number.isFinite(capacity) || (ratio === 0 && (mode === 'db' || s > 0)) ? <p>当前输入超出可显示的数值范围，请缩小数值范围。</p>
          : <>
            <div className="lesson-equation">C = B × log₂(1 + S/N)</div>
            <p>{mode === 'db' ? <>把分贝值换算为线性功率比，S/N = 10^({displayNumber(d)}/10) ≈ {displayNumber(ratio)}。</>
              : <>用同单位功率相除，得到 S/N = {displayNumber(s)} / {displayNumber(n)} ≈ {displayNumber(ratio)}。</>}</p>
            <p>每赫兹的理论容量为 log₂(1 + {displayNumber(ratio)}) ≈ {displayNumber(gain)} b/s/Hz。</p>
            <p>乘以 {displayNumber(b)} Hz，理论容量约为 <output>{displayNumber(capacity)} b/s</output>。</p>
          </>}
      </div>
      <p className="lesson-instruction">教材式 2-1 下方将信噪比标为 dB。式中 S/N 是线性功率比。若已知分贝值 d，应先换算为 10^(d/10)。实际应用吞吐量还受其他环节约束。</p>
      <SourcePages pages={[75]} />
    </section>
  )
}

function inputNumber(value: string) {
  return value.trim() ? Number(value) : NaN
}

export function SpeedupLab() {
  const [seconds, setSeconds] = useState('100')
  const [percent, setPercent] = useState('50')
  const [local, setLocal] = useState('2')
  const [time, part, speed] = [seconds, percent, local].map(inputNumber)
  const valid = [time, part, speed].every(Number.isFinite) && time > 0 && part >= 0 && part <= 100 && speed > 0
  const p = part / 100
  const unchanged = time * (1 - p)
  const changed = time * p / speed
  const newTime = unchanged + changed
  const overall = time / newTime
  return <section className="lesson-box lesson-channel" aria-label="阿姆达尔定律演练">
    <h2>阿姆达尔定律演练</h2>
    <p>先预测一段程序加速两倍能节省多少总时间，再改变这段程序在原任务中的时间占比。</p>
    <div className="lesson-fields">
      <label>原执行时间（秒）<input type="number" min="0" step="any" value={seconds} onChange={e => setSeconds(e.target.value)} /></label>
      <label>增强比例（%）<input type="number" min="0" max="100" step="any" value={percent} onChange={e => setPercent(e.target.value)} /></label>
      <label>增强部分加速比<input type="number" min="0" step="any" value={local} onChange={e => setLocal(e.target.value)} /></label>
    </div>
    <div className="lesson-feedback" role="status">
      {!valid ? <p>增强比例应在 0% 至 100% 之间，原执行时间与增强部分加速比必须大于零。</p>
        : !Number.isFinite(newTime) || !Number.isFinite(overall) ? <p>结果超出可显示的数值范围，请缩小输入范围。</p> : <>
          <div className="lesson-equation">总加速比 = 1 / ((1 − p) + p / s)</div>
          <p>原任务中有 {displayNumber(part)}% 的时间可以改进。未改进部分仍需 {displayNumber(time)} × (1 − {displayNumber(p)}) ≈ {displayNumber(unchanged)} 秒。</p>
          <p>改进部分耗时 {displayNumber(time)} × {displayNumber(p)} / {displayNumber(speed)} ≈ {displayNumber(changed)} 秒。两部分合计 {displayNumber(newTime)} 秒。</p>
          <p>原执行时间除以新执行时间，总加速比约为 <output>{displayNumber(overall)} 倍</output>。</p>
        </>}
    </div>
    <SourcePages pages={[118]} />
  </section>
}
