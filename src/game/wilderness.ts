import { cityEnemy, independentCity, takeCity, type CityKind } from './cityStates'
import { siegeSeconds, wardensHere } from './townDefense'
import { atlas, BANK, CROSSINGS, PIERS, stream } from './atlas'
import { defendAerie, imprint } from './aerie'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { watchfires } from './beacons'
import { TYPES, type BasinView, type Creature, type Mob, type Owner, type Zone } from './content'
import { CAMPS, FIELD, MID, SIDES, clamp, dist2, facing, homeSign, type Fighter, type Side, type Vec } from './model'
import { healHero } from './vitals'
import { enemyHeroes, enemyTroops } from './kingdomCombat'
import { hunting, huntingRoads, scoutSlot } from './roadHunts'

export const CLAIM_RADIUS = 118
export const WILD_AGGRO = 390
export const SPRING_RADIUS = 200
export const STARFALL_RADIUS = 67
export const STARFALL_REACH = 340
// At most five per site (the persistent guard ID stride in Encounters).
// All 91 guards can coexist with a full late Blood Moon on the same wire.
const guards = { cache: 0, spring: 0, camp: 4, lair: 5, stockade: 5, roost: 2, caldera: 3 } as const
type Kind = keyof typeof guards
export type WildPlace = Vec & { kind: Kind; city?: CityKind }
export type WildState = { guards: number; owner: Owner; claim: Owner; progress: number; at: number; trained: number }
export const wildTier = { cache: 0, spring: 0, camp: 1, lair: 1, stockade: 2, roost: 3, caldera: 4 } as const
export const wildReward = { camp: 'outrider', lair: 'wolfRider', stockade: 'giant', roost: 'fireDrake', caldera: 'fireDrake' } as const
export const wildRecruits = (kind: Kind) => kind === 'roost' ? 2 : 4

let seed = -1
let places: WildPlace[] = []
let settled: WildPlace[] | undefined
// Only landmark identity and geography are public seed data. Claims and the
// surviving guards are host-owned, separate from seasonal world events.
// A fallen royal camp is a new settlement in this world only. Keep all
// seeded landmarks and their stable guard, reward and save indices intact.
export function wildPlaces(world?: { wilderness?: readonly WildState[] }): readonly WildPlace[] {
  const base = seededPlaces()
  if (!world?.wilderness || world.wilderness.length <= base.length) return base
  return settled ??= [...base, { ...CAMPS[1], kind: 'camp' }]
}

