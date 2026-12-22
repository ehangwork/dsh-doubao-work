import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'vitest'

function loadClient() {
  const source = readFileSync(join(process.cwd(), 'client.js'), 'utf8')
  let definition: { factory: (require: (name: string) => unknown) => { apply: (ctx: unknown) => void; __test: Record<string, any> } } | undefined
  const window = { __ModuleLoader__: { load: (value: typeof definition) => { definition = value } } }
  const reactStub = {
    createElement: (..._args: unknown[]) => null,
    Fragment: Symbol('Fragment'),
    useState: (value: unknown) => [value, () => {}],
    useEffect: () => {},
    useCallback: (callback: unknown) => callback,
    useRef: (value: unknown) => ({ current: value }),
  }
  new Function('window', source)(window)
  assert.ok(definition)
  return definition.factory(name => {
    if (name === 'react') return reactStub
    throw new Error(`unexpected client dependency: ${name}`)
  })
}

const client = loadClient()
const { formatCredits, quotaWindowView, checkinView, selectedProviderOf, composerCreditsSnapshot } = client.__test
const today = '2026-12-21'

test('the verification waiting card is distinct from an upstream approval', () => {
  const view = client.__test.confirmationView({ kind: 'verification' })
  assert.equal(view.verification, true)
  assert.equal(view.aria, '豆包安全验证')
  assert.equal(view.kicker, '豆包安全验证')
  assert.match(view.note, /官方页面/)
  assert.match(view.note, /继续/)
  assert.match(view.busyLabel, /继续/)
  const approval = client.__test.confirmationView({ title: '允许打开计算器吗？' })
  assert.equal(approval.verification, false)
  assert.equal(approval.aria, '豆包请求确认操作或授权')
  assert.equal(approval.kicker, '豆包请求确认')
})

test('login state copy distinguishes a saved account from an active browser verification', () => {
  const { loginStateText } = client.__test
  assert.equal(loginStateText({ account: { id: 'acct', source: 'local', capturedAt: '2026-12-22T02:00:00.000Z' }, loginState: 'idle' }), '已保存登录态')
  assert.equal(loginStateText({ account: { id: 'acct' }, loginState: 'success' }), '登录态已确认')
  assert.equal(loginStateText({ account: { id: 'acct' }, loginState: 'waiting' }), '验证中')
  assert.equal(loginStateText({ account: { id: 'acct' }, loginState: 'error' }), '上次同步失败')
  assert.equal(loginStateText({ account: null, loginState: 'idle' }), '待同步')
})

test('request errors keep the server status, business code and payload', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({
      ok: false, error: '模型配置已更新，请加载最新配置后重新调整。', code: 'MODEL_CONFIG_CONFLICT',
    }), { status: 409, headers: { 'content-type': 'application/json' } })) as typeof fetch
    await assert.rejects(client.__test.request('/models/save', {}), (failure: any) => {
      assert.equal(failure.message, '模型配置已更新，请加载最新配置后重新调整。')
      assert.equal(failure.status, 409)
      assert.equal(failure.code, 'MODEL_CONFIG_CONFLICT')
      assert.equal(failure.payload.code, 'MODEL_CONFIG_CONFLICT')
      return true
    })
    globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, value: 1 }), { status: 200 })) as typeof fetch
    assert.deepEqual(await client.__test.request('/state'), { ok: true, value: 1 })
  } finally {
    globalThis.fetch = originalFetch
  }
  const { createRequestError } = client.__test
  const network = createRequestError('无法连接', 0, 'NETWORK')
  assert.equal(network.status, 0)
  assert.equal(network.code, 'NETWORK')
})

test('transport descriptions mention client startup and page readiness instead of requiring a pre-opened port', () => {
  const { transportDesc } = client.__test
  assert.match(transportDesc('auto'), /直连/)
  assert.match(transportDesc('auto'), /启动/)
  assert.match(transportDesc('auto'), /页面就绪/)
  assert.match(transportDesc('bridge'), /未运行时.*启动/)
  assert.match(transportDesc('bridge'), /自动重启/)
  assert.match(transportDesc('direct'), /不启动/)
})

