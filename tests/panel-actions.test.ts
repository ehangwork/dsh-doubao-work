import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, vi, type TestContext } from 'vitest'
import { DockService, checkinDate, type ServiceOptions } from '../src/service.js'
import { DockStore } from '../src/store.js'
import { handlePanelHttp, PANEL_PREFIX } from '../src/panel-http.js'
import type { DoubaoClient } from '../src/doubao/client.js'
import type { ModelConfig, QuotaSummary } from '../src/types.js'

const session = { cookie: 'sessionid=panel-actions-secret', userAgent: 'Offline Browser', capturedAt: '2026-12-07T00:00:00.000Z' }
const model: ModelConfig = { id: 'panel-model', name: 'Panel model', modelItemKey: '101', mode: 'work', source: 'manual', enabled: true, contextWindow: 128000, maxTokens: 8192, images: true, reasoning: false, tools: true, thinking: 'disabled' }

function defaultQuota(): QuotaSummary {
  return {
    planName: '标准套餐',
    available: 8042,
    expiringSoon: 5942,
    windows: [
      { name: '套餐积分', total: 2100, used: 0, remaining: 2100, unit: '积分' },
      { name: '活动赠送额度', total: 6000, used: 58, remaining: 5942, unit: '积分', resetAt: new Date(Date.now() + 86400000).toISOString() },
    ],
    updatedAt: new Date().toISOString(),
  }
}

interface FixtureOptions {
  getQuota?: () => Promise<QuotaSummary>
  checkin?: () => Promise<{ status: 'success' | 'already' | 'unavailable'; reward?: number; message?: string }>
  status?: ServiceOptions['checkinStatusBrowser']
  setup?: (store: DockStore, id: string) => void
}

