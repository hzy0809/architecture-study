export type TacticId = 'split' | 'cache' | 'queue' | 'shard' | 'guard' | 'regions'
export type FaultId = 'single' | 'avalanche' | 'penetration' | 'lag' | 'partition'
export type EvolutionConfig = { load: number; tactics: TacticId[]; faults: FaultId[] }
export type EvolutionSecond = {
  second: number
  arrivals: number
  completed: number
  completedReads: number
  committedWrites: number
  rejected: number
  failed: number
  queueAdmitted: number
  pendingWrites: number
  breakerState: string
}

const windowSeconds = 10
const failoverSeconds = 2
const queueCapacity = 8_000
const queueDrainPerSecond = 3_600
const maxLoad = 1_000_000
const baseAppCapacity = 3_000
const splitAppCapacity = 12_000
const basePrimaryCapacity = 1_600
const splitPrimaryCapacity = 2_200
const replicaCapacity = 5_200
const shardCount = 4
const bothRegionsCapacity = 1.6
const guardBudgetPercent = 90
const normalLocalHitPercent = 50
const normalRemoteHitPercent = 60
const avalancheLocalHitPercent = 2
const avalancheRemoteHitPercent = 6
const missingReadPercent = 35
const laggedReadPercent = 60
const crossRegionWriteMs = 35
const breakerSlowMs = 25
const breakerConsecutiveSlowSeconds = 2
const breakerOpenSeconds = 2
const breakerProbePercent = 10

export const modelAssumptions = [
  `观察 ${windowSeconds} 秒，输入是全窗平均每秒请求数。全窗 70% 读、30% 写，读均匀到达，前 ${failoverSeconds} 秒到达全窗 40% 的写。`,
  `单机的应用预算为 ${baseAppCapacity} 请求/秒，主库预算为 ${basePrimaryCapacity} 次访问/秒。拆分后分别为 ${splitAppCapacity} 请求/秒、${splitPrimaryCapacity} 次访问/秒，另配 ${replicaCapacity} 次读/秒的异步读副本。分片假设 ${shardCount} 个分片均匀分担数据访问。`,
  `有效读先查一级本地缓存，命中率 ${normalLocalHitPercent}%。未命中才查二级远端缓存，条件命中率 ${normalRemoteHitPercent}%。雪崩时，两级命中率分别降到 ${avalancheLocalHitPercent}% 和 ${avalancheRemoteHitPercent}%。穿透把 ${missingReadPercent}% 的读替换成高离散度的不存在键，两级均无法命中。`,
  `启用防护后，入口过滤不存在键，并按各资源预算的 ${guardBudgetPercent}% 限流。回源读连续 ${breakerConsecutiveSlowSeconds} 秒达到 ${breakerSlowMs} 毫秒时，后续 ${breakerOpenSeconds} 秒短路回源读。冷却后用 ${breakerProbePercent}% 的读预算试探，探测读低于阈值时闭合，达到阈值时再次开启。每次推演从闭合开始，汇报窗口结束时的熔断状态。`,
  `队列初始为空，可容纳 ${queueCapacity} 条，消费者每秒最多提交 ${queueDrainPerSecond} 条且受主库剩余预算限制。每秒先消费此前入队的写，再接收当秒的新写。超过队列容量的写被拒绝。`,
  `两地在线时应用与读副本容量为单地的 ${bothRegionsCapacity} 倍。写由主地域负责，两地在线时要等远端确认，示意增加 ${crossRegionWriteMs} 毫秒。单地故障切换耗时 ${failoverSeconds} 秒，隔离旧主后由存活地域本地提交。地域链路分区时暂停提交并拒绝新写，读切到各地最近已确认的快照。`,
  `每个提供服务的地域有两级逻辑读缓存，随已确认提交同步更新或失效，并假设容量足够。主从延迟时，经异步读副本成功的读有 ${laggedReadPercent}% 返回旧版本。分区期间，缓存命中读最近确认的值，未命中读从常规存储路径切到地域快照。`,
  '成功指取得业务数据或持久提交。未取得业务对象的请求计为拒绝。完成率以全窗到达请求为分母，读新鲜率以成功读为分母。时延是成功请求的估算均值，包含应用、存储、复制或排队阶段。',
  '复杂度按需要维护的职责逐项计数，每项计 1。所有容量、比例、时延和故障持续时间均为教学设定。',
]

