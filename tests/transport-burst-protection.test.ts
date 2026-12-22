import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test, vi } from 'vitest'
import { DoubaoClient, DoubaoError, type WorkStreamEvent } from '../src/doubao/client.js'
import type { BridgeTransport } from '../src/doubao/bridge.js'
import { configureRequestBurstLimits, getAccountScheduler, RequestCooldownError, resetAccountScheduler, resetRequestBurstLimits, type RequestSchedulerControl, type RequestSchedulerKind } from '../src/doubao/request-scheduler.js'
import { publicError } from '../src/service.js'
import type { ModelConfig } from '../src/types.js'
import { recentRequestDiagnostics, recordRequestDiagnostic, resetRequestDiagnostics } from '../src/doubao/request-diagnostics.js'

const session = { cookie: 'sessionid=offline-transport-burst', userAgent: 'Offline', query: { aid: 'offline-app', device_id: 'offline-device' }, capturedAt: '2026-12-22' }
const identity = { userId: 'same-account' }
const model: ModelConfig = { id: '9', modelItemKey: '9', name: 'Offline', enabled: true, mode: 'work', source: 'remote', contextWindow: 128000, maxTokens: 8192, images: false, reasoning: false, tools: false, thinking: 'disabled' }
const answer = [
  'event: STREAM_CHUNK',
  'data: ' + JSON.stringify({ block_type: 10000, block_id: 'answer', content: { text_block: { text: 'OK' } } }),
  '',
  'event: SSE_REPLY_END',
  'data: ' + JSON.stringify({ end_type: 3 }),
  '',
  '',
].join('\n')
const collect = async (events: AsyncIterable<WorkStreamEvent>) => { const result: WorkStreamEvent[] = []; for await (const event of events) result.push(event); return result }
const bridge = (stream: BridgeTransport['stream'], ensure = true): BridgeTransport => ({
  available: async () => true, ensure: async () => ensure,
  json: async () => ({ status: 200, text: JSON.stringify({ data: { name: 'Offline', user_id_str: identity.userId } }) }),
  stream,
})
const identityResponse = () => Response.json({ code: 0, data: { user_id_str: identity.userId, name: 'Offline' } })

async function take(scheduler: RequestSchedulerControl, signal: AbortSignal, kind: RequestSchedulerKind, advanceMs = 0): Promise<void> {
  const pending = scheduler.acquire(signal, kind)
  if (advanceMs > 0) await vi.advanceTimersByTimeAsync(advanceMs)
  await pending
}

test('automatic transport keeps light calls direct and routes chat through the signed bridge', async () => {
  let direct = 0, signed = 0
  vi.stubGlobal('fetch', async () => { direct++; return identityResponse() })
  try {
    const transport = bridge(async function* () { signed++; yield answer })
    const client = new DoubaoClient({ session, identity, direct: true, heavyViaBridge: true, bridge: true, bridgeTransport: transport })
    const result = await collect(client.streamWorkChat('hi', { model, requestMode: 'chat' }))
    assert.equal(result.map(event => event.text ?? '').join(''), 'OK')
    assert.equal(signed, 1)
    assert.equal(direct, 0)
    const profile = await client.getIdentity()
    assert.equal(profile.userId, identity.userId)
    assert.equal(direct, 1)
    assert.equal(signed, 1)
  } finally { vi.unstubAllGlobals() }
})

test('automatic transport never falls back to unsigned direct chat when the bridge is unavailable', async () => {
  let direct = 0, signed = 0
  vi.stubGlobal('fetch', async () => { direct++; return new Response(answer) })
  try {
    const transport = bridge(async function* () { signed++; yield answer }, false)
    const client = new DoubaoClient({ session, identity, direct: true, heavyViaBridge: true, bridge: true, bridgeTransport: transport, bridgeDiagnosis: async () => undefined })
    await assert.rejects(collect(client.streamWorkChat('hi', { model, requestMode: 'chat' })), (error: unknown) => error instanceof DoubaoError && error.code === 'BRIDGE_UNAVAILABLE' && error.message.includes('未发送直连请求'))
    assert.equal(direct, 0)
    assert.equal(signed, 0)
  } finally { vi.unstubAllGlobals() }
})

test('automatic heavy routing refuses unsigned fallback when the signer is disabled', async () => {
  let direct = 0
  vi.stubGlobal('fetch', async () => { direct++; return new Response(answer) })
  try {
    const client = new DoubaoClient({ session, identity, direct: true, heavyViaBridge: true, bridge: false, bridgeTransport: bridge(async function* () {}) })
    await assert.rejects(collect(client.streamWorkChat('hi', { model, requestMode: 'chat' })), (error: unknown) => error instanceof DoubaoError && error.code === 'BRIDGE_DISABLED')
    assert.equal(direct, 0)
  } finally { vi.unstubAllGlobals() }
})

