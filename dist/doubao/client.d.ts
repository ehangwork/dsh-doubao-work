import type { WorkConversation } from '../conversations.js';
import type { DoubaoSessionSecret, ModelConfig, QuotaSummary, SessionIdentity } from '../types.js';
import { type CheckinResult, type DoubaoImage, type WorkRequestMode } from './protocol.js';
import { type EmulatedToolCall, type InboundTool } from './tools.js';
import { type DesktopIdentity } from './desktop-identity.js';
import { type BridgeDiagnosis, type BridgeInteractionReceipt, type BridgeInteractionSubmission, type BridgeTransport } from './bridge.js';
import { type WorkInputImage } from './image-input.js';
import { type DoubaoProjectSummary } from './project.js';
import type { WaitForUser } from '../work-confirmations.js';
import { type WorkDeadline, type WorkTimeouts } from './work-timeouts.js';
export type { WorkInputImage } from './image-input.js';
export declare class DoubaoError extends Error {
    readonly code: string;
    readonly status?: number | undefined;
    readonly upstreamCode?: number | undefined;
    readonly local: boolean;
    retryAfterMs?: number;
    /**
     * The upstream risk challenge explicitly refused this request before any
     * generation was accepted. Only then may the Host retry the same turn after
     * the user confirms that the official verification has completed.
     */
    retryAfterVerification?: boolean;
    constructor(message: string, code: string, status?: number | undefined, upstreamCode?: number | undefined, local?: boolean);
}
/**
 * `BRIDGE_UNAVAILABLE` with the cause that produced it.
 *
 * A plain code is all the public error table needs, and that is exactly the
 * problem: "the bridge is unavailable" covers four different machine states with
 * four different fixes, and the table flattened all of them into one sentence.
 * This subclass carries the diagnosis so the same message the user sees says
 * which state they are in — see `describeBridgeState`.
 */
export declare class BridgeUnavailableError extends DoubaoError {
    readonly bridgeState: BridgeDiagnosis | undefined;
    constructor(bridgeState: BridgeDiagnosis | undefined);
}
export declare class WorkCooldownError extends DoubaoError {
    readonly reason?: string | undefined;
    constructor(retryAfterMs: number, reason?: string | undefined);
}
/** Reference endpoint measurement; classify only after an actual request rejection.
 * https://github.com/Wahwayhale/dsh-connect-doubao/blob/0b009753d961d0dc86976ed1d060cf32e3797337/src/doubao-shim.ts#L641-L672
 */
