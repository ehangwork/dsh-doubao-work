/** Doubao work requests declare `input_token_limit: '256k'` (256 KiB); keep the plugin budget aligned with it. */
export const DEFAULT_CONTEXT_WINDOW = 262_144;
/** Previous plugin default; migrated on load to the current 256 KiB budget. */
export const LEGACY_DEFAULT_CONTEXT_WINDOW = 128_000;
/** Previous decimal 256k default; migrated so model switches can use the full binary 256 KiB budget. */
export const PREVIOUS_DEFAULT_CONTEXT_WINDOW = 256_000;
export const MIN_CONTEXT_WINDOW = 81_920;
export const MAX_CONTEXT_WINDOW = 1_000_000;
//# sourceMappingURL=model-context.js.map