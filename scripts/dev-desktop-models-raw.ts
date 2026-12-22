import { randomUUID } from 'node:crypto'
import { bridgeJson, readDesktopSignerSession } from '../src/doubao/bridge.js'
import { findDesktopIdentity } from '../src/doubao/desktop-identity.js'
import { DEFAULT_BOT_ID, PATHS } from '../src/doubao/protocol.js'

const snap = await readDesktopSignerSession(9222, AbortSignal.timeout(30_000))
const desktop = findDesktopIdentity()
if (!desktop) process.exit(1)
const url = new URL(PATHS.models, 'https://www.doubao.com')
for (const [key, value] of Object.entries({
  aid: '497858', device_platform: 'web', web_platform: 'browser', samantha_web: '1',
  device_id: desktop.deviceId, fp: desktop.fp, web_id: desktop.webId, tea_uuid: desktop.deviceId,
  web_tab_id: randomUUID(),
})) url.searchParams.set(key, value)
const result = await bridgeJson({ url: url.toString(), body: JSON.stringify({ language_code: 'zh', bot_id: DEFAULT_BOT_ID }), port: 9222, signal: AbortSignal.timeout(30_000), expectedUserId: snap.userId })
console.log('status', result.status, 'bytes', result.text.length)
let payload: any
try { payload = JSON.parse(result.text) } catch { console.log(result.text.slice(0, 1000)); process.exit(0) }
console.log('keys', Object.keys(payload), 'code', payload.code)
const data = payload.data
console.log('data keys', Object.keys(data ?? {}))
for (const [i, entry] of (data?.entry_list ?? []).entries()) {
  console.log('entry', i, JSON.stringify({ id: entry.id, name: entry.name, keys: Object.keys(entry), active: entry.active_switch_conf ? Object.keys(entry.active_switch_conf) : null }))
  const lists = [entry?.active_switch_conf?.menu_conf_v2?.model_list, entry?.active_switch_conf?.menu_conf]
  for (const list of lists) {
    if (!list) continue
    console.log(' list keys', Object.keys(list), 'items', (list.item_list ?? []).length)
    for (const item of (list.item_list ?? []).slice(0, 40)) console.log('  -', item.model_item_key, '|', item.name, '| default_mode', item.default_mode, '| key fields', Object.keys(item).slice(0, 20))
  }
}
console.log(JSON.stringify(payload).slice(0, 600))
