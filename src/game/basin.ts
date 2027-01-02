import { Kingdom } from './kingdom'
import { trainedPace } from './troopMovement'
import { requestPledge } from './sharedDecision'
import { Realms } from './realms'
import { Frontier } from './frontier'
import { advanceCities } from './cityStates'
import { Journey } from './journey'
import { HeroGrowth } from './heroGrowth'
import { hornAid, hornCharge, hornHeal } from './talents'
import { maxHealth } from './vitals'
import { setIceFord } from './atlas'
import { resetLandscape } from './landscape'
import { staffHomeGuard } from './homeGuard'
import { rivalStation } from './initiativeTypes'
import { Survey } from './vision'
import { adopt } from './lineage'
import { Legacies } from './legacies'
import { castLegend, tickLegend } from './legendCombat'
import { Nearby } from './nearby'
import type { Battle } from './battle'
import type { Infantry } from './army'
import type { Formation } from './formation'
import { eraSeconds } from './campaignTime'
import {
  CAMPS,
  SIEGE_RADIUS,
  REPLACEMENT_DELAY,
  SIDES,
  dist2,
  foe,
  homeSign,
  type Fighter,
  type Input,
  type Pair,
  type Side,
  type Strike,
  type Vec,
} from './model'
import {
  basic,
  LEGEND_TROOP,
  MILESTONES,
  REWARDS,
  TYPES,
  isSupport,
  majorFor,
  extraSlots,
  type ActionName,
  type BasinView,
  type Bite,
  type Kind,
  type Loadout,
  type Loot,
  type Mob,
  type Notice,
  type RenownSource,
  type Scenario,
  type Structure,
  type TeamView,
  type WorldEvent,
  type Zone,
} from './content'
import { initialSupply, RecruitmentOffice, waveMax } from './economy'
import { DisruptionOffice } from './disruption'
import { rosterLimit, GROWTH_SLOTS, initialMuster, MusterOffice } from './muster'
import { canRallyStrike, earnedRank, SKILLS, styleBlock } from './skillRules'
import { activity } from './activity'
import { Expeditions } from './expedition'
import { canBuild, keyVillage, roadFind, expectPlot, serviceAction, mayEdit,nearEdit,buildingRadius, choices, contain, makeSites, online, stronghold, workingTech, USE } from './map'
import { reservedMajor } from './discoveries'
import { disband, sendSquad, updateSquads } from './squads'
import { canCall } from './fieldCommand'
import { Navigation } from './navigation'
import { Construction } from './construction'
import { Encounters } from './encounters'
import { Skirmish } from './skirmish'
import { Recovery } from './care'
import { graduate } from './doctrine'
import { Practice } from './practice'
import { Cohesion, signals } from './cohesion'
import { maneuver } from './maneuver'

function setup(plan: Loadout, size: number): TeamView {
  return {
    plan: { ...plan },
    era: 0,
    points: 0,
    primary: null,
    path: null,
    secondary: null,
    phase: 0,
    commitAt: 0,
    gear: 0,
    policy: 1,
    maintenance: { available:false, auto: true, improve:true, paused:false, queue:{} },
    crew: -1,
    supply: initialSupply(),
    aid:{post:-1,wait:0,interrupt:-1,restored:0},
    editing: -1,
    native: false,
    available: true,
    advanceAt: 0,
    completion: null,
    mastery: 0,
    rageUntil: 0,
    renown: 0,
    horn: 0,
    research: {used:0, blood:0,until:0,loaded:null,last:null,when:0},
    ward: 0,
    asset: null,
    assetSlot: -1,
    major: -1,
    majorState:{mode:'advance',deployed:-1,impact:-1,openUntil:-1},
    pin: null,
    pinned: 0,
    squads:[null,null,null],
    squadNews:null,
    sailing:0,
    ferry: 0,
    rally: -1,
    waveSite: -1,
    ground: size,
    cap: size,
    gain: null,
    gainAt: 0,
    regrouping: false,
    signals:signals(),
    escort: false,
    captainKills: 0,
    captainRescues: 0,
    captainStands: 0,
    note: null,
    noteAt: 0,
    action: null,
    focus: null,
    captures: 0,
    rescues: 0,
    parries: 0,
    captain: -1,
    captainSerial:0,
    exploits: 0,
    first: 0,
    firstBow: 0,
  }
}

