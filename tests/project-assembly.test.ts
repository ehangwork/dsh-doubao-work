import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, vi, type TestContext } from 'vitest'
import type { GenerateOptions, HostChunk } from '../src/adapter.js'
import { DoubaoClient, type WorkChatOptions, type WorkStreamEvent } from '../src/doubao/client.js'
import type { MemoryConversationStore } from '../src/conversations.js'
import type { ServiceOptions } from '../src/service.js'
import { DockStore } from '../src/store.js'
import type { Account, ModelConfig } from '../src/types.js'

const model: ModelConfig = {
  id: 'assembly-model', modelItemKey: '9', name: 'Offline Assembly', enabled: true, mode: 'work',
  source: 'manual', contextWindow: 128000, maxTokens: 8192, images: false, reasoning: false, tools: false, thinking: 'disabled',
}
const session = {
  cookie: 'sessionid=project-assembly', userAgent: 'Offline Assembly',
  referer: 'https://www.doubao.com/chat/', capturedAt: '2026-12-07T00:00:00.000Z',
}

const rig = vi.hoisted(() => ({
  store: undefined as DockStore | undefined,
  createClient: undefined as ((account: Account) => DoubaoClient) | undefined,
  service: undefined as { dispose(): Promise<void> } | undefined,
  resolveCalls: [] as Array<string | undefined>,
  conversations: undefined as MemoryConversationStore | undefined,
}))

vi.mock('../src/conversations.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/conversations.js')>()
  class InMemoryConversationStore extends actual.MemoryConversationStore {
    constructor() {
      super()
      rig.conversations = this
    }
  }
  return { ...actual, FileConversationStore: InMemoryConversationStore }
})

vi.mock('../src/doubao/desktop-disk.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/doubao/desktop-disk.js')>()
  return {
    ...actual,
    readDesktopCookieHeader: vi.fn(async () => { throw new Error('offline test forbids real desktop cookie access') }),
  }
})

vi.mock('../src/service.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/service.js')>()
  class TestDockService extends actual.DockService {
    constructor(options: ServiceOptions) {
      super({ ...options, store: rig.store!, createClient: rig.createClient!, accountSwitchSupported: true })
      rig.service = this
      const resolve = this.resolveProject
      this.resolveProject = async (account, signal, sessionId) => {
        rig.resolveCalls.push(sessionId)
        return resolve(account, signal, sessionId)
      }
    }
  }
  return { ...actual, DockService: TestDockService }
})

import { apply } from '../src/index.js'

interface HostWorkspace { id?: unknown; title?: unknown }
type PluginConfig = NonNullable<Parameters<typeof apply>[1]>

function hostFixture(workspaces: Record<string, HostWorkspace> | undefined) {
  let adapter: { stream(options: GenerateOptions): AsyncGenerator<HostChunk> } | undefined
  const registry = workspaces === undefined ? undefined : {
    resolveBySession: vi.fn((sessionId: string) => workspaces[sessionId]),
  }
  const get = vi.fn((name: string): unknown => name === 'workspaceRegistry' ? registry : undefined)
  const ctx = {
    fiber: { entry: { options: { id: 'doubao' } } },
    llm: {
      registerAdapter: vi.fn((providers: string[], candidate: unknown) => {
        assert.deepEqual(providers, ['doubao'])
        adapter = candidate as typeof adapter
        return () => {}
      }),
      registerConfigurableProviders: vi.fn(() => () => {}),
      registerModelDiscovery: vi.fn(() => () => {}),
    },
    effect: vi.fn((callback: () => unknown) => callback()),
    get,
    emit: vi.fn(),
  }
  return { ctx, get, adapter: () => adapter! }
}

function setup(t: TestContext, workspaces: Record<string, HostWorkspace> | undefined, config: PluginConfig = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-project-assembly-'))
  const store = new DockStore(directory)
  const saved = store.saveSession(
    { ...session, capturedAt: new Date().toISOString() },
    { userId: 'assembly-user' }, 'A', 'manual',
  )
  const account = store.account(saved.id)!
  store.mutate(state => { state.activeAccountId = account.id; state.models = [model] })
  rig.resolveCalls = []
  rig.store = store
  rig.conversations = undefined
  rig.service = undefined

  const projectRequests: Array<{ cmd: number; name?: string }> = []
  const projects: Array<{ project_id: string; name: string; status: number }> = []
  const streamCalls: Array<{ prompt: string; options: WorkChatOptions }> = []
  const conversationIndexes = new Map<string, number>()
  let projectSerial = 0

  rig.createClient = () => {
    const client = new DoubaoClient({
      session: account.session, bridge: false, desktopIdentity: false,
      requestForTests: async (_input, init) => {
        const body = JSON.parse(String(init?.body))
        const createName = body.uplink_body?.create_project_uplink_body?.name
        projectRequests.push({ cmd: body.cmd, ...(typeof createName === 'string' ? { name: createName } : {}) })
        if (body.cmd === 4605) {
          return Response.json({
            status_code: 0,
            downlink_body: { list_projects_downlink_body: { projects: [...projects], has_more: false } },
          })
        }
        if (body.cmd === 4600) {
          projectSerial++
          const project = { project_id: `project-${projectSerial}`, name: createName, status: 1 }
          projects.push(project)
          return Response.json({
            status_code: 0,
            downlink_body: { create_project_downlink_body: { project } },
          })
        }
        throw new Error(`Unexpected offline project request cmd ${body.cmd}`)
      },
    })
    Object.defineProperty(client, 'streamWorkChat', {
      value: (prompt: string, options: WorkChatOptions) => (async function* (): AsyncGenerator<WorkStreamEvent> {
        streamCalls.push({ prompt, options })
        const conversationId = options.conversation?.conversationId
          ?? `cloud-${options.project?.projectId ?? 'unbound'}-${streamCalls.length}`
        const messageIndex = (conversationIndexes.get(conversationId) ?? 0) + 1
        conversationIndexes.set(conversationId, messageIndex)
        yield { conversation: { conversationId, messageIndex } }
        yield { text: '完成。' }
        yield { done: true }
      })(),
    })
    return client
  }

  const host = hostFixture(workspaces)
  t.onTestFinished(async () => {
    try { await rig.service?.dispose() } finally {
      rig.store = undefined
      rig.createClient = undefined
      rig.conversations = undefined
      rig.service = undefined
      rmSync(directory, { recursive: true, force: true })
    }
  })
  apply(host.ctx as Parameters<typeof apply>[0], { autoRestartRunning: false, transport: 'direct', ...config })
  return {
    account, adapter: host.adapter(), streamCalls, projectRequests, projects,
    get: host.get,
  }
}

