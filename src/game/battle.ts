import { diagnostics } from './diagnosticHooks'
import { atlas, configureWorld, travelFactor } from './atlas'
import { fieldMarch, marching } from './troopMovement'
import { adventureReturn } from './revival'
import { advancePass, advancePasses, syncPassRelations } from './mountainPass'
import { advanceRoad } from './mountainRoad'
import { updateDecision } from './sharedDecision'
import { enemyKingdom, kingdomOf, enemySummons, rivalBuilding } from './kingdomCombat'
import { cityHostiles } from './cityWatch'
import { advanceVigil, vigilInterval } from './roadVigil'
import { giantSlam, isBlockade } from './giants'
import { Inbox, mutation, PROTOCOL, WINDOW, type Packet } from './delivery'
import { ReleaseFeed } from './releases'
import { settleVictory } from './aftermath'
import { expireJ, primeRiposte, readyJ } from './mastery'
import { aggressor } from './discoveries'
import { armoring, cooldown, recovery, SKILLS, strikePower, styleBlock } from './skillRules'
import { spawn, memory, change, elapse, controlActions, dashTravel, advanceTimers, advanceRecovery } from './heroControl'
import { recoverOnRoad, roadThreat } from './roadCombat'
import { fieldHealth, maxHealth, maxStamina } from './vitals'
import { parryHeal, protection } from './talents'
import { validLook } from './appearance'
import { marshal } from './fordMarshal'
import { FORD_RETURN } from './fordRules'
import { Basin } from './basin'
import { BASH_STYLES, TYPES, duration, type Scenario, type TeamView } from './content'
import { bodyGuide, screenedByCamp } from './aim'
import { BLADE_REACH } from './crown'
import { attackShape, controlledSpeed, inShape } from './weapons'
import { contact, WALL_FACE } from './rampart'
import { aroundAllies, buildingRadius, hasCamp, waypoint } from './map'
import { Army, type Infantry } from './army'
import {
  AXE,
  Button,
  CAMPS,
  CAMP_HP,
  CAMP_RADIUS,
  MID,
  MOVES,
  LIGHT_VS_ARMOR,
  PARRY,
  REPLACEMENT_DELAY,
  RETURN_TIME,
  SIDES,
  STAMINA,
  STEP,
  TROOP_SIEGE_DAMAGE,
  bounds,
  clamp,
  dist2,
  facing,
  foe,
  hits,
  isStrike,
  isWinding,
  movementFactor,
  neutral,
  sign,
  homeSign,
  type Army as ArmySize,
  type Contact,
  type Effect,
  type Fighter,
  type Order,
  type FxKind,
  type Input,
  type Outcome,
  type Pair,
  type Side,
  type Strike,
  type Summary,
  type Vec,
} from './model'


// Existing combat rules read the current captain through the national team.
// Only these fields travel with the player. Towns, supply, era and the muster
// remain a single authoritative kingdom even inside nested combat callbacks.
const personal = [
  'plan','renown','mastery','promotions','horn','riposte','rallyStrike',
  'squads','squadNews','sailing','ferry',
  'bashStyle','styleAt','rageUntil','parries','note','noteAt','action','spoils','crown',
] as const
type CaptainStats = Pick<TeamView, typeof personal[number]>

function exchangeStat<K extends keyof CaptainStats>(a:CaptainStats,b:CaptainStats,key:K) {
  const value=a[key]
  a[key]=b[key]
  b[key]=value
}

export class Battle {
  readonly basin?: Basin
  readonly heroes: Pair<Fighter>
  // Both adventurers belong to the same faction. Keep red available for
  // the rival ruler and use fighters for encounters that can hit anyone.
  readonly fighters: readonly Fighter[]
  partner?: Fighter
  partnerSeat?: Inbox
  private partnerInput = neutral()
  private partnerMemory = memory()
  private otherStats?: CaptainStats
  kingdoms?: 'peace' | 'war'
  private get partnerStats() { return this.basin?.realms?.team(foe(this.seatId)) ?? this.otherStats }
  get partnerMastery() { return this.partnerStats?.mastery }
  get partnerCrown() { return this.partnerStats?.crown }
  get partnerSquads() { return this.partnerStats?.squads }
  get partnerSailing() { return this.partnerStats?.sailing }
  private actor?: Side
  private guestActive = false
  get visitingPartner() { return this.guestActive }
  get seatId(): Side { return this.guestActive ? 1 : 0 }
  get actingCaptain() { return this.actor }
  captain(id: Side) { return this.fighters[id ? 2 : 0] }
  ownerOf(h: Fighter): Side { return h === this.fighters[2] ? 1 : 0 }
  claimant(p: Vec): Side { return this.actor ?? this.ownerOf(this.nearestHero(0,p)) }

  // A distant reward (for example hiring from a town) belongs to the player
  // who made the decision, even if the other captain stands closer to it.
  acting<T>(fn: () => T): T {
    const old = this.actor
    this.actor = this.seatId
    try { return fn() } finally { this.actor = old }
  }

  asCaptain<T>(id: Side, fn: () => T): T {
    return id === this.seatId ? this.acting(fn) : this.withPartner(() => this.acting(fn))
  }
  readonly army: Army
  readonly inputs: Pair<Input> = [neutral(), neutral()]
  readonly seats: Pair<Inbox> = [new Inbox(), new Inbox()]
  readonly camps: Pair<number> = [CAMP_HP, CAMP_HP]
  readonly exposed: Pair<boolean> = [false, false]
  readonly fx: Effect[] = []
  readonly contacts: Contact[] = []
  readonly feed = new ReleaseFeed()
  readonly releases = this.feed.items
  readonly size: ArmySize
  readonly growth: boolean
  get soloGrowth() { return this.solo && this.growth }
  readonly round: number
  tick = 0
  outcome: Outcome = null
  private mem = [memory(), memory()]
  private botNext = 0
  private botStep = 0
  private botHold = 0
  private botGuard = 0

  constructor(size: ArmySize, round = 1, scenario?: Scenario, private solo = false) {
    if (scenario?.growth !== undefined && (scenario.growth !== true || size !== 40))
      throw new RangeError('Invalid growth opening')
    this.growth = scenario?.growth === true
    this.size = size
    if (scenario?.expedition) this.kingdoms = scenario.kingdoms
    this.round = round
    const basin = !!scenario && !!size
    if (scenario && size) configureWorld(scenario.seed,false,!!scenario.borderlands)
    else if(!size||atlas.borderlands)configureWorld(0)
    this.army = new Army(size, basin, this.growth, !!scenario?.adventure && this.soloGrowth)
    this.heroes = [spawn(0, !size), spawn(1, !size)]
    if (!scenario?.staged && validLook(scenario?.look)) this.heroes[0].look = scenario.look
    if (!scenario?.staged && !scenario?.expedition && validLook(scenario?.otherLook)) this.heroes[1].look = scenario.otherLook
    this.fighters = this.heroes
    if (basin) this.basin = new Basin(this, scenario)
    if (scenario?.expedition) {
      if (!this.basin?.journey?.opening) throw new RangeError('Expedition needs an adventure')
      const h = this.heroes[0]
      this.partner = { ...h, y: h.y + 44, look: validLook(scenario.otherLook) ? scenario.otherLook : undefined }
      this.partnerSeat = new Inbox()
      this.fighters = [...this.heroes, this.partner]
      const team = this.basin.teams[0]
      this.otherStats = {plan:{...team.plan},renown:0,mastery:0,horn:0,rageUntil:0,
        squads:[null,null,null],squadNews:null,sailing:0,ferry:0,
        parries:0,note:null,noteAt:0,action:null}
      this.constrain(this.partner)
      const j = this.basin.journey
      if (this.kingdoms) this.basin.splitKingdoms()
      j.preparePartner()
      // The second captain is a real person. Both start without followers,
      // just as in the solo campaign, and earn their first allies in play.
      this.basin.survey[0].refresh(this.basin, 0)
    }
  }

