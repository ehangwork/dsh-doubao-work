import assert from 'node:assert/strict'
import { test } from 'vitest'
import { createDoubaoAdapter, type HostChunk, type VerificationWaitRequest, type VerificationWaitResult } from '../src/adapter.js'
import { DoubaoError, type DoubaoClient, type WorkStreamEvent } from '../src/doubao/client.js'
import type { Account, ModelConfig } from '../src/types.js'

const account: Account = {
  id: 'account-one', label: '账号', createdAt: '2026-12-20',
  session: { cookie: 'sessionid=offline-verification', userAgent: 'Offline Browser', query: { aid: 'offline-app', device_id: 'offline-device' }, capturedAt: '2026-12-20' },
  source: 'manual',
}
const model: ModelConfig = { id: 'work-model', modelItemKey: 'work-model', name: '工作模型', mode: 'work', source: 'manual', enabled: true, contextWindow: 128000, maxTokens: 8192, images: false, reasoning: false, tools: false, thinking: 'disabled' }
const request = { model: model.id, sessionId: 'session-one', messages: [{ role: 'user', content: '继续处理' }] }
const collect = async (stream: AsyncIterable<HostChunk>): Promise<HostChunk[]> => { const rows: HostChunk[] = []; for await (const row of stream) rows.push(row); return rows }
const challenge = (): DoubaoError => {
  const error = new DoubaoError('豆包未接受本次请求的安全校验。', 'RISK_CHALLENGE', 429)
  error.retryAfterVerification = true
  return error
}
const reply = async function* (text: string): AsyncGenerator<WorkStreamEvent> { yield { text }; yield { done: true } }

test.each([undefined, 'compaction'] as const)('a refused risk challenge waits for the user, then retries the same turn (purpose %s)', async purpose => {
  let attempts = 0
  const clients: Array<{ session: Account['session'] }> = []
  const waits: VerificationWaitRequest[] = []
  const refreshed: Account = { ...account, session: { ...account.session, capturedAt: '2026-12-22T00:00:00.000Z' } }
  let stored = account
  const adapter = createDoubaoAdapter({
    getAccount: () => stored,
    getModels: () => [model],
    isAccountCurrent: candidate => candidate.session.capturedAt === stored.session.capturedAt,
    createClient: current => {
      clients.push({ session: current.session })
      const attempt = ++attempts
      return { streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> {
        if (attempt === 1) throw challenge()
        yield* reply('验证后继续完成。')
      } } as unknown as DoubaoClient
    },
    waitForVerification: async (entry, signal) => {
      assert.equal(signal?.aborted ?? false, false)
      waits.push(entry)
      stored = refreshed
      return { retry: true, account: refreshed }
    },
  })
  const rows = await collect(adapter.stream({ ...request, ...(purpose ? { purpose } : {}) }))
  assert.equal(attempts, 2)
  assert.equal(waits.length, 1)
  assert.equal(waits[0]?.sessionId, 'session-one')
  assert.equal(waits[0]?.account.id, account.id)
  assert.equal(clients[1]?.session.capturedAt, refreshed.session.capturedAt, 'the retry uses the refreshed account snapshot')
  assert.match(rows.filter(row => row.type === 'text-delta').map(row => row.type === 'text-delta' ? row.text : '').join(''), /验证后继续完成/)
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'stop' } })
})

test('declining or dismissing the verification card keeps the original refusal and never retries', async () => {
  let attempts = 0
  const waits: VerificationWaitRequest[] = []
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { attempts++; throw challenge() } } as unknown as DoubaoClient),
    waitForVerification: async entry => { waits.push(entry); return { retry: false } },
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(attempts, 1)
  assert.equal(waits.length, 1)
  assert.deepEqual(rows.at(-1), {
    type: 'finish',
    reason: { kind: 'error', failure: { message: '豆包未接受本次请求的安全校验。', code: 'RISK_CHALLENGE', status: 429 } },
  })
})

test('a failure after visible output is never offered for replay', async () => {
  let waits = 0
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> {
      yield { text: '已经输出了一部分。' }
      throw challenge()
    } } as unknown as DoubaoClient),
    waitForVerification: async () => { waits++; return { retry: true } },
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(waits, 0)
  assert.match(rows.filter(row => row.type === 'text-delta').map(row => row.type === 'text-delta' ? row.text : '').join(''), /已经输出了一部分/)
  assert.equal(rows.at(-1)?.type, 'finish')
})

