// Diagnostic observer for one dense game. Wrap methods on this fixture's
// own objects only. Timings are nested and include the probes themselves.
// Compare a raw-state trace before interpreting results. Never use timed
// values from this build for the gate or subtract one tail from another.
import type { Basin } from '../src/game/basin'
import { SIDES } from '../src/game/model'

const percentile = (samples: number[]) => {
  const sorted = samples.toSorted((a, b) => a - b)
  return [0.5, 0.95, 0.99, 1].map(
    (q) => +sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(3),
  )
}
export function loadPhases(b: Basin) {
  const army = b.game.army,
    nav = b.navigation
  const rows: Record<string, number>[] = []
  let step: Record<string, number> = {}
  const add = (name: string, value = 1) => {
    step[name] = (step[name] ?? 0) + value
  }

  function time(obj: object, key: string, name = key) {
    const original = Reflect.get(obj, key)
    if (typeof original !== 'function') throw Error('Invalid phase ' + key)
    Reflect.set(obj, key, (...args: unknown[]) => {
      const at = performance.now()
      const answer = original.apply(obj, args)
      add(name, performance.now() - at)
      return answer
    })
  }
  time(b, 'before')
  time(b.wild, 'advance', 'wild')
  time(b.wild, 'choose', 'wildTargets')
  time(b.wild, 'spaceTide')
  time(b.disruption, 'settle', 'productionOutlook')
  if (b.muster) time(b.muster, 'settle', 'admissions')
  time(b.fight, 'update', 'weapons')
  time(b.land, 'update', 'construction')
  const safety = Reflect.get(b.land, 'safety')
  if (safety) time(safety, 'update', 'safety')
  time(nav, 'refresh', 'barriers')
  time(b, 'maneuver')
  time(army, 'separate')
  time(army, 'move')
  time(b, 'after')
  const cuts = nav.cuts.bind(nav)
  nav.cuts = (...args) => {
    add('lineTests')
    return cuts(...args)
  }
  const walk = nav.walk.bind(nav)
  nav.walk = (...args) => {
    const start = performance.now()
    const next = walk(...args)
    add('walkCalls')
    if (next !== args[1]) add('detours')
    add('walk', performance.now() - start)
    return next
  }
  const nearby = army.nearby.bind(army)
  army.nearby = (p, r, visit, side) => {
    add('queries')
    let n = 0
    nearby(p, r, (u, d) => {
      n++
      visit(u, d)
    }, side)
    add('candidates', n)
    step.maxQuery = Math.max(step.maxQuery ?? 0, n)
  }
  const blocked = b.fight.blocked.bind(b.fight)
  b.fight.blocked = (...args) => {
    add('lineOfSight')
    return blocked(...args)
  }
  const seen = new WeakSet<object>()
  const changingGoals = new WeakMap<object, number>()
  let previous = nav['old']
  return {
    begin() {
      step = {}
    },
    finish() {
      // The final separation pass leaves the grid linked for all occupants.
      if (b.game.tick % 2 === 0) {
        if (previous !== nav['old']) {
          add('geometryChanges')
          previous = nav['old']
        }
        let max = 0
        for (let i of army['head']) {
          let occupied = 0
          while (i >= 0) {
            occupied++
            i = army['link'][i]
          }
          if (occupied > max) max = occupied
        }
        step.maxCell = max
        for (const side of SIDES) {
          const route = nav['routes'][side]
          if (route) {
            add('cached', route.fields.size)
            for (const flow of route.fields.values()) {
              if (!seen.has(flow)) {
                seen.add(flow)
                add('newFields')
              }
            }
          }
          for (const u of b.units(side)) {
            if (!u.hp) continue
            // A change of steering direction is measured independently of
            // an attack. It can be caused by separation or a new objective.
            if (u.vx || u.vy) {
              const dir = Math.atan2(u.vy, u.vx)
              const prior = changingGoals.get(u)
              if (prior !== undefined && Math.cos(dir - prior) < 0) add('reversals')
              changingGoals.set(u, dir)
            }
          }
        }
        step.tick = b.game.tick
        rows.push(step)
      }
    },
    result() {
      const names = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => k !== 'tick')
      const byPhase = Object.fromEntries(
        names.map((key) => {
          const a = rows.map((r) => r[key] ?? 0)
          return [key, { total: +a.reduce((p, x) => p + x, 0).toFixed(3), percentiles: percentile(a) }]
        }),
      )
      const cost = (r: typeof step) => r.before + r.maneuver + r.move + r.after
      const hotspots = rows.toSorted((a, b) => cost(b) - cost(a)).slice(0, 6)
      return { steps: rows.length, byPhase, hotspots }
    },
  }
}
