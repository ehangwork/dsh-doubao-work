/** Doubao work requests declare `input_token_limit: '256k'`; keep the plugin budget aligned with it. */
export declare const DEFAULT_CONTEXT_WINDOW = 256000;
/** Previous plugin default; migrated on load to the current 256k budget. */
export declare const LEGACY_DEFAULT_CONTEXT_WINDOW = 128000;
export declare const MIN_CONTEXT_WINDOW = 81920;
export declare const MAX_CONTEXT_WINDOW = 1000000;
