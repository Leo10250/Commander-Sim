import { siegeSeconds, wardensHere } from './townDefense'
import { siteChangedHands } from './siteYield'
import { staffHomeGuard } from './homeGuard'
import { enemyKingdom, rivalBuilding } from './kingdomCombat'
import { rivalStation } from './initiativeTypes'
import { hasAlarm } from './kingdom'
import { WorkQueue } from './maintenance'
import { SiteSafety } from './siteSafety'
import {
  found,
  discoverable,
  salvageRole,
  riteOpen,
  markFound,
  reservedMajor,
  techniques,
} from './discoveries'
import { startCrossing, updateCrossing } from './ferry'
import { attachment, layout, segmentHP } from './rampart'
import { REWARDS } from './content'
import type { Basin } from './basin'
import type { Infantry } from './army'
import { CAMPS, MID, SIDES, dist2, foe, homeBank, type Side, type Vec } from './model'
import {
  BUILDINGS,
  POLICY,
  GUARD_ORDERS,
  ECONOMY,
  BUILDER_RATE,
  type WorksOrder,
  LEGEND_TROOP,
  type FindOrder,
  type Opportunity,
  RECOVERY_TIME,
  TYPES,
  isProject,
  type Building,
  type Loot,
  type Owner,
  type Plot,
  type Prize,
  type Structure,
} from './content'
import {
  serviceAction,
  serviceBlock,
  structureHealth,
  buildTime,
  buildingRadius,
  PIERS,
  departurePier,
  landingTarget,
  SITE_RADIUS,
  USE,
  keyVillage,
  editable,
  mayEdit,
  landmarkPoint,
  online,
  producer,
  captureNeeded,
  choices,
  foreignPlot,
  townRecruitment,
  wallOffsets,
  structuresAt,
  plotLimit,
  techLevel,
  town,
} from './map'

const STEP = 1 / 30

// Derived alongside the flag tick. Keep transient UI samples out of save
// graphs. A detached company can also report the flag it is holding.
export type FlagPressure = {
  here:number; need:number; commander?:boolean
  enemy:number; resisted:boolean; disputed?:boolean
}
const pressure=new WeakMap<Vec,FlagPressure[]>()

export class Construction {
  pressure(id:number) { return pressure.get(this.b.sites[id])?.[this.b.realms?this.b.game.seatId:0] }
  claimant(id:number) { return this.advancing.get(id) }
  private b: Basin
  private owners = new Map<Structure | Loot, Infantry>()
  readonly safety: SiteSafety
  private hostQueue: WorkQueue
  private guestQueue?: WorkQueue
  private claims = new WeakMap<Loot, Side>()
  private finishing: Structure[] = []
  private closing: Structure[] = []
  private nextId = 0
  private bonus = [0, 0, 0]
  private disarmed = new Set<number>()
  private disputed = new Set<number>()
  private advancing = new Map<number, Side>()
  private projectNo = 0
  constructor(b: Basin) {
    this.b = b
    this.safety = new SiteSafety(b)
    this.hostQueue = new WorkQueue(b, 0)
  }

  private jobs(captain: Side) {
    return captain ? (this.guestQueue ??= new WorkQueue(this.b, 1)) : this.hostQueue
  }
  private get queue() {
    return this.jobs(this.b.realms ? this.b.game.seatId : 0)
  }
  private queueFor(p: Structure) {
    return this.jobs(this.b.realms?.buildingOwner(p) ?? 0)
  }
  private grantBonus(s: Side) {
    this.bonus[!s && this.b.realms && this.b.game.seatId ? 2 : s] = 1
  }
  recovering(l: Loot, s: Side) {
    return l.owner === s && (!!s || !this.b.realms || (this.claims.get(l) ?? 0) === this.b.game.seatId)
  }