const collect = async (stream: AsyncIterable<HostChunk>): Promise<HostChunk[]> => {
  const chunks: HostChunk[] = []
  for await (const chunk of stream) chunks.push(chunk)
  return chunks
}

async function send(adapter: { stream(options: GenerateOptions): AsyncGenerator<HostChunk> }, sessionId: string, content: string) {
  const chunks = await collect(adapter.stream({
    model: model.id, sessionId, messages: [{ role: 'user', content }],
  }))
  assert.deepEqual(chunks.at(-1), { type: 'finish', reason: { kind: 'stop' } })
}

test('apply assembles real service, adapter, and project lookup/create while preserving per-workspace sessions', async t => {
  const workspaces: Record<string, HostWorkspace> = {
    'session-a1': { id: 'aaaa1111-0000-0000-0000-000000000001', title: 'Client' },
    'session-a2': { id: 'aaaa1111-0000-0000-0000-000000000001', title: 'Client' },
    'session-b1': { id: 'bbbb2222-0000-0000-0000-000000000002', title: 'Client' },
  }
  const f = setup(t, workspaces)

  await send(f.adapter, 'session-a1', 'first')
  assert.deepEqual(f.streamCalls[0].options.project, { projectId: 'project-1', projectName: 'Client-aaaa1111' })
  assert.equal(f.streamCalls[0].options.conversation, undefined)
  assert.deepEqual(f.projectRequests, [{ cmd: 4605 }, { cmd: 4600, name: 'Client-aaaa1111' }])
  assert.deepEqual(rig.resolveCalls, ['session-a1'])
  assert.equal(rig.conversations?.get('session-a1', f.account)?.conversationId, 'cloud-project-1-1')

  await send(f.adapter, 'session-a2', 'second')
  assert.deepEqual(f.streamCalls[1].options.project, { projectId: 'project-1', projectName: 'Client-aaaa1111' })
  assert.equal(f.streamCalls[1].options.conversation, undefined)
  assert.equal(f.projectRequests.length, 2)
  assert.deepEqual(rig.resolveCalls, ['session-a1', 'session-a2'])

  await send(f.adapter, 'session-a1', 'continue')
  assert.equal(f.streamCalls[2].options.project, undefined)
  assert.equal(f.streamCalls[2].options.conversation?.conversationId, 'cloud-project-1-1')
  assert.equal(f.projectRequests.length, 2)
  assert.deepEqual(rig.resolveCalls, ['session-a1', 'session-a2'])

  await send(f.adapter, 'session-b1', 'separate workspace')
  assert.deepEqual(f.streamCalls[3].options.project, { projectId: 'project-2', projectName: 'Client-bbbb2222' })
  assert.equal(f.streamCalls[3].options.conversation, undefined)
  assert.deepEqual(f.projectRequests, [
    { cmd: 4605 }, { cmd: 4600, name: 'Client-aaaa1111' },
    { cmd: 4605 }, { cmd: 4600, name: 'Client-bbbb2222' },
  ])
  assert.deepEqual(rig.resolveCalls, ['session-a1', 'session-a2', 'session-b1'])
  assert.deepEqual(f.projects.map(project => project.name), ['Client-aaaa1111', 'Client-bbbb2222'])
})

test('a fixed projectId wins in the assembled plugin without registry lookup or project API calls', async t => {
  const f = setup(t, { 'session-fixed': { id: 'cccc3333-full', title: 'Ignored' } }, {
    projectId: ' 9001 ', projectName: ' Shared ',
  })
  await send(f.adapter, 'session-fixed', 'hello')
  assert.deepEqual(f.streamCalls[0].options.project, { projectId: '9001', projectName: 'Shared' })
  assert.equal(f.get.mock.calls.some(([name]) => name === 'workspaceRegistry'), false)
  assert.deepEqual(f.projectRequests, [])
  assert.deepEqual(rig.resolveCalls, ['session-fixed'])
})

test('an absent workspace registry leaves a new assembled session unbound and still completes', async t => {
  const f = setup(t, undefined)
  await send(f.adapter, 'session-orphan', 'hello')
  assert.equal(f.streamCalls[0].options.project, undefined)
  assert.deepEqual(f.projectRequests, [])
  assert.deepEqual(rig.resolveCalls, ['session-orphan'])
})
