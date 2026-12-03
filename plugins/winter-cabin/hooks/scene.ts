import type { Board, Plank } from '../types'

// The backdrop: a snowy night, or a bright winter day in light mode. Every layer is its own nested <svg> drawn on a
// 1600 x 1000 reference frame, pinned to a corner with `meet` (signs, tree,
// cabin, moon) or filling the window with `slice` (sky, hills, snow), so the
// signs stay readable at any window size.

const W = 1600
const H = 1000
const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", system-ui, sans-serif'

const INK = '#fff1d6'
const INK_SOFT = '#f1d6a8'
const WOOD_EDGE = '#4b2a13'
const SNOW = '#f3f6ff'

function random(seed: number): () => number {
  let s = seed >>> 0

  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0

    return s / 4294967296
  }
}

const r1 = (v: number): number => Math.round(v * 10) / 10

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function layer(align: string, body: string): string {
  return `<svg width="100%" height="100%" viewBox="0 0 ${W} ${H}" preserveAspectRatio="${align}">${body}</svg>`
}

const STYLE = `<style>
.t { font-family: ${FONT}; font-weight: 800; }
.l { font-family: ${FONT}; font-weight: 600; }
.tw { animation: tw 5s ease-in-out infinite alternate; }
@keyframes tw { from { opacity: 1; } to { opacity: 0.35; } }
.fall { animation: fall linear infinite; }
.f1 { animation-duration: 46s; }
.f2 { animation-duration: 32s; }
.f3 { animation-duration: 22s; }
@keyframes fall { from { transform: translateY(0px); } to { transform: translateY(1000px); } }
.sway { animation: sway ease-in-out infinite alternate; }
.f1s { animation-duration: 11s; }
.f2s { animation-duration: 8s; }
.f3s { animation-duration: 6s; }
@keyframes sway { from { transform: translateX(-12px); } to { transform: translateX(12px); } }
.pulse { animation: pulse 4s ease-in-out infinite alternate; }
@keyframes pulse { from { opacity: 0.5; } to { opacity: 0.95; } }
.flame { transform-box: fill-box; transform-origin: 50% 100%; animation: flick 1.8s ease-in-out infinite alternate; }
@keyframes flick { from { transform: scale(1, 1); } to { transform: scale(0.86, 1.12); } }
.smoke { transform-box: fill-box; transform-origin: 50% 50%; animation: smoke 9s linear infinite; }
@keyframes smoke { from { transform: translate(0px, 0px) scale(0.6); opacity: 0.5; } to { transform: translate(-36px, -150px) scale(2.4); opacity: 0; } }
.warm { animation: warm 6s ease-in-out infinite alternate; }
@keyframes warm { from { opacity: 0.32; } to { opacity: 0.5; } }
.day { display: none; }
.mf { fill: #353d7a; }
.mfc { fill: #c7cdf0; }
.mn { fill: #242b62; }
.mnc { fill: #9aa4d8; }
.pn { fill: #1a2a4c; }
.hill { fill: url(#hill); }
.smk { fill: #c9cfe8; }
@media (prefers-color-scheme: light) {
  .night { display: none; }
  .day { display: inline; }
  .mf { fill: #a7b9db; }
  .mfc { fill: #ffffff; }
  .mn { fill: #8599c6; }
  .mnc { fill: #eef3fb; }
  .pn { fill: #3c6b58; }
  .hill { fill: url(#hillDay); }
  .smk { fill: #9ba6be; }
  .warm { animation: none; opacity: 0.16; }
}
</style>`

