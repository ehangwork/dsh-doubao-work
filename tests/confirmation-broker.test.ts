import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { ConfirmationBroker } from '../src/confirmations.js'

const prompt = {
  sessionId: 'session-one',
  label: '确认操作或授权',
  title: '允许打开计算器吗？',
  detail: '豆包需要你确认后再继续。',
  environment: '操作电脑',
  allowLabel: '允许本次',
  denyLabel: '拒绝',
}

test('pending confirmation is scoped to its session and answered exactly once', async () => {
  const broker = new ConfirmationBroker()
  const decision = broker.ask(prompt)
  assert.deepEqual(broker.list('session-two'), [])
  const pending = broker.list('session-one')
  assert.equal(pending.length, 1)
  assert.equal(pending[0]?.title, '允许打开计算器吗？')
  assert.equal(pending[0]?.sessionId, 'session-one')
  assert.equal('finish' in (pending[0] ?? {}), false)
  const id = pending[0]!.id
  assert.equal(broker.answer(id, 'allow'), true)
  assert.equal(await decision, 'allow')
  assert.equal(broker.answer(id, 'reject'), false)
  assert.deepEqual(broker.list('session-one'), [])
})

test('an aborted confirmation clears the card and never selects a default decision', async () => {
  const broker = new ConfirmationBroker()
  const controller = new AbortController()
  const decision = broker.ask(prompt, controller.signal)
  controller.abort()
  assert.equal(await decision, 'unavailable')
  assert.deepEqual(broker.list('session-one'), [])
  assert.equal(await broker.ask({ ...prompt, sessionId: undefined }), 'unavailable')
})

test('dispose and the wait ceiling release pending confirmations as unavailable', async () => {
  vi.useFakeTimers()
  try {
    const first = new ConfirmationBroker()
    const disposed = first.ask(prompt)
    first.dispose()
    assert.equal(await disposed, 'unavailable')
    assert.deepEqual(first.list('session-one'), [])
    const second = new ConfirmationBroker()
    const expired = second.ask(prompt)
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    assert.equal(await expired, 'unavailable')
    assert.deepEqual(second.list('session-one'), [])
  } finally {
    vi.useRealTimers()
  }
})

test('verification cards keep their kind and can wait longer than an approval', async () => {
  vi.useFakeTimers()
  try {
    const broker = new ConfirmationBroker()
    const approval = broker.ask(prompt)
    assert.equal(broker.list('session-one')[0]?.kind, undefined)
    broker.answer(broker.list('session-one')[0]!.id, 'allow')
    await approval
    const verification = broker.ask({ ...prompt, kind: 'verification', allowLabel: '已完成验证，继续', denyLabel: '停止本轮' }, undefined, 30 * 60_000)
    const pending = broker.list('session-one')[0]
    assert.equal(pending?.kind, 'verification')
    assert.equal(pending?.allowLabel, '已完成验证，继续')
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    assert.equal(broker.list('session-one').length, 1)
    broker.answer(pending!.id, 'allow')
    assert.equal(await verification, 'allow')
    assert.deepEqual(broker.list('session-one'), [])
  } finally {
    vi.useRealTimers()
  }
})