test('request protection draft validation and diagnostic labels stay explicit', () => {
  const { validateBurstDraft, burstDraftPayload, burstDraftDirty, requestDiagnosticText, REQUEST_BURST_FIELDS } = client.__test
  assert.equal(REQUEST_BURST_FIELDS.length, 5)
  const saved = { workWindowMs: 60000, workLimit: 10, compactionWindowMs: 180000, compactionLimit: 2, cooldownMs: 120000 }
  assert.equal(validateBurstDraft(saved), '')
  assert.equal(validateBurstDraft({ ...saved, workLimit: '12' }), '')
  assert.match(validateBurstDraft({ ...saved, workLimit: '0' }), /正整数/)
  assert.match(validateBurstDraft({ ...saved, cooldownMs: '1.5' }), /正整数/)
  assert.match(validateBurstDraft({ ...saved, compactionLimit: '' }), /正整数/)
  assert.match(validateBurstDraft({ ...saved, workWindowMs: '9007199254740993' }), /正整数/)
  assert.match(validateBurstDraft(null), /无效/)
  assert.deepEqual(burstDraftPayload({ ...saved, workLimit: '12' }), { ...saved, workLimit: 12 })
  assert.equal(burstDraftDirty(saved, { ...saved, workLimit: '10' }), false)
  assert.equal(burstDraftDirty({ ...saved, workLimit: '11' }, saved), true)
  assert.match(requestDiagnosticText({ at: Date.UTC(2026, 11, 22, 3, 0), kind: 'work', transport: 'bridge', gapMs: 1500, event: 'sent' }), /重请求.*桥接.*1\.50s.*已发送/)
  assert.match(requestDiagnosticText({ at: Date.UTC(2026, 11, 22, 3, 0), kind: 'compaction', transport: 'direct', gapMs: null, event: 'cooldown', detail: '原因', retryAfterMs: 120000 }), /压缩.*直连.*间隔 —.*本地冷却.*原因.*120\.0s/)
  assert.match(requestDiagnosticText({ at: Date.UTC(2026, 11, 22, 3, 0), kind: 'light', transport: 'fixture', gapMs: 500, event: 'risk', detail: 'RISK_CHALLENGE' }), /轻请求.*测试夹具.*500ms.*风控\/限流.*RISK_CHALLENGE/)
})

test('quota formatting shows balance details and percentage windows without inventing data', () => {
  assert.equal(formatCredits(8042), '8,042')
  assert.equal(formatCredits(12.5), '12.5')
  assert.equal(formatCredits(undefined), '—')
  const points = quotaWindowView({ name: '活动赠送额度', total: 6000, used: 58, remaining: 5942, unit: '积分', resetAt: '2026-12-28T00:00:00.000Z' })
  assert.equal(points.name, '活动赠送额度')
  assert.equal(points.value, '剩余 5,942 积分')
  assert.match(points.sub, /已用 58 \/ 6,000 积分/)
  assert.match(points.sub, /重置/)
  assert.ok(points.percent !== null && points.percent > 99 && points.percent < 100)
  const percent = quotaWindowView({ name: '5 小时额度', total: 100, used: 25, remaining: 75, unit: '%' })
  assert.equal(percent.value, '剩余 75%')
  assert.equal(percent.sub, '已用 25% / 100%')
  assert.equal(percent.percent, 75)
  const partial = quotaWindowView({ name: '套餐积分', remaining: 20 })
  assert.equal(partial.value, '剩余 20')
  assert.equal(partial.sub, '')
  assert.equal(partial.percent, null)
})

