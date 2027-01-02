// node --import tsx bench/growth-recovery.ts [recov-label] [seeds] [line,bare,dry] [0,1]
// node --import tsx bench/growth-recovery.ts recov-all --combine recov-part1 recov-part2
// Controlled G exhaustion comparison. The first 521 s are a setup replay of
// income, admission dates and synthetic casualties, with manual positioning.
// For the measured minute both commanders use Auto without movement inputs.
// No state writes except draining the presentation queue. All event times in
// lives/routes are ticks since the shock. Ledger ticks are absolute.
import assert from 'node:assert/strict'
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { activity } from '../src/game/activity'
import type { Infantry } from '../src/game/army'
import { Battle } from '../src/game/battle'
import { MILESTONES, defaultPlan } from '../src/game/content'
import { economicPoint, opposite } from '../src/game/map'
import { CAMPS, SIDES, SIEGE_RADIUS, dist2, foe, neutral, sign, type Side, type Vec } from '../src/game/model'
import { sendSquad } from '../src/game/squads'
import { packSeats, unpack } from '../src/game/wire'
import { observeMuster } from './muster'

const label = process.argv[2] ?? 'recov-' + Date.now()
assert(/^recov[-_a-zA-Z0-9]+$/.test(label))
const dir = '.local/ce/' + label
mkdirSync('.local/ce', { recursive: true })
mkdirSync(dir)
copyFileSync(new URL(import.meta.url), dir + '/growth-recovery.ts')
const start = 521 * 60, horizon = 60 * 60, radius = 180
const seconds = (ticks: number) => +(ticks / 60).toFixed(3)
const log = (name: string, row: unknown) => appendFileSync(dir + '/' + name + '.jsonl', JSON.stringify(row) + '\n')

// One barracks operates throughout. After the first hundred seconds the dry
// case loses every soldier above slot 29, including paid replacements.
// In that case the last setup bucket (521 s) removes six before the distinct
// 30-person shock at the outpost. Only slots 0..29 belong to that shock.
function kill(game: Battle, u: Infantry) {
  u.hp = 0
  game.fallen(u)
}

function setup(game: Battle, s: Side, before: boolean, dry: boolean, audit: ReturnType<typeof observeMuster>) {
  const b = game.basin!, e = foe(s)
  b.creatures = []
  for (const side of SIDES) b.land.add(side, -1, 'barracks', economicPoint(CAMPS[side], 0, true, side), true)
  for (let second = 1; second <= 521; second++) {
    game.tick = second * 60
    for (const side of SIDES) {
      const t = b.teams[side]
      t.points = second
      t.era = MILESTONES.findLastIndex((x) => x <= second)
      for (let i = 0; i < 30; i++) b.supply.tick(side)
      if (dry && side === s && second >= 100)
        for (const u of b.units(s)) if (u.hp && u.slot >= 30) kill(game, u)
      if (second === 521) continue
      // Miss one real beat by covering both exits. This aligns both tests
      // at the same world time with zero prepared or banked arrivals.
      if (before && side === s && second === 110) {
        const units = [game.heroes[e], ...b.units(e).slice(0, 2)]
        const prior = units.map(({ x, y }) => ({ x, y }))
        for (const [i, u] of units.entries()) {
          u.x = opposite(i ? 110 : 210, s)
          u.y = CAMPS[s].y + [0, 370, -370][i]
        }
        b.muster!.settle(s)
        assert.equal(t.muster!.blocked, 'danger')
        units.forEach((u, i) => Object.assign(u, prior[i]))
      } else b.muster!.settle(side)
      // No travel in setup. Empty the pads for the next shipment.
      for (const u of b.units(side)) if (u.hp) {
        u.x = opposite(605 + (u.slot % 18) * 25, side)
        u.y = 380 + Math.floor(u.slot / 18) * 25
      }
    }
    if (second < 521) audit.update()
    game.fx.length = 0
  }
  const t = b.teams[s]
  assert.equal(t.muster!.entered, before ? 245 : 250)
  assert.equal(t.muster!.staged, 0)
  assert.equal(game.army.count(game.heroes[s]), dry ? 30 : t.muster!.entered)
  assert.equal(game.army.reserves[s], dry ? 0 : 20)
}

