import type { DoubaoSessionSecret } from '../types.js';
import { type CheckinObservation, type CheckinResult } from './protocol.js';
interface Frame {
    method?: string;
    sessionId?: string;
    params?: Record<string, unknown>;
}
export interface CheckinCdp {
    onEvent?: (frame: Frame) => void;
    call(method: string, params?: Record<string, unknown>, sessionId?: string, timeoutMs?: number): Promise<Record<string, unknown>>;
}
/** @internal Injection is for offline tests, never sourced from host configuration. */
export interface CheckinBrowserRuntime {
    cdp: CheckinCdp;
    sessionId: string;
    targetId: string;
    isClosed(): boolean;
    close(): Promise<void>;
}
export interface BrowserCheckinOptions {
    session: DoubaoSessionSecret;
    expectedUserId?: string;
    directory: string;
    signal?: AbortSignal;
    timeoutMs?: number;
    /** @internal Persist a review barrier synchronously before the single claim is released. */
    onClaimSubmitted?: () => void;
    /** @internal Deterministic offline browser tests. */
    launch?: (options: {
        directory: string;
        signal: AbortSignal;
    }) => Promise<CheckinBrowserRuntime>;
}
/** Starts only an owned, headless Chrome/Edge/Chromium process, with its own loopback CDP port. */
export declare function launchCheckinBrowser(options: {
    directory: string;
    signal: AbortSignal;
}): Promise<CheckinBrowserRuntime>;
/** Exactly one explicit claim; the official page supplies runtime identity and signatures. */
export declare function checkinWithBrowser(options: BrowserCheckinOptions): Promise<CheckinResult>;
/** Reads today's official activity state without clicking or allowing a claim. */
export declare function getCheckinStatusWithBrowser(options: BrowserCheckinOptions): Promise<CheckinObservation>;
export {};
