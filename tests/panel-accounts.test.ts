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
import { ACCOUNT_BACKUP_FORMAT } from '../src/validation.js'
import type { BrowserLoginManager } from '../src/auth.js'

const now = '2026-12-22T00:00:00.000Z'
const secretA = 'sessionid=panel-accounts-secret-a'
const secretB = 'sessionid=panel-accounts-secret-b'
const secretC = 'sessionid=panel-accounts-secret-c'
const secretBig = 'sessionid=panel-accounts-secret-big; pad=' + 'x'.repeat(32700)
const session = (cookie: string, capturedAt = now) => ({ cookie, userAgent: 'Panel Accounts Browser', capturedAt })

function identityFor(cookie: string): string {
  if (cookie.includes('secret-big')) return 'panel-accounts-user-big'
  if (cookie.includes('secret-c')) return 'panel-accounts-user-c'
  if (cookie.includes('secret-a')) return 'panel-accounts-user-a'
  return 'panel-accounts-user-b'
}

async function fixture(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-panel-accounts-'))
  const store = new DockStore(directory)
  const first = store.saveSession(session(secretA), { userId: 'panel-accounts-user-a', nickname: '验证昵称 A' }, '账号A', 'local')
  const second = store.saveSession(session(secretB), { userId: 'panel-accounts-user-b', nickname: '验证昵称 B' }, '账号B', 'manual')
  store.mutate(state => { state.activeAccountId = first.id; state.autoSwitch = false; state.accountPoolIds = [] })
  let identityCalls = 0
  const client = (account: { session: { cookie: string } }) => ({
    getIdentity: async () => {
      identityCalls++
      return { userId: identityFor(account.session.cookie), nickname: '在线验证昵称' }
    },
    getQuota: async () => ({ available: 10, windows: [], updatedAt: now }),
  }) as unknown as DoubaoClient
  const service = new DockService({
    store,
    accountSwitchSupported: true,
    createClient: client,
    checkinStatusBrowser: async () => ({ status: 'pending' }),
  })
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
  return { base, first, second, identityCalls: () => identityCalls }
}

const post = (url: string, body: unknown = {}) => fetch(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})
const json = async (response: Response) => await response.json() as Record<string, any>
const stateOf = async (base: string) => await json(await fetch(base + '/state'))

test('panel account state lists safe summaries, activates locally and renames without leaking sessions', async t => {
  const { base, first, second, identityCalls } = await fixture(t)
  const initial = await stateOf(base)
  assert.equal(initial.activeAccountId, first.id)
  assert.equal(initial.account.id, first.id)
  assert.deepEqual(initial.accounts.map((account: { label: string }) => account.label), ['账号A', '账号B'])
  assert.equal(initial.accounts.every((account: { verified: boolean }) => account.verified), true)
  assert.equal(initial.accountSwitchSupported, true)
  assert.equal(initial.autoSwitch, false)
  assert.deepEqual(initial.accountPoolIds, [])
  const initialText = JSON.stringify(initial)
  assert.doesNotMatch(initialText, /panel-accounts-secret|Panel Accounts Browser/)
  assert.equal(identityCalls(), 0, 'listing or local activation must not call upstream identity')

  const activatedResponse = await post(base + '/accounts/activate', { id: second.id })
  const activated = await json(activatedResponse)
  assert.equal(activatedResponse.status, 200)
  assert.equal(activated.ok, true)
  assert.equal(activated.state.activeAccountId, second.id)
  assert.equal(activated.state.account.id, second.id)
  assert.equal(activated.state.account.label, '账号B')
  assert.equal(activated.desktopSynced, undefined)
  assert.doesNotMatch(JSON.stringify(activated), /panel-accounts-secret|Panel Accounts Browser/)

  const renamedResponse = await post(base + '/accounts/save', { id: second.id, label: '账号B改名' })
  const renamed = await json(renamedResponse)
  assert.equal(renamedResponse.status, 200)
  assert.equal(renamed.state.account.label, '账号B改名')
  assert.equal(renamed.state.accounts.find((account: { id: string }) => account.id === second.id).label, '账号B改名')
  assert.equal(renamed.state.accounts.find((account: { id: string }) => account.id === first.id).label, '账号A')

  const invalidRename = await post(base + '/accounts/save', { id: second.id, label: '   ' })
  const invalid = await json(invalidRename)
  assert.equal(invalidRename.status, 400)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.equal(identityCalls(), 0)
})

test('panel toggles account auto-selection and pool membership with validation', async t => {
  const { base, first, second } = await fixture(t)
  const enabledResponse = await post(base + '/accounts/auto-switch', { enabled: true, accountIds: [first.id] })
  const enabled = await json(enabledResponse)
  assert.equal(enabledResponse.status, 200)
  assert.equal(enabled.state.autoSwitch, true)
  assert.deepEqual(enabled.state.accountPoolIds, [first.id])

  const addedResponse = await post(base + '/accounts/auto-switch', { accountIds: [first.id, second.id] })
  const added = await json(addedResponse)
  assert.equal(addedResponse.status, 200)
  assert.equal(added.state.autoSwitch, true)
  assert.deepEqual(added.state.accountPoolIds, [first.id, second.id])

  const invalidResponse = await post(base + '/accounts/auto-switch', { accountIds: [] })
  const invalid = await json(invalidResponse)
  assert.equal(invalidResponse.status, 400)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.match(invalid.error, /至少保留一个入池账号/)
  assert.deepEqual((await stateOf(base)).accountPoolIds, [first.id, second.id])

  const disabledResponse = await post(base + '/accounts/auto-switch', { enabled: false })
  const disabled = await json(disabledResponse)
  assert.equal(disabledResponse.status, 200)
  assert.equal(disabled.state.autoSwitch, false)
  assert.deepEqual(disabled.state.accountPoolIds, [first.id, second.id])
})

