import { useState, type KeyboardEvent } from "react";
import { pageLabel } from './progress'
import type { QuizAttempt } from './progress'
import "./activities.css";

import type { ActivityId } from './activityCatalog'
import { EvolutionSimulator } from './engineering/EvolutionSimulator'
import { CaseWorkshop } from './engineering/CaseWorkshop'

import { introQuestions, introCards } from './data/introActivities'
import type { StudyQuestion, StudyCard } from './data/introActivities'
import { CardReviewActions } from './retention/review/Review'
import { recordQuizSubmission } from './retention/diagnosis/record'

type Score = { correct: number; total: number };
type Props = {
  kind: ActivityId;
  onOpenPage: (page: number) => void;
  onScore: (id: string, correct: number, total: number) => void;
  scores: Record<string, Score>;
};
function Reference({
  chapter,
  page,
  onOpenPage,
}: {
  chapter: number;
  page: number;
  onOpenPage: Props["onOpenPage"];
}) {
  return (
    <button
      className="act-reference"
      type="button"
      onClick={() => onOpenPage(page)}
    >
      第 {chapter} 章 · {pageLabel(page)}
    </button>
  );
}
function SvgNode({
  x,
  y,
  width,
  label,
  selected,
  onSelect,
}: {
  x: number;
  y: number;
  width: number;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  const key = (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect();
    }
  };
  return (
    <g
      className={`act-svg-node${selected ? " is-selected" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={`查看${label}`}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={key}
    >
      <rect x={x} y={y} width={width} height="48" rx="9" />
      <text x={x + width / 2} y={y + 29} textAnchor="middle">
        {label}
      </text>
    </g>
  );
}
export function StyleLab({ onOpenPage }: Pick<Props, "onOpenPage">) {
  const [style, setStyle] = useState<"pipe" | "layer">("pipe");
  const [selected, setSelected] = useState("过滤器一");
  const details: Record<string, string> = {
    过滤器一: "过滤器读取输入并处理，产生输出。示例可理解为分析步骤。",
    管道: "管道是连接件，把一个过滤器的输出传给下一个过滤器。",
    过滤器二: "后一个过滤器接收前一步输出。示意图简化了书中的分支拓扑。",
    上层: "上层使用下层提供的服务。",
    中层: "中层同时为上层提供服务，并作为下层的客户。",
    下层: "下层向上提供服务。有些系统只允许相邻层交互。",
  };
  return (
    <section className="act-lab">
      <h3>构件如何连接？</h3>
      <p>
        选择一种风格，再点击图中的构件或连接件。也可用 Tab
        聚焦、回车或空格选择。图是教学示意。
      </p>
      <div className="act-toggle" aria-label="选择体系结构风格">
        <button
          type="button"
          aria-pressed={style === "pipe"}
          onClick={() => {
            setStyle("pipe");
            setSelected("过滤器一");
          }}
        >
          管道-过滤器
        </button>
        <button
          type="button"
          aria-pressed={style === "layer"}
          onClick={() => {
            setStyle("layer");
            setSelected("中层");
          }}
        >
          层次型
        </button>
      </div>
      {style === "pipe" ? (
        <svg
          className="act-diagram"
          viewBox="0 0 620 150"
          role="group"
          aria-label="管道过滤器示意图"
        >
          <path className="act-edge" d="M 170 75 H 258 M 365 75 H 450" />
          <text className="act-edge-label" x="205" y="58">
            数据流 →
          </text>
          <SvgNode
            x={20}
            y={51}
            width={150}
            label="过滤器一"
            selected={selected === "过滤器一"}
            onSelect={() => setSelected("过滤器一")}
          />
          <SvgNode
            x={258}
            y={51}
            width={107}
            label="管道"
            selected={selected === "管道"}
            onSelect={() => setSelected("管道")}
          />
          <SvgNode
            x={450}
            y={51}
            width={150}
            label="过滤器二"
            selected={selected === "过滤器二"}
            onSelect={() => setSelected("过滤器二")}
          />
        </svg>
      ) : (
        <svg
          className="act-diagram"
          viewBox="0 0 620 230"
          role="group"
          aria-label="层次型结构示意图"
        >
          <path className="act-edge" d="M 310 59 V 91 M 310 139 V 171" />
          <SvgNode
            x={170}
            y={11}
            width={280}
            label="上层"
            selected={selected === "上层"}
            onSelect={() => setSelected("上层")}
          />
          <SvgNode
            x={170}
            y={91}
            width={280}
            label="中层"
            selected={selected === "中层"}
            onSelect={() => setSelected("中层")}
          />
          <SvgNode
            x={170}
            y={171}
            width={280}
            label="下层"
            selected={selected === "下层"}
            onSelect={() => setSelected("下层")}
          />
        </svg>
      )}
      <div className="act-insight" aria-live="polite">
        <strong>{selected}</strong>
        <p>{details[selected]}</p>
        <Reference chapter={7} page={style === "pipe" ? 275 : 276} onOpenPage={onOpenPage} />
      </div>
      <table className="act-comparison">
        <caption>两种风格如何组织协作</caption>
        <thead>
          <tr><th scope="col">风格</th><th scope="col">连接方式</th><th scope="col">设计时要核对什么</th></tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">管道-过滤器</th>
            <td>管道将一个过滤器的输出送到下一个过滤器。</td>
            <td>上一步输出的数据流能否作为下一步的输入？ <Reference chapter={7} page={275} onOpenPage={onOpenPage} /></td>
          </tr>
          <tr>
            <th scope="row">层次型</th>
            <td>上层使用下层提供的服务，层之间通过接口交互。</td>
            <td>替换一层的实现后，相邻层能否继续使用原接口？ <Reference chapter={7} page={276} onOpenPage={onOpenPage} /></td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
export function QualityLab({ onOpenPage }: Pick<Props, "onOpenPage">) {
  const [level, setLevel] = useState<"原有" | "提高">("原有");
  const [deadline, setDeadline] = useState(false);
  return (
    <section className="act-lab">
      <h3>同一个决定，两个质量目标</h3>
      <p>
        系统需要处理机密消息。改变加密级别，再加入时延约束，观察需要提出哪些问题。
      </p>
      <div className="act-control-grid">
        <div>
          <span className="act-label">加密级别</span>
          <div className="act-toggle">
            <button
              type="button"
              aria-pressed={level === "原有"}
              onClick={() => setLevel("原有")}
            >
              原有级别
            </button>
            <button
              type="button"
              aria-pressed={level === "提高"}
              onClick={() => setLevel("提高")}
            >
              提高级别
            </button>
          </div>
        </div>
        <label className="act-checkbox">
          <input
            type="checkbox"
            checked={deadline}
            onChange={(e) => setDeadline(e.target.checked)}
          />{" "}
          消息有严格时延要求
        </label>
      </div>
      <div className="act-quality-grid" aria-live="polite">
        <div>
          <span>安全性</span>
          <strong>{level === "提高" ? "可能提高" : "待评估"}</strong>
          <p>
            {level === "提高"
              ? "书中以提高加密级别来说明安全性的变化。"
              : "原有级别是否足以满足保密需求，需要评估。"}
          </p>
        </div>
        <div>
          <span>性能 / 处理时间</span>
          <strong>{level === "提高" ? "可能耗时更多" : "待测量"}</strong>
          <p>
            {deadline
              ? "严格时延要求使处理时间尤其值得验证。"
              : "实际影响取决于实现、负载与运行环境。"}
          </p>
        </div>
      </div>
      <div className="act-insight">
        <strong>
          {deadline ? "加密级别可能成为权衡点" : "哪些属性对加密级别敏感？"}
        </strong>
        <p>
          {deadline
            ? "同一特性影响安全性和性能，需在具体场景下测量并权衡。"
            : "加入严格时延要求，再看为何它可能成为权衡点。"}
        </p>
      </div>
      <p className="act-small">
        这里比较影响方向。处理时延需要在给定负载下测量。
      </p>
      <Reference chapter={8} page={293} onOpenPage={onOpenPage} />
    </section>
  );
}
export function FormulaLab({ onOpenPage }: Pick<Props, "onOpenPage">) {
  const [probability, setProbability] = useState("0.2");
  const [time, setTime] = useState("100");
  const [mttf, setMttf] = useState("100");
  const [mttr, setMttr] = useState("5");
  const f = Number(probability),
    t = Number(time),
    a = Number(mttf),
    b = Number(mttr);
  const valid =
    probability.trim() !== "" &&
    time.trim() !== "" &&
    Number.isFinite(f) &&
    Number.isFinite(t) &&
    f >= 0 &&
    f <= 1 &&
    t >= 0 &&
    (t !== 0 || f === 0);
  const validMeans =
    mttf.trim() !== "" &&
    mttr.trim() !== "" &&
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Number.isFinite(a + b) &&
    a >= 0 &&
    b >= 0;
  const fmt = (n: number) => Number(n.toPrecision(10)).toString();
  return (
    <section className="act-lab">
      <h3>从失效概率到可靠度</h3>
      <p>
        输入规定时间及对应的失效概率 F(t)。概率取自相同条件下的模型或观测数据。
      </p>
      <div className="act-input-grid">
        <label>
          规定时间 t（小时）
          <input
            type="number"
            min="0"
            step="any"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
        <label>
          到 t 为止的失效概率 F(t)
          <input
            type="number"
            min="0"
            max="1"
            step="any"
            value={probability}
            onChange={(e) => setProbability(e.target.value)}
          />
        </label>
      </div>
      <div className="act-result" aria-live="polite">
        {valid ? (
          <>
            <span>
              R({fmt(t)} 小时) = 1 − {fmt(f)}
            </span>
            <strong>
              {fmt(1 - f)} <small>（{fmt((1 - f) * 100)}%）</small>
            </strong>
            <p>
              {f === 0
                ? "F(t) = 0，可靠度为 1。"
                : f === 1
                  ? "F(t) = 1，可靠度为 0。"
                  : "结果表示规定条件和时间内不发生失效的概率。"}
            </p>
          </>
        ) : (
          <p>请输入非负时间和 0 至 1 的概率。书中设定 F(0) = 0。</p>
        )}
      </div>
      <p className="act-small">
        书中该页在公式前的一句将 F(t)
        写成“不出现失效”的概率，与同页失效概率定义及 R(t)=1−F(t)
        矛盾。此处采用本页对失效概率的定义。
      </p>
      <Reference chapter={9} page={322} onOpenPage={onOpenPage} />
      <div className="act-divider" />
      <h4>再试平均时间</h4>
      <p>
        沿用教材中可靠度服从指数分布的例子，MTBF = MTTF + MTTR。两项平均时间均以小时为单位。
      </p>
      <div className="act-input-grid">
        <label>
          MTTF 平均失效前时间（小时）
          <input
            type="number"
            min="0"
            step="any"
            value={mttf}
            onChange={(e) => setMttf(e.target.value)}
          />
        </label>
        <label>
          MTTR 平均恢复前时间（小时）
          <input
            type="number"
            min="0"
            step="any"
            value={mttr}
            onChange={(e) => setMttr(e.target.value)}
          />
        </label>
      </div>
      <p className="act-calculation" aria-live="polite">
        {validMeans
          ? `MTBF = ${fmt(a)} + ${fmt(b)} = ${fmt(a + b)} 小时`
          : "请输入非负的有限时间，且两项之和须为有限值。"}
      </p>
      <Reference chapter={9} page={323} onOpenPage={onOpenPage} />
    </section>
  );
}
const scenarios = [
  {
    name: "热点数据",
    prompt:
      "应用和数据已分离。少量热点数据承受大量读取，数据库访问压力导致延迟。",
    correct: 0,
    feedback: [
      "优先考察缓存热点数据，以减少数据库访问。实施时需要验证命中与一致性需求。",
      "应用集群主要针对应用服务器并发瓶颈，本题给出的瓶颈是热点读造成的数据库访问。",
      "读写分离是书中后续应对数据库负载的方法。本题已知少量数据被反复读取，可以先考察缓存。",
    ],
    page: 370,
  },
  {
    name: "应用并发",
    prompt: "缓存已缓解数据访问压力，但高峰期单一应用服务器可处理的连接有限。",
    correct: 1,
    feedback: [
      "缓存已缓解数据访问压力。当前需要提高应用服务器处理并发连接的能力。",
      "考察应用服务器集群，并通过负载均衡分配请求。",
      "读写分离针对数据库负载，不能直接解决题设中的应用服务器瓶颈。",
    ],
    page: 371,
  },
  {
    name: "数据库负载",
    prompt:
      "已有缓存与应用集群，但缓存未命中读和全部写仍访问数据库，数据库负载过高。",
    correct: 2,
    feedback: [
      "已有缓存。未命中的读请求和写请求仍到数据库，需要进一步处理数据库负载。",
      "应用集群处理应用侧并发。本题瓶颈已转移到数据库。",
      "书中用主从复制实现读写分离，将写请求发给主库、读请求发给从库。实施时还需验证复制延迟。",
    ],
    page: 372,
  },
];
function CaseLab({ onOpenPage }: Pick<Props, "onOpenPage">) {
  const [scenario, setScenario] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const item = scenarios[scenario];
  return (
    <section className="act-lab">
      <h3>瓶颈变了，下一步也要变</h3>
      <p>
        以下情境改编自教材中的大型网站演化案例。选择一个阶段，判断应优先处理哪个瓶颈。
      </p>
      <div className="act-toggle" aria-label="选择网站瓶颈">
        {scenarios.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={scenario === i}
            onClick={() => {
              setScenario(i);
              setChoice(null);
            }}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="act-scenario">
        <span>当前观察</span>
        <p>{item.prompt}</p>
      </div>
      <fieldset className="act-choices">
        <legend>下一步优先考察什么？</legend>
        {["缓存热点数据", "应用服务器集群与负载均衡", "数据库读写分离"].map(
          (option, i) => (
            <button
              key={option}
              type="button"
              aria-pressed={choice === i}
              onClick={() => setChoice(i)}
            >
              {option}
            </button>
          ),
        )}
      </fieldset>
      {choice !== null && (
        <div className="act-insight" role="status">
          <strong>{choice === item.correct ? "符合此情境" : "再看瓶颈"}</strong>
          <p>{item.feedback[choice]}</p>
        </div>
      )}
      <Reference chapter={10} page={item.page} onOpenPage={onOpenPage} />
    </section>
  );
}
export function StudyQuiz({ kind, items, onScore, scores, onOpenPage, title = '小测验', initial, onAttempt }: Omit<Props, 'kind'> & {
  kind: string; items: StudyQuestion[]; title?: string; initial?: QuizAttempt; onAttempt?: (state: QuizAttempt) => void
}) {
  const [{ answers, submitted }, setState] = useState<QuizAttempt>(() => initial ?? { answers: {}, submitted: false })
  function update(state: QuizAttempt) {
    setState(state)
    onAttempt?.(state)
  }
  const allAnswered = items.every((_, i) => answers[i] !== undefined);
  const correct = items.filter((q, i) => answers[i] === q.answer).length;
  const saved = scores[kind];
  return (
    <section className="act-study">
      <h3>{title}</h3>
      <p>
        先选择答案，再提交查看依据。
        {saved ? ` 上次成绩：${saved.correct} / ${saved.total}。` : ""}
      </p>
      {items.map((q, index) => (
        <fieldset className="act-question" key={q.prompt}>
          <legend>
            {index + 1}. {q.prompt}
          </legend>
          {q.options.map((option, i) => (
            <label key={option}>
              <input
                type="radio"
                name={`quiz-${kind}-${index}`}
                checked={answers[index] === i}
                disabled={submitted}
                onChange={() => update({ answers: { ...answers, [index]: i }, submitted: false })}
              />
              {option}
            </label>
          ))}
          {submitted && (
            <div className="act-answer">
              <strong>
                {answers[index] === q.answer
                  ? "回答正确"
                  : `本题参考答案为${q.options[q.answer]}`}
              </strong>
              {q.rationale && <p>{q.rationale}</p>}
              {q.optionReasons && <ul className="lesson-reasons">{q.optionReasons.map((reason, i) =>
                <li key={i}><strong>{q.options[i]}</strong> · {reason}</li>)}</ul>}
              <Reference
                chapter={q.chapter}
                page={q.page}
                onOpenPage={onOpenPage}
              />
              {q.additionalPages?.map(page => <Reference key={page} chapter={q.chapter} page={page} onOpenPage={onOpenPage} />)}
            </div>
          )}
        </fieldset>
      ))}
      {submitted ? (
        <div>
          <p role="status">
            本次成绩：{correct} / {items.length}
          </p>
          <nav className="study-result-links" aria-label="本次测验诊断">
            <a href="#mastery">查看掌握雷达</a>
            {correct < items.length && <a href="#mistakes">到错题本重练</a>}
          </nav>
          <button
            className="act-action"
            type="button"
            onClick={() => {
              update({ answers: {}, submitted: false })
            }}
          >
            重新作答
          </button>
        </div>
      ) : (
        <button
          className="act-action"
          type="button"
          disabled={!allAnswered}
          onClick={() => {
            recordQuizSubmission(kind, answers)
            update({ answers, submitted: true })
            onScore(kind, correct, items.length);
          }}
        >
          提交答案
        </button>
      )}
    </section>
  );
}
export function StudyCards({ items, onOpenPage, initialTerm = '', searchLabel = '搜索本活动的概念' }: {
  items: StudyCard[]; onOpenPage: Props['onOpenPage']; initialTerm?: string; searchLabel?: string
}) {
  const [query, setQuery] = useState(initialTerm);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const filtered = items.filter((c) =>
    `${c.term} ${c.recall ?? ''} ${c.definition}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="act-study">
      <div className="study-cards-heading"><h3>概念闪卡</h3><a href="#review">进入每日复习</a></div>
      <label className="act-search">
        {searchLabel}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="输入术语或关键词"
        />
      </label>
      <div className="act-cards">
        {filtered.map((c) => (
          <article className="act-card" key={c.term}>
            <button
              type="button"
              aria-expanded={!!open[c.term]}
              onClick={() => setOpen({ ...open, [c.term]: !open[c.term] })}
            >
              <strong>{c.term}</strong>
              <span>{open[c.term] ? "收起 −" : "查看释义 +"}</span>
            </button>
            {c.recall && <p className="lesson-card-recall">{c.recall}</p>}
            {open[c.term] && <><p className="study-card-definition">{c.definition}</p><CardReviewActions card={c} /></>}
            <Reference
              chapter={c.chapter}
              page={c.page}
              onOpenPage={onOpenPage}
            />
          </article>
        ))}
      </div>
      {filtered.length === 0 && <p role="status">没有匹配的闪卡。</p>}
    </section>
  );
}
function ActivityBody(props: Props) {
  const { kind, onOpenPage } = props;
  if (kind === 'evolution') return <EvolutionSimulator />
  if (kind === 'workshop') return <CaseWorkshop />
  return (
    <div className="act-root">
      {kind === "style" && <StyleLab onOpenPage={onOpenPage} />}{" "}
      {kind === "quality" && <QualityLab onOpenPage={onOpenPage} />}{" "}
      {kind === "formula" && <FormulaLab onOpenPage={onOpenPage} />}{" "}
      {kind === "case" && <CaseLab onOpenPage={onOpenPage} />}
      <StudyQuiz {...props} items={introQuestions[kind]} />
      <StudyCards items={introCards[kind]} onOpenPage={onOpenPage} />
    </div>
  );
}
export function Activities(props: Props) {
  return <ActivityBody key={props.kind} {...props} />;
}
