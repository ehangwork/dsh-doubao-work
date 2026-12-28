import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, vi, type TestContext } from 'vitest'
import type { DoubaoClient } from '../src/doubao/client.js'
import type { DoubaoProjectSummary } from '../src/doubao/project.js'
import { DockService, type WorkspaceProjectRef } from '../src/service.js'
import { DockStore } from '../src/store.js'
import type { Account } from '../src/types.js'

const session = { cookie: 'sessionid=project-workspace', userAgent: 'Offline Workspace', capturedAt: '2026-12-07T00:00:00.000Z' }
const project = (projectId: string, name = 'Alpha'): DoubaoProjectSummary => ({ projectId, name, conversationCount: 0 })

interface WorkspaceFixtureOptions {
  projectId?: string
  projectName?: string
  resolveWorkspace?: (sessionId: string) => WorkspaceProjectRef | undefined
  resolve?: (account: Account, name: string, signal: AbortSignal) => Promise<DoubaoProjectSummary>
}

function workspaceFixture(t: TestContext, options: WorkspaceFixtureOptions = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'doubao-project-workspace-'))
  const store = new DockStore(directory)
  const lookups: Array<{ account: string; name: string }> = []
  const workspaceCalls: string[] = []
  const resolveWorkspace = options.resolveWorkspace ? (sessionId: string) => {
    workspaceCalls.push(sessionId)
    return options.resolveWorkspace!(sessionId)
  } : undefined
  const service = new DockService({
    store,
    projectId: options.projectId,
    projectName: options.projectName,
    resolveWorkspace,
    createClient: account => ({
      resolveProjectByName: (name: string, signal: AbortSignal) => {
        lookups.push({ account: account.id, name })
        return (options.resolve ?? (async (_account, projectName) => project(`project-${lookups.length}`, projectName)))(account, name, signal)
      },
    }) as unknown as DoubaoClient,
  })
  const saved = store.saveSession(session, { userId: 'workspace-user' }, 'Account', 'manual')
  const account = store.account(saved.id)!
  t.onTestFinished(async () => { await service.dispose(); rmSync(directory, { recursive: true, force: true }) })
  return { store, service, account, lookups, workspaceCalls }
}

test('workspaces with the same title map to separate projects by stable workspace id', async t => {
  const workspaces: Record<string, WorkspaceProjectRef> = {
    first: { workspaceId: 'aaaa1111-0000-0000-0000-000000000001', title: 'Client' },
    second: { workspaceId: 'bbbb2222-0000-0000-0000-000000000002', title: 'Client' },
  }
  const f = workspaceFixture(t, { resolveWorkspace: sessionId => workspaces[sessionId] })
  const first = await f.service.resolveProject(f.account, undefined, 'first')
  assert.deepEqual(first, { projectId: 'project-1', projectName: 'Client-aaaa1111' })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'second'), { projectId: 'project-2', projectName: 'Client-bbbb2222' })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'first'), first)
  assert.deepEqual(f.lookups, [
    { account: f.account.id, name: 'Client-aaaa1111' },
    { account: f.account.id, name: 'Client-bbbb2222' },
  ])
})

test('workspace names trim input, fall back to a default title, and stay within 200 characters', async t => {
  const workspaces: Record<string, WorkspaceProjectRef> = {
    blank: { workspaceId: '  cccc3333-extra  ', title: '   ' },
    long: { workspaceId: 'dddd4444-extra', title: '  ' + 'x'.repeat(250) + '  ' },
  }
  const f = workspaceFixture(t, { resolveWorkspace: sessionId => workspaces[sessionId] })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'blank'), { projectId: 'project-1', projectName: '工作区-cccc3333' })
  const long = await f.service.resolveProject(f.account, undefined, 'long')
  assert.equal(long?.projectName, 'x'.repeat(191) + '-dddd4444')
  assert.equal(long?.projectName?.length, 200)
})