const DEFS = `<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#090e2a"/>
<stop offset="0.45" stop-color="#151d52"/>
<stop offset="0.78" stop-color="#2a3577"/>
<stop offset="1" stop-color="#46508f"/>
</linearGradient>
<radialGradient id="moonGlow"><stop offset="0" stop-color="#ffffff" stop-opacity="0.32"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
<radialGradient id="gold"><stop offset="0" stop-color="#ffe08a" stop-opacity="0.85"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>
<radialGradient id="warmGlow"><stop offset="0" stop-color="#ffc766" stop-opacity="0.9"/><stop offset="1" stop-color="#ffc766" stop-opacity="0"/></radialGradient>
<linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e4eafc"/><stop offset="1" stop-color="#aab4e0"/></linearGradient>
<linearGradient id="skyDay" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#7fb0e4"/>
<stop offset="0.5" stop-color="#b3d0ef"/>
<stop offset="0.82" stop-color="#e2ecf8"/>
<stop offset="1" stop-color="#f7f1e6"/>
</linearGradient>
<linearGradient id="hillDay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cbd9ef"/></linearGradient>
<radialGradient id="sunGlow"><stop offset="0" stop-color="#fff7d6" stop-opacity="0.95"/><stop offset="0.35" stop-color="#fff2c2" stop-opacity="0.45"/><stop offset="1" stop-color="#fff2c2" stop-opacity="0"/></radialGradient>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8b5630"/><stop offset="1" stop-color="#6a3c1d"/></linearGradient>
</defs>`

// The sky: stars, a few of them twinkling slowly.
function stars(): string {
  const r = random(7)
  let out = ''

  for (let i = 0; i < 95; i++) {
    const x = r1(r() * W)
    const y = r1(r() * 640)
    const size = r1(0.6 + r() * 1.5)
    const opacity = r1(0.45 + r() * 0.5)
    const twinkle = r() < 0.45 ? ` class="tw" style="animation-delay:-${r1(r() * 6)}s"` : ''
    out += `<circle cx="${x}" cy="${y}" r="${size}" fill="#ffffff" opacity="${opacity}"${twinkle}/>`
  }

  const sparkles: [number, number][] = [[520, 120], [880, 70], [1180, 210], [300, 520], [1010, 330]]

  for (const [x, y] of sparkles) {
    out += `<path class="tw" style="animation-delay:-${r1(r() * 5)}s" fill="#ffffff" d="M${x} ${y - 7}L${x + 1.6} ${y - 1.6}L${x + 7} ${y}L${x + 1.6} ${y + 1.6}L${x} ${y + 7}L${x - 1.6} ${y + 1.6}L${x - 7} ${y}L${x - 1.6} ${y - 1.6}Z"/>`
  }

  return out
}

function moon(): string {
  const cx = 1494
  const cy = 586

  return `<g class="day"><circle cx="${cx}" cy="${cy}" r="170" fill="url(#sunGlow)"/><circle cx="${cx}" cy="${cy}" r="44" fill="#fff6d4"/></g>
<g class="night"><circle cx="${cx}" cy="${cy}" r="120" fill="url(#moonGlow)"/>
<circle cx="${cx}" cy="${cy}" r="50" fill="#ebe8f6"/>
<circle cx="${cx - 18}" cy="${cy - 14}" r="13" fill="#d6d2e8"/>
<circle cx="${cx + 20}" cy="${cy + 12}" r="9" fill="#d6d2e8"/>
<circle cx="${cx - 6}" cy="${cy + 26}" r="6" fill="#d6d2e8"/>
<circle cx="${cx + 24}" cy="${cy - 24}" r="5" fill="#dcd8ec"/></g>`
}

// Mountains with snow caps worked out from each peak's slopes.
function range(points: [number, number][], fill: string, cap: string, depth: number): string {
  const d = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join('')
  let out = `<path class="${fill}" d="${d}L${W} ${H}L0 ${H}Z"/>`

  for (let i = 1; i < points.length - 1; i++) {
    const [xl, yl] = points[i - 1] ?? [0, 0]
    const [x, y] = points[i] ?? [0, 0]
    const [xr, yr] = points[i + 1] ?? [0, 0]

    if (y >= yl || y >= yr) {
      continue
    }
    const dy = Math.min(depth, (yl - y) * 0.6, (yr - y) * 0.6)
    const lx = x - (dy * (x - xl)) / (yl - y)
    const rx = x + (dy * (xr - x)) / (yr - y)
    out += `<path class="${cap}" d="M${x} ${y}L${r1(lx)} ${r1(y + dy)}L${r1(lx + (rx - lx) * 0.28)} ${r1(y + dy - 8)}L${r1(x)} ${r1(y + dy + 3)}L${r1(lx + (rx - lx) * 0.7)} ${r1(y + dy - 7)}L${r1(rx)} ${r1(y + dy)}Z"/>`
  }

  return out
}

