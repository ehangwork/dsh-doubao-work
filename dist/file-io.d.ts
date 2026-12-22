/** The replacement is visible, but its directory entry could not be flushed. */
export declare class AtomicReplaceCommittedError extends Error {
    readonly committed = true;
    constructor(cause: unknown);
}
/** Caller owns the directory. Flush contents before replacement and metadata after it. */
export declare function atomicReplaceUtf8File(path: string, text: string): void;
/** Bound the actual read on one descriptor, including files that grow after stat. */
export declare function readBoundedUtf8File(path: string, maxBytes: number): string;
