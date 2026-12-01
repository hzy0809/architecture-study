import assert from 'node:assert/strict'
import { simulate } from '../src/engineering/evolutionModel.ts'

const run = (load, tactics = [], faults = []) => simulate({ load, tactics, faults })
const tactics = ['split', 'cache', 'queue', 'shard', 'guard', 'regions']
const faults = ['single', 'avalanche', 'penetration', 'lag', 'partition']
const subsets = values => Array.from({ length: 2 ** values.length }, (_, mask) =>
  values.filter((_, index) => mask & (1 << index)))

const quiet = run(100)
assert.equal(quiet.details.completedReads, 700)
assert.equal(quiet.details.committedWrites, 300)
assert.equal(quiet.throughput, 100)
assert.equal(quiet.availability, 100)
assert.equal(quiet.consistency, 100)

const saturated = run(10_000)
assert.equal(saturated.throughput, 1_600, '共享主库每秒最多消费 1600 次读写')
const separated = run(10_000, ['split'])
assert.equal(separated.details.replicaReads, 52_000)
assert.equal(separated.details.committedWrites, 22_000)
const sharded = run(10_000, ['split', 'shard'])
assert.equal(sharded.details.completed, 98_000, '分片之后，仍有前两秒每秒超入口预算的 1000 条')

const cached = run(100, ['cache'])
assert.equal(cached.details.localCacheHits, 350)
assert.equal(cached.details.remoteCacheLookups, 350)
assert.equal(cached.details.remoteCacheHits, 210)
assert.equal(cached.details.originReads, 140)
const avalanche = run(100, ['cache'], ['avalanche'])
assert.equal(avalanche.details.localCacheHits, 14)
assert.equal(avalanche.details.remoteCacheLookups, 686)
assert.equal(avalanche.details.remoteCacheHits, 41)
assert.equal(avalanche.details.originReads, 645)
assert.equal(avalanche.details.missingKeyReads, 0)
assert.equal(avalanche.details.completedReads, 700, '低负载的雪崩只改变有效键的访问路径')
const penetration = run(100, ['cache'], ['penetration'])
assert.equal(penetration.details.missingKeyReads, 245)
assert.equal(penetration.details.missingAtOrigin, 245)
assert.equal(penetration.details.completedReads, 455)
const filtered = run(100, ['cache', 'guard'], ['penetration'])
assert.equal(filtered.details.missingFiltered, 245)
assert.equal(filtered.details.missingAtOrigin, 0)
assert.equal(filtered.details.cacheHits, penetration.details.cacheHits, '过滤坏键保留有效键的命中数')
const combinedCacheFaults = run(100, ['cache'], ['avalanche', 'penetration'])
assert.equal(combinedCacheFaults.details.missingAtOrigin, 245)
assert.ok(combinedCacheFaults.details.cacheHits < penetration.details.cacheHits)

const queueQuiet = run(100, ['queue'])
assert.equal(queueQuiet.details.queueAdmitted, 300)
assert.equal(queueQuiet.details.deferred, 23, '最后一秒接收最后 3/40 的写，须等下一窗消费')
assert.equal(queueQuiet.details.committedWrites, 277)
assert.ok(queueQuiet.latencyMs > quiet.latencyMs, '提交时延包含写入在队列等待的时间')
assert.deepEqual(queueQuiet.details.timeline.slice(0, 3).map(tick => [
  tick.arrivals, tick.completedReads, tick.committedWrites, tick.queueAdmitted, tick.pendingWrites,
]), [
  [130, 70, 0, 60, 60],
  [130, 70, 60, 60, 60],
  [92, 70, 60, 22, 22],
], '前两秒的写峰值入队，第三秒的提交来自上一秒')
const queueStress = run(100_000, ['split', 'shard', 'queue', 'regions'])
assert.equal(queueStress.details.committedWrites, 9 * 3_600, '首秒空队列，剩余九秒按消费速率完成')
assert.equal(queueStress.details.peakQueue, 8_000)
assert.ok(queueStress.details.queueOverflow > 0)

const lag = run(100, ['split', 'cache'], ['lag'])
assert.equal(lag.details.staleReads, 84, '140 次读副本有效查阅中 60% 返回旧版本')
assert.equal(lag.details.freshReads, 616)
assert.equal(lag.details.committedWrites, quiet.details.committedWrites)

