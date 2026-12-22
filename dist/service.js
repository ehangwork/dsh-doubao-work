import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { DockStore, readIdentity, requestBarrierKey } from './store.js';
import { createAccountPool } from './account-pool.js';
import { BrowserLoginManager, AuthError, verifySessionInBrowser, sanitizeIdentityQuery } from './auth.js';
import { CheckinRequestError, BridgeUnavailableError, DoubaoClient, DoubaoError, WorkCooldownError, WorkRequestError, WorkRiskDiagnosticError, WorkTimeoutError, formatWorkRequestError, formatWorkRiskDiagnostics, formatWorkTimeoutError, modelTestImages } from './doubao/client.js';
import { checkinWithBrowser, getCheckinStatusWithBrowser } from './doubao/browser-checkin.js';
import { configureRequestBurstLimits, getAccountScheduler, REQUEST_BURST_LIMITS, resumeAccountScheduler, retireAccountScheduler } from './doubao/request-scheduler.js';
import { recentRequestDiagnostics } from './doubao/request-diagnostics.js';
import { BRIDGE_ACCOUNT_MISMATCH_MESSAGE, DEFAULT_BRIDGE_PORT, ensureBridge, lastBridgeDiagnosis, lastCredentialBinding, liveBridge, readDesktopSignerSession, waitForDesktopSignerReady } from './doubao/bridge.js';
import { findDesktopIdentity } from './doubao/desktop-identity.js';
import { readDesktopCookieHeader } from './doubao/desktop-disk.js';
import { readRuntimeSettings, writeRuntimeSettings } from './runtime-settings.js';
import { acquireAccountGeneration, beginDesktopSwitch, onAccountGenerationIdle } from './doubao/generation-queue.js';
import { ACCOUNT_BACKUP_FORMAT, ACCOUNT_IMPORT_MAX_BYTES, InputError, object, text, validateAccountBackup, validateModels } from './validation.js';
import { DEFAULT_CONTEXT_WINDOW } from './model-context.js';
import { requiresSubscription } from './model-access.js';
import { storableModel } from './doubao/protocol.js';
import { isWorkTimeouts } from './doubao/work-timeouts.js';
import { HistoryTransferGate } from './history-transfer.js';
export const VERSION = '0.1.0';
export const ROUTE_PREFIX = '/plugins/dsh-doubao-work';
export const CHECKIN_TIMEZONE = 'Asia/Shanghai';
export const ACCOUNT_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Refresh the desktop-client sign-in snapshot at most this often. */
const DESKTOP_SESSION_FRESH_MS = 6 * 60 * 60 * 1000;
const ACCOUNT_SWITCH_UNSUPPORTED_REASON = '当前签名桥共用一个官方客户端，无法为多个账号独立签名。请手动选择账号，并在官方客户端登录同一账号。';
function accountSessionVersion(account) {
    const session = account.session;
    const query = session.query ? Object.fromEntries(Object.entries(session.query).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)) : undefined;
    return createHash('sha256').update(JSON.stringify({ cookie: session.cookie, userAgent: session.userAgent, referer: session.referer, secChUa: session.secChUa, query, capturedAt: session.capturedAt })).digest('hex');
}
export function checkinDate(now = Date.now()) { return new Date(now + 8 * 60 * 60 * 1000).toISOString().slice(0, 10); }
function discoveredCatalog(rows, previous, enableImages = true) {
    const hadModels = previous.length > 0;
    const models = rows.filter(row => row.id !== 'image-gen').map(candidate => {
        const matches = previous.filter(model => model.id !== 'image-gen' && model.modelItemKey === candidate.modelItemKey);
        const old = matches.find(model => model.id === candidate.id) ?? (matches.length === 1 ? matches[0] : undefined);
        const row = storableModel(candidate, old?.defaultReasoningEffort);
        return {
            ...row, enabled: old?.enabled ?? (!hadModels && row.mode === 'work' && !requiresSubscription(row)),
            contextWindow: old?.contextWindow ?? row.contextWindow, maxTokens: old?.maxTokens ?? row.maxTokens,
            images: enableImages, tools: old?.tools ?? row.tools, thinking: row.reasoning ? old?.thinking ?? row.thinking : row.thinking,
            ...(old?.defaultReasoningEffort && row.reasoningLevels?.some(level => level.id === old.defaultReasoningEffort) ? { defaultReasoningEffort: old.defaultReasoningEffort } : {}),
        };
    });
    const validated = validateModels(models);
    if (!validated.length)
        throw new HttpError(502, '豆包未返回可用的工作模型目录，请稍后刷新，或在豆包官方页面确认账号是否可使用工作模式。', 'EMPTY_CATALOG');
    const oldImage = previous.find(model => model.id === 'image-gen');
    const nonSubscription = validated.filter(model => !requiresSubscription(model));
    const carrier = nonSubscription.find(model => model.enabled && /^\d+$/.test(model.modelItemKey)) ?? nonSubscription[0] ?? validated[0];
    const imageModel = { id: 'image-gen', modelItemKey: carrier.modelItemKey, name: '豆包 生图（Seedream）', badge: '生图', mode: 'work', source: 'fallback', enabled: oldImage?.enabled ?? !requiresSubscription(carrier), contextWindow: oldImage?.contextWindow ?? DEFAULT_CONTEXT_WINDOW, maxTokens: oldImage?.maxTokens ?? 8192, images: false, reasoning: false, tools: false, thinking: 'disabled', ...(requiresSubscription(carrier) ? { subscriptionRequired: true } : {}) };
    return validateModels([...validated, imageModel]);
}
function autoCheckinStarted(now = Date.now()) { return new Date(now + 8 * 60 * 60 * 1000).getUTCHours() >= 9; }
const CHECKIN_REVIEW_CODES = new Set(['CHECKIN_UNCONFIRMED', 'CHECKIN_REWARD_FAILED', 'CHECKIN_PAGE_CHANGED', 'CHECKIN_BUTTON_UNCONFIRMED', 'BROWSER_CLEANUP_FAILED', 'UPSTREAM_ERROR']);
const CHECKIN_BLOCKED_CODES = new Set(['SESSION_EXPIRED', 'RISK_CONTROL', 'REQUEST_RESTRICTED', 'IDENTITY_INCOMPLETE', 'IDENTITY_UNCONFIRMED', 'ACCOUNT_CHANGED', 'BROWSER_PROTOCOL', 'BROWSER_CLOSED']);
const CHECKIN_RETRY_CODES = new Set(['BROWSER_NAVIGATION_FAILED', 'CHECKIN_UPSTREAM_ERROR', 'TIMEOUT', 'BRIDGE_TRANSPORT', 'RATE_LIMITED', 'REQUEST_RATE_LIMITED']);
const CHECKIN_RETRY_DELAY_MS = 60 * 60 * 1000;
function autoCheckinDue(previous, now = Date.now(), observation) {
    if (!autoCheckinStarted(now))
        return false;
    if (observation?.date === checkinDate(now) && (observation.status === 'already' || observation.status === 'unavailable'))
        return false;
    if (!previous || previous.date !== checkinDate(now))
        return true;
    return previous.status === 'error' && CHECKIN_RETRY_CODES.has(previous.code ?? '') && (previous.attempts ?? 1) < 3 && now - Date.parse(previous.checkedAt) >= CHECKIN_RETRY_DELAY_MS;
}
class AutoCheckinSkipped extends Error {
}
export class HttpError extends Error {
    status;
    code;
    constructor(status, message, code = 'REQUEST_FAILED') {
        super(message);
        this.status = status;
        this.code = code;
    }
}
function mergeWorkTimeouts(current, value) {
    // Explicit full replacements remain available to callers without a settings draft.
    if (isWorkTimeouts(value))
        return value;
    const { expected, changes } = value;
    if (Object.keys(value).length !== 2 || !isWorkTimeouts(expected) || !changes || typeof changes !== 'object' || Array.isArray(changes)
        || !Object.keys(changes).length || !isWorkTimeouts({ ...expected, ...changes })) {
        throw new InputError('首段响应和空闲超时须为 1–3600 秒的整数，总时限须为 1–240 分钟的整数，且不短于前两项。');
    }
    const merged = { ...current, ...changes };
    const keys = Object.keys(changes);
    // Two individually valid edits can also conflict across fields, e.g. a
    // shorter total deadline and a longer wait for the first response.
    if (!isWorkTimeouts(merged) || keys.some(key => current[key] !== expected[key] && current[key] !== merged[key])) {
        throw new HttpError(409, '其他页面已更新生成超时设置，本次未保存，草稿已保留。请核对最新设置后再保存。', 'WORK_TIMEOUT_CONFLICT');
    }
    return merged;
}
const BRIDGE_PUBLIC_ERRORS = {
    BRIDGE_DISABLED: { status: 409, message: '签名桥已关闭，已停止全部豆包账号请求。请启用签名桥后重试，本轮未发送直连请求。' },
    BRIDGE_UNAVAILABLE: { status: 503, message: '豆包签名桥不可用，请打开启用调试端口的官方客户端后重试。本轮未发送直连请求。' },
    BRIDGE_ACCOUNT_MISMATCH: { status: 409, message: BRIDGE_ACCOUNT_MISMATCH_MESSAGE },
    DESKTOP_ACCOUNT_NOT_FOUND: { status: 409, message: '豆包菜单里没找到这个账号。请点豆包左下角头像，在「添加账号」中登录，或手动选中该账号后重试。插件选择未变。' },
    DESKTOP_ACCOUNT_AMBIGUOUS: { status: 409, message: '无法唯一识别目标账号。请在豆包头像菜单中手动选中该账号，再回到插件重试。插件选择未变。' },
    DESKTOP_MENU_UNAVAILABLE: { status: 409, message: '无法操作豆包账号菜单。请展开豆包侧栏，点左下角头像手动切换，再回到插件重试。插件选择未变。' },
    DESKTOP_SWITCH_UNCONFIRMED: { status: 409, message: '尚未核实切换结果，插件选择未变。豆包可能已切换，请核对头像菜单并完成可能出现的验证后重试。' },
    DESKTOP_SWITCH_BUSY: { status: 409, message: '有生成或账号切换正在进行，请等它结束后重试。' },
    BRIDGE_IDENTITY_UNCONFIRMED: { status: 409, message: '无法核验官方客户端与所选账号的身份，请检查登录状态；缺少用户身份时请重新同步豆包桌面客户端登录态。本轮未发送业务请求或直连请求。' },
    BRIDGE_TRANSPORT: { status: 502, message: '豆包签名请求连接失败，请检查官方客户端后重试。本轮未回退直连。' },
};
export function publicError(error) {
    if (error instanceof InputError || error instanceof HttpError || error instanceof AuthError)
        return { status: error.status, error: error.message, code: error.code };
    if (error instanceof DoubaoError) {
        if (error.code === 'TEXT_OUTPUT_UNCONFIRMED')
            return { status: 502, error: '测试未收到可用的文本回复。', code: error.code };
        if (error.code === 'IMAGE_INPUT_UNCONFIRMED')
            return { status: 502, error: '模型未正确识别样例图片的主体颜色，图片输入能力尚未确认。', code: error.code };
        if (error.code === 'IMAGE_READ_TIMEOUT')
            return { status: 504, error: '读取本地图片附件超时（60 秒），请减少图片数量或重新上传后重试。', code: error.code };
        if (error.code === 'IMAGE_OUTPUT_UNCONFIRMED')
            return { status: 502, error: '豆包未返回可用的生成图片，生图测试未通过。', code: error.code };
        if (error.code === 'HISTORY_TRANSFER_REQUIRED')
            return { status: 409, error: '跨账号发送历史需要在设置中确认，请确认后手动重试。', code: error.code };
    }
    if (error instanceof WorkRequestError)
        return { status: error.status ?? 400, error: formatWorkRequestError(error), code: error.code };
    if (error instanceof WorkRiskDiagnosticError)
        return { status: error.status ?? 429, error: `${error.message} ${formatWorkRiskDiagnostics(error)}`, code: error.code };
    if (error instanceof WorkTimeoutError)
        return { status: 504, error: formatWorkTimeoutError(error), code: 'TIMEOUT' };
    if (error instanceof WorkCooldownError)
        return { status: 429, error: new WorkCooldownError(error.retryAfterMs ?? 120000, error.reason).message, code: 'REQUEST_COOLDOWN' };
    // A diagnosed unavailability already says which machine state produced it, and
    // the public table below would throw that away. Only this subclass is allowed
    // through, so an undiagnosed throw still gets the fixed sentence.
    if (error instanceof BridgeUnavailableError)
        return { status: 503, error: error.message, code: 'BRIDGE_UNAVAILABLE' };
    if (error instanceof DoubaoError && Object.hasOwn(BRIDGE_PUBLIC_ERRORS, error.code)) {
        const safe = BRIDGE_PUBLIC_ERRORS[error.code];
        return { status: safe.status, error: safe.message, code: error.code };
    }
    if (error instanceof DoubaoError && ['BRIDGE_RESTART_REQUIRED', 'BRIDGE_QUIT_FAILED'].includes(error.code))
        return { status: 409, error: error.message, code: error.code };
    const e = error;
    if (e?.code === 'GENERATION_UNCONFIRMED')
        return { status: 409, error: '上一笔豆包生成的停止结果尚未确认，已暂停后续请求。请先在官方客户端核对生成状态，确认结束后重新登录以恢复。', code: 'GENERATION_UNCONFIRMED' };
    if (e?.code === 'REQUEST_COOLDOWN')
        return { status: 429, error: '该账号请求正在冷却，请稍后手动再试；本轮未发送或重放模型请求。', code: 'REQUEST_COOLDOWN' };
    if (e?.code === 'REQUEST_QUEUE_UNAVAILABLE')
        return { status: 503, error: '该账号请求队列暂不可用，请稍后再试。', code: 'REQUEST_QUEUE_UNAVAILABLE' };
    if (e?.code === 'ACCOUNT_CHANGED')
        return { status: 409, error: '账号已移除或会话已更新，请重新发起请求。', code: 'ACCOUNT_CHANGED' };
    if (e?.status === 401 || (e?.status === 403 && e?.code === 'AUTH') || ['SESSION_EXPIRED', 'NOT_LOGGED_IN', 'UNAUTHORIZED', 'AUTH_EXPIRED'].includes(String(e?.code)))
        return { status: 401, error: '豆包未接受当前登录会话，请重新登录并完成页面验证。', code: 'SESSION_EXPIRED' };
    if (['RISK_CONTROL', 'RISK_CHALLENGE'].includes(String(e?.code)))
        return { status: 429, error: '豆包未接受本次请求的安全校验。官方客户端正常时应核对插件请求环境；仅在官方页面实际出现验证时手动处理。', code: 'RISK_CONTROL' };
    if (['REQUEST_RESTRICTED', '710022004'].includes(String(e?.code)))
        return { status: 429, error: '豆包暂时限制了本次请求，具体原因尚未确认。请核对原登录会话与官方页面状态；若页面出现人机验证，请手动完成。', code: 'REQUEST_RESTRICTED' };
    if (e?.code === 'REQUEST_RATE_LIMITED')
        return { status: 429, error: '豆包暂时限制了本次请求频率，请降低并发并稍后重试。', code: 'REQUEST_RATE_LIMITED' };
    if (e?.status === 429 || ['RATE_LIMITED', 'ACCOUNT_RATE_LIMITED', 'QUOTA_EXHAUSTED', 'QUOTA_EXCEEDED'].includes(String(e?.code)))
        return { status: 429, error: '豆包工作额度不足或请求受限，请在豆包官方页面查看额度，或稍后重试。', code: 'RATE_LIMITED' };
    if (e?.code === 'IDENTITY_INCOMPLETE')
        return { status: 400, error: '会话缺少同次登录的工作请求参数。请重新登录，在打开的豆包窗口切到「工作」并手动发送一条消息。', code: 'IDENTITY_INCOMPLETE' };
    if (e?.code === 'CHECKIN_REWARD_FAILED')
        return { status: 502, error: '豆包已记录今日签到，但奖励发放失败，请在豆包官方页面查看。', code: 'CHECKIN_REWARD_FAILED' };
    if (e?.code === 'CHECKIN_UNCONFIRMED')
        return { status: 502, error: '豆包尚未确认签到及奖励结果，请在豆包官方页面检查后重试。', code: 'CHECKIN_UNCONFIRMED' };
    if (e?.name === 'AbortError' || e?.name === 'TimeoutError' || e?.code === 'TIMEOUT')
        return { status: 504, error: '请求已取消或超时，请检查网络后重试。', code: 'TIMEOUT' };
    if (error instanceof CheckinRequestError) {
        const phase = { activity: '读取签到活动', claim: '提交签到', verification: '确认签到结果' }[error.phase];
        const details = [], httpStatus = error.httpStatus;
        if (typeof httpStatus === 'number' && Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599)
            details.push(`HTTP ${httpStatus}`);
        if ([710010202, 710010702].includes(error.upstreamCode ?? -1))
            details.push(`上游错误码 ${error.upstreamCode}`);
        if (error.code === 'INVALID_RESPONSE')
            details.push('响应格式不兼容');
        if (error.code === 'TRANSPORT')
            details.push('网络连接失败');
        const advice = error.code === 'TRANSPORT' ? '请检查网络或代理后重试。' : httpStatus === 404 ? '签到接口不存在或尚未开放，可能需要更新插件。' : httpStatus !== undefined && httpStatus >= 500 ? '豆包签到服务暂时不可用，请稍后重试。' : '请在豆包官方页面确认签到入口，并重新登录以采集完整工作请求身份。';
        return { status: 502, error: `${phase}失败${details.length ? `（${details.join('，')}）` : ''}。${advice}`, code: 'CHECKIN_UPSTREAM_ERROR' };
    }
    return { status: 502, error: '豆包工作服务请求失败。请检查登录状态、网络和账号权限；私有接口发生变化时可能需要更新插件。', code: 'UPSTREAM_ERROR' };
}
export class DockService {
    options;
    store;
    login;
    historyTransfers = new HistoryTransferGate();
    disposed = false;
    desktopSync;
    autoRestartRunning;
    requestBurst;
    transport;
    enableImages;
    persistPanelSettings;
    lifecycleController = new AbortController();
    schedulerBindings = new Map();
    get signal() { return this.lifecycleController.signal; }
    accountSwitchingSupported;
    desktopAccountSwitchSupported;
    switchingDesktop = false;
    accountPool = createAccountPool({ snapshot: () => {
            const snapshot = this.store.snapshot('accounts', 'activeAccountId', 'autoSwitch', 'accountPoolIds');
            return { ...snapshot, autoSwitch: snapshot.autoSwitch && this.accountSwitchingSupported };
        }, onSwitch: (change) => {
            const from = change.fromId ? this.store.account(change.fromId) : undefined, to = this.store.account(change.toId);
            this.record('account.autoswitch', 'success', { category: 'account', source: 'auto', title: '本次请求自动选择备用账号', ...this.accountActivity(to), fromId: change.fromId ?? undefined, toId: change.toId, fromLabel: from?.label, toLabel: to?.label, switchReason: { selection: '手动选择的账号未入池', insufficient: '账号额度不足', rate_limited: '账号级限流' }[change.reason] });
            this.notify();
        } });
    pendingLabel;
    pendingVerification;
    projectCache = new Map();
    projectPending = new Map();
    sessionSource = 'browser';
    accountImportPending = false;
    accountImportController;
    accountCheckPending = new Map();
    accountAuthFailures = new Map();
    // Order successful writes by request start, independently of the wall clock.
    refreshSequence = 0;
    lastCatalogWrite = 0;
    lastQuotaWrite = new Map();
    checkinPending = new Map();
    recordedCheckinClaims = new WeakSet();
    checkinEnabled;
    checkinClientForTests;
    checkinTimer;
    checkinBrowserRun = Promise.resolve();
    checkinGeneration = 0;
    autoCheckinRun;
    constructor(options = {}) {
        this.options = options;
        this.store = options.store ?? new DockStore();
        this.enableImages = options.enableImages ?? true;
        this.autoRestartRunning = options.autoRestartRunning ?? true;
        this.transport = options.transport ?? 'bridge';
        this.persistPanelSettings = options.persistPanelSettings ?? false;
        this.requestBurst = { ...REQUEST_BURST_LIMITS };
        if (options.requestBurst !== undefined) {
            if (!options.requestBurst || typeof options.requestBurst !== 'object' || Array.isArray(options.requestBurst))
                throw new InputError('请求保护参数无效。');
            const keys = Object.keys(REQUEST_BURST_LIMITS);
            for (const key of Object.keys(options.requestBurst))
                if (!keys.includes(key))
                    throw new InputError(`未知请求保护参数：${key}`);
            for (const key of keys) {
                const value = options.requestBurst[key];
                if (value === undefined)
                    continue;
                if (!Number.isInteger(value) || value <= 0)
                    throw new InputError(`本地请求保护参数 ${key} 必须为正整数。`);
                this.requestBurst[key] = value;
            }
        }
        if (this.persistPanelSettings) {
            const saved = readRuntimeSettings(this.store.directory, { transport: this.transport, enableImages: this.enableImages, autoRestartRunning: this.autoRestartRunning, requestBurst: this.requestBurst });
            this.transport = saved.transport;
            this.enableImages = saved.enableImages;
            this.autoRestartRunning = saved.autoRestartRunning;
            this.requestBurst = saved.requestBurst;
        }
        configureRequestBurstLimits(this.requestBurst);
        let createdLogin;
        try {
            for (const account of this.store.snapshot('accounts').accounts)
                this.bindScheduler(account);
            // The production bridge signs only for the official client's current user.
            // An injected account-scoped client is reserved for isolated/offline transports.
            this.accountSwitchingSupported = options.accountSwitchSupported === true && typeof options.createClient === 'function';
            const client = options.clientOptions;
            this.desktopAccountSwitchSupported = !options.preview && !options.createClient && !client?.requestForTests && client?.bridge !== false
                && typeof (client?.bridgeTransport ?? liveBridge).switchAccount === 'function';
            this.checkinClientForTests = options.checkinForTests === true && typeof options.createClient === 'function';
            this.checkinEnabled = true;
            const authOptions = { directory: this.store.directory, onSession: (secret, identity) => {
                    if (this.disposed)
                        throw new HttpError(409, '插件已停用，请重新启用后登录。', 'DISPOSED');
                    if (this.accountImportPending)
                        throw new HttpError(409, '账号导入进行中，请稍后再登录。', 'IMPORT_BUSY');
                    const recovery = this.pendingVerification;
                    if (recovery) {
                        const current = this.store.account(recovery.id);
                        if (!current || current.identity?.userId !== recovery.identity?.userId || identity.userId !== recovery.identity?.userId || (!this.sameSession(recovery) && accountSessionVersion(current) !== accountSessionVersion({ ...current, session: secret })))
                            throw new AuthError('所选账号已移除或会话已更新，已停止恢复。请重新打开该账号的验证页面。', 'ACCOUNT_CHANGED', 409);
                    }
                    const saved = this.store.saveSession(secret, identity, this.pendingLabel, this.sessionSource), account = this.store.account(saved.id);
                    if (account)
                        this.bindScheduler(account);
                    resumeAccountScheduler(saved.id);
                    this.accountPool.clear();
                    this.record('account.login', 'success', { category: 'account', source: 'manual', ...(recovery ? { title: '账号重新验证完成', detail: '已保存同账号会话并解除本地暂停；原请求需手动重试。' } : {}), ...this.accountActivity(account) });
                    this.notify();
                    if (recovery) {
                        this.clearProjectResolution(saved.id);
                        return;
                    }
                    if (account)
                        this.checkAddedAccount(account);
                    this.clearProjectResolution(saved.id);
                    if (account)
                        void this.resolveProject(account).catch(() => { });
                    void this.refreshModels().catch(error => { this.recordError('models.discover', error, { category: 'model', source: 'auto', ...this.accountActivity(account) }); });
                    void this.runAutoCheckin().catch(error => { this.recordError('checkin.auto', error, { category: 'checkin', source: 'auto' }); });
                } };
            this.login = createdLogin = options.createLogin?.(authOptions) ?? new BrowserLoginManager(authOptions);
            this.startAutoCheckin();
            const account = this.getAccount();
            if (account)
                void this.resolveProject(account).catch(() => { });
            // On a fresh store, pick up the desktop client's login in the background so
            // the provider has a catalog before the Host asks for its models.
            if (!account)
                void this.ensureDesktopAccount().catch(error => { try {
                    this.recordError('account.desktop', error, { category: 'account', source: 'auto' });
                }
                catch { /* Keep the original failure. */ } });
        }
        catch (error) {
            this.disposed = true;
            this.lifecycleController.abort();
            clearInterval(this.checkinTimer);
            for (const binding of this.schedulerBindings.values())
                binding.unsubscribe();
            this.schedulerBindings.clear();
            try {
                void Promise.resolve(createdLogin?.cancel()).catch(() => { });
            }
            catch { /* Keep the initialization failure. */ }
            throw error;
        }
    }
    startAutoCheckin() {
        if (this.disposed || !this.store.snapshot('autoCheckin').autoCheckin)
            return;
        if (!this.checkinTimer) {
            this.checkinTimer = setInterval(() => { void this.runAutoCheckin().catch(error => { this.recordError('checkin.auto', error, { category: 'checkin', source: 'auto' }); }); }, 60_000);
            this.checkinTimer.unref?.();
        }
        void this.runAutoCheckin().catch(error => { this.recordError('checkin.auto', error, { category: 'checkin', source: 'auto' }); });
    }
    getAccount = () => { const account = this.store.account(); if (account && !this.disposed)
        this.bindScheduler(account); return account; };
    /** Lean view consumed by the Web settings panel. Never returns cookies or request secrets. */
    panelSnapshot() {
        const account = this.getAccount(), models = this.getModels(), state = this.store.snapshot('accounts', 'activeAccountId', 'autoSwitch', 'accountPoolIds', 'activities', 'quota', 'checkins', 'checkinChecks', 'autoCheckin', 'modelRevision', 'workTimeouts'), work = models.filter(model => model.id !== 'image-gen');
        const accountRequests = this.accountRequests(state.accounts);
        const checkinPlans = this.checkinPlans(state.accounts, state.autoCheckin);
        const accounts = state.accounts.map(row => ({ id: row.id, label: row.label, source: row.source, createdAt: row.createdAt, capturedAt: row.session.capturedAt, verified: Boolean(row.identity?.userId), request: accountRequests[row.id] ?? null, checkin: state.checkins[row.id] ?? null, checkinCheck: state.checkinChecks[row.id] ?? null, checkinPlan: checkinPlans[row.id] ?? null }));
        const quota = account ? state.quota[account.id] ?? null : null;
        const checkin = account ? state.checkins[account.id] ?? null : null;
        const checkinCheck = account ? state.checkinChecks[account.id] ?? null : null;
        const checkinPlan = account ? checkinPlans[account.id] ?? null : null;
        return {
            ok: true, provider: 'doubao', version: VERSION,
            account: account ? { id: account.id, label: account.label, source: account.source, capturedAt: account.session.capturedAt, userId: account.identity?.userId, nickname: account.identity?.nickname } : null,
            activeAccountId: state.activeAccountId,
            accounts,
            autoSwitch: state.autoSwitch && this.accountSwitchingSupported,
            accountSwitchSupported: this.accountSwitchingSupported,
            desktopAccountSwitchSupported: this.desktopAccountSwitchSupported,
            accountPoolIds: state.accountPoolIds,
            ...(!this.accountSwitchingSupported ? { accountSwitchUnsupportedReason: ACCOUNT_SWITCH_UNSUPPORTED_REASON } : {}),
            loginState: this.login.status().state,
            connection: { transport: this.transport, directActive: this.directEnabled(), bridgePort: this.options.clientOptions?.bridgePort ?? DEFAULT_BRIDGE_PORT },
            settings: { transport: this.transport, enableImages: this.enableImages, autoRestartRunning: this.autoRestartRunning, requestBurst: { ...this.requestBurst }, persisted: this.persistPanelSettings },
            requestDiagnostics: recentRequestDiagnostics(account?.id, 20),
            summary: { modelCount: work.length, enabledCount: work.filter(model => model.enabled).length, imageCount: work.filter(model => model.enabled && model.images).length, entries: models.length },
            modelRevision: state.modelRevision,
            workTimeouts: state.workTimeouts,
            quota,
            checkinEnabled: this.checkinEnabled,
            checkin,
            checkinCheck,
            checkinPlan,
            autoCheckin: state.autoCheckin,
            checkinToday: checkinDate(),
            checkinTimezone: CHECKIN_TIMEZONE,
            models: models.map(model => ({ id: model.id, name: model.name, modelItemKey: model.modelItemKey, source: model.source, enabled: model.enabled, images: model.images, tools: model.tools, reasoning: model.reasoning, thinking: model.thinking, mode: model.mode, subscriptionRequired: Boolean(model.subscriptionRequired), contextWindow: model.contextWindow, maxTokens: model.maxTokens, reasoningLevels: model.reasoningLevels ?? null, defaultReasoningEffort: model.defaultReasoningEffort ?? null, badge: model.badge ?? null, multiplier: model.multiplier ?? null })),
            activities: state.activities.slice(-12).reverse(),
            configDir: this.store.directory,
        };
    }
    /** Apply panel edits live. Transport and restart flags are read dynamically; images update the stored catalog. */
    updateSettings(value) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        if (!value || typeof value !== 'object' || Array.isArray(value))
            throw new InputError('设置内容无效。');
        const input = value, allowed = new Set(['transport', 'enableImages', 'autoRestartRunning', 'requestBurst']);
        for (const key of Object.keys(input))
            if (!allowed.has(key))
                throw new InputError(`未知设置项：${key}`);
        if (input.transport !== undefined && input.transport !== 'auto' && input.transport !== 'direct' && input.transport !== 'bridge')
            throw new InputError('传输方式无效。');
        if (input.enableImages !== undefined && typeof input.enableImages !== 'boolean')
            throw new InputError('图片输入开关无效。');
        if (input.autoRestartRunning !== undefined && typeof input.autoRestartRunning !== 'boolean')
            throw new InputError('自动重启开关无效。');
        let burstPatch;
        if (input.requestBurst !== undefined) {
            if (!input.requestBurst || typeof input.requestBurst !== 'object' || Array.isArray(input.requestBurst))
                throw new InputError('请求保护参数无效。');
            const keys = Object.keys(REQUEST_BURST_LIMITS);
            burstPatch = {};
            for (const [key, raw] of Object.entries(input.requestBurst)) {
                if (!keys.includes(key))
                    throw new InputError(`未知请求保护参数：${key}`);
                if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0)
                    throw new InputError(`本地请求保护参数 ${key} 必须为正整数。`);
                burstPatch[key] = raw;
            }
        }
        const imagesChanged = input.enableImages !== undefined && input.enableImages !== this.enableImages;
        if (input.transport !== undefined)
            this.transport = input.transport;
        if (input.enableImages !== undefined)
            this.enableImages = input.enableImages;
        if (input.autoRestartRunning !== undefined)
            this.autoRestartRunning = input.autoRestartRunning;
        if (burstPatch) {
            this.requestBurst = { ...this.requestBurst, ...burstPatch };
            configureRequestBurstLimits(burstPatch);
        }
        if (this.persistPanelSettings)
            writeRuntimeSettings(this.store.directory, { transport: this.transport, enableImages: this.enableImages, autoRestartRunning: this.autoRestartRunning, requestBurst: this.requestBurst });
        if (imagesChanged) {
            // The Seedream entry never takes image input; validation rejects it being enabled there.
            const withImages = (models) => models.map(model => ({ ...model, images: model.id === 'image-gen' ? false : this.enableImages }));
            this.store.mutate(d => { d.models = withImages(d.models); if (d.modelProfiles)
                for (const [id, profile] of Object.entries(d.modelProfiles))
                    d.modelProfiles[id] = withImages(profile); });
            this.notify();
        }
        return { ok: true, state: this.panelSnapshot() };
    }
    /** Manual refresh button: reread disk cookies (direct / auto) or resync through the client bridge. */
    async refreshFromPanel(signal = this.signal) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        let failureRecorded = false;
        try {
            if (this.transport !== 'bridge') {
                try {
                    await this.syncDiskAccount(signal);
                }
                catch (error) {
                    this.recordError('account.desktop.disk', error, { category: 'account', source: 'manual' });
                    if (this.transport === 'direct') {
                        failureRecorded = true;
                        throw error;
                    }
                    await this.syncDesktopAccount(signal);
                }
            }
            else
                await this.syncDesktopAccount(signal);
        }
        catch (error) {
            if (!failureRecorded)
                this.recordError('account.desktop', error, { category: 'account', source: 'manual' });
            throw error;
        }
        return this.panelSnapshot();
    }
    /** Reuse the already logged-in desktop client. No browser window, no QR code. */
    async syncDesktopAccount(signal, refreshCatalog = true) {
        if (this.disposed)
            return undefined;
        const port = this.options.clientOptions?.bridgePort ?? DEFAULT_BRIDGE_PORT;
        const ready = await ensureBridge(port, { signal, interactive: false, autoRestartRunning: this.autoRestartRunning });
        if (!ready)
            throw new HttpError(503, '豆包桌面客户端未运行或没有开启调试端口。请启动豆包客户端后重试。', 'DESKTOP_NOT_RUNNING');
        // A launch can expose the debug port before the renderer has issued its
        // own API requests. Wait for that identity before snapshotting the session.
        const signerReady = await waitForDesktopSignerReady(port, { signal, timeoutMs: 20_000 });
        if (!signerReady)
            throw new HttpError(503, '豆包桌面客户端已连接，但工作页面在 20 秒内未就绪。请确认客户端已登录并打开工作页面后重试同步。', 'DESKTOP_NOT_READY');
        const snapshot = await readDesktopSignerSession(port, signal);
        const desktop = findDesktopIdentity();
        if (!desktop)
            throw new Error('未找到豆包桌面客户端设备身份。请先启动并登录一次豆包客户端。');
        // The desktop client's own full request query unlocks its work model menu.
        // A browser-shaped query gets only the three auto tiers.
        const query = { ...sanitizeIdentityQuery(snapshot.query ?? {}) };
        const info = snapshot.deviceInfo;
        const aid = query.aid ?? info?.appId ?? '582478';
        const deviceId = query.device_id ?? info?.deviceId ?? desktop.deviceId;
        query.aid = aid;
        query.real_aid = query.real_aid ?? aid;
        query.device_id = deviceId;
        query.tea_uuid = query.tea_uuid ?? deviceId;
        query.fp = query.fp ?? `verify_${deviceId}`;
        if (info?.appVersion) {
            query.pc_version = query.pc_version ?? info.appVersion;
            query.doubao_pc_version = query.doubao_pc_version ?? info.appVersion;
        }
        if (info?.chromiumVersion)
            query.chromium_version = query.chromium_version ?? info.chromiumVersion;
        const secret = { cookie: snapshot.cookie, userAgent: snapshot.userAgent, query, capturedAt: new Date().toISOString() };
        const identity = { userId: snapshot.userId, ...(snapshot.nickname ? { nickname: snapshot.nickname } : {}), ...(snapshot.avatarUrl ? { avatarUrl: snapshot.avatarUrl } : {}) };
        const saved = this.store.saveSession(secret, identity, undefined, 'local');
        const account = this.store.account(saved.id);
        if (!account)
            throw new Error('保存豆包桌面客户端登录态失败。');
        if (this.store.snapshot('activeAccountId').activeAccountId !== saved.id)
            this.store.mutate(d => { d.activeAccountId = saved.id; });
        this.bindScheduler(account);
        resumeAccountScheduler(saved.id);
        this.record('account.desktop', 'success', { category: 'account', source: 'manual', title: '已复用豆包桌面客户端登录态', ...this.accountActivity(account) });
        this.notify();
        if (refreshCatalog)
            try {
                await this.refreshModels(false, signal);
            }
            catch (error) {
                this.recordError('models.discover', error, { category: 'model', source: 'auto', ...this.accountActivity(account) });
                throw error;
            }
        return this.getAccount();
    }
    /**
     * Refresh the saved login from the client's on-disk cookie jar. Needs no
     * running desktop client. Metadata (UA / request query) comes from the
     * previously synced session; only the Cookie is replaced.
     */
    async syncDiskAccount(signal, refreshCatalog = true) {
        if (this.disposed)
            return undefined;
        const existing = this.getAccount();
        if (!existing)
            throw new Error('缺少豆包桌面客户端请求元数据：请先在客户端登录一次，或用 auto / bridge 模式同步一次。');
        const cookie = await readDesktopCookieHeader({ signal });
        if (!cookie)
            throw new Error('没有在豆包桌面客户端本地数据中找到登录 Cookie。请先在豆包客户端登录。');
        const secret = { ...existing.session, cookie, capturedAt: new Date().toISOString() };
        const saved = this.store.saveSession(secret, existing.identity ?? {}, existing.label, 'local');
        const account = this.store.account(saved.id);
        if (!account)
            throw new Error('保存豆包桌面客户端登录态失败。');
        this.bindScheduler(account);
        resumeAccountScheduler(saved.id);
        this.record('account.desktop.disk', 'success', { category: 'account', source: 'auto', title: '已从豆包桌面客户端本地读取登录态', ...this.accountActivity(account) });
        this.notify();
        if (refreshCatalog)
            try {
                await this.refreshModels(false, signal);
            }
            catch (error) {
                this.recordError('models.discover', error, { category: 'model', source: 'auto', ...this.accountActivity(account) });
                throw error;
            }
        return this.getAccount();
    }
    /**
     * The user explicitly confirmed that the official risk verification is done.
     * Re-read the current login state without touching the model catalog, clear
     * this account's verification pause and its local cooldown, and return the
     * fresh snapshot for the waiting Host turn to retry.
     */
    async resumeAfterVerification(account, signal = this.signal) {
        if (this.disposed)
            return undefined;
        signal.throwIfAborted();
        const current = this.store.account(account.id);
        if (!current || !this.sameSession(account))
            return undefined;
        try {
            if (!this.options.createClient) {
                if (this.transport !== 'bridge') {
                    try {
                        await this.syncDiskAccount(signal, false);
                    }
                    catch (error) {
                        if (this.transport === 'direct')
                            throw error;
                        await this.syncDesktopAccount(signal, false);
                    }
                }
                else
                    await this.syncDesktopAccount(signal, false);
            }
        }
        catch (error) {
            if (signal.aborted)
                throw error;
            // Retrying with the previously saved session is still possible; a failed
            // refresh must not make an explicit "continue" click do nothing.
        }
        const latest = this.store.account(account.id);
        if (!latest || this.store.snapshot('activeAccountId').activeAccountId !== account.id)
            return undefined;
        getAccountScheduler(account.id).resumeVerification();
        this.record('account.verification', 'success', { category: 'account', source: 'manual', ...this.accountActivity(latest), title: '已完成豆包安全验证', detail: '已解除本地验证暂停，继续等待中的请求。' });
        this.notify();
        return latest;
    }
    /** True when this account is paused because of an unresolved risk verification. */
    isVerificationPaused = (account) => {
        if (this.disposed)
            return false;
        const current = this.store.account(account.id);
        if (!current || !this.sameSession(account))
            return false;
        return getAccountScheduler(account.id).pauseReason?.code === 'RISK_CHALLENGE';
    };
    /** Direct HTTPS once a session with metadata exists; bridge only for bootstrap or explicit config. */
    directEnabled() {
        return this.transport === 'direct' || (this.transport === 'auto' && Boolean(this.getAccount()));
    }
    /**
     * Return the current account, or obtain one from the desktop client. The
     * in-flight promise is shared so concurrent Host calls never race into two
     * client restarts or two account writes.
     */
    ensureDesktopAccount = async (signal) => {
        if (this.disposed)
            return undefined;
        const existing = this.getAccount();
        if (existing && Date.now() - Date.parse(existing.session.capturedAt) < DESKTOP_SESSION_FRESH_MS)
            return existing;
        let pending = this.desktopSync;
        if (!pending) {
            const syncing = async () => {
                if (existing && this.transport !== 'bridge') {
                    try {
                        return await this.syncDiskAccount(this.signal);
                    }
                    catch (error) {
                        this.recordError('account.desktop.disk', error, { category: 'account', source: 'auto' });
                        if (this.transport === 'direct')
                            throw error;
                    }
                }
                if (this.transport === 'direct')
                    throw new Error('缺少豆包桌面客户端请求元数据。请先在豆包客户端登录一次，或用 auto / bridge 模式同步一次。');
                return await this.syncDesktopAccount(this.signal);
            };
            pending = syncing()
                .catch(error => {
                // A stale but still usable saved session beats breaking every call.
                if (this.getAccount()) {
                    try {
                        this.recordError('account.desktop', error, { category: 'account', source: 'auto' });
                    }
                    catch { /* Keep the original failure. */ }
                    return this.getAccount();
                }
                throw error;
            })
                .finally(() => { if (this.desktopSync === pending)
                this.desktopSync = undefined; });
            this.desktopSync = pending;
        }
        if (!signal)
            return pending;
        signal.throwIfAborted();
        return await new Promise((resolve, reject) => {
            const abort = () => { signal.removeEventListener('abort', abort); reject(signal.reason); };
            signal.addEventListener('abort', abort, { once: true });
            pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
        });
    };
    getModelProfileId = () => {
        const state = this.store.snapshot('activeAccountId', 'autoSwitch');
        return state.activeAccountId && !(state.autoSwitch && this.accountSwitchingSupported) ? state.activeAccountId : null;
    };
    getModels = () => this.store.modelsFor(this.getModelProfileId());
    project = () => {
        const projectId = this.options.projectId?.trim();
        if (!projectId || !/^\d{1,32}$/.test(projectId))
            return undefined;
        const projectName = this.options.projectName?.trim().slice(0, 200);
        return { projectId, ...(projectName ? { projectName } : {}) };
    };
    /** Resolve a name-only project before a new conversation is created. */
    resolveProject = async (account, signal) => {
        signal?.throwIfAborted();
        const fixed = this.project();
        if (fixed)
            return fixed;
        const name = this.options.projectName?.trim().slice(0, 200);
        if (!name || !this.isAccountCurrent(account))
            return undefined;
        const key = JSON.stringify([account.id, name]), session = JSON.stringify(account.session);
        const cached = this.projectCache.get(key);
        const age = cached ? Date.now() - cached.at : NaN;
        if (cached && cached.session === session && age >= 0 && age < 10 * 60_000)
            return { projectId: cached.projectId, projectName: name };
        let pending = this.projectPending.get(key);
        if (pending && pending.session !== session) {
            pending.controller.abort();
            this.projectPending.delete(key);
            pending = undefined;
        }
        if (!pending) {
            const entry = { accountId: account.id, session, controller: new AbortController(), waiters: 0, promise: Promise.resolve(undefined) };
            entry.promise = (async () => {
                try {
                    const project = await this.client(account).resolveProjectByName(name, entry.controller.signal);
                    entry.controller.signal.throwIfAborted();
                    if (!this.isAccountCurrent(account))
                        return undefined;
                    this.projectCache.set(key, { accountId: account.id, session, projectId: project.projectId, at: Date.now() });
                    return { projectId: project.projectId, projectName: name };
                }
                catch (error) {
                    entry.controller.signal.throwIfAborted();
                    if (error instanceof DoubaoError && (error.code.startsWith('BRIDGE_') || ['RISK_CHALLENGE', 'REQUEST_RESTRICTED', 'REQUEST_RATE_LIMITED', 'REQUEST_COOLDOWN', 'ACCOUNT_CHANGED', 'AUTH'].includes(error.code)))
                        throw error;
                    return undefined;
                }
            })().finally(() => { if (this.projectPending.get(key) === entry)
                this.projectPending.delete(key); });
            this.projectPending.set(key, entry);
            pending = entry;
        }
        // Each caller can leave a shared lookup independently. Stop upstream work
        // once nobody needs it, including the gap between listing and creation.
        pending.waiters++;
        let left = false;
        const leave = () => {
            if (left)
                return;
            left = true;
            if (--pending.waiters === 0 && this.projectPending.get(key) === pending) {
                this.projectPending.delete(key);
                pending.controller.abort();
            }
        };
        let abort;
        try {
            if (!signal)
                return await pending.promise;
            return await new Promise((resolve, reject) => {
                abort = () => { leave(); reject(signal.reason); };
                signal.addEventListener('abort', abort, { once: true });
                pending.promise.then(resolve, reject);
                if (signal.aborted)
                    abort();
            });
        }
        finally {
            if (abort)
                signal?.removeEventListener('abort', abort);
            leave();
        }
    };
    clearProjectResolution(accountId) {
        for (const [key, pending] of this.projectPending)
            if (accountId === undefined || pending.accountId === accountId) {
                this.projectPending.delete(key);
                pending.controller.abort();
            }
        for (const [key, cached] of this.projectCache)
            if (accountId === undefined || cached.accountId === accountId)
                this.projectCache.delete(key);
    }
    isAccountCurrent = (account) => !this.disposed && this.sameSession(account);
    bindAccountPool = (signal) => this.accountPool.bind(signal);
    bindScheduler(account) {
        const owner = requestBarrierKey(account), existing = this.schedulerBindings.get(account.id);
        if (existing?.owner === owner)
            return;
        existing?.unsubscribe();
        const scheduler = getAccountScheduler(account.id);
        const save = (error) => {
            const code = error?.code;
            this.store.saveRequestBarrier(account, error ? { code: code === 'GENERATION_UNCONFIRMED' ? 'GENERATION_UNCONFIRMED' : code === 'REQUEST_RESTRICTED' ? 'REQUEST_RESTRICTED' : 'RISK_CHALLENGE', recordedAt: new Date().toISOString() } : undefined);
        };
        const restored = this.store.requestBarrier(account) ?? (this.store.requestIntent(account) ? { code: 'GENERATION_UNCONFIRMED', recordedAt: new Date().toISOString() } : undefined);
        if (restored && !scheduler.pauseReason)
            scheduler.pause(new DoubaoError(restored.code === 'GENERATION_UNCONFIRMED' ? '上一笔生成结果尚未确认，请在官方客户端核对后重新登录。' : '账号需要重新验证登录，请完成官方验证后重新登录。', restored.code, 409, undefined, true));
        if (scheduler.pauseReason)
            save(scheduler.pauseReason);
        this.schedulerBindings.set(account.id, { owner, unsubscribe: scheduler.onPause(save) });
    }
    /** The Host and management API share the same durable dispatch boundary. */
    createGenerationClient = (account) => this.client(account);
    client(account) {
        this.bindScheduler(account);
        return this.options.createClient?.(account) ?? new DoubaoClient({ ...this.options.clientOptions,
            direct: this.directEnabled(),
            heavyViaBridge: this.transport === 'auto',
            workTimeouts: this.options.clientOptions?.workTimeouts ?? (() => this.store.snapshot('workTimeouts').workTimeouts),
            session: account.session, accountId: account.id, identity: account.identity, generationLifecycle: {
                beforeDispatch: () => {
                    if (this.disposed || !this.sameSession(account))
                        throw new HttpError(409, '账号或插件状态已变化，本轮未派发。', 'ACCOUNT_CHANGED');
                    return this.store.beginRequestIntent(account);
                },
                settled: (operationId, outcome) => this.store.settleRequestIntent(account, operationId, outcome),
            } });
    }
    async activateAccount(value, signal) {
        const id = text(value.id, '账号 ID'), account = this.store.account(id);
        if (!account)
            throw new InputError('账号不存在');
        if (value.syncDesktop !== undefined && typeof value.syncDesktop !== 'boolean')
            throw new InputError('同步到豆包必须为布尔值');
        const sync = value.syncDesktop === true;
        const commit = () => {
            this.store.mutate(d => {
                d.activeAccountId = id;
                if (sync) {
                    // A failed desktop check can also leave a synthetic check-in error.
                    // Never clear a real claim, a pause, or a cooldown while switching.
                    if (d.checkinChecks[id]?.code === 'BRIDGE_ACCOUNT_MISMATCH')
                        delete d.checkinChecks[id];
                    if (d.health[id]?.state === 'error' && d.health[id]?.message?.startsWith('官方客户端与插件所选账号不一致'))
                        delete d.health[id];
                }
            });
            this.accountPool.clear(id);
            this.record('account.activate', 'success', { category: 'account', source: 'manual', ...this.accountActivity(account), ...(sync ? { detail: '已核对豆包客户端和插件账号。' } : {}) });
            this.notify();
            return sync ? { ok: true, desktopSynced: true } : { ok: true };
        };
        if (!sync)
            return commit();
        this.assertLoginIdle();
        if (!this.desktopAccountSwitchSupported)
            throw new HttpError(409, '当前连接不支持同步到豆包，请检查签名桥配置。', 'DESKTOP_SWITCH_UNSUPPORTED');
        const previous = this.store.snapshot('activeAccountId').activeAccountId;
        const checkSelection = () => {
            signal.throwIfAborted();
            if (this.disposed || previous !== this.store.snapshot('activeAccountId').activeAccountId || !this.sameSession(account) || this.store.account(id)?.identity?.userId !== account.identity?.userId)
                throw new DoubaoError('账号选择或登录会话已变化，请核对豆包账号后重试。', 'ACCOUNT_CHANGED', 409, undefined, true);
        };
        const release = beginDesktopSwitch();
        this.switchingDesktop = true;
        try {
            await this.client(account).syncDesktopAccount(signal, checkSelection);
            checkSelection();
            return commit();
        }
        finally {
            this.switchingDesktop = false;
            release();
        }
    }
    requireAccount() { const account = this.getAccount(); if (!account)
        throw new HttpError(400, '请先登录豆包工作账号。', 'NO_ACCOUNT'); return account; }
    queryAccounts() {
        const { accounts, activeAccountId } = this.store.snapshot('accounts', 'activeAccountId');
        // A shared official-client signer can only query the selected account.
        return this.accountSwitchingSupported ? accounts : accounts.filter(account => account.id === activeAccountId);
    }
    record(action, status, metadata = {}) { if (this.disposed)
        return; try {
        this.store.activity(action, status, { outcome: status, ...metadata });
    }
    catch { /* Never replace a completed operation with a logging failure. */ } }
    accountActivity(account) { return account ? { accountId: account.id, accountLabel: account.label } : {}; }
    recordError(action, error, metadata = {}) { const safe = publicError(error); this.record(action, 'error', { ...metadata, detail: safe.error, errorCode: safe.code }); }
    /** Record only the public error and the account actually used by the failed request. */
    recordRequestError(error, account) { this.recordError('models.request', error, { category: 'model', source: 'auto', ...this.accountActivity(account) }); }
    recordBatch(action, category, source, items) {
        if (!items.length || this.disposed)
            return;
        const failed = items.filter(item => item.outcome === 'error').length, claimed = items.filter(item => item.outcome === 'success'), already = items.filter(item => item.outcome === 'already').length, unavailable = items.filter(item => item.outcome === 'unavailable').length;
        const outcome = failed ? (failed === items.length ? 'error' : 'partial') : claimed.length ? 'success' : 'info';
        const summary = category === 'checkin' ? ['新增领取 ' + claimed.length, already ? '当日已签 ' + already : '', unavailable ? '无活动 ' + unavailable : '', failed ? '失败 ' + failed : ''].filter(Boolean).join(' · ') : '成功 ' + claimed.length + ' · 失败 ' + failed;
        const single = items.length === 1 ? items[0] : undefined;
        this.record(action, failed ? 'error' : 'success', { category, source, outcome, title: category === 'checkin' ? (source === 'auto' ? '自动签到' : '一键签到') : category === 'quota' ? '刷新工作额度' : undefined, detail: '共 ' + items.length + ' 个账号 · ' + summary, items, ...(single ? { accountId: single.accountId, accountLabel: single.accountLabel, errorCode: single.errorCode } : {}), ...(category === 'checkin' && claimed.length && claimed.every(item => Number.isFinite(item.reward)) ? { reward: claimed.reduce((sum, item) => sum + (item.reward ?? 0), 0) } : {}) });
    }
    recordCheckinResults(accounts, results, source) {
        const byId = new Map(accounts.map(account => [account.id, account]));
        const items = results.flatMap(result => {
            const account = byId.get(result.accountId);
            if (!account || !this.sameSession(account))
                return [];
            if (!result.ok)
                return [{ accountId: account.id, accountLabel: account.label, outcome: 'error', detail: result.error, errorCode: result.code }];
            const checkin = result.checkin;
            // Concurrent callers share one result object, and only one activity owns its reward.
            const outcome = checkin.status === 'success' && this.recordedCheckinClaims.has(checkin) ? 'already' : checkin.status;
            if (outcome === 'success')
                this.recordedCheckinClaims.add(checkin);
            const detail = outcome === 'already' ? '当日已签到，未重复领取。' : outcome === 'unavailable' ? '当前账号暂无可领取的签到活动。' : checkin.message === '今日签到已完成，积分刷新失败，请稍后刷新额度。' ? checkin.message : checkin.reward !== undefined ? '签到已确认，新增 ' + checkin.reward + ' 积分。' : '签到已确认，奖励数量未返回。';
            return [{ accountId: account.id, accountLabel: account.label, outcome, detail, ...(outcome === 'success' && checkin.reward !== undefined ? { reward: checkin.reward } : {}) }];
        });
        this.recordBatch('checkin.' + source, 'checkin', source, items);
    }
    assertLoginIdle() { if (this.disposed)
        throw new HttpError(409, '插件已停用，请重新启用后登录。', 'DISPOSED'); if (this.accountImportPending)
        throw new HttpError(409, '账号导入进行中，请稍后再试。', 'IMPORT_BUSY'); if (['starting', 'waiting'].includes(this.login.status().state))
        throw new HttpError(409, '请先完成或取消当前登录。', 'LOGIN_BUSY'); }
    notify() { if (this.disposed)
        return; try {
        this.options.onModelsUpdated?.();
    }
    catch { /* The persisted catalog remains authoritative. */ } }
    /** Safe, body-free confirmation requests for the settings client. */
    historyTransferState() { return this.historyTransfers.list(); }
    accountRequests(accounts) {
        const entries = [];
        for (const account of accounts) {
            const scheduler = getAccountScheduler(account.id), pause = scheduler.pauseReason;
            const barrier = this.store.requestBarrier(account);
            // An intent can belong to a healthy generation still running. Startup
            // reconciliation converts abandoned intents to a barrier in bindScheduler.
            const rawCode = pause ? pause.code : barrier?.code;
            const retryAt = scheduler.retryAt;
            if (pause || rawCode) {
                const code = rawCode === 'GENERATION_UNCONFIRMED' || rawCode === 'RISK_CHALLENGE' || rawCode === 'REQUEST_RESTRICTED' ? rawCode : 'REQUEST_PAUSED';
                const message = code === 'GENERATION_UNCONFIRMED' ? '上一笔生成结果尚未确认，本地已暂停新请求。请先在官方客户端核对生成已结束，再打开验证页面重新核验。'
                    : code === 'RISK_CHALLENGE' ? '此前请求未通过安全校验，本地已暂停后续请求。请核对官方页面状态，完成实际出现的验证后重新核验账号。'
                        : code === 'REQUEST_RESTRICTED' ? '此前请求被豆包限制，具体原因尚未确认，本地已暂停后续请求。请核对官方页面状态后重新核验账号。'
                            : '账号请求已在本地暂停，请核对官方页面状态后重新核验账号。';
                entries.push([account.id, { state: 'paused', code, message, ...(retryAt ? { retryAt: new Date(retryAt).toISOString() } : {}) }]);
            }
            else if (retryAt)
                entries.push([account.id, { state: 'cooldown', code: 'REQUEST_COOLDOWN', message: '账号请求正在本地冷却，到期后可手动重试；插件不会自动重放原请求。', retryAt: new Date(retryAt).toISOString() }]);
        }
        return Object.fromEntries(entries);
    }
    state() {
        const s = this.store.snapshot('accounts', 'activeAccountId', 'autoSwitch', 'accountPoolIds', 'modelRevision', 'workTimeouts', 'activities', 'quota', 'autoCheckin');
        const recovery = this.store.credentialRecovery(), profileId = this.getModelProfileId();
        return {
            ok: true, version: VERSION, provider: 'doubao', theme: this.options.theme ?? 'auto',
            accounts: this.store.publicAccounts(), accountRequests: this.accountRequests(s.accounts),
            accountVersions: Object.fromEntries(s.accounts.map(account => [account.id, accountSessionVersion(account)])),
            accountCheckingIds: [...this.accountCheckPending.keys()], activeAccountId: s.activeAccountId,
            autoSwitch: s.autoSwitch && this.accountSwitchingSupported, accountSwitchSupported: this.accountSwitchingSupported,
            desktopAccountSwitchSupported: this.desktopAccountSwitchSupported,
            ...(!this.accountSwitchingSupported ? { accountSwitchUnsupportedReason: ACCOUNT_SWITCH_UNSUPPORTED_REASON } : {}),
            accountPoolIds: s.accountPoolIds, lastAccountSwitch: this.accountPool.lastSwitch,
            models: this.store.modelsFor(profileId), modelProfilesSupported: profileId !== null, modelRevision: s.modelRevision, workTimeouts: s.workTimeouts,
            activities: s.activities, quotas: s.quota, checkinEnabled: this.checkinEnabled, autoCheckin: s.autoCheckin,
            checkinPlans: this.checkinPlans(s.accounts, s.autoCheckin), historyTransfers: this.historyTransferState(), checkinTimezone: CHECKIN_TIMEZONE,
            configDir: this.store.directory, login: this.login.status(), ...(recovery ? { credentialRecovery: recovery } : {}), ...(this.options.preview ? { preview: true } : {}),
        };
    }
    diagnostics() { const s = this.store.snapshot('accounts', 'autoSwitch', 'accountPoolIds'), models = this.getModels(), recovery = this.store.credentialRecovery(), requests = Object.values(this.accountRequests(s.accounts)), bridge = lastBridgeDiagnosis(), binding = lastCredentialBinding(); return { ok: true, report: { plugin: 'dsh-doubao-work', version: VERSION, provider: 'doubao', connection: 'doubao-work-session', runtime: process.version, platform: process.platform, accountCount: s.accounts.length, pausedAccountCount: requests.filter(status => status.state === 'paused').length, coolingAccountCount: requests.filter(status => Boolean(status.retryAt)).length, autoSwitch: s.autoSwitch && this.accountSwitchingSupported, accountSwitchSupported: this.accountSwitchingSupported, ...(!this.accountSwitchingSupported ? { accountSwitchUnsupportedReason: ACCOUNT_SWITCH_UNSUPPORTED_REASON } : {}), accountPoolCount: s.accountPoolIds.length, credentialSource: this.getAccount() ? 'local-session' : 'none', ...(!binding ? {} : { credentialBinding: binding }), modelCount: models.length, enabledModelCount: models.filter(m => m.enabled).length, catalogSource: [...new Set(models.map(m => m.source))], loginState: this.login.status().state, storage: process.platform === 'win32' ? 'local-owner-only-file-dpapi' : 'local-owner-only-file-aes-gcm', ...(recovery ? { credentialRecovery: recovery } : {}), ...(bridge ? { bridge: { ...bridge.state, checkedAt: new Date(bridge.at).toISOString() } } : {}), toolExecution: 'harness-declared-tools-only', preview: Boolean(this.options.preview) } }; }
    exportAccounts(id) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        const snapshot = this.store.snapshot(), accountId = id === undefined ? undefined : text(id, '账号 ID');
        const accounts = accountId === undefined ? snapshot.accounts : snapshot.accounts.filter(account => account.id === accountId);
        if (!accounts.length)
            throw new InputError(accountId === undefined ? '没有可导出的账号' : '账号不存在');
        const backup = { format: ACCOUNT_BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), accounts: accounts.map(account => ({ label: account.label, session: account.session })) };
        if (Buffer.byteLength(JSON.stringify(backup, null, 2) + '\n', 'utf8') > ACCOUNT_IMPORT_MAX_BYTES || Buffer.byteLength(JSON.stringify({ backup }), 'utf8') > ACCOUNT_IMPORT_MAX_BYTES)
            throw new HttpError(413, '账号备份超过 2 MiB 上限，请逐个导出账号。', 'BACKUP_TOO_LARGE');
        return { ok: true, backup };
    }
    async importAccounts(value) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        this.assertLoginIdle();
        const backup = validateAccountBackup(value);
        this.accountImportPending = true;
        const controller = new AbortController();
        this.accountImportController = controller;
        const browserVerification = !this.options.createClient;
        try {
            const results = new Array(backup.accounts.length), verified = new Array(backup.accounts.length);
            let cursor = 0;
            const workers = Array.from({ length: Math.min(browserVerification ? 1 : 4, backup.accounts.length) }, async () => {
                while (!this.disposed) {
                    const index = cursor++;
                    if (index >= backup.accounts.length)
                        return;
                    const entry = backup.accounts[index];
                    try {
                        const account = { id: randomUUID(), label: entry.label, session: entry.session, source: 'manual', createdAt: new Date().toISOString() };
                        // Backup files deliberately contain no trusted identity. Verify their
                        // own cookies in an owned browser; never label them as the desktop user.
                        const identity = browserVerification
                            ? await verifySessionInBrowser(entry.session, { directory: this.store.directory, signal: controller.signal })
                            : await this.client(account).getIdentity();
                        if (this.disposed)
                            return;
                        const userId = typeof identity?.userId === 'string' ? identity.userId.trim() : '';
                        if (!userId || userId.length > 200 || /[\u0000-\u001f]/.test(userId))
                            throw new HttpError(400, '无法验证该会话的稳定用户身份，请重新登录后再导出。', 'IDENTITY_UNCONFIRMED');
                        const safeIdentity = { userId };
                        if (typeof identity.nickname === 'string' && identity.nickname.trim() && identity.nickname.trim().length <= 100 && !/[\u0000-\u001f]/.test(identity.nickname))
                            safeIdentity.nickname = identity.nickname.trim();
                        if (typeof identity.avatarUrl === 'string' && identity.avatarUrl.startsWith('https://') && identity.avatarUrl.length <= 2048 && !/[\u0000-\u001f]/.test(identity.avatarUrl))
                            safeIdentity.avatarUrl = identity.avatarUrl;
                        verified[index] = { ...entry, identity: safeIdentity };
                        results[index] = { index, label: entry.label, ok: true };
                    }
                    catch (error) {
                        const safe = publicError(error);
                        results[index] = { index, label: entry.label, ok: false, error: safe.error, code: safe.code };
                    }
                }
            });
            await Promise.all(workers);
            if (this.disposed)
                throw new HttpError(409, '插件已停用，未导入账号。', 'DISPOSED');
            if (['starting', 'waiting'].includes(this.login.status().state))
                throw new HttpError(409, '登录状态已变化，未导入账号，请完成或取消登录后重试。', 'LOGIN_BUSY');
            const committed = this.store.importAccounts(verified.filter((entry) => Boolean(entry)));
            for (const id of committed.changedSessionIds) {
                this.clearProjectResolution(id);
                this.checkinPending.get(id)?.controller.abort();
                this.accountCheckPending.get(id)?.controller.abort();
            }
            for (const entry of verified) {
                if (!entry)
                    continue;
                const account = this.store.snapshot('accounts').accounts.find(account => account.identity?.userId === entry.identity.userId);
                if (account) {
                    this.bindScheduler(account);
                    resumeAccountScheduler(account.id);
                }
            }
            if (committed.added || committed.updated) {
                this.accountPool.clear();
                this.notify();
            }
            const importedIds = new Set(verified.flatMap(entry => entry ? [entry.identity.userId] : []));
            for (const account of this.store.snapshot('accounts').accounts)
                if (importedIds.has(account.identity?.userId ?? ''))
                    this.checkAddedAccount(account);
            return { ...this.state(), added: committed.added, updated: committed.updated, failed: results.filter(result => !result.ok).length, results };
        }
        finally {
            this.accountImportPending = false;
            if (this.accountImportController === controller)
                this.accountImportController = undefined;
        }
    }
    async dispose() { this.disposed = true; this.lifecycleController.abort(); for (const [id, binding] of this.schedulerBindings)
        onAccountGenerationIdle(id, binding.unsubscribe); this.schedulerBindings.clear(); this.accountImportController?.abort(); this.clearProjectResolution(); clearInterval(this.checkinTimer); for (const pending of this.checkinPending.values())
        pending.controller.abort(); for (const pending of this.accountCheckPending.values())
        pending.controller.abort(); await this.login.cancel(); }
    async refreshModels(interactive = false, signal = this.signal) {
        const account = this.requireAccount(), sequence = ++this.refreshSequence;
        const rows = await this.client(account).listModels({ prepareBridge: interactive, signal });
        signal.throwIfAborted();
        const current = this.getAccount();
        if (this.disposed || current?.id !== account.id || !this.sameSession(account))
            throw new HttpError(409, '账号已切换或会话已更新，请重新刷新当前账号的模型。', 'ACCOUNT_CHANGED');
        if (sequence < this.lastCatalogWrite)
            throw new HttpError(409, '模型配置已更新，已忽略较早的同步结果。请刷新后重试。', 'MODEL_CONFIG_CONFLICT');
        const previous = this.getModels();
        // Apply the same upstream rows to each independent set of saved preferences.
        this.store.mutate(d => {
            const enableImages = this.enableImages;
            d.models = discoveredCatalog(rows, d.models, enableImages);
            for (const [id, profile] of Object.entries(d.modelProfiles ?? {}))
                d.modelProfiles[id] = discoveredCatalog(rows, profile, enableImages);
        });
        this.lastCatalogWrite = sequence;
        const currentModels = this.getModels();
        this.record('models.discover', 'success', { category: 'model', source: interactive ? 'manual' : 'auto', ...this.accountActivity(account), detail: '已同步 ' + currentModels.length + ' 个工作模型。' });
        this.notify();
        return { ok: true, count: currentModels.length, added: currentModels.filter(model => !previous.some(old => old.id === model.id)).length };
    }
    sameSession(account) { const current = this.store.account(account.id); return Boolean(current && JSON.stringify(current.session) === JSON.stringify(account.session)); }
    reportAccountError(account, error) {
        if (this.disposed || !this.sameSession(account))
            return;
        const safe = publicError(error);
        if (safe.code !== 'SESSION_EXPIRED')
            return;
        this.store.mutate(d => { d.health[account.id] = { state: 'credentials', checkedAt: new Date().toISOString(), message: safe.error }; });
        this.accountAuthFailures.set(account.id, (this.accountAuthFailures.get(account.id) ?? 0) + 1);
    }
    async quota(account, options = {}) {
        const signal = options.signal ?? this.signal;
        const assertCurrent = () => {
            if (this.disposed)
                throw new HttpError(409, '插件已停用。', 'DISPOSED');
            signal.throwIfAborted();
            if (!this.sameSession(account))
                throw new HttpError(409, '账号已移除或会话已更新，请重试。', 'ACCOUNT_CHANGED');
        };
        assertCurrent();
        const sequence = ++this.refreshSequence;
        let quota;
        try {
            quota = await this.client(account).getQuota({ ...options, signal });
        }
        catch (error) {
            if (!signal.aborted && sequence > (this.lastQuotaWrite.get(account.id) ?? 0)) {
                try {
                    this.reportAccountError(account, error);
                }
                catch { /* Preserve the request failure. */ }
            }
            throw error;
        }
        assertCurrent();
        if (sequence < (this.lastQuotaWrite.get(account.id) ?? 0)) {
            const newer = this.store.snapshot('quota').quota[account.id];
            if (newer)
                return newer;
        }
        this.store.mutate(d => { d.quota[account.id] = quota; });
        this.lastQuotaWrite.set(account.id, sequence);
        return quota;
    }
    async currentQuota(force = false, options = {}) { const account = this.requireAccount(), cached = this.store.snapshot('quota').quota[account.id]; const age = cached ? Date.now() - Date.parse(cached.updatedAt) : NaN, fresh = age >= 0 && age < 30000; const quota = !force && fresh ? cached : await this.quota(account, options); if (this.getAccount()?.id !== account.id || !this.sameSession(account))
        throw new HttpError(409, '账号已切换或会话已更新，请刷新当前账号额度。', 'ACCOUNT_CHANGED'); return { ok: true, accountId: account.id, quota }; }
    async refreshQuotas(options = {}) {
        options.signal?.throwIfAborted();
        const accounts = this.queryAccounts();
        if (!accounts.length)
            throw new InputError('请先登录豆包账号');
        const results = new Array(accounts.length);
        let cursor = 0;
        const workers = Array.from({ length: Math.min(4, accounts.length) }, async () => {
            while (!this.disposed && !options.signal?.aborted) {
                const index = cursor++;
                if (index >= accounts.length)
                    return;
                const account = accounts[index];
                try {
                    const quota = await this.quota(account, options);
                    if (!this.sameSession(account))
                        throw new HttpError(409, '账号已移除或会话已更新，请重试。', 'ACCOUNT_CHANGED');
                    results[index] = { accountId: account.id, ok: true, quota };
                }
                catch (error) {
                    const safe = publicError(error);
                    results[index] = { accountId: account.id, ok: false, error: safe.error, code: safe.code };
                }
            }
        });
        await Promise.all(workers);
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        options.signal?.throwIfAborted();
        const succeeded = results.filter(result => result.ok).length, failed = results.length - succeeded;
        const errors = Object.fromEntries(results.flatMap(result => result.ok ? [] : [[result.accountId, result.error]]));
        const byId = new Map(accounts.map(account => [account.id, account]));
        this.recordBatch('quota.refresh', 'quota', 'manual', results.flatMap(result => {
            const account = byId.get(result.accountId);
            if (!account || !this.sameSession(account))
                return [];
            return [{ accountId: account.id, accountLabel: account.label, outcome: result.ok ? 'success' : 'error', detail: result.ok ? '工作额度已刷新。' : result.error, ...(!result.ok ? { errorCode: result.code } : {}) }];
        }));
        return { ...this.state(), succeeded, failed, results, errors };
    }
    assertCheckinSession(account) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        if (!this.sameSession(account))
            throw new HttpError(409, '账号已移除或会话已更新，请重试。', 'ACCOUNT_CHANGED');
    }
    assertAutoCheckinReady(account) {
        const pending = this.checkinPending.get(account.id);
        if (pending?.source !== 'auto')
            return;
        const state = this.store.snapshot('autoCheckin', 'checkins', 'checkinChecks');
        if (!state.autoCheckin || !autoCheckinDue(state.checkins[account.id], Date.now(), state.checkinChecks[account.id]) || this.accountImportPending || ['starting', 'waiting'].includes(this.login.status().state)) {
            pending.controller.abort(new AutoCheckinSkipped());
            pending.controller.signal.throwIfAborted();
        }
    }
    completedCheckin(id, date) {
        const state = this.store.snapshot('checkins', 'checkinChecks'), previous = state.checkins[id], observation = state.checkinChecks[id];
        if (previous?.date === date && (previous.status === 'success' || previous.status === 'already'))
            return { ...previous, status: 'already', message: '今日已签到（本机记录）。' };
        if (observation?.date === date && observation.status === 'already')
            return { date, checkedAt: observation.checkedAt, status: 'already', message: '官方活动已确认今日签到。' };
    }
    checkinPlans(accounts, autoEnabled) {
        const today = checkinDate(), now = Date.now(), snapshot = this.store.snapshot('checkins', 'checkinChecks');
        return Object.fromEntries(accounts.map(account => {
            const claim = snapshot.checkins[account.id], observation = snapshot.checkinChecks[account.id];
            let state = 'pending', retryAt;
            if ((claim?.date === today && claim.status !== 'error') || (observation?.date === today && (observation.status === 'already' || observation.status === 'unavailable')))
                state = 'done';
            else if (claim?.date === today && claim.status === 'error' && CHECKIN_REVIEW_CODES.has(claim.code ?? '')) {
                const checked = observation?.date === today && observation.status === 'pending' && Date.parse(observation.checkedAt) > Date.parse(claim.checkedAt);
                state = checked ? 'retry' : 'review';
            }
            else if (claim?.date === today && claim.status === 'error' && CHECKIN_BLOCKED_CODES.has(claim.code ?? ''))
                state = 'blocked';
            else if (claim?.date === today && claim.status === 'error' && CHECKIN_RETRY_CODES.has(claim.code ?? '')) {
                state = 'retry';
                const due = Date.parse(claim.checkedAt) + CHECKIN_RETRY_DELAY_MS;
                if (autoEnabled && (claim.attempts ?? 1) < 3 && due > now)
                    retryAt = new Date(due).toISOString();
            }
            else if (claim?.date === today && claim.status === 'error')
                state = 'blocked';
            else if (observation?.date === today && observation.status === 'error')
                state = CHECKIN_BLOCKED_CODES.has(observation.code ?? '') ? 'blocked' : 'pending';
            const message = state === 'retry' && CHECKIN_REVIEW_CODES.has(claim?.code ?? '') ? '官方页面已确认今日尚未签到，可以安全重试。' : claim?.date === today && claim.status === 'error' ? claim.message : observation?.date === today && observation.status === 'error' ? observation.message : undefined;
            return [account.id, { state, ...(retryAt ? { retryAt } : {}), ...(message ? { message } : {}) }];
        }));
    }
    assertCheckinEnabled() { if (!this.checkinEnabled)
        throw new HttpError(403, '签到功能尚未完成真实账号验证，暂时停用。', 'CHECKIN_DISABLED'); }
    async checkinAccount(account, source) {
        this.assertCheckinEnabled();
        this.assertCheckinSession(account);
        const pending = this.checkinPending.get(account.id), session = JSON.stringify(account.session), requestedDate = checkinDate();
        if (pending) {
            if (pending.session !== session || pending.controller.signal.aborted) {
                // Wait for old browser cleanup before starting a renewed or explicit retry.
                pending.controller.abort();
                try {
                    await pending.operation;
                }
                catch { /* Its caller owns the previous session's failure. */ }
                this.assertCheckinSession(account);
                if (this.checkinPending.get(account.id) === pending)
                    this.checkinPending.delete(account.id);
                return this.checkinAccount(account, source);
            }
            if (source === 'manual')
                pending.source = 'manual';
            const result = await pending.operation;
            this.assertCheckinSession(account);
            // A completed claim belongs to its submission day, even if its response
            // arrived after the next day's request. Never replay a rejected operation.
            if (result.date < requestedDate && checkinDate() === requestedDate)
                return this.checkinAccount(account, source);
            return result;
        }
        const completed = this.completedCheckin(account.id, requestedDate);
        if (completed)
            return completed;
        const controller = new AbortController(), operation = this.performCheckin(account, controller.signal);
        const entry = { session, operation, controller, source };
        this.checkinPending.set(account.id, entry);
        try {
            return await operation;
        }
        finally {
            if (this.checkinPending.get(account.id) === entry)
                this.checkinPending.delete(account.id);
        }
    }
    queueCheckinBrowser() {
        const previous = this.checkinBrowserRun;
        let release;
        this.checkinBrowserRun = new Promise(resolve => { release = resolve; });
        return { previous, release };
    }
    async performCheckin(account, signal) {
        const simulated = this.checkinClientForTests || (this.options.preview === true && typeof this.options.createClient === 'function');
        const slot = simulated ? undefined : this.queueCheckinBrowser();
        let checkin;
        try {
            if (slot)
                await slot.previous;
            signal.throwIfAborted();
            this.assertCheckinSession(account);
            this.assertAutoCheckinReady(account);
            // The preceding browser may have just confirmed today's status, or the
            // queue may have crossed midnight without any claim being submitted.
            const date = checkinDate(), completed = this.completedCheckin(account.id, date);
            if (completed)
                return completed;
            const previous = this.store.snapshot('checkins').checkins[account.id];
            if (previous?.date === date && previous.status === 'error') {
                const plan = this.checkinPlans([account], false)[account.id];
                if (plan.state === 'review')
                    throw new HttpError(409, '签到结果仍待核对。请先在豆包官方页面确认今日签到和奖励状态，本次不会再次提交。', 'CHECKIN_REVIEW_REQUIRED');
                if (plan.state !== 'retry')
                    throw new HttpError(409, '此签到错误尚不能安全重试。请先检查登录状态和签到状态，确认后再操作。', 'CHECKIN_RETRY_BLOCKED');
            }
            checkin = await this.runCheckinAttempt(account, date, signal, simulated);
        }
        finally {
            slot?.release();
        }
        // A balance refresh must not keep the next browser waiting.
        if (checkin.status !== 'unavailable') {
            try {
                await this.quota(account);
            }
            catch {
                this.assertCheckinSession(account);
                checkin.message = '今日签到已完成，积分刷新失败，请稍后刷新额度。';
                this.store.mutate(d => { d.checkins[account.id] = checkin; });
            }
        }
        this.assertCheckinSession(account);
        return checkin;
    }
    async runCheckinAttempt(account, date, signal, simulated) {
        const previous = this.store.snapshot('checkins').checkins[account.id];
        let attempts = previous?.date === date ? (previous.attempts ?? 1) + 1 : 1;
        let submitted = false;
        try {
            const onClaimSubmitted = () => {
                signal.throwIfAborted();
                this.assertCheckinSession(account);
                // Loading can cross midnight; recheck the current source just before release.
                this.assertAutoCheckinReady(account);
                const claimDate = checkinDate();
                if (claimDate !== date) {
                    date = claimDate;
                    const current = this.store.snapshot('checkins').checkins[account.id];
                    attempts = current?.date === date ? (current.attempts ?? 1) + 1 : 1;
                }
                // Persist before forwarding the claim so shutdown cannot erase an uncertain result.
                this.store.mutate(d => { d.checkins[account.id] = { date, checkedAt: new Date().toISOString(), status: 'error', code: 'CHECKIN_UNCONFIRMED', message: '签到请求即将提交，尚未确认领取及奖励结果。请先在豆包官方页面核对，勿重复提交。', attempts }; });
                submitted = true;
            };
            const result = simulated ? await this.client(account).checkin(signal) : await (this.options.checkinBrowser ?? checkinWithBrowser)({ session: account.session, expectedUserId: account.identity?.userId, directory: this.store.directory, signal, onClaimSubmitted });
            // A returned result is confirmed, even if cancellation arrived during cleanup.
            this.assertCheckinSession(account);
            const checkin = { date, checkedAt: new Date().toISOString(), status: result.status, attempts,
                message: result.message ?? (result.status === 'unavailable' ? '当前账号暂无可领取的签到活动。' : result.status === 'already' ? '今日已签到。' : '签到成功。'),
                ...(result.reward !== undefined ? { reward: result.reward } : {}) };
            // Claim confirmation and the optional balance refresh have independent outcomes.
            this.store.mutate(d => { d.checkins[account.id] = checkin; });
            return checkin;
        }
        catch (error) {
            this.assertCheckinSession(account);
            if (!submitted && signal.reason instanceof AutoCheckinSkipped)
                throw signal.reason;
            const previousReview = previous?.date === date && ['CHECKIN_UNCONFIRMED', 'CHECKIN_REWARD_FAILED'].includes(previous.code ?? '') ? previous.code : undefined;
            const needsReview = submitted || previousReview !== undefined;
            // A later transport/upstream error cannot prove a forwarded claim had no effect.
            const reviewCode = !submitted && previousReview === 'CHECKIN_REWARD_FAILED' ? 'CHECKIN_REWARD_FAILED' : 'CHECKIN_UNCONFIRMED';
            const failure = needsReview && publicError(error).code !== 'CHECKIN_REWARD_FAILED'
                ? new HttpError(502, reviewCode === 'CHECKIN_REWARD_FAILED' ? '豆包已记录今日签到，但奖励发放失败，请先在豆包官方页面核对，勿重复提交。' : '签到请求可能已提交，但尚未确认领取及奖励结果。请先在豆包官方页面核对，勿重复提交。', reviewCode) : error;
            const safe = publicError(failure);
            // A submitted claim must retain its review barrier when cancellation hides confirmation.
            if (signal.aborted && !needsReview && safe.code !== 'CHECKIN_UNCONFIRMED')
                throw failure;
            this.store.mutate(d => { d.checkins[account.id] = { date, checkedAt: new Date().toISOString(), status: 'error', message: safe.error, code: safe.code, attempts }; });
            throw failure;
        }
    }
    async checkinBatch(accounts, source) {
        const results = new Array(accounts.length);
        let cursor = 0;
        const generation = this.checkinGeneration;
        // Real claims share a service-wide browser queue, including manual requests
        // arriving during an automatic batch. Offline simulations keep bounded workers.
        const simulated = this.checkinClientForTests || (this.options.preview === true && typeof this.options.createClient === 'function');
        const concurrency = simulated ? 4 : 1;
        const workers = Array.from({ length: Math.min(concurrency, accounts.length) }, async () => {
            while (true) {
                const index = cursor++;
                if (index >= accounts.length)
                    return;
                const account = accounts[index];
                if (source === 'auto') {
                    if (this.disposed || generation !== this.checkinGeneration || !this.store.snapshot('autoCheckin').autoCheckin || this.accountImportPending || ['starting', 'waiting'].includes(this.login.status().state))
                        return;
                    const current = this.store.snapshot();
                    if (!autoCheckinDue(current.checkins[account.id], Date.now(), current.checkinChecks[account.id]))
                        continue;
                }
                if (source === 'manual') {
                    const { checkins, checkinChecks } = this.store.snapshot('checkins', 'checkinChecks');
                    const today = checkinDate(), claim = checkins[account.id], observation = checkinChecks[account.id];
                    const unavailable = [observation, claim].find(row => row?.date === today && row.status === 'unavailable');
                    if (unavailable && !this.completedCheckin(account.id, today)) {
                        results[index] = { accountId: account.id, ok: true, checkin: { date: today, checkedAt: unavailable.checkedAt, status: 'unavailable', message: unavailable.message } };
                        continue;
                    }
                }
                try {
                    results[index] = { accountId: account.id, ok: true, checkin: await this.checkinAccount(account, source) };
                }
                catch (error) {
                    if (source === 'auto' && error instanceof AutoCheckinSkipped)
                        continue;
                    const safe = publicError(error);
                    results[index] = { accountId: account.id, ok: false, error: safe.error, code: safe.code };
                }
            }
        });
        await Promise.all(workers);
        const completed = results.filter(Boolean);
        const recorded = source === 'manual' || (generation === this.checkinGeneration && this.store.snapshot('autoCheckin').autoCheckin) ? completed : completed.filter(result => result.ok || result.code === 'CHECKIN_UNCONFIRMED');
        this.recordCheckinResults(accounts, recorded, source);
        return completed;
    }
    /** Check at startup, after login/enabling and each minute; run from 09:00 Beijing time. */
    async runAutoCheckin() {
        if (this.disposed || !this.store.snapshot('autoCheckin').autoCheckin || this.accountImportPending || ['starting', 'waiting'].includes(this.login.status().state))
            return;
        if (this.autoCheckinRun)
            return this.autoCheckinRun;
        const run = async () => {
            const snapshot = this.store.snapshot(), now = Date.now();
            const accounts = snapshot.accounts.filter(account => autoCheckinDue(snapshot.checkins[account.id], now, snapshot.checkinChecks[account.id]));
            await this.checkinBatch(accounts, 'auto');
        };
        const pending = run();
        this.autoCheckinRun = pending;
        try {
            await pending;
        }
        finally {
            if (this.autoCheckinRun === pending)
                this.autoCheckinRun = undefined;
        }
    }
    async checkinAll() {
        const accounts = this.store.snapshot('accounts').accounts;
        if (!accounts.length)
            throw new InputError('请先登录豆包账号');
        const plans = this.checkinPlans(accounts, false);
        // Done rows are retained in the response summary. checkinAccount returns
        // their verified local/read-only state without submitting another claim.
        const safeAccounts = accounts.filter(account => !['review', 'blocked'].includes(plans[account.id]?.state));
        const results = await this.checkinBatch(safeAccounts, 'manual');
        const failed = results.filter(result => !result.ok).length, skipped = results.filter(result => result.ok && result.checkin.status === 'unavailable').length;
        const errors = Object.fromEntries(results.flatMap(result => result.ok ? [] : [[result.accountId, result.error]]));
        return { ...this.state(), succeeded: results.length - failed - skipped, failed, skipped, reviewCount: Object.values(plans).filter(plan => plan.state === 'review').length, blockedCount: Object.values(plans).filter(plan => plan.state === 'blocked').length, results, errors };
    }
    async refreshCheckinStatus(account, signal) {
        this.assertCheckinSession(account);
        // A read started before a submission must never clear its review barrier
        // by finishing afterwards. Serialize reads with account checks and claims.
        const slot = this.queueCheckinBrowser();
        let observation;
        try {
            await slot.previous;
            observation = await this.observeCheckin(account, signal);
            signal.throwIfAborted();
            this.assertCheckinSession(account);
            this.store.mutate(d => { d.checkinChecks[account.id] = observation; });
        }
        finally {
            slot.release();
        }
        const confirmed = observation.status === 'pending' && this.checkinPlans([account], false)[account.id]?.state === 'retry';
        this.record('checkin.status', observation.status === 'error' ? 'error' : 'success', { category: 'checkin', source: 'manual', ...this.accountActivity(account), detail: confirmed ? '官方活动页面已确认今日尚未签到。' : observation.message });
        return { ...this.state(), checkinCheck: observation, confirmedPending: confirmed };
    }
    checkAddedAccount(account) {
        this.accountCheckPending.get(account.id)?.controller.abort();
        // Login and backup import have just verified this identity; only the new
        // account's remaining read-only checks run in the background.
        void this.checkAccount(account, true, account.identity).catch(() => { });
    }
    async checkAccount(account, automatic = false, verifiedIdentity) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        if (!this.sameSession(account))
            throw new HttpError(409, '账号已移除或会话已更新，请重试。', 'ACCOUNT_CHANGED');
        const session = JSON.stringify(account.session), pending = this.accountCheckPending.get(account.id);
        if (pending?.session === session && !pending.controller.signal.aborted)
            return pending.operation;
        pending?.controller.abort();
        const snapshot = this.store.snapshot(), health = snapshot.health[account.id], age = Date.now() - Date.parse(health?.checkedAt ?? '');
        const cached = automatic && health && health.state !== 'unknown' && age >= 0 && age < ACCOUNT_CHECK_INTERVAL_MS ? health : undefined;
        const observation = snapshot.checkinChecks[account.id], claim = snapshot.checkins[account.id], today = checkinDate();
        if (cached && (observation?.date === today || (claim?.date === today && (claim.status === 'success' || claim.status === 'already'))))
            return cached;
        const controller = new AbortController(), operation = this.performAccountCheck(account, automatic, controller.signal, cached, verifiedIdentity), entry = { session, operation, controller };
        this.accountCheckPending.set(account.id, entry);
        try {
            return await operation;
        }
        finally {
            if (this.accountCheckPending.get(account.id) === entry)
                this.accountCheckPending.delete(account.id);
        }
    }
    async observeCheckin(account, signal) {
        this.assertCheckinSession(account);
        signal.throwIfAborted();
        // A query failure never changes a claim's attempts or review barrier.
        const date = checkinDate();
        try {
            const result = await (this.options.checkinStatusBrowser ?? getCheckinStatusWithBrowser)({ session: account.session, expectedUserId: account.identity?.userId, directory: this.store.directory, signal });
            this.assertCheckinSession(account);
            signal.throwIfAborted();
            return { date, checkedAt: new Date().toISOString(), status: result.status, message: result.message ?? (result.status === 'already' ? '官方活动已确认今日签到。' : result.status === 'pending' ? '今日尚未签到。' : '当前账号暂无可领取的签到活动。') };
        }
        catch (error) {
            this.assertCheckinSession(account);
            signal.throwIfAborted();
            const safe = publicError(error);
            this.reportAccountError(account, error);
            return { date, checkedAt: new Date().toISOString(), status: 'error', message: safe.error, code: safe.code };
        }
    }
    async performAccountCheck(account, automatic, signal, cached, verifiedIdentity) {
        const started = Date.now(), authFailures = this.accountAuthFailures.get(account.id);
        let health = cached, errorCode, identity = account.identity;
        const assertCurrent = () => { if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED'); if (!this.sameSession(account) || signal.aborted)
            throw new HttpError(409, '账号已移除或会话已更新，请重试。', 'ACCOUNT_CHANGED'); };
        assertCurrent();
        if (!health) {
            try {
                const profile = verifiedIdentity ?? await this.client(account).getIdentity(signal);
                assertCurrent();
                identity = readIdentity(profile, account.identity);
                health = { state: 'available', checkedAt: new Date().toISOString(), latencyMs: Math.max(0, Date.now() - started), message: '登录验证成功（只读检查）' };
                this.store.mutate(d => { const row = d.accounts.find(a => a.id === account.id); if (row)
                    row.identity = identity; });
                if (this.accountAuthFailures.get(account.id) === authFailures)
                    try {
                        await this.quota(account, { signal });
                    }
                    catch { /* Quota is independently optional. */ }
            }
            catch (error) {
                const safe = publicError(error);
                errorCode = safe.code;
                health = { state: safe.code === 'SESSION_EXPIRED' ? 'credentials' : safe.status === 429 ? 'rate_limited' : safe.code === 'TIMEOUT' ? 'network' : 'error', checkedAt: new Date().toISOString(), message: safe.error };
            }
        }
        assertCurrent();
        if (this.accountAuthFailures.get(account.id) !== authFailures) {
            const current = this.store.snapshot('health').health[account.id];
            if (current?.state === 'credentials') {
                health = current;
                errorCode = 'SESSION_EXPIRED';
            }
        }
        let observation;
        // Commit the observation before admitting the next queued claim.
        const slot = health.state === 'available' && this.accountAuthFailures.get(account.id) === authFailures ? this.queueCheckinBrowser() : undefined;
        try {
            if (slot) {
                await slot.previous;
                observation = await this.observeCheckin({ ...account, identity }, signal);
            }
            else
                observation = { date: checkinDate(), checkedAt: new Date().toISOString(), status: 'error', message: health.message ?? '请先检查账号登录状态。', code: errorCode ?? { credentials: 'SESSION_EXPIRED', rate_limited: 'RATE_LIMITED', network: 'TIMEOUT' }[health.state] ?? 'ACCOUNT_UNAVAILABLE' };
            assertCurrent();
            // A real request's newer authentication failure takes precedence over this probe.
            if (this.accountAuthFailures.get(account.id) !== authFailures) {
                const current = this.store.snapshot('health').health[account.id];
                if (current?.state === 'credentials') {
                    health = current;
                    errorCode = 'SESSION_EXPIRED';
                }
            }
            const checkedHealth = health;
            this.store.mutate(d => { d.health[account.id] = checkedHealth; d.checkinChecks[account.id] = observation; });
        }
        finally {
            slot?.release();
        }
        const failed = health.state !== 'available' || observation.status === 'error';
        this.record('connection.check', failed ? 'error' : 'success', { category: 'connection', source: automatic ? 'auto' : 'manual', ...this.accountActivity(account), detail: [health.message, observation.message].filter(Boolean).join(' · '), errorCode: health.state === 'available' ? observation.code : errorCode, outcome: health.state === 'available' && failed ? 'partial' : failed ? 'error' : 'success', durationMs: health.latencyMs });
        return health;
    }
    async dispatch(method, path, body = {}, context = {}) {
        if (this.disposed)
            throw new HttpError(409, '插件已停用。', 'DISPOSED');
        context.signal?.throwIfAborted();
        const signal = context.signal ? AbortSignal.any([context.signal, this.lifecycleController.signal]) : this.lifecycleController.signal;
        if (method === 'GET' && path === '/state')
            return this.state();
        if (method === 'GET' && path === '/diagnostics')
            return this.diagnostics();
        if (method === 'GET' && path === '/login/status')
            return { ok: true, ...this.login.status(), login: this.login.status() };
        if (method === 'GET' && path === '/quota')
            return this.currentQuota(false, { signal });
        if (method !== 'POST')
            throw new HttpError(405, '请求方法不受支持。', 'METHOD_NOT_ALLOWED');
        if (path === '/checkin')
            this.assertCheckinEnabled();
        if (path === '/checkin/all')
            this.assertCheckinEnabled();
        const value = object(body);
        if (this.switchingDesktop && ['/accounts/activate', '/accounts/remove', '/accounts/verify', '/accounts/import', '/accounts/import-file', '/login/start'].includes(path))
            throw new HttpError(409, '正在同步豆包账号，请等切换完成后再操作。', 'DESKTOP_SWITCH_BUSY');
        switch (path) {
            case '/login/start': {
                this.assertLoginIdle();
                this.pendingVerification = undefined;
                this.pendingLabel = value.label ? text(value.label, '账号名称', 80) : undefined;
                this.sessionSource = 'browser';
                const login = this.login.start();
                return { ok: true, ...login, login };
            }
            case '/login/cancel': {
                const login = await this.login.cancel();
                this.pendingVerification = undefined;
                return { ok: true, ...login, login };
            }
            case '/conversations/transfer': {
                const id = text(value.id, '确认编号', 64);
                if (typeof value.allow !== 'boolean')
                    throw new InputError('请明确选择是否允许发送会话历史');
                try {
                    this.historyTransfers.confirm(id, value.allow);
                }
                catch (error) {
                    throw new HttpError(409, error instanceof Error ? error.message : '会话历史确认已过期，请重新发起请求。', 'HISTORY_TRANSFER_EXPIRED');
                }
                return { ...this.state(), historyTransfers: this.historyTransferState() };
            }
            case '/accounts/verify': {
                this.assertLoginIdle();
                const account = this.store.account(text(value.id, '账号 ID'));
                if (!account)
                    throw new InputError('账号不存在');
                if (!account.identity?.userId)
                    throw new AuthError('所选账号缺少已验证身份，请重新登录。', 'IDENTITY_UNCONFIRMED', 409);
                this.pendingVerification = account;
                this.pendingLabel = undefined;
                this.sessionSource = account.source;
                const login = this.login.startVerification({ initialSession: account.session, expectedUserId: account.identity.userId });
                return { ok: true, ...login, login };
            }
            case '/login/confirm': {
                if (!this.pendingVerification || !this.sameSession(this.pendingVerification))
                    throw new AuthError('所选账号已移除或会话已更新，请重新打开验证页面。', 'ACCOUNT_CHANGED', 409);
                const login = this.login.confirmVerification();
                return { ok: true, ...login, login };
            }
            case '/accounts/import': {
                this.assertLoginIdle();
                this.pendingVerification = undefined;
                this.pendingLabel = value.label ? text(value.label, '账号名称', 80) : undefined;
                this.sessionSource = 'manual';
                const query = value.query === undefined ? undefined : object(value.query);
                const login = await this.login.importCookie(text(value.cookie, 'Cookie', 32768), { userAgent: text(value.userAgent, 'User-Agent', 1024), ...(value.secChUa ? { secChUa: text(value.secChUa, 'sec-ch-ua', 1024) } : {}), ...(query ? { query } : {}) });
                return { ok: true, ...login, login };
            }
            case '/accounts/export': return this.exportAccounts(value.id);
            case '/accounts/import-file': return this.importAccounts(value.backup);
            case '/accounts/save': {
                const id = text(value.id, '账号 ID');
                this.store.rename(id, value.label);
                this.record('account.rename', 'success', { category: 'account', source: 'manual', ...this.accountActivity(this.store.account(id)) });
                return { ok: true };
            }
            case '/accounts/auto-switch': {
                if (this.disposed)
                    throw new HttpError(409, '插件已停用。', 'DISPOSED');
                if (value.enabled === undefined && value.accountIds === undefined)
                    throw new InputError('请提供自动切换开关或入池账号');
                if (value.enabled !== undefined && typeof value.enabled !== 'boolean')
                    throw new InputError('账号自动切换开关必须为布尔值');
                if (value.enabled === true && !this.accountSwitchingSupported)
                    throw new HttpError(409, ACCOUNT_SWITCH_UNSUPPORTED_REASON, 'ACCOUNT_SWITCH_UNSUPPORTED');
                const snapshot = this.store.snapshot(), enabled = this.accountSwitchingSupported && (value.enabled === undefined ? snapshot.autoSwitch : value.enabled);
                if (value.accountIds !== undefined && (!Array.isArray(value.accountIds) || value.accountIds.length > 50 || value.accountIds.some(id => typeof id !== 'string' || !snapshot.accounts.some(a => a.id === id))))
                    throw new InputError('账号池包含无效或不存在的账号，请刷新后重试');
                const ids = value.accountIds === undefined ? [...snapshot.accountPoolIds] : [...new Set(value.accountIds)];
                if (enabled && !ids.length) {
                    if (value.enabled !== true || snapshot.autoSwitch)
                        throw new InputError('自动切换开启时至少保留一个入池账号');
                    const initial = snapshot.accounts.find(a => a.id === snapshot.activeAccountId) ?? snapshot.accounts[0];
                    if (!initial)
                        throw new InputError('请先添加账号，再开启自动切换');
                    ids.push(initial.id);
                }
                this.store.mutate(d => { d.autoSwitch = enabled; d.accountPoolIds = ids; });
                this.accountPool.clear();
                this.notify();
                this.record('account.switchsettings', 'success', { category: 'account', source: 'manual', detail: enabled ? '已开启自动选择，参与账号 ' + ids.length + ' 个。' : '已关闭账号自动选择。' });
                return this.state();
            }
            case '/accounts/activate': return this.activateAccount(value, signal);
            case '/accounts/remove': {
                const id = text(value.id, '账号 ID'), account = this.store.account(id);
                if (!account)
                    throw new InputError('账号不存在');
                this.store.mutate(d => {
                    d.accounts = d.accounts.filter(a => a.id !== id);
                    delete d.health[id];
                    delete d.quota[id];
                    delete d.checkins[id];
                    delete d.checkinChecks[id];
                    d.accountPoolIds = d.accountPoolIds.filter(member => member !== id);
                    if (d.modelProfiles)
                        delete d.modelProfiles[id];
                    if (!d.accountPoolIds.length)
                        d.autoSwitch = false;
                    if (d.activeAccountId === id)
                        d.activeAccountId = d.accounts[0]?.id ?? null;
                });
                retireAccountScheduler(id);
                this.clearProjectResolution(id);
                this.accountPool.clear(id);
                this.accountAuthFailures.delete(id);
                this.lastQuotaWrite.delete(id);
                this.checkinPending.get(id)?.controller.abort();
                this.accountCheckPending.get(id)?.controller.abort();
                const metadata = this.accountActivity(account);
                this.record('account.remove', 'success', { category: 'account', source: 'manual', ...metadata });
                // A late ACK can still write a cursor. Keep observing critical state until
                // the adapter releases its lease, then retire only this local binding.
                const binding = this.schedulerBindings.get(id);
                onAccountGenerationIdle(id, () => {
                    binding?.unsubscribe();
                    if (this.schedulerBindings.get(id) === binding)
                        this.schedulerBindings.delete(id);
                    try {
                        this.options.forgetAccountConversations?.(id);
                    }
                    catch {
                        this.record('account.cleanup', 'error', { category: 'account', source: 'auto', ...metadata, title: '清理本地会话绑定失败',
                            detail: '账号已移除，无法确认本机会话绑定是否已清理。请检查本机存储空间和写入权限。', errorCode: 'CONVERSATION_CLEANUP_FAILED' });
                    }
                });
                this.notify();
                return { ok: true };
            }
            case '/accounts/check': {
                if (value.automatic !== undefined && typeof value.automatic !== 'boolean')
                    throw new InputError('自动检查标记必须为布尔值');
                const automatic = value.automatic === true;
                if (value.id !== undefined) {
                    const id = text(value.id, '账号 ID'), a = this.store.account(id);
                    if (!a)
                        throw new InputError('账号不存在');
                    return { ok: true, id, health: await this.checkAccount(a, automatic), checkinCheck: this.store.snapshot('checkinChecks').checkinChecks[id] };
                }
                const accounts = this.queryAccounts();
                if (!accounts.length)
                    throw new InputError('请先登录豆包账号');
                const checks = [];
                for (const a of accounts)
                    checks.push({ id: a.id, health: await this.checkAccount(a, automatic), checkinCheck: this.store.snapshot('checkinChecks').checkinChecks[a.id] });
                return { ok: true, checks };
            }
            case '/quota/refresh': {
                const account = this.getAccount();
                try {
                    const result = await this.currentQuota(true, { prepareBridge: true, signal });
                    this.record('quota.refresh', 'success', { category: 'quota', source: 'manual', ...this.accountActivity(account) });
                    return result;
                }
                catch (error) {
                    this.recordError('quota.refresh', error, { category: 'quota', source: 'manual', ...this.accountActivity(account) });
                    throw error;
                }
            }
            case '/quotas/refresh': return this.refreshQuotas({ prepareBridge: true, signal });
            case '/checkin': {
                const account = value.id === undefined ? this.requireAccount() : this.store.account(text(value.id, '账号 ID'));
                if (!account)
                    throw new InputError('账号不存在');
                try {
                    const checkin = await this.checkinAccount(account, 'manual');
                    this.recordCheckinResults([account], [{ accountId: account.id, ok: true, checkin }], 'manual');
                    return { ...this.state(), checkin };
                }
                catch (error) {
                    const safe = publicError(error);
                    this.recordCheckinResults([account], [{ accountId: account.id, ok: false, error: safe.error, code: safe.code }], 'manual');
                    throw error;
                }
            }
            case '/checkin/status': {
                const account = this.store.account(text(value.id, '账号 ID'));
                if (!account)
                    throw new InputError('账号不存在');
                return this.refreshCheckinStatus(account, signal);
            }
            case '/checkin/all': return this.checkinAll();
            case '/checkin/settings': {
                if (typeof value.enabled !== 'boolean')
                    throw new InputError('自动签到开关必须为布尔值');
                if (this.disposed)
                    throw new HttpError(409, '插件已停用。', 'DISPOSED');
                if (value.enabled)
                    this.assertLoginIdle();
                this.store.mutate(d => { d.autoCheckin = value.enabled; });
                if (value.enabled)
                    this.startAutoCheckin();
                else {
                    clearInterval(this.checkinTimer);
                    this.checkinTimer = undefined;
                    this.checkinGeneration++;
                    for (const pending of this.checkinPending.values())
                        if (pending.source === 'auto')
                            pending.controller.abort();
                }
                this.record('checkin.settings', 'success', { category: 'checkin', source: 'manual', detail: value.enabled ? '已开启自动签到。' : '已关闭自动签到。' });
                return this.state();
            }
            case '/work-timeouts': {
                this.store.mutate(d => { d.workTimeouts = mergeWorkTimeouts(d.workTimeouts, value); });
                return this.state();
            }
            case '/models/save': {
                const models = validateModels(value.models), current = this.store.snapshot('modelRevision', 'activeAccountId');
                if (!Number.isSafeInteger(value.expectedRevision) || value.expectedRevision !== current.modelRevision)
                    throw new HttpError(409, '模型配置已更新，请加载最新配置后重新调整；当前草稿尚未保存。', 'MODEL_CONFIG_CONFLICT');
                if (value.expectedAccountId !== undefined && value.expectedAccountId !== current.activeAccountId)
                    throw new HttpError(409, '当前账号已切换，请加载该账号的模型配置后重新调整。', 'MODEL_CONFIG_CONFLICT');
                const profileId = this.getModelProfileId();
                this.store.mutate(d => { if (profileId)
                    d.modelProfiles = { ...d.modelProfiles, [profileId]: models };
                else
                    d.models = models; });
                this.lastCatalogWrite = ++this.refreshSequence;
                this.record('models.save', 'success', { category: 'model', source: 'manual', detail: '已保存模型配置，启用 ' + models.filter(model => model.enabled).length + ' 个模型。' });
                this.notify();
                return { ok: true, modelRevision: this.store.snapshot('modelRevision').modelRevision };
            }
            case '/models/discover': {
                const account = this.getAccount();
                try {
                    return await this.refreshModels(true, signal);
                }
                catch (error) {
                    this.recordError('models.discover', error, { category: 'model', source: 'manual', ...this.accountActivity(account) });
                    throw error;
                }
            }
            case '/models/test': {
                const id = text(value.id, '模型 ID', 256), models = this.getModels(), modelRevision = this.store.snapshot('modelRevision').modelRevision;
                // Legacy callers test just one model. Only versioned batches depend
                // on the full catalog, including other models' enabled flags.
                const versioned = value.expectedRevision !== undefined;
                const expectedRevision = versioned ? value.expectedRevision : modelRevision;
                if (typeof expectedRevision !== 'number' || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
                    throw new InputError('模型配置版本必须为非负整数');
                const assertRevision = (revision) => {
                    if (revision !== expectedRevision)
                        throw new HttpError(409, '模型配置已更新，请确认最新配置后重新测试。', 'MODEL_CONFIG_CONFLICT');
                };
                assertRevision(modelRevision);
                const model = models.find(m => m.id === id);
                if (!model)
                    throw new InputError('请先保存该模型配置，再测试');
                const capability = value.capability === undefined ? 'text' : value.capability;
                if (capability !== 'text' && capability !== 'image-input' && capability !== 'reasoning' && capability !== 'image-generation')
                    throw new InputError('模型测试类型无效');
                // Legacy batches have no capability field. Never upgrade a text probe to a billable image request.
                if (id === 'image-gen' && capability !== 'image-generation')
                    throw new InputError('请单独选择试生成图片。');
                if (capability === 'image-generation' && id !== 'image-gen')
                    throw new InputError('图片生成测试仅支持 Seedream 生图入口');
                if (capability === 'image-input' && (id === 'image-gen' || !model.images))
                    throw new InputError('请先为支持图片输入的模型开启并保存图片输入配置');
                if (capability === 'reasoning' && !model.reasoning)
                    throw new InputError('模型目录未标记支持思考能力');
                const bound = value.accountId !== undefined || value.accountSessionVersion !== undefined;
                const expectedId = bound ? text(value.accountId, '账号 ID') : undefined;
                const expectedVersion = bound ? text(value.accountSessionVersion, '账号会话版本', 64) : undefined;
                if (bound && !this.getAccount())
                    throw new HttpError(409, '当前账号或登录会话已变化，请重新开始模型测试。', 'ACCOUNT_CHANGED');
                const account = this.requireAccount();
                const metadata = { category: 'model', source: 'manual', ...this.accountActivity(account), modelName: model.name };
                const assertCurrent = () => {
                    if (this.disposed)
                        throw new HttpError(409, '插件已停用。', 'DISPOSED');
                    if (!this.sameSession(account))
                        throw new HttpError(409, '账号已移除或会话已更新，请重新发起请求。', 'ACCOUNT_CHANGED');
                    if (this.getAccount()?.id !== account.id || (bound && (account.id !== expectedId || accountSessionVersion(account) !== expectedVersion)))
                        throw new HttpError(409, '当前账号或登录会话已变化，请重新开始模型测试。', 'ACCOUNT_CHANGED');
                    signal.throwIfAborted();
                    const currentRevision = this.store.snapshot('modelRevision').modelRevision;
                    if (currentRevision === modelRevision)
                        return;
                    if (!versioned && isDeepStrictEqual(this.getModels().find(row => row.id === id), model))
                        return;
                    assertRevision(currentRevision);
                };
                assertCurrent();
                let release;
                try {
                    const lease = acquireAccountGeneration(account.id, signal);
                    release = typeof lease === 'function' ? lease : await lease;
                    assertCurrent();
                    const result = await this.client(account).testModel(model, signal, capability);
                    assertCurrent();
                    const images = capability === 'image-generation' ? modelTestImages(result.images) : undefined;
                    if (images && !images.length)
                        throw new DoubaoError('生图测试未返回有效图片。', 'IMAGE_OUTPUT_UNCONFIRMED', 502);
                    const reasoningVisible = result.reasoningVisible === true;
                    const capabilityDetails = {
                        text: '文本对话请求通过', 'image-input': '图片输入识别通过', 'image-generation': '生图测试通过',
                        reasoning: reasoningVisible ? '思考请求完成，已收到可见思考内容' : '思考请求完成，未收到可见思考内容',
                    };
                    this.record('models.test', 'success', { ...metadata, detail: capabilityDetails[capability], durationMs: result.latencyMs });
                    return { ok: true, latencyMs: result.latencyMs, capability, accountId: account.id, accountSessionVersion: accountSessionVersion(account),
                        ...(capability === 'reasoning' ? { reasoningVisible } : {}), ...(images ? { images } : {}) };
                }
                catch (error) {
                    assertCurrent();
                    try {
                        this.reportAccountError(account, error);
                    }
                    catch { /* Status persistence must preserve the original model error. */ }
                    this.recordError('models.test', error, { ...metadata, followup: 'model' });
                    throw error;
                }
                finally {
                    release?.();
                }
            }
            case '/activities/clear': {
                this.store.mutate(d => { d.activities = []; });
                return { ok: true };
            }
            default: throw new HttpError(404, '接口不存在。', 'NOT_FOUND');
        }
    }
}
//# sourceMappingURL=service.js.map