export declare function sealSecret(directory: string, plaintext: string, options?: {
    createKey?: boolean;
}): string;
export declare function unsealSecret(directory: string, sealed: string): string;