function seededPlaces(): readonly WildPlace[] {
  if (seed === atlas.key) return places
  seed = atlas.key
  settled = undefined
  const rand = stream(seed ^ 0x46b5e071)
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]
  const signs = [-1, 1]
  places = []
  const counts = { cache: 12, spring: 8, camp: 6, lair: 6, stockade: 5, roost: 3, caldera: 2 }
  const add = (kind: Kind, p: Vec) => {
    places.push({ kind, x: Math.round(p.x), y: Math.round(p.y) })
    counts[kind]--
  }
  // One safe, visible find just beyond either gate. Aim away from the first
  // village so there is a branch in the approach right from the opening.
  for (const s of SIDES) {
    const c = CAMPS[s]
    const angle = (.42 + rand() * .28) * (atlas.sites[s].y < c.y ? 1 : -1)
    add('cache', { x: c.x + homeSign(s) * (170 + Math.cos(angle) * 434), y: c.y + Math.sin(angle) * 434 })
  }
  const passes = CROSSINGS.filter(y => y !== MID.y && y !== atlas.sites[2].y && y !== atlas.sites[3].y)
  const refuge = pick(passes)
  const fires = watchfires()
  const clear = (p: Vec, hostile: boolean, distance = 660) =>
    p.x >= 185 && p.x <= FIELD.width - 185 && p.y >= 185 && p.y <= FIELD.height - 185 &&
    Math.abs(p.x - MID.x) >= BANK + 167 &&
    !(hostile && Math.abs(p.y - refuge) < 500 && Math.abs(p.x - MID.x) < 1060) &&
    !CAMPS.some(c => dist2(c, p) < (hostile ? 1300 : 830) ** 2) &&
    !atlas.sites.some((v, i) => dist2(v, p) < (hostile ? i < 2 ? 805 : 525 : 358) ** 2) &&
    !PIERS.some(v => dist2(v, p) < 345 ** 2) &&
    !fires.some(v => dist2(v, p) < 308 ** 2) &&
    !places.some(v => dist2(v, p) < distance ** 2)

  // Leave one outer ford clear. Most other crossings have a defended
  // approach. The extra leg around a pack gives scouting real value.
  for (const y of CROSSINGS) {
    if (y === refuge) continue
    for (let i = 0; i < 48; i++) {
      const p = { x: MID.x + pick(signs) * (307 + rand() * 633), y: y + (rand() - .5) * 424 }
      if (!clear(p, true)) continue
      // Reserve a patrol of each kind for the roads out of each home.
      add(counts.lair <= 2 ? 'camp' : counts.camp <= 2 ? 'lair' :
        y === MID.y ? 'camp' : pick(['lair', 'camp'] as const), p)
      break
    }
  }
  // Intercept a straight rush, even when both camps share a bank. Favor
  // road forks on the way out beyond each homeland's own village.
  const roads = atlas.trails.flatMap(t => t.points)
  for (const s of SIDES) {
    const a = CAMPS[s], b = CAMPS[1 - s], d = Math.sqrt(dist2(a, b))
    for (let j = 0; j < 48; j++) {
      const t = (1410 + rand() * Math.min(1210, d / 2 - 1410)) / d
      const p = { x: a.x + (b.x - a.x) * t + (rand() - .5) * 310, y: a.y + (b.y - a.y) * t + (rand() - .5) * 310 }
      if (!clear(p, true)) continue
      add('lair', p)
      break
    }
    const candidates = roads.filter(p => clear(p, true)).sort((p, q) => dist2(p, a) - dist2(q, a))
    if (candidates.length) add('camp', pick(candidates.slice(0, 5)))
  }
  // Roll deep country independently each match. Space out the two
  // calderas, then place lesser threats on the approaches. Neither a
  // first village nor the direct march to it can overlap a hazard ring.
  for (const kind of ['caldera', 'roost', 'stockade', 'camp', 'lair', 'spring', 'cache'] as const) {
    const tier = wildTier[kind]
    const setback = [0, 1300, 1860, 2420, 3100][tier]
    while (counts[kind] > 0) {
      let best: Vec | undefined, score = -1
      for (let j = 0; j < 160; j++) {
        const p = { x: Math.round(190 + rand() * (FIELD.width - 380)), y: Math.round(190 + rand() * (FIELD.height - 380)) }
        if (CAMPS.some(c => dist2(c, p) < setback ** 2)) continue
        if (!clear(p, !!guards[kind], 605)) continue
        const nearest = Math.min(...places.map(q => dist2(q, p)))
        const value = tier === 4
          ? Math.min(nearest, 1550 ** 2) + Math.min(4000 ** 2, ...places.filter(q => q.kind === 'caldera').map(q => dist2(q,p)))
          : nearest
        if (value > score) { best = p; score = value }
      }
      if (!best) break
      add(kind, best)
    }
  }
  if(atlas.borderlands){
    // Survey a river port and hill fort on opposite banks. Neither can
    // displace the opening rescue or renumber an original wilderness site.
    const roll=stream(atlas.seed^0x452ff82)
    const side=roll()<.5?1:-1
    for(const city of ['harbor','citadel'] as const){
      const deep=city==='citadel',bank=deep?-side:side
      const target=FIELD.height*(deep?.76:.24)
      const nearby=[...atlas.sites.slice(0,2),...places.filter(q=>q.kind==='camp'||q.kind==='stockade')]
        .filter(q=>Math.sign(q.x-MID.x)===bank)
      let choice:Vec|undefined,score=-Infinity
      for(let pass=0;pass<3&&!choice;pass++){
        for(let i=0;i<450;i++){
          const width=deep||pass?MID.x-1080:1660
          const p={x:Math.round(MID.x+bank*(530+roll()*width)),y:Math.round(510+roll()*(FIELD.height-1020))}
          if(!clear(p,true,pass===0?990:pass===1?800:640))continue
          const nearest=Math.min(...places.map(q=>Math.sqrt(dist2(q,p))))
          const trade=Math.min(3800,...nearby.map(q=>Math.sqrt(dist2(q,p))))
          const value=Math.min(1480,nearest)-Math.abs(p.y-target)*.22-Math.abs(trade-1670)*.24+
            (deep?.07:-.25)*Math.abs(p.x-MID.x)
          if(value>score){choice=p;score=value}
        }
      }
      if(!choice)throw new Error('No independent city site')
      places.push({...choice,kind:'camp',city})
    }
  }
  return places
}

