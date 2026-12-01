import type { ChapterLesson } from './types.ts'

export const chapter13: ChapterLesson = {
  chapter: 13,
  lead: '订单规则、页面和数据库各放在哪里？以 PetShop 的版本演进和电子小票为线索，检查表现、业务、数据访问及物联网各层的职责，并识别分层带来的成本。',
  sections: [
    { section: '13.1', explanation: '分层把系统组织成职责不同的层：每层为上层提供服务，也使用下层服务。封闭层约束相邻层交互，但大量只转发的层可能形成污水池；层数和部署方式应结合复杂度与性能衡量。', application: '自拟：商店页面调用订单规则，再通过数据访问接口保存；测量仅透传的调用，避免机械增加没有职责的层。', pages: [466, 467] },
    { section: '13.2', explanation: '表现层负责呈现、接收输入和组织界面交互；不同用户界面可共享业务模型，但不应把业务规则复制进每个界面。', application: '自拟：Web 与桌面端都可显示商品，折扣是否合法由共同的业务规则判断。', pages: [468] },
    { section: '13.2.1', explanation: 'MVC 将输入协调、业务模型和视图分开；MVP 由 Presenter 协调视图和模型；MVVM 通过 ViewModel 与数据绑定连接视图和模型。绑定降低手工同步工作，也可能增加问题定位难度。', application: '自拟：频繁变化的库存显示可评估 MVVM 绑定；仍需测试状态更新来源与界面反馈。', pages: [468, 469, 470] },
    { section: '13.2.2', explanation: '教材介绍用 XML 描述控件类型、位置、层次和事件，再由不同解析器生成 Web 或 Windows 界面。共同描述不意味着不同平台的行为与体验自动一致。', application: '自拟：同一订单表单配置分别由两个渲染器处理，并检查各端按钮行为与可访问性。', pages: [470, 471] },
    { section: '13.2.3', explanation: 'UIP 将界面导航、任务状态与具体窗体分开，以便跨视图协调和恢复任务。把状态藏在单个窗体会使跨平台复用和中断后继续变难。', application: '自拟：购物结账中断后恢复已填地址和步骤，而不是从一个已销毁的窗体读取状态。', pages: [471, 472] },
    { section: '13.2.4', explanation: '动态界面方案将 XML 配置、动态生成和用户定制分开：配置定义初始界面，生成模块读取元数据与数据，定制在运行时调整界面并保存结果。', application: '自拟：管理人员按角色调整工具栏；校验配置和权限，避免可配置界面越权暴露操作。', pages: [473] },
    { section: '13.3', explanation: '中间层承载业务组件、流程协调与实体规则，是表现层和数据访问层之间表达业务行为的地方，而不应只是无条件转发。', application: '自拟：订单服务检查库存和下单条件，再调用数据访问组件保存结果。', pages: [473, 474] },
    { section: '13.3.1', explanation: '业务逻辑组件以接口定义服务，以实现类完成业务操作；实现可依赖多个 DAO 接口。调用方依赖契约而不是固定实现，有利于隔离变化。', application: '自拟：订单组件同时读取商品与库存，通过接口注入访问实现；测试不同数据源时检查行为仍一致。', pages: [473, 474] },
    { section: '13.3.2', explanation: '业务工作流组织多个业务活动的执行次序与条件，适合有明确步骤或审批流的过程；组件负责具体活动，流程负责协调，不能混为页面跳转。', application: '自拟：退货先检查资格，再审核和退款；审批不通过时流程结束并给出原因。', pages: [474, 475] },
    { section: '13.3.3', explanation: '业务实体表达业务中的对象和状态，实体关系与行为帮助系统保持业务含义；不能仅依据页面字段草率假定对象间关系。', application: '自拟：订单包含订单项，价格以订单提交时的约定为准；需向业务方确认商品后续改价对历史订单的影响。', pages: [475, 476, 477] },
    { section: '13.3.4', explanation: '教材的 Domain Model、Service、Control 分别表达领域状态、业务服务及服务协调：服务依据规则读取或改变模型，控制器根据状态和参数组织服务顺序。', application: '自拟：订单状态限制取消服务是否可执行，控制器决定取消后是否发起退款流程。', pages: [478, 479] },
    { section: '13.4', explanation: '数据访问层封装存取细节，向业务层提供稳定接口；具体访问方式、事务和连接管理仍要依据数据源和一致性要求选择。', application: '自拟：商品业务调用商品仓储接口，而 SQL 和连接释放由数据访问实现负责。', pages: [479] },
    { section: '13.4.1', explanation: '教材比较在线访问、DAO、DTO、离线数据和对象关系映射五种模式。在线访问持续通过连接交互；DAO 隔离数据源操作，DTO 聚合跨边界数据，离线数据使操作脱离持续连接，ORM 则映射对象与关系数据。它们解决的问题不同，可配合使用。', application: '自拟：一次返回客户资料时用 DTO 传所需字段，服务端用 DAO 查询，避免多次远程取单个字段。', pages: [479, 480, 481] },
    {
      section: '13.4.2',
      explanation: '工厂模式把数据访问对象的创建集中到一处，调用方通过 DataAccess 接口使用具体实现。切换数据库时，查询语义、事务及数据类型仍须满足调用方的契约。',
      application: '以同一组商品查询和订单回滚用例检查 SQL Server、Oracle 或 OLE DB 实现，同时核对连接实际打开的是预期数据库。',
      pages: [481, 482, 483],
      workedExample: {
        title: '跟读 C# 数据访问工厂的四条分支',
        pages: [481, 482, 483],
        steps: [
          '教材把数据库类型和连接串放在 PersistenceProperty 中。有参调用使用传入配置，无参调用把预设的默认配置传给同一个工厂方法。输出是实现 DataAccess 的对象，调用方之后才打开连接。',
          '按原书分支，MSSQLServer → MSSqlDataAccess，Oracle → OracleDataAccess，OleDBSupported → OleDbDataAccess。其余枚举值走 default 分支，创建 MSSqlDataAccess，连接串仍来自输入配置。',
          '给工厂一个未匹配的枚举值和 Oracle 连接串，原书仍选择 SQL Server 实现。随后打开连接可能报错；若连接串碰巧可用，也必须核对实际目标。选中实现与连上预期数据库是两个结果。',
          '下方为 C# 教学改写，接口和三个实现沿用教材角色。缺少配置或连接串时显式报错；未知类型默认拒绝，只有显式启用兼容回退才走原书的 default 路径。验证时分别检查三个已知类型、未知类型两种模式，以及无参路径能否使用预设配置。',
        ],
        code: `// 先注入启动配置，Create() 使用它，Create(settings) 使用显式配置。
sealed class DataAccessFactory(PersistenceProperty? defaultSettings)
{
    public DataAccess Create(PersistenceProperty? settings = null,
                             bool allowLegacyFallback = false)
    {
        var p = settings ?? defaultSettings
            ?? throw new InvalidOperationException("Missing database settings");
        var connection = p.ConnectionString;
        if (string.IsNullOrWhiteSpace(connection))
            throw new ArgumentException("Missing connection string");

        return p.DatabaseType switch
        {
            DatabaseType.MSSQLServer    => new MSSqlDataAccess(connection),
            DatabaseType.Oracle        => new OracleDataAccess(connection),
            DatabaseType.OleDBSupported => new OleDbDataAccess(connection),
            _ when allowLegacyFallback => new MSSqlDataAccess(connection),
            _ => throw new ArgumentException("Unsupported database type"),
        };
    }
}`,
      },
    },
    { section: '13.4.3', explanation: 'ORM 将对象和关系数据映射，Hibernate 使用映射与数据库配置提供持久化；CMP 则讨论容器管理的持久化。映射可减少重复代码，仍需关注查询、事务和性能。', application: '自拟：订单及订单项映射到关系表后，检查批量查询是否产生过多数据库访问，并验证事务边界。', pages: [484, 485] },
    { section: '13.4.4', explanation: 'XML Schema 定义 XML 元素、属性、数据类型和结构约束，并可使用命名空间和类型复用。格式验证可检查结构，但不能单独证明跨系统业务语义正确。', application: '自拟：用 Schema 检查订单号必填及金额类型，再由业务规则判断金额与订单明细是否一致。', pages: [485] },
    {
      section: '13.4.5',
      explanation: '事务把需要共同完成的操作组织在一起。ACID 关注原子性、一致性、隔离性和持久性。JDBC 本地事务由连接划定边界，JTA 可以由事务管理器协调已登记资源，容器管理事务是教材提到的另一种管理方式。',
      application: '向档案的第二次写入注入故障，用独立连接读取三处记录，再用首步误走自动提交连接的反例确认测试能发现部分提交。',
      pages: [486, 487, 488],
      workedExample: {
        title: '第二步失败后，首步到底有没有回滚？',
        pages: [486, 487, 488],
        steps: [
          '教材的 JDBC 与 JTA 示例都按档案编号依次删除主记录、正文和附件记录，正常完成时返回 1，异常处理尝试回滚，处理完返回 −1。JDBC 包装器必须把三个写入送到关闭了自动提交的同一连接。JTA 原例先取连接再调用 begin，须核实该连接的实际登记行为。',
          '下方流程为教学改写。输入是已存在的档案编号，三个写入依次更新标题、正文和附件索引。每步用绑定参数，并检查预期的更新结果。正常提交后，用独立连接读回三处新值。',
          '让正文步骤抛错时，附件步骤跳过。若回滚确认完成，三处均保留旧值。若第一步改用未登记的自动提交连接，标题已提交，即使后续 rollback 调用成功也会留下标题新值与正文、附件旧值。',
          '本地示例独占一个连接，并在结束时关闭。JTA 示例用于允许 Bean 管理事务的环境，begin 后从受管数据源取句柄；两个独立数据库要由协调器共同提交时，核对支持 XA、实际登记与恢复。仅凭 begin 返回无法证明写入参与了事务。',
          '若提交或回滚的结果无法确认，保留故障信息并核对事务管理器与数据库的最终状态。复用池连接时，只归还已复位且状态可确认的连接。',
        ],
        code: `JDBC 本地事务（Java 风格伪代码）
with c = openDedicatedConnection():
    c.setAutoCommit(false)
    beforeCommit(c.rollback, work = {
        updateTitle(c, id)
        updateBody(c, id)           // 在此注入异常
        updateAttachmentIndex(c, id)
    })
    c.commit()

JTA 协调事务（Java 风格伪代码）
tx.begin()
beforeCommit(tx.rollback, work = {
    with a = managedA.getConnection(), b = managedB.getConnection():
        updateTitle(a, id)
        updateBody(b, id)           // 在此注入异常
        updateAttachmentIndex(a, id)
})
tx.commit()

beforeCommit(rollback, work):
    work 抛错时执行 rollback 并向上报告原错误
    rollback 也抛错时，保留两个错误并报告结果待确认`,
      },
    },
    { section: '13.4.6', explanation: '连接池复用数据库连接以减少反复建立与关闭的开销，并需规定获取、归还和容量策略。并发使用和连接状态必须由实现安全管理，不能让多个请求无控制地共享同一连接。', application: '自拟：负载高峰时监测池等待与连接占用，检查异常路径是否归还连接，再确定容量。', pages: [488] },
    { section: '13.5', explanation: '数据架构规划联系业务对象、关系数据库和交换文档；模型需要为项目生命周期和预期变化服务，而非仅压低初期建表成本。', application: '自拟：先确认订单、客户和商品的关系，再设计表、交换格式与查询约束。', pages: [488, 489] },
    { section: '13.5.1', explanation: '类与关系的识别会影响数据库模型。复杂业务通常存在不止一种模型，需比较对象关系、约束、维护费用与变化，而非假设有唯一通用表结构。', application: '自拟：确认一个订单是否可有多个收货地址，再决定订单与地址的关联和历史记录方式。', pages: [488, 489] },
    { section: '13.5.2', explanation: '数据中心 XML 结构较规则，文档中心 XML 常有混合内容且顺序重要。原文档保存与数据库存储在内部查询、并发、一致性和原样保存方面有不同取舍。', application: '自拟：订单交换数据需要按字段检索可考虑数据库；合同原文需核对顺序和原样归档要求。', pages: [489, 490] },
    { section: '13.6', explanation: '教材将物联网划为感知层、网络层和应用层：分别负责获取物理信息、传输及处理信息、结合行业提供服务。各层划分用于分析职责，具体系统的部署不必完全重合。', application: '自拟：温度传感器采集数据，经网络上传，冷链应用判断是否告警；逐段检查采集和传输故障。', pages: [490, 491] },
    { section: '13.7', explanation: 'PetShop 展示业务和数据访问层的演进，电子小票展示感知、网络和应用之间的数据流；两种分层针对的问题不同。', application: '自拟：分别画小票设备到云端的数据流和云端应用内部的业务/持久化依赖。', pages: [491, 495] },
    { section: '13.7.1', explanation: 'PetShop 2.0 没有明显独立的数据访问层；3.0 将其分出，用接口、工厂及 Oracle、SQL Server 实现隔离具体数据访问；4.0 延续核心结构并引入缓存和异步处理。', application: '自拟：切换数据库时保留 IDAL 契约，针对具体实现重跑业务、事务及查询测试，而不是只检查编译。', pages: [491, 492, 493, 494] },
    { section: '13.7.2', explanation: '电子小票案例由智能硬件采集收银机待打印小票，经 Wi-Fi/GPRS 上传云平台；基础服务负责数据处理和管理，应用面向顾客提供小票与积分，面向商家提供经营数据服务。', application: '自拟：小票未送达时分别检查设备采集、网络传输、云端保存和推送，避免把所有故障归因于界面。', pages: [495, 496] },
  ],
  diagrams: [
    { title: 'PetShop：从页面到不同数据库实现', question: '依据图 13-17 和文字，点击节点追踪职责；这是简化的依赖关系而非全部模块。', nodes: [
      { id: 'ui', label: 'Web Forms', x: 1, y: 0, detail: '表示层处理用户界面；教材的 PetShop 是 B/S 示例。', page: 491 },
      { id: 'bll', label: '业务逻辑 BLL', x: 1, y: 1, detail: '业务组件承载业务逻辑，并通过数据访问接口调用持久化。', page: 494 },
      { id: 'factory', label: 'DAL 工厂', x: 0, y: 2, detail: '工厂负责创建数据访问实现，业务方不必直接创建具体数据库实现。', page: 492 },
      { id: 'idal', label: 'DAL 接口', x: 1, y: 2, detail: '抽象数据访问契约；接口不变仍需验证各实现的语义和事务。', page: 492 },
      { id: 'model', label: '业务实体 Model', x: 2, y: 2, detail: '模型包含数据实体对象，供相关层交换和使用。', page: 492 },
      { id: 'oracle', label: 'Oracle DAL', x: 0, y: 3, detail: '针对 Oracle 实现数据访问接口和具体数据库操作。', page: 492 },
      { id: 'sql', label: 'SQL Server DAL', x: 2, y: 3, detail: '针对 SQL Server 实现同一访问抽象；具体 SQL 可不同。', page: 492 },
    ], links: [
      { from: 'ui', to: 'bll', relation: '调用业务处理' }, { from: 'bll', to: 'idal', relation: '依赖数据访问契约' }, { from: 'bll', to: 'factory', relation: '取得访问对象' },
      { from: 'bll', to: 'model', relation: '使用业务实体' }, { from: 'factory', to: 'oracle', relation: '可创建实现' }, { from: 'factory', to: 'sql', relation: '可创建实现' },
      { from: 'oracle', to: 'idal', relation: '实现接口' }, { from: 'sql', to: 'idal', relation: '实现接口' },
    ] },
    { title: '电子小票：从收银机到顾客与商家', question: '根据图 13-22 点击各节点，定位一张小票沿三个物联网层次的路径。', nodes: [
      { id: 'pos', label: '商家收银机', x: 1, y: 0, detail: '产生待打印的小票，教材案例以智能硬件采集，不要求改变原收银系统。', page: 495 },
      { id: 'device', label: '小票智能硬件', x: 1, y: 1, detail: '感知层采集小票信息，经 Wi-Fi/GPRS 传输。', page: 495 },
      { id: 'platform', label: '云平台基础服务', x: 1, y: 2, detail: '网络层支持传输、处理、存储及设备、商家、会员和商品管理。', page: 495 },
      { id: 'receipt', label: '顾客小票服务', x: 0, y: 3, detail: '应用层提供实时推送、历史小票和积分查询。', page: 495 },
      { id: 'analytics', label: '商家数据服务', x: 2, y: 3, detail: '应用层提供经营数据管理、推荐与区域畅销品排名。', page: 495 },
    ], links: [
      { from: 'pos', to: 'device', relation: '产生待打印小票供采集' }, { from: 'device', to: 'platform', relation: '通过无线网络上传' },
      { from: 'platform', to: 'receipt', relation: '提供数据支撑' }, { from: 'platform', to: 'analytics', relation: '提供数据支撑' },
    ] },
  ],
  tables: [
    { title: '界面模式的分工', columns: ['模式', '组织方式', '实施时检查'], rows: [
      { cells: ['MVC', '控制器协调输入、模型和视图', '业务规则是否散落在视图'], page: 468 },
      { cells: ['MVP', 'Presenter 协调视图与模型', '视图接口和 Presenter 职责'], page: 469 },
      { cells: ['MVVM', 'ViewModel 和绑定协调视图状态与模型', '绑定触发来源和状态同步'], page: 470 },
    ] },
    { title: '数据访问机制不等于同一种职责', columns: ['机制', '主要作用', '不能自动保证'], rows: [
      { cells: ['DAO', '封装数据源访问', '不同数据库语义完全一致'], page: 479 },
      { cells: ['DTO', '聚合跨边界传输的数据', '代替业务规则与数据源访问'], page: 480 },
      { cells: ['工厂', '选择和创建实现', '接口本身的行为正确'], page: 481 },
      { cells: ['ORM', '映射对象和关系数据', '查询性能与事务边界无需核查'], page: 484 },
    ] },
    { title: 'PetShop 的版本演进', columns: ['版本', '书中描述', '设计判断'], rows: [
      { cells: ['2.0', '没有明显独立数据访问层', '业务与数据访问职责混杂，替换数据库可能牵动业务'], page: 492 },
      { cells: ['3.0', '分出数据访问层、接口与工厂', '具体实现可隔离，但仍需验证契约'], page: 492 },
      { cells: ['4.0', '延续核心结构，引入缓存与异步处理', '衡量缓存一致性与异步完成语义'], page: 492 },
    ] },
    { title: 'JDBC 本地与 JTA 协调事务（按 §13.4.5 对照）', columns: ['核对项', 'JDBC 本地事务', 'JTA 协调事务'], rows: [
      { cells: ['事务覆盖范围', '三个写入共用同一连接上的本地事务，适合一个数据库事务足以覆盖的操作。', '同一事务上下文可以协调多个已登记资源。两个独立数据库需有可协调的 XA 资源和恢复配置。'], page: 487 },
      { cells: ['开始与提交', '关闭该连接的自动提交，三个写入成功后由该连接 commit。', '由 UserTransaction.begin 建立上下文，使用已登记资源执行写入，再由 UserTransaction.commit 请求协调提交。'], page: 487 },
      { cells: ['第二步失败', '第三步跳过，对同一连接 rollback；确认成功后独立读回，三处仍为旧值。', '第三步跳过，由 UserTransaction.rollback 回滚已登记资源；确认成功后从两边独立读回旧值。'], page: 487 },
      { cells: ['回滚遗漏的反例', '首步误用另一条自动提交连接，第一条写入已生效，随后回滚主连接会保留部分结果。', '一个 DAO 绕开受管数据源改用自动提交连接，或写入普通外部 HTTP 服务，协调器回滚无法撤销该写入。'], page: 486 },
      { cells: ['验证证据', '确认写入使用同一个事务和连接，注入第二步异常，再用独立连接核对三处持久数据。', '核对每个资源实际登记到同一事务的记录，注入异常，从两个资源独立读回；另用未登记路径检验能否发现部分提交。'], page: 487 },
      { cells: ['结束状态与异常', '正常提交后确认三处新值。若连接异常导致提交或回滚结果未知，核对持久状态后再决定重试。', '正常提交后确认两个资源的结果。若协调器报告提交或回滚结果未知，结合恢复记录和各资源最终状态判断。'], page: 488 },
    ] },
  ],
  lab: { title: '按变化选择责任边界', scenarios: [
    { name: '数据库替换', situation: 'PetShop 教学变体：业务规则和 IDAL 语义不变，但要支持另一数据库。优先改哪里？', pages: [492, 494], options: [
      { label: '数据访问实现与工厂配置', best: true, feedback: '提供符合接口的新实现，再用业务、事务和查询测试验证等价行为。' },
      { label: '把所有 SQL 加入页面', best: false, feedback: '页面会依赖数据库细节，破坏职责隔离。' },
      { label: '删除数据访问接口', best: false, feedback: '这会让业务层直接依赖具体实现，增加变化传播。' },
    ] },
    { name: '新增结账界面', situation: '教学变体：订单规则不变，新增另一种终端界面。先关注哪项？', pages: [468, 471], options: [
      { label: '复制全部订单规则到终端', best: false, feedback: '多份业务规则可能逐渐不一致。' },
      { label: '复用业务服务并实现终端视图和交互', best: true, feedback: '将表示和业务分开，并验证终端对服务输入和反馈的处理。' },
      { label: '让终端直接修改数据库表', best: false, feedback: '绕过业务层后，订单约束可能无法统一执行。' },
    ] },
    { name: '订单与库存需共同提交', situation: '教学变体：订单和库存位于同一支持事务的数据库，任一步失败均不可留下部分结果。', pages: [486], options: [
      { label: '每条 SQL 独立自动提交', best: false, feedback: '第二步失败时第一步可能已经提交。' },
      { label: '只在页面显示成功', best: false, feedback: '页面提示不能使多项数据库操作原子执行。' },
      { label: '在同一事务提交或回滚', best: true, feedback: '把相关操作纳入事务并测试中途失败；外部支付仍需另行设计。' },
    ] },
  ] },
  questions: [
    { stem: '层次架构的核心责任关系是什么？', answer: 2, pages: [466, 467], options: [
      { text: '所有层必须是独立进程', why: '逻辑分层不必然要求独立进程。' }, { text: '每层都直接访问所有其他层', why: '封闭层通常约束相邻层之间的交互。' }, { text: '每层为上层服务并使用下层服务', why: '正确：通过职责分离和层间接口组织系统。' }, { text: '系统必须恰好分成四层', why: '教材指出层数取决于应用。' },
    ] },
    { stem: 'MVVM 中视图与模型的交互如何组织？', answer: 0, pages: [470], options: [
      { text: '通过 ViewModel 和数据绑定协调', why: '正确：ViewModel 承担视图状态与模型间的转换和同步。' }, { text: '视图必须直接执行 SQL', why: '数据库访问不是 MVVM 的界面协调机制。' }, { text: '模型通过硬编码操作所有控件', why: '这会破坏视图和模型的分离。' }, { text: '完全不处理状态变化', why: '状态同步正是其重要问题。' },
    ] },
    { stem: 'DTO 与 DAO 的分工是什么？', answer: 3, pages: [479, 480], options: [
      { text: 'DTO 创建数据库连接，DAO 画页面', why: '这不是它们的主要职责。' }, { text: '两者都专门定义界面布局', why: '二者分别处理传输和数据访问。' }, { text: 'DAO 承载全部网络界面交互', why: 'DAO 封装的是数据源访问。' }, { text: 'DTO 聚合传输数据，DAO 封装数据访问', why: '正确：二者可配合，但不能相互替代。' },
    ] },
    { stem: 'PetShop 3.0 相比 2.0 的主要分层变化是什么？', answer: 1, pages: [492], options: [
      { text: '删除业务逻辑', why: '业务逻辑层仍然存在。' }, { text: '将数据访问逻辑独立为一层', why: '正确：并用接口和工厂组织不同实现。' }, { text: '将数据库完全移到浏览器', why: '教材架构没有这样描述。' }, { text: '不再使用任何数据库', why: '图中仍有 Oracle 与 SQL Server 的数据访问实现。' },
    ] },
    { stem: '数据库事务中的原子性最直接要求什么？', answer: 0, pages: [486], options: [
      { text: '事务中的操作作为整体提交或回滚', why: '正确：失败不能留下部分提交。' }, { text: '所有事务均无需隔离', why: '隔离是另一个 ACID 属性，具体级别须验证。' }, { text: '每条 SQL 永远独立提交', why: '多步业务可能需要作为一个事务。' }, { text: '所有外部 API 自动加入本地事务', why: '本地数据库事务不能自动覆盖外部系统。' },
    ] },
    { stem: '电子小票案例的感知层主要做什么？', answer: 2, pages: [495], options: [
      { text: '直接生成区域畅销品排名', why: '排名属于应用层的数据服务。' }, { text: '只负责顾客历史查询界面', why: '历史查询属于小票应用服务。' }, { text: '采集收银机待打印的小票信息', why: '正确：智能硬件采集并经无线网络上传。' }, { text: '决定所有商家采购战略', why: '这不是案例中感知层的职责。' },
    ] },
    { stem: '关于连接池，哪项判断最恰当？', answer: 1, pages: [488], options: [
      { text: '池越大就一定越快', why: '过多连接可能增加数据库压力，需实际测量。' }, { text: '复用连接可减少建立开销，但要管理容量与归还', why: '正确：异常路径和并发安全也需验证。' }, { text: '获取连接后永不归还', why: '这会耗尽池中连接。' }, { text: '连接池自动保证所有业务规则', why: '业务规则和事务正确性还需独立设计。' },
    ] },
    { stem: '架构师两难 · 数据库切换。部分旧门店配置了已知的历史类型值，实际使用指定的 SQL Server；新门店准备切到 Oracle，误连任何库都不可接受。如何延续旧门店运行，又能发现新配置错误？', answer: 2, pages: [481, 482, 483], options: [
      { text: '保留全局 SQL Server 回退，为每个门店增加连接存活检查。', why: '兼容成本低，但连接能打开只能证明目标可达。Oracle 类型输错时仍可能连到错误的 SQL Server。' },
      { text: '忽略数据库类型，启动时依次尝试三个驱动，采用第一个能打开连接的实现。', why: '减少旧配置转换工作，但驱动试探对可达性有用，无法证明连到了指定门店和数据库。' },
      { text: '显式映射已核实的历史值及目标；拒绝其余未知类型，并对每个实现校验目标库和业务契约。', why: '连接前校验本店允许的提供者与目标配置，拒绝未知组合。通过受控连接核对库身份后再执行业务，用相同查询和回滚用例检查实现的契约。' },
      { text: '直接切换全部门店为严格枚举校验，先允许旧配置的门店等待人工修复。', why: '能及早拦住未知类型，但已知旧配置的门店也会中断，违反题设的兼容要求。' },
    ] },
    { stem: '架构师两难 · 档案写入。标题及附件索引留在 A 库，正文移到 B 库。两库支持 XA，允许等待故障恢复；要求事务正常提交后三处均为新值，第二步明确失败且回滚完成后三处仍为旧值。哪个方案同时给出事务边界和可检验的证据？', answer: 1, pages: [486, 487, 488], options: [
      { text: '两个 JDBC 连接各关闭自动提交，按固定顺序提交；任一连接报错就回滚两个。', why: '普通写入失败时两边或许都还可回滚。但第一库已提交后，第二库提交失败，仍会留下部分结果。' },
      { text: '由 JTA 协调两个受管资源，核对实际登记；检查正常提交、第二步失败和协调器恢复后的独立读回。', why: '作用域覆盖两个已登记资源。分别确认写入、异常和恢复时的持久结果，可发现取得了事务对象却有连接实际未登记的问题。' },
      { text: '启动 JTA，在 A 库用受管连接；B 库保留自动提交，失败时依赖整个方法抛异常。', why: '改造范围较小，但向调用方抛错只报告失败。已在事务外提交的 B 库写入仍可能保留。' },
      { text: '让 A 库在本地事务写入状态与待处理消息，异步更新 B 库，对失败执行补偿。', why: '可以重试并降低同步耦合，但 A 库提交后 B 库可能仍是旧值。本题要求同一事务的提交结果，补偿所提供的最终一致性需另外约定。' },
    ] },
  ],
  caseStudy: { title: 'PetShop 扩展教学练习', situation: '基于教材 PetShop 3.0/4.0 的分层，自拟商店要新增终端、支持另一数据库，并评估订单异步提交。假设均为练习条件。', tasks: [
    { ask: '新增终端时怎样安排界面与业务规则？', model: '终端实现视图、输入和反馈，复用业务服务及实体；检查输入校验与服务契约，避免把折扣或订单规则复制到每个界面。', pages: [468, 492] },
    { ask: '数据库更换时哪些部分应变化，如何验证？', model: '通过工厂提供新的 IDAL 实现，保留业务层依赖的接口；对查询结果、事务回滚、类型和并发行为做跨实现验证。接口相同不等于语义相同。', pages: [492, 494] },
    { ask: '将订单写入改为异步后，用户何时可以认为订单完成？', model: '教材提到同步和异步订单策略及消息队列，但没有规定本练习的完成语义。应先约定接收、处理成功和失败反馈状态，验证消息处理和用户查询，再据此决定何时显示完成。', pages: [494] },
  ] },
  cards: [
    { term: '封闭层', recall: '分层接口约束带来什么代价？', answer: '相邻层交互使职责边界清晰；若多层只透传，增加调用和维护成本，应测量并评估。', page: 467 },
    { term: 'MVC', recall: '控制器和视图有何不同？', answer: '控制器协调输入、模型与视图；视图呈现状态并接收输入，不承担实际业务处理。', page: 468 },
    { term: 'UIP', recall: '为何将导航和状态移出窗体？', answer: '便于复用任务控制并恢复中断状态；仍需定义状态保存及恢复行为。', page: 471 },
    { term: 'DAO 和 DTO', recall: '哪个封装访问，哪个跨边界传值？', answer: 'DAO 封装数据访问；DTO 传输数据且通常不含具体业务逻辑。', page: 480 },
    { term: '数据访问工厂', recall: '工厂能否单独保证数据库可替换？', answer: '不能。工厂负责创建，接口语义、事务和查询结果仍需验证。', page: 481 },
    { term: 'ORM', recall: '对象映射后为何还需关注数据库？', answer: '映射减少重复持久化代码，但查询次数、事务与实际数据库行为仍会影响正确性和性能。', page: 484 },
    { term: 'XML Schema', recall: '结构校验能否证明业务正确？', answer: '不能。Schema 验证类型与结构，业务含义和跨字段规则仍须另行检查。', page: 485 },
    { term: 'PetShop 版本', recall: '2.0 到 3.0 数据访问发生什么变化？', answer: '3.0 将数据访问单独分层并使用接口、工厂与不同数据库实现。', page: 492 },
    { term: '电子小票三层', recall: '采集、传输和顾客查询分别在哪里？', answer: '采集属感知层，传输处理属网络层，顾客查询属应用层。', page: 495 },
  ],
}
