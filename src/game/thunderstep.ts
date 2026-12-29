import type { Basin } from './basin'
import type { Dispatch } from './content'
import { dist2, type Fighter } from './model'

export function canLeap(h: Fighter, q: Dispatch | null) {
  return !!(h.hp && h.slot < 0 && !h.back && q && q.banner?.planted !== undefined &&
    q.mission !== 'return' && dist2(h,q) > 240 ** 2)
}

// A planted standard is both a defense and a landing point. The column
// keeps its own orders and has to make the journey on foot.
export function thunderstep(b: Basin, id: number) {
  const game = b.game, h = game.heroes[0], team = b.teams[0], q = team.squads[id - 1]
  if (b.journey?.leap === false || !q || !canLeap(h, q)) return false
  team.returningAt = undefined
  h.x = q.x
  h.y = q.y
  b.constrain(h, 0)
  h.invuln = Math.max(h.invuln, 1)
  const reach = 188 ** 2
  for (const u of b.units(1)) if (u.hp && dist2(u,h) < reach && b.fight.hurt(u,145,h,true)) h.kills++
  for (const m of b.creatures) if (m.hp && dist2(m,h) < reach && b.wild.damage(m,145,0,true,true)) h.kills++
  const rival = game.heroes[1]
  if (rival.hp && dist2(rival,h) < reach) {
    game.hitHero(rival,h,145,170,'special')
    if (!rival.hp && !rival.back) b.gain(0)
  }
  b.survey[0].refresh(b,0)
  return true
}
