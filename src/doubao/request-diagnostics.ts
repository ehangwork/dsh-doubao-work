import type { RequestSchedulerKind } from './request-scheduler.js'

export type RequestTransportKind = 'direct' | 'bridge' | 'fixture' | 'unknown'
export type RequestDiagnosticEvent = 'sent' | 'cooldown' | 'risk'

export interface RequestDiagnosticEntry {
  /** Epoch milliseconds; display only, never used for scheduling. */
  at: number
  kind: RequestSchedulerKind
  transport: RequestTransportKind
  /** Milliseconds since this account's previous sent request; null when unknown or none. */
  gapMs: number | null
  event: RequestDiagnosticEvent
  /** Fixed local/upstream code or a local reason; never prompt text or credentials. */
  detail?: string
  retryAfterMs?: number
}

export interface RequestDiagnosticInput {
  kind: RequestSchedulerKind
  transport: RequestTransportKind
  event: RequestDiagnosticEvent
  detail?: string
  retryAfterMs?: number
}

const MAX_ENTRIES_PER_ACCOUNT = 100
const histories = new Map<string, RequestDiagnosticEntry[]>()
const lastSentAt = new Map<string, number>()

/**
 * Bounded, per-account operational trace for tuning local burst protection.
 * It stores only the request kind, transport, interval and fixed codes/reasons.
 */
export function recordRequestDiagnostic(accountId: string | undefined, input: RequestDiagnosticInput, now = Date.now()): void {
  const key = accountId ?? 'default'
  const last = lastSentAt.get(key)
  const gapMs = last === undefined ? null : Math.max(0, now - last)
  if (input.event === 'sent') lastSentAt.set(key, now)
  const entry: RequestDiagnosticEntry = { at: now, kind: input.kind, transport: input.transport, gapMs, event: input.event }
  if (input.detail !== undefined) entry.detail = input.detail.slice(0, 160)
  if (input.retryAfterMs !== undefined) entry.retryAfterMs = Math.max(0, Math.ceil(input.retryAfterMs))
  const list = histories.get(key) ?? []
  list.push(entry)
  if (list.length > MAX_ENTRIES_PER_ACCOUNT) list.splice(0, list.length - MAX_ENTRIES_PER_ACCOUNT)
  histories.set(key, list)
}

/** Newest first; returns copies so callers cannot mutate the recorded history. */
export function recentRequestDiagnostics(accountId: string | undefined, limit = 20): RequestDiagnosticEntry[] {
  const size = Math.max(0, Math.min(MAX_ENTRIES_PER_ACCOUNT, Math.trunc(limit)))
  if (size === 0) return []
  const list = histories.get(accountId ?? 'default') ?? []
  return list.slice(-size).reverse().map(entry => ({ ...entry }))
}

export function resetRequestDiagnostics(accountId?: string): void {
  if (accountId === undefined) { histories.clear(); lastSentAt.clear(); return }
  histories.delete(accountId)
  lastSentAt.delete(accountId)
}
