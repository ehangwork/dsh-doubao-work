import { HttpError, publicError } from './service.js';
import { ACCOUNT_IMPORT_MAX_BYTES } from './validation.js';
export const PANEL_PREFIX = '/plugins/dsh-doubao-work';
export const PANEL_ROUTES = ['/state', '/settings', '/refresh', '/quota', '/quota/refresh', '/checkin', '/checkin/status', '/checkin/all', '/checkin/settings', '/confirmation', '/confirmation/answer', '/models/save', '/models/discover', '/models/test', '/work-timeouts', '/activities/clear', '/diagnostics', '/accounts/activate', '/accounts/save', '/accounts/remove', '/accounts/auto-switch', '/accounts/export', '/accounts/import-file', '/login/status', '/login/start', '/login/cancel'];
const MAX_BODY = 32 * 1024;
const ACCOUNT_IMPORT_BODY_LIMIT = ACCOUNT_IMPORT_MAX_BYTES + 64 * 1024;
function isLoopbackHost(host) {
    if (!host)
        return false;
    try {
        const url = new URL(`http://${host}`);
        const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
        return !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
            && (hostname === 'localhost' || hostname === '::1' || /^127(?:\.\d{1,3}){3}$/.test(hostname));
    }
    catch {
        return false;
    }
}
function guardOrigin(req) {
    if (req.headers['sec-fetch-site'] === 'cross-site')
        throw new HttpError(403, '不允许跨站请求。', 'ORIGIN');
    if (!isLoopbackHost(req.headers.host))
        throw new HttpError(403, '请求目标不是本机服务。', 'ORIGIN');
    const origin = req.headers.origin;
    if (!origin || origin === 'null') {
        if (origin === 'null')
            throw new HttpError(403, '不允许不透明来源请求。', 'ORIGIN');
        return;
    }
    try {
        const parsed = new URL(origin);
        const secure = req.socket && 'encrypted' in req.socket && req.socket.encrypted === true;
        const protocol = secure ? 'https:' : 'http:';
        if (parsed.origin !== origin || parsed.protocol !== protocol || parsed.host !== req.headers.host
            || !isLoopbackHost(parsed.host) || !isLoopbackHost(req.headers.host))
            throw new Error();
    }
    catch {
        throw new HttpError(403, '请求来源不匹配。', 'ORIGIN');
    }
}
async function readJson(req, maxBytes = MAX_BODY) {
    if (req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        throw new HttpError(415, '请使用 application/json。', 'CONTENT_TYPE');
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
        const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        size += bytes.length;
        if (size > maxBytes)
            throw new HttpError(413, '请求内容过大。', 'BODY_TOO_LARGE');
        chunks.push(bytes);
    }
    try {
        return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks, size)) || '{}');
    }
    catch {
        throw new HttpError(400, 'JSON 格式无效。', 'INVALID_JSON');
    }
}
function optionalAccountId(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input))
        return undefined;
    const id = input.id;
    if (id === undefined)
        return undefined;
    if (typeof id !== 'string' || !id.trim() || id.trim().length > 160)
        throw new HttpError(400, '账号 ID 无效。', 'INVALID_INPUT');
    return id.trim();
}
function safeCheckinAllResult(outcome) {
    const count = (value) => typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const results = Array.isArray(outcome.results) ? outcome.results.map(item => {
        const row = item && typeof item === 'object' ? item : {};
        const checkin = row.checkin && typeof row.checkin === 'object' ? row.checkin : undefined;
        return row.ok
            ? { accountId: row.accountId, ok: true, status: checkin?.status, reward: checkin?.reward, message: checkin?.message }
            : { accountId: row.accountId, ok: false, error: row.error, code: row.code };
    }) : [];
    return {
        succeeded: count(outcome.succeeded),
        failed: count(outcome.failed),
        skipped: count(outcome.skipped),
        reviewCount: count(outcome.reviewCount),
        blockedCount: count(outcome.blockedCount),
        results,
    };
}
export function handlePanelHttp(service, req, res, ownerSignal, confirmations) {
    return (async () => {
        const controller = new AbortController();
        const aborted = () => controller.abort(new DOMException('请求已取消。', 'AbortError'));
        const disconnected = () => { if (!res.writableFinished && !res.writableEnded)
            aborted(); };
        req.on('aborted', aborted);
        res.on?.('close', disconnected);
        const signal = ownerSignal ? AbortSignal.any([ownerSignal, controller.signal]) : controller.signal;
        res.setHeader('content-type', 'application/json; charset=utf-8');
        res.setHeader('cache-control', 'no-store');
        res.setHeader('x-content-type-options', 'nosniff');
        try {
            guardOrigin(req);
            signal.throwIfAborted();
            const requestUrl = new URL(req.url || '/', 'http://localhost');
            const path = requestUrl.pathname.slice(PANEL_PREFIX.length);
            const method = req.method || 'GET';
            let result;
            if (method === 'GET' && path === '/state')
                result = service.panelSnapshot();
            else if (method === 'GET' && path === '/quota')
                result = await service.dispatch('GET', '/quota', undefined, { signal });
            else if (method === 'GET' && path === '/diagnostics')
                result = service.diagnostics();
            else if (method === 'GET' && path === '/login/status')
                result = await service.dispatch('GET', '/login/status', undefined, { signal });
            else if (method === 'GET' && path === '/confirmation') {
                const sessionId = requestUrl.searchParams.get('sessionId') ?? '';
                const accountId = service.getAccount()?.id ?? null;
                result = {
                    ok: true,
                    pending: confirmations?.list(sessionId || undefined) ?? [],
                    cards: sessionId ? service.workConfirmations.list(sessionId, accountId) : [],
                };
            }
            else if (method === 'POST' && path === '/confirmation/answer') {
                const input = await readJson(req);
                const body = input && typeof input === 'object' && !Array.isArray(input) ? input : undefined;
                const id = typeof body?.id === 'string' ? body.id.trim() : '';
                if (!id || id.length > 80)
                    throw new HttpError(400, '确认参数无效。', 'INVALID_CONFIRMATION');
                const action = body?.action;
                if (action === 'handled' || action === 'stop') {
                    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
                    if (!sessionId || sessionId.length > 512)
                        throw new HttpError(400, '确认参数无效。', 'INVALID_CONFIRMATION');
                    const accountId = service.getAccount()?.id ?? null;
                    if (!accountId || !service.workConfirmations.answer(sessionId, accountId, id, action)) {
                        throw new HttpError(409, '该确认请求已结束、超时或已被处理。', 'CONFIRMATION_NOT_PENDING');
                    }
                }
                else {
                    const decision = body?.decision;
                    if (decision !== 'allow' && decision !== 'reject')
                        throw new HttpError(400, '确认参数无效。', 'INVALID_CONFIRMATION');
                    if (!confirmations)
                        throw new HttpError(503, '确认服务当前不可用。', 'CONFIRMATION_UNAVAILABLE');
                    if (!confirmations.answer(id, decision))
                        throw new HttpError(409, '该确认请求已结束、超时或已被处理。', 'CONFIRMATION_NOT_PENDING');
                }
                result = { ok: true };
            }
            else if (method === 'POST' && path === '/settings')
                result = service.updateSettings(await readJson(req));
            else if (method === 'POST' && path === '/refresh')
                result = await service.refreshFromPanel(signal);
            else if (method === 'POST' && path === '/quota/refresh') {
                await readJson(req);
                result = await service.dispatch('POST', '/quota/refresh', {}, { signal });
            }
            else if (method === 'POST' && path === '/checkin') {
                const targetId = optionalAccountId(await readJson(req));
                const outcome = await service.dispatch('POST', '/checkin', targetId ? { id: targetId } : {}, { signal });
                result = { ok: true, state: service.panelSnapshot(), checkin: outcome.checkin, accountId: targetId ?? service.getAccount()?.id ?? null };
            }
            else if (method === 'POST' && path === '/checkin/status') {
                const targetId = optionalAccountId(await readJson(req)) ?? service.getAccount()?.id;
                const status = await service.dispatch('POST', '/checkin/status', targetId ? { id: targetId } : {}, { signal });
                result = { ok: true, state: service.panelSnapshot(), confirmedPending: status.confirmedPending === true, accountId: targetId ?? null, checkinCheck: status.checkinCheck ?? null };
            }
            else if (method === 'POST' && path === '/checkin/all') {
                await readJson(req);
                const outcome = await service.dispatch('POST', '/checkin/all', {}, { signal });
                result = { ok: true, state: service.panelSnapshot(), ...safeCheckinAllResult(outcome) };
            }
            else if (method === 'POST' && path === '/checkin/settings') {
                await service.dispatch('POST', '/checkin/settings', await readJson(req), { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/models/save') {
                const saved = await service.dispatch('POST', '/models/save', await readJson(req), { signal });
                result = { ok: true, modelRevision: saved.modelRevision, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/models/discover') {
                await readJson(req);
                const discovered = await service.dispatch('POST', '/models/discover', {}, { signal });
                result = { ...discovered, ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/models/test') {
                const tested = await service.dispatch('POST', '/models/test', await readJson(req), { signal });
                result = { ...tested, ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/work-timeouts') {
                await service.dispatch('POST', '/work-timeouts', await readJson(req), { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/activities/clear') {
                await readJson(req);
                await service.dispatch('POST', '/activities/clear', {}, { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/accounts/activate') {
                const activated = await service.dispatch('POST', '/accounts/activate', await readJson(req), { signal });
                result = { ...activated, ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/accounts/save') {
                await service.dispatch('POST', '/accounts/save', await readJson(req), { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/accounts/remove') {
                await service.dispatch('POST', '/accounts/remove', await readJson(req), { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/accounts/auto-switch') {
                await service.dispatch('POST', '/accounts/auto-switch', await readJson(req), { signal });
                result = { ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/accounts/export') {
                result = await service.dispatch('POST', '/accounts/export', await readJson(req), { signal });
            }
            else if (method === 'POST' && path === '/accounts/import-file') {
                const imported = await service.dispatch('POST', '/accounts/import-file', await readJson(req, ACCOUNT_IMPORT_BODY_LIMIT), { signal });
                result = { ok: true, added: imported.added, updated: imported.updated, failed: imported.failed, results: imported.results, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/login/start') {
                const started = await service.dispatch('POST', '/login/start', await readJson(req), { signal });
                result = { ...started, ok: true, state: service.panelSnapshot() };
            }
            else if (method === 'POST' && path === '/login/cancel') {
                await readJson(req);
                const cancelled = await service.dispatch('POST', '/login/cancel', {}, { signal });
                result = { ...cancelled, ok: true, state: service.panelSnapshot() };
            }
            else
                throw new HttpError(405, '请求方法或路径不受支持。', 'METHOD_NOT_ALLOWED');
            if (!res.destroyed) {
                res.statusCode = 200;
                res.end(JSON.stringify(result));
            }
        }
        catch (error) {
            if (!res.destroyed) {
                const safe = publicError(error);
                res.statusCode = safe.status;
                res.end(JSON.stringify({ ok: false, error: safe.error, code: safe.code }));
            }
        }
        finally {
            req.removeListener('aborted', aborted);
            res.removeListener?.('close', disconnected);
        }
    })();
}
//# sourceMappingURL=panel-http.js.map