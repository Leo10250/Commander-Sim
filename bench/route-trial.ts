// node --import tsx bench/route-trial.ts [127,377] [pier,approach,north,ice,distant,gate,breach,thaw,detour,raiders,sentries]
// node --import tsx bench/route-trial.ts 127 gate,breach --trace
// Controlled dispatches. Both routes enter through the real input queue with
// the same squad, producer and seed. Formation and all steering run live.
// Values are game seconds relative to the order. No wall-clock claims.
import assert from 'node:assert/strict'
import { field } from '../tests/fixture'
import { TYPES } from '../src/game/content'
import { boardingRange, FERRY_SITE, seats } from '../src/game/ferry'
import { buildingRadius, FROST, opposite, PIERS } from '../src/game/map'
import { planMission, previewMission } from '../src/game/mission'
import { dist2, foe, SIDES, type Side } from '../src/game/model'
import { layout } from '../src/game/rampart'
import { RouteAtlas, type Leg } from '../src/game/routes'
import { pack, unpack } from '../src/game/wire'

const origins = {
  pier: [1240, 1550],
  approach: [832, 1674],
  north: [1050, 661],
  ice: [1125, FROST],
  raiders: [1125, FROST],
  sentries: [1240, 1550],
  distant: [615, 925],
  gate: [1240, 1550],
  breach: [1240, 1550],
  thaw: [1125, FROST],
  detour: [740, 1550],
}
type Course = keyof typeof origins
const main: Course[] = ['pier', 'approach', 'north', 'ice', 'distant']
const seconds = (n: number) => +(n / 60).toFixed(2)

function prepare(seed: number, s: Side, course: Course) {
  const f = field(100, {}, undefined, seed)
  const { b, game, tick } = f
  const e = foe(s)
  // Park both commanders and the defending force off the route. One
  // 15% advance party. A separate case retains the ice patrol.
  b.creatures =
    course === 'sentries' ? b.creatures.filter((m) => dist2(m, b.sites[FERRY_SITE]) > 149 ** 2) : []
  b.sites[FERRY_SITE].owner = s
  for (const side of SIDES) {
    Object.assign(game.heroes[side], { x: opposite(325, side), y: 424 })
    for (const [i, u] of b.units(side).entries()) {
      // Unit speeds are seeded per slot. Rotate which lives form the
      // vanguard, preserving exactly the same cohort in both runs.
      const k = (i + seed) % 100
      const sent = side === s && k < 15
      const [x, y] = sent ? origins[course] : [325, 424]
      const width = sent ? 5 : 10
      u.x = opposite(x + ((k % width) - (width - 1) / 2) * 24, side)
      u.y = y + (Math.floor(k / width) - (sent ? 1 : 4)) * 24
    }
  }
  if (course === 'gate' || course === 'breach') {
    const gate = b.land.add(e, -1, 'gate', layout(-1, e)!.edges[0], true)
    if (course === 'breach') b.land.hit(gate, gate.hp, s)
  }
  if (course === 'detour') b.land.add(s, -1, 'bastion', { x: opposite(921, s), y: 1550 }, true)
  const ice = course === 'ice' || course === 'thaw' || course === 'raiders'
  if (ice) b.wild.schedule('freeze', 0.01)
  tick(2)
  if (ice) {
    assert(b.freeze && b.creatures.length)
    if (course !== 'raiders') b.creatures = []
  }
  if (course === 'thaw') b.event!.left = 1
  const yard = b.buildings.find((p) => p.kind === 'yard' && p.owner === e)!
  return { ...f, yard, e }
}

