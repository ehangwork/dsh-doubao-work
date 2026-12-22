/** Dev-only: direct (disk-cookie) image input, seeded from previously synced metadata. */
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DockService } from '../src/service.js'
import { DockStore, configDirectory } from '../src/store.js'

const host = new DockStore(configDirectory())
const hostAccount = host.account()!
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-noclient-img-'))
const store = new DockStore()
store.saveSession({ ...hostAccount.session, capturedAt: new Date(Date.now() - 8 * 3600_000).toISOString(), cookie: 'sessionid=stale' }, hostAccount.identity!, hostAccount.label, 'local')
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: false }
const service = new DockService({ clientOptions, autoRestartRunning: false, transport: 'auto' })
const keepAlive = setInterval(() => {}, 1000)
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  const model = service.getModels().find(m => m.id === 'auto_tier_fast')!
  console.log('model', model.id, 'images', model.images)
  const data = new Uint8Array(readFileSync('/tmp/doubao-red.png'))
  let text = ''
  for await (const ev of service.createGenerationClient(account!).streamWorkChat('图片里是什么颜色？只回答一个颜色词。', {
    model, requestMode: 'chat', requestKind: 'harness', declaredTools: [], images: [{ data, mediaType: 'image/png', name: 'doubao-red.png', width: 160, height: 120 }],
    signal: AbortSignal.timeout(180_000),
  } as any)) { if (ev.text) text += ev.text }
  console.log('DIRECT IMAGE REPLY:', JSON.stringify(text))
} catch (e) { console.error('ERR', e instanceof Error ? e.message : e) } finally { await service.dispose(); clearInterval(keepAlive) }