// Permanent claims already travel with each snapshot, including reconnects.
export function starfallCount(state: readonly WildState[] | undefined, s: Side, sites?: readonly WildPlace[], owns?: (i:number)=>boolean) {
  if (!state) return 0
  sites ??= wildPlaces()
  let count = 0
  for (let i = 0; i < state.length; i++) {
    if (state[i].owner === s && sites[i]?.kind === 'caldera' && (!owns || owns(i))) count = count ? 5 : 3
  }
  return count
}

export function localStarfall(v:BasinView|undefined, s:Side) {
  const other = !s && v?.journey?.realms?.otherWild
  return starfallCount(v?.wilderness, s, undefined, other ? i=>!other.includes(i) : undefined)
}

type Target = Fighter | Infantry
export type WildGuard = { place: number; slot: number; target?: Target; next: number; contact?:Vec; regroup?:number }
// Derive the matriarch's crest from the same stable ID on both screens,
// including a rejoin in the middle of combat. The encounter stream is separate.
export const WILD_ID = 80000
export const wildId = (guard: WildGuard) => WILD_ID + guard.place * 5 + guard.slot
// Stable IDs and positions already travel on both seats' ordinary frames.
// A migration drake, a mount or a roaming event wolf has no den to patrol.
export function huntingFrom(m:Mob,sites:readonly WildPlace[]){
  if(!m.hp||m.id<WILD_ID||(m.kind!=='wolf'&&m.kind!=='drake')||!scoutSlot(m.kind==='drake',m.id%5))return
  const i=Math.floor((m.id-WILD_ID)/5),p=sites[i]
  if(!p||(m.kind==='wolf'?p.kind!=='lair':p.kind!=='roost'&&p.kind!=='caldera'))return
  if(dist2(m,p)>(WILD_AGGRO+70)**2)return i
}
export const raiderBow = (id: number) => id >= WILD_ID && id % 5 < 2
export const matriarch = (id: number) => id >= WILD_ID && id % 5 === 0 &&
  wildPlaces()[(id - WILD_ID) / 5]?.kind === 'caldera'
type Spawn = (kind: Creature, p: Vec, guard: WildGuard) => Mob
// Growth has a complete range of fixed threats from the very first frame.
// Larger fixed-army lobbies keep their own difficulty setting.
const sizeTier = (b: Basin) => b.game.growth || b.game.size < 100 ? 0 : b.game.size < 250 ? 1 : 2
const guardKind = { camp: 'raider', lair: 'wolf', stockade: 'invader', roost: 'drake', caldera: 'drake' } as const
const health = { camp: 262, lair: 186, stockade: 340, roost: 1370, caldera: 1580 }

