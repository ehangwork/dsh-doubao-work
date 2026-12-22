import type { WorkConfirmationDecision, WorkConfirmationPrompt } from './doubao/client.js';
export interface PendingConfirmation {
    id: string;
    sessionId: string;
    /** Present only for the risk-control waiting card. */
    kind?: 'verification';
    label: string;
    title: string;
    detail?: string;
    environment?: string;
    allowLabel: string;
    denyLabel: string;
    createdAt: string;
    expiresAt: string;
}
/**
 * Host-side waiting room for one explicit confirmation decision. The Web
 * client polls the session-scoped pending view and answers through the
 * authenticated panel route; nothing here ever selects a default decision.
 */
export declare class ConfirmationBroker {
    private readonly pending;
    ask(request: WorkConfirmationPrompt, signal?: AbortSignal, timeoutMs?: number): Promise<WorkConfirmationDecision>;
    list(sessionId: string | undefined): PendingConfirmation[];
    answer(id: string, decision: 'allow' | 'reject'): boolean;
    dispose(): void;
}