const nothingSurvives = run(100, ['split', 'cache', 'queue', 'shard', 'guard'], ['single'])
assert.equal(nothingSurvives.details.failed, 1_000)
assert.equal(nothingSurvives.details.cacheHits, 0)
assert.equal(nothingSurvives.details.queueAdmitted, 0)
assert.equal(nothingSurvives.throughput, 0)
assert.equal(nothingSurvives.availability, 0)
assert.equal(nothingSurvives.consistency, null)
assert.equal(nothingSurvives.latencyMs, null)
const failover = run(100, ['split', 'cache', 'regions'], ['single'])
assert.equal(failover.details.lostDuringOutage, 260, '前两秒 140 读、120 写全部失败')
assert.equal(failover.details.completedReads, 560)
assert.equal(failover.details.committedWrites, 180)
assert.deepEqual(failover.details.timeline.slice(0, 3).map(tick => [tick.arrivals, tick.completed, tick.failed]), [
  [130, 0, 130], [130, 0, 130], [92, 92, 0],
], '故障后前两秒仍记录到达与失败，第三秒恢复')
const partition = run(100, ['split', 'cache', 'queue', 'regions'], ['partition', 'lag'])
assert.equal(partition.details.partitionRejected, 300)
assert.equal(partition.details.queueAdmitted, 0)
assert.equal(partition.details.committedWrites, 0)
assert.equal(partition.details.replicaReads, 0)
assert.equal(partition.details.snapshotReads, 140)
assert.equal(partition.details.staleReads, 0, '确认快照绕开了落后的普通读副本')
assert.equal(partition.availability, 70)
assert.equal(partition.consistency, 100)
const failedAndPartitioned = run(100, ['split', 'cache', 'queue', 'regions'], ['single', 'partition'])
assert.equal(failedAndPartitioned.details.lostDuringOutage, 260)
assert.equal(failedAndPartitioned.details.partitionRejected, 180)
assert.equal(failedAndPartitioned.details.completedReads, 560)
assert.equal(failedAndPartitioned.details.committedWrites, 0)

const inactive = run(100, [], ['avalanche', 'penetration', 'lag', 'partition'])
assert.deepEqual(inactive.details.faults.map(fault => fault.active), [false, false, false, false])
assert.equal(inactive.throughput, quiet.throughput)
assert.equal(inactive.latencyMs, quiet.latencyMs)
const closedBreaker = run(10_000, ['split', 'cache', 'guard'])
assert.equal(closedBreaker.details.breakerOpened, 0, '正常命中将回源负载保持在慢读阈值之下')
assert.equal(closedBreaker.details.circuitRejected, 0)
assert.ok(closedBreaker.details.rateLimited > 0, '即使熔断未开启，容量保护也可先限流')
const openAndRecover = run(10_000, ['split', 'cache', 'guard'], ['avalanche'])
assert.equal(openAndRecover.details.breakerOpened, 2, '每轮两秒慢读、两秒冷却、一次探测')
assert.equal(openAndRecover.details.breakerRecovered, 2)
assert.equal(openAndRecover.details.breakerProbes, 2 * 468, '每次探测至多使用受保护读副本容量 4680 的 10%')
assert.equal(openAndRecover.details.breakerState, '闭合')
assert.deepEqual(openAndRecover.details.timeline.slice(0, 5).map(tick => tick.breakerState), [
  '闭合', '开启', '开启', '半开待探测', '闭合',
])
assert.ok(openAndRecover.details.circuitRejected > 0)
assert.ok(openAndRecover.details.cacheHits > 0, '回源熔断期间仍可通过已命中缓存读')
assert.equal(openAndRecover.details.committedWrites, closedBreaker.details.committedWrites, '回源熔断没有中断写路由')

