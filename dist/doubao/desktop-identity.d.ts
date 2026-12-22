export interface DesktopIdentity {
    deviceId: string;
    /** The desktop client sends `verify_` + device id, not the s_v_web_id cookie. */
    fp: string;
    webId: string;
    source: string;
}
export declare function candidateUserDataDirs(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, home?: string): string[];
/** `aha.device.device_id` is plain JSON and survives client restarts and compaction. */
export declare function readLocalStateIdentity(dir: string): Pick<DesktopIdentity, 'deviceId' | 'source'> | undefined;
/** First usable profile directory wins; the identity itself never leaves this process. */
export declare function findDesktopIdentity(env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform, home?: string): DesktopIdentity | undefined;
