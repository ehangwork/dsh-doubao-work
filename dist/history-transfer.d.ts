import type { Account } from './types.js';
export interface PublicTransferRequest {
    id: string;
    fromAccountId: string;
    toAccountId: string;
    expiresAt: string;
    approved: boolean;
}
/** In-memory by design. Consent expires quickly and never survives a plugin restart. */
export declare class HistoryTransferGate {
    private readonly onChange?;
    private readonly now;
    private readonly requests;
    constructor(onChange?: (() => void) | undefined, now?: () => number);
    authorize(sessionId: string, fromAccountId: string, account: Account): {
        allowed: boolean;
        requestId?: string;
    };
    confirm(id: string, allow: boolean): void;
    list(): PublicTransferRequest[];
    private prune;
}
