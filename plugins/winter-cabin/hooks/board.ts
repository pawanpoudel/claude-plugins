import type { SessionContextUsage, SessionRateLimit } from 'claude-code'

import type { Board, CacheMark, ExtraUsage, Plank, PlanReading } from '../types'

export const EMPTY_BOARD: Board = {
  context: '–',
  cache: '–',
  isCacheWarm: true,
  usage: [{ value: '–', label: 'usage' }],
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

/** "40m", "3h", "4d": coarse, so the sign changes rarely. */
export function untilText(ms: number): string {
  if (ms <= MINUTE) {
    return 'now'
  }
  if (ms < 90 * MINUTE) {
    return `${Math.round(ms / MINUTE)}m`
  }
  if (ms < 36 * HOUR) {
    return `${Math.round(ms / HOUR)}h`
  }

  return `${Math.round(ms / (24 * HOUR))}d`
}

/** "$12.50" for USD, "12.50 EUR" otherwise; a whole amount drops its cents. */
export function money(amount: string, currency: string, isShort = false): string {
  const value = Number(amount)
  const text = Number.isFinite(value)
    ? isShort && Number.isInteger(value)
      ? String(value)
      : value.toFixed(2)
    : amount

  return currency === 'USD' ? `$${text}` : `${text} ${currency}`
}

function windowPlank(
  limits: readonly SessionRateLimit[],
  kind: string,
  name: string,
  now: number,
): Plank | null {
  const limit = limits.find(one => one.kind === kind)

  if (limit === undefined) {
    return null
  }
  const value = `${Math.round(limit.percentUsed)}%`
  const resetsAt = limit.resetsAt === undefined ? Number.NaN : Date.parse(limit.resetsAt)

  if (Number.isNaN(resetsAt)) {
    return { value, label: name }
  }

  return { value, label: `${name} · resets ${untilText(resetsAt - now)}` }
}

/** The usage boards: plan windows first (Pro, Max, Team), then extra usage (Enterprise). */
export function usagePlanks(
  limits: readonly SessionRateLimit[],
  extra: ExtraUsage | null,
  now: number,
): Plank[] {
  const planks: Plank[] = []

  for (const plank of [
    windowPlank(limits, 'five_hour', 'session', now),
    windowPlank(limits, 'seven_day', 'week', now),
  ]) {
    if (plank !== null) {
      planks.push(plank)
    }
  }

  if (extra !== null) {
    const limit = money(extra.limit, extra.currency, true)

    if (planks.length === 0) {
      planks.push({ value: money(extra.spent, extra.currency), label: 'spent this month' })
      planks.push({ value: `${Math.round(extra.percentUsed)}%`, label: `of ${limit} limit` })
    } else {
      planks.push({ value: money(extra.spent, extra.currency), label: `extra · of ${limit}` })
    }
  }

  return planks.length === 0 ? [{ value: '–', label: 'usage' }] : planks.slice(0, 3)
}

/**
 * Reads the plan part of the app's `get_usage` answer, which carries what
 * the usage card shows. Anything it can't read is left out, never guessed.
 */
export function readPlan(text: string): PlanReading | null {
  let parsed: unknown

  try {
    parsed = JSON.parse(text)
  } catch {
    return null
  }
  const plan = (parsed as { plan?: { status?: unknown; extraUsage?: Record<string, unknown> } }).plan

  if (plan === undefined || plan.status !== 'ok') {
    return null
  }
  const extra = plan.extraUsage

  if (
    extra === undefined ||
    extra.enabled !== true ||
    typeof extra.spent !== 'string' ||
    typeof extra.monthlyLimit !== 'string' ||
    typeof extra.percentUsed !== 'number'
  ) {
    return { extra: null }
  }

  return {
    extra: {
      spent: extra.spent,
      limit: extra.monthlyLimit,
      currency: typeof extra.currency === 'string' ? extra.currency : 'USD',
      percentUsed: extra.percentUsed,
    },
  }
}

/** The signs' words from figures already at hand; nothing here calls the model. */
export function makeBoard(
  context: SessionContextUsage,
  rateLimits: readonly SessionRateLimit[],
  cache: CacheMark | null,
  plan: PlanReading | null,
  now: number,
): Board {
  let cacheText = '–'
  let isCacheWarm = true

  if (cache !== null) {
    const left = cache.at + cache.ttlMs - now
    isCacheWarm = left > 0
    cacheText = isCacheWarm ? `${Math.ceil(left / MINUTE)}m` : 'cold'
  }

  return {
    context: context.percent === undefined ? '–' : `${Math.round(context.percent)}%`,
    cache: cacheText,
    isCacheWarm,
    usage: usagePlanks(rateLimits, plan?.extra ?? null, now),
  }
}

export function isSameBoard(a: Board, b: Board): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
