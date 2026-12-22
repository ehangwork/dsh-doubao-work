import { type RequestBurstLimits } from './doubao/request-scheduler.js';
export type DoubaoTransport = 'auto' | 'direct' | 'bridge';
export interface RuntimeSettings {
    transport: DoubaoTransport;
    enableImages: boolean;
    autoRestartRunning: boolean;
    /** Local protective thresholds, not upstream quotas; missing fields keep defaults. */
    requestBurst: RequestBurstLimits;
}
export declare function runtimeSettingsFile(directory: string): string;
/** Settings saved from the panel override plugin Config values; bad files fall back field by field. */
export declare function readRuntimeSettings(directory: string, defaults: RuntimeSettings): RuntimeSettings;
export declare function writeRuntimeSettings(directory: string, value: RuntimeSettings): void;
