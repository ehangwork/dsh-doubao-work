import { type DesktopAccountSelection, type DesktopAccountTarget } from './account-menu.js';
export declare const DEFAULT_BRIDGE_PORT = 9222;
export declare const BRIDGE_STREAM_BUFFER_MAX_BYTES = 8388608;
export declare const BRIDGE_STREAM_HIGH_WATER_BYTES = 262144;
export declare class BridgeTimeoutError extends Error {
    readonly code = "BRIDGE_TIMEOUT";
    constructor();
}
export declare class BridgeBufferOverflowError extends Error {
    readonly code = "BRIDGE_BUFFER_OVERFLOW";
    constructor();
}
export interface BridgeJsonResult {
    status: number;
    text: string;
}
export interface BridgeResponseMetadata {
    status: number;
    contentType: string;
}
/** Fixed page-request header profiles; session headers are never forwarded. */
export type BridgeJsonProtocol = 'json' | 'im';
export type BridgeIdentityErrorCode = 'BRIDGE_ACCOUNT_MISMATCH' | 'BRIDGE_IDENTITY_UNCONFIRMED';
export declare const BRIDGE_ACCOUNT_MISMATCH_MESSAGE = "\u5B98\u65B9\u5BA2\u6237\u7AEF\u4E0E\u63D2\u4EF6\u6240\u9009\u8D26\u53F7\u4E0D\u4E00\u81F4\u3002\u8BF7\u5728\u8D26\u53F7\u9875\u70B9\u51FB\u300C\u540C\u6B65\u5230\u8C46\u5305\u300D\uFF0C\u6216\u5728\u8C46\u5305\u91CC\u624B\u52A8\u5207\u6362\u540E\u91CD\u8BD5\u3002\u672C\u8F6E\u672A\u53D1\u9001\u4E1A\u52A1\u8BF7\u6C42\u6216\u76F4\u8FDE\u8BF7\u6C42\u3002";
/** Fixed diagnostics only: page identities and response bodies never cross this boundary. */
export declare class BridgeIdentityError extends Error {
    readonly code: BridgeIdentityErrorCode;
    constructor(code: BridgeIdentityErrorCode);
}
export interface BridgeTransport {
    available(port: number, signal?: AbortSignal): Promise<boolean>;
    ensure(port: number, options?: BridgeEnsureOptions): Promise<boolean>;
    /** Only for a foreground activation. A click does not establish the signer's identity. */
    switchAccount?(target: DesktopAccountTarget, port: number, signal: AbortSignal): Promise<DesktopAccountSelection>;
    /** Runs synchronously after page credentials are verified and immediately before the business fetch is released. */
    stream(url: string, body: string, port: number, signal?: AbortSignal, onResponse?: (response: BridgeResponseMetadata) => void, expectedUserId?: string, onDispatch?: () => void): AsyncIterable<string>;
    json(url: string, body: string | undefined, port: number, signal?: AbortSignal, protocol?: BridgeJsonProtocol, expectedUserId?: string): Promise<BridgeJsonResult>;
}
interface Target {
    type?: unknown;
    url?: unknown;
    webSocketDebuggerUrl?: unknown;
}
/** The client opens background targets too; only the chat surface has a cookie jar. */
export declare function pickTarget(list: unknown): Target | undefined;
export declare function bridgeAvailable(port?: number, signal?: AbortSignal): Promise<boolean>;
/**
 * Why "the bridge is unavailable" is not one condition.
 *
 * `bridgeAvailable` answers a single boolean, so every distinct cause reached
 * the user as the same sentence — "打开启用调试端口的官方客户端后重试" — whether
 * the client was not running at all, was running without a debug port, or had
 * its port taken by some other program. None of those has the same fix, and the
 * user cannot tell which one they are in: issue #13 turned into a round of
 * "please send the error details" precisely because the plugin never had them.
 *
 * Everything here is PASSIVE on purpose. A background check (quota, check-in,
 * account verification) must never start, quit or restart the official client;
 * it may only look. The probes are therefore reads: one HTTP call to
 * `/json/version`, one to `/json/list`, a process query, and — only when the
 * client is not running, which is when a launch would be attempted — discovery.
 */
export type BridgeStateCode = 'ready' | 'client-not-running' | 'debug-port-off' | 'port-foreign' | 'probe-failed';
export interface BridgeDiagnosis {
    port: number;
    /** `/json/version` answered: something Chromium-like holds the port. */
    portOpen: boolean;
    /** A `doubao-chat` page is there, so signing is possible. */
    targetFound: boolean;
    /** `undefined` when the process probe itself could not answer. */
    clientRunning: boolean | undefined;
    /** `undefined` when it was not probed (client running) or could not answer. */
    clientFound: boolean | undefined;
    code: BridgeStateCode;
}
/** The most recent diagnosis, for the settings panel's 诊断 tab. */
export declare function lastBridgeDiagnosis(): {
    at: number;
    state: BridgeDiagnosis;
} | undefined;
export declare function recordBridgeDiagnosis(state: BridgeDiagnosis): void;
/** One sentence a user can act on, per cause. */
export declare function describeBridgeState(state: BridgeDiagnosis): string;
/**
 * Explain the bridge's state without changing it.
 *
 * Never rejects: a probe that fails is itself a diagnosis (`probe-failed`),
 * because the caller is already on an error path and a second exception there
 * would replace the real failure with a diagnostic one.
 */