test('explicit direct transport still sends chat directly', async () => {
  let direct = 0, signed = 0
  vi.stubGlobal('fetch', async () => { direct++; return new Response(answer) })
  try {
    const transport = bridge(async function* () { signed++; yield answer })
    const client = new DoubaoClient({ session, identity, direct: true, bridge: true, bridgeTransport: transport })
    const result = await collect(client.streamWorkChat('hi', { model, requestMode: 'chat' }))
    assert.equal(result.map(event => event.text ?? '').join(''), 'OK')
    assert.equal(direct, 1)
    assert.equal(signed, 0)
  } finally { vi.unstubAllGlobals() }
})

test('light and heavy requests share the one-second token spacing', async () => {
  vi.useFakeTimers()
  const accountId = randomUUID()
  const signal = new AbortController().signal
  try {
    const scheduler = getAccountScheduler(accountId)
    await take(scheduler, signal, 'light')
    let admitted = false
    const pending = scheduler.acquire(signal, 'work').then(() => { admitted = true })
    await Promise.resolve()
    assert.equal(admitted, false)
    await vi.advanceTimersByTimeAsync(999)
    assert.equal(admitted, false)
    await vi.advanceTimersByTimeAsync(1)
    await pending
    assert.equal(admitted, true)
  } finally { resetAccountScheduler(accountId); vi.useRealTimers() }
})

test('heavy request burst enters a protective cooldown and keeps its reason for clients and the service', async () => {
  vi.useFakeTimers()
  const accountId = randomUUID()
  const signal = new AbortController().signal
  try {
    const scheduler = getAccountScheduler(accountId)
    for (let i = 0; i < 10; i++) await take(scheduler, signal, 'work', i === 0 ? 0 : 1000)
    let failure: unknown
    const pending = scheduler.acquire(signal, 'work').catch((error: unknown) => { failure = error })
    await vi.advanceTimersByTimeAsync(1000)
    await pending
    assert.ok(failure instanceof RequestCooldownError)
    assert.equal(failure.retryAfterMs, 120000)
    assert.match(failure.reason ?? '', /对话或重试请求过于频繁/)
    const client = new DoubaoClient({ session, accountId, requestForTests: async () => identityResponse() })
    const clientFailure = await client.getIdentity().catch((error: unknown) => error)
    assert.ok(clientFailure instanceof DoubaoError)
    assert.equal(clientFailure.code, 'REQUEST_COOLDOWN')
    assert.match(clientFailure.message, /对话或重试请求过于频繁/)
    const mapped = publicError(clientFailure)
    assert.equal(mapped.status, 429)
    assert.equal(mapped.code, 'REQUEST_COOLDOWN')
    assert.match(mapped.error, /对话或重试请求过于频繁/)
    const cooldownLog = recentRequestDiagnostics(accountId)
    assert.ok(cooldownLog.some(entry => entry.event === 'cooldown' && entry.kind === 'light' && entry.transport === 'fixture' && /对话或重试请求过于频繁/.test(entry.detail ?? '')))
    await vi.advanceTimersByTimeAsync(120000)
    await take(scheduler, signal, 'work')
  } finally { resetAccountScheduler(accountId); resetRequestDiagnostics(accountId); vi.useRealTimers() }
})

test('light calls do not occupy the heavy sliding window', async () => {
  vi.useFakeTimers()
  const accountId = randomUUID()
  const signal = new AbortController().signal
  try {
    const scheduler = getAccountScheduler(accountId)
    for (let i = 0; i < 12; i++) await take(scheduler, signal, 'light', i === 0 ? 0 : 1000)
    for (let i = 0; i < 10; i++) await take(scheduler, signal, 'work', 1000)
    assert.doesNotThrow(() => scheduler.assertAvailable())
  } finally { resetAccountScheduler(accountId); vi.useRealTimers() }
})

test('compaction uses a stricter window and verification recovery clears its cooldown', async () => {
  vi.useFakeTimers()
  const accountId = randomUUID()
  const signal = new AbortController().signal
  try {
    const scheduler = getAccountScheduler(accountId)
    await take(scheduler, signal, 'compaction')
    await take(scheduler, signal, 'compaction', 1000)
    let failure: unknown
    const pending = scheduler.acquire(signal, 'compaction').catch((error: unknown) => { failure = error })
    await vi.advanceTimersByTimeAsync(1000)
    await pending
    assert.ok(failure instanceof RequestCooldownError)
    assert.match(failure.reason ?? '', /连续压缩上下文过于频繁/)
    scheduler.resumeVerification()
    await take(scheduler, signal, 'compaction')
    assert.doesNotThrow(() => scheduler.assertAvailable())
  } finally { resetAccountScheduler(accountId); vi.useRealTimers() }
})

