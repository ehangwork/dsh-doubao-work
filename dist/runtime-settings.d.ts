export type DoubaoTransport = 'auto' | 'direct' | 'bridge';
export interface RuntimeSettings {
    transport: DoubaoTransport;
    enableImages: boolean;
    autoRestartRunning: boolean;
}
export declare function runtimeSettingsFile(directory: string): string;
/** Settings saved from the panel override plugin Config values; bad files fall back field by field. */
export declare function readRuntimeSettings(directory: string, defaults: RuntimeSettings): RuntimeSettings;
export declare function writeRuntimeSettings(directory: string, value: RuntimeSettings): void;
