// Usage: node bench/growth-report.mjs fixed40.jsonl fixed100.jsonl fixed250.jsonl growth*.jsonl
// Arguments after the three controls are concatenated G results from pace.ts.
// Exclude separate *-records.jsonl admissions traces.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = (file) => readFileSync(file, 'utf8').trim().split(/\r?\n/).map(JSON.parse)
const [a, b, c, ...rest] = process.argv.slice(2)
assert(rest.length, 'Supply three fixed controls and at least one Growth trial')
const pools = { 40: read(a), 100: read(b), 250: read(c), growth: rest.flatMap(read) }
const key = (g) => [g.seed, g.policy, g.against].join('/')
const keys = (games) => games.map(key).sort()
const expected = keys(pools[40])
assert.equal(expected.length, new Set(expected).size, 'repeated match')
const count = (array, fn) => array.filter(fn).length
const sum = (a) => a.reduce((m, n) => m + n, 0)
const round = (n) => Math.round(n * 100) / 100
function dist(numbers) {
  const a = numbers.filter(Number.isFinite).sort((a, b) => a - b)
  const n = a.length
  if (!n) return { n }
  const p = (pct) => a[Math.ceil(pct * n) - 1]
  return {
    n,
    min: a[0],
    median: round((a[(n - 1) >> 1] + a[n >> 1]) / 2),
    p95: p(0.95),
    p99: p(0.99),
    max: a.at(-1),
    mean: round(sum(a) / n),
  }
}
const histogram = (a) =>
  Object.fromEntries(Object.entries(Object.groupBy(a, String)).map(([k, v]) => [k, v.length]))
