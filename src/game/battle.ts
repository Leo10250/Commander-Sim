import { Inbox, mutation, PROTOCOL, WINDOW, type Packet } from './delivery'
import { aggressor } from './discoveries'
import { armoring, cooldown, recovery, SKILLS } from './skillRules'
import { Basin } from './basin'
import { TYPES, duration, type Scenario } from './content'
import { attackShape, inShape } from './weapons'
import { contact, WALL_FACE } from './rampart'
import { aroundAllies, buildingRadius, waypoint } from './map'
import { Army, type Infantry } from './army'
import {
  AXE,
  Button,
  CAMPS,
  CAMP_HP,
  CAMP_RADIUS,
  CHARGE_TIME,
  DASH,
  HERO_HP,
  MID,
  MOVES,
  LIGHT_VS_ARMOR,
  PARRY,
  REPLACEMENT_DELAY,
  RETURN_TIME,
  RUN_SPEED,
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
  type Action,
  type Army as ArmySize,
  type Effect,
  type Fighter,
  type FxKind,
  type Input,
  type Outcome,
  type Pair,
  type Side,
  type Strike,
  type Summary,
  type Vec,
} from './model'

function spawn(s: Side, duel: boolean): Fighter {
  return {
    x: MID.x - sign(s) * (duel ? 160 : 310),
    y: MID.y,
    side: s,
    life: 0,
    hp: HERO_HP,
    stamina: 100,
    act: 'idle',
    time: 0,
    dir: Math.PI * s,
    moving: false,
    dash: 0,
    bash: 0,
    rush: 0,
    horn: 0,
    buff: 0,
    parry:0,
    invuln: 0,
    back: 0,
    slot: -1,
    order: 'charge',
    kills: 0,
    downs: 0,
    hurt: 0,
    chain: 0,
    post: null,
    orderTick: 0,
  }
}

function memory() {
  return {
    regen: 0,
    infantryGrace: 0,
    buffer: 0,
    defense: 0,
    guardLock: 0,
    blockSpent: 0,
    blockWindow: 0,
    combo: 0,
    target: -1,
    knockX: 0,
    knockY: 0,
    sinceHit: 0,
    dashHeading: 0,
    attack: 0,
    attackBuffer: 0,
  }
}
function change(h: Fighter, act: Action) {
  h.act = act
  h.time = 0
}
function elapse(value: number) {
  return value <= STEP + 1e-8 ? 0 : value - STEP
}
const dashTime = SKILLS.dodgeTime
const dashProgress = (t: number) => 1 - (1 - Math.min(1, Math.max(t / dashTime, 0))) ** 2

export class Battle {
  readonly basin?: Basin
  readonly heroes: Pair<Fighter>
  readonly army: Army
  readonly inputs: Pair<Input> = [neutral(), neutral()]
  readonly seats: Pair<Inbox> = [new Inbox(), new Inbox()]
  readonly camps: Pair<number> = [CAMP_HP, CAMP_HP]
  readonly exposed: Pair<boolean> = [false, false]
  readonly fx: Effect[] = []
  readonly size: ArmySize
  readonly round: number
  tick = 0
  outcome: Outcome = null
  private mem = [memory(), memory()]
  private botNext = 0
  private botStep = 0
  private botHold = 0
  private botGuard = 0

  constructor(size: ArmySize, round = 1, scenario?: Scenario) {
    this.size = size
    this.round = round
    this.army = new Army(size, !!scenario && !!size)
    this.heroes = [spawn(0, !size), spawn(1, !size)]
    if (scenario && size) this.basin = new Basin(this, scenario)
  }

