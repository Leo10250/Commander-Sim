import { Gatekeeper, giantHealth, isBlockade } from './giants'
import { migration, wingHit } from './aerie'
import { champions,found, RITE_WINDOW } from './discoveries'
import { Graveyards, ground, hazard, tier, vitality, tide, curseCap, BITE_SECONDS, outbreakLimit } from './raids'
import { threatSize } from './threat'
import { Calendar, worldStage } from './calendar'
import { dayPhase } from './campaignTime'
import { atSeal, markStorm, releaseStorm } from './roadStorm'
import { SEAL_RADIUS, SEAL_SECONDS, SEAL_STEPS } from './stormRules'
import { MAX_HALF_SPAN, contact, edgeOf, flatDistance, intersects, solid } from './rampart'
import type { Basin } from './basin'
import type { Infantry } from './army'
import { cityGuardCount, hostileGuard } from './cityWatch'
import { kingdomOf } from './kingdomCombat'
import { FIELD, MID, SIDES, dist2, facing, sign, type Fighter, type Side, type Vec } from './model'
import {
  TYPES,
  machine,
  type Creature,
  type EventName,
  type EventReport,
  type Mob,
  type WorldEvent,
  type Structure,
  type Zone,
} from './content'
import { airborne, buildingRadius, contain, fortification, online, producer } from './map'
import { terrainBlocked } from './landscape'
import { segment } from './weapons'
import { Wilderness, wildId, type WildGuard } from './wilderness'

const STEP = 1 / SEAL_STEPS
// A traveller has a persistent body and can be hit by the player, but
// its route, objectives and lifespan are independent of seasonal raids.
const TRAVELLER = -2
type Memory = {
  roadGuard?:true
  gate?: {contributors:number}
  giant?: Gatekeeper
  guard?: WildGuard
  home: Vec
  approach: Side
  lane: number
  site: number
  cool: number
  stun: number
  returning: boolean
  retire?: number
  engaged: [number, number]
  last?: Target
  strike?: { target: Fighter | Infantry; life: number }
}
type Target = Infantry | Fighter | Structure
const isTroop = (v: Target): v is Infantry => 'formation' in v

