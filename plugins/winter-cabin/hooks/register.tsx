import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextUsage, SessionRateLimit, ThemeSetArgs, TurnUsage } from 'claude-code'

import type { CacheMark, SessionMemo } from '../types'
import { asPlanReading, asSessionMemo, EMPTY_BOARD, isSameBoard, makeBoard, readPlan } from './board'
import { makeColors } from './make-colors.js'
import { buildScene, describeScene } from './scene'

const SCENE = 'winter-cabin'
const HOUR = 3_600_000
/** The desktop app's own usage tool: the figures its Settings → Usage card shows. */
const USAGE_SERVER = 'ccd_session_mgmt'
const USAGE_TOOL = 'get_usage'
/** Spend moves only with use, so ask the app for it at most this often. */
const PLAN_EVERY = 3 * 60_000
/** The app's tools can join a session a little after it starts, so a failed first look is tried again. */
const PLAN_RETRIES = [5_000, 15_000, 45_000, 120_000]
/** A session not opened for this long is forgotten. */
const MEMO_KEEP = 14 * 24 * HOUR
/** Store keys: the last good plan reading, and each session's memo. */
const PLAN_KEY = 'plan'
const MEMO_PREFIX = 'session:'
/** Status line colors, mid-tones that read on light and dark terminals alike. */
const FROST = '#5b9bd5'
const ROBIN = '#d2553f'
const CANDLE = '#e0a030'

const board = atom({ plugin: 'winter-cabin', key: 'board' } as const, EMPTY_BOARD, { shape: 'board-2' })
const cache = atom({ plugin: 'winter-cabin', key: 'cache' } as const, null, { shape: 'cache-1' })
const plan = atom({ plugin: 'winter-cabin', key: 'plan' } as const, null, { shape: 'plan-1' })
const lastContext = atom({ plugin: 'winter-cabin', key: 'context' } as const, null, { shape: 'context-1' })
const isPlanLost = atom({ plugin: 'winter-cabin', key: 'isPlanLost' } as const, false, { shape: 'lost-1' })

// Frosty paper by day, a deep navy night after dark. The app picks the half
// that matches its own mode, which follows the Mac's Light / Dark / Auto setting.
const { theme, problems } = makeColors({
  label: 'Winter cabin',
  roles: { accent: '#8fb4ff', danger: '#ff6b6b', success: '#6fcf8e', warning: '#ffc857', pro: '#c39bff' },
  light: {
    roles: { accent: '#2c5db0', danger: '#c0392b', success: '#2f7d4f', warning: '#a86a12', pro: '#6e4bb0' },
    gray: {
      anchors: {
        'surface-0': '#e4eaf5',
        'surface-1': '#edf1f9',
        'surface-2': '#f6f8fc',
        'surface-3': '#f6f8fc',
        'text-primary': '#141a30',
        'text-secondary': '#374163',
        'text-muted': '#525c7c',
      },
    },
  },
  dark: {
    gray: {
      anchors: {
        'surface-0': '#0e1430',
        'surface-1': '#141b3c',
        'surface-2': '#192146',
        'surface-3': '#1d264d',
        'text-primary': '#eef2ff',
        'text-secondary': '#c6cce8',
        'text-muted': '#a0a8cc',
      },
    },
  },
})

const LOOK: ThemeSetArgs = {
  colors: theme,
  // No tint: the panels take the palette's own color, so they follow the mode.
  backdrop: { scene: SCENE, glass: { blur: 20, opacity: 0.62 } },
}

/** How long the cache a request wrote lives, from the lifetimes its usage names. */
function ttlOf(usage: TurnUsage | null, previous: number): number {
  if (usage === null) {
    return previous
  }
  if ((usage.ephemeral_1h_input_tokens ?? 0) > 0) {
    return HOUR
  }
  if ((usage.ephemeral_5m_input_tokens ?? 0) > 0) {
    return 5 * 60_000
  }

  return previous
}

/**
 * Rewrites the signs when what they say changed. It reads only figures the
 * engine already holds (`$.session.usage()` with no breakdown is free), so it
 * sends nothing to the model and spends no tokens.
 */
