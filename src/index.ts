import z from '@deepseek-ai/schemastery'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { createDoubaoAdapter, type AdapterDeps } from './adapter.js'
import { ConfirmationBroker } from './confirmations.js'
import { DockService } from './service.js'
import { handlePanelHttp, PANEL_PREFIX, PANEL_ROUTES } from './panel-http.js'
import { FileConversationStore } from './conversations.js'
import { requiresSubscription } from './model-access.js'

export const name = 'dsh-doubao-work'
export const inject = ['llm']

interface WorkspaceRegistryLike { resolveBySession?(sessionId: string): { id?: unknown; title?: unknown } | undefined }

/**
 * Slimmed fork of dsh-doubao-dock@0.11.0.
 *
 * Only the Doubao Work model provider and a slim Web settings/status panel
 * survive here. There is no browser login or account pool. Sign-in state
 * comes from the already logged-in Doubao desktop client, read from disk
 * cookies (direct) or its DevTools bridge. The panel exposes single-account
 * quota and daily check-in.
 */
export const Config = z.object({
  enabled: z.boolean().default(true).description('启用豆包工作模型桥接'),
  autoRestartRunning: z.boolean().default(true).description('豆包客户端已运行但未开启调试端口时自动退出并带调试端口重启（会关闭豆包现有窗口，请先保存未完成内容）'),
  enableImages: z.boolean().default(true).description('为工作模型开启图片输入（豆包目录不返回模态标记，默认开启；个别模型不支持时请关闭）'),
  transport: z.union(['auto', 'direct', 'bridge']).default('auto').description('auto：优先用磁盘 Cookie 直连，缺元数据时用客户端同步一次；direct：只用磁盘 Cookie，不启动客户端；bridge：始终经官方客户端页面签名'),
  projectId: z.string().default('').description('可选：固定绑定的豆包工作项目 ID（纯数字）；留空则不绑定，或使用 projectName 按名称查找/创建'),
  projectName: z.string().default('').description('可选：未填 projectId 时使用；配置后作为全局固定项目名（所有工作区共用），留空则按 DSH 工作区自动映射为「工作区标题-工作区ID前8位」'),
  allowedPluginTools: z.array(z.string()).default([]).description('额外开放给豆包的工具完整名称（默认隔离其他插件；仅放行本轮 Harness 已声明的同名工具，不支持通配符）'),
})

const envBoolean = (key: string, fallback: boolean): boolean => {
  const value = process.env[key]
  return value === undefined ? fallback : !/^(0|false|off|no)$/i.test(value.trim())
}
const envPort = (key: string, fallback: number): number => {
  const value = Number(process.env[key])
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : fallback
}

