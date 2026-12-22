import type { DockState, Account, PublicAccount, DoubaoSessionSecret, SessionIdentity, VerifiedAccountImport, ActivityMetadata, RequestBarrier, GenerationIntent } from './types.js';
export declare function configDirectory(env?: NodeJS.ProcessEnv): string;
export interface CredentialRecoverySummary {
    accountCount: number;
    accounts: Array<{
        id: string;
        label: string;
    }>;
    backupFiles: string[];
    pendingBackup: boolean;
}
export declare function requestBarrierKey(account: Pick<Account, 'id' | 'identity'>): string;
export declare class RequestIntentPendingError extends Error {
    readonly code = "GENERATION_UNCONFIRMED";
    readonly status = 409;
    constructor();
}
export declare class DockStore {
    readonly directory: string;
    private data;
    private writing;
    private recoveryAccounts;
    private recoverySource?;
    private readonly sealedSessions;
    readonly file: string;
    constructor(directory?: string);
    credentialRecovery(): CredentialRecoverySummary | undefined;
    private preserveRecoverySource;
    private serialize;
    snapshot(): DockState;
    snapshot<K extends keyof DockState>(...keys: K[]): Pick<DockState, K>;
    /** Copy just the requested catalog, even when many accounts have saved preferences. */
    modelsFor(profileId: string | null): DockState['models'];
    mutate<T>(update: (draft: DockState) => T): T;
    private commit;
    private commitDraft;
    publicAccounts(): PublicAccount[];
    account(id?: string): Account | undefined;
    requestBarrier(account: Pick<Account, 'id' | 'identity'>): RequestBarrier | undefined;
    saveRequestBarrier(account: Pick<Account, 'id' | 'identity'>, barrier: RequestBarrier | undefined): void;
    requestIntent(account: Pick<Account, 'id' | 'identity'>): GenerationIntent | undefined;
    beginRequestIntent(account: Pick<Account, 'id' | 'identity'>): string;
    settleRequestIntent(account: Pick<Account, 'id' | 'identity'>, operationId: string, outcome: 'completed' | 'rejected' | 'cancelled' | 'uncertain'): void;
    saveSession(session: DoubaoSessionSecret, identity: SessionIdentity, label: string | undefined, source: Account['source']): {
        id: string;
        updated: boolean;
    };
    importAccounts(entries: readonly VerifiedAccountImport[]): {
        added: number;
        updated: number;
        changedSessionIds: string[];
    };
    rename(id: string, label: unknown): void;
    activity(action: string, status: 'success' | 'error', metadata?: ActivityMetadata): void;
}
export declare function readIdentity(value: unknown, previous?: SessionIdentity): SessionIdentity | undefined;
