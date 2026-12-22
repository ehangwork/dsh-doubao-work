export const DOUBAO_RISK_DECISION_MAX_BYTES = 16_384;
const RISK_ENVELOPE_CODE = 710022004;
const MAX_DEPTH = 4;
const MAX_NODES = 32;
const WRAPPERS = ['error', 'error_detail', 'error_details'];
const MESSAGES = {
    RISK_CHALLENGE: '豆包未接受本次请求的安全校验。官方客户端正常时，请核对插件请求环境；仅在官方页面实际出现验证时手动完成。',
    REQUEST_RATE_LIMITED: '豆包暂时限制了本次请求频率，请降低并发并稍后重试；如官网页面出现验证，请手动完成。',
    REQUEST_RESTRICTED: '豆包暂时限制了本次请求，具体原因尚未确认。请先检查豆包官方页面状态；若出现人机验证，请手动完成后再试。',
};
function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : undefined;
}
/** Upstream JSON has own data properties; inherited values and accessors are not evidence. */
function own(value, key) {
    if (!value)
        return undefined;
    try {
        return Object.getOwnPropertyDescriptor(value, key)?.value;
    }
    catch {
        return undefined;
    }
}
function businessCode(value) {
    if (typeof value === 'string') {
        if (!/^\d{1,16}$/.test(value))
            return undefined;
        value = Number(value);
    }
    return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}
function decision(value) {
    if (typeof value !== 'string')
        return record(value);
    if (value.length > DOUBAO_RISK_DECISION_MAX_BYTES || Buffer.byteLength(value, 'utf8') > DOUBAO_RISK_DECISION_MAX_BYTES)
        return undefined;
    try {
        return record(JSON.parse(value));
    }
    catch {
        return undefined;
    }
}
function rateSubtype(value) {
    if (typeof value !== 'string' || value.length > 128)
        return false;
    const subtype = value.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
    return /(?:^|[^a-z])(?:rate(?:limit(?:ed|ing)?)?|frequency|speed)(?:$|[^a-z])/.test(subtype);
}
/**
 * The numeric shell alone does not prove a CAPTCHA or an account-scoped limit.
 * Only known error wrappers are visited; cycles, oversized decisions and arbitrary
 * message text never cause broader traversal or enter the returned safe result.
 */
export function classifyDoubaoRisk(payload, upstreamCode) {
    const root = record(payload);
    const pending = root ? [{ value: root, depth: 0 }] : [];
    const seen = new Set();
    let code = businessCode(upstreamCode);
    let restricted = code === RISK_ENVELOPE_CODE;
    let challenge = false, rateLimited = false;
    for (let index = 0; index < pending.length && index < MAX_NODES; index++) {
        const { value, depth } = pending[index];
        if (seen.has(value))
            continue;
        seen.add(value);
        for (const field of ['code', 'error_code', 'status_code']) {
            const candidate = businessCode(own(value, field));
            if (code === undefined)
                code = candidate;
            if (candidate === RISK_ENVELOPE_CODE)
                restricted = true;
        }
        const extra = record(own(value, 'extra'));
        for (const raw of [own(extra, 'decision'), own(value, 'decision')]) {
            const parsed = decision(raw);
            if (own(parsed, 'type') !== 'verify')
                continue;
            if (rateSubtype(own(parsed, 'subtype')))
                rateLimited = true;
            else
                challenge = true;
        }
        if (depth >= MAX_DEPTH)
            continue;
        for (const field of WRAPPERS) {
            if (pending.length >= MAX_NODES)
                break;
            const child = record(own(value, field));
            if (child && !seen.has(child))
                pending.push({ value: child, depth: depth + 1 });
        }
    }
    const risk = challenge ? 'RISK_CHALLENGE' : rateLimited ? 'REQUEST_RATE_LIMITED' : restricted ? 'REQUEST_RESTRICTED' : undefined;
    return risk ? { code: risk, status: 429, message: MESSAGES[risk], ...(code === undefined ? {} : { upstreamCode: code }) } : undefined;
}
//# sourceMappingURL=risk.js.map