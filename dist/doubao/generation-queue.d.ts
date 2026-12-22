/** Waiting generations per local account; the active generation is not included. */
export declare const ACCOUNT_GENERATION_QUEUE_LIMIT = 32;
export declare function beginDesktopSwitch(): () => void;
export declare function acquireAccountGeneration(accountId: string, signal?: AbortSignal): (() => void) | Promise<() => void>;
/** Retain critical-state observers until an active generation has finished cleanup. */
export declare function onAccountGenerationIdle(accountId: string, listener: () => void): void;