export class Basin implements BasinView {
  readonly game: Battle
  readonly teams: Pair<TeamView>
  readonly sites: ReturnType<typeof makeSites>
  readonly buildings: Structure[] = []
  readonly plots = new Nearby<Structure>(430)
  readonly targets = new Nearby<Mob>(320)
  loot: Loot[] = []
  creatures: Mob[] = []
  // These citizens can be at war with just one captain. Wild creatures
  // are hostile to everyone, so only combine the two lists for display.
  cityGuards?: Mob[]
  zones: Zone[] = []
  event: WorldEvent | null = null
  stage = 0
  bites: Bite[] = []
  freeze = false
  readonly arms = new Kingdom(this)
  readonly supply=new RecruitmentOffice(this)
  readonly disruption = new DisruptionOffice(this)
  readonly muster?: MusterOffice
  readonly expeditions = new Expeditions(this)
  readonly navigation=new Navigation(this)
  readonly land: Construction
  readonly wild: Encounters
  readonly fight: Skirmish
  readonly awards = [new Set<string>(), new Set<string>()]
  readonly strengths: Pair<number> = [0, 0]
  readonly tech: Pair<number> = [0, 0]
  // Formation slots are reused by waves. Service numbers are not.
  private personnel:Pair<number>
  private nextTraining = [0, 0, 0]
  private trainingIndex(s: Side) { return !s && this.realms && this.game.visitingPartner ? 2 : s }
  private seed: number
  private calendarSeed: number
  readonly first: Side
  private readonly surveys = [new Survey(),new Survey()] as const
  private guestSurveys?: readonly [Survey, Survey]
  get survey() { return this.guestSurveys && this.game.visitingPartner ? this.guestSurveys : this.surveys }
  readonly worldSeed:number
  readonly borderlands?:true
  readonly legacies: Legacies
  readonly practice:Practice
  readonly frontier?:Frontier
  readonly journey?:Journey
  readonly deeds?:HeroGrowth
  realms?: Realms
  splitKingdoms() {
    const guest = setup(this.teams[0].plan, this.game.size)
    guest.available = false
    guest.adventurer = this.teams[0].adventurer
    // Both companies use the same physical slot index on the wire.
    guest.muster = this.teams[0].muster
    this.guestSurveys = [new Survey(), this.surveys[1]]
    this.realms = new Realms(this, guest)
  }
  kingsford?:import('./ford').Kingsford
  declare firstAge?: BasinView['firstAge']
  declare starAge?: BasinView['starAge']
  gauntlet?: BasinView['gauntlet']
  onslaught?: BasinView['onslaught']
  get ford(){return this.kingsford?.view}
  wandering(s: Side) { return !!s&&this.journey?.peaceAt!==undefined || !canBuild(this, s) }
  companion(u: Infantry) { return u.side === 0 && !!this.frontier?.view.comrades?.[u.slot] }
  get botReturning(){return this.practice.withdrawing}
  readonly recovery=new Recovery(this)
  readonly cohesion=new Cohesion(this)

