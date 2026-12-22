/**
 * Dev-only: verify the no-client path end to end.
 * Seeds a temp store with previously synced metadata + an 8h-old timestamp,
 * then lets transport=auto refresh the Cookie from disk and talk directly.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDoubaoAdapter, type HostChunk } from '../src/adapter.js'
import { DockService } from '../src/service.js'
import { DockStore, configDirectory } from '../src/store.js'
import { FileConversationStore } from '../src/conversations.js'

const isRunning = (): string => { try { return execFileSync('pgrep', ['-fl', '/Applications/Doubao.app/Contents/MacOS/Doubao'], { encoding: 'utf8' }).trim() } catch { return '' } }
const portOpen = async (): Promise<boolean> => { try { await fetch('http://127.0.0.1:9222/json/version', { signal: AbortSignal.timeout(1500) }); return true } catch { return false } }

const host = new DockStore(configDirectory())
const hostAccount = host.account()
if (!hostAccount) { console.error('no host account metadata'); process.exit(1) }
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-noclient-'))
const store = new DockStore()
store.saveSession({ ...hostAccount.session, capturedAt: new Date(Date.now() - 8 * 3600_000).toISOString(), cookie: 'sessionid=stale' }, hostAccount.identity!, hostAccount.label, 'local')

console.log('before: client running =', JSON.stringify(isRunning()), '| debug port open =', await portOpen())
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: false }
const service = new DockService({ clientOptions, autoRestartRunning: false, transport: 'auto' })
const keepAlive = setInterval(() => {}, 1000)
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  console.log('synced account:', account?.label, account?.source)
  console.log('models:', service.getModels().length, 'enabled:', service.getModels().filter(m => m.enabled).length, 'images:', service.getModels().filter(m => m.images).length)
  console.log('after sync: client running =', JSON.stringify(isRunning()), '| debug port open =', await portOpen())
  console.log('activity:', service.state().activities?.slice(-3).map((a: any) => a.action))

  const conversations = new FileConversationStore()
  const adapter = createDoubaoAdapter({
    signal: service.signal, clientOptions, createClient: service.createGenerationClient,
    getAccount: service.getAccount, ensureAccount: service.ensureDesktopAccount, getModels: service.getModels,
    getModelProfileId: service.getModelProfileId, isAccountCurrent: service.isAccountCurrent,
    bindAccountPool: service.bindAccountPool, project: service.project, resolveProject: service.resolveProject,
    conversations, historyTransfers: service.historyTransfers,
  })
  const prepared = await adapter.prepareCall('doubao', 'auto_tier_fast', AbortSignal.timeout(60_000))
  let text = ''
  for await (const chunk of prepared.stream({ model: 'auto_tier_fast', system: '你是一个简洁的助手。', messages: [{ role: 'user', content: [{ type: 'text', text: '用一句话回答：1+1 等于几？只给数字。' }] }], maxTokens: 128, signal: AbortSignal.timeout(120_000) } as any) as AsyncIterable<HostChunk>) {
    if (chunk.type === 'text-delta') text += chunk.text
    if (chunk.type === 'finish') console.log('finish:', JSON.stringify(chunk.reason))
  }
  console.log('REPLY:', JSON.stringify(text))
  console.log('final: client running =', JSON.stringify(isRunning()), '| debug port open =', await portOpen())
} catch (error) { console.error('ERR', error) } finally { await service.dispose(); clearInterval(keepAlive) }
