import { randomUUID } from 'node:crypto';
/** Ephemeral notifications only. The official client remains the authority for upstream actions. */
export class WorkConfirmations {
    pending = new Map();
    viewers = new Map();
    list(session, accountId) {
        const now = Date.now();
        for (const [key, viewer] of this.viewers)
            if (now - viewer.seen > 10_000)
                this.viewers.delete(key);
        this.viewers.delete(session);
        if (accountId) {
            if (this.viewers.size >= 128)
                this.viewers.delete(this.viewers.keys().next().value);
            this.viewers.set(session, { accountId, seen: now });
        }
        const views = [];
        for (const item of this.pending.values()) {
            if (Date.parse(item.view.expiresAt) <= now)
                item.finish('expired');
            else if (item.session === session && item.accountId === accountId)
                views.push({ ...item.view });
        }
        return views;
    }
    wait(session, accountId, notice, signal) {
        signal.throwIfAborted();
        const now = Date.now();
        // Older clients and non-interactive hosts must keep the immediate fallback.
        const viewer = this.viewers.get(session);
        if (viewer?.accountId !== accountId || now - viewer.seen > 10_000 || this.pending.size >= 64)
            return Promise.resolve('unavailable');
        const id = randomUUID(), ttl = 300_000;
        const view = {
            id,
            label: notice.label,
            ...(notice.title ? { title: notice.title } : {}),
            ...(notice.environment ? { environment: notice.environment } : {}),
            expiresAt: new Date(now + ttl).toISOString(),
        };
        return new Promise(resolve => {
            const abort = () => finish('stop');
            const finish = (decision) => {
                clearTimeout(timer);
                signal.removeEventListener('abort', abort);
                this.pending.delete(id);
                resolve(decision);
            };
            const timer = setTimeout(() => finish('expired'), ttl);
            timer.unref?.();
            this.pending.set(id, { session, accountId, view, finish });
            signal.addEventListener('abort', abort, { once: true });
        });
    }
    answer(session, accountId, id, action) {
        const row = this.pending.get(id);
        if (!row || row.session !== session || row.accountId !== accountId)
            return false;
        if (Date.parse(row.view.expiresAt) <= Date.now()) {
            row.finish('expired');
            return false;
        }
        row.finish(action);
        return true;
    }
    cancel(accountId) {
        for (const item of this.pending.values())
            if (!accountId || item.accountId === accountId)
                item.finish('stop');
        for (const [key, viewer] of this.viewers)
            if (!accountId || viewer.accountId === accountId)
                this.viewers.delete(key);
    }
}
//# sourceMappingURL=work-confirmations.js.map