export class Wilderness {
  private places = wildPlaces()
  private readonly awake = new Set<number>()
  private readonly nextRecruit: number[] = []
  private readonly claimants: (Side | undefined)[] = []
  claimant(i:number) { return this.claimants[i] }
  readonly state: WildState[] = this.places.map(p => ({
    guards: p.city?0:guards[p.kind], owner: -1, claim: -1, progress: 0, at: 0, trained: 0,
  }))

  occupyRoyalCamp(at: number) {
    this.state.push({ guards: 0, owner: 0, claim: -1, progress: 1, at, trained: 0 })
    this.places = wildPlaces({ wilderness: this.state })
  }

  awaken(b: Basin, i: number, spawn: Spawn) {
    if (this.awake.has(i) || !this.state[i]?.guards || this.state[i].owner !== -1) return
    const p = this.places[i]
    if (p.city || p.kind === 'spring' || p.kind === 'cache') return
    this.awake.add(i)
    const n = guards[p.kind], tier = sizeTier(b)
    for (let slot = 0; slot < n; slot++) {
      const a = i + slot * Math.PI * 2 / n
      const start = { x: p.x + Math.cos(a) * 64, y: p.y + Math.sin(a) * 64 }
      const chief = p.kind === 'stockade' && slot === 0
      const m = spawn(chief ? 'chief' : guardKind[p.kind], start, { place: i, slot, next: b.game.tick + 6 * slot })
      // The first garrison must be approachable with the two wagon guards,
      // before the player has earned a dash attack.
      const redwake = b.deeds && b.frontier?.towns[0]?.wild === i
      const hp = chief ? 850 : matriarch(m.id) ? 2980 :
        redwake ? (slot===0?415:165) :
        b.journey && p.kind === 'camp' ? (slot===0?580:230) :
        b.game.soloGrowth && p.kind === 'camp' ? 126 : health[p.kind]
      m.hp = m.max = Math.round(hp * [1, 1.65, 2.6][tier])
    }
  }

  // Use the normal pounce, dive and stun logic. Hold the encounter at the
  // point of contact so retreating beyond the patrol actually breaks pursuit.
  private patrol(b:Basin,m:Mob,guard:WildGuard,home:WildPlace,move:(to:Vec,speed:number)=>void){
    const dragon=m.kind==='drake'
    if(!b.borderlands||!b.deeds||(!dragon&&m.kind!=='wolf')||!scoutSlot(dragon,guard.slot))return false
    const route=huntingRoads(b,this.places).get(guard.place)
    if(!route)return false
    const out=hunting(route,b,home)
    const nearHome=dist2(m,home)<125**2
    if(!out&&nearHome&&!guard.contact)return false
    if(!guard.regroup||b.game.tick>=guard.regroup||m.hit>0){
      const anchor=guard.contact??{x:m.x,y:m.y}
      const fighting=dragon?defendAerie(b,m,{...anchor,kind:home.kind},guard.slot,330):
        b.journey!.war.defend(m,guard,anchor,305,move)
      if(fighting){
        guard.contact=anchor
        return true
      }
      if(guard.contact){
        // Give a runner who escaped the first attack a real head start.
        guard.regroup=b.game.tick+3*60
        delete guard.contact
      }
    }
    const goal=out?route.goal:home
    const angle=guard.place+guard.slot*2.09+b.game.tick/150
    move({x:goal.x+86*Math.cos(angle),y:goal.y+86*Math.sin(angle)},route.speed)
    return true
  }

