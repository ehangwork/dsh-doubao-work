/** Image bytes resolved by Harness's attachment service, never by reading a model path. */
export interface WorkInputImage {
    data: Uint8Array;
    mediaType: string;
    name?: string;
    width?: number;
    height?: number;
}
export interface UploadedWorkImage {
    key: string;
    name: string;
    size: number;
    width?: number;
    height?: number;
}
export declare const MAX_INPUT_IMAGE_BYTES: number;
export declare const MAX_INPUT_IMAGES = 10;
export declare class ImageInputError extends Error {
    readonly code: string;
    readonly status: number;
    constructor(message: string, code?: string, status?: number);
}
export declare function validateWorkImages(images: readonly WorkInputImage[]): void;
interface UploadAuth {
    accessKey: string;
    secretKey: string;
    sessionToken: string;
    serviceId: string;
}
/** The official ImageX uploader signs the /top/v1 proxy path using its short-lived STS token. */
export declare function signImageUpload(url: URL, method: 'GET' | 'POST', auth: UploadAuth, body?: string, now?: Date): Record<string, string>;
export declare function imageCrc32(data: Uint8Array): string;
interface ImageUploadOptions {
    prepare: () => Promise<unknown>;
    fetch: typeof globalThis.fetch;
    signal: AbortSignal;
    assertCurrent: () => void;
}
/** Upload through the same prepare → ImageX apply → binary → commit flow as Doubao. */
export declare function uploadWorkImages(images: readonly WorkInputImage[], options: ImageUploadOptions): Promise<UploadedWorkImage[]>;
export {};