const complexityByTactic: Record<TacticId, string[]> = {
  split: ['应用与数据库独立发布和扩缩容', '读写路由与副本复制监控'],
  cache: ['缓存容量、命中和失效策略', '提交后的缓存更新与失效处理'],
  queue: ['消息积压、消费速率与告警', '消费幂等、重试与写状态查询'],
  shard: ['分片键和请求路由', '分片倾斜与容量管理', '重分片迁移和数据校验'],
  guard: ['限流预算和过载响应', '不存在键过滤规则维护', '熔断阈值、冷却和探测'],
  regions: ['跨地域复制与确认', '切换路由和旧主隔离', '地域恢复和容灾演练'],
}

export const tradeoffByTactic: Record<TacticId, string> = {
  split: '应用和数据库可以各自扩容。读写分离引入了副本进度与读新鲜度的取舍。',
  cache: '命中读减少存储访问。命中下降会让读请求集中回源，缓存还需随提交维护。',
  queue: '有限队列吸收写峰值。等待提交增加端到端时延，长期输入超过消费能力会积压。',
  shard: '均匀分片提高数据层总容量。实际收益会受到分片键倾斜和跨分片操作影响。',
  guard: '限流预留容量，过滤减少无效回源。熔断压低依赖资源压力，冷却时也会中断本可完成的回源读。',
  regions: '另一地域可接管服务。跨地确认增加写时延，地域分区期间暂停写以维护单一确认顺序。',
}

type FaultFeedback = { id: FaultId; active: boolean; explanation: string }
type QueuedBatch = { count: number; second: number; ingressMs: number }
type Breaker = 'closed' | 'open' | 'probe'
const breakerLabels: Record<Breaker, string> = { closed: '闭合', open: '开启', probe: '半开待探测' }

// 每批按比例取整，同时保留批次总数和容量上限。
function allocate(groups: number[], capacity: number): number[] {
  const demand = groups.reduce((sum, count) => sum + count, 0)
  if (demand <= capacity) return groups
  let cumulative = 0
  let previous = 0
  return groups.map(count => {
    cumulative += count
    const next = Math.floor(cumulative * capacity / demand)
    const accepted = next - previous
    previous = next
    return accepted
  })
}

function stageLatency(baseMs: number, used: number, capacity: number) {
  // 有界的排队近似。各阶段的饱和度由当秒实际接纳量给出。
  return baseMs / (1 - 0.85 * Math.min(1, used / capacity))
}

function flowRate(count: number, total: number) {
  return total === 0 ? 0 : count * 100 / total
}

// 40 份写入中，前两秒各 8 份，随后每秒 3 份。
function writeProgress(elapsed: number) {
  return 8 * Math.min(elapsed, 2) + 3 * Math.max(0, elapsed - 2)
}