  engage(b: Basin, m: Mob, guard: WildGuard, move: (to: Vec, speed: number) => void) {
    const p = this.places[guard.place], now = b.game.tick
    if(this.patrol(b,m,guard,p,move))return
    const ranged = m.kind === 'drake' || (m.kind === 'raider' && raiderBow(m.id))
    // The raider militia screens the camp itself. Even a small company
    // gets a chance to reach the square and plant its standard.
    const militia = b.game.soloGrowth && p.kind === 'camp'
    const reach = militia && !b.journey ? 220 : WILD_AGGRO
    if (b.journey && (m.kind==='drake' ? defendAerie(b,m,p,guard.slot,reach)
      : b.journey.war.defend(m,guard,p,reach,move))) return
    if ((now / 2 + m.id) % 5 === 0) {
      let nearest = Infinity
      guard.target = undefined
      const consider = (unit: Target) => {
        if (!unit.hp || (!ranged && unit.kind && TYPES[unit.kind].air)) return
        // Two flankers go around the front line after a vulnerable
        // healer or gunner. They only hunt inside their own territory.
        const flank = m.kind === 'wolf' && guard.slot >= 3 && unit.kind &&
          (TYPES[unit.kind].reach >= 110 || unit.hp < TYPES[unit.kind].hp * .5)
        const d = dist2(m, unit) * (flank ? .13 : 1)
        if (d < nearest) { nearest = d; guard.target = unit }
      }
      for (const h of b.game.fighters) if (dist2(p, h) <= reach ** 2) consider(h)
      b.game.army.nearby(p, reach, consider)
    }
    const target = guard.target
    if (!target?.hp || dist2(target, p) > reach ** 2) {
      const angle = guard.place + guard.slot * 2 * Math.PI / guards[p.kind] + now / 182
      move({ x: p.x + 73 * Math.cos(angle), y: p.y + 73 * Math.sin(angle) }, 86)
      return
    }
    // After a dive it sweeps back over the nest, giving the commander
    // and any survivors a window to hit it before the next pass.
    if (m.kind === 'drake' && now < guard.next) {
      move(p, 153)
      return
    }
    const chief = m.kind === 'chief'
    if (dist2(m, target) > (ranged ? 272 : chief ? 83 : 45) ** 2) {
      move(target, m.kind === 'wolf' ? 252 : ranged ? 123 : 182)
      return
    }
    m.dir = facing(m, target)
    if (now < guard.next || b.wild.sheltered(m, target)) return
    const tier = sizeTier(b)
    const troop = 'formation' in target
    if (chief) {
      const fired = b.fight.warn('slam', -1, m, target, 93 + 8 * tier, .97, 44 + 5 * tier, m)
      guard.next = now + (fired ? 143 : 12)
      return
    }
    if (m.kind === 'drake' || (ranged && guard.slot === 0)) {
      // Aim just ahead of a marching column. Breaking off or changing
      // direction in response to the marked landing zone dodges the hit.
      const dive = m.kind === 'drake'
      const elder = matriarch(m.id)
      const radius = elder ? 157 : dive ? 105 : 70
      const power = elder ? 57 : dive ? 39 : militia && !b.journey ? 16 : 34
      const aim = {
        x: clamp(target.x + (troop ? target.vx * .44 : 0), 35, FIELD.width - 35),
        y: clamp(target.y + (troop ? target.vy * .44 : 0), 35, FIELD.height - 35),
      }
      // A brood fans out over a column instead of stacking its warnings.
      // It can be baited out one pass at a time by splitting the formation.
      if (dive && b.zones.some(z => z.kind === 'dive' && z.owner === -1 &&
          (z.tx - aim.x) ** 2 + (z.ty - aim.y) ** 2 < 100 ** 2)) return
      const fired = b.fight.warn(dive ? 'dive' : 'volley', -1, m, aim, radius + 12 * tier,
        elder ? 1.25 : dive ? .94 : .68, power + 5 * tier, m)
      guard.next = now + (fired ? dive ? 254 : 131 : 12)
      return
    }
    const wolf = m.kind === 'wolf'
    guard.next = now + (wolf ? 47 : 58)
    m.hit = .22
    if (ranged) b.fight.warn('arrow', -1, m, target, 0, .2, 0)
    if (troop) {
      if (wolf) target.slowedUntil = Math.max(target.slowedUntil ?? 0, now + 76)
      b.fight.hurt(target, (wolf ? 21 : militia ? 12 : 26) + 3 * tier, m)
    } else if (b.game.hitHero(target, m, wolf ? 29 : 39, 4) === 'parry') {
      guard.next += 42
    }
  }

