import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'vitest'
import { DockService } from '../src/service.js'
import { DockStore } from '../src/store.js'
import { handlePanelHttp, PANEL_PREFIX } from '../src/panel-http.js'
import type { DoubaoClient } from '../src/doubao/client.js'
import type { ModelConfig } from '../src/types.js'

const session = { cookie: 'sessionid=panel-maintenance-secret', userAgent: 'Offline Browser', capturedAt: '2026-12-22T00:00:00.000Z' }
const work: ModelConfig = {
  id: 'panel-work', name: 'Panel work', modelItemKey: '101', mode: 'work', source: 'manual', enabled: true,
  contextWindow: 128000, maxTokens: 8192, images: false, reasoning: true, tools: true, thinking: 'auto',
  multiplier: '0.50x', badge: '推荐', reasoningLevels: [{ id: 'auto', name: '自动', level: 1 }], defaultReasoningEffort: 'auto',
}
const extra: ModelConfig = {
  ...work, id: 'panel-extra', name: 'Panel extra', modelItemKey: '102', source: 'remote', enabled: false,
  reasoning: true, thinking: 'enabled',
  reasoningLevels: [{ id: 'auto', name: '自动', level: 1 }, { id: '8', name: '深度', level: 8 }],
  defaultReasoningEffort: undefined,
}

async function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-panel-maintenance-'))
  const store = new DockStore(directory)
  store.saveSession(session, { userId: 'maintenance-private-user', nickname: '离线账号' }, '离线账号', 'manual')
  store.mutate(state => { state.models = [work] })
  const calls: { list: Array<{ prepareBridge?: boolean } | undefined>; test: Array<{ id: string; capability: string | undefined }> } = { list: [], test: [] }
  let discovered = false
  const client = {
    listModels: async (options?: { prepareBridge?: boolean }) => {
      calls.list.push(options)
      if (options?.prepareBridge) discovered = true
      return discovered ? [work, extra] : [work]
    },
    testModel: async (model: ModelConfig, _signal: AbortSignal, capability?: string) => {
      calls.test.push({ id: model.id, capability })
      return { latencyMs: 23, reasoningVisible: capability === 'reasoning' }
    },
  } as unknown as DoubaoClient
  const service = new DockService({ store, createClient: () => client, checkinStatusBrowser: async () => ({ status: 'pending' }) })
  const server = createServer((req, res) => { void handlePanelHttp(service, req, res) })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const base = `http://127.0.0.1:${address.port}${PANEL_PREFIX}`
  t.onTestFinished(async () => {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
    await service.dispose()
    rmSync(directory, { recursive: true, force: true })
  })
  return { base, store, calls }
}

const post = (url: string, body: unknown = {}) => fetch(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})
const json = async (response: Response) => await response.json() as Record<string, any>
const stateOf = async (base: string) => await json(await fetch(base + '/state'))

