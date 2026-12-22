/**
 * Manual smoke test for the desktop sign-in bridge (no browser login).
 *
 * Usage: node --import tsx scripts/dev-desktop-login.ts
 * Prints only the account identity and the work-model catalog; never prints
 * cookies, tokens, or other credentials.
 */
import { ensureBridge, readDesktopSignerSession } from '../src/doubao/bridge.js'
import { DoubaoClient } from '../src/doubao/client.js'
import { findDesktopIdentity } from '../src/doubao/desktop-identity.js'

const port = 9222
const started = Date.now()
console.log('ensuring bridge on', port)
const ready = await ensureBridge(port, { signal: AbortSignal.timeout(120_000), autoRestartRunning: true, interactive: false })
console.log('bridge ready:', ready, 'in', Math.round((Date.now() - started) / 1000), 's')
if (!ready) process.exit(1)

const snapshot = await readDesktopSignerSession(port, AbortSignal.timeout(30_000))
console.log('signed in as', snapshot.userId, snapshot.nickname ?? '', 'href:', snapshot.href)
console.log('user-agent length:', snapshot.userAgent.length, 'cookie length:', snapshot.cookie.length)
const desktop = findDesktopIdentity()
console.log('desktop identity found:', Boolean(desktop))

const now = new Date().toISOString()
const secret = {
  cookie: snapshot.cookie,
  userAgent: snapshot.userAgent,
  query: { aid: '497858', device_platform: 'web', device_id: desktop?.deviceId ?? '', fp: desktop?.fp ?? '', web_id: desktop?.webId ?? '' },
  capturedAt: now,
}
const client = new DoubaoClient({
  session: secret,
  identity: { userId: snapshot.userId, nickname: snapshot.nickname },
  desktopIdentity: true,
  bridge: true,
  bridgePolicy: 'strict',
  bridgePort: port,
})
const models = await client.listModels({ signal: AbortSignal.timeout(60_000) })
console.log('work models:', models.length)
for (const model of models) console.log('-', model.id, '|', model.name, '| images:', model.images, '| reasoning:', model.reasoning, '| tools:', model.tools)
