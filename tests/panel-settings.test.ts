import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'vitest'
import { DockService, type ServiceOptions } from '../src/service.js'
import { DockStore } from '../src/store.js'
import { runtimeSettingsFile } from '../src/runtime-settings.js'
import { resetAccountScheduler } from '../src/doubao/request-scheduler.js'
import { recordRequestDiagnostic, resetRequestDiagnostics } from '../src/doubao/request-diagnostics.js'
import type { ModelConfig } from '../src/types.js'

interface PanelSnapshot {
  settings: {
    transport: string; enableImages: boolean; autoRestartRunning: boolean; persisted: boolean
  }
  summary: { imageCount: number; modelCount: number; enabledCount: number }
  connection: { transport: string; directActive: boolean }
  models: Array<{ id: string; multiplier: string | null }>
  requestDiagnostics: Array<{ at: number; kind: string; transport: string; gapMs: number | null; event: string; detail?: string; retryAfterMs?: number }>
}
const readSnapshot = (service: DockService) => service.panelSnapshot() as unknown as PanelSnapshot
const savedState = (result: Record<string, unknown>) => result.state as unknown as PanelSnapshot

const session = { cookie: 'sessionid=panel-settings-fixture', userAgent: 'Offline Browser', capturedAt: '2026-12-07T00:00:00.000Z' }
const work: ModelConfig = { id: 'panel-work', name: 'Panel work model', modelItemKey: '101', mode: 'work', source: 'manual', enabled: true, contextWindow: 128000, maxTokens: 8192, images: true, reasoning: false, tools: true, thinking: 'disabled' }
const seedream: ModelConfig = { ...work, id: 'image-gen', name: '豆包 生图（Seedream）', modelItemKey: '102', source: 'fallback', images: false, tools: false }

function fixture(t: TestContext, options: Partial<ServiceOptions> = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-panel-settings-')), store = new DockStore(directory)
  store.saveSession(session, { userId: 'panel-user', nickname: '离线账号' }, '离线账号', 'manual')
  store.mutate(state => { state.models = [{ ...work, multiplier: '0.50x' }, seedream] })
  const service = new DockService({ store, ...options })
  const dispose = async () => { await service.dispose(); rmSync(directory, { recursive: true, force: true }) }
  t.onTestFinished(dispose)
  return { directory, store, service }
}

test('toggling image input keeps the Seedream entry off and updates the catalog and summary', async t => {
  const { store, service, directory } = fixture(t, { enableImages: true, persistPanelSettings: true })
  const snapshot = readSnapshot(service)
  assert.equal(snapshot.summary.imageCount, 1)
  assert.equal(store.snapshot('models').models.find(model => model.id === 'panel-work')?.multiplier, '0.50x')
  assert.equal(snapshot.models.find(model => model.id === 'panel-work')?.multiplier, '0.50x')
  assert.equal(snapshot.models.find(model => model.id === 'image-gen')?.multiplier, null)

  let saved = savedState(service.updateSettings({ enableImages: false }))
  assert.equal(saved.settings.enableImages, false)
  assert.equal(saved.summary.imageCount, 0)
  assert.deepEqual(store.snapshot('models').models.map(model => model.images), [false, false])
  assert.equal(JSON.parse(readFileSync(runtimeSettingsFile(directory), 'utf8')).enableImages, false)

  // Regression: re-enabling used to assign images:true to image-gen and fail model validation.
  saved = savedState(service.updateSettings({ enableImages: true }))
  const models = store.snapshot('models').models
  assert.equal(models.find(model => model.id === 'panel-work')?.images, true)
  assert.equal(models.find(model => model.id === 'image-gen')?.images, false)
  assert.equal(saved.settings.enableImages, true)
  assert.equal(saved.summary.imageCount, 1)
  assert.equal(JSON.parse(readFileSync(runtimeSettingsFile(directory), 'utf8')).enableImages, true)
})

test('saved panel settings survive a plugin reload and win over Config defaults', async t => {
  const { directory, store, service } = fixture(t, { enableImages: true, persistPanelSettings: true })
  service.updateSettings({ transport: 'direct', enableImages: false, autoRestartRunning: false })
  await service.dispose()

  const reloaded = new DockService({ store, transport: 'auto', enableImages: true, autoRestartRunning: true, persistPanelSettings: true })
  t.onTestFinished(async () => { await reloaded.dispose(); rmSync(directory, { recursive: true, force: true }) })
  assert.deepEqual(readSnapshot(reloaded).settings, {
    transport: 'direct', enableImages: false, autoRestartRunning: false, persisted: true,
  })
  assert.equal(readSnapshot(reloaded).connection.transport, 'direct')
})

