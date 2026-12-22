export const DEFAULT_WORK_TIMEOUTS = Object.freeze({
    firstResponseSeconds: 180,
    idleSeconds: 180,
    totalMinutes: 30,
});
export function isWorkTimeouts(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        return false;
    const keys = Object.keys(value);
    if (keys.length !== 3 || !keys.every(key => Object.hasOwn(DEFAULT_WORK_TIMEOUTS, key)))
        return false;
    const { firstResponseSeconds, idleSeconds, totalMinutes } = value;
    const within = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;
    return within(firstResponseSeconds, 3600) && within(idleSeconds, 3600) && within(totalMinutes, 240)
        && Math.max(firstResponseSeconds, idleSeconds) <= totalMinutes * 60;
}
/** The absolute deadline belongs to the request lifecycle and is never refreshed. */
export function watchWorkResponse(limits, expire) {
    let timer;
    let deadline = 0;
    let remainingMs;
    // Upload, admission and identity checks happen before the model sees the
    // request. The absolute deadline still bounds that preparation.
    function start(idle = false) {
        if (timer)
            return;
        const delay = remainingMs ?? (idle ? limits.idleSeconds : limits.firstResponseSeconds) * 1000;
        deadline = performance.now() + delay;
        timer = setTimeout(() => expire(idle ? 'idle' : 'first-response'), delay);
        timer.unref();
    }
    function stop() {
        clearTimeout(timer);
        timer = undefined;
        remainingMs = undefined;
    }
    function pause(newOutput) {
        // Only new model content earns a full idle window. Delivering ACKs or
        // cursors must preserve the time already spent waiting for the model.
        if (!timer)
            return;
        stop();
        if (!newOutput)
            remainingMs = Math.max(0, deadline - performance.now());
    }
    return { start, pause, stop };
}
//# sourceMappingURL=work-timeouts.js.map