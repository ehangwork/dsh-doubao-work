import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDoubaoAdapter } from '../src/adapter.js'
import { DockService } from '../src/service.js'
import { DockStore, configDirectory } from '../src/store.js'
const host = new DockStore(configDirectory()); const hostAccount = host.account()!
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-noclient-tool-'))
new DockStore().saveSession({ ...hostAccount.session, capturedAt: new Date(Date.now() - 8*3600_000).toISOString(), cookie: 'sessionid=stale' }, hostAccount.identity!, hostAccount.label, 'local')
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: false }
const service = new DockService({ clientOptions, autoRestartRunning: false, transport: 'auto' })
const keep = setInterval(() => {}, 1000)
try {
  await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  const adapter = createDoubaoAdapter({ signal: service.signal, clientOptions, createClient: service.createGenerationClient, getAccount: service.getAccount, ensureAccount: service.ensureDesktopAccount, getModels: service.getModels, getModelProfileId: service.getModelProfileId, isAccountCurrent: service.isAccountCurrent, bindAccountPool: service.bindAccountPool, project: service.project, resolveProject: service.resolveProject })
  const prepared = await adapter.prepareCall('doubao', 'auto_tier_fast', AbortSignal.timeout(60_000))
  let toolCall = ''
  for await (const chunk of prepared.stream({ model: 'auto_tier_fast', system: '你是运行在 DeepSeek Harness 里的编码助手。需要读取本机文件时必须调用已声明的工具。', messages: [{ role: 'user', content: [{ type: 'text', text: '请调用 read_file 工具读取 /tmp/x.txt' }] }], tools: [{ name: 'read_file', description: 'Read a local file', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } }], maxTokens: 256, signal: AbortSignal.timeout(120_000) } as any)) {
    if (chunk.type === 'tool-call-delta') toolCall += chunk.argumentsDelta
    if (chunk.type === 'finish') console.log('FINISH', JSON.stringify(chunk.reason))
  }
  console.log('TOOL CALL ARGS:', toolCall)
} catch (e) { console.error('ERR', e instanceof Error ? e.message : e) } finally { await service.dispose(); clearInterval(keep) }