function trial(seed: number, s: Side, course: Course, route: 'walk' | 'ferry') {
  const { b, game, tick, input, yard, e } = prepare(seed, s, course)
  const order = planMission(b, s, yard, 1, 15, 'send', route)
  assert(!order.blocked, order.blocked)
  const plan = order.passage
  assert(plan && !plan.reason)
  assert.equal(plan.serial, yard.serial)
  assert.equal(plan.post, b.buildings.indexOf(yard))
  assert.equal(plan.party.length, 15)

  // Predict from the quantized seat projection, execute on the host.
  const frame = unpack(pack(game, s))
  const review = previewMission(frame, s, yard, 1, 15, 'send', route)
  assert(!review.blocked, review.blocked)
  assert.deepEqual(review.passage!.ids, plan.ids)
  const atlas = new RouteAtlas()
  const prediction = atlas.compare(frame.basin!, s, review.goal, review.units, review.passage)
  const { walk, ferry } = prediction
  assert(ferry)
  const estimated = route === 'walk' ? walk.seconds : ferry.total
  const range = route === 'walk' ? walk.range : ferry.range
  const ids = plan.ids
  const members = ids.map((i) => b.units(s)[i])
  const lives = members.map((u) => u.serial)
  const present = (u: (typeof members)[number], i: number) => u.hp > 0 && u.serial === lives[i]
  const patrol = b.creatures.length
  const team = b.teams[s]
  const begin = game.tick
  const age = () => seconds(game.tick - begin)
  const trace = process.argv.includes('--trace')
    ? ([] as { at: number; near: number; yard: number; damaged: [number, number][] }[])
    : undefined
  let gathered: number | undefined
  let landed: number | undefined
  let reached: number | undefined
  let impact: number | undefined
  let down: number | undefined
  let retreat: number | undefined
  let survivors: number | undefined
  let quorum: number | undefined
  let crossed = 0
  let changed: { at: number; next: Leg } | undefined
  let lastFreeze = b.freeze
  input({ dispatch: review.order }, s)
  // No setup writes after issuing the order. The fixture drains FX only.
  while (game.tick - begin < 52 * 60 && game.outcome === null) {
    tick()
    const q = team.squads[0]
    if (trace && (game.tick - begin) % 120 === 0) {
      trace.push({
        at: age(),
        near: members.filter((u, i) => present(u, i) && dist2(u, yard) <= 112 ** 2).length,
        yard: yard.hp,
        damaged: b.buildings.flatMap((p) =>
          p.owner === e && p.span !== undefined && p.hp < p.max ? [[p.span, p.hp] as [number, number]] : [],
        ),
      })
    }
    if (game.tick === begin + 1) {
      assert(q, 'unreviewed or stale order')
      assert.deepEqual(
        b.units(s).flatMap((u, i) => (u.group === 1 ? [i] : [])),
        ids,
      )
      if (route === 'ferry') {
        assert.equal(team.sailing, 1)
        assert.equal(q.landingSerial, yard.serial)
      } else assert.equal(q.postSerial, yard.serial)
    }
    if (team.ferry && gathered === undefined) {
      gathered = age()
      quorum = members.filter((u, i) => present(u, i) && dist2(u, PIERS[s]) < boardingRange ** 2).length
    }
    if (route === 'ferry' && landed === undefined && !team.sailing && q?.mission === 'raid') {
      assert.equal(q.postSerial, yard.serial)
      landed = age()
      crossed = members.filter((u, i) => present(u, i) && dist2(u, PIERS[e]) < boardingRange ** 2).length
      assert(crossed > 0 && crossed <= seats)
    }
    if (lastFreeze && !b.freeze) {
      changed = { at: age(), next: atlas.compare(b, s, order.goal, members).walk }
      lastFreeze = false
    }
    // Half the original party in formation range of the same producer.
    // A ranged soldier can reach firing distance without closing to 112.
    if (
      reached === undefined &&
      members.filter(
        (u, i) =>
          present(u, i) &&
          dist2(u, yard) <= Math.max(112, TYPES[u.kind].reach + buildingRadius(yard.kind)) ** 2,
      ).length >= Math.ceil(members.length / 2)
    )
      reached = age()
    if (yard.hp < yard.max) impact ??= age()
    if (yard.hp <= 0) down ??= age()
    if (q?.mission === 'return') {
      retreat = age()
      survivors = q.left
      break
    }
  }
  const error =
    estimated === undefined || reached === undefined ? undefined : +(estimated - reached).toFixed(2)
  // Preserve the error of the raw free-flow point even when players see
  // the travel window. Count whether the displayed interval covered it.
  const failed =
    estimated === undefined ? undefined : error === undefined || Math.abs(error) > Math.max(3, reached! / 4)
  const covered = range && reached !== undefined ? reached >= range[0] && reached <= range[1] : undefined
  return {
    seed,
    s,
    course,
    route,
    ids,
    lives,
    patrol,
    post: plan.post,
    serial: plan.serial,
    trace,
    estimated,
    range,
    walk,
    ferry,
    gathered,
    quorum,
    crossed,
    landed,
    reached,
    impact,
    down,
    changed,
    error,
    failed,
    remaining: members.filter(present).length,
    retreat,
    survivors,
    covered,
  }
}

