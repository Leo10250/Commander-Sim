import type { TeamView } from './content'
import { Button, CHARGE_TIME, DASH, HERO_HP, MID, MOVES, STAMINA, STEP, facing, isStrike, isWinding, movementFactor, sign,
  type Action, type Fighter, type Input, type Side, type Vec } from './model'
import { dashCost } from './talents'
import { SKILLS, canEcho, cooldown, recovery } from './skillRules'
import { bodyAction, steerTank } from './weapons'

export function spawn(s: Side, duel: boolean): Fighter {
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

export function memory() {
  const state = {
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
    freshDash: false,
    attack: 0,
    attackBuffer: 0,
    automatic: false,
    retry: 0,
    errorUntil: 0,
  }
  return state as typeof state & {
    attackAim?: Pick<Input,'aim'|'ground'>
    aimed?: Vec
    turnTo?: number
  }
}
export function change(h: Fighter, act: Action) {
  h.act = act
  h.wind = undefined
  h.time = 0
}
export function elapse(value: number) {
  return value <= STEP + 1e-8 ? 0 : value - STEP
}
const dashTime = SKILLS.dodgeTime
const dashProgress = (t: number) => 1 - (1 - Math.min(1, Math.max(t / dashTime, 0))) ** 2

export function dashTravel(time:number) {
  return DASH * (dashProgress(time + STEP) - dashProgress(time))
}

type Memory = ReturnType<typeof memory>
export function advanceTimers(h:Fighter, tick:number) {
  h.hurt = elapse(h.hurt)
  h.invuln = elapse(h.invuln)
  h.dash = elapse(h.dash)
  if (h.echoUntil !== undefined && h.echoUntil < tick) h.echoUntil = undefined
  h.rush = elapse(h.rush)
  h.bash = elapse(h.bash)
  h.horn = elapse(h.horn)
  h.buff = elapse(h.buff)
}

export function advanceRecovery(h:Fighter,m:Memory) {
  m.infantryGrace = elapse(m.infantryGrace)
  h.parry = elapse(h.parry)
  m.guardLock = elapse(m.guardLock)
  m.combo = elapse(m.combo)
  m.blockWindow = elapse(m.blockWindow)
  if (!m.blockWindow) m.blockSpent = 0
  m.regen = elapse(m.regen)
  m.sinceHit += STEP
}

export type CombatTeam = Pick<TeamView, 'plan' | 'mastery' | 'adventurer' | 'rageUntil'>
type Controls = {
  team?: CombatTeam
  tick: number
  soloGrowth: boolean
  committed?: boolean
  click?: Memory['attackAim']
  body?: (aimed?: Vec) => Fighter['guide']
  spend: (cost: number) => boolean
  dash: (tier: number) => void
  autoAim: (angle:number, keyboard:boolean) => number | null
}

function light(h:Fighter, m:Memory) {
  h.chain = m.combo ? (h.chain + 1) % 3 : 0
  m.combo = 0.85
  change(h, 'light')
  if(h.kind)h.wind=bodyAction(h.kind).wind
}

// The same action state machine runs in the kingdom and on expedition.
// Only targeting, terrain, effects and the destination of a hit vary by map.
export function controlActions(h:Fighter, m:Memory, cmd:Input, controls:Controls) {
  const {team,tick,soloGrowth,committed,click,body} = controls
  const {dx,dy,held,press} = cmd
  const move = dx !== 0 || dy !== 0
  const angle = cmd.aim ?? (move ? Math.atan2(dy,dx) : h.dir)
  if (press & (Button.dash | Button.block)) {
    m.defense = press & Button.dash ? Button.dash : Button.block
    m.buffer = 0.15
    m.dashHeading = move ? Math.atan2(dy, dx) : angle
    m.turnTo=undefined
    m.attackAim=undefined
    m.attack = 0
  } else if (!(m.buffer = elapse(m.buffer))) m.defense = 0
  // One deliberate action can bridge the end of recovery. Never queue auto
  // strikes. A fresh defensive command discards a buffered attack.
  const action = press & (Button.attack | Button.bash | Button.rush)
  if (action && !m.defense) {
    m.attack = action
    m.attackAim = click
    m.attackBuffer = 0.14
  } else if (!(m.attackBuffer = elapse(m.attackBuffer))) {
    m.attack = 0
    m.attackAim=undefined
  }

  if (h.act === 'block' && h.time >= 0.13 && !(held & Button.block)) change(h, 'idle')
  if (isStrike(h.act) && h.time>=(h.wind??MOVES[h.act].wind)+recovery(h,h.act,team)) change(h,'idle')
  if (h.act === 'stagger' && h.time >= 0.4) change(h, 'idle')
  if (h.act === 'dash' && h.time >= dashTime) change(h, 'idle')
  const cancel =
    h.act === 'windup' ||
    (h.act === 'light' && (isWinding(h) || (h.time >= 0.21 && (m.defense || held & Button.block))))
  if (!committed && (h.act === 'idle' || h.act === 'block' || cancel)) {
    if(h.kind==='tank') {
      if(m.defense || held&Button.block || m.attack&Button.bash)m.turnTo=undefined
      else if(h.act==='idle'&&!h.reload&&m.attack&Button.attack)m.turnTo=m.attackAim?.aim??angle
      const liningUp=h.act==='light' && isWinding(h) && !m.defense
      const target=liningUp ? h.dir : m.turnTo ?? (cmd.auto && h.guide?.target && !(held&Button.attack)?facing(h,h.guide):angle)
      const pivot=steerTank(h.dir,target,STEP)
      h.dir=pivot.dir
      h.turning=pivot.turning||undefined
    } else {
      h.dir = angle
      // Keep the keyboard's marked point through the draw, while still
      // allowing a deliberate turn, pointer aim or a defensive cancel.
      if (!body && h.guide && h.act === 'light' && isWinding(h)) {
        const bearing = facing(h, h.guide)
        if (cmd.aim !== null || m.defense || held & Button.block || Math.cos(angle - bearing) < 0.55)
          h.guide = undefined
        else h.dir = bearing
      }
    }
    if (m.defense === Button.dash && (!h.dash || h.echoUntil !== undefined)) {
      m.defense = 0
      const echo = h.echoUntil !== undefined
      if (echo || controls.spend(dashCost(h))) {
        const rank = h.back ? 0 : team?.mastery ?? 0
        h.echoUntil = !echo && !h.back && team && canEcho(team) ? tick + SKILLS.echoTicks : undefined
        if(h.kind!=='tank')h.dir = m.dashHeading
        h.dash = cooldown('dash',h,team)
        m.freshDash = !h.invuln
        h.invuln = Math.max(h.invuln, SKILLS.evade)
        change(h, 'dash')
        // Trail tiers follow the dash technique. Endurance adds stamina alone.
        controls.dash(team?.adventurer && rank >= 2 ? Math.min(3,rank-1) : rank)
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
    } else if (h.act === 'idle' && (m.attack & Button.attack || held & Button.attack || m.turnTo!==undefined)) {
      if (!body || (!h.reload && !h.turning && m.retry<=tick)) {
        m.attack = 0
        m.automatic=false
        if(body){
          if(h.kind!=='tank')h.dir=m.attackAim?.aim??angle
          m.turnTo=undefined
          m.aimed=cmd.ground??m.attackAim?.ground
          h.guide=body(m.aimed)
        }
        m.attackAim=undefined
        change(h,'windup')
      }
    } else if (h.act === 'idle' && cmd.auto && !(held & Button.attack)) {
      if(body) {
        if(!h.reload && !h.turning && m.retry<=tick && h.guide?.target){
          h.dir=facing(h,h.guide)
          m.automatic=true
          m.aimed=undefined
          light(h,m)
        }
      } else {
        const target = controls.autoAim(angle, cmd.aim === null)
        if (target !== null) {
          m.automatic=true
          if (cmd.aim === null) h.dir = target
          light(h,m)
        }
      }
    }
  }
  if (h.act === 'windup') {
    // A release and the next press can both arrive within one worker
    // step. The new edge ends the prior tap even if the button is down.
    const retapped = h.time > 0 && !!(press & Button.attack)
    if (h.back || retapped || !(held & Button.attack)) {
      const drawn = h.time
      light(h,m)
      // Count time already spent lifting the weapon toward its swing.
      if (soloGrowth && !h.back) h.time = Math.min(drawn, MOVES.light.wind - 2 * STEP)
    }
    else if (h.time >= CHARGE_TIME) {
      if (controls.spend(STAMINA.heavy)) change(h, 'heavy')
      else light(h,m)
    }
  }
  h.moving = !committed && move && movementFactor(h) > 0
}
