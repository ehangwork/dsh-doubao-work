import assert from 'node:assert/strict'
import { afterEach, beforeEach, test, vi } from 'vitest'
import { WorkConfirmations, type WorkNotice } from '../src/work-confirmations.js'

const notice: WorkNotice = { label: '申请权限', title: '申请读取工作区文件', environment: '本机' }
const signal = () => new AbortController().signal

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

test('a registered viewer sees waiting cards and can explicitly continue after handling in Doubao', async () => {
  const confirmations = new WorkConfirmations()
  assert.deepEqual(confirmations.list('session-1', 'account-1'), [])
  const pending = confirmations.wait('session-1', 'account-1', notice, signal())
  const cards = confirmations.list('session-1', 'account-1')
  assert.equal(cards.length, 1)
  assert.equal(cards[0]!.label, notice.label)
  assert.equal(cards[0]!.title, notice.title)
  assert.equal(cards[0]!.environment, notice.environment)
  assert.ok(Date.parse(cards[0]!.expiresAt) > Date.now())
  assert.deepEqual(confirmations.list('another-session', 'account-1'), [])
  assert.equal(confirmations.answer('another-session', 'account-1', cards[0]!.id, 'handled'), false)
  assert.equal(confirmations.answer('session-1', 'account-2', cards[0]!.id, 'handled'), false)
  assert.equal(confirmations.answer('session-1', 'account-1', cards[0]!.id, 'handled'), true)
  assert.equal(await pending, 'handled')
  assert.deepEqual(confirmations.list('session-1', 'account-1'), [])
})

test('stopping a wait or cancelling an account never treats the request as handled', async () => {
  const confirmations = new WorkConfirmations()
  confirmations.list('session-1', 'account-1')
  confirmations.list('session-2', 'account-2')
  const stopped = confirmations.wait('session-1', 'account-1', notice, signal())
  const id = confirmations.list('session-1', 'account-1')[0]!.id
  assert.equal(confirmations.answer('session-1', 'account-1', id, 'stop'), true)
  assert.equal(await stopped, 'stop')
  assert.equal(confirmations.answer('session-1', 'account-1', id, 'handled'), false)

  const aborted = new AbortController()
  const abortedWait = confirmations.wait('session-2', 'account-2', notice, aborted.signal)
  aborted.abort()
  assert.equal(await abortedWait, 'stop')

  const cancelled = confirmations.wait('session-2', 'account-2', notice, signal())
  confirmations.cancel('account-2')
  assert.equal(await cancelled, 'stop')
  // Cancelling removes the cancelled account's viewer as well, so its next wait falls back immediately.
  assert.equal(await confirmations.wait('session-2', 'account-2', notice, signal()), 'unavailable')
})

test('missing, stale, mismatched or overflowing viewers fall back immediately', async () => {
  const confirmations = new WorkConfirmations()
  assert.equal(await confirmations.wait('session-1', 'account-1', notice, signal()), 'unavailable')

  confirmations.list('session-1', 'account-1')
  assert.equal(await confirmations.wait('session-1', 'account-2', notice, signal()), 'unavailable')
  vi.advanceTimersByTime(10_001)
  assert.equal(await confirmations.wait('session-1', 'account-1', notice, signal()), 'unavailable')

  confirmations.list('session-2', 'account-2')
  const waiting = Array.from({ length: 64 }, () => confirmations.wait('session-2', 'account-2', notice, signal()))
  assert.equal(await confirmations.wait('session-2', 'account-2', notice, signal()), 'unavailable')
  confirmations.cancel('account-2')
  assert.deepEqual(await Promise.all(waiting), Array(64).fill('stop'))
})

test('unanswered cards expire without defaulting to handled or stop', async () => {
  const confirmations = new WorkConfirmations()
  confirmations.list('session-1', 'account-1')
  const pending = confirmations.wait('session-1', 'account-1', notice, signal())
  const id = confirmations.list('session-1', 'account-1')[0]!.id
  await vi.advanceTimersByTimeAsync(300_000)
  assert.equal(await pending, 'expired')
  assert.equal(confirmations.answer('session-1', 'account-1', id, 'handled'), false)
  assert.deepEqual(confirmations.list('session-1', 'account-1'), [])
})