test('checkin status covers signed, unavailable, review, retry, pending, and disabled states', () => {
  const base = {
    account: { id: 'acct' }, checkinToday: today, checkinEnabled: true, autoCheckin: false,
    checkin: null, checkinCheck: null, checkinPlan: null,
  }
  assert.equal(checkinView({ ...base, account: null }).canCheckin, false)
  assert.equal(checkinView(base).badge, '状态待核对')
  assert.equal(checkinView(base).canCheckin, true)
  assert.equal(checkinView({ ...base, checkinCheck: { date: today, status: 'pending', message: '官方活动显示今日尚未签到。' } }).badge, '今日未签')
  assert.equal(checkinView({ ...base, checkin: { date: today, status: 'success', reward: 30 } }).badge, '今日已签')
  assert.match(checkinView({ ...base, checkin: { date: today, status: 'success', reward: 30 } }).message, /30/)
  assert.equal(checkinView({ ...base, checkin: { date: '2026-12-20', status: 'success', reward: 30 } }).badge, '状态待核对', 'yesterday\'s claim never marks today as signed')
  assert.equal(checkinView({ ...base, checkin: { date: today, status: 'unavailable' } }).badge, '今日无活动')
  const review = checkinView({
    ...base,
    checkin: { date: today, status: 'error', code: 'CHECKIN_UNCONFIRMED', message: '签到结果待核对。' },
    checkinPlan: { state: 'review' },
  })
  assert.equal(review.badge, '待核对')
  assert.equal(review.canCheckin, false)
  assert.equal(review.inspect, true)
  const retry = checkinView({
    ...base,
    autoCheckin: true,
    checkin: { date: today, status: 'error', code: 'CHECKIN_UNCONFIRMED', message: '尚未确认。' },
    checkinCheck: { date: today, status: 'pending' },
    checkinPlan: { state: 'retry', retryAt: '2026-12-21T15:00:00.000Z', message: '官方页面已确认今日尚未签到，可以安全重试。' },
  })
  assert.equal(retry.badge, '可重试')
  assert.equal(retry.canCheckin, true)
  assert.equal(retry.primaryLabel, '重试签到')
  assert.match(retry.notice, /自动签到最早将在北京时间/)
  assert.equal(checkinView({ ...base, checkin: { date: today, status: 'error', code: 'SESSION_EXPIRED' }, checkinPlan: { state: 'blocked' } }).canCheckin, false)
  assert.equal(checkinView({ ...base, checkinEnabled: false }).badge, '暂不可用')
})

test('account rows derive their own check-in state and summarize a batch across accounts', () => {
  const { accountCheckinView, checkinAllSummary } = client.__test
  const base = {
    account: { id: 'active' }, checkinToday: today, checkinEnabled: true, autoCheckin: false,
    checkin: { date: today, status: 'success', reward: 40 }, checkinCheck: null, checkinPlan: null,
  }
  const retrying = accountCheckinView({
    id: 'second', label: '备用账号',
    checkin: { date: today, status: 'error', code: 'CHECKIN_UNCONFIRMED', message: '签到结果待核对。' },
    checkinCheck: { date: today, status: 'pending' },
    checkinPlan: { state: 'retry', retryAt: '2026-12-21T15:00:00.000Z', message: '官方页面已确认今日尚未签到，可以安全重试。' },
  }, base)
  assert.equal(retrying.badge, '可重试', 'the row reads that account\'s claim instead of the active account\'s signed state')
  assert.equal(retrying.canCheckin, true)
  assert.equal(retrying.primaryLabel, '重试签到')
  const pending = accountCheckinView({
    id: 'fresh', checkin: null, checkinCheck: { date: today, status: 'pending', message: '官方活动显示今日尚未签到。' }, checkinPlan: null,
  }, base)
  assert.equal(pending.badge, '今日未签')
  assert.equal(pending.canCheckin, true)
  assert.equal(accountCheckinView({ id: 'done', checkin: { date: today, status: 'success', reward: 10 } }, { ...base, account: { id: 'someone-else' } }).badge, '今日已签')
  assert.equal(accountCheckinView({ id: 'off' }, { ...base, checkinEnabled: false }).canCheckin, false)

  const failed = checkinAllSummary({
    succeeded: 2, failed: 1, skipped: 1, reviewCount: 1, blockedCount: 0,
    results: [
      { accountId: 'a', ok: true, status: 'success' },
      { accountId: 'b', ok: true, status: 'unavailable' },
      { accountId: 'second', ok: false, error: '网络连接失败。', code: 'TIMEOUT' },
    ],
  }, [{ id: 'second', label: '备用账号' }])
  assert.equal(failed.tone, 'error')
  assert.match(failed.text, /成功 2 个/)
  assert.match(failed.text, /无活动 1 个/)
  assert.match(failed.text, /失败 1 个（备用账号：网络连接失败。）/)
  assert.match(failed.text, /待核对 1 个/)
  assert.equal(checkinAllSummary({ succeeded: 2, failed: 0, skipped: 0, reviewCount: 0, blockedCount: 0, results: [] }, []).tone, 'ok')
})

