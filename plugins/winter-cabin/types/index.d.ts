/** One board on the right: a big value and a small label under it. */
export type Plank = { value: string; label: string }

/** What the signs in the scene say, already formatted. */
export type Board = {
  /** Context window fill, such as "91%". */
  context: string
  /** Minutes left on the prompt cache, such as "60m", or "cold". */
  cache: string
  /** Whether the candle is still burning (the cache is warm). */
  isCacheWarm: boolean
  /** Plan usage, 1 to 3 boards: the first is the big one. */
  usage: Plank[]
}

/** When the main conversation last sent a request, and how long its cache lives. */
export type CacheMark = { at: number; ttlMs: number }

/** Extra usage (spend) as the app's usage card has it. */
export type ExtraUsage = { spent: string; limit: string; currency: string; percentUsed: number }

/** The plan figures the app reports that the engine's own reading lacks. */
export type PlanReading = { extra: ExtraUsage | null }

/** What a session last showed, kept in the store so a restart starts from it. */
export type SessionMemo = { cache: CacheMark | null; context: number | null; seenAt: number }

declare module 'claude-code' {
  interface PluginState {
    'winter-cabin': {
      board: Shaped<Board>
      cache: Shaped<CacheMark | null>
      plan: Shaped<PlanReading | null>
      /** Last context fill this session showed, for a restart before its first reply. */
      context: Shaped<number | null>
      /** Set once every try at the app's usage figures has failed. */
      isPlanLost: Shaped<boolean>
    }
  }
}
