import type { ModelConfig } from './types.js';
/** Product requirement only; neither the catalog nor a credit balance proves account eligibility. */
export declare function requiresSubscription(model: Pick<ModelConfig, 'name' | 'subscriptionRequired'>): boolean;
