import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDoubaoAdapter, type HostChunk } from '../src/adapter.js'
import { DockService } from '../src/service.js'
import { FileConversationStore } from '../src/conversations.js'
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-tool-'))
const keepAlive = setInterval(() => {}, 1000)
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: true }
const service = new DockService({ clientOptions, autoRestartRunning: true })
try {
  await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  const models = service.getModels()
  const model = models.find(m => m.id === (process.argv[2] ?? '')) ?? models.find(m => m.enabled)!
  console.log('model', model.id, model.name, 'tools', model.tools)
  const conversations = new FileConversationStore()
  const adapter = createDoubaoAdapter({
    signal: service.signal, clientOptions, createClient: service.createGenerationClient,
    getAccount: service.getAccount, ensureAccount: service.ensureDesktopAccount, getModels: service.getModels,
    getModelProfileId: service.getModelProfileId, isAccountCurrent: service.isAccountCurrent,
    bindAccountPool: service.bindAccountPool, project: service.project, resolveProject: service.resolveProject,
    conversations, historyTransfers: service.historyTransfers,
  })
  const prepared = await adapter.prepareCall('doubao', model.id, AbortSignal.timeout(150_000))
  const started = Date.now()
  const tools = [{ name: 'read_file', description: 'Read a local file from the Harness workspace. Argument: path', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } }]
  for await (const chunk of prepared.stream({
    model: model.id, system: '你是运行在 DeepSeek Harness 里的编码助手。需要读取本机文件时必须调用已声明的工具，不要声称自己能直接读取。',
    messages: [{ role: 'user', content: [{ type: 'text', text: '请调用 read_file 工具读取 /tmp/doubao-test.txt，然后告诉我文件内容。' }] }],
    tools, maxTokens: 512, signal: AbortSignal.timeout(200_000),
  } as any)) {
    console.log('[chunk]', ((Date.now() - started) / 1000).toFixed(1) + 's', chunk.type, 'tool-call-delta' === chunk.type ? JSON.stringify(chunk).slice(0, 300) : chunk.type === 'finish' ? JSON.stringify(chunk.reason) : '')
    if (chunk.type === 'block-end') console.log('   block', JSON.stringify(chunk.block).slice(0, 500))
  }
} catch (error) { console.error('ERR', error) } finally { await service.dispose(); clearInterval(keepAlive) }
