import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { makeBoard, readPlan, untilText } from './board'

const BACKDROP = {
  plugin: 'winter-cabin',
  component: 'Backdrop',
  requestId: 'backdrop',
  props: { scene: 'winter-cabin', plugin: 'winter-cabin', glass: { blur: 20, opacity: 0.62 } },
} as const

// What the desktop app's usage tool answers on an Enterprise plan.
const ENTERPRISE = JSON.stringify({
  plan: {
    status: 'ok',
    plan: 'Enterprise',
    windows: [],
    extraUsage: { enabled: true, percentUsed: 6, spent: '12.50', monthlyLimit: '200.00', currency: 'USD' },
  },
  context: { status: 'ok' },
})

// The status line shows what the signs say, so the tests read the signs there.
const STATUS = {
  plugin: 'winter-cabin',
  component: 'StatusLine',
  requestId: 'status',
  surface: 'terminal',
  props: { text: null, isManaged: false, isWorking: false, maxRows: 1, columns: 200 },
} as const

/** The plugin's store in memory, open to the test. */
function memoryStore(on: On, entries: Record<string, unknown> = {}): Map<string, unknown> {
  const kept = new Map<string, unknown>(Object.entries(entries))
  on('store.get', (_, e) => ({ value: kept.get(e.key) }))
  on('store.set', (_, e) => {
    kept.set(e.key, JSON.parse(JSON.stringify(e.value)))
    return { value: undefined }
  })
  on('store.delete', (_, e) => {
    kept.delete(e.key)
    return { value: undefined }
  })
  on('store.keys', () => ({ value: [...kept.keys()] }))

  return kept
}

const ANSWER = { value: { content: [{ type: 'text', text: ENTERPRISE }], isError: false } }
const NO_ANSWER = { value: { content: [], isError: true } }

test('a subscription plan shows its session and weekly windows', async () => {
  const now = Date.parse('2026-12-01T12:00:00Z')
  const board = makeBoard(
    { tokens: 182_000, window: 200_000, percent: 91 },
    [
      { kind: 'five_hour', percentUsed: 34.4, resetsAt: '2026-12-01T14:00:00Z' },
      { kind: 'seven_day', percentUsed: 12, resetsAt: '2026-12-05T12:00:00Z' },
    ],
    { at: now - 30_000, ttlMs: 3_600_000 },
    null,
    now,
  )

  expect(board.context).toBe('91%')
  expect(board.cache).toBe('60m')
  expect(board.isCacheWarm).toBe(true)
  expect(board.usage).toEqual([
    { value: '34%', label: 'session · resets 2h' },
    { value: '12%', label: 'week · resets 4d' },
  ])
})

test('an Enterprise plan shows the month’s spend against its limit', async () => {
  const reading = readPlan(ENTERPRISE)
  const board = makeBoard({ window: 1_000_000, percent: 21 }, [], null, reading, 0)

  expect(board.usage).toEqual([
    { value: '$12.50', label: 'spent this month' },
    { value: '6%', label: 'of $200 limit' },
  ])
})

test('an unreadable or unavailable answer is ignored', async () => {
  expect(readPlan('not json')).toBe(null)
  expect(readPlan(JSON.stringify({ plan: { status: 'unavailable' } }))).toBe(null)
  expect(readPlan(JSON.stringify({ plan: { status: 'ok', windows: [] } }))).toEqual({ extra: null })
})

test('a cold cache and no plan reading', async () => {
  const board = makeBoard({ window: 200_000 }, [], { at: 0, ttlMs: 300_000 }, null, 10_000_000)

  expect(board.context).toBe('–')
  expect(board.cache).toBe('cold')
  expect(board.isCacheWarm).toBe(false)
  expect(board.usage).toEqual([{ value: '–', label: 'usage' }])
  expect(untilText(45 * 60_000)).toBe('45m')
})

test('the backdrop draws the scene with the spend on desktop and mobile', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 50_000, window: 200_000, percent: 25 }, rateLimits: [] },
  }))
  on('tool.call', () => ({ result: {}, text: ENTERPRISE }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  for (const surface of ['desktop', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BACKDROP, surface })
    const svg = await ui.find({ type: 'Svg' })

    expect(svg).toBeDefined()
    await ui.unmount()
  }
})