export function simulate(config: EvolutionConfig) {
  const tactics = new Set(config.tactics)
  const faults = new Set(config.faults)
  const split = tactics.has('split')
  const cache = tactics.has('cache')
  const queue = tactics.has('queue')
  const shard = tactics.has('shard')
  const guard = tactics.has('guard')
  const regions = tactics.has('regions')
  const single = faults.has('single')
  const avalanche = cache && faults.has('avalanche')
  const penetration = cache && faults.has('penetration')
  const lag = split && faults.has('lag')
  const partition = regions && faults.has('partition')

  const regionalMultiplier = regions && !single ? bothRegionsCapacity : 1
  const storeMultiplier = shard ? shardCount : 1
  const appLimit = Math.floor((split ? splitAppCapacity : baseAppCapacity) * regionalMultiplier)
  const primaryLimit = (split ? splitPrimaryCapacity : basePrimaryCapacity) * storeMultiplier
  const replicaLimit = Math.floor(replicaCapacity * storeMultiplier * regionalMultiplier)
  const snapshotLimit = Math.floor(primaryLimit * regionalMultiplier)
  const readMode = partition ? 'snapshot' : split ? 'replica' : 'primary'
  const readsUsePrimary = readMode === 'primary'
  const readLimit = readsUsePrimary ? primaryLimit : partition ? snapshotLimit : replicaLimit
  const budget = (capacity: number) => guard ? Math.floor(capacity * guardBudgetPercent / 100) : capacity
  const localHitPercent = avalanche ? avalancheLocalHitPercent : normalLocalHitPercent
  const remoteHitPercent = avalanche ? avalancheRemoteHitPercent : normalRemoteHitPercent

  const load = Number.isFinite(config.load) ? Math.min(maxLoad, Math.max(0, config.load)) : 0
  const offered = Math.round(load * windowSeconds)
  const requestedReads = Math.round(offered * 70 / 100)
  const requestedWrites = offered - requestedReads
  const queueBatches: QueuedBatch[] = []
  const timeline: EvolutionSecond[] = []
  const constraints = new Map<string, number>()
  let completedReads = 0
  let committedWrites = 0
  let rejected = 0
  let failed = 0
  let pending = 0
  let peakQueue = 0
  let queueAdmitted = 0
  let latencySumMs = 0
  let localCacheLookups = 0
  let remoteCacheLookups = 0
  let localCacheHits = 0
  let remoteCacheHits = 0
  let validCacheLookups = 0
  let originReads = 0
  let missingKeyReads = 0
  let missingAtOrigin = 0
  let missingFiltered = 0
  let partitionRejected = 0
  let lostDuringOutage = 0
  let rateLimited = 0
  let queueOverflow = 0
  let breaker: Breaker = 'closed'
  let consecutiveSlowSeconds = 0
  let coolingSeconds = 0
  let circuitRejected = 0
  let breakerOpened = 0
  let breakerRecovered = 0
  let breakerProbes = 0

  const tally = () => ({ completedReads, committedWrites, rejected, failed, queueAdmitted })
  const breakerState = () => guard ? breakerLabels[breaker] : '未启用'

  function recordSecond(second: number, arrivals: number, before: ReturnType<typeof tally>) {
    const reads = completedReads - before.completedReads
    const writes = committedWrites - before.committedWrites
    timeline.push({
      second, arrivals, completed: reads + writes, completedReads: reads, committedWrites: writes,
      rejected: rejected - before.rejected, failed: failed - before.failed,
      queueAdmitted: queueAdmitted - before.queueAdmitted, pendingWrites: pending, breakerState: breakerState(),
    })
  }

  function recordConstraint(label: string, count: number) {
    if (count > 0) constraints.set(label, (constraints.get(label) ?? 0) + count)
  }

  function applyLimit(label: string, groups: number[], capacity: number) {
    const accepted = allocate(groups, budget(capacity))
    const excess = groups.reduce((sum, count, index) => sum + count - accepted[index], 0)
    recordConstraint(label, excess)
    if (guard) {
      rateLimited += excess
      rejected += excess
    } else failed += excess
    return accepted
  }

  for (let second = 0; second < windowSeconds; second++) {
    const before = tally()
    const previousReads = Math.floor(requestedReads * second / windowSeconds)
    const nextReads = Math.floor(requestedReads * (second + 1) / windowSeconds)
    const reads = nextReads - previousReads
    const writes = Math.floor(requestedWrites * writeProgress(second + 1) / 40)
      - Math.floor(requestedWrites * writeProgress(second) / 40)
    const missing = penetration ? Math.floor(nextReads * missingReadPercent / 100) - Math.floor(previousReads * missingReadPercent / 100) : 0
    missingKeyReads += missing

    if (single && (!regions || second < failoverSeconds)) {
      failed += reads + writes
      lostDuringOutage += reads + writes
      recordConstraint(regions ? '地域切换中断' : '单地点中断', reads + writes)
      recordSecond(second + 1, reads + writes, before)
      continue
    }

    if (partition) {
      rejected += writes
      partitionRejected += writes
      recordConstraint('跨地域写确认', writes)
    }
    if (guard) {
      missingFiltered += missing
      rejected += missing
    }

    const [validReads, absentReads, admittedWrites] = applyLimit('应用入口', [
      reads - missing, guard ? 0 : missing, partition ? 0 : writes,
    ], appLimit)
    const appMs = stageLatency(split ? 3 : 2, validReads + absentReads + admittedWrites, appLimit)
    let localHits = 0
    let remoteHits = 0
    if (cache) {
      validCacheLookups += validReads
      localHits = Math.round(validCacheLookups * localHitPercent / 100) - localCacheHits
      localCacheHits += localHits
      remoteHits = Math.round((validCacheLookups - localCacheHits) * remoteHitPercent / 100) - remoteCacheHits
      remoteCacheHits += remoteHits
      localCacheLookups += validReads + absentReads
      remoteCacheLookups += validReads + absentReads - localHits
    }
    const hits = localHits + remoteHits

    const demandAtOrigin = validReads - hits + absentReads
    const circuitBudget = breaker === 'open' ? 0 : breaker === 'probe' ? Math.floor(budget(readLimit) * breakerProbePercent / 100) : demandAtOrigin
    const [validMisses, allowedMissing] = allocate([validReads - hits, absentReads], circuitBudget)
    const shortCircuited = demandAtOrigin - validMisses - allowedMissing
    circuitRejected += shortCircuited
    rejected += shortCircuited
    recordConstraint('存储回源熔断', shortCircuited)
    const [servedMisses, servedMissing, directCommits] = applyLimit(
      readsUsePrimary ? '主库读写预算' : partition ? '地域快照读取' : '读副本',
      [validMisses, allowedMissing, readsUsePrimary && !queue ? admittedWrites : 0],
      readLimit,
    )
    const readDbUsed = servedMisses + servedMissing
    originReads += readDbUsed
    missingAtOrigin += servedMissing
    rejected += servedMissing
    completedReads += hits + servedMisses

    const primaryReadUsage = readsUsePrimary ? readDbUsed : 0
    const remainingPrimary = budget(primaryLimit) - primaryReadUsage
    let writesCommittedNow = directCommits
    if (queue && !partition) {
      writesCommittedNow = Math.min(pending, remainingPrimary, queueDrainPerSecond)
      pending -= writesCommittedNow
    } else if (!queue && !readsUsePrimary && !partition) {
      const [allowedWrites] = applyLimit('主库写入预算', [admittedWrites], primaryLimit)
      writesCommittedNow = allowedWrites
    }
    committedWrites += writesCommittedNow

    const primaryUsed = primaryReadUsage + writesCommittedNow
    const localLookupMs = cache ? 0.6 : 0
    const twoLevelLookupMs = cache ? localLookupMs + 2.4 : 0
    const readDbMs = readsUsePrimary ? stageLatency(8, primaryUsed, primaryLimit)
      : stageLatency(partition ? 7 : 6, readDbUsed, readLimit)
    const writeMs = stageLatency(12, primaryUsed, primaryLimit)
      + (regions && !single ? crossRegionWriteMs : 0)
    latencySumMs += localHits * (appMs + localLookupMs) + remoteHits * (appMs + twoLevelLookupMs)
      + servedMisses * (appMs + twoLevelLookupMs + readDbMs)

    if (guard) {
      if (breaker === 'open') {
        coolingSeconds--
        if (coolingSeconds === 0) breaker = 'probe'
      } else {
        const slow = readDbUsed > 0 && readDbMs >= breakerSlowMs
        consecutiveSlowSeconds = slow ? consecutiveSlowSeconds + 1 : 0
        if (breaker === 'probe' && readDbUsed > 0) {
          breakerProbes += readDbUsed
          if (!slow) {
            breaker = 'closed'
            breakerRecovered++
          }
        }
        if ((breaker === 'probe' && slow) || consecutiveSlowSeconds >= breakerConsecutiveSlowSeconds) {
          breaker = 'open'
          breakerOpened++
          coolingSeconds = breakerOpenSeconds
          consecutiveSlowSeconds = 0
        }
      }
    }

    if (queue) {
      let remainingCommits = writesCommittedNow
      while (remainingCommits > 0) {
        const batch = queueBatches[0]
        const count = Math.min(remainingCommits, batch.count)
        latencySumMs += count * (batch.ingressMs + (second - batch.second) * 1_000 + writeMs)
        remainingCommits -= count
        batch.count -= count
        if (batch.count === 0) queueBatches.shift()
      }

      const accepted = Math.min(admittedWrites, queueCapacity - pending)
      const overflow = admittedWrites - accepted
      if (accepted > 0) queueBatches.push({ count: accepted, second, ingressMs: appMs })
      queueAdmitted += accepted
      pending += accepted
      peakQueue = Math.max(peakQueue, pending)
      rejected += overflow
      queueOverflow += overflow
      recordConstraint('写队列容量', overflow)
    } else {
      latencySumMs += writesCommittedNow * (appMs + writeMs)
    }
    recordSecond(second + 1, reads + writes, before)
  }

  const completed = completedReads + committedWrites
  const cacheHits = localCacheHits + remoteCacheHits
  const staleReads = lag && !partition ? Math.round((originReads - missingAtOrigin) * laggedReadPercent / 100) : 0
  const freshReads = completedReads - staleReads
  const complexityItems = ['应用与持久库的基础发布和运维', ...Object.keys(complexityByTactic)
    .filter(id => tactics.has(id as TacticId)).flatMap(id => complexityByTactic[id as TacticId])]
  const bottleneck = [...constraints.entries()].sort((left, right) => right[1] - left[1])[0]?.[0]
    ?? (offered === 0 ? '没有到达请求' : pending > 0 ? '观察窗截止，仍有写入待提交' : '观察窗内未出现容量或故障阻断')
  const faultFeedback: Record<FaultId, FaultFeedback> = {
    single: { id: 'single', active: single, explanation: regions
      ? `主地域失联，前 ${failoverSeconds} 秒路由中断，造成 ${lostDuringOutage} 个请求失败。${partition ? '之后存活地可读已确认快照，写入仍受分区阻断。' : '之后存活地接管读写，应用和读副本按单地容量运行。'}`
      : `唯一部署地点失联，应用和持久库均中断，造成 ${lostDuringOutage} 个请求失败。` },
    avalanche: { id: 'avalanche', active: avalanche, explanation: cache
      ? `大量缓存项同时失效，本地命中率降到 ${avalancheLocalHitPercent}%，远端缓存的条件命中率降到 ${avalancheRemoteHitPercent}%。未命中的有效读尝试回源。`
      : '当前没有读缓存，没有缓存项集中失效的路径。' },
    penetration: { id: 'penetration', active: penetration, explanation: cache
      ? `高离散度的不存在键累计 ${missingKeyReads} 条。通过入口后会逐级查缓存，两级均未命中。入口拦下 ${missingFiltered} 条，实际查到存储 ${missingAtOrigin} 条。`
      : '当前没有读缓存，本场景的缓存穿透刺激未生效。' },
    lag: { id: 'lag', active: lag, explanation: !split ? '当前没有异步读副本，没有主从延迟路径。'
      : partition ? '异步读副本存在延迟，分区期间业务读切到已确认快照，绕行该副本。'
      : `从库落后于主库的确认版本，当前成功读中有 ${staleReads} 条返回旧值。` },
    partition: { id: 'partition', active: partition, explanation: regions
      ? `地域间确认链路中断，拒绝 ${partitionRejected} 条新写。业务读走最近已确认的快照，队列也遵循写入规则。`
      : '当前仅有一个地域，没有地域间确认链路。' },
  }
  const risks = [
    failed > 0 ? `有 ${failed} 个请求在故障或超过容量后未能完成。` : '',
    pending > 0 ? `有 ${pending} 条已入队的写在窗口内未提交，调用方仍需查询最终结果。` : '',
    staleReads > 0 ? `有 ${staleReads} 条成功读返回旧版本，写后立即读取等业务需要检查读路由。` : '',
    partitionRejected > 0 ? `地域确认中断期间有 ${partitionRejected} 条写入被拒绝，业务需接受写暂停。` : '',
    rateLimited > 0 ? `有 ${rateLimited} 个请求触及保护阈值后被限流。` : '',
    circuitRejected > 0 ? `有 ${circuitRejected} 条读被熔断短路，缓存命中读和写走各自通路。` : '',
  ].filter(Boolean)
  const sensitivities = [
    constraints.size > 0 ? `本窗被阻断的请求以${bottleneck}为主。` : `${bottleneck}。`,
    ...(cache ? [`有效读命中比例决定回源规模，本窗有 ${cacheHits} 条读由缓存返回、${originReads} 条读实际访问存储。`] : []),
    ...(queue ? [`积压对主库剩余预算和消费者速率敏感，队列深度峰值为 ${peakQueue} 条。`] : []),
    ...(guard ? [`回源读熔断取决于 ${breakerSlowMs} 毫秒的慢调用阈值，本窗开启 ${breakerOpened} 次，经探测闭合 ${breakerRecovered} 次。`] : []),
  ]

  return {
    throughput: completed / windowSeconds,
    latencyMs: completed === 0 ? null : latencySumMs / completed,
    availability: flowRate(completed, offered),
    consistency: completedReads === 0 ? null : flowRate(freshReads, completedReads),
    complexity: complexityItems.length,
    details: {
      windowSeconds, offered, completed, deferred: pending, rejected, failed,
      committedWrites, completedReads, freshReads, staleReads, queueAdmitted, requestedReads, requestedWrites,
      queueCapacity: queue ? queueCapacity : 0, queueDrainPerSecond: queue ? queueDrainPerSecond : 0, peakQueue, queueOverflow,
      cacheHits, localCacheHits, remoteCacheHits, localCacheLookups, remoteCacheLookups,
      originReads, missingKeyReads, missingFiltered, missingAtOrigin, lostDuringOutage, partitionRejected,
      readMode, primaryReads: readsUsePrimary ? originReads : 0,
      replicaReads: readMode === 'replica' ? originReads : 0, snapshotReads: partition ? originReads : 0,
      rateLimited, guardBudgetPercent: guard ? guardBudgetPercent : 100,
      circuitRejected, breakerState: breakerState(), breakerOpened, breakerRecovered, breakerProbes,
      appBudgetPerSecond: budget(appLimit), readBudgetPerSecond: budget(readLimit),
      primaryBudgetPerSecond: budget(primaryLimit),
      timeline, bottleneck, complexityItems, risks, sensitivities,
      faults: (Object.keys(faultFeedback) as FaultId[]).filter(id => faults.has(id)).map(id => faultFeedback[id]),
      tradeoffs: (Object.keys(tradeoffByTactic) as TacticId[]).filter(id => tactics.has(id)).map(id => tradeoffByTactic[id]),
    },
  }
}