test('an explicit project name stays global across workspaces and skips workspace lookup', async t => {
  const f = workspaceFixture(t, {
    projectName: '  Shared Global  ',
    resolveWorkspace: () => { throw new Error('workspace lookup must not run') },
  })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'one'), { projectId: 'project-1', projectName: 'Shared Global' })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'two'), { projectId: 'project-1', projectName: 'Shared Global' })
  assert.equal(f.workspaceCalls.length, 0)
  assert.deepEqual(f.lookups.map(entry => entry.name), ['Shared Global'])
})

test('a fixed numeric projectId wins over workspace mapping without contacting the service or client', async t => {
  const f = workspaceFixture(t, {
    projectId: ' 12345 ',
    projectName: 'Ignored',
    resolveWorkspace: () => { throw new Error('workspace lookup must not run') },
  })
  assert.deepEqual(await f.service.resolveProject(f.account, undefined, 'first'), { projectId: '12345', projectName: 'Ignored' })
  assert.deepEqual(f.lookups, [])
  assert.deepEqual(f.workspaceCalls, [])
})

test('missing or untrusted workspace context leaves a new session unbound without failing', async t => {
  const f = workspaceFixture(t, {
    resolveWorkspace: sessionId => {
      if (sessionId === 'throwing') throw new Error('registry unavailable')
      if (sessionId === 'blank') return { workspaceId: '   ', title: 'Blank' }
      return undefined
    },
  })
  assert.equal(await f.service.resolveProject(f.account), undefined)
  assert.equal(await f.service.resolveProject(f.account, undefined, 'unknown'), undefined)
  assert.equal(await f.service.resolveProject(f.account, undefined, 'blank'), undefined)
  assert.equal(await f.service.resolveProject(f.account, undefined, 'throwing'), undefined)
  assert.deepEqual(f.lookups, [])
  assert.deepEqual(f.workspaceCalls, ['unknown', 'blank', 'throwing'])

  const bare = workspaceFixture(t)
  assert.equal(await bare.service.resolveProject(bare.account, undefined, 'any-session'), undefined)
  assert.deepEqual(bare.lookups, [])
})

test('workspace project cache is isolated per account and refreshed after login session changes', async t => {
  const f = workspaceFixture(t, { resolveWorkspace: () => ({ workspaceId: 'eeee5555-full', title: 'Shared' }) })
  const second = f.store.saveSession({ ...session, cookie: 'sessionid=workspace-second' }, { userId: 'workspace-user-2' }, 'Second', 'manual')
  const other = f.store.account(second.id)!
  const first = await f.service.resolveProject(f.account, undefined, 'same-workspace')
  const secondProject = await f.service.resolveProject(other, undefined, 'same-workspace')
  assert.notEqual(first?.projectId, secondProject?.projectId)
  assert.deepEqual(f.lookups.map(entry => entry.account), [f.account.id, other.id])

  f.store.saveSession({ ...session, cookie: 'sessionid=workspace-updated' }, { userId: 'workspace-user' }, 'Account', 'manual')
  const updated = f.store.account(f.account.id)!
  assert.notEqual((await f.service.resolveProject(updated, undefined, 'same-workspace'))?.projectId, first?.projectId)
  assert.equal(await f.service.resolveProject(f.account, undefined, 'same-workspace'), undefined)
  assert.equal(f.lookups.length, 3)
})

test('a workspace project cache expires after ten minutes', async t => {
  vi.useFakeTimers({ toFake: ['Date'] })
  t.onTestFinished(() => { vi.useRealTimers() })
  const now = Date.now()
  const f = workspaceFixture(t, { resolveWorkspace: () => ({ workspaceId: 'ffff6666', title: 'Clock' }) })
  const lookup = async () => (await f.service.resolveProject(f.account, undefined, 'clock-session'))?.projectId
  assert.equal(await lookup(), 'project-1')
  vi.setSystemTime(now + 599_999)
  assert.equal(await lookup(), 'project-1')
  vi.setSystemTime(now + 600_000)
  assert.equal(await lookup(), 'project-2')
  assert.equal(f.lookups.length, 2)
})