function pine(x: number, base: number, h: number, fill: string): string {
  const w = h * 0.38

  return `<path class="${fill}" d="M${x} ${base - h}L${r1(x + w)} ${base}L${r1(x - w)} ${base}Z"/><path fill="${SNOW}" opacity="0.85" d="M${x} ${base - h}L${r1(x + w * 0.32)} ${r1(base - h * 0.62)}L${x} ${r1(base - h * 0.68)}L${r1(x - w * 0.32)} ${r1(base - h * 0.62)}Z"/>`
}

function land(): string {
  const far = range(
    [[0, 700], [120, 610], [210, 660], [330, 560], [450, 650], [560, 600], [690, 680], [800, 590], [930, 670], [1050, 575], [1180, 655], [1290, 600], [1420, 670], [1530, 610], [1600, 640]],
    'mf',
    'mfc',
    34,
  )
  const near = range(
    [[0, 770], [150, 705], [280, 750], [420, 695], [560, 755], [700, 710], [860, 765], [1000, 705], [1150, 760], [1300, 715], [1450, 770], [1600, 725]],
    'mn',
    'mnc',
    20,
  )
  const r = random(21)
  let pines = ''

  for (const x of [420, 470, 520, 610, 690, 930, 990, 1060, 1130, 1210]) {
    const base = 858 + r() * 14
    pines += pine(x + r() * 20, r1(base), r1(42 + r() * 30), 'pn')
  }

  return `${far}${near}
<path class="hill" d="M0 850C200 810 380 830 560 860C760 890 900 830 1100 842C1300 852 1450 820 1600 845L1600 1000L0 1000Z"/>
${pines}
<path fill="#eef2ff" d="M0 932C250 902 500 926 800 942C1100 956 1350 914 1600 930L1600 1000L0 1000Z"/>`
}

const BULBS = ['#ff5a5f', '#ffd36e', '#7ec8ff', '#8be28b', '#ff9ad5']

