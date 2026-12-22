export declare function desktopCookiesPath(platform?: NodeJS.Platform, home?: string): string | undefined;
interface CookieRow {
    host_key: string;
    name: string;
    ev: string;
    value?: string | null;
}
/** Decrypt the Chromium cookie rows (v10/v11, macOS PBKDF2 + AES-CBC). */
export declare function decryptCookieRows(rows: readonly CookieRow[], password: string, platform?: NodeJS.Platform): Record<string, string>;
/**
 * Return the Cookie header for *.doubao.com from the logged-in desktop client.
 * Returns undefined when no usable login cookie is present.
 */
export declare function readDesktopCookieHeader(options?: {
    platform?: NodeJS.Platform;
    home?: string;
    signal?: AbortSignal;
}): Promise<string | undefined>;
export {};
