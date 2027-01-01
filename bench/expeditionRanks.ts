import type { Battle } from '../src/game/battle'
import { kindIndex, MILESTONES, type Kind } from '../src/game/content'
import { SIDES } from '../src/game/model'
import { rosterLimit } from '../src/game/muster'
import { deployTrial } from '../src/game/warTrial'

// Seed the same live, crowned kingdom in the worker and the node benchmark.
// Both human companies march together. The rival army and world AI stay active.
export function expeditionRanks(game: Battle, count: number, clash = false) {
  const b = game.basin!
  deployTrial(game, 'council')
  if (!game.partner || !b.journey!.found(kindIndex.healer)) throw Error('Expected a co-op council')
  const roles: Kind[] = ['shield','knight','archer','pike','healer','cavalry','archer','armored']
  const front = 2440
  Object.assign(game.heroes[0], {x:front, y:1450})
  Object.assign(game.partner, {x:front, y:1530})
  for (const side of SIDES) {
    const team = b.teams[side], m = team.muster!
    team.era = 3
    team.points = MILESTONES[3]
    team.cap = b.fieldLimit(side)
    const troops = b.units(side)
    if (count > troops.length) throw Error('Roster too small')
    for (let i = 0; i < count; i++) {
      const u = troops[i]
      const point = {
        x: side ? (clash ? front + 125 : 5250) + Math.floor(i / 20) * 25 : front - 60 - Math.floor(i / 20) * 25,
        y: (side && !clash ? 6500 : 1490) + ((i % 20) - 10) * 25,
      }
      if (i >= rosterLimit(3,m)) {
        m.paid++
        team.supply.produced++
        b.arrive(u, 0, point)
      } else {
        if (i === m.entered) m.entered++
        b.enlist(u, point)
      }
      if (!side) u.captain = i % 2 ? 1 : 0
      b.train(u, roles[i % roles.length])
    }
    m.staged = 0
    b.strengths[side] = count
    team.ground = b.onGround(side)
  }
  game.army.refreshRoster(b)
  b.journey!.banners!.refresh()
  if (clash) for (const hero of game.fighters) game.commandArmy(hero, 'charge')
}
