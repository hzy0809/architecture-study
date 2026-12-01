type SourceBasis = {
  pages: number[]
  why: string
}

type Observation = SourceBasis & {
  id: string
  label: string
  before: string
  clue: string
  after?: string
  decisive: boolean
}

type Choice = {
  id: string
  title: string
  detail: string
  why: string
}

type Decision = {
  id: 'strategy' | 'test'
  label: string
  prompt: string
  answer: string
  pages: number[]
  options: Choice[]
}

export type WorkshopCase = {
  id: string
  chapter: string
  title: string
  brief: string
  observations: Observation[]
  decisions: [Decision, Decision]
  reflection: string
  reference: string
  selfCheck: SourceBasis[]
}

export type WorkshopDraft = {
  marked: string[]
  choices: Partial<Record<Decision['id'], string>>
  reasoning: string
  submitted: boolean
}

export const referenceCases: WorkshopCase[] = [
  {
    id: 'website-consistency', chapter: '第 10 章 · 网站架构演化', title: '网站更新后读到旧状态',
    brief: '一个活动报名网站已部署应用集群、缓存和主从数据库。发布人更新报名说明后，确认页偶尔显示旧内容。团队需要保住发布确认的可信度，以及活动高峰的公开列表吞吐量。',
    observations: [
      {
        id: 'commit', label: '写入回执', before: '发布人更新条款后，服务返回', clue: '主库事务已提交，版本是第 24 版',
        after: '。客户端随即打开确认页。', decisive: true, pages: [372],
        why: '教材图 10-14 分别画出写主库、读从库的路径。已提交版本给确认页提供了可核对的下限，也让「写入尚未提交」与这次观测不符。',
      },
      {
        id: 'edge', label: '资源监控', before: '活动大图的', clue: '边缘缓存命中率接近 98%', after: '，图片没有变更。',
        decisive: false, pages: [370, 372],
        why: '教材讨论缓存可以减轻源站压力。这里统计的是图片路径，无法解释确认接口读到哪个数据版本。',
      },
      {
        id: 'replica', label: '接口追踪', before: '确认请求已绕过应用缓存，但', clue: '同一时间从库只读到第 23 版，直接查主库能读到第 24 版',
        after: '。', decisive: true, pages: [372],
        why: '图 10-14 给出了缓存、主库和从库的分路。这组同时间的对照把本次旧读定位到从库版本落后，单独清缓存仍可能读到旧版。',
      },
      {
        id: 'contract', label: '产品契约', before: '产品负责人明确，', clue: '确认页必须显示至少本次已提交版本，公开列表可滞后 30 秒',
        after: '。', decisive: true, pages: [372, 289],
        why: '教材给出了读写分离和可度量的质量属性场景。两个读入口的版本要求有别，允许对确认读单独设置一致性条件。30 秒是本题约束。',
      },
      {
        id: 'instances', label: '部署记录', before: '活动前一天，', clue: '应用集群把空闲实例数从 2 台提高到 4 台', after: '，确认接口路由规则相同。',
        decisive: false, pages: [372],
        why: '应用集群扩容能缓解应用层负载。实例数量不改变同一路由从哪个数据库读取，也不约束副本版本。',
      },
      {
        id: 'headroom', label: '尖峰容量', before: '高峰压测显示，', clue: '公开列表需支撑每秒 4,000 次读取，确认读最高每秒 120 次，主库只剩每秒约 500 次读取余量',
        after: '。', decisive: true, pages: [372, 290],
        why: '全量回主会超容量。即使 120 次确认读全部回主，仍可在同一负载下给列表的合并刷新留下最多约 380 次每秒。实际回源预算还要通过峰值压测确认。',
      },
    ],
    decisions: [
      {
        id: 'strategy', label: '架构策略', prompt: '如何调整读取路径，满足两个读场景？', answer: 'targeted-read', pages: [370, 372],
        options: [
          { id: 'short-cache', title: '缩短缓存有效期', detail: '确认页删除旧缓存，未命中时继续读取任意从库。',
            why: '清除缓存后仍会走落后的从库，记录中的第 23 版会再次出现。' },
          { id: 'targeted-read', title: '按已提交版本约束确认读', detail: '确认读优先使用已追平的从库，未追平时回主。公开列表继续分流，滞后接近预算时合并刷新并限制回源。',
            why: '按题设可为高峰确认读预留每秒 120 次主库读取。公开列表比较提交与可见时间，发现新缓存也可能装着旧数据。接近 30 秒预算时按剩余容量合并刷新，相同数据的并发回源只执行一次。' },
          { id: 'primary-only', title: '所有读取统一回主库', detail: '保留应用集群，暂停从库和缓存为这两类读请求提供数据。',
            why: '能处理单次旧读，但公开列表流量超过主库可用余量。应用节点扩容无法补足数据库容量。' },
        ],
      },
      {
        id: 'test', label: '验证方式', prompt: '哪个演练最能暴露一个看起来正常但会失败的方案？', answer: 'delay-and-load', pages: [289, 290, 372],
        options: [
          { id: 'healthy-trial', title: '在复制正常时反复发布并刷新', detail: '检查主库和从库最后读到相同版本，同时记录查询平均耗时。',
            why: '最终一致无法证明紧跟提交的首次确认满足版本下限，健康复制可能掩盖分路问题。' },
          { id: 'cache-metrics', title: '压测缓存并核对命中率', detail: '用不变数据压测公开列表和确认页，记录缓存和数据库的资源曲线。',
            why: '能比较负载，缺少发布版本和滞后刺激，旧读或超过 30 秒的公开数据可能仍被计作成功。' },
          { id: 'delay-and-load', title: '在峰值列表流量下制造从库延迟', detail: '让从库延迟越过 30 秒，覆盖缓存命中与未命中，检查确认版本、公开列表何时看到更新及主库负载。再恢复复制验证。',
            why: '同时验证写后立即读、公开读的新鲜度预算以及主库余量。超过 30 秒的数据和超限时的暂不可用都不能算作成功的列表响应。恢复复制后的对照能发现一直回主的实现。' },
        ],
      },
    ],
    reflection: '写清你排除了哪种解释、哪个读入口可以容忍旧数据，以及什么观测会让你撤回方案。',
    reference: '主库已提交第 24 版，绕过应用缓存仍读到从库第 23 版，因此先修确认入口。回执带提交版本，确认读按版本选从库，需要时使用为确认读预留的主库容量。公开列表保留分流，接近 30 秒时按剩余容量合并刷新，超限未刷新时标出暂不可用。若确认页返回早于回执的版本、成功且满足新鲜度的列表响应达不到每秒 4,000 次，或新增回主读取超过实测余量，方案未达标。',
    selfCheck: [
      { why: '有没有同时引用提交版本和主从差异，用现场证据排除「改缓存就够了」？', pages: [370, 372] },
      { why: '有没有把确认读的一致性要求和列表的 30 秒预算写成两个可观测条件？', pages: [289, 372] },
      { why: '有没有为高峰确认读保留回主容量，并同时核对每秒 4,000 次合规列表响应与主库实测余量？', pages: [290, 372] },
    ],
  },
  {
    id: 'lab-confirmation', chapter: '第 12 章 · 信息系统集成', title: '检验单的业务确认',
    brief: '两个教学系统模拟医院系统向实验室系统提交检验单。操作员在看到「已受理」后去核对，实验室队列里却偶尔查不到任务。允许重发时，还需要避免把同一张单建成两份任务。',
    observations: [
      {
        id: 'receipt', label: '送达回执', before: '网关在 0.2 秒返回', clue: '适配器已接收，实验室业务消费者当时暂停',
        after: '。旧界面马上显示「已受理」。', decisive: true, pages: [459, 461],
        why: '教材区分通信层确认与应用层确认。已发送适配器回执时业务消费者暂停，足以反驳用这项回执推断任务已受理。',
      },
      {
        id: 'later-stage', label: '后台对账', before: '恢复消费者后实验室能查到受理记录。此时', clue: '医院端仍未收到应用确认，报告也尚未生成',
        after: '。', decisive: true, pages: [460, 461],
        why: '图 12-13 有独立的受理确认和结果通道。回调缺失时，发送端只能判为未知；接收端可能已永久建立任务，且仍未产生结果。',
      },
      {
        id: 'format', label: '接口监控', before: '当天适配器的', clue: '消息格式校验耗时与前一周相当', after: '。',
        decisive: false, pages: [459, 461],
        why: '适配器校验格式是教材交换流程的一环。校验耗时稳定无法说明实验室业务规则是否接受该订单。',
      },
      {
        id: 'template', label: '发布记录', before: '报告系统刚上线了', clue: '打印模板的新页眉', after: '，受理消息格式未变。',
        decisive: false, pages: [460, 461],
        why: '教材流程中报告是后续业务结果。结果的打印样式无法决定此前的受理状态或重发时的身份。',
      },
      {
        id: 'identity', label: '重发追踪', before: '相同检验单被重发时，', clue: '业务单号保持不变，网关请求号每次变化',
        after: '。', decisive: true, pages: [461],
        why: '教材案例生成序号并随负载发送。本题中业务单号稳定，适合作为幂等身份；网关请求号只能区分每次传输。',
      },
      {
        id: 'service-rule', label: '操作约定', before: '操作员要求', clue: '2 秒内知道消息是否送达，受理可稍晚确认，一张单最多落地一份任务',
        after: '。', decisive: true, pages: [289, 460],
        why: '教材分开显示确认与结果，并用响应度量刻画需求。本题的 2 秒约束落在送达反馈，应用受理可以晚到，但重传不能增加任务。',
      },
    ],
    decisions: [
      {
        id: 'strategy', label: '架构策略', prompt: '医院端如何呈现状态，在不确定时怎样恢复？', answer: 'business-state', pages: [459, 460, 461],
        options: [
          { id: 'receipt-promotes', title: '送达时先显示已受理', detail: '使用适配器接收回执快速推进状态，报告查询发现异常后再回退到待受理。',
            why: '接收回执早于业务规则校验。有已送达但未受理的窗口，先推进再回退会给出错误的业务承诺。' },
          { id: 'wait-everything', title: '全程等待应用确认后反馈', detail: '由发送界面延长同步超时，超时后用新单号补发。',
            why: '受理可能晚于 2 秒，界面仍应给送达反馈。应用确认丢失时换新单号补发还可能生成第二份任务。' },
          { id: 'business-state', title: '分开送达、受理与结果', detail: '适配器回执只推进送达。受理结果按业务单号关联，超时后用原单号对账或重发，实验室持久化去重。',
            why: '超时显示「受理待确认」，收到明确拒绝才显示业务失败。以持久化业务单号唯一约束处理并发重复，并将去重记录和任务落地放进同一原子业务操作。' },
        ],
      },
      {
        id: 'test', label: '验证方式', prompt: '如何检测一次业务提交成功但确认没有送达？', answer: 'lost-confirmation', pages: [459, 461, 289],
        options: [
          { id: 'lost-confirmation', title: '已落地后丢弃业务确认，再重发原单', detail: '暂停消费者，检查 2 秒内的界面。让任务落地但丢失确认，并发重发后查任务数和状态。再验证不同单号可受理。',
            why: '它检验界面提前承诺、已落地后重试以及合法新单。再并发递交一张尚未受理的同号订单，可检出两个请求同时判断「不存在」然后各自创建任务。' },
          { id: 'no-delivery', title: '在消息送达之前中断连接', detail: '核对重传最终会显示送达与受理。',
            why: '可以覆盖一次传输失败，但第一次未落地，就无法证明已受理的任务不会被重建。' },
          { id: 'normal-load', title: '在正常链路下连续发送不同检验单', detail: '记录传输成功率、回执延迟与报告数量。',
            why: '可以测吞吐量和常规延迟，没有制造回执与业务结果分离的情形。' },
        ],
      },
    ],
    reflection: '写清每一种回执允许界面宣称的状态。同一业务单号已受理但确认失联时，请说明如何重试以及如何证明只落实一次。',
    reference: '适配器已接收时，界面及时显示送达。受理须由实验室业务逻辑确认，报告完成另有消息。业务确认超时，显示受理待确认并按原业务单号查状态或重发，明确收到拒绝才显示业务失败。实验室通过持久单号唯一约束，将去重与任务创建放在同一事务。首次任务已写入而回调丢失，多个并发重试只返回同一份任务，另一个单号仍能正常受理。',
    selfCheck: [
      { why: '有没有说明每个状态依据什么消息，并分别描述确认失联和业务拒绝？', pages: [459, 460, 461] },
      { why: '有没有用稳定的业务单号建立相关性，说明在哪里保证重发只落实一次？', pages: [461] },
      { why: '有没有压到并发重复提交的窗口，验证同一份任务，同时保留不同单号成功的对照？', pages: [289, 461] },
    ],
  },
  {
    id: 'safe-failover', chapter: '第 8、9 章 · 可用性与可靠性', title: '主备接管与双写风险',
    brief: '一家自习室的排班登记服务采用两台应用机和共享存储。备机收不到心跳准备接管时，仍有人能在旧主机上提交登记。团队需要在恢复时间和写入安全之间作出明确决策。',
    observations: [
      {
        id: 'hardware', label: '物料清单', before: '备机升级过内存，', clue: '内存容量比主机大一档', after: '，两台都已通过正常业务负载测试。',
        decisive: false, pages: [336],
        why: '容量影响备机可承载负载。两台都已通过容量检查，差异并不能解释谁有权写入或何时可以切换。',
      },
      {
        id: 'missed-pulse', label: '故障触发', before: '备机日志中，', clue: '专用心跳链路连续丢了 3 次信号', after: '，接管规则开始计时。',
        decisive: true, pages: [336],
        why: '教材的热备通过心跳发现故障。这个记录说明接管规则的触发来源，还需要用其他证据判断旧主是否仍有写入能力。',
      },
      {
        id: 'old-write', label: '业务追踪', before: '心跳丢失后，', clue: '一个接到旧主机的存量会话仍把登记写进了共享存储', after: '。',
        decisive: true, pages: [289, 336],
        why: '教材区分通信信道、进程和持久存储等受影响构件。此写入证明断心跳与主机宕机是不同事件，单改入口无法撤销旧主已存在的写通道。',
      },
      {
        id: 'storage-gate', label: '存储能力', before: '平台组验证共享存储可以', clue: '原子授予新的独占写入令牌，并拒绝旧令牌',
        after: '；接管后可读到原先已提交的记录。', decisive: true, pages: [289, 336],
        why: '教材提供共享存储热备和对故障源采取限制措施的设计基础。独占写令牌是题设的额外条件，让接管权能在真正写入的位置得到强制执行。',
      },
      {
        id: 'recovery-rule', label: '业务规则', before: '负责人规定，', clue: '主机宕机后 20 秒内恢复登记，写权不明转只读，满 60 秒须升级，禁止双写或丢失已确认登记',
        after: '。', decisive: true, pages: [289, 290],
        why: '教材区分正常和降级模式，并给出持续时间等响应度量。题设分别约束真实故障的恢复和状态不明时的安全退路。',
      },
      {
        id: 'schedule', label: '使用情况', before: '登记页面的', clue: '早晚高峰访客比例约为 4 比 6', after: '；本次演练负载在两台机器的可承载范围内。',
        decisive: false, pages: [290, 336],
        why: '负载分布可以帮助准备容量压测。本次决策应围绕接管时限和写入排他性，访问时段比例不能替代这些度量。',
      },
    ],
    decisions: [
      {
        id: 'strategy', label: '架构策略', prompt: '怎样解除旧主的写权限并守住恢复目标？', answer: 'exclusive-writer', pages: [289, 290, 336],
        options: [
          { id: 'timeout-switch', title: '延长心跳超时后切入口', detail: '连续丢失更多心跳才切走服务入口，备机沿用现有共享存储权限。',
            why: '延长超时能减少短抖动导致的接管。持续链路中断时旧主仍可写，延长还可能超过真实宕机后的恢复预算。' },
          { id: 'exclusive-writer', title: '拿到独占写权后再接管', detail: '只有共享存储原子撤销旧写权并授予新写权后才开放备机登记。写权无法确认时转只读并告警。',
            why: '存储拒绝旧令牌，覆盖仍连着旧主的会话。写权不明时只读，当降级达到 60 秒仍未恢复就升级处置，期间仍禁止双写。' },
          { id: 'two-writers', title: '主备并行登记后对账', detail: '先开放备机，保留旧主写入。待两机重新联通，按登记时间合并结果。',
            why: '对账也许能缓解某些冲突，但两个写入者已经违反题设。按时间合并还有可能丢弃已经向用户确认的记录。' },
        ],
      },
      {
        id: 'test', label: '验证方式', prompt: '哪组演练可以验证排他写入和恢复时限？', answer: 'partition-and-crash', pages: [289, 290, 336],
        options: [
          { id: 'partition-and-crash', title: '断心跳与主机宕机分别演练', detail: '保持旧主运行并发出迟到旧写，查接管后已确认记录。另测真实宕机到恢复写入的时长，以及写权不明时的只读与升级。',
            why: '旧令牌实际到达存储才能检出双写。真实宕机计时到首条新登记确认，须在 20 秒内。让写权不明持续 60 秒，核对处置升级，再恢复写权并核对历史已确认登记。' },
          { id: 'clean-cut', title: '只做关闭旧进程的切换', detail: '验证新入口和健康探针恢复时间，并读取几条历史排班。',
            why: '旧进程已关闭，无法暴露它还在写时的竞争。探针成功也无法证明恢复了真实业务提交。' },
          { id: 'probe-count', title: '只断心跳并比对两台的主备标识', detail: '查看仪表盘何时改为一主一备，最后查看告警是否消失。',
            why: '角色显示一致仍可能有残留会话或迟到请求。它也无法量化真实宕机后的业务恢复。' },
        ],
      },
    ],
    reflection: '说明心跳丢失能证明什么、谁真正撤销旧主写权限，以及怎样证实恢复时间和登记完整性。',
    reference: '三次心跳丢失说明监控链路失联，存量会话写入证明旧主仍能影响存储。备机要等存储撤销旧写权并原子授予新令牌才开放写入。写权不明转只读，满 60 秒未恢复须升级。真实宕机到首条新登记确认不得超过 20 秒。接管后核对所有已确认记录仍完整，并让旧主会话延迟提交，确认存储拒绝旧令牌且原有记录未被改写。',
    selfCheck: [
      { why: '有没有结合心跳和存量会话写入，说明为什么角色检查无法证明存储只有一个写入者？', pages: [289, 336] },
      { why: '有没有说明切换写权的原子边界及无法确认写权时的降级和告警？', pages: [289, 290, 336] },
      { why: '有没有写出两个演练、旧写拒绝、真实恢复时间和已确认登记的保留条件？', pages: [289, 290, 336] },
    ],
  },
]

export function canSubmitWorkshop(current: WorkshopCase, draft: WorkshopDraft) {
  return Boolean(draft.reasoning.trim())
    && current.decisions.every(decision => decision.options.some(option => option.id === draft.choices[decision.id]))
}

export function scoreWorkshop(current: WorkshopCase, draft: WorkshopDraft) {
  const observations = current.observations.map(observation => {
    const marked = draft.marked.includes(observation.id)
    return { ...observation, marked, points: marked ? (observation.decisive ? 1 : -1) : 0 }
  })
  const evidenceLimit = observations.filter(item => item.decisive).length
  const evidenceScore = Math.max(0, observations.reduce((total, item) => total + item.points, 0))
  const decisions = current.decisions.map(decision => ({
    ...decision,
    selected: decision.options.find(option => option.id === draft.choices[decision.id]),
    expected: decision.options.find(option => option.id === decision.answer)!,
    points: draft.choices[decision.id] === decision.answer ? 2 : 0,
  }))
  return {
    observations, decisions, evidenceScore, evidenceLimit,
    total: evidenceScore + decisions.reduce((total, item) => total + item.points, 0),
    limit: evidenceLimit + decisions.length * 2,
  }
}