// A snow-laden tree with slow lights and a star, kept within the window's
// left edge strip (x 10 to 214 of the frame) so the conversation never covers it.
function tree(cx: number): string {
  const WIDE = 0.62
  const TALL = 0.85
  const foot = 910
  const tiers = ([
    [700, 910, 165],
    [610, 790, 140],
    [530, 690, 115],
    [460, 592, 90],
    [398, 500, 62],
  ] as const).map(([t, b, w]) => [r1(foot - (foot - t) * TALL), r1(foot - (foot - b) * TALL), r1(w * WIDE)] as const)
  const r = random(3)
  let out = `<rect x="${cx - 13}" y="888" width="26" height="66" rx="4" fill="#4a2e1c"/>`
  let bulb = 0

  for (const [t, b, w] of tiers) {
    out += `<path fill="#1d5b46" d="M${cx} ${t}L${cx + w} ${b}Q${r1(cx + w * 0.5)} ${b + 14} ${cx} ${b - 2}Q${r1(cx - w * 0.5)} ${b + 14} ${r1(cx - w)} ${b}Z"/>`
    out += `<path fill="#154635" d="M${cx} ${t}L${cx + w} ${b}Q${r1(cx + w * 0.5)} ${b + 14} ${cx} ${b - 2}Z"/>`
    out += `<path fill="${SNOW}" d="M${r1(cx - w)} ${b}Q${r1(cx - w * 0.5)} ${b + 14} ${cx} ${b - 2}Q${r1(cx + w * 0.5)} ${b + 14} ${cx + w} ${b}L${r1(cx + w * 0.86)} ${r1(b - 11)}Q${r1(cx + w * 0.5)} ${b - 1} ${cx} ${r1(b - 16)}Q${r1(cx - w * 0.5)} ${b - 1} ${r1(cx - w * 0.86)} ${r1(b - 11)}Z"/>`
    const h = b - t
    out += `<ellipse cx="${r1(cx - w * 0.42)}" cy="${r1(b - h * 0.36)}" rx="${r1(w * 0.17)}" ry="6" fill="${SNOW}"/>`
    out += `<ellipse cx="${r1(cx + w * 0.28)}" cy="${r1(b - h * 0.52)}" rx="${r1(w * 0.15)}" ry="5" fill="#dfe6fb"/>`

    const y = b - 25
    const half = w * (1 - 25 / h) * 0.8
    const count = Math.max(3, Math.round(w / 22))

    for (let i = 0; i < count; i++) {
      const f = i / (count - 1)
      const x = cx - half + f * half * 2
      const sag = Math.sin(f * Math.PI) * 7
      const color = BULBS[bulb++ % BULBS.length]
      out += `<g class="tw" style="animation-delay:-${r1(r() * 5)}s"><circle cx="${r1(x)}" cy="${r1(y + sag)}" r="9" fill="${color}" opacity="0.28"/><circle cx="${r1(x)}" cy="${r1(y + sag)}" r="4.2" fill="${color}"/></g>`
    }
  }

  const sy = 458
  let star = ''

  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const rad = i % 2 === 0 ? 23 : 9.5
    star += `${i === 0 ? 'M' : 'L'}${r1(cx + Math.cos(a) * rad)} ${r1(sy + Math.sin(a) * rad)}`
  }
  out += `<circle class="pulse" cx="${cx}" cy="${sy}" r="60" fill="url(#gold)"/>`
  out += `<path fill="#ffd76a" stroke="#f2b33d" stroke-width="2" stroke-linejoin="round" d="${star}Z"/>`
  out += `<ellipse cx="${cx}" cy="968" rx="150" ry="42" fill="#eef2ff"/>`

  return out
}

function snowCap(x: number, y: number, w: number): string {
  const s = w / 10

  return `<path fill="${SNOW}" d="M${x - 6} ${y + 4}Q${x - 6} ${y - 10} ${x + s} ${y - 9}L${x + w - s} ${y - 9}Q${x + w + 6} ${y - 10} ${x + w + 6} ${y + 4}Q${x + w - s} ${y + 12} ${x + w - 2.5 * s} ${y + 5}Q${x + w - 3.5 * s} ${y + 16} ${x + w - 5 * s} ${y + 6}Q${x + 4 * s} ${y + 13} ${x + 3 * s} ${y + 5}Q${x + 1.5 * s} ${y + 14} ${x - 6} ${y + 4}Z"/>`
}

function board(x: number, y: number, w: number, h: number): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="url(#wood)" stroke="${WOOD_EDGE}" stroke-width="5"/>
<path stroke="#5f3618" stroke-width="2" stroke-linecap="round" opacity="0.55" fill="none" d="M${x + 14} ${y + h * 0.34}H${r1(x + w * 0.42)}M${r1(x + w * 0.58)} ${y + h * 0.62}H${x + w - 14}M${x + 20} ${y + h * 0.8}H${r1(x + w * 0.3)}"/>`
}

/** A board hung by two ropes from `from` (the window's top, or the board above). */
function hung(cx: number, y: number, w: number, h: number, from: number, inset: number): string {
  const left = cx - w / 2

  return `<path stroke="#cfa66b" stroke-width="4" d="M${left + inset} ${from}V${y + 4}M${left + w - inset} ${from}V${y + 4}"/>
