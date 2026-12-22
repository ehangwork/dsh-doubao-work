import { randomUUID } from 'node:crypto'
import type { WorkConfirmationDecision, WorkConfirmationPrompt } from './doubao/client.js'

const CONFIRMATION_TIMEOUT_MS = 10 * 60_000
const MAX_FIELD = 4_000

export interface PendingConfirmation {
  id: string
  sessionId: string
  /** Present only for the risk-control waiting card. */
  kind?: 'verification'
  label: string
  title: string
  detail?: string
  environment?: string
  allowLabel: string
  denyLabel: string
  createdAt: string
  expiresAt: string
}

interface PendingEntry extends PendingConfirmation {
  finish: (decision: WorkConfirmationDecision) => void
}

function bounded(value: unknown, fallback: string, max = MAX_FIELD): string {
  const text = typeof value === 'string' ? value.trim().slice(0, max) : ''
  return text || fallback
}

/**
 * Host-side waiting room for one explicit confirmation decision. The Web
 * client polls the session-scoped pending view and answers through the
 * authenticated panel route; nothing here ever selects a default decision.
 */
export class ConfirmationBroker {
  private readonly pending = new Map<string, PendingEntry>()

  ask(request: WorkConfirmationPrompt, signal?: AbortSignal, timeoutMs = CONFIRMATION_TIMEOUT_MS): Promise<WorkConfirmationDecision> {
    const sessionId = request.sessionId
    if (!sessionId || signal?.aborted) return Promise.resolve('unavailable')
    const waitMs = Number.isFinite(timeoutMs) ? Math.min(Math.max(1_000, Math.trunc(timeoutMs)), 60 * 60_000) : CONFIRMATION_TIMEOUT_MS
    const id = randomUUID()
    return new Promise(resolve => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const cleanup = (): void => {
        if (timer) clearTimeout(timer)
        timer = undefined
        signal?.removeEventListener('abort', abort)
      }
      const finish = (decision: WorkConfirmationDecision): void => {
        if (settled) return
        settled = true
        cleanup()
        this.pending.delete(id)
        resolve(decision)
      }
      const abort = (): void => finish('unavailable')
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) { finish('unavailable'); return }
      const createdAt = Date.now()
      timer = setTimeout(() => finish('unavailable'), waitMs)
      timer.unref?.()
      this.pending.set(id, {
        id,
        sessionId,
        ...(request.kind === 'verification' ? { kind: 'verification' as const } : {}),
        label: bounded(request.label, '确认操作或授权', 120),
        title: bounded(request.title, '豆包请求你确认操作或授权'),
        ...(request.detail ? { detail: bounded(request.detail, '', MAX_FIELD) } : {}),
        ...(request.environment ? { environment: bounded(request.environment, '', 300) } : {}),
        allowLabel: bounded(request.allowLabel, '允许本次', 80),
        denyLabel: bounded(request.denyLabel, '拒绝', 80),
        createdAt: new Date(createdAt).toISOString(),
        expiresAt: new Date(createdAt + waitMs).toISOString(),
        finish,
      })
    })
  }

  list(sessionId: string | undefined): PendingConfirmation[] {
    if (!sessionId) return []
    return [...this.pending.values()]
      .filter(entry => entry.sessionId === sessionId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(({ finish: _finish, ...view }) => view)
  }

  answer(id: string, decision: 'allow' | 'reject'): boolean {
    if (decision !== 'allow' && decision !== 'reject') return false
    const entry = this.pending.get(id)
    if (!entry) return false
    entry.finish(decision)
    return true
  }

  dispose(): void {
    for (const entry of [...this.pending.values()]) entry.finish('unavailable')
  }
}
