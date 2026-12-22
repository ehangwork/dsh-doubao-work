import type { ModelConfig } from '../types.js';
import type { InboundTool } from './tools.js';
/** Private provider capability: consumed by the adapter, never sent to the Host executor. */
export declare const NATIVE_IMAGE_TOOL = "doubao_generate_image";
export declare const NATIVE_IMAGE_PROMPT_LIMIT = 8000;
export declare function providerImageTool(name: string): boolean;
export declare function nativeImageTool(): InboundTool;
/** Never inherit the text model's subscription carrier or reasoning settings. */
export declare function nativeImageModel(models: readonly ModelConfig[]): ModelConfig | undefined;
export declare function imageRoutingRule(available: boolean): string;