test('panel model save preserves metadata, returns a new revision and rejects stale edits', async t => {
  const { base, calls } = await fixture(t)
  const initial = await stateOf(base)
  assert.equal(initial.models.length, 1)
  assert.equal(initial.models[0].multiplier, '0.50x')
  const revision = initial.modelRevision as number
  const edited = initial.models.map((model: Record<string, unknown>) => model.id === 'panel-work'
    ? { ...model, name: 'Renamed model', enabled: false, contextWindow: '256000', maxTokens: '4096', tools: false, images: true }
    : model)
  const payloadModels = edited.map((model: Record<string, unknown>) => ({ ...model, contextWindow: Number(model.contextWindow), maxTokens: Number(model.maxTokens) }))
  const savedResponse = await post(base + '/models/save', {
    models: payloadModels,
    expectedRevision: revision,
    expectedAccountId: initial.account.id,
  })
  const saved = await json(savedResponse)
  assert.equal(savedResponse.status, 200)
  assert.equal(saved.ok, true)
  assert.equal(saved.modelRevision, revision + 1)
  assert.equal(saved.state.modelRevision, revision + 1)
  const row = saved.state.models.find((model: { id: string }) => model.id === 'panel-work')
  assert.equal(row.name, 'Renamed model')
  assert.equal(row.enabled, false)
  assert.equal(row.contextWindow, 256000)
  assert.equal(row.maxTokens, 4096)
  assert.equal(row.tools, false)
  assert.equal(row.images, true)
  assert.equal(row.multiplier, '0.50x')
  assert.equal(row.badge, '推荐')
  assert.equal(row.reasoningLevels[0].id, 'auto')
  assert.equal(row.defaultReasoningEffort, 'auto')

  const staleResponse = await post(base + '/models/save', { models: payloadModels, expectedRevision: revision, expectedAccountId: initial.account.id })
  const stale = await json(staleResponse)
  assert.equal(staleResponse.status, 409)
  assert.equal(stale.ok, false)
  assert.equal(stale.code, 'MODEL_CONFIG_CONFLICT')
  assert.match(stale.error, /模型配置已更新/)

  const testedResponse = await post(base + '/models/test', { id: 'panel-work', expectedRevision: saved.modelRevision, capability: 'reasoning' })
  const tested = await json(testedResponse)
  assert.equal(testedResponse.status, 200)
  assert.equal(tested.ok, true)
  assert.equal(tested.latencyMs, 23)
  assert.equal(tested.capability, 'reasoning')
  assert.equal(tested.reasoningVisible, true)
  assert.deepEqual(calls.test, [{ id: 'panel-work', capability: 'reasoning' }])

  const staleTestResponse = await post(base + '/models/test', { id: 'panel-work', expectedRevision: revision, capability: 'text' })
  const staleTest = await json(staleTestResponse)
  assert.equal(staleTestResponse.status, 409)
  assert.equal(staleTest.code, 'MODEL_CONFIG_CONFLICT')

  const discoveredResponse = await post(base + '/models/discover', {})
  const discovered = await json(discoveredResponse)
  assert.equal(discoveredResponse.status, 200)
  assert.equal(discovered.ok, true)
  assert.equal(calls.list[0]?.prepareBridge, true)
  assert.equal(discovered.state.models.some((model: { id: string }) => model.id === 'panel-extra'), true)
  assert.ok(discovered.state.summary.modelCount >= 2)
  assert.doesNotMatch(JSON.stringify(discovered), /panel-maintenance-secret|Offline Browser|sessionid=/)
})

test('a newly discovered model without a saved default reasoning effort can be enabled and saved', async t => {
  const { base } = await fixture(t)
  const discoveryResponse = await post(base + '/models/discover', {})
  const discovered = await json(discoveryResponse)
  assert.equal(discoveryResponse.status, 200)
  const fromSnapshot = discovered.state.models.find((model: { id: string }) => model.id === 'panel-extra')
  assert.ok(fromSnapshot)
  assert.equal(Object.hasOwn(fromSnapshot, 'defaultReasoningEffort'), false)
  assert.deepEqual(fromSnapshot.reasoningLevels.map((level: { id: string }) => level.id), ['auto', '8'])
  const models = discovered.state.models.map((model: Record<string, unknown>) => model.id === 'panel-extra' ? { ...model, enabled: true } : model)
  const saveResponse = await post(base + '/models/save', {
    models, expectedRevision: discovered.state.modelRevision, expectedAccountId: discovered.state.account.id,
  })
  const saved = await json(saveResponse)
  assert.equal(saveResponse.status, 200, JSON.stringify(saved))
  assert.equal(saved.ok, true)
  const savedExtra = saved.state.models.find((model: { id: string }) => model.id === 'panel-extra')
  assert.equal(savedExtra.enabled, true)
  assert.equal(Object.hasOwn(savedExtra, 'defaultReasoningEffort'), false)
  assert.deepEqual(savedExtra.reasoningLevels.map((level: { id: string }) => level.id), ['auto', '8'])

  // A draft captured from an older snapshot may still carry null for the unset preference.
  const legacyModels = saved.state.models.map((model: Record<string, unknown>) => model.id === 'panel-extra' ? { ...model, defaultReasoningEffort: null } : model)
  const legacyResponse = await post(base + '/models/save', {
    models: legacyModels, expectedRevision: saved.modelRevision, expectedAccountId: discovered.state.account.id,
  })
  const legacySaved = await json(legacyResponse)
  assert.equal(legacyResponse.status, 200, JSON.stringify(legacySaved))
  const legacyExtra = legacySaved.state.models.find((model: { id: string }) => model.id === 'panel-extra')
  assert.equal(legacyExtra.enabled, true)
  assert.equal(Object.hasOwn(legacyExtra, 'defaultReasoningEffort'), false)
})