  nearestHero(s: Side, at: Vec) {
    const h = this.heroes[s], other = this.partner
    return !s && other?.hp && (!h.hp || dist2(other, at) < dist2(h, at)) ? other : h
  }

  // The two countries and their original enlistment slots survive a change
  // of relations. Recreating either country would also erase its history.
  setKingdoms(mode: 'peace' | 'war'): boolean {
    const b = this.basin
    if (!b?.realms || !this.partner || this.visitingPartner || this.outcome !== null ||
        (mode !== 'war' && mode !== 'peace')) return false
    if (mode === this.kingdoms) return true
    this.kingdoms = mode
    if (mode === 'peace') {
      // Discard both target locks in the same frame as the truce. Keep
      // manual aim and movement so the new frame can reacquire AI targets.
      this.mem[0].target = this.partnerMemory.target = -1
      for (const h of [this.heroes[0], this.partner]) if (h.guide?.target) h.guide = undefined
      b.fight.ceasefire()
      b.journey!.unliving.guard.ceasefire()
    }
    b.realms.reconcileOrders()
    syncPassRelations(b)
    b.survey[0].refresh(b, 0)
    return true
  }

  armyLeader(s: Side, u?: Infantry) {
    // A loss of consciousness never transfers command to the other player.
    if (!s && this.partner && u) return this.captain(u.captain ?? 0)
    return this.heroes[s]
  }

  commandArmy(h: Fighter, order: Order) {
    this.army.command(h, order, this.tick, !h.side && this.partner ? this.ownerOf(h) : undefined)
  }

  // Journey commands and views are defined relative to the active ruler.
  // Swap the player context for one synchronous action. The rival always
  // stays on team 1 and the two allied armies share the same simulation.
  private swapPlayers() {
    this.basin!.journey?.swapJournals()
    if (this.basin!.realms) this.basin!.realms.switchTo(foe(this.seatId))
    else for (const key of personal) exchangeStat(this.basin!.teams[0],this.otherStats!,key)
    const hero = this.heroes[0], seat = this.seats[0], input = this.inputs[0], mem = this.mem[0]
    this.heroes[0] = this.partner!
    this.seats[0] = this.partnerSeat!
    this.inputs[0] = this.partnerInput
    this.mem[0] = this.partnerMemory
    this.partner = hero
    this.partnerSeat = seat
    this.partnerInput = input
    this.partnerMemory = mem
    this.guestActive = !this.guestActive
  }

  withPartner<T>(fn: () => T): T {
    if (!this.partner) throw new Error('No expedition partner')
    this.swapPlayers()
    try { return fn() } finally { this.swapPlayers() }
  }

  receivePartner(packet: Packet, cmd: Input | null) {
    if (!this.partner || !this.withPartner(() => this.receive(0, packet, cmd))) return false
    this.partnerSeat!.ack.sampleTick = this.tick
    return true
  }

  clearPartner() {
    if (this.partner) this.withPartner(() => this.clearHeld(0))
  }

  releasePartner() {
    if (this.partner) this.withPartner(() => this.release(0))
  }

  input(side: Side, cmd: Input) {
    const previous = this.inputs[side]
    // Several guest command edges can arrive in the same worker tick.
    // Keep the newest analog state but deliver each discrete order once.
    const queue = this.seats[side].queue
    if (queue.length < WINDOW && mutation(cmd)) queue.push({ ...cmd })
    if (cmd.press & Button.attack) this.seats[side].click = {aim:cmd.aim,ground:cmd.ground}
    this.inputs[side] = { ...cmd, press: previous.press | cmd.press }
  }

  receive(side: Side, packet: Packet, cmd: Input | null) {
    if (this.outcome !== null) return false
    const controls = this.seats[side].receive(packet, cmd, this.round, this.tick, this.heroes[side].life)
    if (!controls) return false
    if (packet.clear) this.clearHeld(side)
    else if (controls.late) {
      const held = this.inputs[side]
      held.held &= controls.held
      held.auto &&= controls.auto
      for (const axis of ['dx','dy'] as const) {
        if (Math.sign(held[axis]) !== Math.sign(controls[axis])) held[axis] = 0
      }
    } else this.input(side, controls)
    // No stale keep-alives. Expiry still runs from the last fresh controls.
    return !controls.late
  }

  clearHeld(side: Side) {
    this.basin?.cancelEdit(side)
    for(const command of this.seats[side].queue)
      if(command.edit!==undefined&&command.edit>=0)command.rejection??='expiredOrder'
    this.seats[side].buttons()
    this.inputs[side] = neutral()
    const m = this.mem[side]
    m.attack = m.attackBuffer = m.defense = m.buffer = 0
    const hero = this.heroes[side]
    m.automatic=false
    m.turnTo=undefined
    m.attackAim=m.aimed=undefined
    hero.turning=hero.guide=undefined
    if (hero.act === 'windup' || (hero.kind && hero.act==='light' && isWinding(hero))) change(hero, 'idle')
  }
  release(side: Side) {
    this.clearHeld(side)
    this.seats[side].release()
  }

  emit(kind: FxKind, side: Side, at: Vec, dir = 0, amount = 0) {
    if (kind === 'fall' && this.fx.length >= 12) return
    if (this.fx.length >= 60) {
      if (kind !== 'bash' && kind !== 'horn' && kind !== 'cleave') return
      const index = this.fx.findIndex(f => f.kind !== 'bash' && f.kind !== 'horn' && f.kind !== 'cleave')
      if (index < 0) return
      this.fx.splice(index, 1)
    }
    const effect: Effect = { kind, side, x: Math.round(at.x), y: Math.round(at.y), dir, amount }
    this.fx.push(effect)
    return effect
  }

  // Keep the existing flash and sound without calling every milestone
  // a battle horn or mistaking a stolen egg for a successful parry.
  signal(at: Vec, moment: NonNullable<Effect['moment']>) {
    const effect = this.emit(moment === 'egg' ? 'parry' : 'horn', 0, at)
    if (effect) effect.moment = moment
  }

  private spend(h: Fighter, amount: number) {
    if (h.stamina < amount) {
      this.emit('tired', h.side, h)
      return false
    }
    h.stamina -= amount
    this.mem[h.side].regen = 0.5
    return true
  }

