import type { Battle } from './battle'
import type { Infantry } from './army'
import type { Formation } from './formation'
import {
  CAMPS,
  FIELD,
  MID,
  SIEGE_RADIUS,
  SIDES,
  dist2,
  foe,
  sign,
  waveLimit,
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
  family,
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
  type Scenario,
  type Structure,
  type TeamView,
  type WorldEvent,
  type Zone,
} from './content'
import { buildingRadius, choices, contain, makeSites, online, snap, stronghold, techLevel, USE } from './map'
import { Construction } from './construction'
import { Encounters } from './encounters'
import { Skirmish } from './skirmish'
import { maneuver } from './maneuver'

function setup(plan: Loadout, size: number): TeamView {
  return {
    plan: { ...plan },
    era: 0,
    points: 0,
    stage: 0,
    phase: 0,
    queued: -1,
    location: -1,
    mastery: 0,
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
  readonly land: Construction
  readonly wild: Encounters
  readonly fight: Skirmish
  readonly awards = [new Set<string>(), new Set<string>()]
  readonly strengths: Pair<number> = [0, 0]
  readonly tech: Pair<number> = [0, 0]
  private nextTraining = [0, 0]
  private seenMajor = [false, false]
  private seed: number
  private calendarSeed: number
  readonly first: Side
  private aiNext = 0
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
        if (u.hp && dist2(h, u) < 250 ** 2) u.hp = Math.min(TYPES[u.kind].hp, u.hp + 11)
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
    return this.has(s, 'yard') ? waveLimit(this.game.size) : Math.ceil(this.game.size / 10)
  }
  arrive(u: Infantry, index: number) {
    const s = u.side,
      t = this.teams[s]
    u.kind = basic(u.slot)
    u.trained = u.detached = false
    u.speed = u.base * TYPES[u.kind].speed
    u.hp = TYPES[u.kind].hp
    u.duty = undefined
    u.pass = u.retiring = u.merit = u.leaders = u.rescues = u.stands = 0
    const v = t.escort ? (this.returnPoint(s) ?? this.sites[t.rally]) : this.sites[t.rally]
    if (v && v.owner === s && !v.contested && index < Math.ceil(this.waveLimit(s) / 2) && this.safe(v, s)) {
      u.x = v.x - sign(s) * (30 + this.random() * 50)
      u.y = v.y + this.random() * 68 - 34
    }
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
    const t = this.teams[u.side]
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
  private develop(s: Side) {
    const t = this.teams[s]
    if (this.game.tick % 60 === 0) t.points++
    if (t.era < 3 && t.points >= MILESTONES[t.era + 1]) {
      t.era++
      if (t.era === 1) t.first = this.game.tick
      this.say(s, 'nextEra')
      this.nextTraining[s] = this.game.tick + 120
    }
    if (this.game.tick % 12 === 0) {
      t.cap = this.game.size + (this.has(s, 'training') ? extraSlots(this.game.size) : 0)
      let available = 0
      for (let level = 1; level <= t.phase; level++) {
        if (!this.buildings.some((b) => b.owner === s && techLevel(b.kind) === level && online(b))) break
        available = level
      }
      this.tech[s] = available
    }
    if (t.era < 1 || this.nextTraining[s] > this.game.tick) return
    this.nextTraining[s] = this.game.tick + 30
    const candidates = this.units(s).filter(
      (u) =>
        u.hp &&
        !u.duty &&
        !u.detached &&
        u.slot !== t.assetSlot &&
        u.slot !== t.major &&
        u.stun <= 0 &&
        !u.hurt &&
        !this.fight.locked(u) &&
        this.game.army.chops[s]?.slot !== u.slot &&
        !this.bites.some((q) => q.side === s && q.slot === u.slot),
    )
    const n = this.strengths[s]
    const existing = new Map<Kind, number>()
    for (const u of this.units(s)) if (u.hp) existing.set(u.kind, (existing.get(u.kind) ?? 0) + 1)
    const kind = family(t.plan.path),
      tech = this.tech[s]
    const roster: [Kind, number][] = []
    const majorClaim = this.loot.some((l) => l.owner === s && (l.kind === 'egg' || l.kind === 'salvage'))
    if (tech >= 2 && !this.seenMajor[s] && t.major < 0 && !majorClaim) {
      const crew = candidates.find((u) => u.kind === 'warrior' || u.kind === 'builder') ?? candidates[0]
      if (crew) {
        this.train(crew, majorFor(t.plan.path))
        this.seenMajor[s] = true
        this.say(s, 'retrained')
        candidates.splice(candidates.indexOf(crew), 1)
      }
    }
    if (tech >= 2) {
      const capstone: Record<typeof t.plan.path, Kind> = {
        modern: 'artillery',
        alien: 'interceptor',
        magic: 'mage',
        mythic: 'scout',
        horde: 'swarm',
        monster: 'giant',
      }
      roster.push([capstone[t.plan.path], 0.048])
    }
    if (tech >= 1) {
      if (kind === 'industry') roster.push(['rifle', 0.08], ['knight', 0.09], ['builder', 0.04])
      if (kind === 'arcane') roster.push(['mage', 0.075], ['healer', 0.065])
      if (kind === 'savage') roster.push(['orc', 0.1], ['wolfRider', 0.05], ['beast', 0.04])
    }
    if (t.era >= 2) roster.push(['ram', 0.024], ['catapult', 0.016], ['cavalry', 0.055], ['horseBow', 0.038])
    roster.push(['archer', this.has(s, 'range') ? 0.27 : 0.2], ['builder', 0.03], ['pike', 0.09], ['shield', 0.1])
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
          return !preferred || (existing.get(u.kind) ?? 0) > Math.max(1, Math.round(preferred[1] * n))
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
    if (cmd.interact && h.hp > 0) this.land.act(s, this.focus(h))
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
    for (const s of SIDES) {
      const t = this.teams[s],
        h = this.game.heroes[s]
      if (t.squad?.order === 'follow' || t.squad?.order === 'charge') {
        const goal = t.squad.order === 'follow' ? h : CAMPS[foe(s)]
        t.squad.x = goal.x
        t.squad.y = goal.y
      }
      this.strengths[s] = this.game.army.count(h)
      this.develop(s)
      if (t.ward > 0) t.ward = Math.max(0, t.ward - 1 / 30)
      if (this.game.tick % 4 === 0) t.focus = h.hp ? this.focus(h) : null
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
    const destination =
      threat ??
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
      if (t.focus && !t.focus.blocked && !LANDMARK(t.focus.action)) cmd.interact = true
      if (stage > 13 && !t.squad && this.strengths[1] > 14)
        cmd.dispatch = { x: MID.x, y: stage < 100 ? 1550 : 285 }
      const order = threat || stage < 175 ? 'follow' : 'charge'
      if (h.order !== order) cmd.order = order
    }
    return destination
  }
}

function LANDMARK(name: ActionName) {
  return [
    'foundry',
    'sanctuary',
    'lodge',
    'factory',
    'observatory',
    'mageTower',
    'roost',
    'warCamp',
    'lair',
    'plating',
    'enchant',
    'ferocity',
  ].includes(name)
}