// 50%, 50%, 30% leaves exactly 43 at both 245 and 250. Another 30% leaves
// a bare line of 30, or 50% leaves 21 attackers to press toward the camp.
function detach(game: Battle, side: Side, n: 21 | 30 | 43) {
  const b = game.basin!, h = game.heroes[side]
  for (const u of b.units(side)) if (u.hp) {
    // Guard prefers a line unit to a hunter. Standardize only the distant
    // garrison so the same low slots and equipment remain in every fight.
    if (u.slot >= n && u.kind === 'hunter') b.train(u, 'pike')
    u.x = opposite(u.slot < n ? 1360 : 500, side)
    u.y = u.slot < n ? 1120 : 390
  }
  for (const [i, share] of ([50, 50, 30, n === 30 ? 30 : 50] as const).entries()) {
    if (i === 3 && n === 43) break
    const slot = Math.min(3, i + 1)
    sendSquad(b, h, { x: opposite(350 + 275 * (slot - 1), side), y: 405, slot, share,
      op: i === 3 ? 'reinforce' : 'create' }, 0)
    assert.equal(b.teams[side].squads[slot - 1]?.mission, 'guard')
  }
  const next = [0, 0, 0]
  for (const u of b.units(side)) if (u.hp) {
    assert.equal(!!u.group, u.slot >= n)
    if (!u.group) continue
    const q = b.teams[side].squads[u.group - 1]!, i = next[u.group - 1]++
    const cols = Math.ceil(Math.sqrt(q.start))
    u.x = q.x + sign(side) * (i % cols - (cols - 1) / 2) * 22
    u.y = q.y + (Math.floor(i / cols) - (cols - 1) / 2) * 22
  }
}

type Source = 'line' | 'staged' | 'guard' | 'first' | 'paid'
type Life = { source: Source; slot: number; serial: number; at: number; entry?: number; contact?: number;
  death?: number; replaced?: number; age?: number }
const empty = () => ({ line: 0, staged: 0, guard: 0, first: 0, paid: 0 })
type Actor = Vec & { side?: Side; slot?: number }
type Mode = 'line' | 'bare' | 'dry'