let cases = 0
for (const load of [100, 10_000, 100_000]) {
  for (const enabledTactics of subsets(tactics)) {
    for (const enabledFaults of subsets(faults)) {
      const result = run(load, enabledTactics, enabledFaults)
      const { details: d } = result
      const context = JSON.stringify({ load, enabledTactics, enabledFaults })
      assert.equal(d.offered, load * 10, context)
      assert.equal(d.offered, d.completed + d.deferred + d.rejected + d.failed, context)
      assert.equal(d.offered, d.requestedReads + d.requestedWrites, context)
      assert.equal(d.completed, d.completedReads + d.committedWrites, context)
      assert.equal(d.completedReads, d.freshReads + d.staleReads, context)
      assert.equal(d.completedReads, d.cacheHits + d.originReads - d.missingAtOrigin, context)
      assert.equal(d.cacheHits, d.localCacheHits + d.remoteCacheHits, context)
      assert.equal(d.remoteCacheLookups, d.localCacheLookups - d.localCacheHits, context)
      assert.equal(d.originReads, d.primaryReads + d.replicaReads + d.snapshotReads, context)
      assert.equal(d.rejected, d.missingAtOrigin + d.missingFiltered + d.queueOverflow + d.rateLimited + d.circuitRejected + d.partitionRejected, context)
      assert.ok(d.missingAtOrigin + d.missingFiltered <= d.missingKeyReads, context)
      assert.ok(d.completedReads <= d.requestedReads && d.committedWrites <= d.requestedWrites, context)
      assert.ok(d.deferred <= d.peakQueue && d.peakQueue <= d.queueCapacity, context)
      if (enabledTactics.includes('queue')) assert.equal(d.queueAdmitted, d.committedWrites + d.deferred, context)
      else assert.equal(d.queueAdmitted + d.deferred, 0, context)
      assert.ok(d.breakerRecovered <= d.breakerOpened && d.breakerProbes <= d.originReads, context)
      assert.equal(result.throughput, d.completed / 10, context)
      assert.equal(result.availability, 100 * d.completed / d.offered, context)
      assert.equal(result.consistency, d.completedReads === 0 ? null : 100 * d.freshReads / d.completedReads, context)
      assert.ok(d.completed === 0 ? result.latencyMs === null : Number.isFinite(result.latencyMs) && result.latencyMs > 0, context)
      assert.equal(result.complexity, d.complexityItems.length, context)
      assert.equal(d.timeline.length, d.windowSeconds, context)
      let previousPending = 0
      for (const [index, tick] of d.timeline.entries()) {
        assert.equal(tick.second, index + 1, context)
        assert.equal(tick.completed, tick.completedReads + tick.committedWrites, context)
        assert.equal(tick.arrivals + previousPending, tick.completed + tick.rejected + tick.failed + tick.pendingWrites, context)
        if (enabledTactics.includes('queue')) {
          assert.equal(previousPending + tick.queueAdmitted, tick.committedWrites + tick.pendingWrites, context)
          assert.ok(tick.committedWrites <= previousPending && tick.committedWrites <= d.queueDrainPerSecond, context)
        } else assert.equal(tick.queueAdmitted + tick.pendingWrites, 0, context)
        previousPending = tick.pendingWrites
      }
      const sums = {
        arrivals: d.offered, completed: d.completed, completedReads: d.completedReads, committedWrites: d.committedWrites,
        rejected: d.rejected, failed: d.failed, queueAdmitted: d.queueAdmitted,
      }
      for (const [key, expected] of Object.entries(sums)) {
        assert.equal(d.timeline.reduce((sum, tick) => sum + tick[key], 0), expected, `${key} ${context}`)
      }
      assert.equal(previousPending, d.deferred, context)
      assert.equal(Math.max(...d.timeline.map(tick => tick.pendingWrites)), d.peakQueue, context)
      assert.equal(d.timeline.at(-1).breakerState, d.breakerState, context)
      for (const [key, value] of Object.entries(d)) {
        if (typeof value === 'number') assert.ok(Number.isInteger(value) && value >= 0, `${key} ${context}`)
      }
      cases++
    }
  }
}

for (const load of [0, -10, Number.NaN, Number.POSITIVE_INFINITY]) {
  const empty = run(load, tactics, faults)
  assert.equal(empty.throughput, 0)
  assert.equal(empty.availability, 0)
  assert.equal(empty.latencyMs, null)
  assert.equal(empty.consistency, null)
}
assert.deepEqual(run(10_000, ['guard', 'cache'], ['avalanche', 'lag']),
  run(10_000, ['cache', 'guard', 'guard'], ['lag', 'avalanche', 'avalanche']), '选择顺序、重复项不改变输出')

console.log(`演进模型校验通过。组合 ${cases} 例，另含因果对照与输入边界。`)
