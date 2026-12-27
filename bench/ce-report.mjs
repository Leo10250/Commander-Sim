// node bench/ce-report.mjs .local/ce/run.jsonl [matched-control.jsonl]
// Never silently aggregate the idle charge audit into the active player policies.
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

async function read(path) {
  const rows = (await readFile(path, 'utf8'))
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
  assert.ok(rows.length && rows.every((r) => r.sides.length === 2), 'Expected complete PACE_LOG JSON lines')
  return rows
}
const distribution = (vals) => {
  const a = vals.filter(Number.isFinite).sort((a, b) => a - b)
  const p = (n) => a[Math.ceil(a.length * n) - 1]
  const mid = Math.floor(a.length / 2)
  return a.length ? [a.length, +((a[mid] + a[a.length - 1 - mid]) / 2).toFixed(2), p(0.95), p(1)] : []
}
function group(r) {
  if (r.policy === 'charge' && r.against === 'charge') return 'charge'
  if (['defend', 'counter'].includes(r.policy)) return 'tactical'
  return 'active'
}
const identity = (r) => [r.seed, r.policy, r.against, r.loadouts, r.choice].join(':')
const run = await read(process.argv[2])
const control = process.argv[3] ? await read(process.argv[3]) : []
function results(list) {
  const sides = list.flatMap((r) => r.sides)
  const sum = (fn) => sides.filter(fn).length
  const matched = list
    .map((g) => [
      g,
      control.find(
        (r) =>
          identity(r) === identity(g) &&
          (r.size === g.size || new Set(control.map((c) => c.size)).size === 1),
      ),
    ])
    .filter(([, r]) => r)
  const at = (key) => distribution(sides.map((s) => s.journey?.[key]))
  const iv = sides.filter((s) => s.eras[2])
  const repeat = (ss) => [0, 1, 2].map((k) => ss.filter((s) => Math.min(2, s.fights) === k).length)
  const r = {
    matches: list.length,
    wins: [0, 1, 'draw'].map((w) => list.filter((g) => g.winner === w).length),
    timeout: list.filter((r) => r.timeout).length,
    seconds: distribution(list.map((g) => g.seconds)),
    zeroOneRepeated: repeat(sides),
    IV: repeat(iv),
    bothRepeated: list.filter((r) => r.sides.every((s) => s.fights >= 2)).length,
    activeSeconds: distribution(sides.map((s) => s.active)),
    late90: sum((s) => s.left >= 90),
    firstAction: at('firstAction'),
    firstOrder: at('firstOrder'),
    firstHP: at('firstCombat'),
    firstPvP: at('firstPvP'),
    firstBuild: at('firstBuild'),
    firstCapture: at('firstCapture'),
    firstRescue: at('firstRescue'),
    major: at('firstDeployment'),
    era: [0, 1, 2].map((i) => distribution(sides.map((s) => s.eras[i]?.at))),
    liveAtIV: distribution(iv.map((s) => s.eras[2].live)),
    ranks: [0, 1, 2].map((i) => distribution(sides.map((s) => s.journey?.promotions[i]))),
    half: list.reduce(
      (n, g) => n + g.sides.filter((s) => s.journey?.promotions[2] < g.seconds / 2).length,
      0,
    ),
    simThresholds: [12, 24, 64].map((t) => distribution(sides.map((s) => s.journey?.crossings[t]))),
    parries: at('parries'),
    renown: at('renown'),
    directIV: at('directIVSeconds'),
    lateContact: at('final120'),
    takeovers: sides.reduce((n, s) => n + (s.journey?.takeovers.filter((t) => t.slot >= 0).length || 0), 0),
    losses: distribution(sides.map((s) => s.deaths)),
    production: distribution(sides.map((s) => s.produced)),
    reserves: at('closingReserve'),
    closing: at('closingLiving'),
    nearEmpty: at('nearEmpty'),
    events: Object.fromEntries(
      [...new Set(list.flatMap((g) => g.events))].map((e) => [
        e,
        list.filter((g) => g.events.includes(e)).length,
      ]),
    ),
    peak: Math.max(...list.map((r) => r.peak)),
  }
  if (matched.length) {
    const delta = (fn) =>
      distribution(
        matched.flatMap(([g, m]) => [0, 1].map((i) => +(fn(g.sides[i]) - fn(m.sides[i])).toFixed(1))),
      )
    r.paired = {
      matches: matched.length,
      seconds: distribution(matched.map(([g, m]) => +(g.seconds - m.seconds).toFixed(1))),
      liveAtIV: delta((s) => s.eras[2]?.live),
      repeat: delta((s) => Number(s.fights >= 2)),
      active: delta((s) => s.active),
      deaths: delta((s) => s.deaths),
      exchangedWins: matched.filter(([g, m]) => g.winner !== m.winner).length,
    }
  }
  return r
}
console.log(
  'Metric arrays = valid n / median / p95 / maximum. Wins = blue/red/draw. Repeat counts = 0/1/2+ per side.',
)
for (const [key, list] of Object.entries(
  Object.groupBy(run, (r) => [r.size, group(r), r.loadouts].join('/')),
))
  console.log(key, JSON.stringify(results(list)))
for (const n of new Set(run.map((g) => g.size))) {
  const active = run.filter((g) => g.size === n && group(g) !== 'charge')
  if (active.length) console.log(n + '/combined-play', JSON.stringify(results(active)))
}
