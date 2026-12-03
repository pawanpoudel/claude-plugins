import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, SessionContextUsage, SessionRateLimit, ThemeSetArgs, TurnUsage } from 'claude-code'

import type { CacheMark } from '../types'
import { EMPTY_BOARD, isSameBoard, makeBoard, readPlan } from './board'
import { makeColors } from './make-colors.js'
import { buildScene, describeScene } from './scene'

const SCENE = 'winter-cabin'
const HOUR = 3_600_000
/** The desktop app's own usage tool: the figures its Settings → Usage card shows. */
const USAGE_TOOL = 'mcp__ccd_session_mgmt__get_usage'
/** Spend moves only with use, so ask the app for it at most this often. */
const PLAN_EVERY = 3 * 60_000
/** Status line colors, mid-tones that read on light and dark terminals alike. */
const FROST = '#5b9bd5'
const ROBIN = '#d2553f'
const CANDLE = '#e0a030'

const board = atom({ plugin: 'winter-cabin', key: 'board' } as const, EMPTY_BOARD, { shape: 'board-2' })
const cache = atom({ plugin: 'winter-cabin', key: 'cache' } as const, null, { shape: 'cache-1' })
const plan = atom({ plugin: 'winter-cabin', key: 'plan' } as const, null, { shape: 'plan-1' })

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
    const next = makeBoard(usage.context, usage.rateLimits, await read($, cache), await read($, plan), now)

    if (!isSameBoard(await read($, board), next)) {
      await update($, board, () => next)
    }
  } catch (error) {
    // The signs keep what they said; the scene itself never depends on this.
    $.ui.log(`winter-cabin: could not read usage: ${String(error)}`)
  }
}

/**
 * Asks the desktop app for the plan figures its usage card shows (on an
 * Enterprise plan, the month's extra-usage spend). This is the app's own
 * read-only tool called directly: no model request, so no tokens.
 */
let lastPlanAt = 0

async function fetchPlan($: EngineInterface, isForced = false): Promise<void> {
  try {
    const now = await $.clock.now()

    if (!isForced && now - lastPlanAt < PLAN_EVERY) {
      return
    }
    lastPlanAt = now
    const answer = await $.tool.call({ tool: USAGE_TOOL })

    if (answer.deny !== undefined || answer.isError === true) {
      return
    }
    const reading = readPlan(answer.text ?? '')

    // "unavailable" or unreadable keeps the last good reading.
    if (reading !== null) {
      await update($, plan, () => reading)
      await refresh($)
    }
  } catch {
    // Outside the desktop app the tool isn't there; the plan windows still show.
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const unpainted = problems.find(line => line.startsWith("Desktop won't paint"))

    if (unpainted !== undefined) {
      $.ui.toast(unpainted)
    }
    const set = await $.theme.set(LOOK)

    if (!set.isDrawn) {
      $.ui.log(`winter-cabin: ${set.reason}`)
    }
    void refresh($)
    void fetchPlan($, true)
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
