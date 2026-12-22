/** Only the verified Doubao profile is used to locate an existing desktop menu entry. */
export interface DesktopAccountTarget {
    userId: string;
    nickname?: string;
    avatarUrl?: string;
}
export type DesktopAccountSelection = 'selected' | 'uncertain' | 'not-found' | 'ambiguous' | 'unavailable';
/**
 * One synchronous UI step per evaluation. No delayed click survives a cancelled
 * request. The calling client must verify the selected user independently.
 */
export declare function accountMenuProgram(target: DesktopAccountTarget, open: boolean): string;
