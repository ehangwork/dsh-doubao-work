import { bridgeAvailable, ensureBridge } from '../src/doubao/bridge.js'
console.log('available', await bridgeAvailable(9222, AbortSignal.timeout(5000)))
const t = Date.now()
const ac = new AbortController(); const timer = setTimeout(() => ac.abort(new Error('timeout')), 20000)
try { console.log('ensure', await ensureBridge(9222, { interactive: true, autoRestartRunning: true, signal: ac.signal }), 'in', Date.now() - t, 'ms') } catch (e) { console.log('ERR', e) } finally { clearTimeout(timer) }
process.exit(0)