test('composer credit readout formats balance and preserves the last value on refresh errors', () => {
  const quota = { planName: '标准套餐', available: 8042, expiringSoon: 5942, updatedAt: '2026-12-21T13:22:30.000Z' }
  const ready = composerCreditsSnapshot(quota, '')
  assert.equal(ready.valueText, '8,042')
  assert.equal(ready.spoken, '豆包工作可用积分 8,042')
  assert.match(ready.title, /标准套餐/)
  assert.match(ready.title, /可用 8,042 积分/)
  assert.match(ready.title, /5,942 积分将在 7 天内到期/)
  assert.match(ready.title, /更新于/)
  const stale = composerCreditsSnapshot(quota, '网络不可用')
  assert.equal(stale.valueText, '8,042')
  assert.match(stale.title, /刷新失败，显示上次余额：网络不可用/)
  const empty = composerCreditsSnapshot(null, '')
  assert.equal(empty.valueText, '—')
  assert.match(empty.title, /正在读取积分余额/)
  const failed = composerCreditsSnapshot(null, '网络不可用')
  assert.equal(failed.valueText, '—')
  assert.match(failed.title, /刷新失败：网络不可用/)
  assert.equal(composerCreditsSnapshot({ available: 0 }, '').valueText, '0')
})

test('composer readout tracks the next provider first and registers in the composer right slot', () => {
  assert.equal(selectedProviderOf({ next: { provider: 'doubao' }, lastUsed: { provider: 'workbuddy' } }), 'doubao')
  assert.equal(selectedProviderOf({ lastUsed: { provider: 'workbuddy' } }), 'workbuddy')
  assert.equal(selectedProviderOf(null), '')
  assert.equal(selectedProviderOf({ next: { provider: 42 } }), '')
  const registered: Array<{ definition: Record<string, unknown>; component: unknown }> = []
  const ctx = {
    effect: () => {},
    slots: {
      inject: (_name: string, callback: () => unknown) => callback(),
      register: (definition: Record<string, unknown>, component: unknown) => { registered.push({ definition, component }) },
    },
  }
  client.apply(ctx)
  const composer = registered.find(item => item.definition.name === 'conversation.input.right')
  assert.ok(composer)
  assert.equal(composer.definition.id, 'dsh-doubao-work-composer-credits')
  assert.equal(composer.definition.order, 4)
  assert.equal(typeof composer.component, 'function')
  const confirmation = registered.find(item => item.definition.name === 'conversation.input.dock')
  assert.ok(confirmation)
  assert.equal(confirmation.definition.id, 'dsh-doubao-work-confirmation')
  assert.equal(confirmation.definition.order, 0)
  assert.equal(confirmation.component, client.__test.ConfirmationDock)
})

test('confirmation queue reports how many requests wait and names the next ones', () => {
  const { confirmationQueue } = client.__test
  const empty = confirmationQueue(null)
  assert.equal(empty.first, null)
  assert.equal(empty.count, 0)
  assert.equal(empty.queueNote, '')
  const single = confirmationQueue([{ id: 'one', title: '允许打开文件吗？' }])
  assert.equal(single.first.id, 'one')
  assert.equal(single.count, 1)
  assert.equal(single.queueNote, '')
  const multiple = confirmationQueue([
    { id: 'one', title: '允许 A' },
    { id: 'two', title: '允许 B' },
    { id: 'three' },
    { id: 42 },
    null,
  ])
  assert.equal(multiple.first.id, 'one')
  assert.equal(multiple.count, 3)
  assert.match(multiple.queueNote, /另有 2 条待确认/)
  assert.match(multiple.queueNote, /允许 B/)
  assert.match(multiple.queueNote, /豆包待确认请求/)
})

