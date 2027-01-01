import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Structure } from './content'
import type { FrontierTown } from './frontier'
import { dist2, foe, type Fighter, type Side, type Vec } from './model'

// The AI has its own faction. In a war the two human companies also fight
// each other. Use persistent captains, since the active seat changes mid-tick.
export function kingdomOf(b: Basin, source?: Vec): Side | undefined {
  const game = b.game
  if (!b.realms || !source) return
  if (source === game.heroes[0]) return game.seatId
  if (source === game.partner) return foe(game.seatId)
  if ('formation' in source) {
    const soldier = source as Infantry
    if (soldier.side === 0) return soldier.captain
  }
  if ('site' in source && 'owner' in source && source.owner === 0)
    return 'culture' in source ? b.realms.owner(source as FrontierTown) : b.realms.buildingOwner(source as Structure)
  if ('posted' in source && source.posted && 'home' in source && typeof source.home==='number')
    return b.realms.owner(b.frontier!.towns[source.home])
  // Opening projects (notably the watchtower) are separate from regular posts.
  if ('town' in source && typeof source.town === 'number' && 'done' in source && 'start' in source)
    return b.realms.owner(b.frontier!.towns[source.town])
}

export function enemyKingdom(b: Basin, source?: Vec): Side | undefined {
  if (b.game.kingdoms !== 'war') return
  const owner = kingdomOf(b, source)
  if (owner !== undefined) return foe(owner)
}

export function rivalInRange(b: Basin, post: Structure | FrontierTown, radius: number, mark?: Vec) {
  const rival = enemyKingdom(b, post)
  if (rival === undefined) return mark
  let best = mark ? dist2(mark, post) : radius ** 2
  const hero = b.game.captain(rival)
  if (hero.hp && dist2(hero, post) < best) {
    mark = hero
    best = dist2(hero, post)
  }
  b.game.army.nearby(post, radius, (u, d) => {
    if (u.captain === rival && d < best) {
      mark = u
      best = d
    }
  }, 0)
  return mark
}

export function rivalBuilding(b: Basin, post: Structure, rival: Side | undefined) {
  return rival !== undefined && post.owner === 0 && b.realms?.buildingOwner(post) === rival
}

export function enemyTroops(b: Basin, hero: Fighter) {
  const rival = enemyKingdom(b, hero)
  const troops = b.units(foe(hero.side))
  if (rival === undefined) return troops
  return troops.concat(b.units(0).filter(u => u.hp && u.captain === rival))
}

export function enemyHeroes(b: Basin, hero: Fighter) {
  const rival = enemyKingdom(b, hero)
  return b.game.fighters.filter(h => h.side !== hero.side || (rival !== undefined && b.game.ownerOf(h) === rival))
}
