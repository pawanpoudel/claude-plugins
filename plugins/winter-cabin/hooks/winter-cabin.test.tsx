import { expect, test } from 'claude-code/testing'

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
  on('ui.log', () => ({ value: undefined }))
  on('clock.every', () => ({ value: undefined }))
  on('clock.now', () => ({ value: Date.parse('2098-12-31T22:00:00Z') }))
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