  disableBody(h: Fighter, duration: number, force = false) {
    if (!h.hp || h.slot < 0 || !this.basin) return
    this.basin.fight.stop(h,!force)
    const unit=this.army.troops[h.side][h.slot]
    h.stun=unit.stun=Math.max(unit.stun,duration)
    const m=this.mem[h.side]
    m.turnTo=m.attackAim=m.aimed=undefined
    m.automatic=false
    m.attack=m.defense=m.buffer=m.attackBuffer=0
    h.guide=h.turning=undefined
    change(h,'idle')
  }

  private interrupt(h: Fighter) {
    if (h.act === 'dead') return
    this.basin?.fight.stop(h,true)
    this.mem[h.side].turnTo=undefined
    h.turning=undefined
    change(h, 'stagger')
    h.parry = 0.25
  }

  hitHero(def: Fighter, from: Vec, damage: number, knock: number, strike?: Strike | 'chop' | 'special' | 'projectile') {
    if (!def.side && this.basin?.fight.starBlocked(from, def)) return 'miss' as const
    if (def === this.partner) return this.withPartner(() => this.resolveHit(def, from, damage, knock, strike))
    return this.resolveHit(def, from, damage, knock, strike)
  }

  private resolveHit(def: Fighter, from: Vec, damage: number, knock: number, strike?: Strike | 'chop' | 'special' | 'projectile') {
    if (def.hp <= 0) return 'miss' as const
    const m = this.mem[def.side]
    const attackSide = foe(def.side)
    if(damage>0 && this.basin?.journey)damage=this.basin.journey.guilds.sorties.protect(def,damage)
    const team = this.basin?.teams[def.side]
    const hostile = damage > 0 && (!('side' in from) || from.side !== def.side ||
      (def.side === 0 && this.basin && enemyKingdom(this.basin, from) === this.ownerOf(def)))
    if (team && hostile && !def.back) team.styleAt = this.tick + SKILLS.styleRest * 60
    if (def.invuln > 0) {
      if (def.act === 'dash' && def.time < SKILLS.dodgeTime && hostile && m.freshDash &&
          (strike || !m.infantryGrace)) {
        m.freshDash = false
        if (team) primeRiposte(def, team, this.tick)
        this.emit('perfect', def.side, def)
      }
      return 'evade' as const
    }
    if (!strike && m.infantryGrace > 0) return 'evade' as const
    const direction = facing(from, def)
    const frontal = Math.cos(def.dir - direction) < -0.05
    if (def.act === 'block' && frontal) {
      if (def.time < PARRY && def.parry === 0) {
        def.stamina = Math.min(maxStamina(def), def.stamina + STAMINA.parry)
        def.parry = SKILLS.parryLock
        def.invuln = SKILLS.counterGrace
        const heal = hostile ? parryHeal(def) : 0
        if (heal) def.hp = Math.min(maxHealth(def), def.hp + heal)
        this.basin?.earn(def, 3, 'parry')
        if (team && hostile) primeRiposte(def, team, this.tick)
        if (strike && strike !== 'chop' && strike !== 'special' && strike!=='projectile') {
          if (from === this.partner) this.withPartner(() => this.interrupt(this.heroes[0]))
          else this.interrupt(this.heroes[attackSide])
        } else if ('formation' in from && ['melee','ram'].includes(TYPES[(from as Infantry).kind].attack)) (from as Infantry).stun = 0.65
        this.emit('parry', def.side, def, def.dir)
        const pass=this.basin?.journey?.pass
        if(pass?.log?.outcome==='won'&&!pass.tradeOnly&&!def.side&&def.slot<0&&hostile)pass.charged=true
        return 'parry' as const
      }
      const price = strike ? STAMINA.guard : Math.min(STAMINA.guard, SKILLS.guardLimit - m.blockSpent)
      if (def.stamina >= price) {
        if (price > 0) this.spend(def, price)
        if (!strike) {
          if (!m.blockWindow) m.blockWindow = SKILLS.guardWindow
          m.blockSpent += price
          m.infantryGrace = 0.09
        }
        if (!m.guardLock) this.emit('guard', def.side, def, def.dir)
        m.guardLock = 0.09
        return 'block' as const
      }
      this.interrupt(def)
      this.emit('break', def.side, def)
    }
    // A machine can block or evade a disabling beam. A connection only
    // disables it, without a fictitious damage flash, hit or knockback.
    if (!damage && strike==='special')return 'hit' as const
    if(this.basin?.journey && hostile){
      damage=this.basin.journey.stand.protect(def,damage,from)
      if(damage<=0)return 'block' as const
    }
    if (!strike) m.infantryGrace = 0.23
    if (strike === 'bash' && def.act !== 'rush') {
      if (def.act === 'windup' || isWinding(def)) this.emit('interrupt', attackSide, def)
      this.interrupt(def)
    }
    if (this.basin && !def.back) {
      const t = this.basin.teams[def.side]
      const armor = armoring(t.plan.armor) * protection(def)
      if (!def.side && hostile && def.growth === undefined && this.basin.journey?.opening) damage *= roadThreat(t.mastery)
      damage = Math.round(
        damage * armor * (this.basin.fight.ward(def.side, def) ? SKILLS.wardHero : 1),
      )
    }
    if(this.basin&&def.slot>=0&&damage>0){
      const body=this.army.troops[def.side][def.slot]
      body.struckAt=this.tick
      damage=this.basin.fight.defend(body,damage,from,!!strike,def)
    }
    if(!def.side && hostile && this.basin?.journey) damage=this.basin.journey.treasures.struck(damage) ?? damage
    if(def.side && damage>=def.hp && this.basin?.journey?.relics.rebirth(def))return 'hit' as const
    if(!def.side&&damage>0)diagnostics.get(this)?.hurt(def,from,Math.min(def.hp,damage))
    def.hp = Math.max(0, def.hp - damage)
    if(!def.hp && def.slot>=0 && this.basin)
      this.army.troops[def.side][def.slot].defeatedBy = aggressor(from,def.side)
    m.sinceHit = 0
    m.knockX += Math.cos(direction) * knock
    m.knockY += Math.sin(direction) * knock
    def.hurt = 0.16
    this.emit('hit', def.side, def, direction, damage)
    return 'hit' as const
  }

  infantryHit(side: Side, u: Infantry) {
    this.hitHero(this.heroes[side], u, 22, 3)
  }

  chop(side: Side, u: Infantry, hit: boolean) {
    this.emit('chop', u.side, u, u.dir)
    if (hit) {
      const h = this.heroes[side],
        alive = h.hp > 0
      this.hitHero(h, u, AXE.damage, AXE.push, 'chop')
      if (alive && !h.hp && !h.back) this.basin?.gain(u.side, u)
    }
  }

