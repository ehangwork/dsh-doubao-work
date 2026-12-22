export declare class RequestCooldownError extends Error {
    readonly retryAfterMs: number;
    readonly deadline: number;
    constructor(retryAfterMs: number);
    get remainingMs(): number;
}
export declare class RequestSessionChangedError extends Error {
    constructor();
}
export interface RequestSchedulerControl {
    readonly epoch: number;
    /** Requests still preparing to dispatch must not outlive a cooldown. */
    readonly cooldownVersion: number;
    acquire(signal: AbortSignal): Promise<void>;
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