test('model drafts preserve hidden catalog metadata and normalize edited numeric fields for saving', () => {
  const { modelDraftFrom, modelForSave, moveModel, modelSourceText } = client.__test
  const original = {
    id: 'work', name: 'Work', modelItemKey: '101', mode: 'work', source: 'remote', enabled: true,
    contextWindow: 128000, maxTokens: 8192, images: true, reasoning: true, tools: true, thinking: 'auto',
    reasonLevels: undefined, reasoningLevels: [{ id: 'auto', name: '自动', level: 1 }],
    defaultReasoningEffort: 'auto', badge: '推荐', multiplier: '0.50x', subscriptionRequired: true,
  }
  const state = { models: [original], modelRevision: 7, account: { id: 'acct' } }
  const draft = modelDraftFrom(state)
  draft.models[0].name = '改名'
  assert.equal(original.name, 'Work', 'the draft must not mutate the last loaded snapshot')
  assert.deepEqual(draft.models[0].reasoningLevels, original.reasoningLevels)
  assert.equal(draft.revision, 7)
  assert.equal(draft.accountId, 'acct')

  const saved = modelForSave({ ...draft.models[0], contextWindow: '256000', maxTokens: '4096' })
  assert.equal(saved.contextWindow, 256000)
  assert.equal(saved.maxTokens, 4096)
  assert.equal(saved.badge, '推荐')
  assert.equal(saved.multiplier, '0.50x')
  assert.equal(saved.defaultReasoningEffort, 'auto')
  assert.equal(saved.subscriptionRequired, true)
  assert.deepEqual(saved.reasoningLevels, original.reasoningLevels)
  assert.equal(modelForSave({ ...saved, contextWindow: '' }).contextWindow, '', 'invalid values stay for backend validation')
  assert.equal(modelForSave({ ...saved, maxTokens: '12.5' }).maxTokens, '12.5')

  const models = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.deepEqual(moveModel(models, 0, 1).map((item: { id: string }) => item.id), ['b', 'a', 'c'])
  assert.deepEqual(moveModel(models, 2, -1).map((item: { id: string }) => item.id), ['a', 'c', 'b'])
  const edge = moveModel(models, 0, -1)
  assert.deepEqual(edge.map((item: { id: string }) => item.id), ['a', 'b', 'c'])
  assert.notEqual(edge, models)
  assert.equal(modelSourceText('remote'), '官方目录')
  assert.equal(modelSourceText('fallback'), '内置或补充')
  assert.equal(modelSourceText('manual'), '手动配置')
})

test('model test choices follow capabilities and outcomes stay readable without image payloads', () => {
  const { modelTestCapabilities, defaultModelTestCapability, modelTestResultText } = client.__test
  assert.deepEqual(modelTestCapabilities({ id: 'image-gen', reasoning: false, images: false }), [{ value: 'image-generation', label: '生图测试' }])
  assert.deepEqual(modelTestCapabilities({ id: 'work', reasoning: true, images: true }).map((item: { value: string }) => item.value), ['text', 'reasoning', 'image-input'])
  assert.deepEqual(modelTestCapabilities({ id: 'work', reasoning: false, images: false }).map((item: { value: string }) => item.value), ['text'])
  assert.equal(defaultModelTestCapability({ id: 'image-gen' }), 'image-generation')
  assert.equal(defaultModelTestCapability({ id: 'work' }), 'text')
  assert.match(modelTestResultText({ capability: 'text', latencyMs: 42 }), /文本对话请求通过.*42 ms/)
  assert.match(modelTestResultText({ capability: 'image-input' }), /图片输入识别通过/)
  assert.match(modelTestResultText({ capability: 'reasoning', reasoningVisible: true }), /已收到可见思考内容/)
  assert.match(modelTestResultText({ capability: 'reasoning', reasoningVisible: false }), /未收到可见思考内容/)
  const generated = modelTestResultText({ capability: 'image-generation', images: [{ data: 'private-one' }, { data: 'private-two' }] })
  assert.match(generated, /返回 2 张图片/)
  assert.doesNotMatch(generated, /private/)
})

test('work timeout drafts validate integer ranges and reject a total shorter than other waits', () => {
  const { timeoutDraftFrom, timeoutDraftDirty, timeoutChangesFromDraft, validateTimeoutDraft } = client.__test
  const saved = { firstResponseSeconds: 180, idleSeconds: 180, totalMinutes: 30 }
  const draft = timeoutDraftFrom(saved)
  assert.deepEqual(draft, { firstResponseSeconds: '180', idleSeconds: '180', totalMinutes: '30' })
  assert.equal(timeoutDraftDirty(draft, saved), false)
  assert.equal(timeoutDraftDirty({ ...draft, idleSeconds: '120' }, saved), true)
  assert.deepEqual(timeoutChangesFromDraft({ ...draft, idleSeconds: '120' }), { firstResponseSeconds: 180, idleSeconds: 120, totalMinutes: 30 })
  assert.deepEqual(validateTimeoutDraft({ ...draft, idleSeconds: '120' }), { ok: true, changes: { firstResponseSeconds: 180, idleSeconds: 120, totalMinutes: 30 } })
  for (const patch of [{ firstResponseSeconds: '0' }, { idleSeconds: '3601' }, { totalMinutes: '241' }, { totalMinutes: '0' }, { firstResponseSeconds: '12.5' }, { idleSeconds: '' }]) {
    assert.equal(validateTimeoutDraft({ ...draft, ...patch }).ok, false)
  }
  const tooShort = validateTimeoutDraft({ ...draft, totalMinutes: '2' })
  assert.equal(tooShort.ok, false)
  assert.match(tooShort.error, /总时限/)
  assert.equal(validateTimeoutDraft({ ...draft, firstResponseSeconds: '3600', idleSeconds: '3600', totalMinutes: '60' }).ok, true)
})