export class Encounters {
  readonly frontier = new Wilderness()
  private b: Basin
  private serial = 0
  private state = new Map<Mob, Memory>()
  // A cart or a prisoner can be recovered after the encounter state is gone.
  // Store the captain on the exact creature life, without retaining dead mobs.
  private attackers = new WeakMap<Mob, Side>()
  lastAttacker(m: Mob) { return this.attackers.get(m) }
  // Keep the living guard's post separate from its permanent spawn ID.
  private postings = new WeakMap<Mob,WildGuard>()
  private clock: Calendar
  private graves = new Graveyards()
  intro = false
  private active = new Set<Side>()
  private giantCaptains = new Set<Side>()
  private hazardAt = 0
  private cadence = 0
  private outbreak = new Map<number, Memory>()
  private summoned = false
  private callerSpoils = new Set<Side>()
  private gravesites: Vec[] = []
  private raised = [0, 0]
  private report?: EventReport[]
  private since=0
  interruption(s:Side) {
    if (this.report && this.b.event?.active) this.report[s].outages++
  }
  private shelters() {
    if (!this.report) return
    const b=this.b
    for (const s of SIDES) if ((b.teams[s].evacuation?.start??-1) >= this.since)
      this.report[s].shelters |= 1
    for (let i=0;i<b.sites.length;i++) {
      const p=b.sites[i]
      if (p.owner!==-1 && (p.evacuation?.start??-1)>=this.since)
        this.report[p.owner].shelters |= 2 << i
    }
  }
  constructor(b: Basin) {
    this.b = b
    this.clock = new Calendar(() => b.calendarRoll())
  }
  private get threat() {
    return threatSize(this.b.game, this.b.event)
  }
  private create(kind: Creature, p: Vec, approach: Side, site = -1, lane = 0, guard?: WildGuard, roster=this.b.creatures) {
    const hp = vitality(kind, this.threat, this.b.event?.stage ?? 0, site >= 0)
    const m: Mob = {
      x: p.x,
      y: p.y,
      // Waking a pack must not reroll a champion's loot or timing.
      id: guard ? wildId(guard) : ++this.serial,
      kind,
      hp,
      max: hp,
      dir: approach ? 0 : Math.PI,
      hit: 0,
      mark: -1,
    }
    roster.push(m)
    const memory: Memory = {
      home: { x: p.x, y: p.y },
      approach,
      guard,
      lane,
      site,
      cool: guard || site === TRAVELLER ? 0 : this.b.random() * 0.8,
      stun: 0,
      returning: false,
      engaged: [0, 0],
    }
    this.state.set(m, memory)
    if (site !== TRAVELLER && (kind === 'caller' || kind === 'zombie')) this.outbreak.set(m.id, memory)
    return m
  }
  start() {
    for (const [i, v] of this.b.sites.entries()) {
      if (this.b.journey && (i === 0 || i === 1 || i === 4 || i === 5)) continue
      const n = v.name === 'keep' ? 4 : v.name === 'outpost' ? 1 : 2
      for (let j = 0; j < n; j++) {
        this.create(
          v.name === 'den' ? 'wolf' : 'guard',
          { x: v.x + (v.x > MID.x ? -1 : 1) * (j % 2 ? 33 : -33), y: v.y + (j >= 2 ? 34 : -4) },
          v.x < MID.x ? 0 : 1,
          i,
        )
      }
    }
  }
  roamer(kind: Creature, p: Vec, hp: number) {
    const m = this.create(kind, p, p.x < MID.x ? 0 : 1, TRAVELLER)
    m.hp = m.max = hp
    return m
  }
  cityGuard(town:number,p:Vec,hp:number){
    const m=this.create('guard',p,p.x<MID.x?0:1,TRAVELLER,0,undefined,this.b.cityGuards??=[])
    m.cityGuard=town
    m.hp=m.max=hp
    return m
  }
  retireRoamer(m: Mob) {
    const state = this.state.get(m)
    if (state?.site !== TRAVELLER) return
    state.returning = true
    m.hp = 0
  }
  wakeWolf(p: Vec) {
    return this.create('wolf', p, p.x < MID.x ? 0 : 1)
  }
  guardRoad(p:Vec,kind:'raider'|'invader'|'chief'='raider',gate?:Memory['gate']){
    const m=this.roamer(kind,p,vitality(kind,this.threat,1,true))
    const state=this.state.get(m)!
    state.roadGuard=true
    if(gate)state.gate=gate
    return m
  }
  defendSquare(site:number, at:Vec, hp:number) {
    const m=this.create('guard',at,at.x<MID.x?0:1,site)
    m.max=m.hp=hp
    // Rally at the threatened square, even if the patrol was on the road.
    this.state.get(m)!.home=this.b.sites[site]
    return m
  }
  stagger(m: Mob, seconds=.68) {
    if(m.undead)this.b.journey?.unliving.guard.interrupt(m as import('./afterlife').Dead)
    const state = this.state.get(m)
    if (state) state.stun = Math.max(state.stun,seconds)
  }
  free(m: Mob) {
    const state = this.state.get(m)
    return !!m.hp && !!state && state.stun <= 0 && !this.b.fight.locked(m)
  }
  militia(wild: number) {
    return this.b.creatures.filter(m => m.hp && this.state.get(m)?.guard?.place === wild)
  }
  muster(wild: number) {
    this.frontier.awaken(this.b, wild, (kind, p, guard) =>
      this.create(kind, p, p.x < MID.x ? 0 : 1, this.b.sites.length + wild, 0, guard))
    const town=this.b.frontier?.towns.find(t=>t.wild===wild)
    const posts=town&&this.b.journey?.guilds?.garrison(town)
    return posts?.length?[...this.militia(wild),...posts]:this.militia(wild)
  }
  // A stockade sends its actual defenders away, including their wounds.
  march(m: Mob) {
    const state = this.state.get(m)
    if (!state?.guard) return
    const guard=state.guard
    this.postings.set(m,guard)
    this.frontier.state[guard.place].guards--
    delete state.guard
    state.site = TRAVELLER
    return guard
  }
  post(m: Mob) {
    return this.postings.get(m)?.place
  }
  // The same wounded defender can take up a post after a sortie.
  returnGuard(m: Mob, guard: WildGuard, place=guard.place) {
    const state=this.state.get(m)
    const camp=this.frontier.state[place]
    if (!m.hp || state?.site!==TRAVELLER || camp.owner!==-1 || this.postings.get(m)!==guard) return false
    state.site=this.b.sites.length+place
    state.guard={place,slot:guard.slot,next:this.b.game.tick}
    this.postings.set(m,state.guard)
    camp.guards++
    return true
  }
  // Duels between independent factions never award either army a kill.
  clash(m: Mob, amount: number, source?:Vec) {
    if (!m.hp) return
    if (source && (m.cityGuard !== undefined || m.militia?.friendly || m.undead?.ally) && this.b.fight.starBlocked(source, m)) return
    if(m.cityGuard!==undefined){
      const attacker=source as Mob|undefined
      if(!attacker||!this.b.journey?.unliving.expanding||attacker.undead?.ally||
          !attacker.undead&&this.b.frontier?.horde?.destination(attacker)===undefined&&
          !(m.cityPatrol&&this.post(attacker)!==undefined&&(attacker.kind==='chief'||attacker.kind==='invader')))return
    }
    if(m.hybrid&&this.b.journey)amount=this.b.journey.guilds.damage(m,amount,false)
    if(m.divinity&&this.b.journey)amount=this.b.journey.gods.damage(m,amount,source??m,false)
    if(m.hardware&&this.b.journey){
      amount=this.b.journey.harvesters.damage(m,amount,source??m,false)
      if(amount<=0)return
    }
    if(m.citadel && this.b.journey){
      amount=this.b.journey.citadel.damage(m,amount,source??m,false)
      if(amount<=0)return
    }
    if(m.militia && this.b.journey){
      amount=this.b.journey.stand.protect(m,amount,source)
      if(amount<=0)return
    }
    m.hp = Math.max(0, m.hp - amount)
    m.hit = .16
    if (!m.hp) {
      this.b.journey?.nations?.rush.fall(m)
      if(m.militia?.friendly)this.b.journey?.unliving?.death(m)
      const guard = this.state.get(m)?.guard
      if (guard && --this.frontier.state[guard.place].guards===0) this.b.deeds?.cleared(guard.place,m)
      this.b.fight.stop(m)
    }
  }
  guardCount(site:number) {
    let n=0
    for (const m of this.b.creatures) if (m.hp && this.state.get(m)?.site===site) n++
    return n
  }
  guarded(site: number) {
    if (this.b.sites[site]?.name === 'keep' && this.blockade()) return true
    if (this.b.sites[site] && this.b.journey?.unliving?.occupied(this.b.sites[site])) return true
    const frontier = this.b.frontier
    if (frontier?.horde) {
      const town = frontier.towns.find(t => t.site === site)
      if (town && (frontier.horde.guarded(town.id)||this.b.journey?.guilds?.guarded(town))) return true
    }
    return this.b.creatures.some((m) => m.hp && this.state.get(m)?.site === site)
  }
  blockade() {
    return isBlockade(this.b) && this.b.creatures.some(m=>m.hp && this.state.get(m)?.giant)
  }
  // The featured sequence waits for the callers to fall before giants
  // can arrive, even if the fight outlasts the original schedule.
  private giantsAt = 0
  crisis() {
    this.schedule('blood',15,1)
    this.giantsAt=this.b.game.tick+84*60
  }
  schedule(name: EventName, delay = 15, route = 0) {
    if (!this.b.event) this.announce(this.clock.open(this.b.game.tick / 60, name, delay, route, true))
  }
  private announce(event: WorldEvent) {
    if(event.name==='storm'&&this.b.journey?.memory){
      if(!markStorm(this.b,event)){
        this.clock.cleared(this.b.game.tick/60)
        return
      }
    }else event.points = this.graves.entries(this.b, event)
    this.b.event = event
  }
  private tide(s: Side, lane: number, count: number, extra = false) {
    const b = this.b,
      center = this.gravesites[s + 2 * lane]
    const dy = center.y < MID.y ? 1 : -1
    const cols = count > 40 ? 11 : count > 20 ? 9 : 5
    for (let i = 0; i < count; i++) {
      const col = i % cols,
        row = Math.floor(i / cols)
      const loc = {
        x: center.x + sign(s) * (Math.ceil(col / 2) * (col % 2 ? -1 : 1) * 23 + (row % 2) * 9),
        y: center.y + dy * (row * 21 + (col % 3) * 3),
      }
      this.create('zombie', ground(b, loc), s, -1, lane)
    }
    if (!extra)
      this.create('caller', ground(b, { x: center.x - sign(s) * 55, y: center.y - dy * 28 }), s, -1, lane)
  }
  private begin(name: EventName, route: number) {
    const b = this.b
    this.since = b.game.tick
    this.report = SIDES.map(() => ({ name, at:0, shelters:0, outages:0, saved:0, turned:0 }))
    this.active.clear()
    this.giantCaptains.clear()
    this.raised.fill(0)
    this.summoned = false
    this.callerSpoils.clear()
    this.cadence = 0
    this.hazardAt = b.game.tick + 32
    const level = tier(this.threat)
    const advanced = Math.max(0, b.event!.stage - 1)
    const n = [3, 5, 9][level]
    const points = b.event!.points
    this.gravesites = name === 'blood' ? points : []
    if (name === 'storm' || name === 'eruption' || name === 'merchant') {
      b.event!.hold = points.map(() => 0)
      if (name === 'merchant') {
        for (const pos of points) {
          b.land.drop('relic', pos)
          // Market visits count even with a full inventory. Leave the
          // physical goods available for later pickup by either army.
          b.loot[b.loot.length - 1].expires = 1201
        }
      }
      return
    }
    if (name === 'freeze') {
      b.freeze = true
      // Crossing is available to everybody, including roaming packs.
      for (const s of SIDES)
        for (let i = 0; i < n; i++)
          this.create('raider', { x: MID.x - sign(s) * (22 + i * 10), y: points[0].y - 27 + (i % 3) * 25 }, s)
      return
    }
    if (!points.length) return
    if (name === 'giants') {
      for (const side of SIDES) {
        const m=this.create('colossus',points[side],side)
        m.hp=m.max=giantHealth(this.threat,b.event!.stage)
        this.state.get(m)!.giant=new Gatekeeper(points[side],side)
        this.report[side].giants=0
      }
      b.event!.giantCredit=0
      return
    }
    if (name === 'boss') {
      this.create('overlord', points[0], 0)
      return
    }
    for (const s of SIDES) {
      const pos = points[s]
      const army = (kind: Creature, count: number) => {
        for (let i = 0; i < count; i++) {
          const flies = kind === 'drake' || kind === 'saucer'
          const spacing = flies ? 124 : 29
          const dx = flies ? i % 2 : Math.ceil((i % 7) / 2) * (i % 2 ? -1 : 1)
          const loc = {
            x: pos.x + sign(s) * dx * spacing,
            y: pos.y + (route ? -1 : 1) * (flies ? i * 93 : Math.floor(i / 7) * 29),
          }
          this.create(kind, flies ? loc : ground(b, loc), s)
        }
      }
      if (name === 'wolves') army('wolf', n)
      if (name === 'bandits') army('raider', n)
      if (name === 'blood') {
        const total = tide(this.threat),
          first = Math.round(total * 0.62)
        this.tide(s, 0, first)
        this.tide(s, 1, total - first)
      }
      if (name === 'orcs') {
        army('invader', [4, 6, 10][level] + advanced)
        this.create('chief', { x: pos.x - sign(s) * 55, y: pos.y }, s)
      }
      if (name === 'nest') {
        army('wolf', n)
        army('colossus', 1)
      }
      if (name === 'migration') army('drake', 1 + level)
      if (name === 'invasion') army('saucer', 2 + level)
    }
  }
  private finish() {
    const b = this.b
    if (this.report) {
      if (isBlockade(b)) {
        const cleared=!this.blockade()
        for(const s of SIDES) this.report[s].cleared=cleared
      }
      for (const s of SIDES) b.teams[s].aftermath={ ...this.report[s], at:b.game.tick }
      this.report=undefined
    }
    if (b.event?.name === 'blood') {
      for (const s of this.active) {
        b.award(s, 'survived', b.event.serial)
        // During the opening ten seconds the survivor may voluntarily
        // trade the unspent lunar ward for a single marked burst.
        const team=b.teams[s]
        if(team.ward<=15){
          team.ward=15
          team.research.blood=b.event.serial
          team.research.until=b.game.tick+60*RITE_WINDOW
        }
        b.teams[s].escort = b.has(s, 'training')
      }
    }
    b.bites = b.bites.filter(q=>q.bell!==undefined)
    this.outbreak.clear()
    this.gravesites = []
    b.freeze = false
    for (const m of b.creatures)
      if (this.state.get(m)?.site === -1) {
        this.state.get(m)!.returning = true
        if(this.state.get(m)!.giant)m.hp=0
        b.fight.stop(m)
      }
    b.event = null
    this.clock.cleared(b.game.tick / 60)
  }
  private occupy(event: WorldEvent) {
    const b = this.b
    const merchant = event.name === 'merchant'
    const hold = event.hold!
    for (let i = event.points.length - 1; i >= 0; i--) {
      const p = event.points[i]
      // A commander, allied detachment or the opposing army can help.
      // Defenders can break away from an eruption and resume the seal.
      const road=event.storm?.[i]
      let present=false
      if(road){
        for(const seat of SIDES)if(atSeal(b,p,seat)){
          road.worked[seat]++
          present=true
        }
      }else{
        present=b.game.fighters.some(h=>h.hp&&!h.away&&!h.back&&dist2(h,p)<=SEAL_RADIUS**2)||
          SIDES.some(s=>b.units(s).some(u=>u.hp&&!u.away&&!u.captive&&
            !TYPES[u.kind].air&&dist2(u,p)<=SEAL_RADIUS**2))
      }
      if (!present) continue
      hold[i] = Math.min(1, hold[i] + STEP / (merchant ? 2 : SEAL_SECONDS))
      if (hold[i] < 1 - 1e-6) continue
      if (merchant) {
        hold.length = event.points.length = 0
        break
      }
      event.points.splice(i, 1)
      hold.splice(i, 1)
      if(road){
        event.storm!.splice(i,1)
        releaseStorm(b,road)
      }
    }
    event.remaining = merchant && event.points.length ? 1 : event.points.length
  }
  private objectives(event: WorldEvent) {
    if (event.hold) return this.occupy(event)
    const name = event.name
    const leader = name === 'orcs' ? 'chief' : name === 'blood' ? 'caller' : name === 'nest' ? 'colossus' : undefined
    let remaining = 0
    const points: Vec[] = []
    // Never mark a random wolf or guard belonging to an unrelated site.
    // Large packs share one rally marker per bank. Once a pack thins out
    // the marker follows its last surviving straggler.
    let banks = 0
    for (const m of this.b.creatures) {
      if (!m.hp || (leader && m.kind !== leader)) continue
      const mem = this.state.get(m)
      if (!mem || mem.site !== -1 || mem.returning) continue
      remaining++
      if (name === 'wolves' || name === 'bandits' || name === 'freeze') {
        const bit = 1 << mem.approach
        if (banks & bit) continue
        banks |= bit
      }
      points.push({x: m.x, y: m.y})
    }
    event.remaining = remaining
    event.points = points
  }
  private calendar() {
    const b = this.b,
      sec = b.game.tick / 60
    const campaign=b.journey?.memory
    b.stage = campaign ? dayPhase(b.game.tick) : worldStage(sec)
    // Don't announce a second event while a town's Blood Moon warning or
    // siege owns the sky. An earlier seasonal encounter still progresses.
    if(!b.event && b.journey?.afterlife?.moon)return
    if(!b.event && this.giantsAt) {
      if(b.game.tick<this.giantsAt)return
      this.giantsAt=0
      this.schedule('giants',12)
    }
    if (!b.event) {
      const pending = this.clock.due(sec, this.intro, b.game.soloGrowth, campaign ? b.teams[0].era : undefined)
      // An orc season calls on surviving towns instead of creating a
      // second, unrelated army or repopulating a defeated civilization.
      if (pending?.name === 'orcs' && b.frontier?.horde) {
        b.frontier.horde.muster(b)
        this.clock.cleared(sec)
      } else if (pending?.name==='blood' && b.journey) {
        b.journey.unliving.moon()
        this.clock.cleared(sec)
      } else if (pending) this.announce(pending)
    }
    const event = b.event
    if (!event) return
    // A campaign saved during a legacy, untimed storm has no route data.
    // Keep its remaining progress and never recreate an already sealed point.
    if(campaign&&event.name==='storm'&&!event.storm){
      const old=event.hold
      if(!markStorm(b,event)||old&&!old.length){this.finish();return}
      if(old){
        const left=Math.min(old.length,event.points.length)
        event.points.length=event.storm!.length=left
        event.hold=old.slice(0,left)
        event.remaining=left
      }
    }
    if (!event.active) {
      event.left -= STEP
      if (event.left > 1e-6) return
      event.active = true
      event.startedAt = b.game.tick
      event.left = event.duration
      this.begin(event.name, event.route)
      this.objectives(event)
      return
    }
    this.shelters()
    const cleared = event.remaining === 0
    if (!cleared) this.objectives(event)
    if (event.remaining === 0) {
      if (!cleared) event.left = event.name === 'freeze' ? 9 : 2
      event.left -= STEP
      if (event.left <= 1e-6) this.finish()
      return
    }
    if(event.storm){
      event.left-=STEP
      if(event.left<=1e-6){
        for(const route of event.storm)releaseStorm(b,route,true)
        this.finish()
      }
      return
    }
    event.left = event.duration
    // Surviving callers can raise one smaller tide from their own marked
    // graves. Neither reinforcements nor bites can overflow the bank.
    if (!this.summoned && event.name === 'blood' && b.game.tick - this.since >= 17 * 60) {
      this.summoned = true
      const total = tide(this.threat)
      for (const m of b.creatures)
        if (m.hp && m.kind === 'caller' && !m.undead) {
          const { approach, lane, returning } = this.state.get(m)!
          if (returning) continue
          const available = total - this.atRisk(approach)
          const count = Math.min(available, Math.ceil(total * (lane ? 0.12 : 0.19)))
          if (count > 0) this.tide(approach, lane, count, true)
        }
    }
    if (this.hazardAt > b.game.tick) return
    this.hazardAt =
      b.game.tick + (event.name === 'eruption' || event.name === 'boss' || event.name === 'storm' ? 421 : 296)
    this.cadence++
    hazard(b, event, this.cadence)
    if (event.name === 'nest' && this.cadence % 2 === 0)
      for (const s of SIDES) {
        const nest = b.creatures.find((m) => m.hp && m.kind === 'colossus' && this.state.get(m)?.site===-1 && this.state.get(m)?.approach === s)
        if (nest) {
          // A nest stays dangerous for the entire match without storing
          // an unlimited population while both commanders are elsewhere.
          const batch = 2 + tier(this.threat)
          const alive = b.creatures.filter(m => {
            const mem = this.state.get(m)
            return m.hp && m.kind === 'wolf' && mem?.site === -1 && mem.approach === s
          }).length
          for (let j = 0; j < Math.min(batch, 4 * batch - alive); j++)
            this.create('wolf', ground(b, { x: nest.x + 16 * j, y: nest.y }), s)
        }
      }
  }
  private rescue(id: number, s: Side, soldier?: Infantry, personal=true) {
    const b = this.b
    const saved = b.bites.filter((k) => k.by === id)
    if (!saved.length) return
    if (this.report) for (const bite of saved) this.report[bite.side].saved++
    b.bites = b.bites.filter((k) => k.by !== id)
    b.teams[s].rescues += saved.length
    if(personal)b.earn(b.game.heroes[s], saved.length * 2, 'rescue')
    b.say(s, 'saved')
    if (soldier) {
      soldier.merit += saved.length * 3
      soldier.rescues += saved.length
    }
  }
  damage(m: Mob, amount: number, s: Side, interrupt = false, hero = false, soldier?: Infantry, personal=true, projectile=false, origin?:Vec): boolean {
    if (!m.hp) return false
    const game=this.b.game
    if(m.cityGuard!==undefined&&!hostileGuard(this.b,m,s,soldier?.captain??kingdomOf(this.b,origin)??game.actingCaptain))return false
    if (!s && game.partner && soldier && (soldier.captain??0)!==game.seatId)
      return game.asCaptain(soldier.captain??0,()=>this.damage(m,amount,s,interrupt,hero,soldier,personal,projectile,origin))
    const b = this.b,
      state = this.state.get(m)
    if (!state) return false
    if(m.hybrid&&b.journey)amount=b.journey.guilds.damage(m,amount,interrupt)
    if(m.divinity&&b.journey)amount=b.journey.gods.damage(m,amount,origin??soldier??b.game.heroes[s],interrupt)
    // Cleanup runs later, outside the attacker's turn. Preserve credit for
    // the captain, their troops and delayed attacks by their allies.
    const attacker = s ? undefined : hero || soldier ? game.seatId : game.actingCaptain
    if(m.hardware && b.journey){
      const shot=projectile||!!soldier&&['arrow','shot'].includes(TYPES[soldier.kind].attack)
      amount=b.journey.harvesters.damage(m,amount,origin??soldier??b.game.heroes[s],interrupt,shot)
      if(amount<=0)return false
    }
    if(m.citadel && b.journey){
      amount=b.journey.citadel.damage(m,amount,soldier??b.game.heroes[s],interrupt,attacker)
      if(amount<=0)return false
    }
    if (b.journey && m.militia && amount>0){
      amount=b.journey.stand.protect(m,amount,soldier??b.game.heroes[s])
      if(amount<=0)return false
    }
    if (b.journey && m.kind==='drake' && state.site!==TRAVELLER)
      amount=wingHit(b,m,amount,interrupt,hero,soldier)
    if (state.giant) {
      amount=state.giant.damage(m,b.game.tick,amount,hero,s)
      // A routine bash must not cancel the neutral shockwave for everyone.
      interrupt=false
    }
    // A companion's stun mustn't cancel the caller's own stampede.
    const herd=b.frontier?.horde?.view
    if (!s && herd?.mountain===m.id && (herd.charge || herd.crush)) interrupt=false
    if (hero && amount > 0) b.expeditions.guardHit(state.site, s)
    if (amount > 0 && b.journey && (hero || (soldier && b.companion(soldier)))) {
      b.frontier?.roadsfolk?.aid(m, s)
      if (!s && state.guard) b.deeds?.engage(state.guard.place)
    }
    if (!s && amount > 0 && b.wandering(0)) b.journey!.battle(m, state.guard?.place)
    if(game.partner && attacker!==undefined && Math.round(amount)>0)this.attackers.set(m,attacker)
    if(!s&&amount>0&&b.journey&&(hero||soldier))b.frontier?.intercept(m,b.game.seatId)
    if(state.gate && attacker!==undefined && Math.round(amount)>0)state.gate.contributors|=1<<attacker
    state.engaged[s] += Math.min(amount, m.hp)
    if (state.giant && b.event && state.engaged[s]>=m.max*.12) {
      b.event.giantCredit=(b.event.giantCredit??0)|(1<<s)
      if(!s && b.realms && attacker!==undefined)this.giantCaptains.add(attacker)
    }
    if (state.site === -1) this.active.add(s)
    m.hp = Math.max(0, m.hp - Math.round(amount))
    m.hit = 0.16
    if (interrupt && m.undead)b.journey?.unliving.guard.interrupt(m as import('./afterlife').Dead)
    if (interrupt || !m.hp) {
      if(!s&&amount>0&&soldier?.group)b.journey?.crossing.defend(m,soldier)
      state.stun = 0.75
      state.strike = undefined
      b.fight.stop(m, true)
      // Ordinary attrition cannot undo a bite. A deliberate interruption,
      // a killing blow from the player or a direct artillery kill can.
      if (interrupt || hero || m.kind === 'caller' || (soldier && TYPES[soldier.kind].attack === 'shell'))
        this.rescue(m.id, s, soldier,personal)
    }
    if (m.hp) return false
    if(m.cityGuard!==undefined){
      const t=b.frontier!.towns[m.cityGuard]
      if(t.city)t.city.guards=cityGuardCount(b,t)
    }
    if (!s && hero && !soldier && personal && m.kind !== 'zombie') b.deeds?.vanquish('mob', m.id)
    b.journey?.nations?.rush.fall(m)
    const kind = m.kind
    if (state.guard || state.site === TRAVELLER) {
      if (state.guard && --this.frontier.state[state.guard.place].guards===0) b.deeds?.cleared(state.guard.place,m)
      if(m.id===b.frontier?.horde?.mountain){
        b.award(s,'bossSlain',m.id)
        b.earn(b.game.heroes[s],12,'boss')
        b.teams[s].horn=100
        b.legacies.spoils(s,m.id,true)
      }
      if (hero) b.earn(b.game.heroes[s], 1, 'beast')
      // A roost guards a claimable site. Its drake is not a migration
      // objective and a killing blow alone must never award a relic.
      return true
    }
    if (
      kind === 'overlord' ||
      kind === 'chief' ||
      kind === 'colossus' ||
      kind === 'drake' ||
      kind === 'caller' ||
      kind === 'saucer'
    ) {
      // Two independent local rally points, one progression and loot
      // budget per bank. Taking down either one is enough for credit.
      const spoils = kind !== 'caller' || !this.callerSpoils.has(state.approach)
      if (kind === 'caller') this.callerSpoils.add(state.approach)
      if (spoils)
        for (const side of SIDES)
          if (state.engaged[side] >= m.max * 0.12) {
            if(state.giant && this.report)this.report[side].giants=(this.report[side].giants??0)+1
            // A rival can land the last hit after a player qualifies.
            // Credit the last contributing captain even on the AI turn.
            const reward=()=>{
              b.award(side, 'bossSlain', m.id)
              b.legacies.spoils(side, m.id, !!state.giant)
              if(personal || side!==s)b.earn(b.game.heroes[side], 5, 'boss')
            }
            const captain=side===0 ? this.lastAttacker(m) : undefined
            if(captain!==undefined)game.asCaptain(captain,reward)
            else reward()
          }
      if (state.giant && b.event && !this.blockade()) {
        for(const side of SIDES) if((b.event.giantCredit??0)&(1<<side)){
          if(!side && b.realms && this.giantCaptains.size){
            for(const id of this.giantCaptains){
              const team=b.realms.team(id)
              team.ward=Math.max(25,team.ward)
            }
            continue
          }
          b.teams[side].ward=Math.max(25,b.teams[side].ward)
        }
      }
      const discovery=state.giant?'earthbreak':champions[kind]
      const access=(state.engaged[0]>=m.max*.12?1:0)|(state.engaged[1]>=m.max*.12?2:0)
      if (spoils)
        b.land.drop(
          kind === 'overlord' || state.giant
            ? 'device'
            : kind === 'chief'
              ? 'survivors'
              : kind === 'drake'
                ? 'egg'
                : kind === 'saucer'
                  ? 'emitter'
                  : 'relic',
          m,discovery?found(discovery,access,b.game.tick):undefined,
        )
      if (kind === 'caller') {
        // Some biters have already died. Breaking their caller's curse
        // still rescues the soldiers they left behind on this front.
        for (const q of [...b.bites]) {
          const source = this.outbreak.get(q.by)
          if (source?.approach === state.approach && source.lane === state.lane)
            this.rescue(q.by, s, soldier, personal)
        }
      }
      if (kind === 'chief' || kind === 'caller' || (kind === 'colossus' && b.event?.name === 'nest'))
        for (const [other, mem] of this.state) {
          if (
            mem.site === -1 &&
            mem.approach === state.approach &&
            mem.lane === state.lane &&
            (kind === 'chief' ? other.kind === 'invader' : kind === 'caller' ? other.kind === 'zombie' : other.kind === 'wolf')
          ) {
            mem.returning = true
            this.b.fight.stop(other)
          }
        }
    }
    if (hero && kind !== 'zombie') b.earn(b.game.heroes[s], 1, kind === 'guard' ? 'sentry' : 'beast')
    return true
  }
  // Each incursion reserves half of the shared total. In an otherwise
  // symmetric fight one bank must never spend both banks' last bites.
  // Converted victims belong to their infection source, wherever they die.
  private pending(road: Side) {
    let count = 0
    for (const q of this.b.bites) if (this.outbreak.get(q.by)?.approach === road) count++
    return count
  }
  private atRisk(road: Side, pending = this.pending(road)) {
    let count = pending
    for (const m of this.b.creatures)
      if (m.hp && m.kind === 'zombie' && this.outbreak.get(m.id)?.approach === road) count++
    return count
  }
  private full(road: Side) {
    // Reserve pending victims until they are saved, consumed or expire.
    const size = this.threat, cap = curseCap(size), pending = this.pending(road)
    const waves = 1 + Math.floor((this.b.game.tick - this.since) / (6 * 60))
    const budget = Math.min(outbreakLimit(size), waves * cap)
    return pending >= cap || this.raised[road] + pending >= budget ||
      this.atRisk(road, pending) >= tide(size) + cap
  }
  bite(u: Infantry, source: Mob) {
    const b = this.b,
      h = b.game.heroes[u.side],
      victim = h.slot === u.slot ? h : u,
      road = this.outbreak.get(source.id)?.approach
    if (
      road === undefined ||
      !source.hp ||
      this.state.get(source)?.returning ||
      !victim.hp ||
      b.event?.name !== 'blood' ||
      !b.event.active ||
      TYPES[u.kind].air ||
      TYPES[u.kind].major ||
      machine(u.kind) ||
      b.bites.some((q) => q.side === u.side && q.slot === u.slot) ||
      b.fight.ward(u.side, victim) ||
      this.full(road)
    )
      return
    b.bites.push({ side: u.side, slot: u.slot, by: source.id, left: BITE_SECONDS })
    b.say(u.side, 'wounded')
  }
  loss(u: Infantry) {
    const b = this.b
    // A companion can still be bitten and knocked out, but their body
    // returns to the company. Never leave a second body for the dead.
    if (b.companion(u)) {
      b.bites = b.bites.filter(q => q.side !== u.side || q.slot !== u.slot)
      return
    }
    if (!TYPES[u.kind].air && !machine(u.kind)) this.graves.remember(u, b.game.tick)
    const mark = b.bites.find((q) => q.side === u.side && q.slot === u.slot)
    if (!mark) return
    b.bites = b.bites.filter((q) => q !== mark)
    const source = this.outbreak.get(mark.by)
    if (
      source &&
      !source.returning &&
      !this.full(source.approach) &&
      b.event?.name === 'blood' &&
      b.event.active
    ) {
      this.raised[source.approach]++
      if (this.report) this.report[u.side].turned++
      const risen = this.create('zombie', u, source.approach, -1, source.lane)
      // A turned soldier starts in the ranks. Let it bite on its first
      // action before the surrounding army can erase the new threat.
      this.state.get(risen)!.cool = 0
    }
  }
  private infections() {
    const b = this.b
    for (const q of [...b.bites]) {
      const u = b.units(q.side)[q.slot]
      const h = b.game.heroes[q.side]
      const victim = h.slot === q.slot ? h : u
      q.left -= STEP
      const warded = b.fight.ward(q.side, victim)
      if (warded || (q.bell===undefined ? !this.outbreak.has(q.by) : b.journey?.unliving.cured(u,q))) {
        // The ward clears an existing bite without handing the rescuer's
        // reward to a soldier. Marks expiring at dawn stay uncounted.
        if (warded && this.report) this.report[q.side].saved++
        b.bites = b.bites.filter((other) => other !== q)
        continue
      }
      if (q.left > 1e-6) continue
      victim.hp = 0
      if (victim === u) b.game.fallen(u)
      // A controlled victim follows the normal takeover path on this tick.
      // It consumes the mark and the original commander timer stays intact.
    }
  }
  private choose(m: Mob, mem: Memory): Target | undefined {
    const b = this.b,
      chief = m.kind === 'chief' || m.kind === 'invader',
      wolf = m.kind === 'wolf'
    let best = Infinity,
      target: Target | undefined
    for (const s of SIDES) {
      const h = b.game.heroes[s]
      const consider = (obj: Target, weight = 1) => {
        if (!obj.hp || (m.kind === 'saucer' && mem.last === obj)) return
        if (m.kind === 'overlord' && dist2(obj, mem.home) > 380 ** 2) return
        if (m.kind === 'raider' && b.event?.name === 'freeze' && dist2(obj, mem.home) > 295 ** 2) return
        if (m.kind === 'colossus' && b.event?.name === 'nest' && dist2(obj, mem.home) > 380 ** 2) return
        // A retreat works unless an infected soldier brings the outbreak
        // home. Each fresh conversion anchors its own band at the loss.
        if ((m.kind === 'zombie' || m.kind === 'caller') && dist2(obj, mem.home) > 425 ** 2) return
        if ((mem.site >= 0||mem.roadGuard) && dist2(mem.home, obj) > 149 ** 2) return
        // A raiding party follows its own road. Both armies remain valid
        // targets on that bank, even if the flag changes hands.
        if (
          mem.site < 0 &&
          m.kind !== 'overlord' &&
          (obj.x - MID.x) * sign(mem.approach) > 136 &&
          dist2(m, obj) > 196 ** 2
        )
          return
        const d = dist2(m, obj) * weight
        if (d < best) {
          best = d
          target = obj
        }
      }
      if (mem.site >= 0||mem.roadGuard) {
        consider(h)
        if (!s && b.game.partner) consider(b.game.partner)
        b.game.army.nearby(mem.home, 149, (u) => {
          if (u.side === s && !TYPES[u.kind].air) consider(u)
        })
        continue
      }
      if (
        chief ||
        m.kind === 'saucer' ||
        m.kind === 'colossus' ||
        m.kind === 'zombie' ||
        m.kind === 'caller' ||
        m.kind === 'drake'
      ) {
        for (const post of b.buildings)
          if (post.owner === s && online(post)) {
            if (m.kind === 'saucer' && ['tower', 'bastion', 'fort', 'castle'].includes(post.kind))
              consider(post, 0.055)
            if (m.kind === 'saucer' && producer(post.kind)) consider(post, 0.15)
            if (m.kind === 'colossus' && producer(post.kind)) consider(post, 0.28)
            if ((m.kind === 'zombie' || m.kind === 'caller' || m.kind === 'drake') && producer(post.kind))
              consider(post, mem.lane === 1 ? 0.34 : 2.6)
            if (chief && producer(post.kind))
              consider(post, post.beds?.regular || post.beds?.major ? 0.045 : 0.09)
          }
      }
      consider(h, 1.35)
      if (!s && b.game.partner) consider(b.game.partner, 1.35)
      for (const u of b.units(s)) {
        if (!u.hp) continue
        // Most of the formation is outside the current search radius.
        // Reject those bodies before looking up role or wound bonuses.
        if (
          !chief &&
          m.kind !== 'saucer' &&
          dist2(m, u) > best * (m.kind === 'drake' ? 48 : m.kind === 'zombie' ? 2.4 : 1)
        )
          continue
        if (TYPES[u.kind].air) continue
        let w = 1
        if (chief && (u.duty || u.kind === 'builder')) w = 0.025
        if (m.kind === 'saucer' && machine(u.kind)) {
          if (u.stun > 0.85) continue
          w = 0.006
        }
        if (m.kind === 'caller' && u.hp < TYPES[u.kind].hp * 0.88) w = 0.45
        if (m.kind === 'zombie' && u.hp < TYPES[u.kind].hp * 0.75) w = 0.42
        if (wolf && u.kind === 'shield') w = 3
        if (m.kind === 'drake' || wolf) {
          let density = 0
          b.game.army.nearby(u, 67, (v) => {
            if (v.side === s) density++
          })
          w *= wolf ? Math.min(7, density) : 1 / Math.max(1, density)
          if (
            !wolf &&
            b.zones.some(
              (z) =>
                z.owner === -1 &&
                (z.kind === 'dive' || z.kind === 'fire') &&
                dist2(u, { x: z.tx, y: z.ty }) < 114 ** 2,
            )
          )
            w *= 12
        }
        consider(u, w)
      }
    }
    return target
  }
  private targets = new Map<Mob, Target>()
  private move(m: Mob, v: Vec, speed: number) {
    const flies = airborne(m)
    const p = flies ? v : this.b.navigation.roam(m,v)
    const d = Math.sqrt(dist2(m, p))
    if (d > 2) {
      m.dir = facing(m, p)
      m.x += Math.cos(m.dir) * Math.min(d, speed * STEP)
      m.y += Math.sin(m.dir) * Math.min(d, speed * STEP)
    }
    if (!flies) contain(m, this.b, -1)
  }
  sheltered(m: Vec, spot: Vec) {
    if (this.b.fight.starBlocked(m, spot)) return true
    if (this.b.journey && !airborne(m) && !airborne(spot) && terrainBlocked(m,spot)) return true
    const margin = MAX_HALF_SPAN + 3
    const left = Math.min(m.x, spot.x) - margin, right = Math.max(m.x, spot.x) + margin
    const top = Math.min(m.y, spot.y) - margin, bottom = Math.max(m.y, spot.y) + margin
    for (const w of this.b.buildings)
      if (w.x >= left && w.x <= right && w.y >= top && w.y <= bottom && solid(w) && fortification(w.kind)) {
        const edge = edgeOf(w)
        if (edge ? intersects(edge, m, spot, 2) : segment(w, m, spot, buildingRadius(w.kind) - 2)) return true
      }
    return false
  }
  impact(m: Mob, z: Zone) {
    const mem = this.state.get(m)
    if (!mem || !m.hp) return
    if (m.kind === 'caller' && z.kind === 'spell' && !mem.returning &&
        this.b.event?.name === 'blood' && this.b.event.active) {
      if (this.sheltered(m, { x: z.tx, y: z.ty })) return
      const b = this.b
      const patch = { x: z.tx, y: z.ty }
      // The caller can be staggered or killed to release its whole group.
      let budget = 1 + tier(this.threat) + Number(b.event!.stage === 3)
      b.game.army.nearby(patch, z.radius, (u) => {
        if (budget > 0 && u.hp && !this.sheltered(m, u)) {
          const before = b.bites.length
          this.bite(u, m)
          if (before < b.bites.length) budget--
        }
      })
      if (b.event!.stage >= 2) {
        for (let i = 0; i < (b.event!.stage === 3 ? 2 : 1) && !this.full(mem.approach); i++) {
          const spot = ground(b, { x: patch.x + 24 * (i - 1), y: patch.y })
          if (!this.sheltered(m, spot)) this.create('zombie', spot, mem.approach, -1, mem.lane)
        }
      }
    }
    if (mem.giant && z.kind==='slam') mem.giant.landed(m,this.b.game.tick)
    if (mem.guard) this.frontier.impact(this.b, m, z)
    if (z.kind === 'dive') {
      m.x = z.tx
      m.y = z.ty
      mem.stun = 1.6
    }
    if (z.kind === 'beam') {
      mem.stun = 1.3
      mem.last = this.targets.get(m)
      this.targets.delete(m)
      m.mark = -1
    }
    if (
      m.kind === 'invader' ||
      m.kind === 'chief' ||
      (m.kind === 'colossus' && this.b.event?.name === 'nest')
    ) {
      const p = this.targets.get(m)
      if (p && 'site' in p && p.hp && producer(p.kind) && dist2(p, { x: z.tx, y: z.ty }) < 55 ** 2)
        this.b.land.disable(p, m.kind === 'colossus' ? 9 : 21, m)
    }
  }
  // Do not turn the sentry's warning into a splash attack. Only the body
  // it threatened can be hit, and only while it remains inside the tell.
  guardImpact(m: Mob, z: Zone) {
    const mem = this.state.get(m)
    if (!mem?.strike) return
    const { target, life } = mem.strike
    mem.strike = undefined
    if (!m.hp || !target.hp || (isTroop(target) ? target.serial : target.life) !== life ||
        dist2(target, {x: z.tx, y: z.ty}) > z.radius ** 2 ||
        dist2(target, m) > 55 ** 2 || this.sheltered(m, target)) return
    m.hit = .22
    if (isTroop(target)) this.b.fight.hurt(target, 9, m)
    else if (this.b.game.hitHero(target, m, 20, 3) === 'parry') mem.stun = .68
  }

