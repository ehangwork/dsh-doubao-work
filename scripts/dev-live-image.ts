import { readFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DockService } from '../src/service.js'
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-img-'))
const keepAlive = setInterval(() => {}, 1000)
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: true }
const service = new DockService({ clientOptions, autoRestartRunning: true })
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  const models = service.getModels()
  console.log('images enabled on models:', models.filter(m => m.images).length, '/', models.length)
  const base = models.find(m => m.id === (process.argv[2] ?? 'auto_tier_fast'))!
  const model = { ...base, images: true }
  console.log('model', model.id, model.name)
  const data = new Uint8Array(readFileSync('/tmp/doubao-red.png'))
  const started = Date.now()
  let text = ''
  for await (const event of service.createGenerationClient(account!).streamWorkChat('图片里是什么颜色？只回答一个颜色词。', {
    model, requestMode: 'chat', requestKind: 'harness', declaredTools: [],
    images: [{ data, mediaType: 'image/png', name: 'doubao-red.png', width: 160, height: 120 }],
    signal: AbortSignal.timeout(180_000),
  } as any)) {
    if (event.text) { text += event.text; console.log('[text]', ((Date.now() - started) / 1000).toFixed(1) + 's', JSON.stringify(event.text)) }
    if (event.done) console.log('[done]', ((Date.now() - started) / 1000).toFixed(1) + 's')

  }
  console.log('FINAL:', JSON.stringify(text))
} catch (error) { console.error('ERR', error instanceof Error ? error.message : error) } finally { await service.dispose(); clearInterval(keepAlive) }
