import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DockService } from '../src/service.js'
process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-live2-'))
const keepAlive = setInterval(() => {}, 1000)
const clientOptions = { desktopIdentity: true, bridge: true, bridgePolicy: 'strict' as const, bridgePort: 9222, autoRestartRunning: true }
const service = new DockService({ clientOptions, autoRestartRunning: true })
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  const models = service.getModels()
  const model = models.find(m => m.id === 'auto_tier_fast')!
  console.log('model', JSON.stringify(model))
  const client = service.createGenerationClient(account!) as any
  for (const name of ['prepareBridge','signedRequest','requestViaBridge','verifyBridgeIdentity','request','readonly','assertRequestAdmission']) {
    const orig = client[name]?.bind(client)
    if (typeof orig !== 'function') continue
    client[name] = async (...args: any[]) => { console.log('[enter]', name, Date.now() - started, 'ms'); try { const r = await orig(...args); console.log('[exit]', name, Date.now() - started, 'ms'); return r } catch (e) { console.log('[throw]', name, String(e).slice(0,200)); throw e } }
  }
  const started = Date.now()
  const failureOrig = client.failure.bind(client)
  client.failure = (error: any, life: any) => { console.log('[failure]', error?.constructor?.name, String(error?.message).slice(0,300), error?.code, error?.stack?.split('\n').slice(0,4).join(' | ')); try { return failureOrig(error, life) } catch (e) { console.log('[failure-threw]', e); console.log('cookie?', typeof client.session?.cookie, 'cookies', client.cookies ? Array.from(client.cookies.keys()).length : 'n/a'); throw e } }
  for await (const event of client.streamWorkChat('用一句话回答：1+1 等于几？', {
    model, requestMode: 'chat', requestKind: 'harness', declaredTools: [],
    signal: AbortSignal.timeout(200_000),
    onProgress: () => console.log('[progress]', ((Date.now() - started) / 1000).toFixed(1) + 's'),
  } as any)) {
    console.log('[event]', ((Date.now() - started) / 1000).toFixed(1) + 's', JSON.stringify(event).slice(0, 300))
  }
  console.log('done')
} catch (error) { console.error('ERR', error) } finally { await service.dispose(); clearInterval(keepAlive) }