  private wagonGuard(site: number) {
    return this.b.sites[site]?.name === 'wagon'
  }

  private act(m: Mob) {
    const b = this.b,
      mem = this.state.get(m)!
    m.hit = Math.max(0, m.hit - STEP)
    mem.cool -= STEP
    mem.stun -= STEP
    if (mem.site === TRAVELLER&&!mem.roadGuard) return
    if (!m.hp || mem.stun > 0 || b.fight.locked(m) || b.journey?.war.held(m) || b.journey?.sky.held(m)) return
    if (m.militia && b.journey?.stand.defend(m))return
    if (mem.returning) {
      mem.retire ??= b.game.tick + 210
      if (b.game.tick >= mem.retire) {
        m.hp = 0
        return
      }
      m.mark = -1
      this.move(m, { x: m.x, y: m.y > MID.y ? FIELD.height : 0 }, 98)
      if (m.y < 50 || m.y > FIELD.height - 50) m.hp = 0
      return
    }
    if(mem.giant) {
      mem.giant.act(b,m)
      return
    }
    if (mem.guard) {
      this.frontier.engage(b, m, mem.guard, (to, speed) => this.move(m, to, speed))
      return
    }
    let mark = this.targets.get(m)
    if (!mark?.hp || (b.game.tick / 2 + m.id) % 12 === 0) {
      mark = this.choose(m, mem)
      if (mark) this.targets.set(m, mark)
      else this.targets.delete(m)
    }
    if (m.kind==='drake' && b.journey && migration(b,m,mark)) {
      if (mark) {
        m.mark='site' in mark ? b.buildings.indexOf(mark) : -1
        if (dist2(m,mark)<235**2) this.active.add('site' in mark ? mark.owner : mark.side)
      }
      return
    }
    if (!mark) {
      m.mark = -1
      this.move(m, mem.home, 49)
      return
    }
    if (m.kind !== 'drake' && m.kind !== 'saucer') {
      // Strike a blocking wall before the crew it protects. The impact
      // cannot disable a workshop through masonry.
      const reach = m.kind === 'caller' ? 265 : 110
      const margin = reach + MAX_HALF_SPAN
      for (const wall of b.plots.at(m,margin,b.buildings)) {
        if (Math.abs(m.x - wall.x) > margin || Math.abs(m.y - wall.y) > margin) continue
        if (!solid(wall) || wall === mark || !fortification(wall.kind)) continue
        const r = buildingRadius(wall.kind)
        const e = edgeOf(wall)
        if (
          e
            ? flatDistance(e, m) < reach ** 2 && intersects(e, m, mark, 4)
            : dist2(m, wall) < (r + reach) ** 2 && segment(wall, m, mark, r + 4)
        ) {
          mark = wall
          this.targets.set(m, wall)
          break
        }
      }
    }
    m.mark = 'site' in mark ? b.buildings.indexOf(mark) : -1
    const side = 'site' in mark ? mark.owner : mark.side
    if (mem.site < 0 && dist2(m, mark) < 235 ** 2) this.active.add(side)
    const k = m.kind,
      orc = k === 'chief' || k === 'invader'
    const stage = b.event?.stage ?? 0
    const reach =
      k === 'drake'
        ? 248
        : k === 'saucer'
          ? mem.last
            ? 172
            : 221
          : orc
            ? 62 + ('site' in mark ? buildingRadius(mark.kind) : 0)
            : k === 'overlord' || k === 'colossus'
              ? 79
              : k === 'caller'
                ? mem.cool > 0
                  ? 159
                  : 258
                : 'site' in mark
                  ? 32 + buildingRadius(mark.kind)
                  : k === 'zombie'
                    ? 32
                    : 32
    const point = 'site' in mark ? contact(mark, m) : mark
    if (dist2(m, point) > reach ** 2 || b.fight.starBlocked(m, point) ||
        (b.journey && !airborne(m) && !airborne(point) && terrainBlocked(m,point))) {
      this.move(
        m,
        point,
        k === 'wolf'
          ? 107
          : k === 'caller'
            ? 91
            : k === 'zombie'
              ? 99 + stage * 4 + (m.id % 7) * 2.5
              : k === 'drake' || k === 'saucer'
                ? 123
                : 76,
      )
      return
    }
    if (mem.cool > 0) return
    m.dir = facing(m, point)
    if (k === 'caller' && 'site' in mark && fortification(mark.kind)) {
      if (b.fight.warn('slam', -1, m, point, 30, 1, 19, m)) mem.cool = 4
      else mem.cool = 0.6
      return
    }
    if (k === 'caller') {
      if (b.fight.warn('spell', -1, m, point, 87 + 6 * stage, 1.25, 18 + stage * 3, m)) mem.cool = 5.1
      else mem.cool = 0.5
      return
    }
    if (k === 'drake' || k === 'saucer' || k === 'colossus' || k === 'overlord' || orc) {
      const which = k === 'drake' ? 'dive' : k === 'saucer' ? 'beam' : 'slam'
      const end = k === 'saucer' ? { x: m.x + Math.cos(m.dir) * 282, y: m.y + Math.sin(m.dir) * 282 } : point
      const radius = k === 'saucer' ? 24 : orc ? (k === 'chief' ? 52 : 38) : k === 'drake' ? 61 : 74
      if (
        b.fight.warn(
          which,
          -1,
          m,
          end,
          radius,
          orc ? 0.88 : 1.3,
          orc ? (k === 'chief' ? 31 : 24) : k === 'drake' ? 27 : k === 'saucer' ? 25 : 34,
          m,
        )
      )
        mem.cool = orc ? 2.8 : k === 'saucer' ? 6.75 : 5
      else mem.cool = 0.6
      return
    }
    if (k === 'guard' && !('site' in mark) && this.wagonGuard(mem.site)) {
      if (b.fight.warn('slam', -1, m, mark, 35, .63, 9, m)) {
        mem.strike = {target: mark, life: isTroop(mark) ? mark.serial : mark.life}
        mem.cool = 1.39
      } else mem.cool = .2
      return
    }
    mem.cool = k === 'zombie' ? 1.1 : 1.39
    m.hit = 0.22
    if ('site' in mark) {
      b.land.hit(mark, k === 'zombie' ? 11 : 8, -1, m)
      return
    }
    if (isTroop(mark)) {
      if (k === 'zombie') this.bite(mark, m)
      b.fight.hurt(mark, k === 'zombie' ? 7 + stage : k === 'guard' ? 9 : 14, m)
    } else {
      const result = b.game.hitHero(mark, m, k === 'wolf' ? 25 : k === 'zombie' ? 18 : 20, 3)
      if (k === 'zombie' && result === 'hit' && mark.slot >= 0)
        this.bite(b.units(mark.side)[mark.slot], m)
      if (result === 'parry') {
        mem.stun = 0.68
        this.rescue(m.id, side)
      }
    }
  }
  // Separate nearby bodies. Fighting a crowd should have a front line,
  // including at a wall, rather than every corpse occupying one pixel.
  private spaceTide() {
    const b = this.b
    const line = b.creatures.filter((m) => m.kind === 'zombie' && m.hp).sort((a, c) => a.x - c.x)
    for (let i = 0; i < line.length; i++) {
      const a = line[i]
      for (let j = i + 1; j < line.length; j++) {
        const c = line[j],
          dx = c.x - a.x,
          dy = c.y - a.y
        if (dx > 19) break
        if (Math.abs(dy) > 19) continue
        const d = Math.hypot(dx, dy)
        if (d >= 19) continue
        const shift = (19 - d) * 0.26,
          x = d ? (dx * shift) / d : shift,
          y = d ? (dy * shift) / d : 0
        a.x -= x
        c.x += x
        a.y -= y
        c.y += y
      }
      contain(a, b, -1)
    }
  }
  advance() {
    const b = this.b
    b.journey?.war.advance()
    this.calendar()
    this.infections()
    // Keep these under the same persistent guard rules as the ten town
    // sites. Event cleanup and boss counters operate only on roaming mobs.
    this.frontier.advance(b, (kind, p, guard) =>
      this.create(kind, p, p.x < MID.x ? 0 : 1, b.sites.length + guard.place, 0, guard))
    for (const m of b.creatures) if (m.hp) this.act(m)
    if(b.cityGuards){
      for(const m of b.cityGuards){
        if(m.hp)this.act(m)
        else{
          if(!this.state.get(m)?.returning)b.journey?.unliving?.death(m)
          this.state.delete(m)
          b.fight.stop(m)
        }
      }
      if(b.cityGuards.some(m=>!m.hp))b.cityGuards=b.cityGuards.filter(m=>m.hp)
    }
    if (this.outbreak.size) this.spaceTide()
    for (const m of b.creatures)
      if (!m.hp) {
        if(m.undead && b.journey?.unliving.guard.fatal(m as import('./afterlife').Dead))continue
        if(m.hybrid)b.journey?.guilds.death(m)
        else if(m.divinity)b.journey?.gods.death(m)
        else if(m.hardware)b.journey?.harvesters.death(m)
        else if(m.citadel)b.journey?.citadel.death(m)
        else if(!this.state.get(m)?.returning)b.journey?.unliving?.death(m)
        this.targets.delete(m)
        // Keep the dead biter's front and lane until dawn. Its mark can
        // still convert a victim or be removed by that front's caller.
        this.state.delete(m)
        b.fight.stop(m)
      }
    b.creatures = b.creatures.filter((m) => m.hp > 0)
  }
}
