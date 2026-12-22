/** Classify only bounded, explicit upstream risk evidence; never retain raw details. */
export type DoubaoRiskCode = 'RISK_CHALLENGE' | 'REQUEST_RATE_LIMITED' | 'REQUEST_RESTRICTED';
export interface DoubaoRisk {
    code: DoubaoRiskCode;
    status: 429;
    message: string;
    upstreamCode?: number;
}
export declare const DOUBAO_RISK_DECISION_MAX_BYTES = 16384;
/**
 * The numeric shell alone does not prove a CAPTCHA or an account-scoped limit.
 * Only known error wrappers are visited; cycles, oversized decisions and arbitrary
 * message text never cause broader traversal or enter the returned safe result.
 */
export declare function classifyDoubaoRisk(payload: unknown, upstreamCode?: unknown): DoubaoRisk | undefined;
