import type { ModelConfig, QuotaSummary } from '../types.js';
import type { WorkConversation } from '../conversations.js';
import type { UploadedWorkImage } from './image-input.js';
export declare const DOUBAO_ORIGIN = "https://www.doubao.com";
export declare const DEFAULT_BOT_ID = "7338286299411103781";
export declare const PATHS: {
    readonly chat: "/chat/completion";
    readonly identity: "/passport/account/info/v2/";
    readonly models: "/alice/slot/action_bar_v3/brief_list";
    readonly quota: "/alice/commerce/sale/subscription/quota/summary/";
    readonly campaign: "/alice/ug/campaign/v3/detail/";
    readonly checkin: "/alice/ug/campaign/landing/checkin";
    readonly ack: "/alice/office/tool_local/msg/ack";
    readonly upload: "/alice/office/tool_local/upload_command_result";
    readonly projectList: "/im/project/list";
    readonly projectCreate: "/im/project/create";
    readonly complete: "/alice/office/tool_local/msg/complete";
    readonly breakStream: "/im/message/break_stream_msg";
    readonly uploadAskHumanWarnResult: "/alice/office/tool_local/upload_ask_human_warn_result";
    readonly asyncStream: "/chat/async/chunk_stream";
};
export declare const DAILY_CHECKIN_GROUP = "pc_incentive_task_mvp_v3";
export declare function record(value: unknown): Record<string, unknown> | undefined;
export declare const string: (value: unknown) => string | undefined;
export declare function number(value: unknown): number | undefined;
export interface DailyCheckinTask {
    scene: string;
    checkedInToday: boolean;
    reward?: number;
    rewardFailed: boolean;
}
export interface CheckinResult {
    status: 'success' | 'already' | 'unavailable';
    reward?: number;
    message?: string;
}
export interface CheckinObservation {
    status: 'pending' | 'already' | 'unavailable';
    reward?: number;
    message?: string;
}
/** A missing task is meaningful only in a well-formed reply for the requested campaign. */
export declare function parseDailyCheckin(payload: unknown): DailyCheckinTask | undefined;
/** Only the upstream's explicit acknowledgement proves a successful claim. */
export declare function parseCheckinResult(payload: unknown): CheckinResult;
/** IDs are deliberately strings. Only models explicitly grouped as work are offered. */
export declare function parseModels(payload: unknown): ModelConfig[];
/** Discovery returns the full ladder. At the storage boundary preserve menu
 * order, the saved preference and the last valid level used by buildWorkBody. */
export declare function storableModel(row: ModelConfig, preferredEffort?: string | undefined): ModelConfig;
/** Quota amounts stay unknown when the server supplies neither amounts nor percentage. */
export declare function parseQuota(payload: unknown): QuotaSummary;
export type WorkRequestMode = 'chat' | 'task';
export interface WorkBodyOptions {
    model: ModelConfig;
    images?: readonly UploadedWorkImage[];
    requestMode?: WorkRequestMode;
    reasoningEffort?: string;
    conversation?: WorkConversation;
    clearContext?: boolean;
    runtimeRoot: string;
    deviceId: string;
    aid: string;
    clientEnvId: string;
    /** Bind only a newly created conversation; never move an existing thread. */
    project?: {
        projectId: string;
        projectName?: string;
    };
    skill?: 'imageGen';
}
/** Mirror the actual work-mode request shape, with this plugin's own private runtime. */
export declare function buildWorkBody(prompt: string, options: WorkBodyOptions): Record<string, unknown>;
export interface DoubaoFrame {
    id?: string;
    event?: string;
    data: string;
}
export declare class FrameSizeError extends Error {
}
/** Scan only new input and its three-character boundary; join each completed frame once. */
export declare class DoubaoFrameParser {
    private readonly maxCharacters;
    private parts;
    private size;
    private tail;
    constructor(maxCharacters?: number);
    get rest(): string;
    push(chunk: string, final?: boolean): DoubaoFrame[];
    private assertSize;
}
export declare function parseFrames(buffer: string): {
    frames: DoubaoFrame[];
    rest: string;
};
declare const IMAGE_VARIANTS: readonly ["image_ori_raw", "image_ori", "image_preview", "image_thumb"];
export interface DoubaoImage {
    url: string;
    key?: string;
    taskId?: string;
    width?: number;
    height?: number;
    /** Retained so later frames can upgrade a preview without downgrading an original. */
    variant?: typeof IMAGE_VARIANTS[number];
}
/** Merge by every stable alias, including identities learned in later frames. */
export declare function mergeImage(out: DoubaoImage[], image: DoubaoImage): void;
/** Track creation results across streaming frames, preferring usable original images. */
export declare function collectImages(node: unknown, out?: DoubaoImage[], depth?: number): DoubaoImage[];
interface ThinkingRoot {
    id: string;
    closed: boolean;
}
export interface BlockState {
    thinkingRoots: Map<string, ThinkingRoot>;
    active?: 'text' | 'reasoning';
    activeThinking?: ThinkingRoot;
    titles: Set<string>;
    titlesByBlock: Map<string, string>;
    suppressedSummary: Map<string, string>;
    summaryEmitted: Set<string>;
    textByBlock: Map<string, string>;
}
export declare function blockState(): BlockState;
export type TextPayloadKind = 'delta' | 'snapshot';
/** Harvest text blocks / deltas. Snapshot semantics require independent caller evidence,
 * including that each identified block covers its earlier deltas; never infer from text. */
export declare function collectText(node: unknown, state: BlockState, kind?: TextPayloadKind, depth?: number): {
    text: string;
    reasoning: string;
};
export {};
