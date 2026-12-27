import type { Battle } from './battle'
import type { Infantry } from './army'
import type { Formation } from './formation'
import {
  CAMPS,
  FIELD,
  MID,
  SIEGE_RADIUS,
  REPLACEMENT_DELAY,
  SIDES,
  dist2,
  foe,
  sign,
  type Fighter,
  type Input,
  type Pair,
  type Side,
  type Strike,
  type Vec,
} from './model'
import {
  basic,
  MILESTONES,
  REWARDS,
  TYPES,
  isProject,
  type Path,
  isSupport,
  archerShare,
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
  type Scenario,
  type Structure,
  type TeamView,
  type WorldEvent,
  type Zone,
} from './content'
import { initialSupply, RecruitmentOffice, waveMax } from './economy'
import { SKILLS } from './skillRules'
import { economicPoint, mayEdit,nearEdit,buildingRadius, choices, contain, makeSites, online, snap, stronghold, remotePlots, workingTech, USE } from './map'
import { Navigation } from './navigation'
import { Construction } from './construction'
import { Encounters } from './encounters'
import { Skirmish } from './skirmish'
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
    crew: -1,
    supply: initialSupply(),
    editing: -1,
    native: false,
    available: true,
    advanceAt: 0,
    completion: null,
    mastery: 0,
    rageUntil: 0,
    renown: 0,
    horn: 0,
    ward: 0,
    asset: null,
    assetSlot: -1,
    major: -1,
    pin: null,
    pinned: 0,
    squad: null,
    ferry: 0,
    rally: -1,
    waveSite: -1,
    ground: size,
    cap: size,
    gain: null,
    gainAt: 0,
    regrouping: false,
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
  loot: Loot[] = []
  creatures: Mob[] = []
  zones: Zone[] = []
  event: WorldEvent | null = null
  stage = 0
  bites: Bite[] = []
  freeze = false
  readonly supply=new RecruitmentOffice(this)
  readonly navigation=new Navigation(this)
  readonly land: Construction
  readonly wild: Encounters
  readonly fight: Skirmish
  readonly awards = [new Set<string>(), new Set<string>()]
  readonly strengths: Pair<number> = [0, 0]
  readonly tech: Pair<number> = [0, 0]
  private nextTraining = [0, 0]
  private seed: number
  private calendarSeed: number
  readonly first: Side
  private aiNext = 0
  private countered = false
  private firstClash = 0
  private fallbackUntil = 0
  private lineStrength = 0
  get botReturning() { return this.game.tick < this.fallbackUntil }
  private regroup = [0, 0]
  private previous = [0, 0]

  constructor(game: Battle, config: Scenario) {
    this.game = game
    this.seed = config.seed >>> 0
    this.first = Math.imul(this.seed, 0x9e3779b1) < 0 ? 1 : 0
    this.calendarSeed = (this.seed ^ 0x902d134b) >>> 0
    this.sites = makeSites(this.seed)
    this.teams = [setup(config.plans[0], game.size), setup(config.plans[1], game.size)]
    this.land = new Construction(this)
    this.fight = new Skirmish(this)
    this.wild = new Encounters(this)
    for (const s of SIDES) {
      const h = game.heroes[s]
      h.x = s ? FIELD.width - 721 : 721
      h.weapon = this.teams[s].plan.weapon
      game.army.command(h, 'follow', 0)
      this.land.add(s, -1, 'yard', stronghold(s, 'yard'), true)
      this.land.add(s, -1, 'bastion', stronghold(s, 'bastion'), true)
      this.previous[s] = game.size
      this.strengths[s] = game.size
    }
    this.wild.start()
    if (config.drill) this.wild.schedule(config.drill, 15, 1)
    else if (config.intro) this.wild.intro=true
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
  snapshot(): BasinView {
    const { teams, sites, buildings, loot, creatures, zones, event, stage, bites, freeze } = this
    return { teams, sites, buildings, loot, creatures, zones, event, stage, bites, freeze }
  }
  say(s: Side, note: Notice, action: ActionName | null = null) {
    const t = this.teams[s]
    t.note = note
    t.noteAt = this.game.tick
    t.action = action
  }
  award(s: Side, what: keyof typeof REWARDS, id = 0) {
    const k = what + id
    if (this.awards[s].has(k)) return
    this.awards[s].add(k)
    const team = this.teams[s]
    team.points += REWARDS[what]
    team.gain = what
    team.gainAt = this.game.tick
  }
  earn(h: Fighter, amount: number, parry = false) {
    if (h.back) return
    const t = this.teams[h.side]
    if (parry) t.parries++
    t.renown += amount
    const m = Number(t.renown >= 6) + Number(t.renown >= 16) + Number(t.renown >= 32)
    const old = t.horn
    t.horn = Math.min(100, t.horn + amount * 7)
    if (m > t.mastery) {
      t.mastery = m
      this.say(h.side, 'rankUp')
    } else if (old < 100 && t.horn === 100) this.say(h.side, 'earnedHorn')
  }
  horn(h: Fighter) {
    const t = this.teams[h.side]
    if (t.horn < 100) return false
    t.horn = 0
    if (t.plan.specialty === 'warlord') {
      for (const u of this.units(h.side))
        if (u.hp && dist2(h,u)<SKILLS.hornRadius**2) u.hp=Math.min(TYPES[u.kind].hp,u.hp+SKILLS.hornHeal)
    }
    return true
  }
  units(s: Side) {
    return this.game.army.troops[s]
  }
  has(s: Side, k: Structure['kind']) {
    return this.buildings.some((b) => b.owner === s && b.kind === k && online(b))
  }
  onGround(s: Side) {
    const h = this.game.heroes[s]
    return (
      Number(h.slot >= 0 && h.hp > 0) +
      this.units(s).reduce((n, u) => n + Number(u.hp > 0 && !TYPES[u.kind].air), 0)
    )
  }
  exposed(s: Side) {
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
      this.units(enemy).some((u) => u.hp && !TYPES[u.kind].air && dist2(u, camp) < SIEGE_RADIUS ** 2)
    )
  }
  waveLimit(s: Side) {
    return waveMax(this.game.size,this.has(s,'yard'))
  }
  waveDestination(s: Side) {
    const t = this.teams[s]
    const v = t.escort ? (this.returnPoint(s) ?? this.sites[t.rally]) : this.sites[t.rally]
    return v && v.owner === s && !v.contested && this.safe(v, s) ? v : undefined
  }

  arrive(u: Infantry, _index: number, point: Vec) {
    u.vacantUntil=undefined
    u.kind = basic(u.slot)
    u.trained = u.detached = false
    u.speed = u.base * TYPES[u.kind].speed
    u.hp = TYPES[u.kind].hp
    u.duty = undefined
    u.rotation = undefined
    u.retiring = u.merit = u.leaders = u.rescues = u.stands = 0
    u.x=point.x
    u.y=point.y
  }
  safe(pos: Vec, s: Side) {
    const e = foe(s),
      h = this.game.heroes[e]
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
          v.owner === s && !v.contested && ['ashwick', 'bramble', 'outpost'].includes(v.name) && this.safe(v, s),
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
    u.hp = Math.max(1, Math.floor((u.hp * TYPES[k].hp) / TYPES[u.kind].hp))
    u.kind = k
    u.speed = u.base * TYPES[k].speed
    u.wait = Math.max(0.4, u.wait)
    u.trained = true
    if (k === 'archer' && !this.teams[u.side].firstBow) this.teams[u.side].firstBow = this.game.tick
    if (TYPES[k].major) this.teams[u.side].major = u.slot
  }
  lost(u: Infantry) {
    u.vacantUntil=this.game.tick+60*REPLACEMENT_DELAY
    const t = this.teams[u.side]
    if (t.crew === u.slot) t.crew = -1
    if (t.major === u.slot) {
      t.major = -1
      if (t.assetSlot !== u.slot) this.land.dropMajor(u)
    }
    if (t.assetSlot === u.slot) {
      t.asset = null
      t.assetSlot = -1
    }
    if (u.detached) u.detached = false
    this.wild.loss(u)
    this.fight.stop(u)
  }
  gain(s: Side, source?: Infantry) {
    this.award(s, 'commanderDown')
    if (source) {
      source.merit += 5
      source.leaders++
    }
    this.earn(this.game.heroes[s], 4)
  }
  fieldLimit(s: Side) {
    return this.game.size + (this.has(s, 'training') ? extraSlots(this.game.size) : 0)
  }
  private develop(s: Side) {
    const t = this.teams[s]
    if (this.game.tick % 60 === 0) t.points++
    if (t.era < 3 && t.points >= MILESTONES[t.era + 1]) {
      t.era++
      t.advanceAt = this.game.tick
      if (t.era === 1) t.first = this.game.tick
      this.say(s, 'nextEra')
      this.nextTraining[s] = this.game.tick + 120
    }
    t.cap = this.fieldLimit(s)
    const tech = this.tech[s] = workingTech(this,s)
    if (t.era < 1) return
    const needsCrew = !!t.path && tech >= 2 && !t.native && t.major < 0 &&
      !this.loot.some((l) => l.owner === s && (l.kind === 'egg' || l.kind === 'salvage'))
    if (!needsCrew) t.crew = -1
    const training = this.nextTraining[s] <= this.game.tick
    if (!training && !(needsCrew && (t.era === 3 || this.game.tick % 12 === 0))) return
    const candidates = this.units(s).filter(
      (u) =>
        u.hp &&
        !u.duty &&
        !u.detached &&
        u.slot !== t.assetSlot &&
        u.slot !== t.major &&
        !(t.pin && isSupport(u.kind)) &&
        u.stun <= 0 &&
        !u.hurt &&
        !this.fight.locked(u) &&
        this.game.army.chops[s]?.slot !== u.slot &&
        !this.bites.some((q) => q.side === s && q.slot === u.slot),
    )
    if (needsCrew && t.path) {
      // Track one real, on-duty-capable survivor without removing it from battle.
      // Do not delay the IV arrival behind the ordinary retraining cooldown.
      const eligible=candidates.filter(u=>this.land.available(u))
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
    this.nextTraining[s] = this.game.tick + 30
    const n = this.strengths[s]
    const existing = new Map<Kind, number>()
    for (const u of this.units(s)) if (u.hp) existing.set(u.kind, (existing.get(u.kind) ?? 0) + 1)
    const kind = t.primary
    const roster: [Kind, number][] = []
    if (tech >= 2 && t.path) {
      const capstone: Record<Path, Kind> = {
        modern: 'artillery',
        alien: 'interceptor',
        magic: 'mage',
        mythic: 'scout',
        horde: 'swarm',
        monster: 'giant',
      }
      roster.push([capstone[t.path], 0.048])
    }
    if (tech >= 1) {
      if (kind === 'industry') roster.push(['rifle', 0.08], ['knight', 0.09], ['builder', 0.04])
      if (kind === 'arcane') roster.push(['mage', 0.075], ['healer', 0.065])
      if (kind === 'savage') roster.push(['orc', 0.1], ['wolfRider', 0.05], ['beast', 0.04])
    }
    if (t.era >= 2) roster.push(['ram', 0.024], ['catapult', 0.016], ['cavalry', 0.055], ['horseBow', 0.038])
    roster.push(['archer', archerShare(this.has(s, 'range'))], ['builder', 0.03], ['pike', 0.09], ['shield', 0.1])
    const count = Math.max(1, Math.ceil(this.game.size / 65))
    for (let i = 0; i < count; i++) {
      const pick = roster.find(([k, ratio]) => (existing.get(k) ?? 0) < Math.max(1, Math.round(n * ratio)))
      if (!pick) break
      const k = pick[0]
      // New training never interrupts a volley, construction or a stolen unit.
      const u =
        candidates.find((u) => !u.trained && u.wait < 0.6) ??
        candidates.find((u) => {
          if (u.wait >= 0.6 || u.kind === k || u.slot === t.major) return false
          const preferred = roster.find(([role]) => u.kind === role)
          // An offline landmark stops new training. Its surviving specialists keep their gear.
          return !!preferred && (existing.get(u.kind) ?? 0) > Math.max(1, Math.round(preferred[1] * n))
        })
      if (!u) break
      existing.set(u.kind, (existing.get(u.kind) ?? 1) - 1)
      this.train(u, k)
      existing.set(k, (existing.get(k) ?? 0) + 1)
    }
  }

  command(h: Fighter, cmd: Input, angle: number) {
    const s = h.side,
      t = this.teams[s]
    if (cmd.order === 'follow') {
      t.pin = null
      this.recall(s)
    }
    if (cmd.pin) {
      const archers = this.units(s).filter((u) => u.hp && isSupport(u.kind) && !u.detached)
      if (t.pin) {
        t.pin = null
        this.say(s, 'released')
      } else {
        const mean = (key: 'x' | 'y') => archers.reduce((sum, u) => sum + u[key], 0) / archers.length
        t.pin = archers.length ? { x: mean('x'), y: mean('y') } : { x: h.x - sign(s) * 72, y: h.y }
        this.say(s, 'pinned')
      }
    }
    if (cmd.squadOrder) {
      const q = t.squad
      if (!q) {
        this.say(s, 'noSquad')
        return
      }
      q.order = cmd.squadOrder
      q.site = -1
      t.ferry = 0
      if (q.order === 'hold') {
        const crew = this.units(s).filter((u) => u.hp && u.detached)
        if (crew.length) {
          q.x = crew.reduce((sum, u) => sum + u.x, 0) / crew.length
          q.y = crew.reduce((sum, u) => sum + u.y, 0) / crew.length
        }
      }
      this.say(s, 'sent')
    }
    if (cmd.dispatch) {
      const goal = snap(h, angle, this.sites, cmd.dispatch)
      const squad = t.squad
      if (squad && dist2(squad, goal) < 78 ** 2) {
        this.recall(s)
        this.say(s, 'withdrawn')
      } else {
        const limit = Math.min(20, Math.floor(this.game.size / 5))
        const picks = squad
          ? this.units(s).filter((u) => u.hp && u.detached)
          : this.units(s)
              .filter(
                (u) =>
                  u.hp &&
                  !u.duty &&
                  !TYPES[u.kind].air &&
                  !TYPES[u.kind].major &&
                  !(t.pin && isSupport(u.kind)) &&
                  !this.fight.locked(u),
              )
              .sort((a, b) => dist2(a, goal) - dist2(b, goal))
              .slice(0, limit)
        for (const u of picks) u.detached = true
        t.squad = picks.length ? { ...goal, left: picks.length } : null
        t.ferry = 0
        this.say(s, t.squad ? 'sent' : 'noSquad')
      }
    }
    if (h.hp > 0) {
      if (cmd.edit!==undefined) {
        if(cmd.edit===-1) this.cancelEdit(s)
        else if (cmd.edit===nearEdit(this,s,h)) {
          t.editing=cmd.edit
          this.say(s,'editing')
        } else this.say(s,'changedSite')
        t.focus=this.focus(h)
      } else if (cmd.project) this.land.order(s,cmd.project)
      else if (cmd.interact) {
        const p = this.focus(h)
        if (p?.replaces!==cmd.expect?.replaces || (cmd.expect && (p?.target !== cmd.expect.target || p.action !== cmd.expect.action))) this.say(s,'changedSite')
        else this.land.act(s,p)
      }
    }
  }
  private cancelEdit(s:Side) {
    const team=this.teams[s]
    if(team.editing<0) return
    team.editing=-1
    team.focus=null
    this.say(s,'editEnded')
  }
  recall(s: Side) {
    this.teams[s].squad = null
    this.teams[s].ferry = 0
    for (const u of this.units(s)) u.detached = false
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
          p.action === 'mend' || p.action === 'fort' || p.action === 'castle' ? this.buildings[p.target] : null
        const radius = target ? Math.max(USE, buildingRadius(target.kind) + 33) : USE
        return dist2(h, p) < radius ** 2
      })
      .sort((a, b) => dist2(a, h) - dist2(b, h) || priority(a) - priority(b))[0]
    return nearest ?? null
  }
  before() {
    this.wild.advance()
    this.fight.update()
    this.land.update()
    this.navigation.refresh()
    for (const s of SIDES) {
      const t = this.teams[s],
        h = this.game.heroes[s]
      if(t.editing>=0 && (!h.hp || !mayEdit(this,s,h,t.editing))) this.cancelEdit(s)
      if (t.squad?.order === 'follow' || t.squad?.order === 'charge') {
        const goal = t.squad.order === 'follow' ? h : CAMPS[foe(s)]
        t.squad.x = goal.x
        t.squad.y = goal.y
      }
      this.strengths[s] = this.game.army.count(h)
      this.supply.refresh(s)
      this.develop(s)
      if (t.ward > 0) t.ward = Math.max(0, t.ward - 1 / 30)
      if (this.game.tick % 12 === 0) {
        this.supply.preview(s)
        const point = this.waveDestination(s)
        t.waveSite = point ? this.sites.indexOf(point) : -1
      }
      if (this.game.tick % 4 === 0) {
        t.available = this.units(s).some((u) => this.land.available(u))
        t.focus = h.hp ? this.focus(h) : null
      }
      if (this.game.tick % 300 === 0) {
        // Heavy losses in the last five seconds warrant a single fallback.
        // This uses only the side's own losses. Either player can override it.
        if (this.strengths[s] < this.previous[s] * 0.86 && h.order === 'charge' && !this.retreat(s)) {
          this.regroup[s] = this.game.tick + 690
        }
        this.previous[s] = this.strengths[s]
      }
      if (h.order !== 'charge' || this.game.tick - h.orderTick < 30) this.regroup[s] = 0
      t.regrouping = this.retreat(s)
    }
  }
  retreat(s: Side) {
    return this.regroup[s] > this.game.tick
  }
  maneuver(s: Side, group: Formation) {
    maneuver(this, s, group)
  }
  after() {
    for (const s of SIDES) {
      const t = this.teams[s]
      t.pinned = 0
      let left = 0
      for (const u of this.units(s))
        if (u.hp) {
          if (u.detached) left++
          else if (t.pin && isSupport(u.kind)) t.pinned++
          if (this.game.tick % 300 === 0 && this.strengths[s] < this.game.size * 0.12 && u.wait > 0 && !u.stands) {
            u.merit += 2
            u.stands++
          }
        }
      if (t.squad) {
        t.squad.left = left
        if (!left) this.recall(s)
      }
      if (this.game.tick % 30 === 0) this.captain(s)
    }
  }
  captain(s: Side) {
    const t = this.teams[s]
    const h = this.game.heroes[s]
    t.captain = -1
    t.exploits = -1
    t.captainKills = t.captainRescues = t.captainStands = 0
    for (const u of this.units(s)) {
      if ((u.hp || (h.slot === u.slot && h.hp)) && u.merit > t.exploits) {
        t.exploits = u.merit
        t.captain = u.slot
        t.captainKills = u.leaders
        t.captainRescues = u.rescues
        t.captainStands = u.stands
      }
    }
  }
  blocked(pos: Vec, target: Vec, s: Side) {
    return this.fight.blocked(pos, target, s)
  }
  interactStrike(h: Fighter, move: Strike, power: number) {
    this.fight.strike(h, move, power)
  }
  // The practice commander follows the same construction, orders, combat and
  // income rules. It opens at its village and periodically raids another road.
  botOrder(cmd: Input) {
    const h = this.game.heroes[1],
      t = this.teams[1],
      time = this.game.tick
    const home = this.sites[1],
      stage = time / 60
    const invader = this.game.heroes[0]
    const threat =
      invader.hp && dist2(invader, CAMPS[1]) < 540 ** 2 ? invader : this.game.army.closest(0, CAMPS[1], 425)
    // A practice commander can also recall its detachment and counterattack.
    // Only fall back after actual hostile contact and losses. Urgent home
    // defense, reaching our ranks or the pursuit deadline ends the maneuver.
    if (!this.countered && t.era===3 && t.major>=0 && !threat && h.x<MID.x+270 && !h.back) {
      if (!this.firstClash && (this.game.army.closest(0,h,245) || (invader.hp && dist2(h,invader)<205**2))) {
        this.firstClash=time
        this.lineStrength=this.strengths[1]
      }
      if(this.firstClash && time-this.firstClash>480 &&
         (h.hp<405 || this.strengths[1] < this.lineStrength*.86)) {
        this.countered=true
        this.fallbackUntil=time+1560
        this.aiNext=time
      }
    }
    if (this.botReturning && (threat || h.back || !this.strengths[1] ||
        (h.x>home.x && this.units(1).filter(u=>u.hp&&u.x>home.x-180).length>=this.strengths[1]*.65))) this.fallbackUntil=0
    const openHome=home.owner===1 && !home.contested && !this.buildings.some(a=>!a.vacant&&a.owner===1&&a.site===1&&a.kind==='barracks')
    const firstBarracks=openHome&&stage<33?economicPoint(home,0,false,1):null
    const endangered=this.buildings.find(a=>a.owner===1&&a.kind==='barracks'&&a.hp>0&&
      a.hp<a.max && this.game.army.closest(0,a,205))
    const destination =
      this.botReturning ? CAMPS[1] : threat ?? endangered ?? firstBarracks ??
      (home.owner !== 1 && stage < 100
        ? home
        : stage < 50
          ? this.sites[5]
          : stage < 92
            ? this.sites[2]
            : stage < 125
              ? this.sites[3]
              : stage < 160
                ? this.sites[0]
                : (this.buildings.find((b) => b.owner === 0 && b.kind === 'yard' && b.hp > 0) ?? CAMPS[0]))
    if (time >= this.aiNext) {
      this.aiNext = time + 60
      const opts = !t.commitAt && t.available && t.era > t.phase ? remotePlots(this,1,h) : []
      if (opts.length) {
        // Practice has to issue a legal order too. Preserve the old Mythic
        // opponent's strategy, without assigning that path on the title screen.
        const p = opts.find((o) => ['sanctuary','roost','plating'].includes(o.action)) ?? opts[0]
        cmd.project = { action:p.action, target:p.target }
      } else if (t.focus && !t.focus.blocked && !isProject(t.focus.action)) cmd.interact = true
      if (stage > 13 && stage < 100 && !threat && !t.squad && this.strengths[1] > 14)
        cmd.dispatch = { x: MID.x, y: stage < 100 ? 1550 : 285 }
      const order = threat || this.botReturning || stage < 175 ? 'follow' : 'charge'
      // A squad left at a ferry must not become the last idle army.
      if (t.squad && (stage>=112 || this.strengths[1]<=t.squad.left*2 || threat)) cmd.order='follow'
      else if (h.order !== order) cmd.order = order
    }
    return destination
  }
}
