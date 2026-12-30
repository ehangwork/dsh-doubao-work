/** Doubao work requests declare `input_token_limit: '256k'` (256 KiB); keep the plugin budget aligned with it. */
export declare const DEFAULT_CONTEXT_WINDOW = 262144;
/** Previous plugin default; migrated on load to the current 256 KiB budget. */
export declare const LEGACY_DEFAULT_CONTEXT_WINDOW = 128000;
/** Previous decimal 256k default; migrated so model switches can use the full binary 256 KiB budget. */
export declare const PREVIOUS_DEFAULT_CONTEXT_WINDOW = 256000;
export declare const MIN_CONTEXT_WINDOW = 81920;
export declare const MAX_CONTEXT_WINDOW = 1000000;