interface HostContext {
  fiber?: { entry?: { options?: { id?: string } } }
  llm: {
    registerAdapter(providers: string[], adapter: unknown): () => void
    registerConfigurableProviders(providers: unknown[]): () => void
    registerModelDiscovery(namespace: string, discover: () => Promise<unknown[]>): () => void
  }
  effect(callback: () => unknown, label?: string): unknown
  get(name: string): unknown
  emit(event: string, provider: string): unknown
  inject?(services: string[], callback: (ctx: WebContext) => void): unknown
}
interface HostPeer { readonly principal: { readonly kind: string }; readonly signal: AbortSignal }
interface WebContext {
  effect(callback: () => unknown, label?: string): unknown
  connection: { admit(req: IncomingMessage): { peer: HostPeer } | { rejection: 401 | 403 | 503 } }
  webServer: { register(route: { kind: 'exact'; path: string; auth: 'required'; handler: (req: IncomingMessage, res: ServerResponse, peer?: HostPeer) => void | Promise<void> }): () => void }
}
export function apply(
  ctx: HostContext,
  config: { enabled?: boolean; autoRestartRunning?: boolean; enableImages?: boolean; transport?: 'auto' | 'direct' | 'bridge'; projectId?: string; projectName?: string; allowedPluginTools?: string[] } = {},
) {
  if (config.enabled === false) return
  const conversations = new FileConversationStore()
  const confirmations = new ConfirmationBroker()
  const autoRestartRunning = config.autoRestartRunning ?? true
  const resolveWorkspace = (sessionId: string) => {
    try {
      const registry = ctx.get('workspaceRegistry') as WorkspaceRegistryLike | undefined
      const workspace = registry?.resolveBySession?.(sessionId)
      if (!workspace || workspace.id === undefined || workspace.id === null) return undefined
      return { workspaceId: String(workspace.id), ...(typeof workspace.title === 'string' ? { title: workspace.title } : {}) }
    } catch { return undefined }
  }
  const clientOptions = {
    desktopIdentity: envBoolean('DOUBAO_WORK_DESKTOP_IDENTITY', true),
    bridge: envBoolean('DOUBAO_WORK_SIGNED_BRIDGE', true),
    bridgePolicy: 'strict' as const,
    bridgePort: envPort('DOUBAO_WORK_BRIDGE_PORT', 9222),
    autoRestartRunning,
  }
  const service = new DockService({
    clientOptions,
    autoRestartRunning,
    enableImages: config.enableImages ?? true,
    transport: config.transport ?? 'auto',
    projectId: config.projectId,
    projectName: config.projectName,
    resolveWorkspace,
    persistPanelSettings: true,
    forgetAccountConversations: id => conversations.forgetAccount(id),
    onModelsUpdated: () => { ctx.emit('llm/models-updated', 'doubao') },
  })
  const adapter = createDoubaoAdapter({
    signal: service.signal,
    clientOptions,
    createClient: service.createGenerationClient,
    allowedPluginTools: config.allowedPluginTools,
    getAccount: service.getAccount,
    ensureAccount: service.ensureDesktopAccount,
    getModels: service.getModels,
    getModelProfileId: service.getModelProfileId,
    isAccountCurrent: service.isAccountCurrent,
    bindAccountPool: service.bindAccountPool,
    project: service.project,
    resolveProject: service.resolveProject,
    conversations,
    historyTransfers: service.historyTransfers,
    confirmInteraction: (confirmation, signal) => confirmations.ask(confirmation, signal),
    isVerificationPaused: account => service.isVerificationPaused(account),
    waitForVerification: async (request, signal) => {
      const decision = await confirmations.ask({
        sessionId: request.sessionId,
        kind: 'verification',
        label: '豆包安全验证',
        title: '豆包需要完成安全验证',
        detail: '豆包没有接受本轮请求的安全校验。请切到豆包官方客户端的工作页面查看；如出现安全验证，请在官方页面手动完成。完成后回到这里点击「已完成验证，继续」，系统会重新同步登录态并接着执行本轮。',
        allowLabel: '已完成验证，继续',
        denyLabel: '停止本轮',
      }, signal, 30 * 60_000)
      if (decision !== 'allow' || signal?.aborted) return { retry: false }
      try {
        const account = await service.resumeAfterVerification(request.account, signal)
        return account ? { retry: true, account } : { retry: false }
      } catch (error) {
        if (signal?.aborted) throw error
        return { retry: false }
      }
    },
    attachments: () => ctx.get('attachments') as ReturnType<NonNullable<AdapterDeps['attachments']>>,
    onError: (error, account) => {
      try { if (account) service.reportAccountError(account, error) } catch { /* Status persistence must not replace the original error. */ }
      try { service.recordRequestError(error, account) } catch { /* Never replace a generation error with a logging error. */ }
    },
  })
  const settingsNs = ctx.fiber?.entry?.options?.id || name
  ctx.effect(() => ctx.llm.registerAdapter(['doubao'], adapter), 'doubao: native adapter')
  ctx.effect(() => ctx.llm.registerConfigurableProviders([{ provider: 'doubao', displayName: '豆包工作 · 本机客户端', settingsNs, settingsPath: [], declared: false }]), 'doubao: provider directory')
  ctx.effect(() => ctx.llm.registerModelDiscovery(settingsNs, async () => {
    // Model discovery is the first host call after plugin load. Use it to pick
    // up the desktop client's current sign-in state without any browser login.
    try { await service.ensureDesktopAccount() } catch { /* 目录为空或登录失败时仍返回已有目录，错误会在实际调用时给出。 */ }
    return service.getModels().map(m => ({
      id: m.id,
      name: requiresSubscription(m) ? `${m.name}（订阅专享）` : m.name,
      contextWindow: m.contextWindow,
      maxTokens: m.maxTokens,
      inputModalities: m.images ? ['text', 'image'] : ['text'],
    }))
  }), 'doubao: model discovery')
  // Web settings panel API: status, live settings, model management, diagnostics,
  // work timeouts, single-account quota and daily check-in.
  ctx.inject?.(['webServer', 'connection'], webCtx => {
    for (const path of PANEL_ROUTES) {
      webCtx.effect(() => webCtx.webServer.register({
        kind: 'exact', path: PANEL_PREFIX + path, auth: 'required',
        handler: (req, res, peer) => {
          const admission = peer === undefined ? webCtx.connection.admit(req) : { peer }
          if ('rejection' in admission) { res.statusCode = admission.rejection; res.end(); return }
          if (admission.peer.signal.aborted) { res.statusCode = 401; res.end(); return }
          if (admission.peer.principal.kind !== 'owner') { res.statusCode = 403; res.end(); return }
          return handlePanelHttp(service, req, res, admission.peer.signal, confirmations)
        },
      }), `doubao-work: panel ${path}`)
    }
  })
  ctx.effect(() => () => confirmations.dispose(), 'doubao: pending confirmations')
  ctx.effect(() => () => service.dispose(), 'doubao: login lifecycle')
}
