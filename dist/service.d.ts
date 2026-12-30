import { DockStore } from './store.js';
import { BrowserLoginManager, type BrowserLoginOptions } from './auth.js';
import { DoubaoClient, type DoubaoClientOptions } from './doubao/client.js';
import { checkinWithBrowser, getCheckinStatusWithBrowser } from './doubao/browser-checkin.js';
import { type WorkTimeouts } from './doubao/work-timeouts.js';
import { HistoryTransferGate } from './history-transfer.js';
import { WorkConfirmations } from './work-confirmations.js';
import type { Account, AccountRequestStatus, ModelConfig, QuotaSummary } from './types.js';
export declare const VERSION = "0.1.0";
export declare const ROUTE_PREFIX = "/plugins/dsh-doubao-work";
export declare const CHECKIN_TIMEZONE = "Asia/Shanghai";
export declare const ACCOUNT_CHECK_INTERVAL_MS: number;
export declare function checkinDate(now?: number): string;
type ProjectBinding = {
    projectId: string;
    projectName?: string;
};
export interface WorkspaceProjectRef {
    workspaceId: string;
    title?: string;
}
export declare class HttpError extends Error {
    readonly status: number;
    readonly code: string;
    constructor(status: number, message: string, code?: string);
}
export declare function publicError(error: unknown): {
    status: number;
    error: string;
    code: string;
};
export interface ServiceOptions {
    store?: DockStore;
    onModelsUpdated?: () => void;
    /** Drop only this local account's cursors after explicit removal and final generation cleanup. */
    forgetAccountConversations?: (accountId: string) => void;
    createClient?: (account: Account) => DoubaoClient;
    /** @internal Only isolated account transports in offline simulations may enable failover. */
    accountSwitchSupported?: boolean;
    /** Shared strict transport options for every account API. Offline tests inject createClient. */
    clientOptions?: Partial<DoubaoClientOptions>;
    createLogin?: (options: BrowserLoginOptions) => BrowserLoginManager;
    preview?: boolean;
    /** @internal Browser transport injection for deterministic offline tests. */
    checkinBrowser?: typeof checkinWithBrowser;
    /** @internal Read-only browser transport injection for deterministic offline tests. */
    checkinStatusBrowser?: typeof getCheckinStatusWithBrowser;
    /** @internal Use an injected client for offline check-in tests; never read from host config. */
    checkinForTests?: boolean;
    projectId?: string;
    /** Used when projectId is empty: explicit global name, lookup/create on first use. */
    projectName?: string;
    /** Trusted DSH workspace lookup for a Harness session. Optional so tests/pages work without a Host. */
    resolveWorkspace?: (sessionId: string) => WorkspaceProjectRef | undefined;
    /** Settings panel palette: auto follows host/system, light/dark explicitly override host aliases. */
    theme?: 'auto' | 'light' | 'dark';
    /** Reuse the desktop client's login over CDP; restart it when it lacks a debug port. */
    autoRestartRunning?: boolean;
    /** Work models get image input by default: the upstream menu has no modality flag. */
    enableImages?: boolean;
    /** auto: disk cookies when metadata exists, else bridge; direct: disk only; bridge: signed client only. */
    transport?: 'auto' | 'direct' | 'bridge';
    /** Persist settings changed from the Web panel next to the state file. Off by default for isolated tests. */
    persistPanelSettings?: boolean;
}
export declare class DockService {
    private readonly options;
    readonly store: DockStore;
    readonly login: BrowserLoginManager;
    readonly historyTransfers: HistoryTransferGate;
    readonly workConfirmations: WorkConfirmations;
    private disposed;
    private desktopSync;
    private autoRestartRunning;
    private transport;
    private enableImages;
    private readonly persistPanelSettings;
    private readonly lifecycleController;
    private readonly schedulerBindings;
    get signal(): AbortSignal;
    private readonly accountSwitchingSupported;
    private readonly desktopAccountSwitchSupported;
    private switchingDesktop;
    private readonly accountPool;
    private pendingLabel;
    private pendingVerification;
    private readonly projectCache;
    private readonly projectPending;
    private sessionSource;
    private accountImportPending;
    private accountImportController;
    private readonly accountCheckPending;
    private readonly accountAuthFailures;
    private refreshSequence;
    private lastCatalogWrite;
    private readonly lastQuotaWrite;
    private readonly checkinPending;
    private readonly recordedCheckinClaims;
    private readonly checkinEnabled;
    private readonly checkinClientForTests;
    private checkinTimer;
    private checkinBrowserRun;
    private checkinGeneration;
    private autoCheckinRun;
    constructor(options?: ServiceOptions);
    private startAutoCheckin;
    getAccount: () => Account | undefined;
    /** Lean view consumed by the Web settings panel. Never returns cookies or request secrets. */
    panelSnapshot(): Record<string, unknown>;
    /** Apply panel edits live. Transport and restart flags are read dynamically; images update the stored catalog. */
    updateSettings(value: unknown): Record<string, unknown>;
    /** Manual refresh button: reread disk cookies (direct / auto) or resync through the client bridge. */
    refreshFromPanel(signal?: AbortSignal): Promise<Record<string, unknown>>;
    /** Reuse the already logged-in desktop client. No browser window, no QR code. */
    private syncDesktopAccount;
    /**
     * Refresh the saved login from the client's on-disk cookie jar. Needs no
     * running desktop client. Metadata (UA / request query) comes from the
     * previously synced session; only the Cookie is replaced.
     */
    private syncDiskAccount;
    /**
     * The user explicitly confirmed that the official risk verification is done.
     * Re-read the current login state without touching the model catalog, clear
     * this account's verification pause and its local cooldown, and return the
     * fresh snapshot for the waiting Host turn to retry.
     */
    resumeAfterVerification(account: Account, signal?: AbortSignal): Promise<Account | undefined>;
    /** True when this account is paused because of an unresolved risk verification. */
    isVerificationPaused: (account: Account) => boolean;
    /** Direct HTTPS once a session with metadata exists; bridge only for bootstrap or explicit config. */
    private directEnabled;
    /**
     * Return the current account, or obtain one from the desktop client. The
     * in-flight promise is shared so concurrent Host calls never race into two
     * client restarts or two account writes.
     */
    ensureDesktopAccount: (signal?: AbortSignal) => Promise<Account | undefined>;
    getModelProfileId: () => string | null;
    getModels: () => ModelConfig[];
    private workspaceProject;
    project: () => {
        projectId: string;
        projectName?: string;
    } | undefined;
    /** Resolve a name-only project before a new conversation is created. */
    resolveProject: (account: Account, signal?: AbortSignal, sessionId?: string) => Promise<ProjectBinding | undefined>;
    private clearProjectResolution;
    isAccountCurrent: (account: Account) => boolean;
    bindAccountPool: (signal?: AbortSignal) => import("./account-pool.js").AccountPoolBinding;
    private bindScheduler;
    /** The Host and management API share the same durable dispatch boundary. */
    createGenerationClient: (account: Account) => DoubaoClient;
    private client;
    private activateAccount;
    private requireAccount;
    private queryAccounts;
    private record;
    private accountActivity;
    private recordError;
    /** Record only the public error and the account actually used by the failed request. */
    recordRequestError(error: unknown, account?: Account): void;
    private recordBatch;
    private recordCheckinResults;
    private assertLoginIdle;
    private notify;
    /** Safe, body-free confirmation requests for the settings client. */
    historyTransferState(): import("./history-transfer.js").PublicTransferRequest[];
    private accountRequests;
    state(): {
        preview?: boolean | undefined;
        credentialRecovery?: import("./store.js").CredentialRecoverySummary | undefined;
        accountPoolIds: string[];
        lastAccountSwitch: {
            fromId: string | null;
            toId: string;
            reason: import("./account-pool.js").AccountSwitchReason;
            at: number;
        } | null;
        models: ModelConfig[];
        modelProfilesSupported: boolean;
        modelRevision: number;
        workTimeouts: WorkTimeouts;
        activities: import("./types.js").Activity[];
        quotas: Record<string, QuotaSummary>;
        checkinEnabled: boolean;
        autoCheckin: boolean;
        checkinPlans: Record<string, {
            state: "review" | "retry" | "blocked" | "done" | "pending";
            retryAt?: string;
            message?: string;
        }>;
        historyTransfers: import("./history-transfer.js").PublicTransferRequest[];
        checkinTimezone: string;
        configDir: string;
        login: import("./auth.js").LoginStatus;
        accountSwitchUnsupportedReason?: string | undefined;
        ok: boolean;
        version: string;
        provider: string;
        theme: "auto" | "light" | "dark";
        accounts: import("./types.js").PublicAccount[];
        accountRequests: Record<string, AccountRequestStatus>;
        accountVersions: {
            [k: string]: string;
        };
        accountCheckingIds: string[];
        activeAccountId: string | null;
        autoSwitch: boolean;
        accountSwitchSupported: boolean;
        desktopAccountSwitchSupported: boolean;
    };
    diagnostics(): {
        ok: boolean;
        report: {
            toolExecution: string;
            preview: boolean;
            bridge?: {
                checkedAt: string;
                port: number;
                portOpen: boolean;
                targetFound: boolean;
                clientRunning: boolean | undefined;
                clientFound: boolean | undefined;
                code: import("./doubao/bridge.js").BridgeStateCode;
            } | undefined;
            credentialRecovery?: import("./store.js").CredentialRecoverySummary | undefined;
            modelCount: number;
            enabledModelCount: number;
            catalogSource: ("manual" | "remote" | "fallback")[];
            loginState: import("./auth.js").LoginState;
            storage: string;
            credentialBinding?: import("./doubao/bridge.js").BridgeCredentialBinding | undefined;
            accountPoolCount: number;
            credentialSource: string;
            accountSwitchUnsupportedReason?: string | undefined;
            plugin: string;
            version: string;
            provider: string;
            connection: string;
            runtime: string;
            platform: NodeJS.Platform;
            accountCount: number;
            pausedAccountCount: number;
            coolingAccountCount: number;
            autoSwitch: boolean;
            accountSwitchSupported: boolean;
        };
    };
    private exportAccounts;
    private importAccounts;
    dispose(): Promise<void>;
    private refreshModels;
    private sameSession;
    reportAccountError(account: Account, error: unknown): void;
    private quota;
    private currentQuota;
    private refreshQuotas;
    private assertCheckinSession;
    private assertAutoCheckinReady;
    private completedCheckin;
    private checkinPlans;
    private assertCheckinEnabled;
    private checkinAccount;
    private queueCheckinBrowser;
    private performCheckin;
    private runCheckinAttempt;
    private checkinBatch;
    /** Check at startup, after login/enabling and each minute; run from 09:00 Beijing time. */
    runAutoCheckin(): Promise<void>;
    private checkinAll;
    private refreshCheckinStatus;
    private checkAddedAccount;
    private checkAccount;
    private observeCheckin;
    private performAccountCheck;
    dispatch(method: string, path: string, body?: unknown, context?: {
        signal?: AbortSignal;
    }): Promise<Record<string, unknown>>;
}
export {};
