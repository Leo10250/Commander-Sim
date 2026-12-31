import type { Basin } from './basin'
import type { DeedSource } from './content'
import { dist2, type Vec } from './model'
import { ADVENTURE_RANKS } from './skillRules'
import { healthCap, staminaCap } from './vitals'

/** Personal, once-per-world accomplishments. Combat still fills the horn independently. */
export class HeroGrowth {
  private readonly completed = new Set<string>()
  private readonly contested = new Map<number, number>()

  constructor(private b: Basin) {
    const h = b.game.heroes[0]
    b.teams[0].adventurer = true
    h.growth = 0
    h.hp = healthCap(0)
  }

  available(source: DeedSource, key: string | number) {
    return this.b.teams[0].mastery < ADVENTURE_RANKS.length && !this.completed.has(this.id(source,key))
  }

  private id(source: DeedSource, key: string | number) {
    // A rival army can break on the same tick as the town defense resolves.
    return (source === 'victory' ? 'defense' : source) + ':' + key
  }

  private present(place: Vec) {
    const h=this.b.game.heroes[0]
    return h.hp>0 && !h.back && h.slot===-1 && dist2(h,place)<550**2
  }

  defend(town: number, place: Vec, fieldBattle=false) {
    if (this.present(place)) return this.achieve(fieldBattle?'victory':'defense',town,!fieldBattle)
  }

  // Someone else can land the last blow. Count the party's recent involvement
  // at this camp, even if their individual opponent died first.
  engage(site: number) {
    this.contested.set(site,this.b.game.tick)
  }

  cleared(site: number, place: Vec) {
    const at=this.contested.get(site)
    this.contested.delete(site)
    if (at!==undefined && this.b.game.tick-at<60*10 && this.present(place))
      this.achieve('stronghold',site)
  }

  // When the original reward already has a receipt, append progress there.
  // A new technique always gets a dedicated explanation.
  achieve(source: DeedSource, key: string | number, attached = false) {
    if (!this.available(source, key)) return
    const b = this.b, h = b.game.heroes[0], t = b.teams[0], rank = t.mastery
    this.completed.add(this.id(source,key))
    const total = ++t.renown
    if (total === ADVENTURE_RANKS[rank]) {
      h.growth = t.mastery = rank + 1
      // Preserve missing health. A downed commander or a possessed soldier
      // receives the new caps when the commander returns.
      if (h.hp && !h.back && h.slot === -1) {
        h.hp += healthCap(rank + 1) - healthCap(rank)
        h.stamina += staminaCap(rank + 1) - staminaCap(rank)
      }
      const promotions = t.promotions ??= []
      promotions.push([b.game.tick, 1, source])
      b.journey!.report({ kind:'promotion', rank:rank + 1, source, gain:1, deeds:total })
    } else if (!attached) b.journey!.report({ kind:'milestone', source, total })
    return total
  }
}
