import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'

const bridgeMocks = vi.hoisted(() => ({
  ensureBridge: vi.fn(),
  waitForDesktopSignerReady: vi.fn(),
}))
vi.mock('../src/doubao/bridge.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/doubao/bridge.js')>()
  return {
    ...actual,
    ensureBridge: bridgeMocks.ensureBridge,
    waitForDesktopSignerReady: bridgeMocks.waitForDesktopSignerReady,
  }
})

import { DockService } from '../src/service.js'
import { DockStore } from '../src/store.js'

test('a desktop signer that never becomes ready fails the manual refresh clearly and records the failure', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-sync-ready-timeout-'))
  const store = new DockStore(directory)
  store.saveSession(
    { cookie: 'sessionid=ready-timeout-fixture', userAgent: 'Test Agent', capturedAt: '2026-12-22T00:00:00.000Z' },
    { userId: 'ready-timeout-user' }, '超时测试账号', 'local',
  )
  bridgeMocks.ensureBridge.mockReset()
  bridgeMocks.waitForDesktopSignerReady.mockReset()
  bridgeMocks.ensureBridge.mockResolvedValue(true)
  bridgeMocks.waitForDesktopSignerReady.mockResolvedValue(false)
  const service = new DockService({ store, transport: 'bridge' })
  t.onTestFinished(async () => {
    await service.dispose()
    rmSync(directory, { recursive: true, force: true })
  })

  await assert.rejects(service.refreshFromPanel(), (error: unknown) => {
    assert.ok(error instanceof Error)
    assert.match(error.message, /20 秒内未就绪/)
    assert.match(error.message, /打开工作页面/)
    return true
  })
  expect(bridgeMocks.ensureBridge).toHaveBeenCalledTimes(1)
  expect(bridgeMocks.waitForDesktopSignerReady).toHaveBeenCalledTimes(1)
  expect(bridgeMocks.waitForDesktopSignerReady).toHaveBeenCalledWith(9222, expect.objectContaining({ timeoutMs: 20_000 }))
  const activities = store.snapshot().activities
  const failed = activities[0]
  assert.ok(failed)
  assert.equal(failed.action, 'account.desktop')
  assert.equal(failed.status, 'error')
  assert.equal(failed.category, 'account')
  assert.equal(failed.detail, '豆包桌面客户端已连接，但工作页面在 20 秒内未就绪。请确认客户端已登录并打开工作页面后重试同步。')
  assert.equal(store.snapshot().activeAccountId !== null, true, 'the saved session must remain usable after a failed manual refresh')
})
