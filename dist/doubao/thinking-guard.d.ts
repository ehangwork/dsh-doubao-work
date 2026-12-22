export interface ThinkingLoopGuardOptions {
    windowChars?: number;
    /** Character weight of distinct lines divided by all non-empty lines. */
    maxDistinctCharRatio?: number;
    minLines?: number;
    minLoopChars?: number;
}
export interface ThinkingLoopDiagnostics {
    observedChars: number;
    lines: number;
    distinctLines: number;
    distinctCharRatio: number;
    runChars: number;
}
export interface ThinkingLoopGuard {
    /** Returns true once, when the repetitive tail passes the sustained floor. */
    observe(delta: string): boolean;
    readonly detected: boolean;
    readonly diagnostics: ThinkingLoopDiagnostics | undefined;
}
/** Unset means enabled; explicit falsy spellings let callers opt out. */
export declare function thinkingGuardEnabled(raw?: string | undefined): boolean;
export declare function createThinkingLoopGuard(options?: ThinkingLoopGuardOptions): ThinkingLoopGuard;
