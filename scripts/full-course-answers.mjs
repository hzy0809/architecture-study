// Independent textbook-based expectations for the formal lessons, chapters 7–20.
export const scenarios = {
  7: ['管道／过滤器', '事件系统', '黑板'],
  8: ['补全质量场景', '分析权衡并测量', '用CBAM比较成本收益'],
  9: ['更新运行剖面并补充数据', '另做关键场景测试并标记', '给出条件与置信范围'],
  10: ['缓存热门票面并检查命中率', '负载均衡到多个应用实例', '这次查询路由到有该次提交的主库', '抽取共用会员服务'],
  11: ['现场推理并核查执行时限', '云端汇集复核样本训练，再下发验证模型', '本地执行已验证规则并缓存待回传记录'],
  12: ['抽取活动服务并编排', '先绘制 IT 环境及接口', '替换检查服务实现并验证契约'],
  13: ['数据访问实现与工厂配置', '复用业务服务并实现终端视图和交互', '在同一事务提交或回滚'],
  14: ['验证运行时升级和资源配置', '定位慢查询并验证容量与保护', '服务网格及其代理成本'],
  15: ['以 ESB 和适配器组织连接', '治理服务注册表', '独立部署并扩容价格服务'],
  16: ['划分并发任务、接口与时间预算', '封闭层次并通过驱动接口访问', '精简公共核心，领域能力按需扩展'],
  17: ['核心与汇聚双栈，保留合适的二层接入', '规划双上联、环路控制和网关切换并演练', '评估 IPv6 over IPv4 隧道'],
  18: [
    '用严格 Biba 禁止低完整性主体直接写入高完整性账表',
    '让报表入口实施判决，只有获准才把请求交给目标',
    '沿协议、记账、数据库代理对账，再扩容实测瓶颈',
    '保留现场安全控制并核验重新连通后的数据对账',
  ],
  19: ['选 Lambda，验证批流交接', '选 Kappa，重放到独立视图后切换', '验证归档能否按序重放，或用归档独立批重算'],
  20: [
    '说明模型怎样暴露具体的职责冲突，并连接到接口修订记录',
    '说明分层关系和约束，并以界面变更解释取舍',
    '把摘要收窄到该测试观察，并保留正文条件',
  ],
}

// Choices are zero-based and follow the displayed question order.
export const answers = {
  7: [1, 0, 2, 3, 1, 2, 0],
  8: [0, 2, 3, 0, 2, 3, 1, 2, 0],
  // Physical page 322 gives R(t) = 1 − F(t) despite the reversed prose before the equation.
  9: [2, 1, 0, 1, 0, 1, 2, 3],
  // Physical pages 381 and 383 distinguish unmeasured TCC/LCC from a value of zero.
  10: [1, 3, 0, 2, 0, 3, 1, 2, 0],
  11: [2, 0, 3, 1, 2, 1, 0],
  12: [1, 2, 0, 3, 1, 2, 0, 3, 1],
  13: [2, 0, 3, 1, 0, 2, 1, 2, 1],
  14: [1, 3, 0, 2, 1, 3, 0],
  15: [1, 2, 0, 3, 1, 2, 0],
  16: [0, 1, 3, 2, 0, 1, 3, 3, 0],
  17: [3, 0, 1, 2, 3, 0, 1, 3, 0],
  // Physical pages 655–657 distinguish the BLP and strict Biba read/write directions.
  18: [2, 0, 3, 1, 2, 1, 3, 0],
  // Use the merged sum divided by the merged count. Physical page 697 reverses the division in prose.
  19: [1, 2, 0, 3, 1, 2, 0],
  // Physical pages 721–722 ask for actual modelling effects and reasons for the chosen style, respectively.
  20: [2, 0, 3, 1, 0, 2, 3],
}