const pair = (g) => [g.policy, g.against].sort().join('/')
const tactical = (g) => ['counter/counter', 'counter/defend'].includes(pair(g))
const peak = (g) => Math.min(...g.sides[0].journey.peakPair)
const repeat = (s) => s.fights >= 2
function sample(games) {
  const sides = games.flatMap((g) => g.sides),
    iv = sides.filter((s) => s.eras.length >= 3)
  const group = (rows) => ({
    sides: rows.length,
    repeat: count(rows, repeat),
    withMajor: count(rows, (s) => s.deployments.length),
    directIV: count(rows, (s) => s.journey.directIVSeconds),
    actions: dist(rows.map((s) => s.journey.directIVSeconds)),
    fielded: dist(rows.map((s) => s.deployments[0]?.at)),
    remaining: dist(rows.map((s) => s.left)),
    fights: histogram(rows.map((s) => s.fights)),
    reason: histogram(rows.map((s) => s.reason)),
    lateSeconds: dist(rows.map((s) => s.active)),
    peakLiving: dist(rows.map((s) => s.journey.peakLiving)),
    livingAtIV: dist(rows.map((s) => s.eras[2]?.live)),
    closingLiving: dist(rows.map((s) => s.journey.closingLiving)),
    firstPvP: dist(rows.map((s) => s.journey.firstPvP)),
    deaths: dist(rows.map((s) => s.deaths)),
    emptySeconds: dist(rows.map((s) => s.journey.nearEmpty)),
    survivingFirstMajor: count(rows, (s) => s.deployments[0] && !s.deployments[0].death),
    lostMajor: count(rows, (s) => s.deployments[0]?.death),
    tookOver: count(rows, (s) => s.journey.takeovers.some((h) => h.slot >= 0)),
  })
  return {
    games: games.length,
    seconds: dist(games.map((g) => g.seconds)),
    quick: count(games, (g) => g.seconds < 180),
    timeout: count(games, (g) => g.timeout),
    winner: histogram(games.map((g) => g.winner)),
    peak: dist(games.map(peak)),
    both100: count(games, (g) => peak(g) >= 100),
    bothRepeat: count(games, (g) => g.sides.every(repeat)),
    closingActive: dist(games.map((g) => g.sides[0].journey.final120)),
    events: histogram(games.flatMap((g) => g.events)),
    all: group(sides),
    iv: group(iv),
  }
}
function growth(games) {
  const sides = games.flatMap((g) => g.sides)
  for (const s of sides) {
    const m = s.muster
    assert.equal(s.deaths, m.deaths)
    assert.equal(m.entered + m.paid - m.deaths, s.journey.closingLiving)
    assert.equal(20 + s.produced - m.paid, s.journey.closingReserve)
    assert.equal(m.paid, s.wavesSent)
    assert(m.entered <= 250 && m.maxBatch <= 11 && (!m.paid || m.minAge >= 18))
  }
  const records = sides.map((s) => s.muster)
  const totals = [
    'paid',
    'deaths',
    'first',
    'conversions',
    'jobs',
    'attempts',
    'blocked',
    'simultaneous',
    'coArrivals',
    'split',
  ].map((k) => [k, sum(records.map((m) => m[k]))])
  return {
    totals: Object.fromEntries(totals),
    produced: sum(sides.map((s) => s.produced)),
    maxBatch: Math.max(...records.map((m) => m.maxBatch)),
    earliestReplacement: dist(records.map((m) => m.minAge)),
    peak250: count(sides, (s) => s.journey.peakLiving >= 250),
    time250: dist(records.filter((m) => m.exhausted).map((m) => round(m.exhausted / 60))),
    entered: dist(records.map((m) => m.entered)),
    everEmpty: count(records, (m) => m.atZero > 0),
    atZero: dist(records.map((m) => round(m.atZero / 60))),
    belowTwo: dist(records.map((m) => round(m.belowTwo / 60))),
    byMinute: Array.from({ length: 20 }, (_, i) => {
      const rows = records.map((m) => m.minutes[i]).filter(Boolean)
      return ['minute', 'entered', 'paid', 'deaths', 'living', 'produced', 'reserve'].reduce(
        (o, k, j) => ({ ...o, [k]: dist(rows.map((r) => r[j])) }),
        {},
      )
    }),
  }
}
const result = {}
for (const [size, games] of Object.entries(pools)) {
  assert.deepEqual(keys(games), expected)
  for (const g of games) {
    assert.equal(g.growth ? 'growth' : String(g.size), size)
    assert.equal(g.loadouts, 'equal')
    assert.equal(g.choice, 'now')
    assert(g.sides.every((s) => s.personal?.mode === 'active'))
  }
  const paired = Object.groupBy(games, pair)
  result[size] = {
    all: sample(games),
    tactical: sample(games.filter(tactical)),
    moving: sample(games.filter((g) => g.policy !== 'charge')),
    byPolicy: Object.fromEntries(Object.entries(paired).map(([k, v]) => [k, sample(v)])),
    rushWins: count(games, (g) => [g.policy, g.against][g.winner] === 'rush'),
    rushes: count(games, (g) => [g.policy, g.against].includes('rush')),
    deadlines: games
      .filter((g) => g.timeout)
      .map((g) => ({
        key: key(g),
        winner: g.winner,
        active: g.sides[0].journey.final120,
        breach: g.sides.map((s) => s.lostCampAt),
        left: g.sides.map((s) => s.journey.closingLiving),
        reserve: g.sides.map((s) => s.journey.closingReserve),
      })),
  }
  if (size === 'growth') result[size].ledger = growth(games)
  else {
    const controls = new Map(games.map((g) => [key(g), g]))
    const matches = pools.growth.map((g) => [g, controls.get(key(g))])
    result[size].delta = {
      seconds: dist(matches.map(([g, f]) => round(g.seconds - f.seconds))),
      repeat: histogram(
        matches.flatMap(([g, f]) => g.sides.map((s, i) => Number(repeat(s)) - Number(repeat(f.sides[i])))),
      ),
      winnerChanged: count(matches, ([g, f]) => g.winner !== f.winner),
    }
  }
}
console.log(JSON.stringify(result, null, 2))