  constructor(game: Battle, config: Scenario) {
    this.game = game
    this.personnel=[this.units(0).length,this.units(1).length]
    resetLandscape()
    setIceFord()
    this.seed = config.seed >>> 0
    this.worldSeed = this.seed
    this.borderlands = config.borderlands
    this.legacies = new Legacies(this, config)
    this.practice=new Practice(this,this.seed)
    this.first = Math.imul(this.seed, 0x9e3779b1) < 0 ? 1 : 0
    this.calendarSeed = (this.seed ^ 0x902d134b) >>> 0
    this.sites = makeSites(this.seed, config.intro,false,!!config.borderlands)
    this.teams = [setup(config.plans[0], game.size), setup(config.plans[1], game.size)]
    if (game.growth) {
      for (const t of this.teams) t.muster = initialMuster()
      if (game.soloGrowth && config.adventure && config.opening && game.kingdoms !== 'war')
        this.teams[0].muster!.expanded = true
      this.muster = new MusterOffice(this)
    }
    this.land = new Construction(this)
    this.fight = new Skirmish(this)
    this.wild = new Encounters(this)
    if (config.adventure && game.soloGrowth) this.journey = new Journey(this, config.opening, config.staged)
    if (this.journey?.opening && !config.staged) this.deeds = new HeroGrowth(this)
    for (const s of SIDES) {
      const h = game.heroes[s]
      h.x = CAMPS[s].x + homeSign(s) * 170
      h.y = CAMPS[s].y
      h.dir = homeSign(s) > 0 ? 0 : Math.PI
      h.weapon = this.teams[s].plan.weapon
      game.army.command(h, 'follow', 0)
      if (!this.wandering(s)) {
        staffHomeGuard(this, s)
        this.raiseCamp(s)
      }
      this.strengths[s] = this.teams[s].ground = game.army.count(h)
    }
    if(game.soloGrowth)this.frontier=new Frontier(this)
    this.wild.start()
    this.journey?.start()
    for(const s of SIDES)this.survey[s].refresh(this,s)
    for (const s of SIDES) this.expeditions.preview(s)
    if (config.crisis) this.wild.crisis()
    else if (config.drill) this.wild.schedule(config.drill, 15, 1)
    else if (config.intro) this.wild.intro=true
  }
  raiseCamp(s: Side) {
    this.land.add(s, -1, 'yard', stronghold(s, 'yard'), true)
    this.land.add(s, -1, 'bastion', stronghold(s, 'bastion'), true)
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  // Combat, claims and training must never reroll the next world event.
  calendarRoll() {
    this.calendarSeed = (Math.imul(this.calendarSeed, 1664525) + 1013904223) >>> 0
    return this.calendarSeed / 4294967296
  }
  // Debrief counters stay on the host until a result, including reconnects.
  readonly record: NonNullable<BasinView['record']> = [{losses:0},{losses:0}]
  get wilderness(){return this.wild.frontier.state}
  snapshot(): BasinView {
    const { teams, sites, buildings, loot, creatures, zones, event, stage, bites, freeze } = this
    // Workshop guards and the native garrison belong to separate systems,
    // but a commander needs one accurate count of who still holds the site.
    let wilderness=this.wilderness
    for(const q of this.journey?.diaspora?.houses??[]){
      const t=this.frontier!.towns[q.town]
      if(t.wild<0||t.owner!==-1)continue
      const extra=this.journey!.guilds.garrison(t).length
      if(!extra)continue
      if(wilderness===this.wilderness)wilderness=wilderness.slice()
      wilderness[t.wild]={...wilderness[t.wild],guards:wilderness[t.wild].guards+extra}
    }
    const guest = this.game.visitingPartner && !this.wandering(0)
    const hero = this.game.heroes[0]
    const view: Pair<TeamView> = this.game.partner
      ? [{ ...teams[0], focus: guest ? (hero.hp ? this.focus(hero) : null) : teams[0].focus }, teams[1]]
      : teams
    const carried=view[0].spoils?.[0]
    if(carried) {
      view[0].asset=carried
      view[0].assetSlot=-1
      view[0].research={...view[0].research,loaded:null}
    }
    return { teams:view, worldSeed:this.worldSeed, borderlands:this.borderlands, wilderness:this.ford?undefined:wilderness, empire:this.journey?.peaceAt===undefined?this.practice.empire?.report:undefined, frontier:this.frontier?.view, journey:this.journey?.view, ford:this.ford,
      sites:this.realms?sites.map((site,i)=>{
        if(!site.inside?.[0])return site
        const pulse=this.land.pressure(i)
        const inside:Pair<number>=[!pulse || pulse.commander?0:pulse.here,site.inside[1]]
        return {...site,inside}
      }):sites, buildings, loot:this.realms ? loot.filter(l => l.owner !== 0 || this.land.recovering(l,0)) : loot,
      creatures:this.cityGuards?.length?creatures.concat(this.cityGuards.filter(m=>m.hp)):creatures,
      zones, event:this.journey?.unliving?.eclipse.event??event, stage, bites, freeze,
      gauntlet:this.gauntlet,
      ...(this.firstAge && {firstAge:this.firstAge}),
      ...(this.starAge && {starAge:this.starAge}),
      onslaught:this.onslaught,
      ...(this.game.outcome!==null && {record:this.record}) }
  }
  readonly reply: [Notice?, Notice?] = []
  say(s: Side, note: Notice, action: ActionName | null = null) {
    const t = this.teams[s]
    this.reply[s] = note
    t.note = note
    t.noteAt = this.game.tick
    t.action = action
  }
  award(s: Side, what: keyof typeof REWARDS, id = 0) {
    const k = what + id
    if (this.awards[s].has(k)) return false
    this.awards[s].add(k)
    const team = this.teams[s]
    team.points += REWARDS[what]
    team.gain = what
    team.gainAt = this.game.tick
    return true
  }
  earn(h: Fighter, amount: number, source: RenownSource = 'strike') {
    if (h.back) return
    if (h === this.game.partner) {
      this.game.withPartner(() => this.earn(h,amount,source))
      return
    }
    const t = this.teams[h.side]
    if (source === 'parry') t.parries++
    t.horn = Math.min(100, t.horn + amount * hornCharge(h))
    if (t.adventurer) return
    t.renown += amount
    const m = earnedRank(t.renown)
    if (m > t.mastery) {
      // Preserve the cause across coalesced frames and later notices on this tick.
      const list = (t.promotions ??= [])
      for (let rank = t.mastery; rank < m; rank++) list.push([this.game.tick, amount, source])
      t.mastery = m
      if(h.side===0)this.journey?.report({kind:'promotion',rank:m,source,gain:amount})
      this.say(h.side, 'rankUp')
    }
  }
  horn(h: Fighter) {
    const t = this.teams[h.side]
    if (t.horn < 100 || h.hp <= 0 || h.back || h.slot !== -1 || h.horn > 0) return false
    t.horn = 0
    if (!h.side){
      this.frontier?.horde?.beat(h)
      this.journey?.roost.call()
      this.journey?.citadel.horn()
      this.journey?.harvesters.horn()
      this.journey?.gods.horn()
      this.journey?.guilds.horn()
      if (!this.journey?.founding?.undying) {
        this.journey?.civilization.dragons.horn()
        this.journey?.civilization.wolves.horn()
        this.journey?.civilization.court.horn()
        this.journey?.civilization.gardens.horn()
      }
      this.journey?.crossing.bells.horn()
      if(!this.journey?.unliving?.horn())this.journey?.legion.horn()
    }
    this.wild.frontier.starfall(this, h)
    if (canRallyStrike(t)) t.rallyStrike = this.game.tick + SKILLS.hornDuration * 60
    const self = hornHeal(h)
    if (self) h.hp = Math.min(maxHealth(h), h.hp + self)
    const aid = hornAid(h) + (t.plan.specialty === 'warlord' ? SKILLS.hornHeal : 0)
    if (aid) {
      for (const u of this.units(h.side))
      if (u.hp && (h.side || !this.realms || this.realms.mine(u)) && !TYPES[u.kind].major && !u.recovering && dist2(h,u)<SKILLS.hornRadius**2) u.hp=Math.min(TYPES[u.kind].hp,u.hp+aid)
    }
    return true
  }
  units(s: Side) {
    return this.game.army.troops[s]
  }
  // A squad number only has meaning together with its commander's seat.
  // Looking the order up from a member works even outside input callbacks.
  squadsFor(u:Pick<Infantry,'side'|'captain'>){
    return !u.side&&this.game.partner&&(u.captain??0)!==this.game.seatId?
      this.game.partnerSquads!:this.teams[u.side].squads
  }
  // Training, refits and casualty thresholds count the acting ruler's
  // issued slots, including fallen recruits. A shared kingdom pools them.
  cohort(s: Side) {
    if (!s && this.realms) return this.realms.issued
    return this.teams[s].muster?.entered ?? this.game.size
  }
  formationSize(s: Side) {
    const army = !s && this.journey?.banners
    if (army && army.posts.length) return Math.max(1, this.strengths[s] - army.detached.length)
    return this.game.growth ? this.strengths[s] : this.game.size
  }
  has(s: Side, k: Structure['kind']) {
    return this.buildings.some((b) => b.owner === s && b.kind === k && online(b) &&
      (s || !this.realms || this.realms.buildingOwner(b) === this.game.seatId))
  }
  onGround(s: Side) {
    const h = this.game.heroes[s]
    return (
      Number(h.slot >= 0 && h.hp > 0) +
      this.units(s).reduce((n, u) => n + Number(u.hp > 0 && !TYPES[u.kind].air), 0)
    )
  }
  exposed(s: Side) {
    // The two kingdoms have their own capitals. The original blue camp
    // is an empty starting point, not a shared defeat condition.
    if (!s && this.realms) return false
    if (this.wandering(s)) return false
    const enemy = foe(s),
      camp = CAMPS[s],
      h = this.game.heroes[enemy]
    return (
      !this.onGround(s) ||
      !this.buildings.some(
        (b) =>
          b.owner === s &&
          b.site < 0 &&
          b.hp > 0 &&
          b.progress >= 1 &&
          (b.kind === 'yard' || b.kind === 'bastion' || b.kind === 'fort' || b.kind === 'castle'),
      ) ||
      (h.hp > 0 && h.slot >= 0 && dist2(h, camp) < SIEGE_RADIUS ** 2) ||
      this.units(enemy).some((u) => u.hp && !u.away && !TYPES[u.kind].air && dist2(u, camp) < SIEGE_RADIUS ** 2)
    )
  }
  waveLimit(s: Side) {
    return waveMax(this.game.size,this.has(s,'yard'))
  }
  rallyPoint(s: Side) {
    const t = this.teams[s]
    const v = t.escort ? (this.returnPoint(s) ?? this.sites[t.rally]) : this.sites[t.rally]
    return v && v.owner === s ? v : undefined
  }
  waveDestination(s: Side, v = this.rallyPoint(s)) {
    if (!v || v.contested || !this.supply.clear(s, v)) return
    if (keyVillage(v) && activity(v.evacuation, this.game.tick) !== 'productive') return
    return v
  }

  arrive(u: Infantry, _index: number, point: Vec) {
    this.place(u, point, ++this.personnel[u.side])
  }
  enlist(u: Infantry, point: Vec) {
    if (!u.side && this.game.partner) u.captain = this.game.claimant(point)
    this.place(u, point, u.slot + 1)
  }
  private place(u: Infantry, point: Vec, serial: number) {
    u.fit=undefined
    u.serial=serial
    if (this.game.growth) {
      u.dir = homeSign(u.side) > 0 ? 0 : Math.PI
      u.moving = false
      u.stun = u.hurt = u.swing = u.rest = u.vx = u.vy = 0
      u.wait = 0.4
    }
    u.defeatedBy=undefined
    u.vacantUntil=undefined
    u.struckAt=u.actionAt=u.returnedUntil=u.tendedAt=u.coveredUntil=u.slowedUntil=u.inspiredUntil=undefined
    u.kind = basic(u.slot)
    u.trained = false
    u.guard=false
    u.group=0
    u.speed = trainedPace(u.base, u.kind)
    u.hp = TYPES[u.kind].hp
    u.duty = undefined
    u.rotation = undefined
    u.retiring = u.merit = u.leaders = u.rescues = u.stands = 0
    u.victories = u.escorts = undefined
    u.x=point.x
    u.y=point.y
  }
  safe(pos: Vec, s: Side) {
    const e = foe(s),
      h = this.game.nearestHero(e, pos)
    return (
      !(h.hp && dist2(h, pos) < 188 ** 2) &&
      !this.game.army.closest(e, pos, 160) &&
      !this.creatures.some((m) => m.hp && dist2(m, pos) < 118 ** 2)
    )
  }
  returnPoint(s: Side) {
    return this.sites
      .filter(
        (v) =>
          v.owner === s && !v.contested && ['ashwick', 'bramble', 'outpost'].includes(v.name) && this.supply.clear(s,v),
      )
      .sort((a, b) => dist2(a, this.game.heroes[s]) - dist2(b, this.game.heroes[s]))[0]
  }
  constrain(pos: Vec, side: Side) {
    contain(pos, this, side)
  }
  // A training assignment changes one live slot. Retain wound percentage,
  // the soldier's history and its place in a detachment.
  train(u: Infantry, k: Kind) {
    if (!u.hp || u.kind === k) return
    // Refit from the previous ratio until actual damage or healing changes
    // HP. Repeated range outages must not grind a veteran down by rounding.
    const ratio=u.fit?.hp===u.hp?u.fit.ratio:u.hp/TYPES[u.kind].hp
    u.hp=Math.max(1,Math.floor(ratio*TYPES[k].hp+1e-9))
    u.fit={ratio,hp:u.hp}
    u.kind = k
    u.speed = trainedPace(u.base, k)
    u.wait = Math.max(0.4, u.wait)
    u.trained = true
    if (k === 'archer' && !this.teams[u.side].firstBow) this.teams[u.side].firstBow = this.game.tick
    if (TYPES[k].major) {
      const t=this.teams[u.side]
      t.major = u.slot
      t.majorState={mode:'advance',deployed:this.game.tick,impact:-1,openUntil:-1}
      u.rotation=undefined
    }
  }
  lost(u: Infantry): void {
    if (!u.side && this.game.partner && u.captain!==undefined && u.captain!==this.game.seatId)
      return this.game.asCaptain(u.captain, () => this.lost(u))
    this.journey?.unliving?.record(u)
    this.journey?.harvesters?.lost(u)
    this.journey?.guilds?.lost(u)
    this.journey?.legion.lost(u)
    this.land.releaseSoldier(u)
    this.recovery.release(u)
    this.cohesion.lost(u)
    u.vacantUntil=this.game.tick+60*REPLACEMENT_DELAY
    const t = this.teams[u.side]
    if (t.muster) {
      t.muster.losses = this.record[u.side].losses
      this.strengths[u.side] = t.muster.entered + t.muster.paid - t.muster.losses
    }
    if (t.captain === u.slot) this.recordCaptain(u.side)
    if (t.crew === u.slot) t.crew = -1
    if (t.major === u.slot) {
      t.major = -1
      if (t.assetSlot !== u.slot) this.land.dropMajor(u)
    }
    if (t.assetSlot === u.slot) {
      t.research.loaded = null
      t.asset = null
      t.assetSlot = -1
    }
    u.guard=false
    u.group=0
    this.wild.loss(u)
    this.fight.stop(u)
  }
  gain(s: Side, source?: Infantry, personal=true): void {
    if (!s && this.realms && source?.captain !== undefined && !this.realms.mine(source))
      return this.game.asCaptain(source.captain, () => this.gain(s,source,personal))
    this.award(s, 'commanderDown')
    if (source) {
      source.merit += 5
      source.leaders++
    }
    if(personal)this.earn(!s && source && this.game.partner ? this.game.captain(source.captain??0) :
      this.game.heroes[s], 4, 'commander')
  }
  fieldLimit(s: Side) {
    const base = this.game.growth ? rosterLimit(this.teams[s].era, this.teams[s].muster) : this.game.size
    const cap = base + (this.has(s, 'training') ? extraSlots(base) : 0)
    return this.game.growth ? Math.min(GROWTH_SLOTS, cap) : cap
  }
  private develop(s: Side) {
    const t = this.teams[s]
    // Passive learning gets a quiet camp through the opening. Beyond that,
    // charting new territory, holding ground and prevailing in fights matter.
    const campaign=this.journey?.memory
    const passive=campaign ? 30*60 : t.era ? 300 : 180
    if (this.game.tick % passive === 0 && t.points < MILESTONES[3]-15) t.points++
    // Both kingdoms use the same calendar. A long opening can qualify
    // the ruler for era II, but never give all three promotions at once.
    if (t.era < 3 && t.points >= MILESTONES[t.era + 1] &&
        (!campaign || this.journey!.founded && !eraSeconds(t,this.game.tick))) {
      t.era++
      t.advanceAt = this.game.tick
      if (t.era === 1) t.first = this.game.tick
      this.say(s, 'nextEra')
      this.nextTraining[this.trainingIndex(s)] = this.game.tick + 120
    }
    const tech = this.tech[s] = workingTech(this,s)
    if (t.era < 1) return
    const needsCrew = !!t.path && tech >= 2 && !t.native && t.major < 0 &&
      !this.loot.some((l) => this.land.recovering(l,s) && reservedMajor(l))
    if (!needsCrew) t.crew = -1
    const training = this.nextTraining[this.trainingIndex(s)] <= this.game.tick
    if (!training && !(needsCrew && (t.era === 3 || this.game.tick % 12 === 0))) return
    const candidates = this.recruits(s)
    if (needsCrew && t.path) {
      // Track one real, on-duty-capable survivor without removing it from battle.
      // Do not delay the IV arrival behind the ordinary retraining cooldown.
      const eligible=candidates.filter(u=>this.land.available(u,undefined,false,true))
      const crew = eligible.find((u) => u.slot === t.crew) ??
        eligible.find((u) => (u.kind === 'warrior' || u.kind === 'builder') && u.hp >= TYPES[u.kind].hp * .75) ??
        eligible[0]
      t.crew = crew?.slot ?? -1
      if (crew) {
        if (t.era >= 3) {
          this.train(crew, majorFor(t.path))
          t.native = true
          t.crew = -1
          this.say(s, 'retrained')
        }
        candidates.splice(candidates.indexOf(crew), 1)
      }
    }
    if (!training) return
    this.nextTraining[this.trainingIndex(s)] = this.game.tick + 30
    graduate(this,s,candidates)
  }

  private recruits(s: Side) {
    const t = this.teams[s]
    // The older road rehearsals use their original training mix. In Solo
    // and the siege rehearsal, watchmen keep their assigned ground roles.
    const rival=s?this.journey?.conquest?.rival:undefined
    const preserveWatch=!!rival?.initiative&&(!rival.trial||rival.siege?.trial)
    return this.units(s).filter(u =>
      (s || !this.realms || this.realms.mine(u)) &&
      u.hp && !u.duty && !u.recovering && !u.group && !this.companion(u) && !this.journey?.guilds.member(u) &&
      !(preserveWatch&&rivalStation(this,u))&&!(this.journey?.banners?.posted(u)&&u.trained) &&
      (!t.legend || u.kind !== LEGEND_TROOP[t.legend.id]) &&
      u.slot !== t.assetSlot && u.slot !== t.major && !(t.pin && isSupport(u.kind)) &&
      u.stun <= 0 && !u.hurt && !u.swing && !this.fight.locked(u) &&
      this.game.army.chops[s]?.slot !== u.slot &&
      !this.bites.some(q => q.side === s && q.slot === u.slot))
  }

  command(h: Fighter, cmd: Input, angle: number, attacking = false) {
    if(this.kingsford && (cmd.interact||cmd.works||cmd.edit!==undefined||cmd.lineage||cmd.dispatch))return
    this.reply[h.side] = undefined
    const s = h.side,
      t = this.teams[s]
    if (this.game.partner && !s && cmd.interact && cmd.expect &&
        ['relic','emitter','device'].includes(cmd.expect.action)) {
      const wanted=cmd.expect
      const drop=this.loot.find(l=>l.id===wanted.target && l.kind===wanted.action && l.expires>0 && l.owner===-1)
      // Honor the exact item seen on F, with a little room for movement
      // between the guest snapshot and the input reaching the host.
      if(!drop || !h.hp || h.back || h.slot!==-1 || dist2(h,drop)>(USE+28)**2)
        return this.say(s,'missedFind')
      return this.land.claim(s,drop)
    }
    if (this.wandering(s)) {
      if (cmd.interact) {
        if (cmd.expect && cmd.expect.action!=='rally') {
          const find=roadFind(this,h)
          if (find && find.kind===cmd.expect.action && find.id===cmd.expect.target) this.land.claim(s,find)
          else this.say(s,'changedSite')
        } else if (!requestPledge(this,this.journey!.town,cmd.expect?.target)) this.say(s, 'changedSite')
        return
      }
      if (cmd.works || cmd.lineage || cmd.edit !== undefined) return this.say(s, 'choiceLocked')
    }
    if (cmd.lineage) {
      if (!adopt(t, cmd.lineage, this.game.tick)) return this.say(s, 'choiceLocked')
      this.tech[s] = t.phase
      // Formation slots and wounds survive the refit. Troops occupied by
      // combat, work or detachments catch up with later training waves.
      if (t.phase < 3) graduate(this, s, this.recruits(s), true)
      this.nextTraining[this.trainingIndex(s)] = this.game.tick + 30
      return
    }
    if (cmd.awaken) {
      if (!this.legacies.choose(s, cmd.awaken)) this.say(s, 'missedFind')
      return
    }
    if (cmd.invoke) {
      castLegend(this, s)
      return
    }
    if (cmd.style) {
      const block = styleBlock(h, t, this.game.tick)
      if (h.life !== cmd.style.life || block === 'commander') this.say(s, 'styleLife')
      else if (block === 'rank') this.say(s, 'styleLocked')
      else if (attacking || block === 'busy') this.say(s, 'styleBusy')
      else if (block === 'combat') this.say(s, 'styleCombat')
      else {
        t.bashStyle = cmd.style.style
        this.say(s, 'styleSet')
      }
      return
    }
    if(!s&&cmd.order)this.journey?.banners?.lead()
    if (cmd.order === 'follow') {
      t.pin = null
      if (cmd.recallAll) this.recall(s)
      else if (this.game.soloGrowth && !s) this.recall(s,h)
    }
    if (cmd.pin && (s || !this.game.partner)) {
      const archers = this.units(s).filter((u) => u.hp && isSupport(u.kind) && !u.group && !u.guard && !this.journey?.banners?.target(u))
      if (t.pin) {
        t.pin = null
        this.say(s, 'released')
      } else {
        const mean = (key: 'x' | 'y') => archers.reduce((sum, u) => sum + u[key], 0) / archers.length
        t.pin = archers.length ? { x: mean('x'), y: mean('y') } : { x: h.x - homeSign(s) * 72, y: h.y }
        this.say(s, 'pinned')
      }
    }
    if (cmd.dispatch) {
      sendSquad(this,h,cmd.dispatch,angle)
      return
    }
    if (h.hp > 0) {
      if (cmd.edit!==undefined) {
        if(cmd.edit===-1) this.cancelEdit(s)
        else if (cmd.edit===nearEdit(this,s,h) && (cmd.editSerial===undefined || cmd.editSerial===this.buildings[cmd.edit].serial)) {
          t.editing=cmd.edit
          this.say(s,'editing')
        } else this.say(s,'changedSite')
        t.focus=this.focus(h)
      } else if(cmd.discover) this.land.study(s,cmd.discover)
      else if(cmd.works) this.land.request(s,cmd.works)
      else if (cmd.interact) {
        const p = this.focus(h)
        const live=p && expectPlot(this,p)
        const wanted=cmd.expect
        if (p?.replaces!==wanted?.replaces || (wanted && (!live || live.target !== wanted.target ||
          live.action !== wanted.action || live.pier !== wanted.pier || live.landing !== wanted.landing ||
          (wanted.serial!==undefined && wanted.serial!==live.serial) ||
          (wanted.raised!==undefined && wanted.raised!==live.raised)))) this.say(s,'changedSite')
        else this.land.act(s,p)
      }
    }
  }
  cancelEdit(s:Side) {
    const team=this.teams[s]
    if(team.editing<0) return
    team.editing=-1
    team.focus=null
    this.say(s,'editEnded')
  }
  recall(s: Side, near?: Vec) {
    this.teams[s].squads.forEach((q,i) => {
      if (q && !s && this.game.partner && !this.units(0).some(u =>
        u.hp && u.group===i+1 && (u.captain??0)===this.game.seatId)) return
      if(q && (!near || canCall(near,q))) disband(this,s,i+1)
    })
  }
  private focus(h: Fighter) {
    const plots = choices(this, h.side)
    // A destroyed factory and its tank can share a point. Recovery is
    // time-sensitive. Prefer it over rebuilding when both are available.
    const priority = (p: (typeof plots)[number]) =>
      p.blocked ? 3 : p.action === 'cancelClaim' ? 0 : p.action === 'salvage' ? 1 : 2
    const nearest = plots
      .filter((p) => {
        const target =
          serviceAction(p.action) ? this.buildings[p.target] : null
        const radius = target ? Math.max(USE, buildingRadius(target.kind) + 33) : USE
        return dist2(h, p) < radius ** 2
      })
      .sort((a, b) => dist2(a, h) - dist2(b, h) || priority(a) - priority(b))[0]
    return nearest ?? null
  }
  refreshWorks(s: Side) {
    if (this.wandering(s)) return
    const h = this.game.heroes[s]
    this.land.workforce(s)
    this.teams[s].focus = h.hp ? this.focus(h) : null
  }
  before() {
    if(this.kingsford)return this.kingsford.before()
    this.plots.refresh(this.buildings)
    this.journey?.sky.advance()
    if(this.journey){
      const {stand,grove,iron}=this.journey
      this.journey.legion.advance()
      if(this.game.partner)this.game.withPartner(()=>this.journey!.legion.advance())
      stand.advance()
      grove.advance()
      iron.advance()
      stand.patrol()
      this.journey.unliving.advance()
      this.journey.citadel.advance()
      this.journey.harvesters.advance()
      this.journey.gods.advance()
      this.journey.guilds.advance()
      this.journey.crossing.advance()
      this.journey.patrol.advance()
      this.journey.nations.advance()
      this.journey.civilization.advance()
      if (this.realms) this.game.withPartner(() => this.journey!.civilization.advance())
      this.journey.travelers.advance()
      this.journey.relics.advance()
      this.journey.officer.advance()
      this.journey.chronicle.advance()
    }
    this.wild.advance()
    this.journey?.roost.advance()
    tickLegend(this)
    this.fight.update()
    this.land.update()
    this.frontier?.advance(this)
    advanceCities(this)
    this.arms.refresh()
    this.arms.step()
    this.navigation.refresh()
    this.plots.refresh(this.buildings)
    this.targets.refresh(this.creatures)
    for (const s of SIDES) {
      const t = this.teams[s],
        h = this.game.heroes[s]
      if(t.editing>=0 && (!h.hp || !mayEdit(this,s,h,t.editing))) this.cancelEdit(s)
      this.strengths[s] = this.game.army.count(h)
      if (this.game.tick%12===0)this.survey[s].refresh(this,s)
      this.legacies.update(s)
      if (!this.wandering(s)) this.develop(s)
      if (!s && this.realms) this.game.withPartner(() => {
        const guest = this.teams[0]
        if (guest.ward > 0) guest.ward = Math.max(0, guest.ward - 1 / 30)
        if (guest.editing >= 0 && !mayEdit(this,0,this.game.heroes[0],guest.editing)) this.cancelEdit(0)
        this.legacies.update(0)
        if (!this.wandering(0)) this.develop(0)
        if (this.game.tick % 24 === 0) this.expeditions.preview(0)
        if (this.game.tick % 4 === 0) this.refreshWorks(0)
      })
      if (t.ward > 0) t.ward = Math.max(0, t.ward - 1 / 30)
      if (this.game.tick % 24 === s * 12) this.expeditions.preview(s)
      if (this.game.tick % 12 === 0) {
        this.supply.preview(s)
        const point = this.waveDestination(s)
        t.waveSite = point ? this.sites.indexOf(point) : -1
      }
      if (this.game.tick % 4 === 0) this.refreshWorks(s)
      this.cohesion.update(s)
    }
  }
  maneuver(s: Side, group: Formation) {
    maneuver(this, s, group)
  }
  after() {
    if(this.kingsford){
      for(const s of SIDES)updateSquads(this,s)
      return
    }
    this.land.after()
    this.arms.refresh()
    // Match the first visible repaired or lost frame, including the
    // last hit after movement. Income was already earned before combat.
    for(const s of SIDES){
      this.teams[s].cap=this.fieldLimit(s)
      this.supply.refresh(s)
    }
    this.recovery.update()
    // Resolve visible status from actual locks and control after movement.
    for (const s of SIDES) {
      const t = this.teams[s]
      const major = this.units(s)[t.major]
      if(major) {
        const state=t.majorState
        if(this.game.heroes[s].slot===major.slot)state.mode='control'
        else if(major.recovering)state.mode='aid'
        else if(this.fight.locked(major))state.mode='windup'
        else if(major.stun>0||state.openUntil>this.game.tick)state.mode='exposed'
      }
      t.pinned = 0
      updateSquads(this,s)
      if (!s && this.game.partner) this.game.withPartner(() => updateSquads(this,0))
      const h=this.game.heroes[s]
      const lastStand = this.game.tick % 300 === 0 ? this.lastStandBySeat(s) : undefined
      for (const u of this.units(s))
        if (u.hp || (h.slot===u.slot&&h.hp)) {
          if (u.hp && !u.group && !u.guard && t.pin && isSupport(u.kind)) t.pinned++
          if (lastStand?.[u.captain ?? 0] && this.game.tick-(u.actionAt??-1000)<240 && !u.stands) {
            u.merit += 2
            u.stands++
          }
        }
      if (this.game.tick % 30 === 0) this.captain(s)
    }
  }
  private lastStandBySeat(s: Side): Pair<boolean> {
    const depleted = (living: number, issued: number) => living < issued * 0.12
    if (s || !this.realms) {
      const shared = depleted(this.strengths[s], this.cohort(s))
      return [shared, shared]
    }
    // Count each kingdom's issued slots once, including its fallen soldiers.
    const living = [0, 0], issued = [0, 0]
    for (const u of this.units(0)) {
      if (!u.serial || u.captain === undefined) continue
      issued[u.captain]++
      if (u.hp) living[u.captain]++
    }
    return [depleted(living[0], issued[0]), depleted(living[1], issued[1])]
  }
  // A periodic or final tally covers both kingdoms. A casualty only
  // changes the surviving honoree in the fallen soldier's own kingdom.
  captain(s: Side) {
    this.recordCaptain(s)
    if (!s && this.realms) this.recordCaptain(0, foe(this.game.seatId))
  }
  private recordCaptain(s: Side, seat = this.game.seatId) {
    const t = !s && this.realms ? this.realms.team(seat) : this.teams[s]
    const u = this.honoree(s, seat)
    t.captain = u?.slot ?? -1
    t.exploits = u?.merit ?? 0
    t.captainSerial = u?.serial ?? 0
    t.captainKills = u?.leaders ?? 0
    t.captainRescues = u?.rescues ?? 0
    t.captainStands = u?.stands ?? 0
  }
  honoree(s: Side, seat = this.game.seatId) {
    const separate = !s && this.realms
    const h = separate ? this.game.captain(seat) : this.game.heroes[s]
    let best: Infantry | undefined
    for (const u of this.units(s)) {
      if (separate && u.captain !== seat) continue
      if ((u.hp || (h.slot === u.slot && h.hp)) && u.merit > (best?.merit ?? 0)) best = u
    }
    return best
  }
  blocked(pos: Vec, target: Vec, s: Side) {
    return this.fight.blocked(pos, target, s)
  }
  interactStrike(h: Fighter, move: Strike, power: number, automatic = false) {
    if(!h.side){
      this.journey?.gods.strike(move)
      this.journey?.crossing.strike(h,move)
      this.journey?.civilization.dragons.strike(h,move,power)
      this.journey?.civilization.wolves.strike(h,move,power)
    }
    this.fight.strike(h, move, power, automatic)
  }
  botOrder(cmd:Input) {
    return this.practice.order(cmd)
  }
}
