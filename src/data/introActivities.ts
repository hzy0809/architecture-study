import type { ActivityId } from '../activityCatalog'

type IntroActivityId = Exclude<ActivityId, 'evolution' | 'workshop'>

export type StudyQuestion = {
  prompt: string;
  options: string[];
  answer: number;
  rationale: string;
  page: number;
  chapter: number;
  optionReasons?: string[];
  additionalPages?: number[];
};
export type StudyCard = { term: string; definition: string; page: number; chapter: number; recall?: string };
export const introQuestions: Record<IntroActivityId, StudyQuestion[]> = {
  style: [
    {
      prompt: "管道-过滤器风格中，负责数据传输的连接件是什么？",
      options: ["过滤器", "管道", "层接口"],
      answer: 1,
      rationale: "过滤器负责处理，管道把一个过滤器的输出传给另一个过滤器。",
      page: 275,
      chapter: 7,
    },
    {
      prompt:
        "一个系统希望每一层为上层提供服务，并使用相邻层接口组织交互。哪个风格更贴近？",
      options: ["层次型", "管道-过滤器", "批处理"],
      answer: 0,
      rationale:
        "层次型风格中，每层为上层提供服务，同时是下层的客户。有些系统只允许相邻层交互。",
      page: 276,
      chapter: 7,
    },
  ],
  quality: [
    {
      prompt: "权衡点与敏感点的关系是什么？",
      options: [
        "权衡点是多个质量属性的敏感点",
        "权衡点只影响一个质量属性",
        "两者都与架构决策无关",
      ],
      answer: 0,
      rationale:
        "书中将影响多个质量属性的特性称为权衡点，即多个质量属性的敏感点。",
      page: 293,
      chapter: 8,
    },
    {
      prompt: "机密消息有严格时延要求，设计者考虑提高加密级别。应当关注什么？",
      options: [
        "仅关注安全性",
        "同时评估安全性和处理时间",
        "假定处理时间一定不变",
      ],
      answer: 1,
      rationale:
        "书中的例子指出提高加密级别可能增加处理时间，因此需同时评估安全和性能。",
      page: 293,
      chapter: 8,
    },
  ],
  formula: [
    {
      prompt: "F(t) 是到 t 时刻为止的失效概率，可靠度 R(t) 是多少？",
      options: ["1 − F(t)", "1 + F(t)", "F(t)"],
      answer: 0,
      rationale:
        "可靠度表示规定条件和时间内不发生失效的概率，是失效概率的补事件。",
      page: 322,
      chapter: 9,
    },
    {
      prompt: "某时刻失效概率为 0.2，按公式可靠度是多少？",
      options: ["0.2", "0.8", "1.2"],
      answer: 1,
      rationale: "将 0.2 代入 R(t) = 1 − F(t)，得到 0.8。",
      page: 322,
      chapter: 9,
    },
  ],
  case: [
    {
      prompt: "书中缓存之后，单一应用服务器成为并发瓶颈，下一阶段使用了什么？",
      options: [
        "应用服务器集群与负载均衡",
        "只增加本地缓存",
        "将应用与数据库合回一台服务器",
      ],
      answer: 0,
      rationale: "第四阶段使用应用服务器集群，负载均衡调度请求以分担访问压力。",
      page: 371,
      chapter: 10,
    },
    {
      prompt:
        "缓存后仍有未命中读和全部写进入数据库，数据库负载过高。书中第五阶段采用什么？",
      options: ["数据库读写分离", "仅扩大应用本地缓存", "移除数据库"],
      answer: 0,
      rationale: "书中利用主从复制，写入主库、读取从库，改善数据库负载压力。",
      page: 372,
      chapter: 10,
    },
  ],
};
export const introCards: Record<IntroActivityId, StudyCard[]> = {
  style: [
    {
      term: "过滤器",
      definition: "读取输入数据流，进行内部处理，再产生输出数据流的构件。",
      chapter: 7,
      page: 275,
    },
    {
      term: "管道",
      definition: "在过滤器之间传输数据流的连接件。",
      chapter: 7,
      page: 275,
    },
    {
      term: "层次型风格",
      definition:
        "每层为上层提供服务，同时作为下层的客户。某些系统限制交互发生在相邻层。",
      chapter: 7,
      page: 276,
    },
  ],
  quality: [
    {
      term: "敏感点",
      definition: "对实现质量目标需要关注的构件及其关系的特性。",
      chapter: 8,
      page: 293,
    },
    {
      term: "权衡点",
      definition: "影响多个质量属性的特性，是多个质量属性的敏感点。",
      chapter: 8,
      page: 293,
    },
  ],
  formula: [
    {
      term: "可靠度 R(t)",
      definition: "规定条件下、规定时间内不发生失效的概率，R(t) = 1 − F(t)。",
      chapter: 9,
      page: 322,
    },
    {
      term: "MTTF",
      definition: "从开始运行到发生失效的持续时间的期望。",
      chapter: 9,
      page: 323,
    },
    {
      term: "MTTR",
      definition:
        "恢复时间的期望，包括确认失效、记录任务和重新投入使用等时间。",
      chapter: 9,
      page: 323,
    },
  ],
  case: [
    {
      term: "本地缓存",
      definition:
        "缓存在应用服务器上，访问较快，但受该服务器内存限制且可能与应用争用内存。",
      chapter: 10,
      page: 370,
    },
    {
      term: "应用服务器集群",
      definition: "增加应用服务器分担请求，配合负载均衡调度。",
      chapter: 10,
      page: 371,
    },
    {
      term: "数据库读写分离",
      definition:
        "书中示例将写操作发给主库、读操作发给从库，并通过主从复制同步更新。",
      chapter: 10,
      page: 372,
    },
  ],
};
