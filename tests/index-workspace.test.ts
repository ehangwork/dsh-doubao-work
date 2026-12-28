import assert from 'node:assert/strict'
import { beforeEach, test, vi } from 'vitest'
import type { AdapterDeps } from '../src/adapter.js'
import type { ServiceOptions } from '../src/service.js'

const captured = vi.hoisted(() => ({
  serviceOptions: undefined as ServiceOptions | undefined,
  adapterDeps: undefined as AdapterDeps | undefined,
  resolveProject: vi.fn(async () => undefined),
}))

vi.mock('../src/service.js', () => ({
  DockService: class {
    signal = new AbortController().signal
    project = () => undefined
    resolveProject = captured.resolveProject
    constructor(options: ServiceOptions) { captured.serviceOptions = options }
  },
}))

vi.mock('../src/adapter.js', () => ({
  createDoubaoAdapter: (deps: AdapterDeps) => {
    captured.adapterDeps = deps
    return {}
  },
}))

vi.mock('../src/conversations.js', () => ({ FileConversationStore: class {} }))
vi.mock('../src/panel-http.js', () => ({
  PANEL_PREFIX: '/plugins/test',
  PANEL_ROUTES: [],
  handlePanelHttp: vi.fn(),
}))
vi.mock('../src/model-access.js', () => ({ requiresSubscription: () => false }))

import { apply } from '../src/index.js'

function hostFixture(get: (name: string) => unknown) {
  return {
    fiber: { entry: { options: { id: 'doubao' } } },
    llm: {
      registerAdapter: vi.fn(() => () => {}),
      registerConfigurableProviders: vi.fn(() => () => {}),
      registerModelDiscovery: vi.fn(() => () => {}),
    },
    effect: vi.fn(),
    get,
    emit: vi.fn(),
  }
}

beforeEach(() => {
  captured.serviceOptions = undefined
  captured.adapterDeps = undefined
  captured.resolveProject.mockClear()
})

test('apply reads workspaceRegistry lazily and forwards the resolver to service and adapter', () => {
  const registry = {
    resolveBySession: vi.fn((sessionId: string) => sessionId === 'session-a'
      ? { id: 'aaaa1111-0000-0000-0000-000000000001', title: 'Client' }
      : undefined),
  }
  const get = vi.fn((name: string): unknown => name === 'workspaceRegistry' ? registry : undefined)
  const ctx = hostFixture(get)

  apply(ctx, { projectId: ' 123 ', projectName: ' Shared ' })

  assert.deepEqual(get.mock.calls, [])
  const resolveWorkspace = captured.serviceOptions?.resolveWorkspace
  assert.equal(typeof resolveWorkspace, 'function')
  assert.equal(captured.serviceOptions?.projectId, ' 123 ')
  assert.equal(captured.serviceOptions?.projectName, ' Shared ')
  assert.deepEqual(resolveWorkspace?.('session-a'), { workspaceId: 'aaaa1111-0000-0000-0000-000000000001', title: 'Client' })
  assert.deepEqual(get.mock.calls, [['workspaceRegistry']])
  assert.deepEqual(registry.resolveBySession.mock.calls, [['session-a']])
  assert.equal(resolveWorkspace?.('unknown'), undefined)
  assert.equal(captured.adapterDeps?.resolveProject, captured.resolveProject)
})

test('apply tolerates a registry that is missing, late, malformed, or throws', () => {
  let registry: { resolveBySession(sessionId: string): { id?: unknown; title?: unknown } } | undefined
  const get = (name: string): unknown => name === 'workspaceRegistry' ? registry : undefined
  apply(hostFixture(get), {})
  const resolveWorkspace = captured.serviceOptions!.resolveWorkspace!

  assert.equal(resolveWorkspace('before'), undefined)
  registry = { resolveBySession: () => ({ id: 'bbbb2222-full', title: 'Late' }) }
  assert.deepEqual(resolveWorkspace('after'), { workspaceId: 'bbbb2222-full', title: 'Late' })
  registry = { resolveBySession: () => ({ id: 123 }) }
  assert.deepEqual(resolveWorkspace('numeric'), { workspaceId: '123' })
  registry = { resolveBySession: () => ({ title: 'No id' }) }
  assert.equal(resolveWorkspace('missing-id'), undefined)
  registry = { resolveBySession: () => ({ id: null }) }
  assert.equal(resolveWorkspace('null-id'), undefined)
  registry = { resolveBySession: () => { throw new Error('registry unavailable') } }
  assert.equal(resolveWorkspace('throwing'), undefined)

  const throwingGet = vi.fn((): unknown => { throw new Error('service lookup failed') })
  apply(hostFixture(throwingGet), {})
  assert.equal(captured.serviceOptions?.resolveWorkspace?.('any'), undefined)
})
