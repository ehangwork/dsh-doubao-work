export interface WorkNotice {
    label: string;
    title?: string;
    environment?: string;
}
export type WorkDecision = 'handled' | 'stop' | 'expired' | 'unavailable';
export type WaitForUser = (notice: WorkNotice, signal: AbortSignal) => Promise<WorkDecision>;
/** Ephemeral notifications only. The official client remains the authority for upstream actions. */
export declare class WorkConfirmations {
    private readonly pending;
    private readonly viewers;
    list(session: string, accountId: string | null): (WorkNotice & {
        id: string;
        expiresAt: string;
    })[];
    wait(session: string, accountId: string, notice: WorkNotice, signal: AbortSignal): Promise<WorkDecision>;
    answer(session: string, accountId: string | null, id: string, action: 'handled' | 'stop'): boolean;
    cancel(accountId?: string): void;
}
