// Matched whole games use PACE_WORKS=manual, auto or improve. The only
// policy changes are the same requests a player can make at the start.
import assert from 'node:assert/strict'
import type { Battle } from '../src/game/battle'
import { worksOrder } from '../src/game/map'
import { SIDES, type Side } from '../src/game/model'
import type { Building, Structure } from '../src/game/content'

export function observeWork(game: Battle, mode: string) {
  const b = game.basin!
  const modes = mode.split('/')
  assert(modes.length <= 2 && modes.every(m => ['manual', 'auto', 'improve'].includes(m)))
  for (const s of SIDES) {
    const mode = modes[s] ?? modes[0]
    if (mode !== 'auto') b.land.request(s, worksOrder(b, -1, mode === 'manual' ? 'repairOff' : 'upgradeOn'))
    const m = b.teams[s].maintenance
    assert.equal(m.auto, mode !== 'manual')
    assert.equal(m.improve, mode === 'improve')
  }
  const stats = SIDES.map(() => ({
    seconds: 0,
    upgrading: 0,
    interrupted: 0,
    completed: 0,
    improved: 0,
    first: 0,
    largestQueue: 0,
    exposed: 0,
  }))
  type Claim = { post: Structure; serial?: number; kind: Building; repair: boolean }
  const current: (Claim | undefined)[] = []
  function sample() {
    if (game.tick % 2) return
    for (const s of SIDES) {
      const m = b.teams[s].maintenance,
        r = stats[s],
        old = current[s]
      if (b.exposed(s)) r.exposed++
      if (old) {
        const p = old.post
        if (p.owner !== s || p.vacant || p.serial !== old.serial || !p.upgrade) {
          if (
            p.owner === s &&
            !p.vacant &&
            p.serial === old.serial &&
            p.hp === p.max &&
            p.kind === old.kind
          ) {
            if (old.repair) r.completed++
            else r.improved++
          } else r.interrupted++
          current[s] = undefined
        }
      }
      let waiting = 0,
        working = 0
      for (const id in m.queue) {
        if (m.queue[+id] === 'skip') continue
        const p = b.buildings[+id]
        assert(p.owner === s && !p.vacant)
        if (p.worker < 0 || !p.upgrade) {
          waiting++
          continue
        }
        assert(++working === 1)
        assert(p.progress === 1 && !p.clear && p.down <= 0)
        assert(b.units(s)[p.worker]?.duty === p)
        if (!current[s])
          current[s] = { post: p, serial: p.serial, kind: p.upgrade, repair: p.kind === p.upgrade }
        r.first ||= game.tick
        r.seconds++
        if (p.kind !== p.upgrade) r.upgrading++
      }
      r.largestQueue = Math.max(r.largestQueue, waiting)
    }
  }
  const sec = (ticks: number) => Math.round(ticks / 3) / 10
  return {
    sample,
    result: (s: Side) => {
      const r = stats[s]
      return {
        ...r,
        mode: modes[s] ?? modes[0],
        first: sec(r.first / 2),
        seconds: sec(r.seconds),
        upgrading: sec(r.upgrading),
        exposed: sec(r.exposed),
      }
    },
  }
}
