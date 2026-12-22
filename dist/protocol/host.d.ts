/** Harness 0.2 reads maxBytes. 0.3 splits the same budget into a limit and a preferred target. */
export declare function hostImageTarget(width: number, height: number, maxBytes: number): {
    width: number;
    height: number;
    maxBytes: number;
    maxImageBytes: number;
    imageTargetBytes: number;
};
/** Optional host dependency; standalone tests never need the Harness installed. */
export declare class FallbackLlmAdapter {
    providerInfo(provider: string): object;
    providerRetryPolicy(): unknown;
    imageRequestPricing(): unknown;
    imageRequestTarget(_provider: string, _model: string, image: {
        width: number;
        height: number;
        bytes: number;
    }): object;
    listModels(_provider: string): Promise<unknown[]>;
    resolveModel(provider: string, model: string): Promise<object>;
    prepareCall(): never;
}
export declare const LlmAdapterBase: new () => object;
export declare const hostAttributionHeaders: () => Record<string, string>;