${board(left, y, w, h)}
${snowCap(left, y, w)}`
}

/** A font size that keeps `text` inside `room` units of a board. */
function fit(text: string, room: number, max: number, em = 0.6): number {
  return Math.min(max, Math.floor(room / (em * Math.max(1, text.length))))
}

// The little robin in a winter hat who sits on the sign.
function robin(cx: number, ground: number): string {
  const x = cx - 175
  const y = ground - 128
  const at = (px: number, py: number): string => `${px + x} ${py + y}`

  return `<g>
<path fill="#5f3a1f" d="M${at(146, 112)}L${at(116, 98)}L${at(124, 120)}Z"/>
<ellipse cx="${172 + x}" cy="${104 + y}" rx="35" ry="26" fill="#7a4b2a"/>
<path fill="#ea5a2b" d="M${at(170, 94)}Q${at(198, 86)} ${at(206, 104)}Q${at(203, 124)} ${at(180, 129)}Q${at(166, 118)} ${at(170, 94)}Z"/>
<ellipse cx="${174 + x}" cy="${125 + y}" rx="15" ry="5" fill="#f5e9dc"/>
<path fill="#5f3a1f" d="M${at(146, 98)}Q${at(168, 88)} ${at(181, 107)}Q${at(165, 119)} ${at(144, 111)}Z"/>
<circle cx="${193 + x}" cy="${82 + y}" r="19" fill="#7a4b2a"/>
<path fill="#ea5a2b" d="M${at(190, 88)}Q${at(211, 84)} ${at(210, 99)}Q${at(198, 106)} ${at(186, 99)}Z"/>
<circle cx="${199 + x}" cy="${78 + y}" r="3.4" fill="#1a1210"/>
<circle cx="${200 + x}" cy="${77 + y}" r="1.1" fill="#ffffff"/>
<path fill="#f2b33d" d="M${at(210, 81)}L${at(223, 85)}L${at(210, 89)}Z"/>
<path fill="#d62f3a" d="M${at(176, 68)}Q${at(185, 37)} ${at(214, 44)}Q${at(206, 52)} ${at(207, 67)}Z"/>
<ellipse cx="${191 + x}" cy="${68 + y}" rx="18" ry="6" fill="#ffffff"/>
<circle cx="${216 + x}" cy="${45 + y}" r="6.5" fill="#ffffff"/>
</g>`
}

// Top left: the hanging sign, with the context fill and the cache candle.
function sign(b: Board): string {
  const cx = 112
  const top = 190
  const low = 324
  const fx = cx - 52
  const fy = low + 24
  const flame = b.isCacheWarm
    ? `<g class="flame"><path fill="#ffb53d" d="M${fx} ${fy - 1}C${fx - 9} ${fy - 10} ${fx - 7} ${fy - 19} ${fx} ${fy - 28}C${fx + 7} ${fy - 19} ${fx + 9} ${fy - 10} ${fx} ${fy - 1}Z"/><path fill="#fff3b0" d="M${fx} ${fy - 3}C${fx - 4} ${fy - 8} ${fx - 3} ${fy - 13} ${fx} ${fy - 17}C${fx + 3} ${fy - 13} ${fx + 4} ${fy - 8} ${fx} ${fy - 3}Z"/></g><circle class="pulse" cx="${fx}" cy="${fy - 13}" r="18" fill="url(#gold)"/>`
    : `<path fill="none" stroke="#c9cfe8" stroke-width="2" stroke-linecap="round" opacity="0.7" d="M${fx} ${fy - 2}C${fx - 5} ${fy - 10} ${fx + 5} ${fy - 14} ${fx} ${fy - 22}C${fx - 4} ${fy - 28} ${fx + 2} ${fy - 32} ${fx} ${fy - 36}"/>`

  return `${hung(cx, top, 180, 112, -10, 26)}