test('panel exports backup only on the explicit route and imports large backups without returning session secrets', async t => {
  const { base, first, second, identityCalls } = await fixture(t)
  const exportedResponse = await post(base + '/accounts/export', {})
  const exported = await json(exportedResponse)
  assert.equal(exportedResponse.status, 200)
  assert.equal(exported.ok, true)
  assert.equal(exported.backup.format, ACCOUNT_BACKUP_FORMAT)
  assert.equal(exported.backup.accounts.length, 2)
  assert.equal(exported.backup.accounts[0].session.cookie, secretA)
  assert.equal(exported.backup.accounts[1].session.cookie, secretB)
  assert.doesNotMatch(JSON.stringify(await stateOf(base)), /panel-accounts-secret/)

  const backup = {
    format: ACCOUNT_BACKUP_FORMAT,
    version: 1,
    exportedAt: now,
    accounts: [
      { label: '导入账号C', session: session(secretC) },
      { label: '账号A更新', session: session(secretA) },
      { label: '大备份账号', session: session(secretBig) },
    ],
  }
  const requestBody = JSON.stringify({ backup })
  assert.ok(Buffer.byteLength(requestBody) > 32 * 1024, 'fixture must exceed the generic 32 KiB panel body limit')
  const importedResponse = await fetch(base + '/accounts/import-file', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: requestBody,
  })
  const imported = await json(importedResponse)
  assert.equal(importedResponse.status, 200)
  assert.equal(imported.ok, true)
  assert.deepEqual([imported.added, imported.updated, imported.failed], [2, 1, 0])
  assert.deepEqual(imported.results.map((item: { label: string; ok: boolean }) => [item.label, item.ok]), [['导入账号C', true], ['账号A更新', true], ['大备份账号', true]])
  assert.equal(imported.state.accounts.length, 4)
  assert.equal(imported.state.account.id, first.id, 'backup import must preserve the active account')
  assert.equal(imported.state.account.label, '账号A更新')
  assert.equal(imported.state.accounts.find((account: { label: string }) => account.label === '账号A更新').verified, true)
  assert.ok(identityCalls() >= 3)
  const importedText = JSON.stringify(imported)
  assert.doesNotMatch(importedText, /panel-accounts-secret|Panel Accounts Browser|大备份账号.*pad=|x{200}/)

  const removedResponse = await post(base + '/accounts/remove', { id: second.id })
  const removed = await json(removedResponse)
  assert.equal(removedResponse.status, 200)
  assert.equal(removed.ok, true)
  assert.equal(removed.state.accounts.length, 3)
  assert.equal(removed.state.account.id, first.id, 'removing the active account selects the first remaining account')
  assert.equal(removed.state.accounts.some((account: { id: string }) => account.id === second.id), false)
  assert.doesNotMatch(JSON.stringify(removed), /panel-accounts-secret|Panel Accounts Browser/)
})

test('panel exposes browser login status, start and cancel routes', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-panel-login-'))
  const store = new DockStore(directory)
  store.saveSession(session(secretA), { userId: 'panel-login-user-a', nickname: '登录测试账号' }, '已有账号', 'local')
  let current = { state: 'idle', message: '尚未开始登录' }
  const calls: string[] = []
  const fakeLogin = {
    status: () => ({ ...current }),
    start: () => {
      calls.push('start')
      current = { state: 'starting', message: '正在打开独立登录浏览器…' }
      return { ...current }
    },
    cancel: async () => {
      calls.push('cancel')
      current = { state: 'cancelled', message: '已取消登录，未保存未完成的会话。' }
      return { ...current }
    },
  } as unknown as BrowserLoginManager
  const service = new DockService({ store, createLogin: () => fakeLogin })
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

  const statusResponse = await fetch(base + '/login/status')
  const status = await json(statusResponse)
  assert.equal(statusResponse.status, 200)
  assert.equal(status.ok, true)
  assert.equal(status.login.state, 'idle')
  assert.equal(status.state, 'idle')

  const startedResponse = await post(base + '/login/start', { label: '新账号' })
  const started = await json(startedResponse)
  assert.equal(startedResponse.status, 200)
  assert.equal(started.ok, true)
  assert.equal(started.login.state, 'starting')
  assert.ok(started.state && Array.isArray(started.state.accounts), 'start response includes the current panel snapshot')
  assert.deepEqual(calls, ['start'])

  const cancelledResponse = await post(base + '/login/cancel', {})
  const cancelled = await json(cancelledResponse)
  assert.equal(cancelledResponse.status, 200)
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.login.state, 'cancelled')
  assert.ok(cancelled.state && Array.isArray(cancelled.state.accounts))
  assert.deepEqual(calls, ['start', 'cancel'])

  const invalidStart = await post(base + '/login/start', { label: '超长名称'.repeat(30) })
  const invalid = await json(invalidStart)
  assert.equal(invalidStart.status, 400)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.deepEqual(calls, ['start', 'cancel'])
})
