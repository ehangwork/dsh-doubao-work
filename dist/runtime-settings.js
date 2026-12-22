import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { REQUEST_BURST_LIMITS } from './doubao/request-scheduler.js';
export function runtimeSettingsFile(directory) {
    return join(directory, 'runtime-settings.json');
}
/** Settings saved from the panel override plugin Config values; bad files fall back field by field. */
export function readRuntimeSettings(directory, defaults) {
    const result = { ...defaults, requestBurst: { ...defaults.requestBurst } };
    try {
        const file = runtimeSettingsFile(directory);
        if (!existsSync(file))
            return result;
        const raw = JSON.parse(readFileSync(file, 'utf8'));
        if (raw && typeof raw === 'object') {
            if (raw.transport === 'auto' || raw.transport === 'direct' || raw.transport === 'bridge')
                result.transport = raw.transport;
            if (typeof raw.enableImages === 'boolean')
                result.enableImages = raw.enableImages;
            if (typeof raw.autoRestartRunning === 'boolean')
                result.autoRestartRunning = raw.autoRestartRunning;
            if (raw.requestBurst && typeof raw.requestBurst === 'object' && !Array.isArray(raw.requestBurst)) {
                const saved = raw.requestBurst;
                for (const key of Object.keys(REQUEST_BURST_LIMITS)) {
                    const value = saved[key];
                    if (typeof value === 'number' && Number.isInteger(value) && value > 0)
                        result.requestBurst[key] = value;
                }
            }
        }
    }
    catch { /* Corrupt settings must never break plugin startup. */ }
    return result;
}
export function writeRuntimeSettings(directory, value) {
    mkdirSync(directory, { recursive: true });
    const file = runtimeSettingsFile(directory);
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
    renameSync(temp, file);
}
//# sourceMappingURL=runtime-settings.js.map