async function refresh(
  $: EngineInterface,
  measured?: { context: SessionContextUsage; rateLimits: SessionRateLimit[] },
): Promise<void> {
  try {
    const usage = measured ?? (await $.session.usage())
    const now = await $.clock.now()
    const live = usage.context.percent

    if (live !== undefined && Math.round(live) !== (await read($, lastContext))) {
      const percent = Math.round(live)
      await update($, lastContext, () => percent)
      void remember($, { context: percent })
    }
    const next = makeBoard(usage.context, usage.rateLimits, await read($, cache), await read($, plan), now, {
      lastContext: await read($, lastContext),
      isPlanLost: await read($, isPlanLost),
    })

    if (!isSameBoard(await read($, board), next)) {
      await update($, board, () => next)
    }
  } catch (error) {
    // The signs keep what they said; the scene itself never depends on this.
    $.ui.log(`winter-cabin: could not read usage: ${String(error)}`, { to: 'debug' })
  }
}

/** Saves what this session shows, so the signs start from it after the app restarts. */
async function remember($: EngineInterface, change: Partial<Omit<SessionMemo, 'seenAt'>>): Promise<void> {
  try {
    const key = MEMO_PREFIX + (await $.session.id())
    const was = asSessionMemo(await $.store.get(key)) ?? { cache: null, context: null, seenAt: 0 }
    await $.store.set(key, { ...was, ...change, seenAt: await $.clock.now() })
  } catch (error) {
    $.ui.log(`winter-cabin: could not save the signs: ${String(error)}`, { to: 'debug' })
  }
}

/** Puts back what this session last showed, and the last plan figures any session read. */
async function restore($: EngineInterface): Promise<void> {
  try {
    const now = await $.clock.now()
    const id = await $.session.id()

    for (const key of await $.store.keys()) {
      if (!key.startsWith(MEMO_PREFIX) || key === MEMO_PREFIX + id) {
        continue
      }
      const memo = asSessionMemo(await $.store.get(key))

      if (memo === null || now - memo.seenAt > MEMO_KEEP) {
        await $.store.delete(key)
      }
    }
    const memo = asSessionMemo(await $.store.get(MEMO_PREFIX + id))

    if (memo !== null) {
      if (memo.cache !== null && (await read($, cache)) === null) {
        const mark = memo.cache
        await update($, cache, () => mark)
      }
      if (memo.context !== null && (await read($, lastContext)) === null) {
        const percent = memo.context
        await update($, lastContext, () => percent)
      }
    }
    const saved = asPlanReading(await $.store.get(PLAN_KEY))

    if (saved !== null && (await read($, plan)) === null) {
      await update($, plan, () => saved)
    }
  } catch (error) {
    $.ui.log(`winter-cabin: could not read the saved signs: ${String(error)}`, { to: 'debug' })
  }
}

/**
 * Asks the desktop app for the figures its usage card shows. It goes straight
 * to the app's own usage server; the same tool through the tool call is the
 * fallback. Neither sends a model request, so neither costs tokens.
 */
async function askApp($: EngineInterface): Promise<{ text: string } | { problem: string }> {
  let problem: string

  try {
    const result = await $.mcp.call(USAGE_SERVER, USAGE_TOOL, {})
    const text = result.content.map(block => (block.type === 'text' ? (block.text ?? '') : '')).join('')

    if (!result.isError && text !== '') {
      return { text }
    }
    problem = `the usage server answered an error (${text.slice(0, 160)})`
  } catch (error) {
    problem = `the usage server didn't answer (${String(error)})`
  }
  try {
    const answer = await $.tool.call({ tool: `mcp__${USAGE_SERVER}__${USAGE_TOOL}` })

    if (answer.deny !== undefined) {
      return { problem: `${problem}; the tool call was refused (${answer.deny})` }
    }
    if (answer.isError === true || (answer.text ?? '') === '') {
      return { problem: `${problem}; the tool call answered an error` }
    }

    return { text: answer.text ?? '' }
  } catch (error) {
    return { problem: `${problem}; the tool call failed (${String(error)})` }
  }
}

let lastPlanAt = 0
let lastProblem = ''
let isAsking = false

/**
 * Reads the plan figures (on an Enterprise plan, the month's extra-usage
 * spend) at most every few minutes; true once the app answered with them.
 */