  private conqueror?: Side
  campHit(side: Side, damage: number, from: Vec, captain?: Side) {
    if (!this.exposed[side] || !this.camps[side]) return
    if (this.basin) {
      if(damage>0)this.basin.land.safety.attacked(side,-1)
      // Outer posts still slow an assault when a scout gets inside the ring.
      // Reducing incoming damage leaves every point already lost permanent.
      const posts =
        Number(this.basin.has(side, 'yard')) +
        Number(
          this.basin.buildings.some(
            (p) =>
              p.owner === side &&
              p.site < 0 &&
              p.hp &&
              p.progress >= 1 &&
              ['bastion', 'fort', 'castle'].includes(p.kind),
          ),
        )
      this.basin.record[side].breach ??= {at:this.tick, posts, ground:this.basin.onGround(side), attackers:this.basin.onGround(foe(side))}
      damage = Math.max(1, Math.round(damage * [0.73, 0.42, 0.21][posts]))
    }
    this.camps[side] = Math.max(0, this.camps[side] - damage)
    // Settle only after both armies have struck, but remember who dealt the
    // final damage. The nearest ruler can be miles from the winning company.
    if (side === 1 && !this.camps[side] && this.basin?.realms)
      this.conqueror = captain ?? kingdomOf(this.basin, from) ?? this.claimant(from)
    if (damage > TROOP_SIEGE_DAMAGE || this.tick % 10 === 0)
      this.emit('siege', side, CAMPS[side], facing(from, CAMPS[side]), damage)
  }

  fallen(u: Infantry) {
    this.basin?.lost(u)
    u.rest = REPLACEMENT_DELAY
    if (this.army.chops[u.side]?.slot === u.slot) {
      this.army.chops[u.side] = null
      this.emit('interrupt', foe(u.side), u)
    }
    if(!this.basin?.journey?.pass?.expedition)this.emit('fall', u.side, u, u.dir)
  }

  private strike(h: Fighter, move: Strike) {
    const other = foe(h.side)
    const blade = MOVES[move]
    const power = h.back ? (move === 'bash' ? 12 : 23) : blade.damage
    if (h.hp<=0 && this.basin && h.kind) return
    if (this.basin && h.kind && move==='light') {
      const m=this.mem[h.side]
      const failure=this.basin.fight.primary(h,m.automatic,m.aimed)
      h.guide=undefined
      h.failure=failure
      if(failure){
        m.retry=this.tick+15
        m.errorUntil=this.tick+48
        change(h,'idle')
      }
      return
    }
    const empowered = move === 'light' && this.basin && readyJ(h, this.basin.teams[h.side], this.tick)
    if (!empowered && (!this.basin || move === 'rush' || (move === 'bash' && (!h.kind || TYPES[h.kind].attack==='melee')) || (!h.back && h.weapon !== 'bow')))
      this.emit(move, h.side, h, h.dir, move === 'bash'
        ? BASH_STYLES.indexOf(!h.back && this.basin?.teams[h.side].bashStyle || 'standard')
        : h.chain)
    if (this.basin) {
      // Enemy hearths resolve their own contacts before the ordinary skirmish.
      const pass=this.basin.journey?.pass
      if(pass?.charged&&!h.side&&h.slot<0&&(move==='light'||move==='heavy')&&
        this.basin.fight.warn('slam',0,h,h,168,.18,92))pass.charged=false
      const impact = !h.side && !h.back && this.basin.journey?.opening
        ? strikePower(h, move, this.basin.teams[0], this.tick, true)
        : power
      this.basin.interactStrike(h, move, impact, move === 'light' && this.mem[h.side].automatic)
      if (move === 'rush' && h.act === 'rush') this.dashRush(h)
      return
    }
    for (const u of this.army.troops[other]) {
      if (!u.hp || !hits(h, h.dir, u, move)) continue
      u.hp = Math.max(0, u.hp - power)
      u.hurt = 0.13
      if (!u.hp) {
        this.fallen(u)
        h.kills++
      } else {
        const angle = facing(h, u)
        u.x += Math.cos(angle) * blade.push * 0.55
        u.y += Math.sin(angle) * blade.push * 0.55
        u.stun = move === 'bash' ? 0.6 : 0.14
      }
    }
    const target = this.heroes[other]
    // Slash through ordinary ranks in one strike. Against commander armor,
    // use a heavy cut, rush, or a well-timed counter to win the damage race.
    const vsHero = move === 'light' && !h.back && !target.back ? LIGHT_VS_ARMOR : power
    if (hits(h, h.dir, target, move)) this.hitHero(target, h, vsHero, blade.push, move)
    if (this.size && hits(h, h.dir, CAMPS[other], move, CAMP_RADIUS)) {
      this.campHit(other, power, h)
    }
    if (move === 'rush' && h.act === 'rush') this.dashRush(h)
  }

  private dashRush(h: Fighter) {
    for (let i = 0; i < SKILLS.rushSteps; i++) {
      h.x += Math.cos(h.dir) * SKILLS.rushStep
      h.y += Math.sin(h.dir) * SKILLS.rushStep
      this.constrain(h)
    }
  }

  private constrain(h: Fighter) {
    const edge = bounds(!this.size)
    h.x = clamp(h.x, edge.x, edge.right)
    h.y = clamp(h.y, edge.y, edge.bottom)
    if (this.basin) {
      this.basin.constrain(h, h.side)
      for (const side of SIDES) {
        const major = this.army.troops[side][this.basin.teams[side].major]
        if (!major?.hp || TYPES[major.kind].air || dist2(h, major) >= 34 ** 2) continue
        const a = facing(major, h)
        // A large ally can squeeze a commander against the wall. Resolve
        // the displacement in short steps so the nearest face never flips.
        const dx = major.x + Math.cos(a) * 34 - h.x
        const dy = major.y + Math.sin(a) * 34 - h.y
        const steps = Math.ceil(Math.hypot(dx, dy) / 7)
        for (let i=0;i<steps;i++){
          h.x = clamp(h.x+dx/steps,edge.x,edge.right)
          h.y = clamp(h.y+dy/steps,edge.y,edge.bottom)
          this.basin.constrain(h,h.side)
        }
      }
    }
    if (this.size)
      for (const side of SIDES) {
        if (!hasCamp(this.basin, side)) continue
        const c = CAMPS[side]
        if (dist2(h, c) < (CAMP_RADIUS + 7) ** 2) {
          const angle = facing(c, h)
          h.x = c.x + Math.cos(angle) * (CAMP_RADIUS + 7)
          h.y = c.y + Math.sin(angle) * (CAMP_RADIUS + 7)
        }
      }
  }