export declare function diagnoseBridge(port?: number, platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, options?: {
    signal?: AbortSignal;
    budgetMs?: number;
}): Promise<BridgeDiagnosis>;
export interface BridgeEnsureOptions {
    /** Only an explicit true (or the legacy environment opt-in) skips the dialog. */
    autoRestartRunning?: boolean;
    /** Background operations cannot ask the user to restart their client. */
    interactive?: boolean;
    signal?: AbortSignal;
}
export declare class BridgeStartupError extends Error {
    readonly code: 'BRIDGE_RESTART_REQUIRED' | 'BRIDGE_QUIT_FAILED';
    constructor(message: string, code?: 'BRIDGE_RESTART_REQUIRED' | 'BRIDGE_QUIT_FAILED');
}
export declare function discoverClientExe(platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, signal?: AbortSignal): Promise<string | undefined>;
/** Restarting the client is opt-in: a plugin hosted inside it would quit too. */
export declare function bridgeRestartAllowed(env?: NodeJS.ProcessEnv): boolean;
/** Probe before discovery or process changes, and ask before restarting by default. */
export declare function launchClient(port?: number, platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, options?: BridgeEnsureOptions): Promise<boolean>;
export declare function forgetBridgeAttempts(): void;
type EnsureBridgeOptions = BridgeEnsureOptions & {
    launch?: (port: number, options?: BridgeEnsureOptions) => Promise<boolean>;
    available?: (port: number) => Promise<boolean>;
    retryMs?: number;
};
/** Share an in-flight dialog/launch; an interactive retry can follow a background miss. */
export declare function ensureBridge(port?: number, options?: EnsureBridgeOptions): Promise<boolean>;
/**
 * Where a guarded request's credentials were observed.
 *
 * `request` is the ordinary case: the page's own fetch carries the cookie.
 * `store` reads the same target's cookie jar over CDP for a special-origin page
 * and pins that snapshot to both requests (PR #22 / issue #18's follow-up).
 * `unbound` reports a failed binding attempt. No request is released without
 * credentials that can be fixed at the network interception point.
 */
export type BridgeCredentialBinding = 'request' | 'store' | 'unbound';
/** The binding the most recent guarded operation used, for the 诊断 report. */
export declare function lastCredentialBinding(): BridgeCredentialBinding | undefined;
/** Test hook: forget the last binding. */
export declare function resetCredentialBinding(): void;
/** The program that runs inside the client page; the preload hook signs this fetch. */
export declare function streamPageProgram(url: string, body: string, binding?: string, session?: string, expectedUserId?: string, timeoutMs?: number | null, credentialToken?: string): string;
export declare function jsonPageProgram(url: string, body?: string, session?: string, protocol?: BridgeJsonProtocol, expectedUserId?: string, timeoutMs?: number | null, credentialToken?: string): string;
interface BridgeStreamOptions {
    url: string;
    body: string;
    port?: number;
    signal?: AbortSignal;
    onResponse?: (response: BridgeResponseMetadata) => void;
    expectedUserId?: string;
    onDispatch?: () => void;
}
export declare function bridgeStream(options: BridgeStreamOptions): AsyncIterableIterator<string>;
export declare function bridgeJson({ url, body, port, signal, protocol, expectedUserId }: {
    url: string;
    body?: string;
    port?: number;
    signal?: AbortSignal;
    protocol?: BridgeJsonProtocol;
    expectedUserId?: string;
}): Promise<BridgeJsonResult>;
export declare const liveBridge: BridgeTransport;
/** The logged-in desktop client's own identity, read over its DevTools bridge. */
export interface DesktopSignerSnapshot {
    cookie: string;
    userAgent: string;
    href: string;
    userId: string;
    nickname?: string;
    avatarUrl?: string;
    /** Query parameters from the client's own richest official request (aid/device_id plus common desktop fields). */
    query?: Record<string, string>;
    /** Only the fields needed to reconstruct the above when no request was recorded yet. */
    deviceInfo?: {
        appId?: string;
        deviceId?: string;
        appVersion?: string;
        chromiumVersion?: string;
    };
}
/** A freshly launched client only has its full request identity after the page has issued its own API calls. */
export declare const DESKTOP_READY_MIN_QUERY_PARAMS = 20;
export interface DesktopSignerReadyOptions {
    signal?: AbortSignal;
    /** Total time to wait for the page's first rich official request. */
    timeoutMs?: number;
    pollMs?: number;
    minQueryParams?: number;
}
/**
 * Wait until the desktop renderer has recorded one of its own rich signed
 * requests. A freshly spawned client may expose a debuggable page before its
 * startup API calls finish, and reading the session then only yields fallback
 * identity fields that cannot unlock the work model catalog.
 */
export declare function waitForDesktopSignerReady(port?: number, options?: DesktopSignerReadyOptions): Promise<boolean>;
/**
 * Read the current desktop client's sign-in state. This does not start a
 * browser, does not click the client's UI, and never writes credentials to
 * disk here. It only observes the official page the client already runs.
 */
export declare function readDesktopSignerSession(port?: number, signal?: AbortSignal): Promise<DesktopSignerSnapshot>;
export interface BridgeInteractionSubmission {
    interactionId: string;
    requestId: string;
    actionId: string;
    actionType: number | string;
    payload?: unknown;
    /** Internal callers may supply the already-built payload (e.g. file escalation). */
    rawPayload?: Record<string, unknown>;
}
export interface BridgeInteractionReceipt {
    kind: 'received' | 'rejected';
    code?: string;
}
/**
 * Hand one user-selected interaction action to the official desktop client's
 * own communicate service. This is the same `interaction.submit_decision`
 * command its quick-reply buttons call; the client owns the pending request
 * and whatever local app or browser action the choice requires.
 *
 * The caller has already obtained explicit user consent in Harness. This
 * function never chooses an action and never retries an ambiguous submission.
 */
export declare function bridgeSubmitInteraction(input: BridgeInteractionSubmission, options?: {
    port?: number;
    signal?: AbortSignal;
}): Promise<BridgeInteractionReceipt>;
export {};
