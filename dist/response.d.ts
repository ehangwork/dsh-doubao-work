/** Read a bounded UTF-8 response without waiting for an uncooperative body to cancel. */
export declare function readBoundedResponse(response: Response, maxBytes: number, signal?: AbortSignal): Promise<string>;