  // Aim assistance selects only an in-range target in the forward arc. A valid
  // target stays selected until the player turns away or the target leaves.
  private autoAim(h: Fighter, angle: number, keyboard: boolean): number | null {
    const other = foe(h.side)
    const m = this.mem[h.side]
    let best = Infinity,
      chosen = -1,
      result: number | null = null
    const shape = attackShape(h, 'light')
    const crown = !h.back && this.basin?.teams[h.side].crown
    const consider = (v: Vec, id: number, radius = 0) => {
      const obstacle='site' in v?v as import('./content').Structure:undefined
      if(obstacle)v=contact(obstacle,h)
      const line = shape.lane > 0
      if (line && Math.cos(angle - facing(h, v)) < 0.55) return
      const heading = keyboard && line ? facing(h, v) : angle
      const blade = crown && !obstacle && id !== 1002 && dist2(h, v) < BLADE_REACH ** 2 &&
        Math.cos(angle - facing(h, v)) > (keyboard ? .5 : .995)
      if ((!blade && !inShape(h, heading, v, shape, radius)) || this.basin?.fight.blocked(h,v,h.side,obstacle)) return
      if (line && hasCamp(this.basin, other) && screenedByCamp(h, v, heading, shape)) return
      const d = id === m.target ? -1 : dist2(h, v)
      if (d < best) {
        best = d
        chosen = id
        result = facing(h, v)
        if(this.basin)h.guide={x:v.x,y:v.y,target:true,radius:0}
      }
    }
    if (this.basin) {
      const rival = enemyKingdom(this.basin, h)
      if (rival !== undefined) {
        const enemy = this.captain(rival)
        if (enemy.hp) consider(enemy, 1003)
        for(const v of this.basin.frontier?.view.folk??[])
          if(v.posted&&v.hp&&this.basin.realms?.owner(this.basin.frontier!.towns[v.home])===rival)
            consider(v,30000+v.id,4)
        for (const u of this.army.troops[0])
          if (u.captain === rival && u.hp && !u.away && (crown || !TYPES[u.kind].air || shape.lane || u.retiring > 0))
            consider(u, 4000 + u.slot)
      }
      for (const m of this.basin.creatures) if (m.hp) consider(m, 10000 + m.id, 6)
      for (const m of cityHostiles(this.basin,h.side,this.ownerOf(h))) consider(m,10000+m.id,6)
      for (const m of enemySummons(this.basin,h.side,this.seatId)) if (m.hp) consider(m, 20000 + m.id, 6)
      for (const [i, b] of this.basin.buildings.entries())
        if (b.hp && (b.owner === other || rivalBuilding(this.basin, b, rival)))
          consider(b, 2000 + i, b.span===undefined?buildingRadius(b.kind):WALL_FACE)
    }
    if (this.heroes[other].hp > 0) consider(this.heroes[other], 1001)
    for (const u of this.army.troops[other])
      if (u.hp && (crown || !TYPES[u.kind].air || shape.lane || u.retiring > 0)) consider(u, u.slot)
    if (this.exposed[other]) consider(CAMPS[other], 1002, CAMP_RADIUS)
    if(chosen===-1)h.guide=undefined
    m.target = chosen
    return result
  }

  private control(h: Fighter, cmd: Input) {
    const m = this.mem[h.side]
    const click=this.seats[h.side].click
    cmd.press |= this.seats[h.side].buttons()
    const { dx, dy, press, held } = cmd
    const move = dx !== 0 || dy !== 0
    const angle = cmd.aim ?? (move ? Math.atan2(dy, dx) : h.dir)
    const seat = this.seats[h.side]
    for (const action of seat.queue) {
      const dead = !h.hp && !(action.order || action.pin || action.dispatch || action.awaken || action.lineage)
      const failure = action.rejection ?? (dead ? 'expiredOrder' : undefined)
      if (!failure) {
        const attacking = !!(m.attack || press & (Button.attack | Button.bash | Button.rush) || held & Button.attack)
        if (!h.side && this.partner) this.acting(() => this.basin!.command(h,action,action.aim??angle,attacking))
        else this.basin?.command(h,action,action.aim??angle,attacking)
        if (action.order && this.size) this.commandArmy(h,action.order)
      }
      if (action.ticket) seat.confirm(action.ticket, this.tick,
        failure ?? this.basin?.reply[h.side] ?? 'ok')
    }
    seat.queue.length = 0
    advanceTimers(h,this.tick)
    if (h.act === 'dead') return
    const body = h.kind && this.basin ? this.army.troops[h.side][h.slot] : undefined
    let committed=false
    if(!body && (!cmd.auto || h.act!=='light' || !isWinding(h)))h.guide=undefined
    if(body){
      // Controlled slots have zero army HP and do not advance in maneuver().
      // Advance the original readiness once, even while guarding or rolling.
      body.wait = elapse(body.wait)
      body.hurt = elapse(body.hurt)
      body.swing = elapse(body.swing)
      body.stun = elapse(body.stun)
      body.retiring = elapse(body.retiring)
      h.reload=body.wait
      h.stun=body.stun||undefined
      if(m.errorUntil<=this.tick)h.failure=undefined
      committed = this.basin!.fight.locked(h) || body.stun>0
      if(!committed && (h.act==='idle'||h.act==='block'||h.act==='light'&&isWinding(h))) {
        const auto=h.act==='light'?m.automatic:cmd.auto&&!(held&Button.attack || press&Button.attack)
        if(h.act==='light' && !auto && cmd.ground) m.aimed=cmd.ground
        h.guide=bodyGuide(this.basin!,h,h.act==='light'?h.dir:angle,
          h.act==='light'?m.aimed:click?.ground??cmd.ground,auto)
      } else h.guide=undefined
    }
    advanceRecovery(h,m)
    if (press & Button.horn && !h.horn && !h.back && this.size && (!this.basin || this.basin.horn(h))) {
      h.horn = cooldown('horn',h)
      h.buff = SKILLS.hornDuration
      if (!h.side && !this.kingdoms && this.partner?.hp) this.partner.buff = h.buff
      const herd = this.basin?.frontier?.horde
      if (herd?.drummer === h && herd.view.charge) this.signal(h, 'drum')
      else this.emit('horn', h.side, h)
    }
    if(!h.side && this.basin?.journey?.harvesters.control(h,cmd)){
      m.attack=m.defense=m.knockX=m.knockY=0
      return
    }
    const city=this.basin?.journey?.citadel
    if(!h.side && h.hp && !h.back && h.slot<0 && city &&
      city.control(h,cmd)){
      m.attack=m.defense=m.knockX=m.knockY=0
      return
    }
    if (!h.side && this.basin?.journey?.dragon.mounted && h.hp && !h.back && h.slot<0) {
      m.attack=m.defense=m.knockX=m.knockY=0
      this.basin.journey.roost.rider.control(h,cmd)
      return
    }
    if (!m.regen && h.act !== 'block') h.stamina = Math.min(maxStamina(h), h.stamina + STAMINA.regen * STEP)
    if (this.size && h.hp > 0 && h.hp < maxHealth(h) && !h.back && m.sinceHit > 5) {
      if (!h.side && this.basin?.journey?.opening) recoverOnRoad(this.basin, h)
      else h.hp = Math.min(maxHealth(h), h.hp + 17 * STEP)
    }

    const team = this.basin?.teams[h.side]
    controlActions(h,m,cmd,{
      tick:this.tick, soloGrowth:this.soloGrowth, team, committed, click,
      body:body ? aimed => bodyGuide(this.basin!,h,h.dir,aimed,false) : undefined,
      spend:cost => this.spend(h,cost),
      dash:tier => {
        if(!h.side)this.basin?.journey?.gods.dash()
        this.emit('dash',h.side,h,h.dir,tier)
      },
      autoAim:(heading,keyboard) => this.autoAim(h,heading,keyboard),
    })
    // Starting a hostile action also counts if guarding later cancels it.
    if (team && !h.back && !h.time && (h.act === 'windup' || isStrike(h.act)))
      team.styleAt = this.tick + SKILLS.styleRest * 60
    if (h.act === 'dash') {
      const bearing=h.kind==='tank'?m.dashHeading:h.dir
      const travel = dashTravel(h.time)
      const steps=this.basin?Math.ceil(travel/10):1
      for(let i=0;i<steps;i++){
        h.x+=Math.cos(bearing)*travel/steps
        h.y+=Math.sin(bearing)*travel/steps
        this.basin?.constrain(h,h.side)
      }
    } else if (!committed) {
      const magnitude = Math.hypot(dx, dy), terrain = this.basin ? travelFactor(h) : 1
      let pace = controlledSpeed(h)
      if (this.basin?.journey && !h.side && !h.back && h.slot < 0 && marching(magnitude))
        pace = fieldMarch(this.basin, h, magnitude, pace, terrain)
      const step = (pace * movementFactor(h) * STEP * terrain) / Math.max(1, magnitude)
      const mx=dx*step+m.knockX*.27,my=dy*step+m.knockY*.27
      const push=this.basin?Math.max(1,Math.ceil(Math.hypot(mx,my)/10)):1
      for(let i=0;i<push;i++){
        h.x+=mx/push; h.y+=my/push
        if(i+1<push)this.basin?.constrain(h,h.side)
      }
      const avoid = (u: Vec, distance: number) => {
        const q = dist2(u, h)
        if (q >= distance * distance || !q) return
        const pressure = (distance / Math.sqrt(q) - 1) * 0.48
        h.x += (h.x - u.x) * pressure
        h.y += (h.y - u.y) * pressure
        if(this.basin?.navigation.active)this.basin.constrain(h,h.side)
      }
      const enemy = foe(h.side)
      for (const u of this.army.troops[enemy]) if (u.hp) avoid(u, 15)
      if (this.heroes[enemy].hp > 0 && this.heroes[enemy].act !== 'dash') avoid(this.heroes[enemy], 20)
    }
    m.knockX *= 0.73
    m.knockY *= 0.73
    this.constrain(h)
    h.time += STEP
  }