  add(s: Side, site: number, kind: Building, p: Vec, built = false, replace?: number, section?: number) {
    const plan = kind === 'gate' && layout(site, s)
    const span = section ?? (plan && dist2(plan.edges[0], p) < 1 ? 0 : undefined)
    const tier = this.b.teams[s].era
    const max = span === undefined ? structureHealth(kind) : segmentHP(kind === 'gate', tier)
    const project: Structure = {
      serial: ++this.projectNo,
      ...(span === undefined ? {} : { span, tier }),
      x: p.x,
      y: p.y,
      owner: s,
      kind,
      site,
      hp: built ? max : Math.floor(max * 0.35),
      max,
      progress: built ? 1 : 0,
      worker: -1,
      down: 0,
      upgrade: null,
    }
    this.safety.built(project)
    this.b.realms?.built(project)
    const plots = this.b.buildings
    const ordinary = ECONOMY.some((k) => k === kind)
    const index =
      replace ??
      plots.findIndex(
        (old) =>
          old.vacant &&
          old.owner === s &&
          old.site === site &&
          (section !== undefined
            ? old.span === section
            : !attachment(old) &&
              (ordinary
                ? ECONOMY.some((k) => k === old.kind)
                : kind === 'wall' && old.kind === 'wall' && dist2(old, p) < 1)),
      )
    // Preserve stable array addresses. The capture/production reward ledger
    // is keyed by slot, so rebuilding cannot farm era points or grow packets.
    if (index < 0) plots.push(project)
    else {
      this.queue.forget(plots[index])
      plots[index] = project
    }
    this.b.plots.invalidate()
    if (built && span === 0) this.enclose(project)
    return project
  }
  private enclose(root: Structure) {
    if (
      this.b.buildings.some(
        (a) => !a.vacant && attachment(a) && a.site === root.site && a.owner === root.owner,
      )
    )
      return
    for (const edge of layout(root.site, root.owner)!.edges.slice(1))
      this.add(root.owner, root.site, edge.gate ? 'gate' : 'wall', edge, true, undefined, edge.index)
  }
  dropMajor(u: Infantry) {
    const prizes: Partial<Record<typeof u.kind, Prize>> = {
      tank: 'salvage',
      ufo: 'emitter',
      dragon: 'egg',
      wizard: 'relic',
      troll: 'survivors',
      titan: 'device',
    }
    const prize = prizes[u.kind]
    const kind = u.kind === 'dragon' ? 'taming' : u.kind === 'ufo' ? 'arsenal' : undefined
    if (prize)
      this.drop(
        prize,
        u,
        kind && u.defeatedBy !== undefined ? found(kind, 1 << u.defeatedBy, this.b.game.tick) : undefined,
      )
  }
  drop(kind: Prize, pos: Vec, offer?: Opportunity) {
    this.b.loot.push({
      x: pos.x,
      y: pos.y,
      kind,
      progress: 0,
      owner: -1,
      id: ++this.nextId,
      worker: -1,
      expires: 100,
      ...(offer ? { offer } : {}),
    })
  }
  private notifyOwner(p: Structure, note: 'lost' | 'disabled') {
    if (p.owner || !this.b.realms) return this.b.say(p.owner, note, p.kind)
    const captain = this.b.realms.buildingOwner(p)
    if (captain !== undefined) this.b.game.asCaptain(captain, () => this.b.say(0, note, p.kind))
  }
  hit(b: Structure, power: number, attacker: Owner, from?: Vec, rival = enemyKingdom(this.b, from)) {
    if (!b.hp || (attacker === b.owner && !rivalBuilding(this.b, b, rival))) return
    const side = b.owner
    if (
      attacker === -1 &&
      b.site === -1 &&
      (b.kind === 'yard' || ['bastion', 'fort', 'castle'].includes(b.kind))
    ) {
      if (
        !this.b.buildings.some(
          (v) =>
            v !== b &&
            v.site === -1 &&
            v.owner === side &&
            online(v) &&
            ['yard', 'bastion', 'fort', 'castle'].includes(v.kind),
        )
      )
        power = Math.min(power, b.hp - 1)
    }
    if (power > 0) this.b.recovery.struck(b)
    const producing = producer(b.kind) && online(b)
    const wasWhole = b.hp === b.max
    b.hp = Math.max(0, b.hp - Math.max(0, Math.round(power)))
    if (power > 0) {
      // A suspended improvement is invalid from the first point of damage.
      // This applies even after the upgrade switch was turned off.
      if (wasWhole && b.hp < b.max) b.work = undefined
      this.safety.hit(b)
      this.safety.warn(b.owner, b.site)
      this.queueFor(b).damaged(b, wasWhole)
      if (b.upgrade) this.suspend(b)
    }
    if (b.hp) {
      if (power > 0) this.b.cohesion.attacked(b)
      return
    }
    let squad: number | undefined
    if (producing && attacker !== -1 && from) {
      const game = this.b.game
      const hero = !attacker && from === game.partner ? game.partner : game.heroes[attacker]
      const source = from === hero && hero.slot >= 0 ? this.b.units(attacker)[hero.slot] : from
      const id = 'group' in source && typeof source.group === 'number' ? source.group : 0
      // Both captains can send squad 1. Resolve the strike and the notice
      // together, even for a projectile landing during the other seat's tick.
      const credit = () => {
        const team = this.b.teams[attacker]
        const q = team.squads[id - 1]
        if (!q || this.b.buildings[q.post] !== b || (q.postSerial !== undefined && q.postSerial !== b.serial)) return
        squad = id
        const to = this.b.buildings.filter(
          (p) => p.owner === side && p.kind === 'training' && online(p),
        ).length
        team.squadNews =
          b.kind === 'training'
            ? { id, event: 'raided', at: game.tick, from: to + 1, to }
            : { id, event: 'sacked', at: game.tick, building: b.kind }
      }
      if (id && !attacker && game.partner) {
        const captain = 'captain' in source && (source.captain === 0 || source.captain === 1)
          ? source.captain : rival !== undefined ? foe(rival) : 0
        game.asCaptain(captain, credit)
      } else if (id) credit()
    }
    if (producing) this.b.disruption.open(b, attacker, from, squad)
    else if (attacker !== -1 && b.down > 0 && b.progress === 1 && producer(b.kind)) this.b.disruption.razed(b, attacker)
    const complete = b.progress === 1 && b.down <= 0
    b.down = Math.max(9, b.down)
    b.upgrade = null
    b.work = undefined
    this.release(b)
    if (attacker !== -1 && complete && producer(b.kind)) {
      this.b.award(attacker, 'production', this.b.buildings.indexOf(b))
      // A working factory contains one chassis per match. A disabled field
      // vehicle also leaves a wreck, but recovered machines never drop another.
      const id = this.b.buildings.indexOf(b)
      if (b.kind === 'factory' && !this.disarmed.has(id)) {
        this.disarmed.add(id)
        this.drop('salvage', b)
      }
    }
    this.notifyOwner(b, 'lost')
  }
  disable(b: Structure, seconds: number, from?: Vec) {
    if (seconds > 0 && online(b)) this.b.disruption.open(b, -1, from)
    this.safety.hit(b)
    this.safety.warn(b.owner, b.site)
    if (b.upgrade) this.suspend(b)
    this.b.recovery.close(b)
    b.down = Math.max(b.down, seconds)
    this.notifyOwner(b, 'disabled')
  }
  releaseSoldier(u: Infantry) {
    const p = u.duty as Structure | Loot | undefined
    if (!p || this.owners.get(p) !== u) return
    if ('site' in p) this.suspend(p)
    else this.release(p)
  }
  private release(p: Structure | Loot) {
    const u = this.owners.get(p)
    if (u && u.duty === p) u.duty = undefined
    this.owners.delete(p)
    if ('personal' in p) delete p.personal
    p.worker = -1
  }
  // Explicit commands can reclaim a borrowed hand. A native operator,
  // party member or possessed body is never a spare worker.
  available(u: Infantry, releasing?: Structure, automatic = false, operator = false, home = releasing?.site === -1) {
    if (!u.side && this.b.realms && !this.b.realms.mine(u)) return false
    const b = this.b,
      s = u.side,
      t = b.teams[s]
    // A sentry can lend a hand at home. During an alarm it must be free
    // to intercept, and a stalled job mustn't recall a distant expedition.
    if (b.companion(u) || (u.guard && !home) || rivalStation(b,u)) return false
    if (home && hasAlarm(t, b.game.tick) &&
        (u.guard || automatic || dist2(u, CAMPS[s]) > 630 ** 2)) return false
    return (
      u.hp > 0 &&
      !u.recovering &&
      !u.group &&
      (!t.legend || u.kind !== LEGEND_TROOP[t.legend.id]) &&
      u.slot !== t.assetSlot &&
      u.slot !== b.game.heroes[s].slot &&
      (operator || u.slot !== t.crew) &&
      u.slot !== t.major &&
      !TYPES[u.kind].major &&
      !TYPES[u.kind].air &&
      (!automatic || !b.navigation.separated(u, CAMPS[s], s)) &&
      (!u.duty || u.duty === releasing || (!automatic && !operator && u.duty === this.queue.current(s))) &&
      u.stun <= 0 &&
      !b.fight.locked(u) &&
      b.game.army.chops[s]?.slot !== u.slot &&
      !b.bites.some((q) => q.side === s && q.slot === u.slot) &&
      !(t.pin && !u.guard && TYPES[u.kind].job === 'support')
    )
  }
  // Use the same side of a closed perimeter as the actual target.
  // Check before removing a plot, claiming a relic or committing a path.
  private canStart(s: Side, at: Plot | Loot, old?: Structure, reward?: Infantry['kind']) {
    this.b.navigation.refresh()
    const home = 'target' in at && (serviceAction(at.action) ? this.b.buildings[at.target]?.site === -1 : at.target === -1)
    return this.b
      .units(s)
      .some((u) => u.kind !== reward && this.available(u, old, false, false, home) && !this.b.navigation.separated(u, at, s))
  }
  // Owned foundations share the camp's open ground. Finds can be on
  // either side of a sealed enemy gate, with different eligible helpers.
  workforce(s: Side) {
    const b = this.b,
      t = b.teams[s],
      m = t.maintenance
    m.available = this.batchAvailable(s)
    t.onlyHelper = undefined
    t.available = false
    for (const u of b.units(s)) {
      if (!this.available(u) || b.navigation.separated(u, CAMPS[s], s)) continue
      if (t.available && t.onlyHelper !== u.kind) {
        t.onlyHelper = undefined
        break
      }
      t.available = true
      t.onlyHelper = u.kind
    }
    m.recovery = undefined
    for (const l of b.loot) {
      if (l.owner !== -1 || !b.navigation.separated(l, CAMPS[s], s)) continue
      const role = salvageRole(l, false),
        study = salvageRole(l, true)
      let mask = 0
      for (const u of b.units(s)) {
        if (!this.available(u) || b.navigation.separated(u, l, s)) continue
        if (u.kind !== role) mask |= 1
        if (u.kind !== study) mask |= 2
        if (mask === 3) break
      }
      ;(m.recovery ??= {})[l.id] = mask
    }
  }
  batchAvailable(s: Side) {
    return this.b
      .units(s)
      .some((u) => !u.hurt && !u.swing && this.available(u, undefined, true) && this.hasDefender(s, u))
  }
  private hasDefender(s: Side, worker?: Infantry) {
    const t = this.b.teams[s]
    return this.b
      .units(s)
      .some(
        (u) =>
          u !== worker &&
          (s || !this.b.realms || this.b.realms.mine(u)) &&
          u.hp > 0 &&
          !u.duty &&
          !u.recovering &&
          u.stun <= 0 &&
          !TYPES[u.kind].air &&
          !TYPES[u.kind].major &&
          TYPES[u.kind].attack !== 'heal' &&
          !u.group &&
          u.slot !== t.crew &&
          u.slot !== t.assetSlot &&
          u.slot !== t.major &&
          !(t.pin && TYPES[u.kind].job === 'support') &&
          u.slot !== this.b.game.heroes[s].slot &&
          !this.b.navigation.separated(u, CAMPS[s], s),
      )
  }
  private suspend(p: Structure) {
    this.release(p)
    const interrupted = p.upgrade !== p.kind && p.hp < p.max
    const queue = this.queueFor(p)
    if (queue.owns(p) || interrupted) {
      queue.release(p)
      p.upgrade = null
      p.stalled = undefined
      if (interrupted) p.work = undefined
    } else p.stalled = true
  }
  private work(p: Structure | Loot, s: Side) {
    const reward = 'site' in p ? undefined : salvageRole(p)
    const automatic = 'site' in p && this.queue.owns(p)
    const home = 'site' in p && p.site === -1
    let worker = this.owners.get(p)
    if (
      !worker?.hp ||
      (!s && this.b.realms && !this.b.realms.mine(worker)) ||
      worker.duty !== p ||
      worker.group ||
      worker.kind === reward ||
      (!automatic && this.b.navigation.separated(worker, p, s)) ||
      ('site' in p && (p.upgrade || worker.guard) && !this.available(worker, p, automatic)) ||
      (automatic && !this.hasDefender(s, worker))
    ) {
      this.release(p)
      if (automatic && worker) return 0 // revalidate the job before borrowing again
      let best = Infinity
      worker = undefined
      for (const u of this.b.units(s)) {
        if (
          !this.available(u, undefined, automatic, false, home) ||
          u.kind === reward ||
          (!automatic && this.b.navigation.separated(u, p, s)) ||
          (automatic && (u.hurt || u.swing || !this.hasDefender(s, u)))
        )
          continue
        // Use expected completion time, so a distant specialist does not
        // displace a nearby helper who can finish the job sooner.
        const seconds = 'site' in p ? buildTime(p.upgrade ?? p.kind) : RECOVERY_TIME
        const cost =
          Math.sqrt(dist2(p, u)) / Math.max(1, u.speed) + seconds / (u.kind === 'builder' ? BUILDER_RATE : 1)
        if (cost < best) {
          best = cost
          worker = u
        }
      }
      if (!worker) return 0
      const borrowed = this.queue.current(s)
      if (borrowed && !automatic && worker.duty === borrowed) this.suspend(borrowed)
      worker.duty = p
      p.worker = worker.slot
      this.owners.set(p, worker)
    }
    // Measure access from the edge of the structure. A castle footprint is
    // larger than the interaction range at an ordinary foundation.
    const reach = 'site' in p ? buildingRadius(p.kind) + 30 : 57
    if (worker.stun > 0 || worker.hurt > 0 || dist2(worker, p) > reach ** 2) return 0
    const enemy = this.b.game.heroes[foe(s)]
    if ((enemy.hp && dist2(enemy, p) < 48 ** 2) || this.b.game.army.closest(foe(s), p, 35)) return 0
    return worker.kind === 'builder' ? BUILDER_RATE : 1
  }
  wreck(s: Side, l: Loot) {
    if (l.kind !== 'salvage' || l.owner !== foe(s) || l.expires <= 0) return
    this.release(l)
    l.expires = 0
    this.b.say(l.owner, 'interrupted')
    this.b.say(s, 'repelled')
    this.b.game.emit('siege', s, l)
  }
  study(s: Side, o: FindOrder) {
    const b = this.b,
      t = b.teams[s],
      h = b.game.heroes[s],
      now = b.game.tick
    if (!h.hp || t.editing >= 0) return b.say(s, 'missedFind')
    if (o.kind === 'bloodRite') {
      if (h.back || o.id !== -t.research.blood || !riteOpen(t, now)) return b.say(s, 'missedFind')
      const p = techniques.bloodRite
      if (!b.fight.warn('spell', s, h, h, p.radius, p.wind, p.power)) return b.say(s, 'sealed')
      t.ward = 0
      t.research.blood = t.research.until = 0
      markFound(t, 'bloodRite', now)
      b.say(s, 'uncovered')
      return
    }
    const l = b.loot.find((x) => x.id === o.id)
    if (!l || l.offer?.kind !== o.kind || !discoverable(b, s, now, l)) return b.say(s, 'missedFind')
    this.claim(s, l, true)
  }
  claim(s: Side, l: Loot, study = false) {
    const t = this.b.teams[s]
    // A captain picks up a handheld spell immediately. It never reserves
    // the nation's salvage crew or checks the other captain's distance.
    if (!s && this.b.game.partner && !study && !salvageRole(l)) {
      if (l.owner!==-1 || l.expires<=0) return this.b.say(s,'missedFind')
      l.owner=s
      l.expires=0
      const spoils=t.spoils??=[]
      spoils.push(l.kind)
      this.b.say(s,'recovered',l.kind)
      return
    }
    if (
      l.owner !== -1 ||
      t.asset !== null ||
      this.b.loot.some((a) => this.recovering(a, s)) ||
      (!study && t.major >= 0 && reservedMajor(l))
    ) {
      this.b.say(s, 'full')
      return
    }
    const reward = salvageRole(l, study)
    // A traveler can carry the spellbook, lens or emitter. An egg,
    // rescue or wreck still needs a soldier to become its new unit.
    if (!study && !reward && this.b.wandering(s)) {
      l.owner=s
      l.personal=true
      this.b.say(s,'recovering',l.kind)
      return
    }
    if (!this.canStart(s, l, undefined, reward)) {
      this.b.say(s, 'noCrew')
      return
    }
    l.owner = s
    if (!s && this.b.realms) this.claims.set(l, this.b.game.seatId)
    if (study && l.offer) l.offer.studying = true
    this.work(l, s)
    this.b.say(s, study ? 'finding' : 'recovering', l.kind)
  }
  private recover(l: Loot, s: Side) {
    const t = this.b.teams[s]
    if ((reservedMajor(l) && t.major >= 0) || t.asset) {
      this.b.say(s, 'full')
      this.release(l)
      l.owner = -1
      if (l.offer) delete l.offer.studying
      l.progress = 0
      return
    }
    const u = this.owners.get(l)
    if (!l.personal && !u?.hp) return
    t.asset = l.kind
    if (l.offer?.studying) markFound(t, l.offer.kind, this.b.game.tick)
    const unit = salvageRole(l)
    if (unit && u) {
      this.b.train(u, unit)
      t.assetSlot = u.slot
    }
    this.b.say(s, l.offer?.studying ? 'uncovered' : 'recovered', l.kind)
    this.release(l)
    l.expires = 0
  }
  surrender(){
    for(const post of this.b.buildings)if(post.owner===1&&!post.vacant)this.remove(post)
  }
  private remove(b: Structure) {
    this.safety.removed(b)
    this.queue.forget(b)
    this.b.recovery.close(b)
    const alerts = this.b.teams[b.owner].signals
    if (this.b.buildings[alerts.risk] === b) alerts.risk = -1
    this.release(b)
    this.b.fight.stop(b)
    b.hp = 0
    b.vacant = true
    b.down = 0
    b.work = b.stalled = undefined
    b.upgrade = null
    for (const m of this.b.creatures) if (this.b.buildings[m.mark] === b) m.mark = -1
  }
  private clearPlot(old: Structure) {
    this.remove(old)
    if (old.kind === 'gate') {
      for (const wall of this.b.buildings)
        if (
          wall.owner === old.owner &&
          wall.site === old.site &&
          (attachment(wall) ||
            (old.span === undefined &&
              wall.kind === 'wall' &&
              wall.x === old.x &&
              wallOffsets.some((dy) => wall.y === old.y + dy)))
        )
          this.remove(wall)
    }
  }
  private swap(s: Side, p: Plot, remote = false) {
    const b = this.b,
      t = b.teams[s],
      h = b.game.heroes[s],
      i = remote ? p.replaces! : t.editing
    const old = b.buildings[i]
    const legal = choices(b, s, false, i).find(
      (v) => v.replaces === i && v.target === p.target && v.action === p.action,
    )
    if (
      !h.hp ||
      i < 0 ||
      i !== p.replaces ||
      !editable(b, s, i) ||
      !legal ||
      (!remote && (!mayEdit(b, s, h, i) || dist2(h, legal) >= USE ** 2)) ||
      (p.action !== 'removePlot' && !ECONOMY.some((k) => k === p.action))
    ) {
      b.say(s, 'changedSite')
      return
    }
    const next = ECONOMY.find((k) => k === p.action)
    if (next && (legal.blocked || !this.safety.place(s, p.target, next)))
      return b.say(s, legal.blocked ?? 'unsafe')
    if (next && !this.canStart(s, legal, old)) {
      b.say(s, 'noCrew')
      return
    }
    this.clearPlot(old)
    t.editing = -1
    t.focus = null
    if (next) {
      const foundation = this.add(s, legal.target, next, legal, false, i)
      this.startOriginal(foundation)
      b.say(s, 'working', next)
    } else b.say(s, 'removed', old.kind)
  }