test.each(['unmarked', 'unsafeKind'] as const)('a risk error that was not positively rejected does not wait (%s)', async kind => {
  let waits = 0
  const error = kind === 'unmarked' ? new DoubaoError('豆包未接受本次请求的安全校验。', 'RISK_CHALLENGE', 429)
    : Object.assign(new DoubaoError('豆包未接受本次请求的安全校验。', 'RISK_CHALLENGE', 429), { retryAfterVerification: false })
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { throw error } } as unknown as DoubaoClient),
    waitForVerification: async () => { waits++; return { retry: true } },
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(waits, 0)
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'error', failure: { message: error.message, code: 'RISK_CHALLENGE', status: 429 } } })
})

test('without a verification gate the prior error behavior is unchanged', async () => {
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { throw challenge() } } as unknown as DoubaoClient),
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(rows.at(-1)?.type, 'finish')
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'error', failure: { message: '豆包未接受本次请求的安全校验。', code: 'RISK_CHALLENGE', status: 429 } } })
})

test('cancelling while the verification card waits aborts without retrying', async () => {
  const controller = new AbortController()
  let attempts = 0, entered!: () => void
  const waiting = new Promise<void>(resolve => { entered = resolve })
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { attempts++; throw challenge() } } as unknown as DoubaoClient),
    waitForVerification: async (_entry, signal) => {
      entered()
      await new Promise<void>((_resolve, reject) => signal?.addEventListener('abort', () => reject(signal.reason), { once: true }))
      return { retry: true }
    },
  })
  const collecting = collect(adapter.stream({ ...request, signal: controller.signal }))
  await waiting
  controller.abort()
  const rows = await collecting
  assert.equal(attempts, 1)
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'aborted', failure: { message: '请求已取消。', code: 'ABORTED' } } })
})

test('a verification gate that throws without cancellation keeps the original refusal', async () => {
  let attempts = 0
  const adapter = createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { attempts++; throw challenge() } } as unknown as DoubaoClient),
    waitForVerification: async () => { throw new Error('fixture gate failure') },
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(attempts, 1)
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'error', failure: { message: '豆包未接受本次请求的安全校验。', code: 'RISK_CHALLENGE', status: 429 } } })
})

test('a verification answer for another account is not used to replace the turn account', async () => {
  let attempts = 0
  const other: Account = { ...account, id: 'account-two' }
  let stored = account
  const adapter = createDoubaoAdapter({
    getAccount: () => stored,
    getModels: () => [model],
    isAccountCurrent: () => true,
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> {
      attempts++
      if (attempts === 1) throw challenge()
      yield* reply('同账号重试成功。')
    } } as unknown as DoubaoClient),
    waitForVerification: async (): Promise<VerificationWaitResult> => ({ retry: true, account: other }),
  })
  const rows = await collect(adapter.stream(request))
  assert.equal(attempts, 2)
  assert.deepEqual(rows.at(-1), { type: 'finish', reason: { kind: 'stop' } })
})

test('a cooldown failure joins the verification wait only when the account is actually paused for it', async () => {
  let waits = 0
  const error = new DoubaoError('该账号请求正在冷却，请至少等待 10 秒后再手动尝试；本轮未发送或重放模型请求。', 'REQUEST_COOLDOWN', 429, undefined, true)
  const adapter = (paused: boolean) => createDoubaoAdapter({
    getAccount: () => account,
    getModels: () => [model],
    createClient: () => ({ streamWorkChat: async function* (): AsyncGenerator<WorkStreamEvent> { throw error } } as unknown as DoubaoClient),
    isVerificationPaused: () => paused,
    waitForVerification: async () => { waits++; return { retry: false } },
  })
  const pausedRows = await collect(adapter(true).stream(request))
  assert.equal(waits, 1)
  assert.equal(pausedRows.at(-1)?.type, 'finish')
  waits = 0
  const coolingRows = await collect(adapter(false).stream(request))
  assert.equal(waits, 0)
  assert.deepEqual(coolingRows.at(-1), { type: 'finish', reason: { kind: 'error', failure: { message: error.message, code: 'REQUEST_COOLDOWN', status: 429 } } })
})
