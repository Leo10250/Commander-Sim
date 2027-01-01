import type { Basin } from './basin'
import type { DeedSource, TeamView } from './content'
import { validLook } from './appearance'
import { dist2, type Fighter, type Vec } from './model'
import { ADVENTURE_RANKS, adventureRank, maxDeeds } from './skillRules'
import { killsPerDeed, validBuild } from './talents'
import { healthCap, staminaCap } from './vitals'

// The active seat also has a ledger. The remote captain exposes their
// level but never their private quest log or inventory.
export function validProgress(h: Fighter, team?: TeamView) {
  if (h.look !== undefined && !validLook(h.look)) return false
  if (h.growth === undefined) return h.talents === undefined && h.battleMarks === undefined && !team
  if (!Number.isInteger(h.growth) || h.growth < 0 || h.growth > ADVENTURE_RANKS.length || !validBuild(h)) return false
  if (h.battleMarks !== undefined && (!Number.isInteger(h.battleMarks) || h.battleMarks < 0 ||
      h.battleMarks > maxDeeds * killsPerDeed)) return false
  return !team || team.adventurer === true && team.mastery === h.growth && Number.isInteger(team.renown) &&
    team.renown >= 0 && team.renown <= maxDeeds && adventureRank(team.renown) === team.mastery
}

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
    return (this.b.game.seatId?'guest:':'')+(source === 'victory' ? 'defense' : source) + ':' + key
  }

  private present(place: Vec) {
    const h=this.b.game.heroes[0]
    return h.hp>0 && !h.back && h.slot===-1 && dist2(h,place)<550**2
  }

  defend(town: number, place: Vec, fieldBattle=false) {
    const game=this.b.game
    const source=fieldBattle?'victory':'defense'
    if(game.partner&&!this.b.realms)game.withPartner(()=>{
      if(this.present(place))this.achieve(source,town)
    })
    if (this.present(place)) return this.achieve(source,town,!fieldBattle)
  }

  // Someone else can land the last blow. Count the party's recent involvement
  // at this camp, even if their individual opponent died first.
  engage(site: number) {
    this.contested.set(this.b.game.seatId?-site-1:site,this.b.game.tick)
  }

  cleared(site: number, place: Vec) {
    const game=this.b.game
    const reward=()=>{
      const key=game.seatId?-site-1:site,at=this.contested.get(key)
      this.contested.delete(key)
      if(at!==undefined&&game.tick-at<60*10&&this.present(place))this.achieve('stronghold',site)
    }
    reward()
    if(game.partner)game.withPartner(reward)
  }

  // Only a real defeat earns progress. Respawning guards have a stable ID,
  // troop replacements have a new service serial, and both are seat-private.
  vanquish(kind: 'mob' | 'soldier', serial: number) {
    const h = this.b.game.heroes[0]
    const mark = 'defeat:' + this.b.game.seatId + ':' + kind + ':' + serial
    if (!h.hp || h.back || h.slot !== -1 || h.growth === undefined ||
        h.growth >= ADVENTURE_RANKS.length || this.completed.has(mark)) return
    this.completed.add(mark)
    h.battleMarks = (h.battleMarks ?? 0) + 1
    if (h.battleMarks % killsPerDeed === 0) this.achieve('battle', h.battleMarks)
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