  private startOriginal(p: Structure) {
    if (this.safety.reconstruction(p) && !this.safety.safe(p)) p.stalled = true
    else this.work(p, p.owner)
  }

  // Validate a live B order against the same state as F. Neither a stale
  // site, a reused footprint, nor a forged coordinate can select a new job.
  request(s: Side, o: WorksOrder) {
    const b = this.b,
      t = b.teams[s],
      site = b.sites[o.site]
    if (b.wandering(s)) return b.say(s, 'choiceLocked')
    const fail = () => b.say(s, 'changedSite')
    const action = o.action
    if (!b.game.heroes[s].hp || o.site < -1 || (site?.raisedAt ?? 0) !== o.raised) return fail()
    if (
      t.editing >= 0 &&
      action !== 'pauseWork' &&
      action !== 'cancelWork' &&
      action !== 'repairOff' &&
      action !== 'upgradeOff'
    )
      return fail()
    if (POLICY.some((k) => k === action)) {
      if (
        o.slot !== -1 ||
        o.serial !== 0 ||
        o.site !== -1 ||
        o.raised !== 0
      )
        return fail()
      if (action === 'cancelProject') return fail()
      if (action === 'returnHome') return b.arms.recall(s)
      const policy = GUARD_ORDERS.findIndex(k => k === action)
      if (policy !== -1) {
        t.policy = policy
        staffHomeGuard(b, s, true)
        return b.say(s,'guardChanged')
      }
      return this.queue.policy(s, action)
    }
    if (o.site >= 0 && (!site || site.owner !== s || foreignPlot(b,s,o.site))) return fail()
    const service = serviceAction(action)
    if (action === 'sail') {
      const post = landingTarget(b, s, homeBank(s))
      if (o.slot !== post || o.serial !== (b.buildings[post]?.serial ?? 0)) return fail()
    } else if (o.slot >= 0) {
      const p = b.buildings[o.slot]
      if (!p || p.owner !== s || p.vacant || p.site !== o.site || p.serial !== o.serial) return fail()
      if (foreignPlot(b,s,o.site,o.slot)) return fail()
      if (action === 'skipWork' || action === 'prioritize')
        return this.queue.change(s, o.slot, action, o.purpose)
    } else if (o.slot !== -1 || o.serial !== 0 || service || action === 'removePlot') return fail()
    if (site?.contested && !service) return b.say(s, 'contested')
    const replacing = !service && action !== 'sail' && o.slot >= 0
    if (replacing && action !== 'removePlot' && !ECONOMY.some((k) => k === action)) return fail()
    const target = service ? o.slot : o.site
    const p = choices(b, s, false, replacing ? o.slot : -1).find(
      (p) => p.target === target && p.action === action && (action !== 'sail' || p.x === PIERS[homeBank(s)].x),
    )
    if (!p || p.replaces !== (replacing ? o.slot : undefined)) return fail()
    if (replacing) this.swap(s, p, true)
    else this.act(s, p)
  }

