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