test('the terminal shows the readings in the status line, above a statusLine command', async ($, on) => {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: false, reason: 'the terminal draws no theme' } }))
  on('session.usage', () => ({
    value: {
      startedAt: 0,
      context: { tokens: 50_000, window: 200_000, percent: 25 },
      rateLimits: [{ kind: 'five_hour', percentUsed: 34, resetsAt: '2099-01-01T00:00:00Z' }],
    },
  }))
  on('tool.call', () => ({ deny: 'not here' }))
  on('mcp.call', () => NO_ANSWER)
  on('session.id', () => ({ value: 's1' }))
  on('ui.log', () => ({ value: undefined }))
  mock.clock(on, { now: Date.parse('2098-12-31T22:00:00Z') })
  mock.store(on)
  // Stands for the engine's own drawing of the statusLine command's output.
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return <Text>my line</Text>
  })

  on('session.measure', (_, e) => ({ changed: e.changed }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  // The engine pushes context fill and plan usage whenever they move.
  await $.session.measure({
    context: { tokens: 50_000, window: 200_000, percent: 25 },
    rateLimits: [{ kind: 'five_hour', percentUsed: 34, resetsAt: '2099-01-01T00:00:00Z' }],
    changed: ['context', 'rateLimits'],
  })

  const props = { text: 'my line', isManaged: false, isWorking: false, maxRows: 5, columns: 120 }
  const ui = await $.ui.mount({ plugin: 'winter-cabin', component: 'StatusLine', requestId: 'status', surface: 'terminal', props })

  expect((await ui.find({ type: 'Text', text: /context 25%/ }))?.text).toBe('❄ context 25% · cache – · session 34% (resets 2h)')
  expect(await ui.find({ type: 'Text', text: 'my line' })).toBeDefined()
  await ui.unmount()
})

test('after a restart the signs start from what the session showed last', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-03T12:00:00Z') })
  const kept = memoryStore(on, {
    plan: { extra: { spent: '12.50', limit: '200.00', currency: 'USD', percentUsed: 6 } },
    'session:s1': { cache: { at: clock.now() - 20 * 60_000, ttlMs: 3_600_000 }, context: 28, seenAt: clock.now() - 60_000 },
    'session:gone': { cache: null, context: 5, seenAt: 0 },
  })
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  // A resumed session knows no fill until it sends again, and the app's tools aren't in yet.
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200_000 }, rateLimits: [] } }))
  on('mcp.call', () => NO_ANSWER)
  on('tool.call', () => ({ deny: 'not yet' }))
  on('ui.log', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  const ui = await $.ui.mount(STATUS)
  expect((await ui.find({ type: 'Text', text: /context/ }))?.text).toBe(
    '❄ context 28% · cache 40m · spent this month $12.50 · of $200 limit 6%',
  )
  await ui.unmount()
  expect([...kept.keys()]).toEqual(['plan', 'session:s1'])
})

test('a first look the app could not answer yet is tried again', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-03T12:00:00Z') })
  const kept = memoryStore(on)
  let asked = 0
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200_000, percent: 25 }, rateLimits: [] } }))
  on('mcp.call', () => {
    asked += 1
    return asked === 1 ? NO_ANSWER : ANSWER
  })
  on('tool.call', () => ({ deny: 'not yet' }))
  on('ui.log', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.settle()

  let ui = await $.ui.mount(STATUS)
  expect((await ui.find({ type: 'Text', text: /context/ }))?.text).toBe('❄ context 25% · cache – · usage –')
  await ui.unmount()

  await clock.advance(5_000)
  ui = await $.ui.mount(STATUS)
  expect((await ui.find({ type: 'Text', text: /context/ }))?.text).toBe(
    '❄ context 25% · cache – · spent this month $12.50 · of $200 limit 6%',
  )
  await ui.unmount()
  expect(kept.get('session:s1')).toEqual({ cache: null, context: 25, seenAt: clock.now() - 5_000 })
  expect(kept.get('plan')).toEqual({ extra: { spent: '12.50', limit: '200.00', currency: 'USD', percentUsed: 6 } })
})

test('when the app never answers, the sign says so and the transcript says why', async ($, on) => {
  const clock = mock.clock(on, { now: Date.parse('2026-12-03T12:00:00Z') })
  mock.store(on)
  const logs: string[] = []
  on('session.id', () => ({ value: 's1' }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => ({ value: { isDrawn: true, requestId: 'backdrop' } }))
  on('session.usage', () => ({ value: { startedAt: 0, context: { window: 200_000, percent: 25 }, rateLimits: [] } }))
  on('mcp.call', () => NO_ANSWER)
  on('tool.call', () => ({ deny: 'refused here' }))
  on('ui.log', (_, e) => {
    logs.push(`${e.to}: ${e.text}`)
    return { value: undefined }
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await clock.advance(5 * 60_000)

  const ui = await $.ui.mount(STATUS)
  expect((await ui.find({ type: 'Text', text: /context/ }))?.text).toBe('❄ context 25% · cache – · usage unavailable –')
  await ui.unmount()
  expect(logs.filter(line => line.startsWith('transcript: winter-cabin: couldn')).length).toBe(1)
  expect(logs.some(line => line.includes('refused here'))).toBe(true)
})