  act(s: Side, p: Plot | null) {
    if (this.b.wandering(s)) return this.b.say(s, 'choiceLocked')
    if (!p) {
      this.b.say(s, 'noTarget')
      return
    }
    if (p.replaces !== undefined || p.action === 'removePlot') {
      this.swap(s, p)
      return
    }
    if (p.blocked) {
      this.b.say(s, p.blocked)
      return
    }
    const b = this.b,
      t = b.teams[s],
      i = p.target
    const action = p.action
    if (action === 'rally') {
      if (townRecruitment(b,s)) return b.say(s, 'choiceLocked')
      t.rally = i
      b.say(s, 'raised')
      return
    }
    if (action === 'sail') {
      startCrossing(b, s, departurePier(p, s))
      return
    }
    if (action === 'cancelClaim') {
      const l = b.loot.find((a) => a.id === i)
      if (l && l.owner === foe(s)) {
        this.release(l)
        l.owner = -1
        if (l.offer) delete l.offer.studying
        l.progress = 0
        b.say(foe(s), 'interrupted')
        b.say(s, 'repelled')
      }
      return
    }
    if (isProject(action)) return b.say(s, 'changedSite')
    if ((BUILDINGS.some((k) => k === action) || serviceAction(action)) && !this.canStart(s, p))
      return b.say(s, 'noCrew')
    if (serviceAction(action)) {
      const target = b.buildings[i]
      if (!target) return b.say(s, 'changedSite')
      const blocked = serviceBlock(b, s, target, action)
      if (blocked) return b.say(s, blocked)
      if (!this.safety.safe(target)) return b.say(s, 'unsafe')
      this.queue.forget(target)
      target.upgrade = action === 'mend' || action === 'restart' ? target.kind : action
      target.work ??= 0
      this.work(target, s)
      b.say(s, 'working', target.upgrade)
      return
    }
    if (!BUILDINGS.some((k) => k === action)) {
      const l = b.loot.find((a) => a.id === i)
      if (l) this.claim(s, l)
      return
    }
    const key = action as Building
    if (!this.safety.place(s, i, key)) return b.say(s, 'unsafe')
    const next = this.add(s, i, key, p)
    this.startOriginal(next)
    b.say(s, 'working', key)
  }

