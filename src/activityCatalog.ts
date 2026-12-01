export type ActivityId = "style" | "quality" | "formula" | "case" | "evolution" | "workshop";
export type ActivityDescriptor = {
  id: ActivityId;
  title: string;
  chapter: number;
  page: number;
  description: string;
  sections?: string[];
  keywords?: string;
};
export const activities: ActivityDescriptor[] = [
  {
    id: "style",
    title: "架构风格与模式探索实验室",
    chapter: 7,
    page: 275,
    description: "点选构件和连接件，对比数据流与层次结构。",
  },
  {
    id: "quality",
    title: "质量属性与架构权衡模拟器",
    chapter: 8,
    page: 293,
    description: "在保密与时延要求之间，辨认敏感点和权衡点。",
  },
  {
    id: "formula",
    title: "定量计算交互演练器",
    chapter: 9,
    page: 322,
    description: "改变失效概率，观察可靠度与边界。",
  },
  {
    id: "case",
    title: "架构案例决策沙盘",
    chapter: 10,
    page: 370,
    description: "根据瓶颈选择下一步策略，理解演化的上下文。",
  },
  {
    id: "evolution",
    title: "系统架构演进与故障推演沙盘",
    chapter: 10,
    page: 370,
    description: "改变流量与故障，对照架构策略带来的收益和代价。",
    sections: ["8.2.1", "10.6", "10.6.3", "10.6.5", "10.6.7", "14.2.2", "19.1"],
    keywords: "读写分离 多级缓存 异步队列削峰 分库分表 限流熔断 异地多活 缓存雪崩 穿透 网络分区 主从延迟 单点故障 吞吐量 一致性 敏感点 权衡点 ATAM QPS",
  },
  {
    id: "workshop",
    title: "案例分析与架构决策实战工坊",
    chapter: 8,
    page: 289,
    description: "在题面标出证据，选择策略和验证方法，再逐项对照踩分点。",
    sections: ["8.1.3", "9.4", "9.4.4", "10.6.5", "12.4.2"],
    keywords: "线索 风险 评分 标记 检验单 业务确认 网站更新 旧状态 主备接管",
  },
];