  private takeover(h: Fighter) {
    const s = h.side
    const initial = !h.back
    this.basin?.fight.stop(h)
    h.stun=h.reload=h.guide=h.failure=h.echoUntil=undefined
    h.life++
    this.clearHeld(s)
    if (initial) {
      if (this.basin) expireJ(this.basin.teams[s], Infinity)
      h.downs++
      // A captain may move to a follower, a bell or camp in this same tick.
      // Losing a borrowed body must not replace the captain's own marker.
      if (!this.solo || !s) h.lastDeath = { x: h.x, y: h.y }
      h.back = this.basin?.kingsford ? FORD_RETURN : RETURN_TIME
      this.emit('defeat', s, h)
      // The sovereign's own life returns through a bell. Never possess a
      // soldier or let the ordinary return timer replace this new body.
      if (!s && this.basin?.journey?.unliving.crown.rebirth(h)) {
        h.back = 0
        this.mem[s] = memory()
        change(h, 'idle')
        this.constrain(h)
        this.emit('return', s, h)
        return
      }
      if (this.basin?.wandering(s) || (!s && this.partner)) {
        // Companions keep fighting as themselves. The adventurer regains
        // consciousness nearby instead of borrowing a soldier's body.
        h.back = 2.5
        h.moving = false
        change(h, 'dead')
        return
      }
    } else if (h.slot >= 0) {
      const dead = this.army.troops[s][h.slot]
      dead.x = h.x
      dead.y = h.y
      dead.rest = REPLACEMENT_DELAY
      this.basin?.lost(dead)
      this.emit('fall', s, h)
    }
    this.findBody(h)
  }

  private findBody(h: Fighter) {
    const s = h.side
    const enemy = this.heroes[foe(s)]
    const unit = this.army.closest(s, h, Infinity, true)
    if (!unit) {
      // No free bodies. Watch the home camp and keep the original clock.
      // A normal wave may provide another soldier before the timer expires.
      h.slot = -1
      h.kind = h.weapon = undefined
      h.x = CAMPS[s].x
      h.y = CAMPS[s].y
      h.moving = false
      h.stamina = 0
      h.hurt = 0
      change(h, 'dead')
      return
    }
    if (this.army.chops[s]?.slot === unit.slot) this.army.chops[s] = null
    h.parry=0
    h.slot = unit.slot
    this.basin?.land.releaseSoldier(unit)
    this.basin?.recovery.release(unit)
    this.basin?.fight.inherit(unit,h)
    if (this.basin) {
      h.kind = unit.kind
      h.reload=Math.max(0,unit.wait)
      h.stun=unit.stun>0?unit.stun:undefined
      const t=this.basin.teams[s]
      if(t.major===unit.slot)t.majorState.mode='control'
      h.weapon = undefined
    }
    h.x = unit.x
    h.y = unit.y
    h.hp = unit.hp
    h.dir = this.basin ? unit.dir : facing(h, enemy)
    h.stamina = 100
    h.invuln = 0.5
    h.hurt = 0
    change(h, 'idle')
    unit.hp = 0
    this.mem[s] = memory()
  }

  resetLife(h: Fighter) {
    h.life++
    this.clearHeld(h.side)
    this.mem[h.side] = memory()
  }

  private returnHero(h: Fighter) {
    const side = h.side
    const adventure = !side && this.basin?.journey && !this.basin.kingsford
    const landing = adventure ? adventureReturn(this.basin!, h) : undefined
    if (adventure && !landing) {
      // Keep the borrowed body intact until a landing is actually available.
      h.back = 0.5
      return
    }
    this.basin?.fight.stop(h)
    h.stun=h.reload=h.guide=h.failure=h.echoUntil=undefined
    this.resetLife(h)
    // Return the possessed body to its own squad without creating an extra soldier.
    const unit = this.army.troops[side][h.slot]
    if (unit) {
      unit.x = h.x
      unit.y = h.y
      unit.dir = h.dir
      unit.returnedUntil=unit.wait>0?this.tick+Math.ceil(unit.wait*60):undefined
      unit.moving=h.moving
      unit.vx=unit.vy=0
      unit.hp = h.hp
      unit.rest = h.hp > 0 ? 0 : REPLACEMENT_DELAY
      if (!h.hp) this.basin?.lost(unit)
    }
    h.slot = -1
    if (this.basin) {
      const t=this.basin.teams[side]
      if(unit&&t.major===unit.slot)t.majorState.mode='advance'
      h.kind = undefined
      h.weapon = this.basin.teams[side].plan.weapon
    }
    const enemies = this.army.troops[foe(side)]
    const opp = this.heroes[foe(side)]
    const safe = (p: Vec) => this.basin ? this.basin.supply.clear(side,p) : dist2(p, opp) > 220 ** 2 && !enemies.some((u) => u.hp && dist2(p, u) < 115 ** 2)
    const home = CAMPS[side]
    const forward = this.basin ? homeSign(side) : sign(side)
    const candidates: Vec[] = [
      ...(unit ? [{ x: h.x - forward * 180, y: h.y }] : []),
      { x: home.x + forward * 150, y: home.y },
      { x: home.x, y: home.y - 175 },
      { x: home.x, y: home.y + 175 },
    ]
    const wandering = this.basin?.wandering(side)
    const where =
      landing ??
      this.basin?.kingsford?.returnPoint(side) ??
      this.basin?.returnPoint(side) ??
      candidates.find((p) => forward * (p.x - MID.x) < 120 && safe(p)) ??
      candidates.at(-1)!
    h.x = where.x
    h.y = where.y
    h.invuln = wandering ? 3 : 1.2
    h.hp = wandering && this.basin?.journey?.opening ? fieldHealth(h) : maxHealth(h)
    h.parry = 0
    h.stamina = maxStamina(h)
    h.hurt = 0
    change(h, 'idle')
    this.constrain(h)
    this.emit('return', side, h)
  }