export declare const DOUBAO_PROMPT_MAX_BYTES = 262144;
interface WorkRequestDiagnostics {
    promptBytes: number;
    toolCount: number;
}
/** Fixed work-request diagnostics; upstream text and prompt content are never retained. */
export declare class WorkRequestError extends DoubaoError {
    readonly promptBytes: number;
    readonly toolCount: number;
    constructor(error: DoubaoError, diagnostics: WorkRequestDiagnostics);
}
/** Re-render from numeric fields so an overwritten Error.message cannot enter activity logs. */
export declare function formatWorkRequestError(error: WorkRequestError): string;
export type WorkRequestKind = 'model-test' | 'harness' | 'compaction' | 'direct';
export interface WorkRequestShape {
    kind: WorkRequestKind;
    requestMode?: WorkRequestMode;
    promptBytes: number;
    toolCount: number;
    effort: string;
    continued: boolean;
    clearContext: boolean;
    riskSource: 'upstream' | 'local-block';
    contentType?: string;
    frameEvents?: readonly string[];
}
export declare class WorkRiskDiagnosticError extends DoubaoError {
    readonly diagnostics: Readonly<WorkRequestShape>;
    constructor(error: DoubaoError, diagnostics: WorkRequestShape);
}
/** Shape-only comparison data; never includes prompt text, cookies, device IDs, or request URLs. */
export declare function formatWorkRiskDiagnostics(error: WorkRiskDiagnosticError): string;
export type WorkStreamPhase = 'preparing' | 'request' | 'first-response' | 'response' | 'draining' | 'sub-agent' | 'handoff';
export interface WorkStreamDiagnostics {
    receivedBytes: number;
    frameCount: number;
    recognizedFrames: number;
    ackPolls: number;
    nativeCommands: number;
}
type WorkTimeoutKind = WorkDeadline | 'transport';
/** Numeric, fixed-schema diagnostics distinguish a silent stream from unhandled frames. */
export declare class WorkTimeoutError extends DoubaoError {
    readonly phase: WorkStreamPhase;
    readonly timeoutKind: WorkTimeoutKind;
    readonly limitMs: number;
    readonly diagnostics: Readonly<WorkStreamDiagnostics>;
    constructor(phase: WorkStreamPhase, diagnostics: WorkStreamDiagnostics, timeoutKind?: WorkTimeoutKind, limitMs?: number);
}
export declare function formatWorkTimeoutError(error: WorkTimeoutError): string;
export type CheckinPhase = 'activity' | 'claim' | 'verification';
/** Fixed request context only; never include request URLs or upstream response text. */
export declare class CheckinRequestError extends DoubaoError {
    readonly phase: CheckinPhase;
    readonly httpStatus?: number | undefined;
    constructor(error: DoubaoError, phase: CheckinPhase, httpStatus?: number | undefined);
}
export interface WorkConfirmationPrompt {
    sessionId?: string;
    /** `verification` renders a risk-control waiting card, not an upstream approval. */
    kind?: 'verification';
    label: string;
    title: string;
    detail?: string;
    environment?: string;
    allowLabel: string;
    denyLabel: string;
    allowText?: string;
    denyText?: string;
}
export type WorkConfirmationDecision = 'allow' | 'reject' | 'unavailable';
export interface WorkChatOptions {
    model: ModelConfig;
    images?: readonly WorkInputImage[];
    /** Ordinary chat has no local runtime; task requests retain native tool handshakes. */
    requestMode?: WorkRequestMode;
    reasoningEffort?: string;
    requestKind?: WorkRequestKind;
    conversation?: WorkConversation;
    clearContext?: boolean;
    /** Applied only when creating a work conversation. */
    project?: {
        projectId: string;
        projectName?: string;
    };
    skill?: 'imageGen';
    /** Task command mapping; in chat mode these describe the adapter's text tools for diagnostics only. */
    declaredTools?: readonly InboundTool[];
    signal?: AbortSignal;
    /** Internal replay barrier: upstream accepted the task or began a local command. */
    onProgress?: () => void;
    /** Ask the user in Harness and return one explicit decision for this turn. */
    confirmInteraction?: (confirmation: WorkConfirmationPrompt, signal?: AbortSignal) => Promise<WorkConfirmationDecision>;
    /** Let the active Harness dock relay official-client authorization wait states. */
    waitForUser?: WaitForUser;
    /** @internal Test seam replacing the official desktop client's communicate bridge. */
    submitInteraction?: (input: BridgeInteractionSubmission, signal?: AbortSignal) => Promise<BridgeInteractionReceipt>;
    /** @internal Test seam replacing the signed confirmation-result upload. */
    uploadWarnResult?: (serverOption: Record<string, unknown>, signal?: AbortSignal) => Promise<void>;
}
export type ModelTestCapability = 'text' | 'image-input' | 'reasoning' | 'image-generation';
export interface ModelTestResult {
    capability: ModelTestCapability;
    latencyMs: number;
    reasoningVisible?: boolean;
    images?: Array<{
        url: string;
        width?: number;
        height?: number;
    }>;
}
export declare function modelTestImages(images?: readonly DoubaoImage[]): DoubaoImage[];
export interface WorkStreamEvent {
    text?: string;
    reasoning?: string;
    conversationId?: string;
    conversation?: WorkConversation;
    toolCalls?: EmulatedToolCall[];
    /** Current image results, including upgraded URLs for previously seen tasks. */
    images?: DoubaoImage[];
    /** The remote command was acknowledged as handed off, not reported executed. */
    handoff?: boolean;
    done?: boolean;
}
export type WorkGenerationOutcome = 'completed' | 'rejected' | 'cancelled' | 'uncertain';
export interface WorkGenerationLifecycle {
    /** Persist synchronously before handing the generation to its transport. */
    beforeDispatch(): string;
    /** Settle only after stream, responder and independent stop cleanup finish. */
    settled(operationId: string, outcome: WorkGenerationOutcome): void;
}
export interface DoubaoClientOptions {
    session: DoubaoSessionSecret;
    accountId?: string;
    /** Expected signer identity and verified profile for explicit desktop selection. */
    identity?: SessionIdentity;
    /** Object-storage uploads only; account APIs always use the signer. */
    fetch?: typeof globalThis.fetch;
    /** @internal Explicit offline protocol fixture. Never falls back to the global network. */
    requestForTests?: typeof globalThis.fetch;
    /** Explicit millisecond ceiling for callers that provide their own budget. */
    timeoutMs?: number;
    /** Resolve once per generation, even when Harness reuses the account client. */
    workTimeouts?: WorkTimeouts | (() => WorkTimeouts);
    random?: () => number;
    /** Use the official client's long-lived device fingerprint for signed requests. */
    desktopIdentity?: boolean;
    /** Defaults to true. Disabling the signer stops all account requests locally. */
    bridge?: boolean;
    /**
     * Send account requests directly with the session's Cookie, without the
     * official client page's request signature. Used by the disk-cookie path:
     * it needs no desktop client process, but may be refused by risk control.
     */
    direct?: boolean;
    /**
     * With direct mode, keep light account calls on direct HTTPS but force chat,
     * streaming, compaction and generation work through the signed bridge. Used by
     * automatic transport selection so heavy requests never silently fall back to
     * unsigned direct requests when the bridge is unavailable.
     */
    heavyViaBridge?: boolean;
    /** @deprecated Legacy fallback values are treated as strict; unsigned fallback is removed. */
    bridgePolicy?: 'strict' | 'fallback';
    bridgePort?: number;
    /** Restart an already-running desktop client without asking only when explicitly enabled. */
    autoRestartRunning?: boolean;
    /** Upper bound for interactive bridge preparation, separate from generation. */
    bridgePrepareTimeoutMs?: number;
    bridgeTransport?: BridgeTransport;
    /** @internal Test seam: explain an unavailable bridge without probing the real machine. */
    bridgeDiagnosis?: (signal?: AbortSignal) => Promise<BridgeDiagnosis | undefined>;
    desktopIdentityReader?: () => DesktopIdentity | undefined;
    generationLifecycle?: WorkGenerationLifecycle;
}
interface ClientOptions extends DoubaoClientOptions {
}
/** Empty control polls wait 1–3 seconds; no fixed-frequency retry loop. */
export declare function workAckPollDelay(random?: () => number): number;
export declare class DoubaoClient {
    private readonly session;
    private readonly fetcher;
    private readonly timeoutMs;
    private readonly workTimeouts;
    private readonly random;
    private readonly requestScheduler?;
    private readonly requestEpoch?;
    private readonly cookies;
    private readonly clientEnvId;
    private readonly desktop;
    private readonly identity?;
    private readonly bridgeEnabled;
    private readonly requestForTests?;
    private readonly directTransport?;
    private readonly heavyViaBridge;
    private readonly bridgePort;
    private readonly autoRestartRunning?;
    private readonly bridgePrepareTimeoutMs;
    private readonly bridgeTransport?;
    private readonly bridgeDiagnosis?;
    /** True only when nothing was injected, so a probe cannot reach the real machine in a test. */
    private readonly canProbeBridge;
    private readonly bridgeChatKeys;
    private readonly responseCooldowns;
    private readonly generationLifecycle?;
    private readonly accountId?;
    private lastRequestKind;
    private lastDispatchTransport?;
    private readonly riskRecorded;
    private blocked?;
    private blockedUntil?;
    constructor(options: ClientOptions);
    private assertCurrent;
    /** Heavy work never silently falls back to the unsigned direct transport. */
    private usesBridge;
    private directFetchFor;
    private lifecycle;
    private safe;
    private cooldown;
    private failure;
    private risk;
    private upstream;
    private query;
    private absorb;
    /** Read only a small JSON error envelope; HTML and arbitrary upstream text stay private. */
    private errorEnvelope;
    private requestHeaders;
    /** Stop the ACKed question independently of a cancelled or failed request. */
    private stopGeneration;
    private admitRequest;
    /** Signed storage requests share admission and cooldowns without borrowing session headers. */
    private imageUploadRequest;
    private request;
    /** All refusals end this attempt; no transport retry can create another generation. */
    private processResponse;
    /** A work request can return an explicit JSON refusal with HTTP 200. */
    private workEnvelopeFailure;
    private deviceId;
    private assertSignerEnabled;
    /** Only interactive foreground operations may start or ask to restart the official client. */
    private prepareBridge;
    /**
     * Explain a bridge that answered "not available".
     *
     * Diagnosis is bounded and passive, and a diagnosis that itself fails still
     * throws the right error — the user gets the generic sentence rather than a
     * second, unrelated failure replacing the first.
     */
    private bridgeUnavailable;
    private assertRequestAdmission;
    private transportFor;
    private noteCooldown;
    private noteRisk;
    private bridgeFailure;
    private signedRequest;
    private requestViaBridge;
    private verifyBridgeIdentity;
    /**
     * POST one `/im/*` command. The encodings suffix is mandatory for these
     * endpoints; the ordinary JSON content type is rejected as 712012002.
     */
    private imCommand;
    /** One deadline covers all project pages and any subsequent create request. */
    private projectOperation;
    /** List the projects visible to this account, excluding tombstones. */
    listProjects(signal: AbortSignal): Promise<DoubaoProjectSummary[]>;
    /** Create a project and return its server id. */
    createProject(name: string, signal: AbortSignal): Promise<DoubaoProjectSummary>;
    /** Resolve a project by exact name; create it on first use. */
    resolveProjectByName(name: string, signal: AbortSignal): Promise<DoubaoProjectSummary>;
    private json;
    private readonly;
    /** Explicit manual activation only. Never called by requests or background checks. */
    syncDesktopAccount(parent: AbortSignal, checkSelection: () => void): Promise<void>;
    getIdentity(parent?: AbortSignal): Promise<SessionIdentity>;
    /**
     * Load the work-model catalog.
     *
     * Background refreshes (for example immediately after login) must remain
     * passive: they may only use an already-running signing bridge.  A manual
     * refresh from the settings page is an explicit foreground action, so it may
     * prepare the bridge and, when necessary, ask to restart a running client
     * without a debugging port.  Keeping this choice at the client boundary
     * avoids making every account API interactive.
     */
    listModels(options?: {
        prepareBridge?: boolean;
        signal?: AbortSignal;
    }): Promise<ModelConfig[]>;
    getQuota(options?: {
        prepareBridge?: boolean;
        signal?: AbortSignal;
    }): Promise<QuotaSummary>;
    /** Claims only an explicit daily task offered to this account, without creating a chat. */
    checkin(signal?: AbortSignal): Promise<CheckinResult>;
    /** Sends one explicit, real work-mode capability probe. Some probes consume work quota. */
    testModel(model: ModelConfig, signal?: AbortSignal, capability?: ModelTestCapability): Promise<ModelTestResult>;
    /** Only private bookkeeping under .sessions is ever written by this plugin. */
    private bookkeeping;
    private localResponder;
    private submitConfirmationDecision;
    streamWorkChat(prompt: string, options: WorkChatOptions): AsyncGenerator<WorkStreamEvent>;
}
