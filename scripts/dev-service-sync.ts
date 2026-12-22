/** Dev-only: exercises the real service sync path against a throwaway store. */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DockService } from '../src/service.js'

process.env.DOUBAO_WORK_HOME = mkdtempSync(join(tmpdir(), 'doubao-work-dev-'))
const service = new DockService({
  clientOptions: { desktopIdentity: true, bridge: true, bridgePolicy: 'strict', bridgePort: 9222, autoRestartRunning: true },
  autoRestartRunning: true,
  onModelsUpdated: () => console.log('[models updated event]'),
})
try {
  const account = await service.ensureDesktopAccount(AbortSignal.timeout(90_000))
  console.log('account:', account?.label, account?.source, account?.identity?.userId)
  const models = service.getModels()
  console.log('models:', models.length, '| enabled:', models.filter(m => m.enabled).length)
  console.log(models.map(m => `${m.id}(${m.name})${m.images ? ' [img]' : ''}${m.enabled ? '' : ' [off]'}`).join(', '))
} finally {
  await service.dispose()
}
