import type { Account } from './types.js';
export interface WorkConversation {
    conversationId: string;
    /** Local protocol selection; never inferred from an upstream payload. */
    requestMode?: 'chat' | 'task';
    sectionId?: string;
    messageIndex?: number;
    localConversationId?: string;
    context?: {
        systemHash: string;
        toolsHash: string;
        messageHashes: string[];
    };
}
export interface ConversationStore {
    get(sessionId: string, account: Account): WorkConversation | undefined;
    /** Most recently confirmed upstream owner for this local Harness conversation. */
    getActiveAccountId?(sessionId: string): string | undefined;
    set(sessionId: string, account: Account, value: WorkConversation): void;
    /** Remove a rejected cloud cursor while retaining unrelated account bindings. */
    forget(sessionId: string, account: Account): void;
    /** Reserve local cursor capacity before starting a billable cloud request. */
    reserve?(sessionId: string, account: Account): () => void;
    /** Drop recomputable prefix hashes without discarding accepted cloud cursors. */
    clearContextCache?(accountId?: string): void;
    /** Remove all cursors for this account while preserving history ownership. */
    forgetAccount?(accountId: string): void;
}
interface Binding {
    sessionId: string;
    accountId: string;
    userId?: string;
    conversation: WorkConversation;
}
export declare const MAX_CONTEXT_MESSAGE_HASHES = 4096;
/** Prefix proofs are disposable and never own the durable cursor budget. */
export declare const MAX_CONTEXT_CACHE_BYTES = 1000000;
export declare class ConversationCapacityError extends Error {
    constructor();
}
type HistoryOwners = ReadonlyMap<string, string>;
interface BindingChange {
    key: string;
    binding?: Binding;
    bytes: number;
    cacheBytes: number;
    active?: boolean;
}
export declare class MemoryConversationStore implements ConversationStore {
    protected bindings: Map<string, Binding>;
    protected readonly activeKeys: Map<string, string>;
    protected readonly bindingBytes: Map<string, number>;
    protected readonly contextBytes: Map<string, number>;
    protected readonly cacheRecency: Map<string, true>;
    protected bytes: number;
    protected cacheBytes: number;
    protected historyOwners: HistoryOwners;
    private readonly reservations;
    get(sessionId: string, account: Account): WorkConversation | undefined;
    getActiveAccountId(sessionId: string): string | undefined;
    reserve(sessionId: string, account: Account): () => void;
    private admit;
    set(sessionId: string, account: Account, value: WorkConversation): void;
    forget(sessionId: string, account: Account): void;
    clearContextCache(accountId?: string): void;
    forgetAccount(accountId: string): void;
    private removeCursors;
    protected commit(changes: readonly BindingChange[], bytes: number, cacheBytes: number, owners: HistoryOwners): void;
}
export declare class FileConversationStore extends MemoryConversationStore {
    readonly directory: string;
    readonly file: string;
    constructor(directory?: string);
    protected commit(changes: readonly BindingChange[], bytes: number, cacheBytes: number, owners: HistoryOwners): void;
    private persist;
}
export {};