function trial(seed: number, s: Side, before: boolean, down: boolean, mode: Mode) {
  const dry = mode === 'dry', entered = before ? 245 : 250, yard = down ? 'down' : 'up'
  const key = [seed, s, mode, entered, yard].join('-')
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed, growth: true })
  const b = game.basin!, e = foe(s), h = game.heroes[s], t = b.teams[s], m = t.muster!
  const audit = observeMuster(game, key, dir + '/ledger.jsonl')
  setup(game, s, before, dry, audit)
  if (!dry) detach(game, s, mode === 'line' ? 43 : 30)
  detach(game, e, 21)
  const post = b.sites[4 + s], dirX = sign(s)
  post.owner = s
  b.sites[s].owner = s
  t.rally = s
  const place = (body: Vec, x: number, y: number) => {
    body.x = post.x + x * dirX
    body.y = post.y + y
  }
  place(h, 0, 0)
  game.army.command(h, 'hold', start)
  place(h, -90, 0)
  place(game.heroes[e], 85, 0)
  game.army.command(game.heroes[e], 'charge', start)
  for (const u of b.units(e).slice(0, 21)) place(u, 30 + Math.floor(u.slot / 7) * 25, (u.slot % 7 - 3) * 25)
  for (const u of b.units(s).slice(30, 43)) if (u.hp && !u.group) {
    const i = u.slot - 30
    if (i < 8) place(u, -25 - Math.floor(i / 4) * 25, (i % 4 - 1.5) * 25)
    else place(u, -480, (i - 10) * 25)
  }
  if (down) b.land.disable(b.buildings.find((p) => p.owner === s && p.kind === 'yard')!, 65)
  // Hold the next world event outside the measured interval.
  b.wild.schedule('merchant', 90)
  for (const u of b.units(s).slice(0, 30)) {
    assert.equal(u.serial, u.slot + 1)
    place(u, (u.slot % 5 - 2) * 24, (Math.floor(u.slot / 5) - 2.5) * 24)
    kill(game, u)
  }
  for (const side of SIDES) {
    assert.equal(b.muster!.settle(side), 0)
    game.input(side, { ...neutral(), auto: true })
  }
  game.army.refreshRoster(b)
  audit.update()
  const opening = { alive: game.army.count(h), stock: game.army.reserves[s], produced: t.supply.produced,
    paid: m.paid, losses: m.losses, wave: game.army.wave[s], progress: t.supply.progress }
  assert.equal(opening.alive, dry ? 0 : entered - 30)
  const elapsed = () => game.tick - start
  const near = (p: Vec) => dist2(p, post) <= radius ** 2
  const lives = new Map<number, Life>()
  const add = (u: Infantry, source: Source, replaced?: number, age?: number) => {
    if (u.side !== s) return
    assert(!lives.has(u.serial))
    lives.set(u.serial, { source, slot: u.slot, serial: u.serial, at: elapsed(), replaced, age })
  }
  for (const u of b.units(s)) if (u.hp) add(u, u.group ? 'guard' : near(u) ? 'line' : 'staged')
  const enlist = b.enlist.bind(b), arrive = b.arrive.bind(b), lost = b.lost.bind(b)
  b.enlist = (u, p) => { enlist(u, p); add(u, 'first') }
  b.arrive = (u, i, p) => {
    const prior = u.serial, age = game.tick - u.vacantUntil! + 18 * 60
    assert(age >= 18 * 60)
    arrive(u, i, p)
    add(u, 'paid', prior, age)
  }
  b.lost = (u) => {
    if (u.side === s) lives.get(u.serial)!.death = elapsed()
    lost(u)
  }
  const reached = empty()
  const visit = (life: Life) => {
    if (life.entry !== undefined) return
    life.entry = elapsed()
    reached[life.source]++
  }
  const touch = (a: Actor, d: Actor) => {
    if (a.side === undefined || d.side === undefined || a.side === d.side || !near(a) || !near(d)) return
    const u = a.side === s ? a : d
    if (u.slot === undefined || u.slot < 0) return
    const life = lives.get(b.units(s)[u.slot].serial)!
    visit(life)
    life.contact ??= elapsed()
  }
  const hurt = b.fight.hurt.bind(b.fight), hit = game.hitHero.bind(game)
  b.fight.hurt = (u, power, from, player) => {
    const hp = u.hp, result = hurt(u, power, from, player)
    if (hp > u.hp) touch(from, u)
    return result
  }
  game.hitHero = (u, from, ...args) => {
    const hp = u.hp, result = hit(u, from, ...args)
    if (hp > u.hp) touch(from, u)
    return result
  }

  const routes: { source: string; now: number; sent: number; due?: number; blocked?: string; origin?: string;
    stock?: number; forward?: number; detour?: number; rally?: number; activity?: string; clear?: boolean;
    rear?: string; yard: boolean }[] = []
  const plan = b.supply.plan.bind(b.supply)
  b.supply.plan = (side, due, ready) => {
    const points = plan(side, due, ready)
    if (side === s) {
      const rally = b.rallyPoint(s), q = t.supply
      routes.push({ source: 'paid', now: elapsed(), due, sent: points.length, stock: game.army.reserves[s],
        forward: due ? q.forward : 0, detour: q.detour?.at === game.tick ? q.detour.count : 0,
        rally: t.rally, activity: rally && activity(rally.evacuation, game.tick),
        clear: !!b.waveDestination(s), rear: q.rear, yard: b.has(s, 'yard') })
    }
    return points
  }
  let zero = 0, few = 0, emptyLine = 0, thinLine = 0, pressure = 0, siege = 0, deepest = 0
  let waiting = 0, mobileFew = 0, postWinPush = 0, postWinDepth = 0, postWinSiege = 0
  let lossAt = 0, recaptureAt = 0, maxFresh20 = 0, peakBytes = 0
  const samples = []
  for (;;) {
    const now = elapsed()
    assert.equal(h.order, 'hold')
    assert.equal(dist2(h.post!, post), 0)
    const present = empty()
    let onSite = 0, alive = 0, mobile = 0
    for (const u of b.units(s)) {
      const body = u.hp ? u : h.slot === u.slot && h.hp ? h : undefined
      if (!body) continue
      alive++
      if (body === h || (!u.group && !u.duty && !u.recovering)) mobile++
      if (!near(body)) continue
      onSite++
      const life = lives.get(u.serial)!
      present[life.source]++
      visit(life)
    }
    if (post.owner === e && !lossAt) lossAt = now
    if (lossAt && post.owner === s && !recaptureAt) recaptureAt = now
    let enemies = 0, atCamp = false, through = false
    const enemy = game.heroes[e]
    for (const u of b.units(e)) {
      const body = u.hp ? u : enemy.slot === u.slot && enemy.hp ? enemy : undefined
      if (!body) continue
      if (near(body)) enemies++
      const depth = (post.x - body.x) * dirX
      deepest = Math.max(deepest, depth)
      if (lossAt && depth > radius) {
        postWinDepth = Math.max(postWinDepth, depth)
        through = true
      }
      if (dist2(body, CAMPS[s]) <= SIEGE_RADIUS ** 2) atCamp = true
    }
    if (now <= 1200) maxFresh20 = Math.max(maxFresh20, present.first + present.paid)
    if (now && m.at === game.tick) routes.push({ source: 'first', now, sent: m.sent, blocked: m.blocked,
      origin: m.origin, yard: b.has(s, 'yard') })
    if ([0, 600, 1200, 2400, horizon].includes(now)) {
      if (now) for (const packet of packSeats(game)) {
        const frame = unpack(packet)
        assert.equal(frame.count[s], alive)
        peakBytes = Math.max(peakBytes, packet.byteLength)
      }
      const contacts = empty()
      let replaced = 0, returned = 0
      for (const life of lives.values()) {
        if (life.contact !== undefined) contacts[life.source]++
        if (life.replaced && life.replaced <= 30) {
          replaced++
          if (life.entry !== undefined) returned++
        }
      }
      assert.equal(reached.guard, 0)
      samples.push({ seconds: seconds(now), alive, net: alive - opening.alive, first: m.entered - entered,
        paid: m.paid - opening.paid, replaced, returned, losses: m.losses - opening.losses, stock: game.army.reserves[s],
        produced: t.supply.produced - opening.produced, onSite, present, reached: { ...reached }, contacts,
        owner: post.owner, enemies, campHP: game.camps[s] })
    }
    if (now === horizon) break
    assert.equal(game.outcome, null)
    if (!alive) zero++
    if (alive <= 1) few++
    if (mobile <= 1) mobileFew++
    if (!h.hp && h.back) waiting++
    if (!onSite) emptyLine++
    if (onSite <= 1) thinLine++
    if (enemies) pressure++
    if (atCamp) siege++
    if (through) postWinPush++
    if (lossAt && atCamp) postWinSiege++
    game.advance()
    audit.update()
    game.fx.length = 0
  }
  const record = audit.result(s)
  audit.result(e)
  const at20 = samples[2].reached
  const fresh20 = at20.first + at20.paid
  assert.equal(samples[0].onSite, mode === 'line' ? 8 : 0)
  assert.equal(samples[0].enemies, 21)
  const fresh = [...lives.values()].filter((l) => l.source === 'first' || l.source === 'paid')
  const firstTime = (field: 'at' | 'entry' | 'contact') => {
    const n = Math.min(...fresh.map((l) => l[field] ?? Infinity))
    return Number.isFinite(n) ? seconds(n) : null
  }
  const report = { key, seed, s, mode, entered, yard, opening, routes, samples,
    zero: seconds(zero), few: seconds(few), emptyLine: seconds(emptyLine), thinLine: seconds(thinLine),
    waiting: seconds(waiting), mobileFew: seconds(mobileFew),
    admission: firstTime('at'), entry: firstTime('entry'), contact: firstTime('contact'),
    pressure: seconds(pressure), siege: seconds(siege), deepest: Math.round(deepest),
    postWinPush: seconds(postWinPush), postWinDepth: Math.round(postWinDepth), postWinSiege: seconds(postWinSiege),
    lossAt: lossAt ? seconds(lossAt) : null, recaptureAt: recaptureAt ? seconds(recaptureAt) : null,
    maxFresh20, fresh20, minAge: record.minAge, peakBytes, exhausted: record.exhausted ? seconds(record.exhausted - start) : null }
  log('lives', { key, lives: [...lives.values()] })
  log('trials', report)
  console.log(key, 'new at fight by 20s', fresh20, 'field net', samples.slice(1).map((v) => v.net), 'empty', report.zero)
  return report
}

