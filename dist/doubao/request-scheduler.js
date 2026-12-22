const TOKEN_INTERVAL_MS = 1000;
const COOLDOWN_STEPS_MS = [10_000, 30_000, 120_000];
const MAX_WAITING_REQUESTS = 128;
export const REQUEST_BURST_LIMITS = {
    workWindowMs: 60_000,
    workLimit: 10,
    compactionWindowMs: 180_000,
    compactionLimit: 2,
    cooldownMs: 120_000,
};
let burstLimits = { ...REQUEST_BURST_LIMITS };
const BURST_LIMIT_KEYS = ['workWindowMs', 'workLimit', 'compactionWindowMs', 'compactionLimit', 'cooldownMs'];
/** Adjust the local protective thresholds at runtime. These are not upstream quotas. */
export function configureRequestBurstLimits(partial) {
    const next = { ...burstLimits };
    for (const key of BURST_LIMIT_KEYS) {
        const value = partial[key];
        if (value === undefined)
            continue;
        if (!Number.isInteger(value) || value <= 0)
            throw new Error(`本地请求保护参数 ${key} 必须为正整数。`);
        next[key] = value;
    }
    burstLimits = next;
}
export function resetRequestBurstLimits() {
    burstLimits = { ...REQUEST_BURST_LIMITS };
}
/** Current local protective thresholds (copy) for display; reading never admits work. */
export function currentRequestBurstLimits() {
    return { ...burstLimits };
}
const WORK_BURST_REASON = '短时间内的对话或重试请求过于频繁，已触发本地保护性冷却。';
const COMPACTION_BURST_REASON = '短时间内连续压缩上下文过于频繁，已触发本地保护性冷却。';
export class RequestCooldownError extends Error {
    retryAfterMs;
    reason;
    deadline;
    constructor(retryAfterMs, reason) {
        super(reason ?? '该账号请求正在冷却。');
        this.retryAfterMs = retryAfterMs;
        this.reason = reason;
        this.name = 'RequestCooldownError';
        this.deadline = performance.now() + retryAfterMs;
    }
    get remainingMs() {
        return Math.max(0, Math.ceil(this.deadline - performance.now()));
    }
}
export class RequestSessionChangedError extends Error {
    constructor() {
        super('账号已移除或会话已更新，请重试。');
        this.name = 'RequestSessionChangedError';
    }
}
/** A capacity-one bucket controls request starts without holding an SSE connection. */
class AccountRequestScheduler {
    waiting = [];
    timer;
    nextTokenAt = 0;
    cooldownUntil = 0;
    cooldownReason;
    cooldownStep = 0;
    cooldownCount = 0;
    workStarts = [];
    compactionStarts = [];
    paused;
    generation = 0;
    retired = false;
    blockedListeners = new Set();
    pauseListeners = new Set();
    get epoch() { return this.generation; }
    get cooldownVersion() { return this.cooldownCount; }
    get pauseReason() { return this.paused; }
    // Only the displayed deadline uses wall time. Both intervals use elapsed time.
    get retryAt() {
        const remaining = this.cooldownUntil - performance.now();
        return remaining > 0 ? Date.now() + Math.ceil(remaining) : undefined;
    }
    onPause(listener) {
        this.pauseListeners.add(listener);
        return () => { this.pauseListeners.delete(listener); };
    }
    assertCurrent(epoch) {
        if (this.retired || epoch !== this.generation)
            throw new RequestSessionChangedError();
    }
    onBlocked(listener) {
        this.blockedListeners.add(listener);
        return () => { this.blockedListeners.delete(listener); };
    }
    assertAvailable() {
        if (this.retired)
            throw new RequestSessionChangedError();
        // A verification pause outranks a leftover cooldown: telling the user to
        // "wait a few seconds" would hide the action they actually need to take.
        if (this.paused)
            throw this.paused;
        const remaining = this.cooldownUntil - performance.now();
        if (remaining > 0)
            throw new RequestCooldownError(Math.ceil(remaining), this.cooldownReason);
    }
    acquire(signal, kind = 'light') {
        return new Promise((resolve, reject) => {
            try {
                signal.throwIfAborted();
                this.assertAvailable();
            }
            catch (error) {
                reject(error);
                return;
            }
            if (this.waiting.length >= MAX_WAITING_REQUESTS) {
                reject(new Error('账号请求队列已满。'));
                return;
            }
            const waiter = { signal, kind, resolve, reject, abort: () => {
                    const index = this.waiting.indexOf(waiter);
                    if (index < 0)
                        return;
                    this.waiting.splice(index, 1);
                    signal.removeEventListener('abort', waiter.abort);
                    reject(new DOMException('请求已取消。', 'AbortError'));
                    this.drain();
                } };
            this.waiting.push(waiter);
            signal.addEventListener('abort', waiter.abort, { once: true });
            if (signal.aborted)
                waiter.abort();
            else
                this.drain();
        });
    }
    backoff() {
        this.cooldownCount++;
        const delay = COOLDOWN_STEPS_MS[this.cooldownStep];
        this.cooldownStep = Math.min(this.cooldownStep + 1, COOLDOWN_STEPS_MS.length - 1);
        const error = new RequestCooldownError(delay);
        this.cooldownReason = undefined;
        // Upstream cooling already punctuated the burst; do not immediately re-arm
        // a local burst cooldown from timestamps collected before the backoff.
        this.workStarts.length = 0;
        this.compactionStarts.length = 0;
        this.cooldownUntil = error.deadline;
        this.rejectWaiting(error);
        return error;
    }
    pause(error) {
        this.paused = error;
        // Expiring a cooldown never resumes work held before a verification error.
        let failure = error;
        try {
            this.assertAvailable();
        }
        catch (blocked) {
            failure = blocked;
        }
        try {
            for (const listener of this.pauseListeners)
                listener(error);
        }
        finally {
            this.rejectWaiting(failure);
        }
    }
    resume() {
        // Never make the queue available before its durable verification barrier clears.
        for (const listener of this.pauseListeners)
            listener(undefined);
        this.generation++;
        this.paused = undefined;
        this.retired = false;
        this.rejectWaiting(new RequestSessionChangedError());
    }
    resumeVerification() {
        // The verification response may also have been a 429 that armed a cooldown.
        // An explicit user confirmation starts a fresh admission epoch; retrying
        // the refused turn must not be stopped by that earlier local penalty.
        this.cooldownUntil = 0;
        this.cooldownReason = undefined;
        this.cooldownStep = 0;
        this.workStarts.length = 0;
        this.compactionStarts.length = 0;
        this.resume();
    }
    retire() {
        this.generation++;
        this.retired = true;
        this.rejectWaiting(new RequestSessionChangedError());
    }
    reset() {
        this.generation++;
        this.nextTokenAt = 0;
        this.cooldownUntil = 0;
        this.cooldownReason = undefined;
        this.cooldownStep = 0;
        this.workStarts.length = 0;
        this.compactionStarts.length = 0;
        this.paused = undefined;
        this.retired = false;
        this.rejectWaiting(new RequestSessionChangedError());
    }
    rejectWaiting(error) {
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        for (const waiter of this.waiting.splice(0)) {
            waiter.signal.removeEventListener('abort', waiter.abort);
            waiter.reject(error);
        }
        for (const listener of [...this.blockedListeners])
            listener(error);
    }
    drain() {
        if (this.timer) {
            clearTimeout(this.timer);
            this.timer = undefined;
        }
        if (!this.waiting.length)
            return;
        try {
            this.assertAvailable();
        }
        catch (error) {
            this.rejectWaiting(error);
            return;
        }
        const delay = Math.ceil(this.nextTokenAt - performance.now());
        if (delay > 0) {
            this.timer = setTimeout(() => { this.timer = undefined; this.drain(); }, delay);
            this.timer.unref?.();
            return;
        }
        const next = this.waiting[0];
        const now = performance.now();
        const burst = this.burstCooldownError(next.kind, now);
        if (burst) {
            this.armBurstCooldown(burst);
            return;
        }
        const waiter = this.waiting.shift();
        waiter.signal.removeEventListener('abort', waiter.abort);
        if (waiter.signal.aborted)
            waiter.reject(new DOMException('请求已取消。', 'AbortError'));
        else {
            this.recordAdmitted(waiter.kind, now);
            this.nextTokenAt = now + TOKEN_INTERVAL_MS;
            waiter.resolve();
        }
        this.drain();
    }
    pruneStarts(list, now, windowMs) {
        while (list.length && now - list[0] >= windowMs)
            list.shift();
    }
    burstCooldownError(kind, now) {
        if (kind === 'light')
            return undefined;
        if (kind === 'compaction') {
            this.pruneStarts(this.compactionStarts, now, burstLimits.compactionWindowMs);
            if (this.compactionStarts.length >= burstLimits.compactionLimit) {
                return new RequestCooldownError(burstLimits.cooldownMs, COMPACTION_BURST_REASON);
            }
        }
        this.pruneStarts(this.workStarts, now, burstLimits.workWindowMs);
        if (this.workStarts.length >= burstLimits.workLimit) {
            return new RequestCooldownError(burstLimits.cooldownMs, WORK_BURST_REASON);
        }
        return undefined;
    }
    recordAdmitted(kind, now) {
        if (kind === 'light')
            return;
        this.workStarts.push(now);
        if (kind === 'compaction')
            this.compactionStarts.push(now);
    }
    armBurstCooldown(error) {
        this.cooldownCount++;
        this.cooldownReason = error.reason;
        this.cooldownUntil = error.deadline;
        // A manual retry after the protective cooldown starts with a fresh burst
        // window instead of inheriting timestamps that would immediately re-arm it.
        this.workStarts.length = 0;
        this.compactionStarts.length = 0;
        this.rejectWaiting(error);
    }
}
// Shared by settings and Host clients, keyed by stable local account identity.
const schedulers = new Map();
export function getAccountScheduler(accountId) {
    let scheduler = schedulers.get(accountId);
    if (!scheduler) {
        scheduler = new AccountRequestScheduler();
        schedulers.set(accountId, scheduler);
    }
    return scheduler;
}
/** Explicitly saving a verified login lifts verification pause, retaining throttling. */
export function resumeAccountScheduler(accountId) { schedulers.get(accountId)?.resume(); }
/** Removing an account also invalidates clients that were already using it. */
export function retireAccountScheduler(accountId) {
    getAccountScheduler(accountId);
    schedulers.get(accountId).retire();
}
export function resetAccountScheduler(accountId) { schedulers.get(accountId)?.reset(); }
//# sourceMappingURL=request-scheduler.js.map