async function fixture(t: TestContext, options: FixtureOptions = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-panel-actions-'))
  const store = new DockStore(directory)
  const { id } = store.saveSession(session, { userId: 'panel-actions-user', nickname: '离线账号' }, '离线账号', 'manual')
  store.mutate(state => { state.models = [model] })
  options.setup?.(store, id)
  let quotaReads = 0, checkinCalls = 0, statusCalls = 0
  const quotaOptions: Array<{ prepareBridge?: boolean }> = []
  const client = {
    getQuota: async (requestOptions: { prepareBridge?: boolean } = {}) => {
      quotaReads++
      quotaOptions.push({ prepareBridge: requestOptions.prepareBridge })
      return options.getQuota ? options.getQuota() : defaultQuota()
    },
    checkin: async () => {
      checkinCalls++
      return options.checkin ? options.checkin() : { status: 'success' as const, reward: 20 }
    },
    listModels: async () => [model],
  } as unknown as DoubaoClient
  const service = new DockService({
    store,
    createClient: () => client,
    checkinForTests: true,
    checkinStatusBrowser: async input => {
      statusCalls++
      return options.status ? options.status(input) : { status: 'pending' as const, message: '官方活动显示今日尚未签到。' }
    },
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
  return {
    directory, store, service, base, id,
    quotaReads: () => quotaReads,
    quotaOptions,
    checkinCalls: () => checkinCalls,
    statusCalls: () => statusCalls,
  }
}

const post = (url: string, body: unknown = {}) => fetch(url, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
})
const json = async (response: Response) => await response.json() as Record<string, any>

test('panel quota routes show live balance and manual refresh forces a fresh upstream read', async t => {
  let calls = 0
  const f = await fixture(t, {
    getQuota: async () => {
      calls++
      return calls === 1 ? defaultQuota() : {
        planName: '标准套餐', available: 125, windows: [{ name: '套餐积分', total: 200, used: 75, remaining: 125, unit: '积分' }], updatedAt: new Date().toISOString(),
      }
    },
  })
  const firstResponse = await fetch(f.base + '/quota')
  const first = await json(firstResponse)
  assert.equal(firstResponse.status, 200)
  assert.equal(first.ok, true)
  assert.equal(first.accountId, f.id)
  assert.equal(first.quota.available, 8042)
  assert.equal(first.quota.expiringSoon, 5942)
  assert.deepEqual(first.quota.windows.map((item: { name: string }) => item.name), ['套餐积分', '活动赠送额度'])
  assert.doesNotMatch(JSON.stringify(first), /sessionid|cookie|userAgent/i)
  assert.equal(f.quotaReads(), 1)

  const cached = await json(await fetch(f.base + '/quota'))
  assert.equal(cached.quota.available, 8042)
  assert.equal(f.quotaReads(), 1, 'a second poll within the cache window reuses the stored balance')

  const refreshedResponse = await post(f.base + '/quota/refresh')
  const refreshed = await json(refreshedResponse)
  assert.equal(refreshedResponse.status, 200)
  assert.equal(refreshed.quota.available, 125)
  assert.equal(f.quotaReads(), 2)
  assert.equal(f.quotaOptions[1].prepareBridge, true)
  assert.equal(f.store.snapshot('quota').quota[f.id].available, 125)
  assert.equal(f.store.snapshot('activities').activities.some(activity => activity.action === 'quota.refresh' && activity.status === 'success'), true)
})

test('panel check-in claims once, refreshes the balance, and reports a repeated click as already signed', async t => {
  let quota = 100
  const f = await fixture(t, {
    checkin: async () => ({ status: 'success', reward: 25 }),
    getQuota: async () => {
      quota += 25
      return { planName: '标准套餐', available: quota, windows: [{ name: '活动赠送额度', remaining: quota, unit: '积分' }], updatedAt: new Date().toISOString() }
    },
  })
  const response = await post(f.base + '/checkin')
  const body = await json(response)
  assert.equal(response.status, 200)
  assert.equal(body.ok, true)
  assert.equal(f.checkinCalls(), 1)
  assert.equal(body.checkin.status, 'success')
  assert.equal(body.checkin.reward, 25)
  assert.equal(body.state.checkin.status, 'success')
  assert.equal(body.state.checkin.date, body.state.checkinToday)
  assert.equal(body.state.quota.available, 125)
  assert.doesNotMatch(JSON.stringify(body), /sessionid|cookie|userAgent/i)

  const repeatedResponse = await post(f.base + '/checkin')
  const repeated = await json(repeatedResponse)
  assert.equal(repeatedResponse.status, 200)
  assert.equal(f.checkinCalls(), 1, 'a completed claim must never be submitted twice')
  assert.equal(repeated.checkin.status, 'already')
  assert.equal(repeated.state.quota.available, 125)
  assert.equal(f.store.snapshot('activities').activities.filter(activity => activity.action === 'checkin.manual' && activity.status === 'success').length, 2)
})

test('panel refuses to replay an unresolved claim until read-only status confirms a safe retry', async t => {
  const f = await fixture(t, {
    checkin: async () => ({ status: 'success', reward: 20 }),
    status: async () => ({ status: 'pending', message: '官方活动显示今日尚未签到。' }),
  })
  f.store.mutate(state => {
    state.checkins[f.id] = {
      date: checkinDate(), checkedAt: new Date(Date.now() - 1000).toISOString(), status: 'error', code: 'CHECKIN_UNCONFIRMED',
      message: '签到请求结果尚未确认，请先在官方页面核对。', attempts: 1,
    }
  })
  const blockedResponse = await post(f.base + '/checkin')
  const blocked = await json(blockedResponse)
  assert.equal(blockedResponse.status, 409)
  assert.equal(blocked.ok, false)
  assert.equal(blocked.code, 'CHECKIN_REVIEW_REQUIRED')
  assert.equal(f.checkinCalls(), 0, 'the review barrier must stop a second claim before it reaches the client')

  const checkedResponse = await post(f.base + '/checkin/status')
  const checked = await json(checkedResponse)
  assert.equal(checkedResponse.status, 200)
  assert.equal(checked.ok, true)
  assert.equal(checked.confirmedPending, true)
  assert.equal(checked.state.checkinCheck.status, 'pending')
  assert.equal(checked.state.checkinPlan.state, 'retry')
  assert.equal(f.statusCalls(), 1)
  assert.equal(f.checkinCalls(), 0, 'status inspection is read-only')

  const retriedResponse = await post(f.base + '/checkin')
  const retried = await json(retriedResponse)
  assert.equal(retriedResponse.status, 200)
  assert.equal(f.checkinCalls(), 1)
  assert.equal(retried.checkin.status, 'success')
  assert.equal(retried.state.checkin.status, 'success')
})

test('panel check-in failures return safe public errors and leave a visible review state', async t => {
  const f = await fixture(t, {
    checkin: async () => { throw new Error('private upstream detail should never leak') },
  })
  const response = await post(f.base + '/checkin')
  const body = await json(response)
  assert.equal(response.status, 502)
  assert.equal(body.ok, false)
  assert.equal(body.code, 'UPSTREAM_ERROR')
  assert.doesNotMatch(JSON.stringify(body), /private upstream detail|sessionid|cookie/i)
  const state = await json(await fetch(f.base + '/state'))
  assert.equal(state.checkin.status, 'error')
  assert.equal(state.checkin.code, 'UPSTREAM_ERROR')
  assert.equal(state.checkinPlan.state, 'review')
  const blocked = await json(await post(f.base + '/checkin'))
  assert.equal(blocked.code, 'CHECKIN_REVIEW_REQUIRED')
  assert.equal(f.checkinCalls(), 1)
})

test('panel persists the auto check-in toggle and rejects non-boolean values', async t => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-05T00:30:00Z') })
  t.onTestFinished(() => { vi.useRealTimers() })
  const f = await fixture(t)
  const enabledResponse = await post(f.base + '/checkin/settings', { enabled: true })
  const enabled = await json(enabledResponse)
  assert.equal(enabledResponse.status, 200)
  assert.equal(enabled.ok, true)
  assert.equal(enabled.state.autoCheckin, true)
  assert.equal(f.store.snapshot('autoCheckin').autoCheckin, true)
  assert.equal(new DockStore(f.directory).snapshot('autoCheckin').autoCheckin, true)
  assert.equal(f.checkinCalls(), 0, '08:30 Beijing is before the automatic check-in window')

  const invalidResponse = await post(f.base + '/checkin/settings', { enabled: 'yes' })
  const invalid = await json(invalidResponse)
  assert.equal(invalidResponse.status, 400)
  assert.equal(invalid.ok, false)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.equal(f.store.snapshot('autoCheckin').autoCheckin, true)

  const disabledResponse = await post(f.base + '/checkin/settings', { enabled: false })
  const disabled = await json(disabledResponse)
  assert.equal(disabledResponse.status, 200)
  assert.equal(disabled.state.autoCheckin, false)
  assert.equal(f.store.snapshot('autoCheckin').autoCheckin, false)
  assert.equal(new DockStore(f.directory).snapshot('autoCheckin').autoCheckin, false)
  assert.equal(f.checkinCalls(), 0)
})