  private bot() {
    if(this.basin?.kingsford)return this.input(1,marshal(this.basin))
    const h = this.heroes[1],
      player = this.nearestHero(0, h)
    const cmd = neutral()
    if (!h.hp) {
      // A party already in the field keeps marching while its commander
      // respawns. Supply loss and retreat still apply during this window.
      const empire = this.basin?.practice.empire
      if (empire && this.tick % 24 === 1) {
        empire.observe()
        cmd.dispatch = empire.order()
      }
      this.input(1, cmd)
      return
    }
    const camp = CAMPS[0]
    const victim = this.army.closest(0, h, 145)
    const destination = this.basin?.botOrder(cmd) ?? camp
    const obstacle = this.basin?.buildings.find(
      (b) => b.hp && b.owner === 0 && dist2(contact(b, h), h) < 124 ** 2,
    )
    const neutralEnemy = this.basin?.creatures.find((m) => m.hp && dist2(m, h) < 132 ** 2)
    const path = this.basin && waypoint(h, destination, this.basin.freeze, this.basin.journey?.walking?.breaches)
    const route =
      this.basin && path ? aroundAllies(h, this.basin.navigation.walk(h, path, 1, destination), this.basin, 1) : camp
    const blockade = this.basin && isBlockade(this.basin) && this.basin.practice.state==='defend'
    if(blockade && this.basin && !h.back){
      const danger=this.basin.zones.find(z=>giantSlam(this.basin!,z) && dist2(h,{x:z.tx,y:z.ty})<(z.radius+28)**2)
      if(danger) {
        const retreat=facing({x:danger.tx,y:danger.ty},h)
        cmd.dx=Math.cos(retreat)
        cmd.dy=Math.sin(retreat)
        cmd.aim=retreat
        if(!h.dash && danger.left<.64 && h.stamina>=30)cmd.press|=Button.dash
        this.input(1,cmd)
        return
      }
    }
    const titan=blockade && this.basin?.creatures.find(m=>m.hp && m.kind==='colossus' && dist2(m,h)<226**2)
    const target = this.basin?.botReturning
      ? route
      : titan || (blockade && 'kind' in destination && destination.kind==='colossus') ? titan || route
      : (player.hp && dist2(h, player) < 265 ** 2) || !this.size
        ? player
        : (victim ?? neutralEnemy ?? (obstacle ? contact(obstacle, h) : route))
    if (this.basin?.botReturning) {
      cmd.aim = facing(h, route)
      cmd.dx = Math.cos(cmd.aim) * this.basin.practice.pace
      cmd.dy = Math.sin(cmd.aim) * this.basin.practice.pace
      if (victim && !h.dash && h.stamina >= 30) cmd.press |= Button.dash
      this.input(1, cmd)
      return
    }
    if (this.basin) cmd.auto = true
    const angle = facing(h, target)
    const d = Math.sqrt(dist2(h, target))
    const walking = this.basin && target === route
    const speed = walking ? this.basin!.practice.pace : 1
    const team = this.basin?.teams[1]
    const learned = !h.back && team?.bashStyle && !h.bash && (target === victim || target === player)
    const reach = learned ? attackShape(h, 'bash', team.bashStyle).reach : 0
    let stopAt = learned ? Math.min(51, reach - 3) : 51
    if (target === camp) stopAt = 95
    else if (walking) stopAt = route === destination ? 28 : 4
    const move = d > stopAt ? speed : d < 36 && !walking ? -0.5 : 0
    const strafe = d < 125 && !walking ? Math.sin(this.tick / 35) * 0.41 : 0
    cmd.dx = Math.cos(angle) * move - Math.sin(angle) * strafe
    cmd.dy = Math.sin(angle) * move + Math.cos(angle) * strafe
    cmd.aim = angle
    if (this.botHold > 0) {
      this.botHold--
      cmd.held |= Button.attack
    }
    if (this.botGuard > 0) {
      this.botGuard--
      cmd.held |= Button.block
    }
    if (!h.horn && this.size && d < 240) cmd.press |= Button.horn
    // With Auto, control may start the next J on the very tick recovery
    // ends. Reserve that legal opening for Q instead of waiting for idle.
    const rested = h.act === 'light' && h.time >= MOVES.light.wind + recovery(h, 'light', team)
    if (
      learned &&
      d < reach &&
      (h.act === 'idle' || rested) &&
      !this.botGuard &&
      !this.botHold &&
      this.tick >= this.botNext
    ) {
      cmd.press |= Button.bash
      this.botNext = this.tick + 29
    } else if (h.act === 'idle' && !this.botGuard && this.tick >= this.botNext) {
      if (!walking && d > 95 && d < 204 && !h.rush && !h.back) {
        cmd.press |= Button.rush
        this.botNext = this.tick + 82
      } else if ((!walking || destination === camp) && d < (target === camp ? 120 : 78)) {
        const turn = this.botStep++ % 7
        if (
          turn === 3 &&
          !h.bash &&
          target === player &&
          d < attackShape(h, 'bash', team?.bashStyle).reach
        ) {
          cmd.press |= Button.bash
          this.botNext = this.tick + 29
        } else if ((turn === 2 || turn === 6) && target === player) {
          this.botGuard = turn === 2 ? 24 : 36
          cmd.press |= Button.block
          cmd.held |= Button.block
          this.botNext = this.tick + this.botGuard + 9
        } else {
          cmd.press |= Button.attack
          if (turn === 0 || turn === 4) {
            cmd.held |= Button.attack
            this.botHold = 23
            this.botNext = this.tick + 95
          } else this.botNext = this.tick + 33
        }
      }
    }
    if (team && walking && !mutation(cmd) && !cmd.press && !cmd.held && this.tick % 60 === 0) {
      if (!team.bashStyle && !styleBlock(h, team, this.tick))
        cmd.style = { life: h.life, style: h.weapon === 'bow' || h.weapon === 'spear' ? 'thrust' : 'sweep' }
    }
    this.input(1, cmd)
  }

  private stepControls(s: Side) {
    if(!s&&this.heroes[0].away)return
    const cmd = this.inputs[s]
    this.control(this.heroes[s], cmd)
    cmd.press = 0
    cmd.order = undefined
    cmd.edit = cmd.editSerial = undefined
    cmd.pin = cmd.interact = undefined
    cmd.expect = cmd.project = undefined
    cmd.discover = undefined
    cmd.lineage = cmd.awaken = cmd.invoke = undefined
    cmd.style = undefined
    cmd.works = cmd.dispatch = undefined
    cmd.recallAll = undefined
  }

