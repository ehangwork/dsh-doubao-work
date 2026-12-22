export interface WorkTimeouts {
    firstResponseSeconds: number;
    idleSeconds: number;
    totalMinutes: number;
}
export declare const DEFAULT_WORK_TIMEOUTS: Readonly<WorkTimeouts>;
export declare function isWorkTimeouts(value: unknown): value is WorkTimeouts;
export type WorkDeadline = 'first-response' | 'idle' | 'total';
/** The absolute deadline belongs to the request lifecycle and is never refreshed. */
export declare function watchWorkResponse(limits: WorkTimeouts, expire: (kind: WorkDeadline) => void): {
    start: (idle?: boolean) => void;
    pause: (newOutput: boolean) => void;
    stop: () => void;
};