type Run = ReturnType<typeof trial>
function panel(rows: Run[]) {
  const errors = rows.flatMap((r) => (r.error === undefined ? [] : [Math.abs(r.error)])).sort((a, b) => a - b)
  const failed = rows.filter((r) => r.failed).length
  const midpoint = Math.floor(errors.length / 2)
  return {
    trials: rows.length,
    reached: rows.filter((r) => r.reached !== undefined).length,
    predicted: rows.filter((r) => r.estimated !== undefined).length,
    failed,
    covered: rows.filter((r) => r.covered).length,
    outside: rows.filter((r) => r.covered === false).length,
    useRange: rows.length >= 10 && failed > rows.length / 5,
    medianError: errors.length ? (errors[midpoint] + errors[(errors.length - 1) >> 1]) / 2 : undefined,
    p95Error: errors[Math.ceil(errors.length * 0.95) - 1],
    maxError: errors.at(-1),
  }
}

const seeds = (process.argv[2] ?? '127,377').split(',').map(Number)
const courses = (process.argv[3]?.split(',') ?? Object.keys(origins)) as Course[]
const rows: Run[] = []
for (const seed of seeds) {
  assert(Number.isSafeInteger(seed))
  for (const s of SIDES)
    for (const course of courses) {
      assert(Object.hasOwn(origins, course))
      const walk = trial(seed, s, course, 'walk')
      const ferry = trial(seed, s, course, 'ferry')
      assert.deepEqual(walk.ids, ferry.ids)
      assert.deepEqual(walk.lives, ferry.lives)
      assert.equal(walk.serial, ferry.serial)
      assert.equal(walk.post, ferry.post)
      rows.push(walk, ferry)
    }
}
const clear = rows.filter((r) => main.includes(r.course))
const pairs = rows.flatMap((walk, i) => {
  if (walk.route !== 'walk') return []
  const trip = rows[i + 1]
  return [
    {
      seed: walk.seed,
      side: walk.s,
      course: walk.course,
      recommended: trip.ferry.recommended,
      saved:
        walk.reached !== undefined && trip.reached !== undefined
          ? +(walk.reached - trip.reached).toFixed(2)
          : undefined,
    },
  ]
})
const summary = {
  walk: panel(clear.filter((r) => r.route === 'walk')),
  ferry: panel(clear.filter((r) => r.route === 'ferry')),
  recommended: pairs.filter((p) => p.recommended).length,
  comparable: pairs.filter((p) => p.recommended && p.saved !== undefined).length,
  wrong: pairs.filter((p) => p.recommended && p.saved !== undefined && p.saved <= 0).length,
  cases: Object.fromEntries(
    courses.map((course) => [course, panel(rows.filter((r) => r.course === course))]),
  ),
}
console.log(JSON.stringify({ summary, pairs, rows }))