  // A purple caldera is a two-step fight. Dodge the initial dive, then
  // escape through the gaps in the delayed ring of falling starfire.
  // The chief's maul sends a pair of aftershocks behind the front line.
  impact(b: Basin, m: Mob, z: Pick<Zone,'kind'|'x'|'y'|'tx'|'ty'>) {
    const eruption = z.kind === 'dive' && matriarch(m.id)
    if (!eruption && !(m.kind === 'chief' && z.kind === 'slam')) return
    const bearing = Math.atan2(z.ty - z.y, z.tx - z.x)
    const count = eruption ? 5 : 2
    for (let i = 0; i < count; i++) {
      const angle = bearing + (eruption ? i * 2 * Math.PI / count : (i - .5) * .98)
      const radius = eruption ? 196 : 164
      const where = { x: z.tx + Math.cos(angle) * radius, y: z.ty + Math.sin(angle) * radius }
      if (where.x < 30 || where.x > FIELD.width - 30 || where.y < 30 || where.y > FIELD.height - 30) continue
      b.fight.warn(eruption ? 'spell' : 'slam', -1, m, where, eruption ? STARFALL_RADIUS : 46, eruption ? 1.35 : .75, eruption ? 39 : 25)
    }
  }

  starfall(b: Basin, h: Fighter) {
    const seat = !h.side && b.realms ? b.game.ownerOf(h) : undefined
    const limit = starfallCount(this.state, h.side, this.places,
      seat===undefined ? undefined : i=>b.realms!.wildOwner(i)===seat)
    if (!limit) return
    const targets = [...enemyHeroes(b,h), ...b.creatures, ...enemyTroops(b,h)]
      .filter(u => u.hp > 0 && dist2(h, u) <= STARFALL_REACH ** 2)
      .sort((a, c) => dist2(h, a) - dist2(h, c))
    // Commit to the ground under separate groups. Moving out of the
    // warning dodges the meteor, even if the horn bearer follows.
    const marked: Vec[] = []
    for (const target of targets) {
      if (marked.some(p => dist2(p, target) < 105 ** 2)) continue
      if (b.fight.warn('spell', h.side, h, target, STARFALL_RADIUS, .8, 60)) marked.push(target)
      if (marked.length === limit) break
    }
  }

  private reward(b: Basin, p: WildPlace, s: Side, finder?: Infantry | Fighter) {
    if (p.kind === 'cache') {
      const t = b.teams[s]
      const points = 10, horn = Math.min(50, 100 - t.horn)
      t.points += points
      t.horn += horn
      if (b.game.soloGrowth && s === 0 && !b.journey) {
        t.crown = { x: p.x, y: p.y, at: b.game.tick, blades: (t.crown?.blades ?? 2) + 1 }
      }
      else if (b.journey && s===0) {
        // Keep the actual award separate from news of the returning
        // companions, escort or other events that can share this tick.
        const aid = b.frontier!.roadsfolk!.cache(p)
        b.journey.supplies = { at:b.game.tick, x:p.x, y:p.y, points, horn, ...aid }
      }
      if (b.journey && finder) b.journey.treasures.open(p, finder)
      return 0
    }
    if (p.kind === 'spring') return 0
    if (wildTier[p.kind] >= 3) b.legacies.offer(s, 'battle')
    if (b.game.soloGrowth && s === 0) return 0
    const role = wildReward[p.kind]
    const max = wildRecruits(p.kind)
    const count = TYPES[role].air ? clamp(b.onGround(s) - 1, 0, max) : max
    // Refit survivors at the scene first, then available soldiers at home.
    // Existing equipment, body possession and detachment orders survive.
    const pool = b.units(s).filter(u =>
      u.hp && !u.duty && !u.swing && u.kind !== role && b.land.available(u) &&
      (s !== 0 || !b.frontier?.view.comrades?.[u.slot]))
    pool.sort((a, c) => dist2(a, p) - dist2(c, p))
    const trained = Math.min(count, pool.length)
    for (let i = 0; i < trained; i++) b.train(pool[i], role)
    return trained
  }