  private stepStrike(s: Side) {
    const h = this.heroes[s]
    if(h.away)return
    if (h.act === 'dash' && h.time >= SKILLS.dodgeTime && h.time - STEP < SKILLS.dodgeTime) {
      this.basin?.fight.dashSlash(h)
      if (!s) this.basin?.journey?.treasures.dodge()
    }
    if (!isStrike(h.act)) return
    const wind = h.wind ?? MOVES[h.act].wind
    if (h.time + 1e-8 >= wind && h.time - STEP + 1e-8 < wind) this.strike(h, h.act)
  }

  private stepLife(s: Side) {
    const h = this.heroes[s]
    if(h.away)return false
    if (!this.size) {
      if (!h.hp) {
        change(h, 'dead')
        this.emit('defeat', s, h)
      }
      return false
    }
    if (h.back && !(h.back = elapse(h.back))) {
      this.returnHero(h)
      return true
    }
    if (h.hp > 0) {
      if (!h.back && h.lastDeath && dist2(h, h.lastDeath) <= 60 ** 2) delete h.lastDeath
      return false
    }
    if (h.act === 'dead') {
      if ((!s && this.partner) || this.basin?.wandering(s)) return false
      const living = this.basin ? this.basin.onGround(s) : this.army.count(h)
      if (!living) return false
    }
    this.takeover(h)
    return true
  }

  advance(solo = this.solo) {
    if (this.outcome !== null) return
    const pass=this.basin?.journey?.pass
    if(!this.partner&&(pass?.expedition||pass?.panel)){
      advancePass(this.basin!,pass)
      diagnostics.get(this)?.step()
      return
    }
    if(pass?.road){
      if(this.tick%vigilInterval===0)advanceVigil(this.basin!,pass)
      advanceRoad(this.basin!,pass.road)
    }
    const otherRoad=this.basin?.realms?.otherRoad
    if(otherRoad)this.withPartner(()=>{
      if(this.tick%vigilInterval===0)advanceVigil(this.basin!,this.basin!.journey!.pass!)
      advanceRoad(this.basin!,otherRoad)
    })
    this.solo = solo
    this.tick++
    if(this.partner)updateDecision(this.basin!)
    if(this.partner&&(this.heroes[0].away||this.partner.away))advancePasses(this.basin!)
    this.feed.expire(this.tick)
    if (this.basin) for (const t of this.basin.teams) expireJ(t, this.tick)
    if (solo && this.basin?.journey?.peaceAt===undefined && !this.basin?.gauntlet && !this.basin?.onslaught) this.bot()
    // A contested discovery can be claimed only once. Resolve equal-tick
    // attempts using a shared rotating initiative rather than host order.
    const contested = this.basin && this.seats[0].queue.some(x=>x.discover || x.interact) && this.seats[1].queue.some(x=>x.discover || x.interact)
    const redFirst=contested && (this.tick + this.round + this.basin!.first)%2
    for (const s of redFirst ? [1,0] as const : SIDES) this.stepControls(s)
    if (this.partner) this.withPartner(() => {
      expireJ(this.basin!.teams[0], this.tick)
      this.acting(() => this.stepControls(0))
    })
    // Resolve shield bashes ahead of a simultaneous windup finishing.
    const bash0 = this.heroes[0].act === 'bash' || this.partner?.act === 'bash',
      bash1 = this.heroes[1].act === 'bash'
    const first: Side =
      this.basin && bash0 === bash1
        ? (this.tick + this.round) % 2
          ? this.basin.first
          : foe(this.basin.first)
        : bash1
          ? 1
          : 0
    for (const s of [first, foe(first)]) {
      if (!s && this.partner) {
        this.asCaptain(0, () => this.stepStrike(0))
        this.asCaptain(1, () => this.stepStrike(0))
      } else this.stepStrike(s)
    }
    if (this.tick % 2 === 0) this.army.update(this)
    let switched = 0
    for (const s of SIDES) if (this.stepLife(s)) switched |= 1 << s
    if (this.partner && this.withPartner(() => this.stepLife(0))) switched |= 1
    if (switched) this.army.updateCamps(this)
    if(this.basin?.kingsford){
      this.basin.kingsford.settle()
      return
    }
    if(this.tick%2)this.basin?.land.safety.sampleHeroes()
    const a = this.size ? this.camps[0] : this.heroes[0].hp
    const b = this.size ? this.camps[1] : this.heroes[1].hp
    if (a && !b && this.soloGrowth && this.basin?.journey?.opening) {
      if(this.basin.journey.peaceAt===undefined)settleVictory(this.basin,this.conqueror)
    } else if (!a || !b || (!this.soloGrowth && this.tick >= 60 * duration(this.size))) {
      this.outcome = a === b ? 'draw' : a > b ? 0 : 1
      if (this.basin) for (const s of SIDES) {
        // Maneuvers on the final tick can destroy production after income.
        this.basin.supply.refresh(s)
        this.basin.captain(s)
      }
    }
    if (this.basin?.muster) {
      let admissions = 0
      for (const s of SIDES) {
        if (!s && this.kingdoms) continue
        const added = this.basin.muster.settle(s)
        admissions += added
        const h = this.heroes[s]
        if (added && h.back && !h.hp && h.slot === -1 && (s || !this.partner)) {
          // A defeat and an arrival may coincide. Change the command life
          // just once on that tick, preserving the original return clock.
          if (switched & (1 << s)) this.findBody(h)
          else this.takeover(h)
        }
        if (added || (switched & (1 << s))) this.basin.expeditions.preview(s)
      }
      if (admissions || switched) this.army.refreshRoster(this.basin)
      if (admissions || this.tick % 2) this.army.updateCamps(this)
    }
    if (this.basin) for (const s of SIDES) {
      // Keep squad previews consistent with losses, transfers and waves on
      // this very step, including a terminal step between flag samples.
      this.basin.teams[s].ground = this.basin.onGround(s)
      const wandering = this.basin.wandering(s)
      // The guest can already own working posts while the host is wandering.
      if (!wandering || (s === 0 && this.basin.realms)) this.basin.disruption.settle(s)
      if (!wandering && !this.army.reserves[s]) this.basin.record[s].empty ??= this.tick
    }
    diagnostics.get(this)?.step()
  }

  friendlyLives(){
    return this.army.troops[0].map(u=>this.basin?.realms&&!this.basin.realms.mine(u)?0:u.serial)
  }
  summary(): Summary {
    const count = (s: Side) => this.army.count(this.heroes[s])
    return {
      protocol: PROTOCOL,
      ack: this.seats[0].ack,
      basin: this.basin?.snapshot(),
      ...(this.soloGrowth&&this.basin?.journey?{friendlyLives:this.friendlyLives()}:{}),
      round: this.round,
      tick: this.tick,
      size: this.size,
      heroes: this.partner ? [...this.heroes] : this.heroes,
      partner: this.partner,
      growth: this.growth || undefined,
      camps: this.camps,
      exposed: this.exposed,
      chops: this.army.chops,
      outcome: this.outcome,
      fx: this.fx.splice(0),
      ...(this.contacts.length ? {contacts:this.contacts.splice(0)} : {}),
      releases: this.releases,
      count: [count(0), count(1)],
      reserves: this.army.reserves,
      wave: this.army.wave,
    }
  }
}
