import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type DoubaoTransport = 'auto' | 'direct' | 'bridge'

export interface RuntimeSettings {
  transport: DoubaoTransport
  enableImages: boolean
  autoRestartRunning: boolean
}

export function runtimeSettingsFile(directory: string): string {
  return join(directory, 'runtime-settings.json')
}

/** Settings saved from the panel override plugin Config values; bad files fall back field by field. */
export function readRuntimeSettings(directory: string, defaults: RuntimeSettings): RuntimeSettings {
  const result: RuntimeSettings = { ...defaults }
  try {
    const file = runtimeSettingsFile(directory)
    if (!existsSync(file)) return result
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
    if (raw && typeof raw === 'object') {
      if (raw.transport === 'auto' || raw.transport === 'direct' || raw.transport === 'bridge') result.transport = raw.transport
      if (typeof raw.enableImages === 'boolean') result.enableImages = raw.enableImages
      if (typeof raw.autoRestartRunning === 'boolean') result.autoRestartRunning = raw.autoRestartRunning
    }
  } catch { /* Corrupt settings must never break plugin startup. */ }
  return result
}

export function writeRuntimeSettings(directory: string, value: RuntimeSettings): void {
  mkdirSync(directory, { recursive: true })
  const file = runtimeSettingsFile(directory)
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  renameSync(temp, file)
}
