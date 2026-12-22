const MAX_ENTRIES_PER_ACCOUNT = 100;
const histories = new Map();
const lastSentAt = new Map();
/**
 * Bounded, per-account operational trace for tuning local burst protection.
 * It stores only the request kind, transport, interval and fixed codes/reasons.
 */
export function recordRequestDiagnostic(accountId, input, now = Date.now()) {
    const key = accountId ?? 'default';
    const last = lastSentAt.get(key);
    const gapMs = last === undefined ? null : Math.max(0, now - last);
    if (input.event === 'sent')
        lastSentAt.set(key, now);
    const entry = { at: now, kind: input.kind, transport: input.transport, gapMs, event: input.event };
    if (input.detail !== undefined)
        entry.detail = input.detail.slice(0, 160);
    if (input.retryAfterMs !== undefined)
        entry.retryAfterMs = Math.max(0, Math.ceil(input.retryAfterMs));
    const list = histories.get(key) ?? [];
    list.push(entry);
    if (list.length > MAX_ENTRIES_PER_ACCOUNT)
        list.splice(0, list.length - MAX_ENTRIES_PER_ACCOUNT);
    histories.set(key, list);
}
/** Newest first; returns copies so callers cannot mutate the recorded history. */
export function recentRequestDiagnostics(accountId, limit = 20) {
    const size = Math.max(0, Math.min(MAX_ENTRIES_PER_ACCOUNT, Math.trunc(limit)));
    if (size === 0)
        return [];
    const list = histories.get(accountId ?? 'default') ?? [];
    return list.slice(-size).reverse().map(entry => ({ ...entry }));
}
export function resetRequestDiagnostics(accountId) {
    if (accountId === undefined) {
        histories.clear();
        lastSentAt.clear();
        return;
    }
    histories.delete(accountId);
    lastSentAt.delete(accountId);
}
//# sourceMappingURL=request-diagnostics.js.map