import type { RequestSchedulerKind } from './request-scheduler.js';
export type RequestTransportKind = 'direct' | 'bridge' | 'fixture' | 'unknown';
export type RequestDiagnosticEvent = 'sent' | 'cooldown' | 'risk';
export interface RequestDiagnosticEntry {
    /** Epoch milliseconds; display only, never used for scheduling. */
    at: number;
    kind: RequestSchedulerKind;
    transport: RequestTransportKind;
    /** Milliseconds since this account's previous sent request; null when unknown or none. */
    gapMs: number | null;
    event: RequestDiagnosticEvent;
    /** Fixed local/upstream code or a local reason; never prompt text or credentials. */
    detail?: string;
    retryAfterMs?: number;
}
export interface RequestDiagnosticInput {
    kind: RequestSchedulerKind;
    transport: RequestTransportKind;
    event: RequestDiagnosticEvent;
    detail?: string;
    retryAfterMs?: number;
}
/**
 * Bounded, per-account operational trace for tuning local burst protection.
 * It stores only the request kind, transport, interval and fixed codes/reasons.
 */
export declare function recordRequestDiagnostic(accountId: string | undefined, input: RequestDiagnosticInput, now?: number): void;
/** Newest first; returns copies so callers cannot mutate the recorded history. */
export declare function recentRequestDiagnostics(accountId: string | undefined, limit?: number): RequestDiagnosticEntry[];
export declare function resetRequestDiagnostics(accountId?: string): void;
