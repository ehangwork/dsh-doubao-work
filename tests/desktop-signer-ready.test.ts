import assert from 'node:assert/strict'
import { createContext, runInContext } from 'node:vm'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DESKTOP_READY_MIN_QUERY_PARAMS, waitForDesktopSignerReady } from '../src/doubao/bridge.js'

const native = vi.hoisted(() => ({ delay: vi.fn() }))
vi.mock('node:timers/promises', () => ({ setTimeout: native.delay }))

function officialUrl(paramCount: number, path = '/alice/work/models'): string {
  const params = new URLSearchParams({ aid: '582478', device_id: 'device-1' })
  for (let index = 2; index < paramCount; index++) params.set(`p${index}`, String(index))
  return `https://www.doubao.com${path}?${params.toString()}`
}

function fixture(initialResources: string[], onEvaluate?: (evaluations: number, resources: string[]) => void) {
  const resources = [...initialResources]
  let evaluations = 0
  const context = createContext({
    URL,
    performance: { getEntriesByType: () => resources.map(name => ({ name })) },
  })
  class FakeSocket extends EventTarget {
    closed = false
    constructor(_url: string) {
      super()
      sockets.push(this)
      queueMicrotask(() => this.dispatchEvent(new Event('open')))
    }
    close() { this.closed = true; this.dispatchEvent(new Event('close')) }
    emit(data: unknown) { this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) })) }
    send(raw: string) {
      const request = JSON.parse(raw) as { id: number; method?: string; params?: { expression?: string } }
      if (request.method === 'Runtime.evaluate') {
        evaluations++
        onEvaluate?.(evaluations, resources)
        const value = runInContext(request.params?.expression ?? '0', context)
        queueMicrotask(() => this.emit({ id: request.id, result: { result: { value } } }))
      } else {
        queueMicrotask(() => this.emit({ id: request.id, result: {} }))
      }
    }
  }
  const sockets: FakeSocket[] = []
  vi.stubGlobal('WebSocket', FakeSocket)
  vi.stubGlobal('fetch', async () => Response.json([{ type: 'page', url: 'doubao://doubao-chat', webSocketDebuggerUrl: 'ws://fixture/chat' }]))
  return { resources, sockets, evaluations: () => evaluations }
}

beforeEach(() => {
  vi.resetAllMocks()
  native.delay.mockImplementation(async (_ms: number, _value: unknown, options?: { signal?: AbortSignal }) => {
    options?.signal?.throwIfAborted()
  })
})
afterEach(() => vi.unstubAllGlobals())

test('waits until the page records a rich official request before reporting ready', async () => {
  assert.equal(DESKTOP_READY_MIN_QUERY_PARAMS, 20)
  let page!: ReturnType<typeof fixture>
  page = fixture([officialUrl(19)], (evaluations, resources) => {
    if (evaluations === 2) resources.push(officialUrl(28))
  })
  assert.equal(await waitForDesktopSignerReady(9333, { timeoutMs: 5_000 }), true)
  assert.equal(page.evaluations(), 2)
  assert.equal(page.sockets.length, 2)
  assert.ok(page.sockets.every(socket => socket.closed))
  expect(native.delay).toHaveBeenCalledTimes(1)
  expect(native.delay.mock.calls[0]?.[0]).toBe(400)
})

test('does not treat lookalike or incomplete resources as a ready signer', async () => {
  const richParams = new URLSearchParams({ aid: '582478', device_id: 'device-1' })
  for (let index = 2; index < 30; index++) richParams.set(`p${index}`, String(index))
  const missingDeviceId = new URLSearchParams({ aid: '582478' })
  for (let index = 1; index < 30; index++) missingDeviceId.set(`p${index}`, String(index))
  fixture([
    `https://www.doubao.com.attacker.invalid/alice/work/models?${richParams.toString()}`,
    `https://www.doubao.com/alice/work/models?${missingDeviceId.toString()}`,
    officialUrl(28, '/other/endpoint'),
  ])
  assert.equal(await waitForDesktopSignerReady(9333, { timeoutMs: 0 }), false)
  expect(native.delay).not.toHaveBeenCalled()
})

test('returns false once the readiness timeout expires', async () => {
  fixture([officialUrl(19)])
  assert.equal(await waitForDesktopSignerReady(9333, { timeoutMs: 0 }), false)
  expect(native.delay).not.toHaveBeenCalled()
})

test('aborts while waiting for the page to become ready', async () => {
  const controller = new AbortController()
  const page = fixture([officialUrl(19)])
  native.delay.mockImplementationOnce(async (_ms: number, _value: unknown, options?: { signal?: AbortSignal }) => {
    controller.abort()
    options?.signal?.throwIfAborted()
  })
  await assert.rejects(waitForDesktopSignerReady(9333, { signal: controller.signal, timeoutMs: 5_000 }), { name: 'AbortError' })
  assert.equal(page.sockets.length, 1)
})
