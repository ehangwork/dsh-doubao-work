/** Dev-only: one real work-model request through the adapter (consumes quota). */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDoubaoAdapter, type HostChunk } from '../src/adapter.js'
import { DockService } from '../src/service.js'
import { FileConversationStore } from '../src/conversations.js'

process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-live-'))
const keepAlive = setInterval(() => {}, 1000)
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: true }
const service = new DockService({ clientOptions, autoRestartRunning: true })
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  console.log('account:', account?.label, account?.source)
  const models = service.getModels()
  console.log('models:', models.length, 'enabled:', models.filter(m => m.enabled).length)
  const conversations = new FileConversationStore()
  const adapter = createDoubaoAdapter({
    signal: service.signal, clientOptions, createClient: service.createGenerationClient,
    getAccount: service.getAccount, ensureAccount: service.ensureDesktopAccount, getModels: service.getModels,
    getModelProfileId: service.getModelProfileId, isAccountCurrent: service.isAccountCurrent,
    bindAccountPool: service.bindAccountPool, project: service.project, resolveProject: service.resolveProject,
    conversations, historyTransfers: service.historyTransfers,
  })
  const id = 'auto_tier_fast'
  const prepared = await adapter.prepareCall('doubao', id, AbortSignal.timeout(360_000))
  console.log('prepared model:', prepared.model.id, prepared.model.name)
  const chunks: HostChunk[] = []
  const started = Date.now()
  for await (const chunk of prepared.stream({ model: id, system: '你是一个简洁的助手，只回答用户提出的问题。', messages: [{ role: 'user', content: [{ type: 'text', text: '用一句话回答：1+1 等于几？' }] }], maxTokens: 256, signal: AbortSignal.timeout(360_000) })) {
    chunks.push(chunk)
    console.log('[chunk]', ((Date.now() - started) / 1000).toFixed(1) + 's', chunk.type, chunk.type === 'text-delta' ? JSON.stringify(chunk.text.slice(0, 80)) : chunk.type === 'reasoning-delta' ? JSON.stringify(chunk.text.slice(0, 60)) : chunk.type === 'finish' ? JSON.stringify(chunk.reason) : '')
    if (chunk.type === 'finish') console.log('\nFINISH', JSON.stringify(chunk.reason))
  }
  console.log('chunks:', chunks.length)
} finally { await service.dispose(); clearInterval(keepAlive) }