${robin(cx, top - 4)}
<text class="t" x="${cx}" y="${top + 72}" text-anchor="middle" font-size="${fit(b.context, 156, 54)}" fill="${INK}">${esc(b.context)}</text>
<text class="l" x="${cx}" y="${top + 99}" text-anchor="middle" font-size="20" fill="${INK_SOFT}">context</text>
${hung(cx, low, 150, 70, top + 108, 22)}
<rect x="${fx - 8}" y="${fy}" width="16" height="34" rx="3" fill="#fff4dc"/>
<rect x="${fx - 8}" y="${fy}" width="16" height="5" rx="2" fill="#f0dcb4"/>
${flame}
<text class="t" x="${cx + 18}" y="${low + 42}" text-anchor="middle" font-size="${fit(b.cache, 96, 30)}" fill="${INK}">${esc(b.cache)}</text>
<text class="l" x="${cx + 18}" y="${low + 61}" text-anchor="middle" font-size="15" fill="${INK_SOFT}">cache</text>`
}

function holly(x: number, y: number): string {
  return `<path fill="#2f8f5b" d="M${x} ${y}Q${x + 12} ${y - 16} ${x + 30} ${y - 8}Q${x + 16} ${y + 3} ${x} ${y}Z"/>
<path fill="#267a4c" d="M${x} ${y}Q${x - 4} ${y - 20} ${x + 12} ${y - 30}Q${x + 12} ${y - 12} ${x} ${y}Z"/>
<circle cx="${x + 2}" cy="${y - 3}" r="5" fill="#d62f3a"/><circle cx="${x + 10}" cy="${y + 1}" r="4.5" fill="#c4232f"/><circle cx="${x - 5}" cy="${y + 2}" r="4.5" fill="#e0414b"/>`
}

// Top right: the plan usage, hung like the context sign so it mirrors it.
function usageSigns(planks: readonly Plank[]): string {
  const cx = 1488
  const top = 190
  const [first, ...rest] = planks.length > 0 ? planks : [{ value: '–', label: 'usage' }]
  let out = `${hung(cx, top, 180, 112, -10, 26)}
${holly(cx - 72, top + 2)}
<text class="t" x="${cx}" y="${top + 70}" text-anchor="middle" font-size="${fit(first?.value ?? '–', 156, 54)}" fill="${INK}">${esc(first?.value ?? '–')}</text>
<text class="l" x="${cx}" y="${top + 98}" text-anchor="middle" font-size="${fit(first?.label ?? '', 160, 17, 0.52)}" fill="${INK_SOFT}">${esc(first?.label ?? '')}</text>`
  let from = top + 108

  rest.forEach((plank, i) => {
    const y = 324 + i * 92
    out += `
${hung(cx, y, 150, 70, from, 22)}
<text class="t" x="${cx}" y="${y + 39}" text-anchor="middle" font-size="${fit(plank.value, 128, 30)}" fill="${INK}">${esc(plank.value)}</text>
<text class="l" x="${cx}" y="${y + 59}" text-anchor="middle" font-size="${fit(plank.label, 134, 14, 0.52)}" fill="${INK_SOFT}">${esc(plank.label)}</text>`
    from = y + 66
  })

  return out
}

// Bottom right: a cabin with a warm window and lights along the eaves.
function cabin(): string {
  const bulbs: string[] = []
  const r = random(11)

  for (let i = 0; i < 9; i++) {
    const f = i / 8
    const x = 1420 + f * 170
    const y = 796 + Math.sin(f * Math.PI) * 7
    const color = BULBS[i % BULBS.length]
    bulbs.push(`<g class="tw" style="animation-delay:-${r1(r() * 5)}s"><circle cx="${r1(x)}" cy="${r1(y)}" r="9" fill="${color}" opacity="0.3"/><circle cx="${r1(x)}" cy="${r1(y)}" r="4" fill="${color}"/></g>`)
  }

  let logs = ''

  for (let y = 790; y < 930; y += 18) {
    logs += `<path stroke="#4f2d16" stroke-width="2.5" d="M1426 ${y}H1586"/>`
  }

  return `<ellipse cx="1470" cy="968" rx="210" ry="46" fill="#eef2ff"/>