  // Each place has one founding company. Ownership can change repeatedly,
  // but only a real departure spends a recruit or starts the next interval.
  depart(b: Basin, i: number): Infantry | undefined {
    const p = this.places[i], state = this.state[i], tick = b.game.tick
    if (p.kind === 'cache' || p.kind === 'spring' || !b.game.soloGrowth || state.owner !== 0 ||
        state.trained >= wildRecruits(p.kind) || tick < state.at + 6 || tick < (this.nextRecruit[i] ?? 0)) return
    if (b.realms && (p.kind === 'camp' || p.kind === 'stockade')) return
    const captain = b.realms?.wildOwner(i)
    if (captain!==undefined && captain!==b.game.seatId)
      return b.game.asCaptain(captain, () => this.depart(b,i))
    // The first rider joins on the road. Keep the remaining company at
    // home until the crown can call for it, without a coronation backlog.
    const j = b.journey
    if (j?.opening && state.trained && (!j.founded || tick < j.foundedAt + (12 + i % 13) * 60)) return
    const recruit = b.realms ? b.realms.recruit(p,wildReward[p.kind]) :
      b.muster!.wildRecruit(p, wildReward[p.kind], state.trained)
    if (recruit) {
      if (b.journey && recruit.kind==='fireDrake') imprint(recruit,state.trained)
      b.journey?.war.enlist(recruit,i,state.trained)
      state.trained++
      this.nextRecruit[i] = tick + (j?.opening ? 18 * 60 : 24)
    }
    return recruit
  }

  private heal(b: Basin, i: number, s: Side) {
    const p = this.places[i], seat = !s ? b.realms?.wildOwner(i) : undefined
    for (const h of b.game.fighters)
      if (h.side === s && h.hp && !h.back && (seat===undefined || b.game.ownerOf(h)===seat) &&
          dist2(h, p) < SPRING_RADIUS ** 2) healHero(h, 28)
    b.game.army.nearby(p, SPRING_RADIUS, u => {
      if (seat!==undefined && u.captain!==seat) return
      u.hp = Math.min(TYPES[u.kind].hp, u.hp + 8)
    }, s)
  }