test('panel check-in routes can target one saved account without switching the active account', async t => {
  let statusUser = ''
  const f = await fixture(t, {
    checkin: async () => ({ status: 'success', reward: 12 }),
    setup: (store, id) => {
      store.saveSession({ ...session, cookie: 'sessionid=panel-actions-second-secret' }, { userId: 'panel-actions-user-2', nickname: '第二账号' }, '第二账号', 'manual')
      store.mutate(state => { state.activeAccountId = id })
    },
    status: async input => {
      statusUser = input.expectedUserId ?? ''
      return { status: 'pending', message: '官方活动显示今日尚未签到。' }
    },
  })
  const accounts = f.store.snapshot('accounts').accounts
  const second = accounts.find(account => account.id !== f.id)
  assert.ok(second)
  assert.equal(f.store.snapshot('activeAccountId').activeAccountId, f.id)

  const checked = await json(await post(f.base + '/checkin/status', { id: second.id }))
  assert.equal(checked.ok, true)
  assert.equal(checked.accountId, second.id)
  assert.equal(checked.checkinCheck.status, 'pending')
  assert.equal(statusUser, 'panel-actions-user-2')
  assert.equal(checked.state.checkinCheck, null, 'the active account status is untouched')
  assert.equal(checked.state.accounts.find((row: { id: string }) => row.id === second.id).checkinCheck.status, 'pending')
  assert.equal(f.checkinCalls(), 0)

  const claimed = await json(await post(f.base + '/checkin', { id: second.id }))
  assert.equal(claimed.ok, true)
  assert.equal(claimed.accountId, second.id)
  assert.equal(claimed.checkin.status, 'success')
  assert.equal(f.checkinCalls(), 1)
  assert.equal(claimed.state.checkin, null, 'checking in a second account does not claim for the active account')
  assert.equal(claimed.state.accounts.find((row: { id: string }) => row.id === second.id).checkin.status, 'success')
  assert.equal(f.store.snapshot('activeAccountId').activeAccountId, f.id)
  assert.doesNotMatch(JSON.stringify(claimed), /sessionid|cookie|userAgent/i)

  const missing = await json(await post(f.base + '/checkin', { id: 'missing-account' }))
  assert.equal(missing.ok, false)
  assert.equal(missing.code, 'INVALID_INPUT')
  const invalid = await json(await post(f.base + '/checkin/status', { id: 7 }))
  assert.equal(invalid.ok, false)
  assert.equal(invalid.code, 'INVALID_INPUT')
  assert.equal(f.checkinCalls(), 1)
  assert.equal(f.statusCalls(), 1)
})