  // Local masons can spend delivered supplies on a single ruined strongpoint.
  // Never finish a player's project or close a breach under fire.
  restoreStrongpoint(p:Structure){
    if(p.districtRepair||p.owner!==0||p.site<0||p.progress!==1||p.hp===p.max||p.vacant||p.down||
      (p.upgrade&&!(p.upgrade===p.kind&&this.queue.owns(p)))||
      this.b.sites[p.site].owner!==0||this.b.sites[p.site].contested||!this.safety.safe(p))return false
    p.upgrade=p.kind
    this.finish(p)
    return true
  }
  private finish(b: Structure) {
    const s = b.owner,
      t = this.b.teams[s]
    const isRepair = b.upgrade === b.kind && b.progress === 1
    const original = !b.upgrade || b.progress < 1
    this.queue.forget(b)
    b.work = undefined
    b.stalled = undefined
    if (b.upgrade) b.kind = b.upgrade
    b.upgrade = null
    b.progress = 1
    if (isRepair) b.hp = b.max
    else if (b.span !== undefined) {
      b.tier = t.era
      b.hp = b.max = segmentHP(b.kind === 'gate', t.era)
      if (b.span === 0) this.enclose(b)
    } else b.hp = b.max = structureHealth(b.kind)
    const worker = this.owners.get(b)
    this.release(b)
    const level = techLevel(b.kind)
    t.completion = { at: this.b.game.tick, kind: b.kind, repair: isRepair, site:b.site, span:b.span }
    if (
      !isRepair &&
      ((b.kind === 'gate' && b.span === undefined) || b.kind === 'fort') &&
      !this.b.buildings.some(
        (w) =>
          !w.vacant &&
          w.kind === 'wall' &&
          w.span === undefined &&
          w.owner === s &&
          w.site === b.site &&
          w.x === b.x &&
          wallOffsets.some((dy) => b.y + dy === w.y),
      )
    ) {
      for (const dy of wallOffsets) this.add(s, b.site, 'wall', { x: b.x, y: b.y + dy }, true)
    }
    // The era ledger is also the lifetime limit for worker credit.
    // Rebuilding the same footprint cannot train an instant veteran.
    if (!isRepair && this.b.award(s, 'build', this.b.buildings.indexOf(b)) && worker && original)
      worker.merit++
    this.b.say(s, isRepair ? 'repaired' : level ? 'readyTech' : 'bonus', b.kind)
  }
  occupy(i: number, s: Side, forwardPost = true) {
    const b = this.b,
      site = b.sites[i],
      t = b.teams[s]
    site.owner = s
    site.raisedAt = b.game.tick
    if (!b.frontier && town(site) && site.name !== 'keep') site.prosperity = 0
    delete site.evacuation
    b.expeditions.village(site, s)
    this.safety.captured(i, s)
    site.progress = 0
    site.raising = -1
    t.captures++
    if (town(site)) b.award(s, 'capture', i)
    if (!townRecruitment(b,s) && (keyVillage(site) || (site.name === 'outpost' && t.rally < 0))) t.rally = i
    const former = b.teams[foe(s)]
    if (former.rally === i) former.rally = -1
    // Occupying a forward outpost restores a light garrison on the river
    // approach. Its upgrades are independent of the camp's two outer posts.
    if (
      forwardPost && site.name === 'outpost' &&
      !b.buildings.some((p) => p.site === i && ['bastion', 'fort', 'castle'].includes(p.kind))
    ) {
      this.add(s, i, 'bastion', { x: site.x + (site.x < MID.x ? 148 : -148), y: site.y - 12 }, true)
    }
    for (const post of b.buildings)
      if (post.site === i && post.owner !== s) {
        this.queue.forget(post)
        post.serial = ++this.projectNo
        post.upgrade = null
        post.stalled = post.work = post.clear = post.outage = undefined
        b.recovery.close(post)
        this.release(post)
        if (techLevel(post.kind)) {
          const displaced = post.owner
          const j = techLevel(post.kind) - 1
          post.site = -1
          let at = landmarkPoint(CAMPS[displaced], displaced, true, j)
          for (const k of [j, (j + 1) % 3, (j + 2) % 3]) {
            at = landmarkPoint(CAMPS[displaced], displaced, true, k)
            if (!b.buildings.some((v) => v !== post && dist2(v, at) < 62 ** 2)) break
          }
          Object.assign(post, at)
          b.plots.invalidate()
          if (post.progress >= 1) {
            post.hp = 0
            post.down = Math.max(6, post.down)
            post.upgrade = null
            post.work = undefined
          } else post.down = Math.max(4, post.down)
          this.safety.hit(post)
          this.queue.damaged(post)
          b.say(displaced, 'relocated', post.kind)
        } else {
          post.owner = s
          if (post.vacant) continue
          // Repair restores only the defensive tier the new owner can maintain.
          if (post.kind === 'castle' && t.era < 2) post.kind = 'fort'
          if (post.kind === 'fort' && !t.era) {
            post.kind = 'bastion'
            // A captured tier-I bastion cannot keep the previous owner's
            // courtyard. Retire only its two short wings, never a circuit.
            for (const wing of b.buildings)
              if (
                !wing.vacant &&
                wing.site === i &&
                wing.span === undefined &&
                wing.kind === 'wall' &&
                wing.x === post.x &&
                wallOffsets.some((dy) => post.y + dy === wing.y)
              )
                this.remove(wing)
          }
          if (post.kind === 'fort' || post.kind === 'bastion') post.max = structureHealth(post.kind)
          if (post.span !== undefined) {
            post.tier = Math.min(post.tier ?? 0, t.era)
            post.max = segmentHP(post.kind === 'gate', post.tier)
          }
          post.hp = 0
          post.down = Math.max(6, post.down)
          this.safety.hit(post)
          this.queue.damaged(post)
        }
      }
    // Capture leaves repairable ruins up to the conqueror's era and capacity.
    // Clear the rest, including any attached wings, to avoid a hidden second plot.
    let open = plotLimit(i, t.era)
    for (const old of structuresAt(b, s, i)) {
      if (!open) this.clearPlot(old)
      else open--
    }
    if (!town(site) && site.name !== 'ferry' && !site.spent) {
      site.spent = true
      if (site.name === 'mine') this.grantBonus(s)
      if (site.name === 'ruins' || site.name === 'shrine') b.legacies.offer(s, 'ruins')
      if (site.name === 'ruins') this.drop('device', site, found('lostArts', 1 << s, b.game.tick))
      if (site.name === 'den') this.drop('egg', site)
      if (site.name === 'shrine') {
        t.ward = 30
        t.research.blood = t.research.until = 0
      }
      if (site.name === 'wagon' || site.name === 'smithy') b.expeditions.convert(i, s)
      const recipient = !s && b.realms ? b.game.heroes[0] : b.game.nearestHero(s, site)
      b.earn(recipient, 3, site.name === 'wagon' ? 'wagon' : 'discovery')
    }
    siteChangedHands(b, i, s)
    b.say(s, 'siteReward')
  }
  private flags() {
    const b = this.b,
      game = b.game
    const ground = SIDES.map((s) => (b.teams[s].ground = b.onGround(s)))
    const realms = b.realms
    const armies = [0,0]
    if (realms) for (const u of b.units(0))
      if (u.hp && !TYPES[u.kind].air) armies[u.captain ?? 0]++
    for (const [id, v] of b.sites.entries()) {
      const n = [0, 0]
      let onWatch=false
      const troops = [0,0], needs = armies.map(captureNeeded), leaders = [false,false]
      const threshold = SIDES.map((s) => captureNeeded(ground[s]))
      // The edge of a capture circle can extend beyond the keep. A unit
      // outside a sealed wall cannot raise or dispute a flag through it.
      const reachesFlag = (p: Vec, s: Side) => !b.navigation.cuts(p, v, s)
      const countSoldier=(u:Infantry)=>{
        if (TYPES[u.kind].air) return
        n[u.side]++
        if(!u.side&&b.journey?.banners?.guardTown(u)?.site===id)onWatch=true
        // A field company carries authority to claim its own flag, even if
        // the home army has grown while these soldiers were on the road.
        const q = b.squadsFor(u)[u.group - 1]
        if (q?.banner && q.site === id) threshold[u.side] = 1
        if (realms && !u.side) {
          const seat = u.captain ?? 0
          troops[seat]++
          if (q?.banner && q.site === id) needs[seat] = 1
        }
      }
      game.army.nearby(v,SITE_RADIUS,u=>{
        if(reachesFlag(u,u.side))countSoldier(u)
      })
      const present = [false, false]
      for (const h of game.fighters) {
        if (!h.hp || dist2(v, h) > SITE_RADIUS ** 2 || !reachesFlag(h, h.side)) continue
        // During a takeover the original body is absent from the grid.
        // The soldier keeps its company banner at the fighter's position.
        if (h.slot >= 0) countSoldier(b.units(h.side)[h.slot])
        else {
          present[h.side] = true
          if (realms && !h.side) leaders[game.ownerOf(h)] = true
        }
      }
      v.inside = [n[0], n[1]]
      const press = SIDES.map((s) => !b.wandering(s) && (n[s] >= threshold[s] || (!ground[s] && present[s])))
      // A field army can conquer AI territory for its own absent ruler.
      // Neither player's unrelated troops raise the other's required size.
      let claimant: Side | undefined, disputed = false
      if (realms) {
        const eligible = SIDES.filter(seat => realms.founded(seat) &&
          (troops[seat] >= needs[seat] || (!armies[seat] && leaders[seat])))
        disputed = eligible.length > 1 && game.kingdoms === 'war'
        if (eligible.length === 1) claimant = eligible[0]
        else if (eligible.length && game.kingdoms === 'peace')
          claimant = this.advancing.get(id) ?? (troops[1] > troops[0] ? 1 : 0)
        press[0] = claimant !== undefined
      }
      const resist = SIDES.map((s) => present[s] || n[s] >= Math.ceil(threshold[s] * 0.65))
      const town=v.owner===0&&press[1]?b.frontier?.towns.find(t=>t.site===id):undefined
      // A standing watch defends its own flag even when the ruler's field
      // army grows. The attacker must actually dislodge those sentries.
      if(town&&(onWatch||wardensHere(b,town,SITE_RADIUS)))resist[0]=true
      if (b.journey && (n[0] || game.fighters.some(h => !h.side && h.hp && dist2(h,v)<268**2))) {
        const enemy=n[1]+Number(present[1]), resisted=resist[1]
        pressure.set(v,realms?SIDES.map(seat=>({
          here:armies[seat]?troops[seat]:Number(leaders[seat]), need:needs[seat],
          commander:!armies[seat], enemy, resisted, disputed,
        })):[{here:ground[0]?n[0]:Number(present[0]), need:threshold[0], commander:!ground[0], enemy, resisted}])
      } else pressure.delete(v)
      const guard = b.wild.guarded(id)
      v.guarded = guard
      // A captain explicitly accepts a neutral settlement's pledge with F.
      // Military occupation of the AI's territory still follows flag rules.
      const pledge = b.realms && v.owner === -1 && b.frontier!.towns.some(t => t.site === id)
      const taking: Owner = press[0] && !pledge && !resist[1] ? 0 : press[1] && !resist[0] ? 1 : -1
      v.contested = guard || (v.owner === -1 ? resist[0] && resist[1] : resist[foe(v.owner)])
      if (v.owner !== -1 && press[foe(v.owner)]) this.disputed.add(id)
      if (!guard && taking !== -1 && taking !== v.owner) {
        if (v.raising !== taking || (!taking && this.advancing.get(id) !== claimant)) {
          v.raising = taking
          v.progress = 0
          if (!taking && claimant !== undefined) this.advancing.set(id,claimant)
          else this.advancing.delete(id)
        }
        v.progress += 0.1 / (town?siegeSeconds(b,town,6):6)
        if (v.progress >= 1 - 1e-6) {
          this.disputed.delete(id)
          this.advancing.delete(id)
          if (!taking && realms && claimant !== undefined) {
            const ruler = claimant
            game.asCaptain(ruler, () => {
              this.occupy(id,0)
              realms.occupiedSite(id,ruler)
            })
          } else this.occupy(id, taking)
        }
      } else {
        if (!v.contested && v.owner !== -1 && resist[v.owner] && this.disputed.delete(id)) {
          const owner=v.owner
          const defense=()=>{
            if(b.award(owner,'defend',id)&&owner===0&&b.journey?.opening){
              const town=b.frontier!.towns.find(t=>t.site===id)
              if(town)b.journey.report({kind:'defenseReward',town:town.id,points:REWARDS.defend})
            }
          }
          const captain=owner===0?realms?.siteOwner(id):undefined
          if(captain!==undefined)game.asCaptain(captain,defense)
          else defense()
        }
        v.progress = Math.max(0, v.progress - 0.027)
        if (!v.progress) {
          v.raising = -1
          this.advancing.delete(id)
        }
      }
    }
  }
  private authorized(p: Structure) {
    const b = this.b,
      site = b.sites[p.site]
    return (
      !p.vacant &&
      (!this.queue.owns(p) || this.queue.authority(p)) &&
      (p.site < 0 || (site?.owner === p.owner && !site.contested)) &&
      p.down <= 0 &&
      !p.clear &&
      (p.upgrade === p.kind || (p.hp === p.max && b.teams[p.owner].era >= (p.upgrade === 'fort' ? 1 : 2)))
    )
  }
  private batch(s: Side) {
    const job = this.queue.claim(s)
    if (!job) return
    const { post: p, action } = job
    if (!this.safety.safe(p)) {
      this.queue.release(p)
      return
    }
    p.upgrade = action === 'mend' ? p.kind : action
    this.work(p, s)
    if (p.worker === -1) {
      this.suspend(p)
      return
    }
    p.work ??= 0
  }
  // Movement, a dying hand, and the last siege hit can all occur on the
  // tick that would close a breach. Decide completion after those steps.
  after() {
    this.finishJobs(false)
    if (this.b.realms && (this.finishing.length || this.closing.length))
      this.b.game.asCaptain(1, () => this.finishJobs(true))
    this.finishing.length = 0
    this.closing.length = 0
  }
  private finishJobs(guest: boolean) {
    for (const p of this.finishing) {
      if ((this.b.realms?.buildingOwner(p) === 1) !== guest) continue
      if (!p.upgrade || (p.work ?? 0) < 1) continue
      const worker = this.owners.get(p)
      if (
        !this.authorized(p) ||
        !this.safety.safe(p) ||
        !worker?.hp ||
        worker.duty !== p ||
        !this.available(worker, p, this.queue.owns(p)) ||
        worker.hurt ||
        dist2(worker, p) > (buildingRadius(p.kind) + 30) ** 2 ||
        (this.queue.owns(p) && !this.hasDefender(p.owner, worker))
      ) {
        this.suspend(p)
        continue
      }
      this.finish(p)
    }
    for (const p of this.closing) {
      if (!p.hp || p.vacant) continue
      if ((this.b.realms?.buildingOwner(p) === 1) !== guest) continue
      const u = this.owners.get(p)
      if (!u?.hp || u.duty !== p || (!p.owner && this.b.realms && !this.b.realms.mine(u)) || !this.safety.safe(p)) {
        this.release(p)
        p.stalled = true
      } else this.finish(p)
    }
  }
  update() {
    const b = this.b
    if (b.game.tick % 6 === 0) this.flags()
    for (const s of SIDES) {
      updateCrossing(b, s)
    }
    if (b.game.partnerSailing) b.game.withPartner(() => updateCrossing(b, 0))
    this.safety.update()
    this.advanceJobs(false)
    if (b.realms) b.game.asCaptain(1, () => this.advanceJobs(true))
    b.loot = b.loot.filter((l) => l.expires > 0)
  }
  private advanceJobs(guest: boolean) {
    const b = this.b
    for (const p of b.buildings) {
      if (p.vacant || (!p.down && !p.upgrade && (!p.hp || p.progress === 1))) continue
      if ((b.realms?.buildingOwner(p) === 1) !== guest) continue
      if (p.down > 0) {
        if (p.upgrade) this.suspend(p)
        p.down = p.down <= STEP + 1e-8 ? 0 : p.down - STEP
        continue
      }
      if (p.upgrade) {
        if (!this.authorized(p)) {
          this.suspend(p)
          continue
        }
        const effort = this.work(p, p.owner)
        if (p.worker < 0 && this.queue.owns(p)) {
          this.suspend(p)
          continue
        }
        p.stalled = !effort || undefined
        if (!effort) continue
        p.work = Math.min(1, (p.work ?? 0) + (STEP * effort) / buildTime(p.upgrade))
        if (p.work >= 1 - 1e-8) {
          p.work = 1
          this.finishing.push(p)
        }
        continue
      }
      if (!p.hp || p.progress === 1) continue
      const rebuild = this.safety.reconstruction(p)
      if (rebuild && p.clear) {
        this.release(p)
        p.stalled = true
        continue
      }
      const effort = this.work(p, p.owner)
      p.stalled = !effort || undefined
      if (!effort) continue
      const index = guest ? 2 : p.owner
      const bonus = this.bonus[index] ? 0.5 : 0
      if (bonus) this.bonus[index]--
      p.progress = Math.min(1, p.progress + (STEP * effort) / buildTime(p.kind) + bonus)
      if (p.progress === 1) {
        if (rebuild) {
          p.progress = 0.999
          this.closing.push(p)
        } else this.finish(p)
      }
    }
    for (const l of b.loot) {
      if ((l.owner === 0 && this.claims.get(l) === 1) !== guest) continue
      l.expires -= STEP
      if (l.expires <= 0) {
        this.release(l)
        continue
      }
      if (l.owner === -1) continue
      if (l.personal) {
        const h=b.game.heroes[l.owner]
        if (!h.hp || h.back || dist2(h,l)>(USE+28)**2) {
          this.release(l)
          l.progress=0
          l.owner=-1
          continue
        }
        l.progress+=STEP/2
      } else l.progress += (this.work(l, l.owner) * STEP) / RECOVERY_TIME
      if (l.progress >= 1) this.recover(l, l.owner)
    }
    // Give explicitly requested and in-progress original work first call.
    if (b.game.tick % 6 === 0) for (const s of SIDES) if ((!guest || !s) && !b.wandering(s)) this.batch(s)
  }
}
