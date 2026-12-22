import { execFileSync } from 'node:child_process'
import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DoubaoClient } from '../src/doubao/client.js'
import { DockStore, configDirectory } from '../src/store.js'
import { findDesktopIdentity } from '../src/doubao/desktop-identity.js'

const pass = execFileSync('security', ['find-generic-password', '-s', 'Doubao Safe Storage', '-w'], { encoding: 'utf8' }).trim()
const key = pbkdf2Sync(pass, 'saltysalt', 1003, 16, 'sha1')
const rows = JSON.parse(execFileSync('sqlite3', ['-json', join(homedir(),'Library','Application Support','Doubao','Default','Cookies'), "select host_key,name,hex(encrypted_value) as ev from cookies where host_key like '%doubao%'"], { encoding: 'utf8', maxBuffer: 8*1024*1024 }))
const cj: Record<string,string> = {}
for (const row of rows) {
  let b = Buffer.from(row.ev,'hex'); if (['v10','v11'].includes(b.subarray(0,3).toString())) b=b.subarray(3)
  const d=createDecipheriv('aes-128-cbc',key,Buffer.alloc(16,0x20)); let pt=Buffer.concat([d.update(b),d.final()])
  if (pt.subarray(0,32).equals(createHash('sha256').update(row.host_key).digest())) pt=pt.subarray(32)
  cj[row.name]=pt.toString('utf8')
}
const saved = new DockStore(configDirectory()).account()!
const full = saved.session.query!
const desktop = findDesktopIdentity()!
const base = { ...full }
const variants: Array<[string, Record<string,string>]> = [
  ['full', full],
  ['aid+devplat+deskflag', { aid:'582478', device_platform:'web', doubao_device_platform:'desktop', web_platform:'desktop' }],
  ['+device_id', { aid:'582478', device_platform:'web', doubao_device_platform:'desktop', web_platform:'desktop', device_id: desktop.deviceId }],
  ['+pc_version', { aid:'582478', device_platform:'web', doubao_device_platform:'desktop', web_platform:'desktop', pc_version:'2.40.20' }],
  ['+version_code', { aid:'582478', device_platform:'web', doubao_device_platform:'desktop', web_platform:'desktop', pc_version:'2.40.20', version_code:'20800' }],
  ['+runtime_version', { aid:'582478', device_platform:'web', doubao_device_platform:'desktop', web_platform:'desktop', pc_version:'2.40.20', version_code:'20800', runtime_version:'3.50.3' }],
]
const cookie = Object.entries(cj).map(([k,v])=>`${k}=${v}`).join('; ')
for (const [name, query] of variants) {
  const client = new DoubaoClient({ session: { ...saved.session, cookie, query, capturedAt: new Date().toISOString() }, identity: saved.identity, desktopIdentity: true,
    requestForTests: (u:any,i:any) => fetch(u,i) } as any)
  try { const m = await client.listModels({ signal: AbortSignal.timeout(20000) }); console.log(name.padEnd(24), '->', m.length) }
  catch (e:any) { console.log(name.padEnd(24), 'ERR', e?.code, e?.status, e?.upstreamCode) }
}
