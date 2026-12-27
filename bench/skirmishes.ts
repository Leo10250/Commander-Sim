import { field } from '../tests/fixture'
import { FAMILIES, FINALS, LANDMARKS, PATHS, TYPES, family, type Path } from '../src/game/content'
import { MID, SIDES, sign, type Army, type Side } from '../src/game/model'
import { doctrine } from '../src/game/doctrine'

// Controlled ordinary-army comparison. No commander, native major, recruits
// or random event intervenes during this short exchange. Use both seats at the
// same crossing and test open ground separately. Not a match win forecast.
function clash(size: Army, a: Path, b: Path, seed: number, bridge: boolean) {
  const { game, b: basin, input, tick } = field(size, {}, undefined, seed)
  basin.creatures = []
  basin.wild.schedule('merchant', 90)
  const initial = [0, 0]
  const center = bridge ? MID.x : 1040
  for (const s of SIDES) {
    const path = s ? b : a,
      primary = family(path)
    const t = basin.teams[s]
    Object.assign(t, { primary, path, phase: 2, era: 3, native: true, points: 228 })
    const x = (v: number) => (s ? 3320 - v : v)
    basin.land.add(s, -1, LANDMARKS[FAMILIES.indexOf(primary)], { x: x(113), y: 602 }, true)
    basin.land.add(s, -1, FINALS[PATHS.indexOf(path)], { x: x(210), y: 602 }, true)
    const units = basin.units(s).slice(0, size)
    const plan = doctrine(t, 2, size, false)
    let i = 0
    // Deterministic near-front and back ranks, matching positions in both seats.
    // Train a fixed roster and place melee in front of artillery.
    for (const [k, count] of [...plan].sort(([a], [b]) => TYPES[a].reach - TYPES[b].reach)) {
      for (let n = 0; n < count; n++) basin.train(units[i++], k)
    }
    units.sort((a, b) => TYPES[a.kind].reach - TYPES[b.kind].reach)
    const depth = Math.ceil(Math.sqrt(size * 1.5))
    for (const [j, u] of units.entries()) {
      u.x = center - sign(s) * (150 + 23 * Math.floor(j / depth))
      u.y = (bridge ? MID.y : 1520) + ((j % depth) - (depth - 1) / 2) * 20
      initial[s] += u.hp
    }
    game.army.reserves[s] = 0
    input({ order: 'charge' }, s)
  }
  const strength = (s: Side) => {
    const survivors = basin.units(s).filter((u) => u.hp)
    return { n: survivors.length, hp: Math.round((100 * survivors.reduce((n, u) => n + u.hp, 0)) / initial[s]) }
  }
  tick(9 * 60)
  const earlier = SIDES.map(strength)
  tick(9 * 60)
  return { size, a, b, seed, bridge, earlier, end: SIDES.map(strength) }
}
const size = Number(process.argv[2] ?? 100) as Army
for (const seed of (process.argv[3] ?? '127').split(',').map(Number))
  for (const bridge of [true, false]) {
    for (const a of PATHS)
      for (const b of PATHS) if (a !== b) console.log(JSON.stringify(clash(size, a, b, seed, bridge)))
  }