async function fetchPlan($: EngineInterface, isForced = false): Promise<boolean> {
  if (isAsking) {
    return false
  }
  isAsking = true

  try {
    const now = await $.clock.now()

    if (!isForced && now - lastPlanAt < PLAN_EVERY) {
      return true
    }
    const answer = await askApp($)

    if ('problem' in answer) {
      lastProblem = answer.problem
      return false
    }
    const reading = readPlan(answer.text)

    // "unavailable" (the app hasn't fetched them yet) or unreadable: keep the last good reading.
    if (reading === null) {
      lastProblem = "the app's answer held no plan figures yet"
      return false
    }
    lastPlanAt = now
    await update($, plan, () => reading)

    if (await read($, isPlanLost)) {
      await update($, isPlanLost, () => false)
    }
    await refresh($)
    // Kept for the next start, so the sign isn't empty while the app's tools join.
    void $.store.set(PLAN_KEY, reading).catch((error: unknown) => {
      $.ui.log(`winter-cabin: could not save the plan figures: ${String(error)}`, { to: 'debug' })
    })

    return true
  } catch (error) {
    lastProblem = String(error)
    return false
  } finally {
    isAsking = false
  }
}

/** The session's first look at the plan figures, tried again a few times while the app's tools join. */
async function firstLook($: EngineInterface, isDesktop: boolean, attempt = 0): Promise<void> {
  if (await fetchPlan($, true)) {
    return
  }
  const wait = PLAN_RETRIES[attempt]

  if (wait !== undefined) {
    $.clock.after(wait, () => {
      void firstLook($, isDesktop, attempt + 1)
    })
    return
  }
  const hasSaved = (await read($, plan)) !== null

  if (!hasSaved) {
    await update($, isPlanLost, () => true)
    await refresh($)
  }
  // Said once, in the transcript only where the app should have answered and the sign is
  // left empty (a terminal has no such app); no model reads it.
  $.ui.log(`winter-cabin: couldn't read plan usage from the app: ${lastProblem}. It tries again after each reply.`, {
    to: isDesktop && !hasSaved ? 'transcript' : 'debug',
  })
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(LOOK)

    if (!set.isDrawn) {
      $.ui.log(`winter-cabin: ${set.reason}`, { to: 'debug' })
    }
    // What the signs said before a restart, then fresh figures as they come.
    const isDesktop = e.surface === 'desktop' || e.surface === 'mobile'
    void restore($).then(async () => {
      await refresh($)
      await firstLook($, isDesktop)
    })
    // The candle and reset times count down by the minute.
    $.clock.every(30_000, () => {
      void refresh($)
    })
    // Spend can also move from other sessions, so look again now and then.
    $.clock.every(10 * 60_000, () => {
      void fetchPlan($)
    })

    return next(e)
  })

  // A finished reply is when spend moves: read it again, at most every few minutes.
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)

    if (e.agentId === undefined) {
      void fetchPlan($)
    }

    return done
  })

  // Plan usage and context fill, pushed by the engine whenever they move.
  on('session.measure', async ($, e, next) => {
    await refresh($, e)

    return next(e)
  })

  // The main conversation's cache lives from each request it sends.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId !== undefined) {
      return yield* next(e)
    }
    const at = await $.clock.now()
    const response = yield* next(e)

    if (response.usage !== null) {
      const previous = await read($, cache)
      const mark: CacheMark = { at, ttlMs: ttlOf(response.usage, previous?.ttlMs ?? HOUR) }
      await update($, cache, () => mark)
      void remember($, { cache: mark })
      void refresh($)
    }

    return response
  })

  // The terminal draws no theme, so the signs' readings go under the prompt instead.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    if (e.surface !== 'terminal' || e.props.maxRows < 1) {
      return next(e)
    }
    const { Box, Text } = $.ui.resolve(e)
    const signs = await read($, board)
    const line = (
      <Text wrap="truncate-end">
        <Text color={FROST}>❄ </Text>
        <Text color={ROBIN}>context </Text>
        <Text weight="bold">{signs.context}</Text>
        <Text dimColor> · </Text>
        <Text color={signs.isCacheWarm ? CANDLE : FROST}>cache </Text>
        <Text weight="bold">{signs.cache}</Text>
        {signs.usage.map(plank => (
          <Text key={plank.label}>
            <Text dimColor> · </Text>
            <Text color={FROST}>{plank.label.split(' · ')[0]} </Text>
            <Text weight="bold">{plank.value}</Text>
            {plank.label.includes(' · ') ? <Text dimColor>{` (${plank.label.split(' · ')[1]})`}</Text> : null}
          </Text>
        ))}
      </Text>
    )

    if (e.props.text === null || e.props.maxRows < 2) {
      return line
    }

    return (
      <Box flexDirection="column">
        {line}
        {await next(e)}
      </Box>
    )
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.scene !== SCENE) {
      return next(e)
    }
    const { Svg } = $.ui.resolve(e)
    const signs = await read($, board)

    return <Svg source={buildScene(signs)} alt={describeScene(signs)} isInteractive />
  })
}