type Trial = ReturnType<typeof trial>
const results: Trial[] = []
const combine = process.argv[3] === '--combine'
if (combine) {
  for (const name of process.argv.slice(4)) {
    assert(/^recov[-_a-zA-Z0-9]+$/.test(name))
    const root = '.local/ce/' + name
    const rows = readFileSync(root + '/trials.jsonl', 'utf8').trim().split('\n').map((line) => JSON.parse(line) as Trial)
    assert.equal(rows.length, JSON.parse(readFileSync(root + '/summary.json', 'utf8')).count)
    results.push(...rows)
  }
} else {
  const seeds = (process.argv[3] ?? '127,377,63,101,811,2027,1,17').split(',').map(Number)
  const modes = (process.argv[4] ?? 'line,bare,dry').split(',')
  const sides = (process.argv[5] ?? '0,1').split(',').map(Number)
  for (const seed of seeds) for (const mode of modes) for (const s of sides) {
    assert(Number.isSafeInteger(seed) && (s === 0 || s === 1) && (mode === 'line' || mode === 'bare' || mode === 'dry'))
    for (const before of [true, false]) for (const down of [false, true])
      results.push(trial(seed, s, before, down, mode))
  }
}

// Nearest-rank p95. A missing arrival is censored at +60 s, never a zero.
function stats(values: (number | null)[]) {
  const a = values.filter((x) => x !== null).sort((x, y) => x - y)
  const n = a.length
  return n ? { n, min: a[0], median: +((a[(n - 1) >> 1] + a[n >> 1]) / 2).toFixed(3),
    p95: a[Math.ceil(n * .95) - 1], max: a[n - 1] } : { n }
}
function summary(rows: Trial[]) {
  const paid = rows.flatMap((r) => r.routes.filter((q) => q.source === 'paid'))
  const measures = ['admission','entry','contact','fresh20','maxFresh20','few','zero','emptyLine','thinLine',
    'mobileFew','waiting','pressure','lossAt','recaptureAt','postWinPush','postWinDepth','postWinSiege',
    'minAge','peakBytes','exhausted'] as const
  return {
    n: rows.length,
    ...Object.fromEntries(measures.map((k) => [k, stats(rows.map((r) => r[k]))])),
    waves: { attempts: paid.length, noStock: paid.filter((q) => !q.stock).length,
      paid: paid.reduce((n, q) => n + q.sent, 0), forward: paid.reduce((n, q) => n + q.forward!, 0),
      detours: paid.reduce((n, q) => n + q.detour!, 0), disrupted: paid.filter((q) => q.activity === 'disrupted').length },
    samples: rows[0].samples.slice(1).map(({ seconds }, i) => {
      const sample = rows.map((r) => r.samples[i + 1])
      const fields = ['first','paid','net','losses','stock','produced','onSite','replaced','returned','campHP'] as const
      return { seconds, ...Object.fromEntries(fields.map((k) => [k, stats(sample.map((row) => row[k]))])),
        // Net bodies per minute over the preceding interval. Compute on
        // individual runs first, so differences of medians cannot bias it.
        netRate: stats(rows.map((r) => {
          const prior = r.samples[i], now = r.samples[i + 1]
          return (now.net - prior.net) * 60 / (now.seconds - prior.seconds)
        })),
        fresh: stats(sample.map((r) => r.reached.first + r.reached.paid)),
        firstReached: stats(sample.map((r) => r.reached.first)),
        paidReached: stats(sample.map((r) => r.reached.paid)),
        staged: stats(sample.map((r) => r.reached.staged)),
        present: stats(sample.map((r) => r.present.first + r.present.paid)),
        fought: stats(sample.map((r) => r.contacts.first + r.contacts.paid)) }
    }),
  }
}
const byKey = new Map(results.map((r) => [r.key, r]))
assert(results.length && results.length === byKey.size)
const groups: Record<string, Trial[]> = {}
const paired: Record<string, Record<string, number[]>> = {}
function compare(name: string, a: Trial, b: Trial) {
  const deltas = paired[name] ??= {}
  const add = (field: string, delta: number) => (deltas[field] ??= []).push(+delta.toFixed(3))
  for (const k of ['zero','few','mobileFew','waiting','thinLine','emptyLine','postWinPush','postWinDepth','postWinSiege'] as const)
    add(k, b[k] - a[k])
  for (const [i, row] of b.samples.entries()) {
    if (!i) continue
    const prior = a.samples[i]
    add('net' + row.seconds, row.net - prior.net)
    add('fresh' + row.seconds, row.reached.first + row.reached.paid - prior.reached.first - prior.reached.paid)
  }
}
for (const r of results) {
  const key = [r.mode, r.entered, r.yard].join('-')
  assert.equal(r.key, [r.seed, r.s, key].join('-'))
  assert.equal(r.opening.alive, r.mode === 'dry' ? 0 : r.entered - 30)
  assert.equal(r.opening.stock, r.mode === 'dry' ? 0 : 20)
  assert.equal(r.samples[0].enemies, 21)
  assert.equal(r.samples[0].onSite, r.mode === 'line' ? 8 : 0)
  assert.equal(r.samples[2].reached.paid + r.samples[2].reached.first, r.fresh20)
  assert.deepEqual(r.samples.map((q) => q.seconds), [0, 10, 20, 40, 60])
  if (!groups[key]) groups[key] = []
  groups[key].push(r)
  const peer = (entered: number, yard: string) => byKey.get([r.seed, r.s, r.mode, entered, yard].join('-'))!
  if (r.entered === 250) compare([r.mode, r.yard, '250-245'].join('-'), peer(245, r.yard), r)
  if (r.yard === 'down') compare([r.mode, r.entered, 'down-up'].join('-'), peer(r.entered, 'up'), r)
  for (const row of r.samples) {
    assert.equal(row.net, row.first + row.paid - row.losses)
    assert.equal(row.stock, r.opening.stock + row.produced - row.paid)
    assert.equal(row.reached.guard, 0)
    if (r.mode !== 'line') assert.equal(row.reached.staged, 0)
    if (r.entered === 250) assert.equal(row.first, 0)
    assert(row.reached.first <= row.first && row.reached.paid <= row.paid && row.returned <= row.replaced)
  }
}
const failed = results.filter((r) => r.fresh20 > 15 || (r.mode === 'dry' && (!r.zero || r.admission === 0)))
writeFileSync(dir + '/summary.json', JSON.stringify({
  inputs: combine ? process.argv.slice(4) : undefined,
  count: results.length, radius, start, horizon, worst20: Math.max(...results.map((r) => r.fresh20)),
  failed: failed.map((r) => r.key),
  groups: Object.fromEntries(Object.entries(groups).map(([key, rows]) => [key, summary(rows)])),
  paired: Object.fromEntries(Object.entries(paired).map(([key, fields]) =>
    [key, Object.fromEntries(Object.entries(fields).map(([name, values]) => [name, stats(values)]))])),
}, null, 2))
assert.equal(failed.length, 0)
