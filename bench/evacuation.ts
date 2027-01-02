// node --import tsx bench/evacuation.ts
// Four already-eligible casualties. Change only the 12+3 quiet period.
// Measure first entry to the same Hold formation, and to the smaller
// flag circle separately. A soldier on the outside of a 250-person line
// can defend the post without ever setting foot in the capture circle.
import assert from 'node:assert/strict'
import { field } from '../tests/fixture'
import { dist2, SIDES, guardRadius, type Side } from '../src/game/model'
import { SITE_RADIUS, economicPoint } from '../src/game/map'

function walk(size: 40 | 100 | 250, s: Side, recovery: boolean) {
  const { game, tick, b } = field(size, {}, undefined, 127)
  b.creatures = []
  const p = b.sites[s],
    t = b.teams[s],
    h = game.heroes[s]
  p.owner = s
  t.rally = s
  b.land.add(s, s, 'barracks', economicPoint(p, 0, false, s), true)
  Object.assign(h, { x: p.x, y: p.y })
  game.army.command(h, 'hold', 0)
  if (!recovery)
    b.waveDestination = (side, v = b.rallyPoint(side)) =>
      v && !v.contested && b.supply.clear(side, v) ? v : undefined
  const party = b.units(s).slice(0, 4)
  for (const u of party) {
    u.hp = 0
    game.fallen(u)
    u.rest = u.vacantUntil = 0
  }
  b.land.safety.attacked(s, s)
  game.army.wave[s] = 4
  const pool = game.army.reserves[s]
  tick(240)
  const q = t.supply
  assert.equal(q.sent, 4)
  assert.equal(q.active, 1)
  assert.equal(pool + q.produced - game.army.reserves[s], 4)
  const flag = party.map(() => -1),
    front = [...flag]
  const radius = guardRadius(size)
  for (let k = 0; k < 60 * 30; k += 2) {
    for (const [i, u] of party.entries()) {
      const d = dist2(u, p)
      assert(u.hp)
      if (flag[i] < 0 && d <= SITE_RADIUS ** 2) flag[i] = +(k / 60).toFixed(2)
      if (front[i] < 0 && d <= radius ** 2) front[i] = +(k / 60).toFixed(2)
    }
    if (flag.every((n) => n >= 0)) break
    tick(2)
  }
  assert(front.every((n) => n >= 0))
  return {
    flag,
    front,
    serials: party.map((u) => u.serial),
    forward: q.forward,
    diverted: q.detour?.count,
    estimate: q.detour?.seconds,
  }
}
for (const size of [40, 100, 250] as const)
  for (const side of SIDES) {
    const before = walk(size, side, false)
    const after = walk(size, side, true)
    assert.deepEqual(before.serials, after.serials)
    assert.equal(before.forward, after.diverted)
    assert.equal(after.forward, 0)
    console.log(JSON.stringify({ size, side, radius: guardRadius(size), before, after }))
  }
