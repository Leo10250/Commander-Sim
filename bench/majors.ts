import { observe } from './engagements'
import { Battle } from '../src/game/battle'
import {
  FAMILIES,
  FINALS,
  LANDMARKS,
  PATHS,
  TYPES,
  defaultPlan,
  family,
  majorFor,
  type Path,
} from '../src/game/content'
import { MID, SIDES, sign, neutral, type Army } from '../src/game/model'
import { doctrine } from '../src/game/doctrine'

// Deliberately symmetric fight on the main bridge. Both armies use the
// same branch, with the same health and firepower. Compare both seats,
// report actual opposing contact and impact, and right-censor survivors.
function cross(size: Army, path: Path, seed: number, escort: boolean) {
  const g = new Battle(size, 1, { plans: [defaultPlan(), defaultPlan()], seed })
  const b = g.basin!,
    observer = observe(g)
  b.creatures = []
  b.wild.schedule('merchant', 90)
  const primary = family(path)
  for (const s of SIDES) {
    const t = b.teams[s],
      h = g.heroes[s],
      dir = sign(s)
    Object.assign(t, { primary, path, era: 3, points: 228, native: true, phase: 2 })
    const x = (v: number) => (s ? 3320 - v : v)
    b.land.add(s, -1, LANDMARKS[FAMILIES.indexOf(primary)], { x: x(113), y: 602 }, true)
    b.land.add(s, -1, FINALS[PATHS.indexOf(path)], { x: x(210), y: 602 }, true)
    Object.assign(h, { x: MID.x - dir * 247, y: MID.y })
    const units = b.units(s).slice(0, size)
    const lead = units.shift()!
    b.train(lead, majorFor(path))
    lead.x = MID.x - dir * 216
    lead.y = MID.y - 31 * dir
    const roster = doctrine(t, 2, size - 1, false)
    let index = 0
    for (const [role, count] of roster) for (let j = 0; j < count; j++) b.train(units[index++], role)
    const rows = Math.ceil(Math.sqrt(1.6 * size))
    units.sort((a, b) => TYPES[a.kind].reach - TYPES[b.kind].reach)
    for (const [j, u] of units.entries()) {
      u.x = MID.x - dir * (169 + 23 * Math.floor(j / rows))
      u.y = MID.y + dir * ((j % rows) - (rows - 1) / 2) * 19
    }
    g.army.reserves[s] = 0
    g.input(s, { ...neutral(), auto: true, aim: s ? Math.PI : 0, order: escort ? 'follow' : 'charge' })
  }
  for (let i = 0; i < 26 * 60; i++) {
    if (i % 6 === 0 && i) {
      for (const s of SIDES) {
        const h = g.heroes[s],
          dir = sign(s),
          clock = i / 60
        // A manually directed escort pushes, withdraws under fire and
        // pushes again. Both commanders still attack in the Charge tests.
        const left = dir * (MID.x - h.x)
        const dx = escort && clock > 8 && clock < 13 ? (left < 245 ? -0.36 : 0) : left > 28 ? 0.36 : 0
        g.input(s, { ...neutral(), aim: s ? Math.PI : 0, auto: true, dx: dx * dir })
      }
    }
    g.advance(false)
    g.fx.length = 0
    if (i % 30 === 29) observer.sample()
  }
  for (const s of SIDES) {
    const t = observer.result(s),
      d = t.deployments[0]
    console.log(
      JSON.stringify({
        size,
        path,
        seed,
        escort,
        s,
        ...d,
        remaining: g.army.count(g.heroes[s]),
        controlled: g.heroes[s].slot === d.slot,
        end: g.tick / 60,
      }),
    )
  }
}
const size = Number(process.argv[2] ?? 100) as Army
for (const seed of (process.argv[3] ?? '127').split(',').map(Number))
  for (const path of PATHS) for (const escort of [false, true]) cross(size, path, seed, escort)
