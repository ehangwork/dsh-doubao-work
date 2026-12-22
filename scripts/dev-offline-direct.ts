/** Dev-only feasibility: cookies from the desktop client's disk DB + direct HTTPS (no bridge signing). */
import { execFileSync } from 'node:child_process'
import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DoubaoClient } from '../src/doubao/client.js'
import { DockStore, configDirectory } from '../src/store.js'

function readDesktopCookies(): Record<string,string> {
  const pass = execFileSync('security', ['find-generic-password', '-s', 'Doubao Safe Storage', '-w'], { encoding: 'utf8' }).trim()
  const key = pbkdf2Sync(pass, 'saltysalt', 1003, 16, 'sha1')
  const db = join(homedir(), 'Library', 'Application Support', 'Doubao', 'Default', 'Cookies')
  const rows = JSON.parse(execFileSync('sqlite3', ['-json', db, "select host_key,name,hex(encrypted_value) as ev from cookies where host_key like '%doubao%'"], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })) as Array<{host_key:string,name:string,ev:string}>
  const out: Record<string,string> = {}
  for (const row of rows) {
    let buf = Buffer.from(row.ev, 'hex')
    if (buf.subarray(0,3).toString() === 'v10' || buf.subarray(0,3).toString() === 'v11') buf = buf.subarray(3)
    const d = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20))
    let pt = Buffer.concat([d.update(buf), d.final()])
    const h = createHash('sha256').update(row.host_key).digest()
    if (pt.subarray(0,32).equals(h)) pt = pt.subarray(32)
    out[row.name] = pt.toString('utf8')
  }
  return out
}

const store = new DockStore(configDirectory())
const saved = store.account()!
const snap = { userAgent: saved.session.userAgent, query: saved.session.query, userId: saved.identity?.userId!, nickname: saved.identity?.nickname }
const cookies = readDesktopCookies()
console.log('disk cookies:', Object.keys(cookies).length, 'has sessionid:', Boolean(cookies.sessionid))
const cookie = Object.entries(cookies).map(([k,v]) => `${k}=${v}`).join('; ')
const session = { cookie, userAgent: snap.userAgent, query: snap.query, capturedAt: new Date().toISOString() }
console.log('query keys:', Object.keys(snap.query ?? {}).length)
const client = new DoubaoClient({
  session, identity: { userId: snap.userId, nickname: snap.nickname }, desktopIdentity: true,
  requestForTests: async (url, init) => {
    console.log('[direct]', init?.method ?? 'GET', String(url).split('?')[0].replace('https://www.doubao.com',''))
    return fetch(url, init)
  },
})
try {
  const models = await client.listModels({ signal: AbortSignal.timeout(30_000) })
  console.log('DIRECT listModels OK:', models.length, 'models:', models.slice(0,6).map(m => m.id).join(','))
} catch (error: any) {
  console.log('DIRECT listModels FAILED:', error?.code, error?.status, error?.upstreamCode, String(error?.message).slice(0, 400))
}

// Direct chat (no page-signed bridge) — the real question.
keepAlive: {
  const models = await client.listModels({ signal: AbortSignal.timeout(30_000) })
  const model = models.find(m => m.id === 'auto_tier_fast')!
  const keep = setInterval(() => {}, 1000)
  const started = Date.now()
  let text = ''
  try {
    for await (const ev of client.streamWorkChat('用一句话回答：1+1 等于几？', { model, requestMode: 'chat', requestKind: 'harness', declaredTools: [], signal: AbortSignal.timeout(180_000) } as any)) {
      if (ev.text) { text += ev.text; console.log('[text]', ((Date.now() - started) / 1000).toFixed(1) + 's', JSON.stringify(ev.text)) }
      if (ev.done) console.log('[done]', ((Date.now() - started) / 1000).toFixed(1) + 's')
    }
    console.log('DIRECT CHAT OK:', JSON.stringify(text))
  } catch (error: any) {
    console.log('DIRECT CHAT FAILED:', error?.code, error?.status, error?.upstreamCode, String(error?.message).slice(0, 400))
  } finally { clearInterval(keep) }
  break keepAlive
}