test('panel settings reject unknown keys and invalid values without changing state', async t => {
  const { service, directory, store } = fixture(t, { persistPanelSettings: true })
  const before = store.snapshot()
  for (const value of [null, [], { unknown: true }, { transport: 'cdn' }, { enableImages: 'yes' }, { autoRestartRunning: 1 }]) {
    assert.throws(() => service.updateSettings(value), { code: 'INVALID_INPUT' })
  }
  assert.deepEqual(store.snapshot(), before)
  assert.equal(readSnapshot(service).settings.persisted, true)
  let fileExists = true
  try { readFileSync(runtimeSettingsFile(directory)) } catch { fileExists = false }
  assert.equal(fileExists, false, 'rejected edits must not write runtime settings')
})

test('panel snapshot exposes state but never account cookies or request credentials', async t => {
  const { service } = fixture(t)
  const snapshot = JSON.stringify(service.panelSnapshot())
  assert.match(snapshot, /离线账号|"summary"/)
  assert.doesNotMatch(snapshot, /sessionid|cookie|userAgent|secret/i)
})

test('retired burst thresholds are not exposed or accepted', async t => {
  const { directory, store, service } = fixture(t, { persistPanelSettings: true })
  assert.equal('requestBurst' in readSnapshot(service).settings, false)
  assert.equal(readSnapshot(service).settings.persisted, true)
  const before = readSnapshot(service).settings
  for (const value of [
    { requestBurst: { workLimit: 3 } }, { requestBurst: { cooldownMs: 45000 } }, { requestBurst: null },
  ]) assert.throws(() => service.updateSettings(value), { code: 'INVALID_INPUT' })
  assert.deepEqual(readSnapshot(service).settings, before)
  let fileExists = true
  try { readFileSync(runtimeSettingsFile(directory)) } catch { fileExists = false }
  assert.equal(fileExists, false, 'rejected edits must not write runtime settings')
  const saved = savedState(service.updateSettings({ transport: 'direct', enableImages: false, autoRestartRunning: false }))
  assert.deepEqual(saved.settings, { transport: 'direct', enableImages: false, autoRestartRunning: false, persisted: true })
  const file = JSON.parse(readFileSync(runtimeSettingsFile(directory), 'utf8'))
  assert.deepEqual(Object.keys(file).sort(), ['autoRestartRunning', 'enableImages', 'transport'])
  assert.equal(store.snapshot().models[0]?.images, false)
})

test('legacy runtime burst fields are ignored while valid settings still load', async t => {
  const { directory, store, service } = fixture(t, { persistPanelSettings: true })
  await service.dispose()
  writeFileSync(runtimeSettingsFile(directory), JSON.stringify({
    transport: 'direct', enableImages: false, autoRestartRunning: false,
    requestBurst: { workLimit: 1, cooldownMs: 1200000, compactionLimit: 0 },
  }))
  const reloaded = new DockService({ store, persistPanelSettings: true })
  t.onTestFinished(async () => {
    await reloaded.dispose()
    rmSync(directory, { recursive: true, force: true })
  })
  assert.deepEqual(readSnapshot(reloaded).settings, {
    transport: 'direct', enableImages: false, autoRestartRunning: false, persisted: true,
  })
})

test('panel snapshot lists the active account request diagnostics without credentials', async t => {
  resetRequestDiagnostics()
  const { service, store } = fixture(t, { persistPanelSettings: true })
  const account = store.account()
  assert.ok(account)
  recordRequestDiagnostic(account.id, { kind: 'work', transport: 'bridge', event: 'sent' }, 1000)
  recordRequestDiagnostic(account.id, { kind: 'work', transport: 'bridge', event: 'risk', detail: 'RISK_CHALLENGE', retryAfterMs: 5000 }, 3000)
  recordRequestDiagnostic('another-account', { kind: 'light', transport: 'direct', event: 'sent' }, 4000)
  t.onTestFinished(() => { resetRequestDiagnostics(); resetAccountScheduler(account.id) })
  assert.deepEqual(readSnapshot(service).requestDiagnostics, [
    { at: 3000, kind: 'work', transport: 'bridge', gapMs: 2000, event: 'risk', detail: 'RISK_CHALLENGE', retryAfterMs: 5000 },
    { at: 1000, kind: 'work', transport: 'bridge', gapMs: null, event: 'sent' },
  ])
  const snapshot = JSON.stringify(service.panelSnapshot())
  assert.match(snapshot, /RISK_CHALLENGE/)
  assert.doesNotMatch(snapshot, /sessionid|userAgent|another-account/)
})