<rect x="1540" y="690" width="26" height="70" fill="#4d4150"/>
<path fill="${SNOW}" d="M1535 692Q1553 678 1571 692Q1562 698 1553 694Q1545 699 1535 692Z"/>
<circle class="smoke smk" cx="1553" cy="676" r="9" opacity="0.4"/>
<circle class="smoke smk" style="animation-delay:-3s" cx="1553" cy="676" r="9" opacity="0.3"/>
<circle class="smoke smk" style="animation-delay:-6s" cx="1553" cy="676" r="9" opacity="0.2"/>
<rect x="1426" y="780" width="160" height="152" fill="#77452a"/>
${logs}
<path fill="#7a4826" d="M1418 786L1506 712L1594 786Z"/>
<circle cx="1506" cy="754" r="12" fill="#ffcf73" stroke="#4f2d16" stroke-width="3"/>
<path fill="${SNOW}" d="M1404 792L1506 700L1598 788L1598 800Q1570 792 1556 806Q1530 794 1506 808Q1478 794 1456 806Q1432 792 1404 802Z"/>
<circle class="warm" cx="1470" cy="840" r="80" fill="url(#warmGlow)"/>
<rect x="1446" y="816" width="48" height="44" rx="3" fill="#ffcf73" stroke="#4f2d16" stroke-width="4"/>
<path stroke="#4f2d16" stroke-width="3.5" d="M1470 816V860M1446 838H1494"/>
<path fill="${SNOW}" d="M1442 816Q1470 806 1498 816Q1490 821 1470 819Q1450 821 1442 816Z"/>
<rect x="1520" y="842" width="40" height="90" rx="5" fill="#4a2a14"/>
<circle cx="1552" cy="890" r="3" fill="#e8b25a"/>
${bulbs.join('')}`
}

function snow(seed: number, count: number, rMin: number, rMax: number, opacity: number, speed: string): string {
  const r = random(seed)
  let dots = ''

  for (let i = 0; i < count; i++) {
    const x = r1(r() * W)
    const y = r1(r() * H)
    const size = r1(rMin + r() * (rMax - rMin))
    dots += `<circle cx="${x}" cy="${y}" r="${size}"/><circle cx="${x}" cy="${r1(y - H)}" r="${size}"/>`
  }

  return `<g class="sway ${speed}s"><g class="fall ${speed}" fill="#ffffff" opacity="${opacity}">${dots}</g></g>`
}

// Everything that never changes is built once, when the mod loads.
const HEAD = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">${DEFS}${STYLE}
<rect class="night" width="100%" height="100%" fill="url(#sky)"/>
<rect class="day" width="100%" height="100%" fill="url(#skyDay)"/>
${layer('xMidYMid slice', `<g class="night">${stars()}</g>`)}
${layer('xMaxYMin meet', moon())}
${layer('xMidYMax slice', land())}
${layer('xMinYMax meet', tree(112))}
${layer('xMaxYMax meet', cabin())}`

const SNOWFALL = layer(
  'xMidYMid slice',
  snow(31, 46, 1.2, 2.2, 0.55, 'f1') + snow(32, 34, 2, 3.4, 0.75, 'f2') + snow(33, 16, 3.2, 5, 0.9, 'f3'),
)

export function buildScene(b: Board): string {
  return `${HEAD}
${layer('xMinYMin meet', sign(b))}
${layer('xMaxYMin meet', usageSigns(b.usage))}
${SNOWFALL}
</svg>`
}

export function describeScene(b: Board): string {
  const usage = b.usage.map(plank => `${plank.value} ${plank.label}`).join(', ')

  return `A snowy night with a robin on a wooden sign showing ${b.context} context and ${b.cache} cache, and signs on the right showing plan usage: ${usage}.`
}