test('diagnostics rows show safe operational fields and omit credential bindings and identities', () => {
  const { diagnosticsRows, diagnosticLoginText, bridgeStatusLabel, storageLabel } = client.__test
  const report = {
    plugin: 'dsh-doubao-work', version: '0.1.0', platform: 'darwin', runtime: 'v24', accountCount: 2,
    pausedAccountCount: 1, coolingAccountCount: 1, autoSwitch: true, accountSwitchSupported: true, accountPoolCount: 2,
    credentialSource: 'local-session', modelCount: 5, enabledModelCount: 3, catalogSource: ['remote', 'fallback'],
    loginState: 'idle', storage: 'local-owner-only-file-aes-gcm', toolExecution: 'harness-declared-tools-only',
    credentialBinding: { accountId: 'PRIVATE-ACCOUNT', deviceId: 'PRIVATE-DEVICE' },
    credentialRecovery: { userId: 'PRIVATE-USER' },
    bridge: { checkedAt: '2026-12-22T02:00:00.000Z', state: { code: 'debug-port-off', port: 9222, clientRunning: true, clientFound: true } },
  }
  const rows = diagnosticsRows(report)
  const text = JSON.stringify(rows)
  assert.doesNotMatch(text, /PRIVATE-ACCOUNT|PRIVATE-DEVICE|PRIVATE-USER|credentialBinding|credentialRecovery/)
  assert.match(text, /dsh-doubao-work 0\.1\.0/)
  assert.match(text, /darwin.*v24/)
  assert.match(text, /2 个已保存/)
  assert.match(text, /1 个暂停 · 1 个冷却等待/)
  assert.match(text, /3 \/ 5 已启用/)
  assert.match(text, /remote、fallback/)
  assert.match(text, /AES-GCM/)
  assert.match(text, /客户端未开启调试端口/)
  assert.match(text, /端口 9222/)
  assert.match(text, /仅使用 Harness 声明的工具/)
  assert.match(text, /"label":"登录态","value":"已保存登录态"/)
  assert.doesNotMatch(text, /待同步/)
  assert.equal(bridgeStatusLabel('ready'), '签名桥连接正常')
  assert.match(bridgeStatusLabel('probe-failed'), /无法确认/)
  assert.equal(storageLabel('local-owner-only-file-dpapi'), '仅本机账号可读（Windows DPAPI）')
  assert.deepEqual(diagnosticsRows(null), [])
  assert.equal(diagnosticLoginText({ accountCount: 1, loginState: 'idle' }), '已保存登录态')
  assert.equal(diagnosticLoginText({ accountCount: 1, loginState: 'success' }), '登录态已确认')
  assert.equal(diagnosticLoginText({ accountCount: 1, loginState: 'waiting' }), '验证中')
  assert.equal(diagnosticLoginText({ accountCount: 1, loginState: 'error' }), '上次同步失败')
  assert.equal(diagnosticLoginText({ accountCount: 0, loginState: 'idle' }), '空闲')
})

test('confirmation helper requires explicit consent before destructive or replacing actions', () => {
  const { askConfirm } = client.__test
  const seen: string[] = []
  assert.equal(askConfirm('继续吗？', (message: string) => { seen.push(message); return true }), true)
  assert.equal(askConfirm('继续吗？', () => false), false)
  assert.deepEqual(seen, ['继续吗？'])
})