test('panel runs a manual check-in batch across saved accounts and returns a safe summary', async t => {
  const f = await fixture(t, {
    checkin: async () => ({ status: 'success', reward: 9 }),
    setup: (store, id) => {
      store.saveSession({ ...session, cookie: 'sessionid=panel-actions-second-secret' }, { userId: 'panel-actions-user-2', nickname: '第二账号' }, '第二账号', 'manual')
      store.mutate(state => { state.activeAccountId = id })
    },
  })
  assert.equal(f.store.snapshot('accounts').accounts.length, 2)
  const response = await post(f.base + '/checkin/all')
  const body = await json(response)
  assert.equal(response.status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.succeeded, 2)
  assert.equal(body.failed, 0)
  assert.equal(body.skipped, 0)
  assert.equal(body.reviewCount, 0)
  assert.equal(body.blockedCount, 0)
  assert.equal(body.results.length, 2)
  assert.equal(f.checkinCalls(), 2)
  assert.equal(body.state.checkin.status, 'success')
  assert.equal(body.state.accounts.every((row: { checkin?: { status: string } }) => row.checkin?.status === 'success'), true)
  assert.doesNotMatch(JSON.stringify(body), /sessionid|cookie|userAgent/i)
})

test('panel confirmation routes relay official-client waiting cards and require an explicit session-scoped decision', async t => {
  const f = await fixture(t)
  const sessionId = 'panel-confirmation-session'
  const initial = await json(await fetch(`${f.base}/confirmation?sessionId=${sessionId}`))
  assert.deepEqual(initial.pending, [])
  assert.deepEqual(initial.cards, [])

  const handledWait = f.service.workConfirmations.wait(sessionId, f.id, { label: '申请权限', title: '读取工作区' }, new AbortController().signal)
  const polled = await json(await fetch(`${f.base}/confirmation?sessionId=${sessionId}`))
  assert.equal(polled.cards.length, 1)
  assert.equal(polled.cards[0].label, '申请权限')
  assert.equal(polled.cards[0].title, '读取工作区')
  assert.equal(polled.cards[0].id.length > 0, true)

  const wrongSession = await post(`${f.base}/confirmation/answer`, { id: polled.cards[0].id, sessionId: 'other-session', action: 'handled' })
  assert.equal(wrongSession.status, 409)
  const invalid = await post(`${f.base}/confirmation/answer`, { id: polled.cards[0].id, sessionId, action: 'allow' })
  assert.equal(invalid.status, 400)
  const handled = await post(`${f.base}/confirmation/answer`, { id: polled.cards[0].id, sessionId, action: 'handled' })
  assert.equal(handled.status, 200)
  assert.equal(await handledWait, 'handled')
  const cleared = await json(await fetch(`${f.base}/confirmation?sessionId=${sessionId}`))
  assert.deepEqual(cleared.cards, [])
  const duplicate = await post(`${f.base}/confirmation/answer`, { id: polled.cards[0].id, sessionId, action: 'handled' })
  assert.equal(duplicate.status, 409)

  const stoppedWait = f.service.workConfirmations.wait(sessionId, f.id, { label: '请求确认操作' }, new AbortController().signal)
  const second = await json(await fetch(`${f.base}/confirmation?sessionId=${sessionId}`))
  assert.equal(second.cards.length, 1)
  const stopped = await post(`${f.base}/confirmation/answer`, { id: second.cards[0].id, sessionId, action: 'stop' })
  assert.equal(stopped.status, 200)
  assert.equal(await stoppedWait, 'stop')
})
