export interface RequestBurstLimits {
    workWindowMs: number;
    workLimit: number;
    compactionWindowMs: number;
    compactionLimit: number;
    cooldownMs: number;
}
export declare const REQUEST_BURST_LIMITS: Readonly<RequestBurstLimits>;
/** Adjust the local protective thresholds at runtime. These are not upstream quotas. */
export declare function configureRequestBurstLimits(partial: Partial<RequestBurstLimits>): void;
export declare function resetRequestBurstLimits(): void;
/** Current local protective thresholds (copy) for display; reading never admits work. */
export declare function currentRequestBurstLimits(): RequestBurstLimits;
export type RequestSchedulerKind = 'light' | 'work' | 'compaction';
export declare class RequestCooldownError extends Error {
    readonly retryAfterMs: number;
    readonly reason?: string | undefined;
    readonly deadline: number;
    constructor(retryAfterMs: number, reason?: string | undefined);
    get remainingMs(): number;
}
export declare class RequestSessionChangedError extends Error {
    constructor();
}
export interface RequestSchedulerControl {
    readonly epoch: number;
    /** Requests still preparing to dispatch must not outlive a cooldown. */
    readonly cooldownVersion: number;
    acquire(signal: AbortSignal, kind?: RequestSchedulerKind): Promise<void>;
    assertCurrent(epoch: number): void;
    assertAvailable(): void;
    backoff(): RequestCooldownError;
    pause(error: Error): void;
    readonly pauseReason: Error | undefined;
    /** Read-only presentation of rate cooling; reading never admits a request. */
    readonly retryAt: number | undefined;
    /** User explicitly confirmed the official verification: clear both pause and cooldown. */
    resumeVerification(): void;
    onPause(listener: (error: Error | undefined) => void): () => void;
    onBlocked(listener: (error: Error) => void): () => void;
}
export declare function getAccountScheduler(accountId: string): RequestSchedulerControl;
/** Explicitly saving a verified login lifts verification pause, retaining throttling. */
export declare function resumeAccountScheduler(accountId: string): void;
/** Removing an account also invalidates clients that were already using it. */
export declare function retireAccountScheduler(accountId: string): void;
export declare function resetAccountScheduler(accountId: string): void;
