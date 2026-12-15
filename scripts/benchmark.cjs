const assert = require('node:assert/strict')
const os = require('node:os')
const { performance } = require('node:perf_hooks')

const count = 200
const concurrency = 8
const route =
  '/api/projects/interview-demo/environments/interview-demo-staging/settings'
async function measure(base, token) {
  const target = new URL(route + '?size=25', base)
  const headers = { Authorization: 'Bearer ' + token }
  const warm = await fetch(target, { headers })
  assert.equal(warm.status, 200)
  const { total } = await warm.json()
  assert.equal(total, 100)
  let cursor = 0
  const requests = Array(count)
  const started = performance.now()
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (cursor < count) {
        const index = cursor++
        const start = performance.now()
        let status = 0
        try {
          const response = await fetch(target, {
            headers,
            signal: AbortSignal.timeout(5000),
          })
          await response.arrayBuffer()
          status = response.status
        } catch {
          // Status zero represents a transport failure and counts toward the error rate.
        }
        requests[index] = {
          request: index + 1,
          ms: Number((performance.now() - start).toFixed(3)),
          status,
        }
      }
    })
  )
  const seconds = (performance.now() - started) / 1000
  const sorted = requests.map(({ ms }) => ms).sort((a, b) => a - b)
  const percentile = (value) => sorted[Math.ceil(value * sorted.length) - 1]
  const errors = requests.filter(({ status }) => status !== 200).length
  return {
    measuredAt: new Date().toISOString(),
    platform: os.platform(),
    cpu: os.cpus()[0]?.model,
    logicalCores: os.availableParallelism(),
    node: process.version,
    transport:
      'loopback HTTP via Docker Compose Nginx, Express and PostgreSQL 16',
    route: target.pathname + target.search,
    settings: total,
    count,
    concurrency,
    warmupRequests: 1,
    seconds: Number(seconds.toFixed(3)),
    requestsPerSecond: Number((count / seconds).toFixed(2)),
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    errorRate: errors / count,
    requests,
  }
}
module.exports = { measure }