  input(side: Side, cmd: Input) {
    const previous = this.inputs[side]
    // Several guest command edges can arrive in the same worker tick.
    // Keep the newest analog state but deliver each discrete order once.
    const queue = this.seats[side].queue
    if (queue.length < WINDOW && mutation(cmd)) queue.push({ ...cmd })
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
    this.seats[side].buttons()
    this.inputs[side] = neutral()
    const m = this.mem[side]
    m.attack = m.attackBuffer = m.defense = m.buffer = 0
    const hero = this.heroes[side]
    if (hero.act === 'windup') change(hero, 'idle')
  }
  release(side: Side) {
    this.clearHeld(side)
    this.seats[side].release()
  }

  emit(kind: FxKind, side: Side, at: Vec, dir = 0, amount = 0) {
    if ((kind === 'fall' && this.fx.length >= 12) || this.fx.length >= 60) return
    this.fx.push({ kind, side, x: Math.round(at.x), y: Math.round(at.y), dir, amount })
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

  private interrupt(h: Fighter) {
    if (h.act === 'dead') return
    change(h, 'stagger')
    h.parry = 0.25
  }

  hitHero(def: Fighter, from: Vec, damage: number, knock: number, strike?: Strike | 'chop' | 'special') {
    if (def.hp <= 0) return
    const m = this.mem[def.side]
    const attackSide = foe(def.side)
    if (def.invuln > 0) {
      if (strike && def.act === 'dash') this.emit('perfect', def.side, def)
      return
    }
    if (!strike && m.infantryGrace > 0) return
    const direction = facing(from, def)
    const frontal = Math.cos(def.dir - direction) < -0.05
    if (def.act === 'block' && frontal) {
      if (def.time < PARRY && def.parry === 0) {
        def.stamina = Math.min(100, def.stamina + STAMINA.parry)
        def.parry = SKILLS.parryLock
        def.invuln = SKILLS.counterGrace
        this.basin?.earn(def, 3, true)
        if (strike && strike !== 'chop' && strike !== 'special') this.interrupt(this.heroes[attackSide])
        else if ('formation' in from) (from as Infantry).stun = 0.65
        this.emit('parry', def.side, def, def.dir)
        return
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
        return
      }
      this.interrupt(def)
      this.emit('break', def.side, def)
    }
    if (!strike) m.infantryGrace = 0.23
    if (strike === 'bash' && def.act !== 'rush') {
      if (def.act === 'windup' || isWinding(def)) this.emit('interrupt', attackSide, def)
      this.interrupt(def)
    }
    if (this.basin && !def.back) {
      const t = this.basin.teams[def.side]
      const armor = armoring(t.plan.armor)
      damage = Math.round(
        damage * armor * (t.mastery >= 2 ? 0.91 : 1) * (this.basin.fight.ward(def.side, def) ? SKILLS.wardHero : 1),
      )
    }
    if(this.basin&&def.slot>=0&&damage>0)this.army.troops[def.side][def.slot].struckAt=this.tick
    def.hp = Math.max(0, def.hp - damage)
    if(!def.hp && def.slot>=0 && this.basin)
      this.army.troops[def.side][def.slot].defeatedBy = aggressor(from,def.side)
    m.sinceHit = 0
    m.knockX += Math.cos(direction) * knock
    m.knockY += Math.sin(direction) * knock
    def.hurt = 0.16
    this.emit('hit', def.side, def, direction, damage)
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

  campHit(side: Side, damage: number, from: Vec) {
    if (!this.exposed[side] || !this.camps[side]) return
    if (this.basin) {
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
    this.emit('fall', u.side, u, u.dir)
  }

  private strike(h: Fighter, move: Strike) {
    const other = foe(h.side)
    const blade = MOVES[move]
    const power = h.back ? (move === 'bash' ? 12 : 23) : blade.damage
    this.emit(move, h.side, h, h.dir, h.chain)
    if (this.basin) {
      this.basin.interactStrike(h, move, power)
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
      for (const c of CAMPS) {
        if (dist2(h, c) < (CAMP_RADIUS + 7) ** 2) {
          const angle = facing(c, h)
          h.x = c.x + Math.cos(angle) * (CAMP_RADIUS + 7)
          h.y = c.y + Math.sin(angle) * (CAMP_RADIUS + 7)
        }
      }
  }

  // Aim assistance selects only an in-range target in the forward arc. A valid
  // target stays selected until the player turns away or the target leaves.
  private autoAim(h: Fighter, angle: number): number | null {
    const other = foe(h.side)
    const m = this.mem[h.side]
    let best = Infinity,
      chosen = -1,
      result: number | null = null
    const shape = attackShape(h, 'light')
    const consider = (v: Vec, id: number, radius = 0) => {
      const obstacle='site' in v?v as import('./content').Structure:undefined
      if(obstacle)v=contact(obstacle,h)
      const line = shape.lane > 0
      if (line && Math.cos(angle - facing(h, v)) < 0.55) return
      if (!inShape(h, line ? facing(h, v) : angle, v, shape, radius) || this.basin?.fight.blocked(h,v,h.side,obstacle)) return
      const d = id === m.target ? -1 : dist2(h, v)
      if (d < best) {
        best = d
        chosen = id
        result = facing(h, v)
      }
    }
    if (this.basin) {
      for (const m of this.basin.creatures) if (m.hp) consider(m, 10000 + m.id, 6)
      for (const [i, b] of this.basin.buildings.entries())
        if (b.owner === other && b.hp) consider(b, 2000 + i, b.span===undefined?buildingRadius(b.kind):WALL_FACE)
    }
    if (this.heroes[other].hp > 0) consider(this.heroes[other], 1001)
    for (const u of this.army.troops[other])
      if (u.hp && (!TYPES[u.kind].air || shape.lane || u.retiring > 0)) consider(u, u.slot)
    if (this.exposed[other]) consider(CAMPS[other], 1002, CAMP_RADIUS)
    m.target = chosen
    return result
  }

  private control(h: Fighter, cmd: Input) {
    const m = this.mem[h.side]
    cmd.press |= this.seats[h.side].buttons()
    const { dx, dy, press, held } = cmd
    const move = dx !== 0 || dy !== 0
    const angle = cmd.aim ?? (move ? Math.atan2(dy, dx) : h.dir)
    const seat = this.seats[h.side]
    for (const action of seat.queue) {
      const dead = !h.hp && !(action.order || action.pin || action.dispatch)
      const failure = action.rejection ?? (dead ? 'expiredOrder' : undefined)
      if (!failure) {
        this.basin?.command(h,action,action.aim??angle)
        if (action.order && this.size) this.army.command(h,action.order,this.tick)
      }
      if (action.ticket) seat.confirm(action.ticket, this.tick,
        failure ?? this.basin?.reply[h.side] ?? 'ok')
    }
    seat.queue.length = 0
    h.hurt = elapse(h.hurt)
    h.invuln = elapse(h.invuln)
    h.dash = elapse(h.dash)
    h.rush = elapse(h.rush)
    h.bash = elapse(h.bash)
    h.horn = elapse(h.horn)
    h.buff = elapse(h.buff)
    if (h.act === 'dead') return
    m.infantryGrace = elapse(m.infantryGrace)
    h.parry = elapse(h.parry)
    m.guardLock = elapse(m.guardLock)
    m.combo = elapse(m.combo)
    m.blockWindow = elapse(m.blockWindow)
    if (!m.blockWindow) m.blockSpent = 0
    m.regen = elapse(m.regen)
    m.sinceHit += STEP
    if (!m.regen && h.act !== 'block') h.stamina = Math.min(100, h.stamina + STAMINA.regen * STEP)
    if (this.size && h.hp>0 && !h.back && m.sinceHit > 5) h.hp = Math.min(HERO_HP, h.hp + 17 * STEP)

    if (press & (Button.dash | Button.block)) {
      m.defense = press & Button.dash ? Button.dash : Button.block
      m.buffer = 0.15
      m.dashHeading = move ? Math.atan2(dy, dx) : angle
      m.attack = 0
    } else if (!(m.buffer = elapse(m.buffer))) m.defense = 0
    // One deliberate action can bridge the end of recovery. Never queue auto
    // strikes. A fresh defensive command discards a buffered attack.
    const action = press & (Button.attack | Button.bash | Button.rush)
    if (action && !m.defense) {
      m.attack = action
      m.attackBuffer = 0.14
    } else if (!(m.attackBuffer = elapse(m.attackBuffer))) m.attack = 0

    if (press & Button.horn && !h.horn && !h.back && this.size && (!this.basin || this.basin.horn(h))) {
      h.horn = cooldown('horn',h)
      h.buff = SKILLS.hornDuration
      this.emit('horn', h.side, h)
    }

    if (h.act === 'block' && h.time >= 0.13 && !(held & Button.block)) change(h, 'idle')
    const team = this.basin?.teams[h.side]
    if (isStrike(h.act) && h.time>=MOVES[h.act].wind+recovery(h,h.act,team)) change(h,'idle')
    if (h.act === 'stagger' && h.time >= 0.4) change(h, 'idle')
    if (h.act === 'dash' && h.time >= dashTime) change(h, 'idle')
    const cancel =
      h.act === 'windup' ||
      (h.act === 'light' && (isWinding(h) || (h.time >= 0.21 && (m.defense || held & Button.block))))
    if (h.act === 'idle' || h.act === 'block' || cancel) {
      h.dir = angle
      if (m.defense === Button.dash && !h.dash) {
        m.defense = 0
        if (this.spend(h, STAMINA.dash)) {
          h.dir = m.dashHeading
          h.dash = cooldown('dash',h,team)
          h.invuln = SKILLS.evade
          change(h, 'dash')
          this.emit('dash', h.side, h, h.dir)
        }
      } else if (m.attack & Button.bash && !h.bash) {
        m.attack = 0
        h.bash = cooldown('bash',h,team)
        change(h, 'bash')
      } else if (m.defense === Button.block || held & Button.block) {
        if (h.act !== 'block') change(h, 'block')
        m.defense = 0
      } else if (m.attack & Button.rush && !h.rush && !h.back) {
        m.attack = 0
        h.rush = cooldown('rush',h,team)
        change(h, 'rush')
      } else if (h.act === 'idle' && (m.attack & Button.attack || held & Button.attack)) {
        m.attack = 0
        change(h, 'windup')
      } else if (h.act === 'idle' && cmd.auto && !(held & Button.attack)) {
        const target = this.autoAim(h, angle)
        if (target !== null) {
          if (cmd.aim === null) h.dir = target
          this.light(h)
        }
      }
    }
    if (h.act === 'windup') {
      if (h.back || !(held & Button.attack)) this.light(h)
      else if (h.time >= CHARGE_TIME) {
        if (this.spend(h, STAMINA.heavy)) change(h, 'heavy')
        else this.light(h)
      }
    }
    h.moving = move && movementFactor(h) > 0
    if (h.act === 'dash') {
      const travel = DASH * (dashProgress(h.time + STEP) - dashProgress(h.time))
      const steps=this.basin?Math.ceil(travel/10):1
      for(let i=0;i<steps;i++){
        h.x+=Math.cos(h.dir)*travel/steps
        h.y+=Math.sin(h.dir)*travel/steps
        this.basin?.constrain(h,h.side)
      }
    } else {
      const step = (RUN_SPEED * (h.back ? 0.84 : 1) * movementFactor(h) * STEP) / Math.max(1, Math.hypot(dx, dy))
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

  private light(h: Fighter) {
    const m = this.mem[h.side]
    h.chain = m.combo ? (h.chain + 1) % 3 : 0
    m.combo = 0.85
    change(h, 'light')
  }

  private takeover(h: Fighter) {
    const s = h.side
    const initial = !h.back
    h.life++
    this.clearHeld(s)
    const enemy = this.heroes[foe(s)]
    if (initial) {
      h.downs++
      h.back = RETURN_TIME
      this.emit('defeat', s, h)
    } else if (h.slot >= 0) {
      const dead = this.army.troops[s][h.slot]
      dead.x = h.x
      dead.y = h.y
      dead.rest = REPLACEMENT_DELAY
      this.basin?.lost(dead)
      this.emit('fall', s, h)
    }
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
    this.basin?.recovery.release(unit)
    this.basin?.fight.stop(unit)
    if (this.basin) {
      h.kind = unit.kind
      const t=this.basin.teams[s]
      if(t.major===unit.slot)t.majorState.mode='control'
      h.weapon = undefined
    }
    h.x = unit.x
    h.y = unit.y
    h.hp = unit.hp
    h.dir = facing(h, enemy)
    h.stamina = 100
    h.invuln = 0.5
    h.hurt = 0
    change(h, 'idle')
    unit.hp = 0
    this.mem[s] = memory()
  }

  private returnHero(h: Fighter) {
    const side = h.side
    h.life++
    this.clearHeld(side)
    // Return the possessed body to its own squad without creating an extra soldier.
    const unit = this.army.troops[side][h.slot]
    if (unit) {
      unit.x = h.x
      unit.y = h.y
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
    const candidates: Vec[] = [
      ...(unit ? [{ x: h.x - sign(side) * 180, y: h.y }] : []),
      { x: home.x + sign(side) * 150, y: home.y },
      { x: home.x, y: home.y - 175 },
      { x: home.x, y: home.y + 175 },
    ]
    const where =
      this.basin?.returnPoint(side) ??
      candidates.find((p) => sign(side) * (p.x - MID.x) < 120 && safe(p)) ??
      candidates.at(-1)!
    h.x = where.x
    h.y = where.y
    h.invuln = 1.2
    h.hp = HERO_HP
    h.parry = 0
    h.stamina = 100
    h.hurt = 0
    this.mem[side] = memory()
    change(h, 'idle')
    this.constrain(h)
    this.emit('return', side, h)
  }

  private bot() {
    const h = this.heroes[1],
      player = this.heroes[0]
    const cmd = neutral()
    if (!h.hp) {
      this.input(1, cmd)
      return
    }
    const camp = CAMPS[0]
    const victim = this.army.closest(0, h, 145)
    const destination = this.basin?.botOrder(cmd) ?? camp
    const obstacle = this.basin?.buildings.find((b) => b.hp && b.owner === 0 && dist2(contact(b,h),h) < 124 ** 2)
    const neutralEnemy = this.basin?.creatures.find((m) => m.hp && dist2(m, h) < 132 ** 2)
    const path=this.basin && waypoint(h,destination,this.basin.freeze)
    const route = this.basin && path ? aroundAllies(h,this.basin.navigation.walk(h,path,1),this.basin,1) : camp
    const target = this.basin?.botReturning ? route :
      (player.hp && dist2(h, player) < 265 ** 2) || !this.size
        ? player
        : (victim ?? neutralEnemy ?? (obstacle?contact(obstacle,h):route))
    if(this.basin?.botReturning) {
      cmd.aim = facing(h,route)
      cmd.dx=Math.cos(cmd.aim)*this.basin.practice.pace
      cmd.dy=Math.sin(cmd.aim)*this.basin.practice.pace
      if (victim && !h.dash && h.stamina>=30) cmd.press |= Button.dash
      this.input(1,cmd)
      return
    }
    if (this.basin) cmd.auto = true
    const angle = facing(h, target)
    const d = Math.sqrt(dist2(h, target))
    const walking=this.basin && target===route
    const speed=walking?this.basin!.practice.pace:1
    const move = d > (target === camp ? 95 : walking?(route!==destination?4:28):51) ? speed : d < 36 && !walking ? -0.5 : 0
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
    if (h.act === 'idle' && !this.botGuard && this.tick >= this.botNext) {
      if (!walking && d > 95 && d < 204 && !h.rush && !h.back) {
        cmd.press |= Button.rush
        this.botNext = this.tick + 82
      } else if ((!walking||destination===camp) && d < (target === camp ? 120 : 78)) {
        const turn = this.botStep++ % 7
        if (turn === 3 && !h.bash && target === player && d < MOVES.bash.reach) {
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
    this.input(1, cmd)
  }

  advance(solo = false) {
    if (this.outcome !== null) return
    this.tick++
    if (solo) this.bot()
    // A contested discovery can be claimed only once. Resolve equal-tick
    // attempts using a shared rotating initiative rather than host order.
    const contested = this.basin && this.seats[0].queue.some(x=>x.discover || x.interact) && this.seats[1].queue.some(x=>x.discover || x.interact)
    const redFirst=contested && (this.tick + this.round + this.basin!.first)%2
    for (const s of redFirst ? [1,0] as const : SIDES) {
      const h = this.heroes[s]
      this.control(h, this.inputs[s])
      this.inputs[s].press = 0
      this.inputs[s].order = undefined
      this.inputs[s].edit = undefined
      this.inputs[s].pin = this.inputs[s].interact = undefined
      this.inputs[s].expect = this.inputs[s].project = undefined
      this.inputs[s].discover=undefined
      this.inputs[s].works = this.inputs[s].dispatch = undefined
      this.inputs[s].recallAll = undefined
    }
    // Resolve shield bashes ahead of a simultaneous windup finishing.
    const bash0 = this.heroes[0].act === 'bash',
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
      const h = this.heroes[s]
      if (!isStrike(h.act)) continue
      const wind = MOVES[h.act].wind
      if (h.time + 1e-8 >= wind && h.time - STEP + 1e-8 < wind) this.strike(h, h.act)
    }
    if (this.tick % 2 === 0) this.army.update(this)
    let switched = false
    for (const s of SIDES) {
      const h = this.heroes[s]
      if (this.size) {
        if (h.back && !(h.back = elapse(h.back))) {
          this.returnHero(h)
          switched = true
        } else if (
          h.hp <= 0 &&
          (h.act !== 'dead' || (this.basin ? this.basin.onGround(s) : this.army.count(h)) > 0)
        ) {
          this.takeover(h)
          switched = true
        }
      } else if (!h.hp) {
        change(h, 'dead')
        this.emit('defeat', s, h)
      }
    }
    if (switched) this.army.updateCamps(this)
    if(this.basin) for (const s of SIDES) {
      if(!this.army.reserves[s])this.basin.record[s].empty??=this.tick
    }
    const a = this.size ? this.camps[0] : this.heroes[0].hp
    const b = this.size ? this.camps[1] : this.heroes[1].hp
    if (!a || !b || this.tick >= 60 * duration(this.size)) {
      this.outcome = a === b ? 'draw' : a > b ? 0 : 1
      if (this.basin) for (const s of SIDES) {
        // Maneuvers on the final tick can destroy production after income.
        this.basin.supply.refresh(s)
        this.basin.captain(s)
      }
    }
  }

  summary(): Summary {
    const count = (s: Side) => this.army.count(this.heroes[s])
    return {
      protocol: PROTOCOL,
      ack: this.seats[0].ack,
      basin: this.basin?.snapshot(),
      round: this.round,
      tick: this.tick,
      size: this.size,
      heroes: this.heroes,
      camps: this.camps,
      exposed: this.exposed,
      chops: this.army.chops,
      outcome: this.outcome,
      fx: this.fx.splice(0),
      count: [count(0), count(1)],
      reserves: this.army.reserves,
      wave: this.army.wave,
    }
  }
}
