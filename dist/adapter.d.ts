import type { Account, ModelConfig } from './types.js';
import { DoubaoClient, type DoubaoClientOptions, type WorkConfirmationDecision, type WorkConfirmationPrompt } from './doubao/client.js';
export { ACCOUNT_GENERATION_QUEUE_LIMIT } from './doubao/generation-queue.js';
import { type InboundTool } from './doubao/tools.js';
import { LlmAdapterBase } from './protocol/host.js';
import { type ConversationStore } from './conversations.js';
import type { HistoryTransferGate } from './history-transfer.js';
import type { WorkConfirmations } from './work-confirmations.js';
export declare const PROVIDER_ID = "doubao";
export declare const PROVIDER_NAME = "\u8C46\u5305\u5DE5\u4F5C \u00B7 Doubao Work";
interface Block {
    type: string;
    text?: string;
    id?: string;
    name?: string;
    arguments?: string;
    [key: string]: unknown;
}
interface Message {
    role: string;
    content: Block[] | string;
    toolCallId?: string;
    source?: {
        callId?: string;
        kind?: string;
    };
}
interface Tool {
    name: string;
    description?: string;
    parameters?: unknown;
}
export interface GenerateOptions {
    model: string;
    messages?: Message[];
    system?: string;
    maxTokens?: number;
    temperature?: number;
    stop?: string[];
    tools?: Tool[];
    reasoningEffort?: string;
    signal?: AbortSignal;
    purpose?: string;
    sessionId?: string;
}
export type HostChunk = {
    type: 'block-start';
    index: number;
    blockType: string;
} | {
    type: 'text-delta' | 'reasoning-delta';
    index: number;
    text: string;
} | {
    type: 'tool-call-delta';
    index: number;
    id: string;
    name?: string;
    argumentsDelta: string;
} | {
    type: 'block-end';
    index: number;
    block: Block;
} | {
    type: 'finish';
    reason: {
        kind: string;
        failure?: {
            message: string;
            code: string;
            status?: number;
            offloadImages?: number;
        };
    };
};
export interface AccountPoolBinding {
    resolve: () => Account | undefined;
    /** Record the failed account and select an untried member from this request's snapshot. */
    next: (error: unknown) => Account | undefined;
    recordFailure?: (error: unknown) => void;
}
export interface AdapterDeps {
    /** The plugin lifetime also owns requests created by the Host adapter. */
    signal?: AbortSignal;
    getAccount: () => Account | undefined;
    /** Lazily pick up the desktop client's login before a request needs an account. */
    ensureAccount?: (signal?: AbortSignal) => Promise<Account | undefined>;
    getModels: () => ModelConfig[];
    /** Manually selected profile owner, or null for the shared catalog (pool or no account). */
    getModelProfileId?: () => string | null;
    /** Exact opt-in names, still restricted to the tools supplied by the current Host request. */
    allowedPluginTools?: readonly string[];
    /** Validate the bound account without changing the request-scoped selection. */
    isAccountCurrent?: (account: Account) => boolean;
    bindAccountPool?: (signal?: AbortSignal) => AccountPoolBinding;
    getSelectionRevision?: () => number;
    /** Select a different account only for an explicit failure before upstream progress. */
    switchAccount?: (failed: Account, attemptedIds: ReadonlySet<string>, error: unknown, expectedRevision?: number) => Account | undefined;
    attachments?: () => unknown;
    onError?: (error: unknown, account?: Account) => void;
    createClient?: (account: Account) => DoubaoClient;
    clientOptions?: Partial<DoubaoClientOptions>;
    conversations?: ConversationStore;
    /** Optional live confirmation gate. Older/offline adapters retain prior behavior when omitted. */
    historyTransfers?: Pick<HistoryTransferGate, 'authorize'>;
    /** Show a Doubao confirmation in the Harness conversation and return one explicit choice. */
    confirmInteraction?: (confirmation: WorkConfirmationPrompt, signal?: AbortSignal) => Promise<WorkConfirmationDecision>;
    /** Ephemeral official-client authorization notices shown in the Harness composer dock. */
    workConfirmations?: Pick<WorkConfirmations, 'wait'>;
    /**
     * Show a verification card after a risk challenge and wait for the user to say
     * the official verification is done. Only a refused request that was never
     * accepted upstream reaches this callback.
     */
    waitForVerification?: (request: VerificationWaitRequest, signal?: AbortSignal) => Promise<VerificationWaitResult>;
    /** True when the account is paused for risk verification, e.g. after a concurrent refusal. */
    isVerificationPaused?: (account: Account) => boolean;
    /** Compatibility hook for adapters that do not expose profile identity. */
    isManuallySelectedAccount?: (account: Account) => boolean;
    project?: () => {
        projectId: string;
        projectName?: string;
    } | undefined;
    /** Resolve the project for the account and trusted Host session bound to this attempt. */
    resolveProject?: (account: Account, signal?: AbortSignal, sessionId?: string) => Promise<{
        projectId: string;
        projectName?: string;
    } | undefined>;
}
export interface VerificationWaitRequest {
    readonly sessionId: string;
    readonly account: Account;
}
export interface VerificationWaitResult {
    readonly retry: boolean;
    /** Freshly synced account snapshot used for the retry, when available. */
    readonly account?: Account;
}
/** Tool call/result pairings are explicitly replayed in full or proven-prefix incremental requests. */
export declare function buildWorkPrompt(options: GenerateOptions, tools: readonly InboundTool[]): string;
export declare class DoubaoAdapter extends LlmAdapterBase {
    private readonly deps;
    private readonly clients;
    private readonly conversations;
    private readonly activeConversations;
    constructor(deps: AdapterDeps);
    providerInfo(provider: string): object;
    /** The adapter owns narrowly guarded account failover; the Host must never replay work. */
    providerRetryPolicy(): object;
    imageRequestPricing(): undefined;
    imageRequestTarget(_provider: string, _model: string, image: {
        width: number;
        height: number;
        bytes: number;
    }): {
        width: number;
        height: number;
        maxBytes: number;
        maxImageBytes: number;
        imageTargetBytes: number;
    };
    listModels(provider: string): Promise<Record<string, unknown>[]>;
    private configuredModel;
    resolveModel(provider: string, id: string, signal?: AbortSignal): Promise<Record<string, unknown>>;
    prepareCall(provider: string, id: string, signal?: AbortSignal): Promise<{
        model: Record<string, unknown>;
        stream: (options: GenerateOptions) => AsyncGenerator<HostChunk>;
    }>;
    stream(options: GenerateOptions): AsyncGenerator<HostChunk>;
    private client;
    private readInputImage;
    private reportFailure;
    private failureChunk;
    private run;
    private runAttempt;
}
export declare function createDoubaoAdapter(deps: AdapterDeps): DoubaoAdapter;