  advance(b: Basin, spawn: Spawn) {
    if (b.game.tick % 6) return
    const hunts=b.borderlands&&b.deeds?huntingRoads(b,this.places):undefined
    for (const [i, p] of this.places.entries()) {
      const state = this.state[i]
      const settlement = b.game.soloGrowth && (p.kind === 'camp' || p.kind === 'stockade')
      // The rival takes the supplies and any relics. Ordinary finds left
      // behind can still be collected once, without a second payout.
      const leftovers = p.kind === 'cache' && state.owner === 1 && b.journey?.treasures.cache(i).length
      if (!settlement && state.owner !== -1 && !leftovers) {
        if (p.kind === 'spring' && b.game.tick % 30 === 0) this.heal(b, i, state.owner)
        this.depart(b, i)
        continue
      }
      if (state.guards && this.awake.has(i)) continue
      const route=hunts?.get(i)
      if (state.guards && (settlement || (route&&hunting(route,b,p)))) {
        this.awaken(b, i, spawn)
        continue
      }
      const independent=p.city&&state.owner===-1?b.frontier?.towns.find(t=>t.wild===i&&independentCity(t)):undefined
      if(independent&&independent.city!.guards>0){
        state.claim=-1
        state.progress=0
        this.claimants[i]=undefined
        continue
      }
      const radius = state.guards ? 645 : CLAIM_RADIUS
      let mask = 0
      let finder: Infantry | Fighter | undefined
      let present = 0
      const identify = !!independent || p.kind === 'cache' || (!!b.realms && !state.guards)
      for (const h of b.game.fighters) {
        if (!h.hp || dist2(h, p) > radius ** 2 || (!state.guards && h.kind && TYPES[h.kind].air)) continue
        if(independent&&(h.side||!cityEnemy(b,independent.id,b.game.ownerOf(h))))continue
        mask |= 1 << h.side
        if (identify && (!finder || dist2(h,p)<dist2(finder,p))) finder = h
        if (b.realms && !h.side) present |= 1 << b.game.ownerOf(h)
      }
      b.game.army.nearby(p, radius, (u,d) => {
        if (!state.guards && TYPES[u.kind].air) return
        if(independent&&(u.side||!cityEnemy(b,independent.id,u.captain??0)))return
        mask |= 1 << u.side
        if (identify && (!finder || ('formation' in finder && d < dist2(finder,p)))) finder = u
        if (b.realms && !u.side) present |= 1 << (u.captain ?? 0)
      })
      if (state.guards) {
        if (mask) this.awaken(b, i, spawn)
        continue
      }
      // Once the original defenders are gone, the settlement can change
      // hands again. Both armies in the square interrupt a takeover.
      let captureTime=4
      if (settlement && b.journey) {
        if (independent){
          if(present===3&&b.game.kingdoms==='war')mask=0
        }else if (b.realms ? state.owner === -1 : !b.journey.founded) mask &= ~1
        const town=b.frontier?.towns.find(t=>t.wild===i)
        if(town&&state.owner===0&&mask===2){
          if(wardensHere(b,town,CLAIM_RADIUS))mask=0
          else captureTime=siegeSeconds(b,town,4)
        }
        if (town && (b.frontier?.horde?.guarded(town.id)||b.journey?.guilds.guarded(town))) mask=0
      }
      if(b.journey?.unliving?.occupied(p))mask=0
      const side = mask === 1 && state.owner !== 0 ? 0 : mask === 2 && state.owner !== 1 ? 1 : -1
      // A second company walking through can't steal an active claim. If the
      // first leaves, the new claimant must hold the site for the full time.
      const first = this.claimants[i]
      const captain = b.realms && side===0 && finder
        ? first!==undefined && (present & (1 << first)) ? first : b.journey!.treasures.finderSeat(finder)
        : undefined
      if (state.claim !== side || first!==captain) {
        this.claimants[i] = captain
        state.claim = side
        state.progress = state.owner !== -1 && side === -1 ? 1 : 0
      }
      if (side === -1) continue
      // Run through a chest or send a company to bring the blades home.
      if (p.kind === 'cache' && b.game.soloGrowth && side === 0) state.progress = 1
      else state.progress += p.kind === 'cache' ? .1 : state.owner !== -1 || independent ? .1/captureTime : .05
      if (state.progress < 1 - 1e-6) continue
      state.owner = side
      state.progress = 1
      state.at = b.game.tick
      state.claim = -1
      this.claimants[i] = undefined
      const collect = () => {
        if (settlement) {
          if (captain!==undefined) b.realms!.occupiedWild(i,captain)
          if(independent)takeCity(b,independent)
          b.teams[side].captures++
          b.award(side, 'capture', b.sites.length + i)
        } else {
          if (captain!==undefined) b.realms!.markWild(i,captain)
          if (leftovers && finder) b.journey!.treasures.open(p, finder)
          else state.trained = this.reward(b, p, side, finder)
        }
      }
      if (finder && b.game.partner && side===0)
        b.game.asCaptain(captain ?? b.journey!.treasures.finderSeat(finder), collect)
      else collect()
    }
  }
}
