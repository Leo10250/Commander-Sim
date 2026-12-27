import { field } from '../tests/fixture'
import { family, FAMILIES, FINALS, LANDMARKS, PATHS, TYPES, type Path } from '../src/game/content'
import { census } from '../src/game/doctrine'
import { pack, unpack } from '../src/game/wire'
import type { Army } from '../src/game/model'

// Separate opportunity from losses. Use real projects, workers, clocks,
// training, native deployment and capture limits. No opposing army enters
// the village. Each interval begins at operational completion.
export function roster(n: Army, path: Path) {
  const { game, b, blue, tick, input, left } = field(n, {}, 'merchant', 127)
  b.creatures = []
  const series: unknown[] = []
  const sample = (stage: string, time: number) => {
    const f = unpack(pack(game)),
      data = census(f, 0)
    const kinds = Object.fromEntries(data.counts)
    series.push({
      stage,
      seconds: time,
      era: blue.era + 1,
      phase: blue.phase,
      n: data.total,
      armed: data.armed,
      branch: data.branch,
      pct: Math.round((data.armed * 1000) / data.total) / 10,
      kinds,
      major: left[blue.major]?.kind,
    })
  }
  sample('tribal', 0)
  blue.points = 100
  tick(4)
  const milestones = [LANDMARKS[FAMILIES.indexOf(family(path))], FINALS[PATHS.indexOf(path)]]
  for (const [i, action] of milestones.entries()) {
    if (i === 1) {
      blue.points = 162
      tick(4)
    }
    input({ project: { action, target: -1 } })
    for (let k = 0; k < 70 && blue.phase === i; k++) tick(30)
    if (blue.phase !== i + 1) throw Error('No completed landmark ' + action)
    const phase = i === 0 ? 'family' : 'branch'
    sample(phase, 0)
    for (let s = 5; s <= 30; s += 5) {
      tick(300)
      sample(phase, s)
    }
  }
  blue.points = 228
  tick(4)
  sample('powers', 0)
  for (let s = 5; s <= 90; s += 5) {
    tick(300)
    sample('powers', s)
  }
  const u = left[blue.major]
  if (!u || !TYPES[u.kind].major) throw Error('No deployment')
  b.fight.hurt(u, 99999, b.units(1)[0])
  tick(300)
  sample('loss', 5)
  return { size: n, path, series }
}
for (const n of [40, 100, 250] as const) for (const path of PATHS) console.log(JSON.stringify(roster(n, path)))