test('local burst thresholds can be adjusted at runtime', async () => {
  vi.useFakeTimers()
  const accountId = randomUUID()
  const signal = new AbortController().signal
  try {
    configureRequestBurstLimits({ workLimit: 1, cooldownMs: 5000 })
    const scheduler = getAccountScheduler(accountId)
    await take(scheduler, signal, 'work')
    let failure: unknown
    const pending = scheduler.acquire(signal, 'work').catch((error: unknown) => { failure = error })
    await vi.advanceTimersByTimeAsync(1000)
    await pending
    assert.ok(failure instanceof RequestCooldownError)
    assert.equal(failure.retryAfterMs, 5000)
    assert.throws(() => configureRequestBurstLimits({ workLimit: 0 }), /正整数/)
  } finally {
    resetRequestBurstLimits()
    resetAccountScheduler(accountId)
    vi.useRealTimers()
  }
})

test('request diagnostics record per-account transport, kind and intervals in a bounded ring', async () => {
  const accountId = randomUUID()
  try {
    let direct = 0, signed = 0
    vi.stubGlobal('fetch', async () => { direct++; return identityResponse() })
    const transport = bridge(async function* (_url, _body, _port, _signal, _onMetadata, _userId, onDispatch) {
      signed++; onDispatch?.(); yield answer
    })
    const client = new DoubaoClient({ session, accountId, identity, direct: true, heavyViaBridge: true, bridge: true, bridgeTransport: transport })
    const events = await collect(client.streamWorkChat('hi', { model, requestMode: 'chat' }))
    assert.match(events.map(event => event.text ?? '').join(''), /OK/)
    await client.getIdentity()
    assert.equal(signed, 1)
    assert.equal(direct, 1)
    const sent = recentRequestDiagnostics(accountId).filter(entry => entry.event === 'sent').reverse()
    assert.equal(sent.length, 2)
    assert.equal(sent[0].kind, 'work')
    assert.equal(sent[0].transport, 'bridge')
    assert.equal(sent[0].gapMs, null)
    assert.equal(sent[1].kind, 'light')
    assert.equal(sent[1].transport, 'direct')
    assert.ok(typeof sent[1].gapMs === 'number' && sent[1].gapMs >= 0)
    assert.equal(recentRequestDiagnostics('unrelated-account').length, 0)
  } finally { vi.unstubAllGlobals(); resetRequestDiagnostics(accountId); resetAccountScheduler(accountId) }
})

test('request diagnostics capture risk and rate-limit refusals without replaying credentials', async () => {
  const riskId = randomUUID(), limitedId = randomUUID()
  try {
    const riskClient = new DoubaoClient({ session, accountId: riskId, requestForTests: async () => Response.json({ extra: { decision: { type: 'verify' } } }) })
    await assert.rejects(riskClient.getIdentity(), (error: unknown) => error instanceof DoubaoError && error.code === 'RISK_CHALLENGE')
    const riskLog = recentRequestDiagnostics(riskId)
    assert.equal(riskLog[0].event, 'risk')
    assert.equal(riskLog[0].detail, 'RISK_CHALLENGE')
    assert.equal(riskLog[0].transport, 'fixture')
    assert.equal(riskLog[0].retryAfterMs, 10000)
    assert.ok(riskLog.some(entry => entry.event === 'sent' && entry.kind === 'light'))
    assert.doesNotMatch(JSON.stringify(riskLog), /sessionid|offline-transport-burst/)

    const limitedClient = new DoubaoClient({ session, accountId: limitedId, requestForTests: async () => new Response(JSON.stringify({ code: 0 }), { status: 429, headers: { 'content-type': 'application/json' } }) })
    const failure = await limitedClient.getIdentity().catch((error: unknown) => error)
    assert.ok(failure instanceof DoubaoError)
    assert.equal(failure.code, 'RATE_LIMITED')
    const limitedLog = recentRequestDiagnostics(limitedId)
    const refusals = limitedLog.filter(entry => entry.event === 'risk')
    assert.equal(refusals.length, 1)
    assert.equal(refusals[0].detail, 'RATE_LIMITED')
    assert.equal(refusals[0].kind, 'light')
    assert.equal(refusals[0].transport, 'fixture')
  } finally { resetRequestDiagnostics(riskId); resetRequestDiagnostics(limitedId); resetAccountScheduler(riskId); resetAccountScheduler(limitedId) }
})

test('request diagnostics bound storage per account and return defensive copies', () => {
  const accountId = randomUUID()
  try {
    for (let i = 0; i < 105; i++) recordRequestDiagnostic(accountId, { kind: i % 2 ? 'work' : 'light', transport: i % 2 ? 'bridge' : 'direct', event: 'sent' }, i * 1000)
    const entries = recentRequestDiagnostics(accountId, 200)
    assert.equal(entries.length, 100)
    assert.equal(entries[0].at, 104000)
    assert.equal(entries[0].gapMs, 1000)
    assert.equal(entries.at(-1)?.at, 5000)
    entries[0].kind = 'compaction'
    assert.equal(recentRequestDiagnostics(accountId, 1)[0].kind, 'light')
    assert.deepEqual(recentRequestDiagnostics(accountId, 0), [])
    assert.equal(recentRequestDiagnostics('unknown-account').length, 0)
  } finally { resetRequestDiagnostics(accountId) }
})