test('panel work timeouts save conditionally, reject stale conflicts and invalid ranges', async t => {
  const { base, store } = await fixture(t)
  const initial = await stateOf(base)
  assert.deepEqual(initial.workTimeouts, { firstResponseSeconds: 180, idleSeconds: 180, totalMinutes: 30 })
  const savedResponse = await post(base + '/work-timeouts', {
    expected: initial.workTimeouts, changes: { idleSeconds: 120 },
  })
  const saved = await json(savedResponse)
  assert.equal(savedResponse.status, 200)
  assert.deepEqual(saved.state.workTimeouts, { firstResponseSeconds: 180, idleSeconds: 120, totalMinutes: 30 })
  assert.deepEqual(store.snapshot('workTimeouts').workTimeouts, { firstResponseSeconds: 180, idleSeconds: 120, totalMinutes: 30 })

  const conflictResponse = await post(base + '/work-timeouts', {
    expected: initial.workTimeouts, changes: { idleSeconds: 60 },
  })
  const conflict = await json(conflictResponse)
  assert.equal(conflictResponse.status, 409)
  assert.equal(conflict.code, 'WORK_TIMEOUT_CONFLICT')
  assert.deepEqual(store.snapshot('workTimeouts').workTimeouts, { firstResponseSeconds: 180, idleSeconds: 120, totalMinutes: 30 })

  const invalidResponse = await post(base + '/work-timeouts', {
    expected: saved.state.workTimeouts, changes: { totalMinutes: 2 },
  })
  const invalid = await json(invalidResponse)
  assert.equal(invalidResponse.status, 400)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.match(invalid.error, /超时/)
})

test('panel clears activities, exposes safe diagnostics and avoids credential leakage', async t => {
  const { base, store } = await fixture(t)
  const before = await stateOf(base)
  assert.ok(before.activities.length >= 0)
  const clearedResponse = await post(base + '/activities/clear', {})
  const cleared = await json(clearedResponse)
  assert.equal(clearedResponse.status, 200)
  assert.equal(cleared.ok, true)
  assert.deepEqual(cleared.state.activities, [])
  assert.deepEqual(store.snapshot('activities').activities, [])

  const diagnosticsResponse = await fetch(base + '/diagnostics')
  const diagnostics = await json(diagnosticsResponse)
  assert.equal(diagnosticsResponse.status, 200)
  assert.equal(diagnostics.ok, true)
  assert.equal(diagnostics.report.plugin, 'dsh-doubao-work')
  assert.equal(diagnostics.report.accountCount, 1)
  assert.equal(typeof diagnostics.report.pausedAccountCount, 'number')
  assert.equal(typeof diagnostics.report.coolingAccountCount, 'number')
  assert.equal(typeof diagnostics.report.modelCount, 'number')
  assert.equal(diagnostics.report.credentialSource, 'local-session')
  assert.doesNotMatch(JSON.stringify(diagnostics), /panel-maintenance-secret|Offline Browser|maintenance-private-user|sessionid=/)
})