test('account backup helpers format filenames, request state labels and downloadable JSON', () => {
  const { backupFilename, accountRequestText, backupFileText, formatTime, AccountsCard } = client.__test
  assert.equal(typeof AccountsCard, 'function')
  assert.equal(backupFilename(new Date(2026, 11, 22)), 'dsh-doubao-work-accounts-20261222.json')
  assert.equal(backupFilename(new Date(2026, 0, 5)), 'dsh-doubao-work-accounts-20260105.json')
  assert.equal(accountRequestText(null), '')
  assert.equal(accountRequestText({ state: 'cooldown' }), '请求冷却中')
  const retryAt = '2026-12-22T03:04:05.000Z'
  assert.equal(accountRequestText({ state: 'cooldown', retryAt }), `请求冷却至 ${formatTime(retryAt)}`)
  assert.match(accountRequestText({ state: 'paused', code: 'RISK_CHALLENGE' }), /请求已暂停.*RISK_CHALLENGE/)
  assert.equal(accountRequestText({ state: 'ready' }), '')
  const backup = { format: 'dsh-doubao-dock.accounts', version: 1, accounts: [{ label: '测试', session: { cookie: 'x' } }] }
  assert.equal(backupFileText(backup), JSON.stringify(backup, null, 2) + '\n')
  assert.deepEqual(JSON.parse(backupFileText(backup)), backup)
})

test('account operations preserve unsaved model drafts unless the active account changes', () => {
  const { accountContextChanged, accountSwitchWarning, accountRemoveConfirmMessage, shouldResetModelDraft } = client.__test
  const a = { account: { id: 'acct-a' }, modelRevision: 3, models: [] }
  const aRenamed = { account: { id: 'acct-a', label: '改名' }, modelRevision: 3, models: [{ id: 'draft' }] }
  const b = { account: { id: 'acct-b' }, modelRevision: 3, models: [] }
  assert.equal(accountContextChanged(a, aRenamed), false)
  assert.equal(accountContextChanged(a, b), true)
  assert.equal(accountContextChanged(a, { account: null }), true)
  assert.equal(accountContextChanged(null, a), true)
  assert.equal(accountContextChanged(null, { account: null }), true)

  assert.equal(accountSwitchWarning('acct-b', 'acct-a', true), '当前有未保存的模型修改，切换账号会放弃这些修改，继续吗？')
  assert.equal(accountSwitchWarning('acct-a', 'acct-a', true), '')
  assert.equal(accountSwitchWarning('acct-b', 'acct-a', false), '')

  const activeWarning = accountRemoveConfirmMessage({ id: 'acct-a', label: '账号A' }, 'acct-a', true)
  assert.match(activeWarning, /确定移除账号「账号A」吗/)
  assert.match(activeWarning, /当前有未保存的模型修改，移除当前账号会放弃这些修改/)
  assert.doesNotMatch(accountRemoveConfirmMessage({ id: 'acct-a', label: '账号A' }, 'acct-a', false), /未保存的模型修改/)
  assert.doesNotMatch(accountRemoveConfirmMessage({ id: 'acct-b', label: '账号B' }, 'acct-a', true), /未保存的模型修改/)

  const modelsOld = [{ id: 'm1', enabled: true }]
  const modelsNew = [{ id: 'm2', enabled: true }]
  const accountA = { account: { id: 'acct-a' }, modelRevision: 3, models: modelsOld }
  const accountASame = { account: { id: 'acct-a', label: '改名' }, modelRevision: 3, models: modelsOld }
  const accountAUpdated = { account: { id: 'acct-a' }, modelRevision: 4, models: modelsNew }
  const clean = { models: modelsOld }
  const dirty = { models: [{ id: 'm1', enabled: false }] }
  assert.equal(shouldResetModelDraft(accountA, accountASame, clean), true, 'same account with a clean draft must follow external model updates')
  assert.equal(shouldResetModelDraft(accountA, accountASame, dirty), false, 'same account with a dirty draft must keep the draft')
  assert.equal(shouldResetModelDraft(a, b, clean), true, 'changing accounts must reset the draft')
  assert.equal(shouldResetModelDraft(accountA, accountAUpdated, clean), true, 'same account clean draft follows changed models')
  assert.equal(shouldResetModelDraft(accountA, accountAUpdated, dirty), false, 'same account dirty draft survives changed models')
  assert.equal(shouldResetModelDraft(accountA, accountASame, null), true, 'missing draft must be reset')
})
