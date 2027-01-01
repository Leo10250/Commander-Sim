import { passObservers } from './diagnosticHooks'
import { TYPES, type Ability, type BashStyle, type Kind, type Weapon } from './content'
import { applyTreatment, raider, treatmentScore, type TroopCondition } from './troopCombat'
import { resolveSoldier, soldierMark, soldierReach, soldierWard, strikeSoldier } from './passSoldiers'
import { Button, DASH, dist2, facing, guardRadius, isStrike, isWinding, movementFactor, MOVES, PARRY, STAMINA, STEP, type Input, type Order, type Strike, type Vec } from './model'
import { approachRate, columnCenter, commanderClearance, marching, matchPace, movementLimit, rankOffsets, rearGuard, rearStation, slotFraction, troopSpeed } from './troopMovement'
import { attackShape, controlledSpeed, inShape, segment } from './weapons'
import { advanceRecovery, advanceTimers, change, controlActions, dashTravel } from './heroControl'
import { cooldown, dashStats, hitLimit, recovery, SKILLS, strikePower } from './skillRules'
import { hornAid, hornCharge, hornHeal, parryHeal, protection } from './talents'
import { leaderSkills, type PassSkills } from './passSkills'
import { serviceDefense, servicePower } from './merit'
import { captainCast, passGear, troopTimers, type PassGear } from './passGear'
import { BLADE_REACH, bladeVolley } from './crown'
import type { Companion } from './fellowship'
import { giftDelay, giftPath, giftRange, wardPower } from './companionGifts'
import { healAmount } from './vitals'
import { bound, waypoint } from './passCrossing'
import { advanceSkadi, answerBell, marchTo, siegeTarget } from './skadi'
import { FORGE, forgeWaypoint, onFloor } from './foundryMap'
import { rescue, restPosition, restStop, springTraps, survey, type Exploration } from './passExplore'
import { INFIRMARY, SITES, type PassSite, type PassSupport } from './passRegion'
import { advanceSiege, defendGate, fireHeart, launchSiege, muster, secureSite, siegeGoal, siegeKill, type Siege } from './passSiege'

export { SITES, type PassSite } from './passRegion'
export { troopSpeed as passSpeed } from './troopMovement'

// The pass is its own 60 Hz playfield. All positions, cooldowns and warnings
// are data, so a save taken during a hammer swing can replay the same strike.
export type PassLeader = { hp: number; max: number; stamina: number; cap: number; weapon: Weapon }
export type PassSoldier = TroopCondition & {
  slot: number; name?: string; kind: Kind; hp: number; max: number
  speed?:number; merit?:number; loan?:{id:import('./treasures').Blade;wait:number}
  retiring?:number;cooldown?:number
}
export type PassActor = Vec & {
  below?:true
  hp: number; max: number; dir: number; moving: boolean; swing: number; hurt: number; cooldown: number
}
export type PassHero = PassActor & PassLeader & {
  skills?: PassSkills
  gear?: PassGear
  guard: boolean; dash: number; dashWait: number; parry: number; invulnerable: number; travelDir?: number
}
export type PassCast = Vec & {
  kind:Ability;to:Vec;at:number;impact:number;radius:number;power:number;duel?:true
}
export type PassTroop = PassActor & PassSoldier & {
  kills: number; local?:true; friend?:Companion & {wait:number}; stun?:number
  cast?:PassCast
}
export type PassFoe = PassActor & TroopCondition & { kind: Kind; site: PassSite; home: Vec; sortie?: true; detached?:true; marshal?:true; pack?:true; stun?:number }
export type PassTower = PassActor & { site: 'west' | 'east' }
export type PassBoss = PassActor & { active: boolean; open: number; enraged: boolean; cycle: number }
export type PassWarning = Vec & {
  kind: 'sweep' | 'slam' | 'volley' | 'tower' | 'ballista'
  source?: 'west' | 'east' | 'bridge' | 'gate' | 'vent'
  dir: number; arc: number; radius: number; at: number; impact: number
}
export type PassEffect = Vec & {
  kind: 'slash' | 'arrow' | 'parry' | 'heal' | 'blast' | 'dash' | 'nova' | 'shell' | 'breach'
  skill?: 'horn' | 'whirlwind' | 'cleave' | Strike
  amount?: number
  style?: BashStyle
  weapon?: Weapon
  duel?: true
  attack?: Ability
  at: number; until: number; to: Vec; radius: number; enemy: boolean
}
export type PassBattle = {
  // Actors only. Each player retains their own input, orders, hold point,
  // discoveries and inventory. Never nest a second room in a snapshot.
  companion?:{hero?:PassHero;troops:PassTroop[];rival:boolean}
  peace?:import('./mountainRoad').MountainRoad
  foundry?:{pump:boolean;chain:boolean;ember:boolean}
  tick: number
  hero: PassHero
  troops: PassTroop[]
  foes: PassFoe[]
  towers: PassTower[]
  boss: PassBoss
  effects: PassEffect[]
  warnings: PassWarning[]
  order: Order
  hold: Vec
  orders: Partial<Record<Kind, {order: Order; hold: Vec}>>
  ballista: PassActor
  outpost: boolean
  bridge: boolean
  ruins: boolean
  pen: boolean
  village: boolean
  siege?: Siege
  explore?: Exploration
  support?: PassSupport
  sally?: { at: number; won?: number }
  litAt?:number
  crossedAt?:number
  ruinsAt?:number
  freedAt?:number
  rescuedAt?:number
  outcome?: 'won' | 'lost'
}
const landmarks = ['outpost','ruins','bridge','pen','village'] as const
export type PassAction = typeof landmarks[number] | 'boss' | 'mine' | 'ridge' | 'line'

const point = ({ x, y }: Vec): Vec => ({ x, y })
const offset = (p: Vec, dir: number, r: number) => ({ x: p.x + Math.cos(dir)*r, y: p.y + Math.sin(dir)*r })
export const actor = (at: Vec, hp: number): PassActor => ({
  ...point(at), hp, max: hp, dir: 2.2, moving: false, swing: 0, hurt: 0, cooldown: 0,
})
const near = (a: Vec, b: Vec, r: number) => dist2(a, b) <= r*r
const place = (p: Vec, i: number) => offset(p, i*2.4, 51 + 28*(Math.sqrt(i+1)-1))
const useRange = 140
const awakeRange = 210
export const CLINIC_RADIUS = 260

export function makePassTroop(u: PassSoldier, at: Vec): PassTroop {
  return { ...actor(at, u.hp), ...u, dir: -.7, kills: 0 }
}

export function orderPass(p: PassBattle, order: Order, kind?: Kind) {
  if (p.outcome) return
  if (kind) p.orders[kind] = { order, hold: point(p.hero) }
  else {
    p.order = order
    if (order === 'hold') p.hold = point(p.hero)
    p.orders = {}
  }
}

const endurance = (kind: Kind) => kind === 'frostColossus' ? 720 : kind === 'archer' ? 145 :
  kind === 'wolfRider' ? 125 : 225

// The village's challenge draws out the fortress reserves. The mounted
// vanguard rides ahead of the column approaching down the western road.
export function startSally(p: PassBattle) {
  if (p.sally || p.outcome || p.siege?.started!==undefined || p.siege?.ridge || !p.village || !near(p.hero, SITES.village, 350) ||
    p.towers.some(t => !t.hp)) return false
  p.sally = { at: p.tick }
  if(p.siege?.command){
    answerBell(p)
    return true
  }
  for (const tower of p.towers) {
    const dir = facing(tower, SITES.village)
    for (let i = 0; i < 11; i++) {
      const kind = i > 7 ? 'archer' : tower.site === 'east' ? 'wolfRider' :
        i === 0 ? 'frostColossus' : 'armored'
      const pos = offset(offset(tower, dir, 210 + (3 - Math.floor(i/3))*33), dir + Math.PI/2, (i%3-1)*40)
      const home = place(SITES.village, i + (tower.site === 'east' ? 11 : 0))
      p.foes.push({ ...actor(pos, endurance(kind)), dir, kind, home, site: 'village', sortie: true })
    }
  }
  return true
}

export function createPass(hero: PassLeader, troops: PassSoldier[]): PassBattle {
  const foes: PassFoe[] = []
  function post(site: PassSite, kind: Kind, n: number, radius: number, first: number, center = SITES[site]) {
    for(let i = 0; i < n; i++) {
      const home = offset(center, first + i*2*Math.PI/n, radius)
      bound(home)
      foes.push({ ...actor(home, endurance(kind)), kind, site, home, cooldown: i*7 })
    }
  }
  post('outpost', 'axe', 6, 174, .8)
  post('outpost', 'archer', 3, 103, 1)
  post('outpost', 'frostColossus', 1, 74, 2.4)
  post('ruins', 'wolfRider', 6, 185, 0)
  post('ruins', 'frostColossus', 1, 65, 1)
  post('bridge', 'shield', 6, 70, .3, { x: 3380, y: SITES.bridge.y })
  post('bridge', 'archer', 4, 119, .9, { x: 3630, y: SITES.bridge.y })
  post('bridge', 'frostColossus', 1, 15, 0, { x: 3470, y: SITES.bridge.y })
  post('pen', 'axe', 5, 145, .6)
  post('pen', 'archer', 3, 85, 1)
  post('village', 'armored', 7, 192, 1.8)
  post('village', 'archer', 4, 129, 1)
  post('village', 'frostColossus', 2, 92, 0)
  post('village', 'wolfRider', 5, 65, .4, { x: SITES.village.x + 320, y: SITES.village.y - 170 })
  for (const site of ['west', 'east'] as const) {
    post(site, 'armored', 7, 164, 0)
    post(site, 'archer', 3, 96, Math.PI)
    post(site, 'frostColossus', 1, 98, 2)
  }
  return {
    tick: 0, order: 'follow', hold: point(SITES.camp), orders: {},
    outpost: false, ruins: false, bridge: false, pen: false, village: false,
    ballista: { ...actor(SITES.bridge, 1400), dir: Math.PI },
    hero: { ...actor(SITES.camp, hero.hp), ...hero, guard: false, dash: 0, dashWait: 0, parry: 0, invulnerable: 0, dir: -.7 },
    troops: troops.map((u, i) => makePassTroop(u, place(SITES.camp, i))),
    foes,
    towers: (['west', 'east'] as const).map(site => ({ ...actor(SITES[site], 2450), site })),
    boss: { ...actor(SITES.boss, 10800), active: false, open: 0, enraged: false, cycle: 0 },
    effects: [], warnings: [],
  }
}

// An 8.1 save can be mid-swing, mid-telegraph, or at a captured village.
// Translate the fight around its landmark rather than scaling distances
// between combatants or replacing the expedition and losing casualties.
export function migratePass(p: PassBattle) {
  if (p.ballista) return p
  const old = {
    camp:{x:520,y:2420}, outpost:{x:1310,y:1740}, village:{x:2280,y:2070},
    west:{x:2740,y:1040}, east:{x:3420,y:1500}, boss:{x:3510,y:640},
  }
  type Site = keyof typeof old
  const sites = Object.keys(old) as Site[]
  const nearest = (v: Vec) => sites.reduce((best,k) => dist2(v, old[k]) < dist2(v, old[best]) ? k : best)
  function translate(v: Vec, k: Site) {
    v.x += SITES[k].x - old[k].x
    v.y += SITES[k].y - old[k].y
    bound(v)
  }
  const place = p.boss.active ? 'boss' : nearest(p.hero)
  const expanded = createPass(p.hero, [])
  p.ballista = expanded.ballista
  p.orders = {}
  p.bridge = p.village || !['camp','outpost'].includes(place)
  p.pen = p.village
  p.ruins = false
  if (p.bridge) p.ballista.hp = 0
  for (const u of p.troops) translate(u, near(u,p.hero,420) ? place : nearest(u))
  translate(p.hold, nearest(p.hold))
  translate(p.hero, place)
  translate(p.boss, 'boss')
  for (const t of p.towers) translate(t, t.site)
  for (const w of p.warnings) translate(w, w.source === 'west' || w.source === 'east' ? w.source : 'boss')
  p.effects = []
  for (const f of p.foes) if (f.site in old) {
    translate(f, f.site as Site)
    translate(f.home, f.site as Site)
  }
  for (const f of expanded.foes) {
    if (f.site === 'ruins' || f.site === 'pen' && !p.pen || f.site === 'bridge' && !p.bridge)
      p.foes.push(f)
  }
  return p
}

export function passGoal(p: PassBattle): PassSite {
  if(p.peace)return 'village'
  if (p.boss.active) return 'boss'
  // The ferry can put the army behind the defenses. The road is still
  // needed for home relief, but no one has to double back to invade.
  if(p.explore&&p.siege){
    if(p.village)return siegeGoal(p)
    if(p.pen)return 'village'
    if(p.explore.east&&p.hero.x>SITES.ford.x)return 'pen'
  }
  if (!p.outpost) return 'outpost'
  if (!p.siege&&p.towers.every(t => !t.hp)) return 'boss'
  if (!p.bridge) return 'bridge'
  if (!p.pen) return 'pen'
  if (!p.village) return 'village'
  if (p.siege) return siegeGoal(p)
  const [w, e] = p.towers
  return e.hp && (!w.hp || dist2(p.hero, e) < dist2(p.hero, w)) ? 'east' : 'west'
}

export function passAction(p: PassBattle): PassAction | undefined {
  if (p.outcome || p.boss.active || p.peace) return
  for (const site of landmarks) {
    if (p[site] || !near(p.hero, SITES[site], useRange)) continue
    if (site === 'bridge' && p.ballista.hp || site === 'village' && !p.pen) continue
    if (!p.foes.some(f => f.site === site && f.hp)) return site
  }
  if (p.siege&&p.village&&(!p.sally||p.sally.won)&&p.siege.started===undefined) {
    for (const site of ['mine','ridge'] as const) if (!p.siege[site]&&near(p.hero,SITES[site],165)&&
      !p.foes.some(f=>f.site===site&&f.hp)) return site
    if (near(p.hero,SITES.line,280)||near(p.hero,SITES.gate,640)) return 'line'
  }
  if (passGoal(p) === 'boss' && near(p.hero, p.boss, awakeRange)) return 'boss'
}

function effect(p: PassBattle, kind: PassEffect['kind'], from: Vec, to: Vec, radius: number, enemy = false,
  skill?: PassEffect['skill']) {
  const life = kind === 'heal' || kind === 'parry' ? 27 : kind === 'blast' ? 20 : 11
  const fx: PassEffect = { ...point(from), to: point(to), kind, at: p.tick, until: p.tick+life, radius, enemy }
  if (skill) fx.skill = skill
  if (skill === 'bash') fx.style = p.hero.skills?.style ?? 'standard'
  if (skill === 'light' || skill === 'heavy') {
    fx.weapon = p.hero.weapon
    fx.amount = p.hero.skills?.chain ?? 0
  }
  p.effects.push(fx)
  return fx
}

function interact(p: PassBattle) {
  const action = passAction(p)
  if (!action) return
  if (action==='line')return launchSiege(p)
  if (action==='mine'||action==='ridge')return secureSite(p,action)
  if (action === 'boss') {
    p.boss.active = true
    p.boss.cooldown = 66
    return
  }
  p[action] = true
  if(action==='outpost')p.litAt=p.tick
  else if(action==='ruins')p.ruinsAt=p.tick
  else if(action==='bridge')p.crossedAt=p.tick
  else if(action==='pen')p.freedAt=p.tick
  else {
    p.rescuedAt=p.tick
    if(p.siege)muster(p)
  }
  p.hero.stamina = p.hero.cap
  for (const u of [p.hero, ...p.troops]) {
    if (u.hp && u.hp < u.max) {
      u.hp = u.max
      effect(p, 'heal', u, u, 28)
    }
  }
  effect(p, 'heal', SITES[action], SITES[action], 200)
}

function target<T extends PassActor>(at: Vec, actors: T[], range: number) {
  let closest: T | undefined
  let best = range*range
  for (const u of actors) if (u.hp) {
    const d = dist2(at, u)
    if (d <= best) {
      best = d
      closest = u
    }
  }
  return closest
}

function reset(a: PassActor) {
  a.moving = false
  if (a.hurt) a.hurt--
  if (a.swing) a.swing--
  if (a.cooldown) a.cooldown--
}

function move(u: PassActor, dir: number, distance: number) {
  u.moving = true
  u.dir = dir
  // Aiming or swinging the weapon should not rotate the rear guard.
  if ('guard' in u) (u as PassHero).travelDir = dir
  u.x += Math.cos(dir)*distance
  u.y += Math.sin(dir)*distance
  if(u.below)onFloor(u)
  else bound(u)
}

function approach(u: PassActor, goal: Vec, speed: number) {
  const aim=u.below?forgeWaypoint(u,goal):waypoint(u,goal)
  if (!near(u, aim, 4)) move(u, facing(u, aim), speed/60)
}

function hurt(u: PassActor, power: number, tick: number) {
  if ('kills' in u) {
    const troop=u as PassTroop
    troop.struckAt=tick
    power*=serviceDefense(troop)
    if((troop.coveredUntil??0)>tick)power*=.81
  }
  u.hp = Math.max(0, u.hp - Math.round(power))
  u.hurt = 9
}

export function damage(p: PassBattle, from: PassTroop | PassHero, enemy: PassActor, strength: number) {
  if(!enemy.hp)return
  // Revalidate retained actor references, including a guard who moved
  // between the mine and the road while a relic was winding up.
  if('slot' in enemy&&(!p.companion?.rival||!p.companion.troops.includes(enemy as PassTroop)))return
  if('weapon' in enemy){
    if(p.companion?.hero===enemy&&p.companion.rival){
      const rival={...p,hero:p.companion.hero,troops:p.companion.troops,
        companion:{hero:p.hero,troops:p.troops,rival:true}}
      guard(rival,from,strength)
      if(!enemy.hp&&'kills' in from)from.kills++
    }
    return
  }
  let amount = strength * (p.village ? 1.35 : 1)
  if(enemy===p.siege?.gate&&strength<500)amount*=.52
  if (enemy === p.ballista && from.x > enemy.x) amount *= 3
  if (enemy === p.boss && !p.boss.open && !p.foundry?.chain) {
    // Its breastplate faces the next hammer blow. A detachment behind it can
    // still cut the exposed joints while the commander draws its attention.
    amount *= Math.cos(facing(enemy, from) - enemy.dir) > -.15 ? .10 : .48
  }
  const before=enemy.hp
  hurt(enemy, Math.max(1, amount),p.tick)
  if(enemy===p.boss||enemy===p.siege?.gate||'marshal' in enemy&&enemy.marshal){
    const view=passObservers.get(p.hero)
    view?.log.bossHit(view.seat,p,from,enemy,before-enemy.hp)
  }
  if (enemy === p.boss && !p.boss.enraged && enemy.hp <= enemy.max*.5) {
    // A second front opens at half health. Falling back on the crew to
    // break the ambush is safer than leaving the archers undefended.
    p.boss.enraged = true
    p.boss.open = 0
    p.boss.cooldown = 102
    effect(p, 'blast', p.boss, p.boss, 168, true)
    for (let i = 0; i < (p.foundry?3:8); i++) {
      const home = offset(p.boss, i*Math.PI/4, 278)
      if(p.foundry)onFloor(home)
      else bound(home)
      const kind = i % 2 ? 'axe' : 'archer'
      p.foes.push({ ...actor(home, p.foundry?93:162), below:p.boss.below, kind, site: 'boss', home, cooldown: 74 })
    }
  }
  if (!enemy.hp) {
    if(p.siege)siegeKill(p,enemy)
    if ('kills' in from) from.kills++
    if (enemy === p.ballista) {
      p.warnings = p.warnings.filter(w => w.kind !== 'ballista')
      effect(p, 'blast', enemy, enemy, 148)
    }
    if (enemy === p.boss) {
      p.outcome = 'won'
      p.warnings.length = 0
    }
    const tower = p.towers.find(t => t === enemy)
    if (tower) {
      p.warnings = p.warnings.filter(w => w.source !== tower.site)
      if (p.village) {
        for (const u of [p.hero, ...p.troops]) if (u.hp && u.hp < u.max) {
          u.hp = Math.min(u.max, u.hp + Math.ceil(u.max*.4))
          effect(p, 'heal', u, u, 32)
        }
      }
    }
    if (enemy === p.boss || tower) effect(p, 'blast', enemy, enemy, 140)
  }
}

function earnHorn(h: PassHero, points: number) {
  if (h.skills) h.skills.charge = Math.min(100, h.skills.charge + points*hornCharge(h.skills))
}

function guard(p: PassBattle, from: Vec, power: number) {
  const h = p.hero, s = leaderSkills(h), m = s.controls
  if (h.invulnerable || s.invuln > 0 || h.dash) {
    if (h.dash && m.freshDash && s.team.mastery) {
      m.freshDash = false
      s.riposte = s.now + SKILLS.riposteTime * 60
    }
    return
  }
  const infantry = 'kind' in from && !('impact' in from)
  if (infantry && m.infantryGrace > 0) return
  const dir = facing(from,h)
  if (h.guard && Math.cos(h.dir-dir)<-.05) {
    if (h.parry) {
      h.parry = 0
      s.parry = SKILLS.parryLock
      s.invuln = SKILLS.counterGrace
      earnHorn(h, 3)
      h.hp = Math.min(h.max, h.hp + parryHeal(s))
      h.stamina = Math.min(h.cap,h.stamina + STAMINA.parry)
      if (s.team.mastery) s.riposte = s.now + SKILLS.riposteTime*60
      effect(p, 'parry', h, from, 120)
      if (p.siege?.heart) p.siege.charged=true
      if (infantry) (from as PassFoe).stun = Math.round(SKILLS.bashStun*60)
      return
    }
    const price = infantry ? Math.min(STAMINA.guard,SKILLS.guardLimit-m.blockSpent) : STAMINA.guard
    if (h.stamina >= price) {
      h.stamina -= price
      if (price) m.regen=.5
      if (infantry) {
        if (!m.blockWindow) m.blockWindow=SKILLS.guardWindow
        m.blockSpent+=price
        m.infantryGrace=.09
      }
      return
    }
    change(s,'stagger')
    s.parry=.25
    h.guard=false
  }
  const incoming = Math.round(power * s.armor * protection(s, h.hp))
  const amount = passGear(p)?.struck(incoming) ?? incoming
  if (!amount) return
  hurt(h, amount,p.tick)
  s.hurt=.16
  if (infantry) m.infantryGrace=.23
  const knock = infantry ? 5 : 22
  m.knockX += Math.cos(dir)*knock
  m.knockY += Math.sin(dir)*knock
  m.sinceHit=0
}

function horn(p: PassBattle, s: PassSkills) {
  passGear(p)?.castRelic('horn')
  s.charge = 0
  s.horn = cooldown('horn',s)
  s.buff = SKILLS.hornDuration
  if (s.cleave === 2) s.rallyStrike = s.now + SKILLS.hornDuration * 60
  effect(p, 'parry', p.hero, p.hero, SKILLS.hornRadius, false, 'horn')
  p.hero.hp = Math.min(p.hero.max, p.hero.hp + hornHeal(s))
  const aid = hornAid(s) + (s.team.plan.specialty === 'warlord' ? SKILLS.hornHeal : 0)
  if (!aid) return
  for (const u of p.troops) {
    if (!u.hp || u.hp >= u.max || TYPES[u.kind].major || !near(u,p.hero,SKILLS.hornRadius)) continue
    u.hp = Math.min(u.max, u.hp + aid)
    effect(p, 'heal', p.hero, u, 23)
  }
}

function cleave(p: PassBattle, enemies: PassActor[], whirlwind: boolean) {
  const {reach:radius, power} = dashStats(leaderSkills(p.hero),whirlwind)
  effect(p, 'blast', p.hero, offset(p.hero, p.hero.dir, radius), radius, false, whirlwind ? 'whirlwind' : 'cleave')
  let earned = 0
  for (const f of enemies) {
    if (!f.hp || !passCombatant(p,f) || !near(p.hero, f, radius)) continue
    damage(p, p.hero, f, power)
    earned ||= 1
    if (!f.hp) earned++
  }
  if (earned) earnHorn(p.hero, earned)
}

function hitRadius(p:PassBattle, target:PassActor) {
  return target === p.boss ? 54 : 'kind' in target ? 4 : 20
}

// A rival hero is a mobile combatant even though they wield a weapon
// instead of having an infantry kind. Never apply a structure-only bonus.
export function passCombatant(p:PassBattle,v:PassActor){
  return 'kind' in v || v===p.boss || (p.companion?.rival===true&&p.companion.hero===v)
}

function bladeTarget(p:PassBattle, v:PassActor) {
  return passCombatant(p,v)&&(v!==p.boss||p.boss.active)
}

function releaseSkill(p: PassBattle, enemies: PassActor[], s: PassSkills, action: Strike) {
  const h = p.hero
  passGear(p)?.castRelic(action)
  const spec = attackShape(s,action,s.style)
  const power = strikePower(s,action,s.team,s.now,s.opening)
  const shot = spec.lane && action !== 'rush'
  const hits = enemies.filter(f => f.hp && inShape(h,h.dir,f,spec,hitRadius(p,f)))
    .sort((a,b) => dist2(a,h)-dist2(b,h))
  const direct = hits.slice(0,hitLimit(s,action))
  const rally = action==='light' && (s.rallyStrike??0)>s.now
  const riposte = action==='light' && (s.riposte??0)>s.now
  if (action==='light') {
    delete s.riposte
    delete s.rallyStrike
  }
  if (action==='light' || action==='heavy') {
    if (p.siege?.charged) fireHeart(p,enemies,damage)
    else if (p.siege?.heart===3 && direct.length) p.siege.embers++
  }
  h.swing=11
  const end = shot && action==='light' && hits.length ? hits[0] : offset(h,h.dir,spec.reach)
  effect(p,shot?'arrow':'slash',h,end,spec.reach,false,action)
  for (const f of direct) {
    damage(p,h,f,power)
    if (!f.hp || !('kind' in f)) continue
    const foe = f as PassFoe
    if (foe.marshal) continue
    const major = TYPES[foe.kind].major
    const knock = spec.push * (major ? .1 : .52) + (riposte && f===direct[0] && !major ? SKILLS.ripostePush : 0)
    const steps = Math.max(1,Math.ceil(knock/10))
    const dir = facing(h,f)
    for (let i=0; i<steps; i++) move(foe,dir,knock/steps)
    if (!major) foe.stun = Math.max(foe.stun??0, Math.ceil((action==='bash'?SKILLS.bashStun:.14)*60))
  }
  if (rally && direct.length) {
    if (s.weapon==='spear') spec.reach*=SKILLS.rallyScale
    else if (!shot) spec.arc*=SKILLS.rallyScale
    const extra = enemies.find(f=>f.hp && 'kind' in f && !direct.includes(f) && inShape(h,h.dir,f,spec,4))
    if (extra) damage(p,h,extra,power*SKILLS.rallyPower)
  }
  if (direct.length) {
    earnHorn(h, (action==='heavy'||action==='rush'?2:1) + direct.filter(f=>!f.hp).length)
    if (action==='heavy' && s.team.plan.specialty==='berserker') {
      h.hp=Math.min(h.max,h.hp+healAmount(s,SKILLS.rageHeal))
      s.team.rageUntil=s.now+SKILLS.rageTime*60
    }
  }
  if (s.crown && (action==='light' || action==='heavy')) {
    const blades = bladeVolley(s.crown,h,action==='heavy',s.now)
    for (const f of enemies) if (bladeTarget(p,f) && blades.hit(f)) damage(p,h,f,blades.power)
  }
  passGear(p)?.strike(action)
  if (action==='rush') for (let i=0;i<SKILLS.rushSteps;i++) move(h,h.dir,SKILLS.rushStep)
}

// Keyboard auto-attacks only lock in the facing arc. Manual strikes always
// use the player's bearing, even if another target is closer behind them.
function assist(p:PassBattle,enemies:PassActor[],s:PassSkills,angle:number,keyboard:boolean) {
  const shape=attackShape(s,'light')
  let best=Infinity, chosen=-1
  for(let i=0;i<enemies.length;i++){
    const v=enemies[i]
    if(!v.hp || shape.lane && Math.cos(angle-facing(s,v))<.55)continue
    const heading=keyboard && shape.lane ? facing(s,v) : angle
    const blade=s.crown && bladeTarget(p,v) && dist2(s,v)<BLADE_REACH**2 &&
      Math.cos(angle-facing(s,v)) > (keyboard ? .5 : .995)
    if(!blade && !inShape(s,heading,v,shape,hitRadius(p,v)))continue
    const d=i===s.controls.target ? -1 : dist2(s,v)
    if(d<best){best=d;chosen=i}
  }
  s.controls.target=chosen
  if(chosen<0)return null
  const goal=enemies[chosen]
  s.guide={...point(goal),target:true,radius:0}
  return facing(s,goal)
}

function lead(p: PassBattle, cmd: Input, enemies: PassActor[]) {
  const h = p.hero, s = leaderSkills(h), m = s.controls
  reset(h)
  if (h.invulnerable) h.invulnerable--
  s.x=h.x; s.y=h.y; s.hp=h.hp; s.stamina=h.stamina; s.dir=h.dir
  advanceTimers(s,++s.now)
  advanceRecovery(s,m)
  if (!cmd.auto || s.act!=='light' || !isWinding(s)) s.guide=undefined
  if (cmd.press & Button.horn && !s.horn && s.charge>=100) horn(p,s)
  if (!m.regen && s.act!=='block') s.stamina=Math.min(h.cap,s.stamina+STAMINA.regen*STEP)
  controlActions(s,m,cmd,{
    tick:s.now, team:s.team, soloGrowth:true,
    spend:cost=>{
      if (s.stamina<cost) return false
      s.stamina-=cost
      m.regen=.5
      return true
    },
    dash:tier=>{
      passGear(p)?.castRelic('dash')
      effect(p,'dash',h,offset(h,s.dir,DASH),19).amount=tier
    },
    autoAim:(angle,keyboard)=>assist(p,enemies,s,angle,keyboard),
  })
  h.stamina=s.stamina
  h.guard=s.act==='block'
  h.dashWait=Math.ceil(s.dash*60)
  s.echo=Math.max(0,(s.echoUntil??0)-s.now)
  if (s.act==='dash') {
    const d=dashTravel(s.time), steps=Math.ceil(d/10)
    for(let i=0;i<steps;i++)move(h,s.dir,d/steps)
  } else {
    const magnitude=Math.hypot(cmd.dx,cmd.dy)
    let pace=controlledSpeed(s)
    // March with the slowest mobile company. Leave room to recover formation
    // on bends without granting a hidden speed boost to a straggler.
    if(marching(magnitude)){
      for(const u of p.troops)if(u.hp && (p.orders[u.kind]?.order??p.order)==='follow')
        pace=matchPace(pace,magnitude,troopSpeed(u))
    }
    const stride=pace*movementFactor(s)*STEP/Math.max(1,magnitude)
    const dx=cmd.dx*stride+m.knockX*.27, dy=cmd.dy*stride+m.knockY*.27
    if(dx||dy)move(h,Math.atan2(dy,dx),Math.hypot(dx,dy))
  }
  m.knockX*=.73; m.knockY*=.73
  h.moving=s.moving
  h.dir=s.dir
  s.x=h.x; s.y=h.y
  s.time+=STEP
  h.parry=h.guard && !s.parry && s.time<PARRY ? Math.ceil((PARRY-s.time)*60) : 0
  h.dash=s.act==='dash'?Math.max(0,Math.ceil((SKILLS.dodgeTime-s.time)*60)):0
  if (s.act==='dash' && s.time>=SKILLS.dodgeTime && s.time-STEP<SKILLS.dodgeTime) {
    if (s.cleave) cleave(p,enemies,s.cleave===2)
    passGear(p)?.dodge()
  }
  if (isStrike(s.act)) {
    const wind = MOVES[s.act].wind
    h.cooldown=Math.max(0,Math.ceil((wind+recovery(s,s.act,s.team)-s.time)*60))
    if (s.time+1e-8>=wind && s.time-STEP+1e-8<wind) releaseSkill(p,enemies,s,s.act)
  }
}

// Look past casting range so a separated healer can go to the wounded.
// A held healer can cast from their post, but never follows a patient away.
function tend(p: PassBattle, u: PassTroop, allies: PassActor[], leash: number, safe: boolean) {
  const stats = TYPES[u.kind]
  let patient: PassTroop | PassHero | undefined
  let best = 0
  for (const a of allies) {
    if (!a.hp || a.hp >= a.max || !('slot' in a||'weapon' in a)) continue
    const distance = dist2(a, u)
    if (distance > stats.reach**2 && (!leash || !near(a, p.hero, leash))) continue
    // On expedition there is no town infirmary for the commander to
    // retreat to. Preserve the pass's original emergency hero treatment.
    if('weapon' in a){
      const score=1-a.hp/a.max-distance/(7*stats.reach**2)
      if(score>best){best=score;patient=a as PassHero}
      continue
    }
    const v=a as PassTroop
    // Legacy expeditions saved a wound without its clock.
    v.struckAt??=p.tick
    // Outside combat, stay with the patient during recovery. Under fire
    // look for the next untreated casualty instead.
    const score = treatmentScore(u,v,p.tick,distance,p.troops.includes(v),safe&&!!u.cooldown)
    if (score > best) {
      best = score
      patient = v
    }
  }
  if (!patient) return
  if (!u.cooldown && near(u, patient, stats.reach)) {
    if('weapon' in patient){
      patient.hp=Math.min(patient.max,patient.hp+Math.round(stats.damage*servicePower(u)))
      u.cooldown=Math.round(stats.period*60*(p.hero.skills?.buff?p.hero.skills.interval:1))
    }else{
      applyTreatment(u,patient,p.tick)
      u.cooldown=Math.ceil(stats.period*30)*2
    }
    u.swing = 11
    if (patient !== u) u.dir = facing(u, patient)
    effect(p, 'heal', u, patient, 23)
  }
  if (leash && patient !== u && near(patient, p.hero, leash)) return patient
}

function castGift(p:PassBattle, u:PassTroop, allies:PassActor[], enemies:PassActor[]) {
  const c=u.friend!
  if(c.cast && p.tick-c.cast.at>60)delete c.cast
  if(c.wait && --c.wait>0)return
  const h=p.hero
  const opening=h.skills?.opening ?? true
  let targets:Vec[], healed=0
  if(c.gift==='oath'){
    const ward=wardPower(c,opening)
    targets=[]
    for(const v of allies){
      if(!v.hp || v.hp>=v.max || !near(v,u,ward.radius))continue
      if(v===h){
        const cap=opening ? h.max/2 : h.max
        if(h.hp>=cap || !h.skills)continue
        healed=Math.min(cap-h.hp,healAmount(h.skills,ward.hero))
        h.hp+=healed
      }else v.hp=Math.min(v.max,v.hp+ward.allies)
      if(targets.length<12)targets.push(point(v))
    }
  }else{
    const possible=enemies.filter(f=>f.hp && passCombatant(p,f) && near(u,f,giftRange(c)))
    targets=giftPath(c,u,possible,(f,power)=>{
      damage(p,u,f,f===p.boss ? power : Math.round(power*.55))
      if(c.gift==='storm' && f.hp && 'kind' in f){
        const foe=f as PassFoe
        foe.stun=Math.max(foe.stun??0,39)
      }
    })
  }
  if(!targets.length)return
  c.wait=giftDelay(c,opening)
  c.cast={at:p.tick,from:point(u),targets,healed}
}

// The pass has its own bridges, furnace and doors, but the walk to the
// next waypoint obeys the same arrival curve and pace as the home army.
// Store only a single frame of displacement, outside the saved actors.
const strides = new WeakMap<PassActor, Vec>()
function marchTroop(p: PassBattle, u: PassTroop, goal?: Vec) {
  const aim = goal ? (u.below ? forgeWaypoint(u, goal) : waypoint(u, goal)) : u
  const dx = aim.x - u.x, dy = aim.y - u.y, speed = troopSpeed(u)
  const rate = approachRate(Math.hypot(dx, dy), speed, p.tick, u.slowedUntil)
  let vx = dx * rate, vy = dy * rate
  if (!TYPES[u.kind].air && near(u, p.hero, commanderClearance)) {
    const d = Math.sqrt(dist2(u, p.hero)), travel = p.hero.travelDir
    let dir = d ? facing(p.hero, u) : u.slot * 2.4
    // Step to one side when the commander walks through the ranks.
    // Pushing forward instead would pin a soldier to the hero's feet.
    if (p.hero.moving && travel !== undefined && Math.cos(dir-travel) > .4) {
      const side = Math.sin(dir-travel)
      dir = travel + Math.PI/2 * (Math.abs(side) > .05 ? Math.sign(side) : u.slot % 2 ? 1 : -1)
    }
    const push = (commanderClearance - d) * 10
    vx += Math.cos(dir) * push
    vy += Math.sin(dir) * push
  }
  const scale = movementLimit(vx, vy, speed)
  const x = u.x, y = u.y
  u.x += vx * scale * STEP
  u.y += vy * scale * STEP
  if (u.below) onFloor(u)
  else bound(u)
  u.moving = (u.x - x) ** 2 + (u.y - y) ** 2 > 145 * STEP * STEP
  if (u.moving) u.dir = Math.atan2(vy, vx)
  if (p.tick % 2 === 0) {
    let step = strides.get(u)
    if (!step) strides.set(u, step = {x:0,y:0})
    step.x = u.x - x
    step.y = u.y - y
  }
}

// Look for a safe stretch of stone, including a side exit when a vent
// goes off in a doorway. A direct Hold order still takes precedence.
function evadeFurnace(p:PassBattle,u:PassTroop) {
  const danger=p.warnings.find(w=>w.impact-p.tick<=(w.radius+12)*60/troopSpeed(u)+12&&near(u,w,w.radius+12))
  if(!danger)return false
  if(!warningCovers(danger,u))return true
  let goal:Vec|undefined,cost=Infinity
  for(let i=0;i<12;i++){
    const angle=facing(danger,u)+i*Math.PI/6
    const q=offset(danger,angle,danger.radius+15)
    onFloor(q)
    const d=dist2(q,u)
    if(d>=cost||p.warnings.some(w=>warningCovers(w,q)))continue
    goal=q
    cost=d
  }
  if(!goal)return false
  marchTroop(p,u,goal)
  return true
}

let positions: Vec[] = []
function army(p: PassBattle, allies: PassActor[], enemies: PassActor[]) {
  const contacts = new Map<{order: Order; hold: Vec}, PassActor[]>()
  const stop=restStop(p)
  const ranks=p.siege&&p.village&&!p.siege.breach&&near(p.hero,SITES.line,1250)
  const count = p.troops.reduce((n,u) => n + Number(u.hp > 0), 0)
  if (count > positions.length) positions = rankOffsets(count)
  const heading = p.hero.travelDir ?? -.7
  const direction = { x: Math.cos(heading), y: Math.sin(heading) }, radius = guardRadius(count)
  const center = columnCenter(p.hero, direction, radius, true)
  let front=0,rear=0,rank=0
  for (let i = 0; i < p.troops.length; i++) {
    const u = p.troops[i]
    if (!u.hp) {
      if(u.cast)resolveSoldier(p,u,enemies,damage)
      continue
    }
    const slot = positions[rank++]
    reset(u)
    if(u.retiring)u.retiring--
    if(u.cast){
      resolveSoldier(p,u,enemies,damage)
      if(p.outcome)return
      if(u.cast)continue
    }
    if(u.stun){u.stun--; continue}
    soldierWard(p,u,allies)
    if(u.friend)castGift(p,u,allies,enemies)
    if(u.loan)captainCast(p,u,enemies)
    const command = p.orders[u.kind] ?? p
    const {order} = command
    if(u.below&&order!=='hold'&&evadeFurnace(p,u))continue
    const anchor = order === 'hold' ? command.hold : p.hero
    const leash = order === 'hold' ? 125 : order === 'follow' ? 258 :
      p.siege?.started!==undefined&&!p.siege.breach?880:570
    let nearby = contacts.get(command)
    if (!nearby) {
      nearby = enemies.filter(f => f.hp && near(anchor, f, leash))
      contacts.set(command, nearby)
    }
    const stats = TYPES[u.kind]
    const medic = stats.attack === 'heal'
    const threat = medic && order !== 'hold' && target(anchor, nearby, leash)
    const patient = medic ? tend(p, u, allies, order === 'hold' ? 0 : leash, order==='follow'&&!threat) : undefined
    // Issue Charge at the edge of a camp to send the line in first. Hold
    // limits melee pursuit but still allows a volley from the back row.
    const ranged = stats.reach > 90
    const n=ranged?rear++:front++
    // A stray target behind the column mustn't pin an archer in a room
    // that the commander has already left.
    const stand = order === 'hold' || ranged && near(u,anchor,leash)
    const enemy = !medic && !(raider(u.kind)&&u.retiring) &&
      (soldierMark(p,u,nearby,leash+210) || (stand?soldierMark(p,u,enemies,stats.reach,true):undefined))
    if (!enemy) {
      // Rank up facing the citadel. Leave a center aisle for the engine.
      // Counts include soldiers making contact so the back row holds shape.
      const stride = slotFraction(u.slot)
      let home: Vec
      if (threat) {
        // Support the actual front line even before the first casualty.
        const front = patient ?? target(threat,
          p.troops.filter(a => TYPES[a.kind].attack !== 'heal'), Math.sqrt(dist2(threat,anchor))) ?? p.hero
        home = offset(front, facing(threat, front) + (stride-.5), stats.reach*.58)
      } else if (patient) {
        // Stay within reach at the back of the fight. Holding through the
        // cooldown prevents a shuttle back to the hero after every cast.
        if (near(patient, u, stats.reach*.8)) { marchTroop(p,u); continue }
        home = offset(patient, facing(patient,u), stats.reach*.65)
      } else if (stop && order !== 'hold' && !u.name) {
        home = stop === 'village' && u.hp < u.max ? place(INFIRMARY,i) : restPosition(stop,i)
      } else if (ranks) {
        home = {x:anchor.x+(n%2?-1:1)*(57+Math.floor(n%18/2)*41),
          y:anchor.y+(ranged?86:-89)+Math.floor(n/18)*36}
      } else if (order === 'hold' && p.orders[u.kind]) {
        // A detached kind keeps its own fixed post. Moving another rank
        // must not swap a held healer into that rank's position.
        home = place(anchor, i)
      } else if (rearGuard(u.kind) && order === 'follow') {
        home = rearStation(anchor, direction, radius, true, u.slot)
      } else {
        const origin = order === 'follow' ? center : anchor
        home = {x:origin.x + slot.x, y:origin.y + slot.y}
      }
      if (order==='follow' && !p.hero.moving && near(u,p.hero,68) && !near(home,p.hero,30) &&
          segment(p.hero,u,home,26)) {
        const dir=facing(u,home)
        const side=Math.sin(facing(p.hero,u)-dir)<0?-1:1
        home=offset(p.hero,dir+side*Math.PI/2,43)
      }
      if(u.below)onFloor(home)
      else bound(home)
      marchTroop(p,u,home)
      continue
    }
    const range = soldierReach(p,u,enemy)
    if (!near(u, enemy, range)) {
      marchTroop(p,u,enemy)
      continue
    }
    marchTroop(p,u)
    strikeSoldier(p,u,enemy,enemies,damage)
    if(p.outcome)return
  }
}

// Soft separation is local to a crowd. Keep fronts readable when a hundred
// troops charge together, without an all-pairs collision or pathfinding grid.
function spread(actors: PassActor[],spacing=21) {
  const cells = new Map<number, PassActor[]>()
  // Subtract just this walk. Any displacement from another player's
  // knockback stays in the origin and is never capped by walking speed.
  for (const a of actors) if (a.hp && 'slot' in a) {
    const step = strides.get(a)
    if (step) {
      step.x = a.x - step.x
      step.y = a.y - step.y
    } else strides.set(a, point(a))
  }
  for (const a of actors) if (a.hp) {
    const cell = Math.floor(a.y / spacing)*512 + Math.floor(a.x / spacing)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const others = cells.get(cell + i + j*512)
      if (!others) continue
      for (const b of others) {
        const d = dist2(a, b)
        // The siege column needs wider ranks, but an opposing line must
        // still be able to close to a shield's 26-unit weapon reach.
        const gap = ('slot' in a) === ('slot' in b) ? spacing : 21
        if (d > gap*gap) continue
        const push = (gap-Math.sqrt(d))*.22/Math.sqrt(d || 1)
        const x = d ? (a.x-b.x)*push : 1, y = (a.y-b.y)*push
        a.x += x
        a.y += y
        b.x -= x
        b.y -= y
      }
    }
    const queue = cells.get(cell)
    if (queue) queue.push(a)
    else cells.set(cell, [a])
  }
  for (const a of actors) if (a.hp) {
    if(!a.below){
      if (near(a, SITES.outpost, 125)) skirt(a, SITES.outpost)
      else if (near(a, SITES.village, 125)) skirt(a, SITES.village)
      else if (near(a, SITES.east, 125)) skirt(a, SITES.east)
      else if (near(a, SITES.west, 125)) skirt(a, SITES.west)
    }
    if ('slot' in a) {
      const origin = strides.get(a)!
      const x = a.x - origin.x, y = a.y - origin.y
      const scale = movementLimit(x, y, troopSpeed(a as PassTroop) * STEP)
      a.x = origin.x + x * scale
      a.y = origin.y + y * scale
      origin.x = origin.y = 0
    }
    if(a.below)onFloor(a)
    else bound(a)
  }
}

// Soft steering leaves followers a way through a crowded doorway. Snapping
// them back to a wall traps soldiers on the wrong side when recalled.
function skirt(u: PassActor, site: Vec) {
  const dx = u.x-site.x, dy = u.y-site.y+48
  if (u.moving && Math.abs(dx) < 79 && Math.abs(dy) < 45)
    u.x += Math.abs(Math.sin(u.dir)) * (dx < 0 ? -1.6 : 1.6)
}

function defenders(p: PassBattle, allies: PassActor[],other?:PassBattle) {
  for (const f of p.foes) if (f.hp) {
    const field=f.site==='gate'&&!f.detached
    const objective=field?siegeTarget(p,f):undefined
    const rally=f.detached?marchTo(p,f):field?objective??defendGate(p,f):undefined
    if(field&&!rally)continue
    reset(f)
    if (f.stun) { f.stun--; continue }
    if(field&&f.kind==='wolfRider'&&!f.marshal&&p.explore?.snared!==undefined&&p.tick-p.explore.snared<300)continue
    const rider = f.kind === 'wolfRider'
    // Freeing the prisoners draws the actual mounted reserve out of the
    // village. These riders can be intercepted or fought at the pen.
    const sortie = rider && f.site === 'village' && !p.village && p.freedAt !== undefined && p.tick - p.freedAt < 60*16
    const home = rally ?? (sortie ? SITES.pen : f.home)
    const disciplined=field&&rider&&p.tick-p.siege!.started!<(f.marshal?960:560)
    const retreat=f.detached&&p.siege!.command!.force!.order==='recall'
    const search=objective&&objective===p.siege?.gate?190:disciplined?117:field?610:rider?438:368
    const prey = retreat?undefined:objective&&objective===p.siege?.engine?objective:target(f,allies,search)
    if (!prey || !f.detached&&!near(prey, home, field||f.sortie ? 1900 : rider ? 880 : 565)) {
      const march=f.detached&&p.village&&!near(f,home,500)
      approach(f,home,rider?(march?238:167):(march||f.sortie?107:84))
      continue
    }
    const giant = f.kind === 'frostColossus'
    const ranged = f.kind === 'archer'
    if (!near(f, prey, ranged ? 225 : giant ? 73 : 44)) {
      approach(f, prey, rider ? 173 : giant ? 73 : 97)
      continue
    }
    f.dir = facing(f, prey)
    if (f.cooldown) continue
    f.cooldown = ranged ? 130 : giant ? 140 : 90
    f.swing = 11
    effect(p, ranged ? 'arrow' : 'slash', f, prey, giant ? 80 : 37, true)
    const power = (f.marshal?30:ranged ? p.ruins ? 5 : 7 : giant ? 17 : 9)*(p.siege?.mine ? .75 : 1)
    if (prey === p.hero) guard(p, f, power*2)
    else if (prey===other?.hero)guard(other,f,power*2)
    else if(field&&prey!==p.siege!.engine)hurt(prey,power*.63,p.tick)
    else hurt(prey,power,p.tick)
  }
}

function warn(p: PassBattle, kind: PassWarning['kind'], at: Vec, radius: number, delay: number, source?: PassWarning['source']) {
  p.warnings.push({
    ...point(at), kind, source, dir: p.boss.dir, arc: kind === 'sweep' ? Math.PI*1.12 : Math.PI*2,
    at: p.tick, impact: p.tick+delay, radius,
  })
}

function bridgeFire(p: PassBattle, allies: PassActor[]) {
  const b = p.ballista
  if (!b.hp) return
  reset(b)
  if (b.cooldown) return
  // The emplacement can't turn. The ford lets the hero attack its gears
  // from behind, or lead a second detachment around the shield line.
  const a = target(b, allies.filter(u => u.x < b.x - 52 && Math.abs(u.y - b.y) < 164), 642)
  if (!a) return
  warn(p, 'ballista', a, 79, 108, 'bridge')
  warn(p, 'ballista', {x: a.x - 128, y: b.y}, 79, 108, 'bridge')
  b.cooldown = 222
}

function clinic(p: PassBattle, allies: PassActor[]) {
  if (!p.village || p.tick%60) return
  for (const u of allies) if (u.hp && u.hp < u.max && near(u, INFIRMARY, CLINIC_RADIUS)) {
    u.hp = Math.min(u.max, u.hp + Math.ceil(u.max/10))
    effect(p, 'heal', u, u, 34)
  }
}

function towerFire(p: PassBattle, allies: PassActor[]) {
  if(p.siege?.ridge||p.siege?.breach)return
  for (const t of p.towers) {
    reset(t)
    if (!t.hp || t.cooldown) continue
    const a = target(t, allies, 415)
    if (!a) continue
    // The volley targets a position. Draw fire with the hero, pull back
    // on Follow, or send artillery under cover to bring down the tower.
    warn(p, 'tower', a, 99, 87, t.site)
    t.cooldown = p.sally?.won ? 478 : 239
  }
}

function hammer(p: PassBattle,other?:PassBattle) {
  const b = p.boss
  reset(b)
  if (!b.active || !b.hp) return
  if (b.open) { b.open--; return }
  if (p.warnings.some(w => !w.source)) return
  const h = other?.hero.hp&&(!p.hero.hp||dist2(b,other.hero)<dist2(b,p.hero))?other.hero:p.hero
  b.dir = facing(b, h)
  if (b.cooldown) {
    if (!near(b, h, 121) && near(p.foundry?FORGE.guardian:SITES.boss, h, 510)) approach(b, h, b.enraged ? 87 : 54)
    return
  }
  // The hammer locks onto the commander at the start of the windup.
  // K counters a strike, while a dodge lets the player reach its back.
  const wind = b.enraged ? 69 : 94
  const turn = b.cycle++ % 4
  if (turn === 2 || !near(h, b, 341)) {
    warn(p, 'volley', h, 118, wind)
    // Bracket the nearest ranks. Multiple hits from one volley never stack.
    for (const i of [-1, 1]) warn(p, 'volley', offset(b, b.dir+i*1.23, 138), 110, wind)
  } else if (turn === 3) {
    warn(p, 'slam', b, 262, wind+25)
  } else {
    warn(p, 'sweep', b, 235, wind)
  }
}

export function warningCovers(w:PassWarning,u:Vec) {
  return near(w,u,w.radius) &&
    (w.kind !== 'sweep' || Math.cos(facing(w,u)-w.dir) >= Math.cos(w.arc/2))
}

export function facingHammer(p:PassBattle){
  return Math.cos(p.hero.dir-facing(p.boss,p.hero))<-.05
}

function impacts(p: PassBattle,parties:PassParty[]) {
  const b = p.boss
  const hit = new Set<PassTroop>()
  for (const w of p.warnings) {
    if (w.impact !== p.tick) continue
    const strike = w.kind === 'sweep' || w.kind === 'slam'
    const parried = strike && parties.find(({p,watch})=>!watch&&p.hero.hp&&warningCovers(w,p.hero)&&p.hero.parry&&facingHammer(p))?.p
    if (!w.source) {
      b.swing = 11
      b.cooldown = b.enraged ? 51 : 81
      if (parried || w.kind === 'slam') b.open = parried ? 240 : 162
    }
    if (parried) {
      guard(parried, b, 0)
      damage(parried, parried.hero, b, 320)
      effect(parried, 'parry', b, parried.hero, 232)
      continue
    }
    effect(p, 'blast', w, w, w.radius, true)
    const power = p.ruins && !strike ? .7 : 1
    for(const {p:party,watch} of parties){
      if(!watch&&party.hero.hp&&warningCovers(w,party.hero))guard(party, w, (w.kind === 'tower' ? 40 : strike ? 99 : 64)*power)
      for (const u of party.troops) if (u.hp && !hit.has(u) && warningCovers(w,u)) {
        hit.add(u)
        hurt(u,(w.kind==='ballista'?21:strike?15:8)*power,p.tick)
      }
    }
  }
  p.warnings = p.warnings.filter(w => w.impact > p.tick)
}

// While the commander is underground, the rally point replaces the
// commander's position for orders only. Nobody can strike or heal it.
export function stepWatch(p:PassBattle,at:Vec,order:Order){
  p.tick++
  p.effects=p.effects.filter(f=>f.until>p.tick)
  p.warnings=p.warnings.filter(w=>w.impact>p.tick)
  const field:PassBattle={...p,hero:{...p.hero,...at,skills:undefined},orders:{},order,hold:at}
  const troops=p.troops
  advanceSkadi(p,true)
  const active=p.foes.filter(inField)
  const targets:PassActor[]=active.filter(u=>u.hp)
  const train=p.siege?.command?.train
  if(train?.phase==='moving')targets.push(train)
  army(field,troops,targets)
  defenders(field,troops)
  if(p.tick%2===0)spread([...troops,...active],26)
  clinic(field,troops)
}

const inField=(f:PassFoe)=>f.site!=='gate'||f.detached
export function passTargets(p:PassBattle, active = p.siege?.started !== undefined ? p.foes : p.foes.filter(inField)) {
  const siege=p.siege
  const enemies: PassActor[] = active.filter(f => f.hp)
  const train=siege?.command?.train
  if(train?.phase==='moving'&&train.hp)enemies.push(train)
  if (p.ballista.hp) enemies.push(p.ballista)
  if(!siege?.ridge&&!siege?.breach)for (const t of p.towers) if (t.hp) enemies.push(t)
  if(siege?.started !== undefined && siege.gate.hp)enemies.push(siege.gate)
  if (p.boss.active && p.boss.hp) enemies.push(p.boss)
  if(p.companion?.rival){
    if(p.companion.hero?.hp)enemies.push(p.companion.hero)
    for(const u of p.companion.troops)if(u.hp)enemies.push(u)
  }
  return enemies
}

export function stepPass(p: PassBattle, input: Input) {
  if (p.outcome) return
  stepParties([{p,input}])
}

// The two captains see the same moving targets and terrain. Copy only the
// regional state, so leaving the map never moves or adopts the other army.
const terrain=['tick','foes','towers','boss','effects','warnings','ballista','outpost','bridge','ruins','pen','village',
  'siege','sally','litAt','crossedAt','ruinsAt','freedAt','rescuedAt','foundry'] as const
export function shareTerrain(from:PassBattle,to:PassBattle){
  if(from===to)return
  const shift=from.tick-to.tick
  if(Math.abs(shift)>1)for(const u of to.troops){
    Object.assign(u,troopTimers(u,shift))
    if(u.cast){u.cast.at+=shift;u.cast.impact+=shift}
  }
  for(const key of terrain){
    if(from[key]===undefined)delete to[key]
    else (to as Record<typeof key,unknown>)[key]=from[key]
  }
}
export type PassParty={p:PassBattle;input:Input;watch?:{at:Vec;order:Order}}

export function setPassPeer(p:PassBattle,peer:PassBattle|undefined,war:boolean,below=false){
  if(p.companion&&(!peer||p.companion.rival!==war)){
    const s=p.hero.skills
    if(s){
      s.controls.target=-1
      if(s.guide?.target)delete s.guide
    }
    if(!peer||!war){
      for(let i=p.effects.length-1;i>=0;i--)if(p.effects[i].duel)p.effects.splice(i,1)
      // A later war cannot restore the old shot's hostility.
      for(const u of p.troops)if(u.cast)delete u.cast.duel
      for(const q of p.hero.gear?.relics?.signs??[])if(q.kind==='meteor'||q.kind==='echo')q.noDuel=true
    }
  }
  if(peer)p.companion={hero:below?undefined:peer.hero,troops:peer.troops,rival:war}
  else delete p.companion
}

// Advance each hero and command once, but tick the defending army, towers,
// siege engine and boss only once. The winning strike belongs to the party
// that actually dealt it, including a parry or one of their soldiers.
export function stepParties(parties:PassParty[],war=false){
  // Keep the engine with the commander's local militia, even when the
  // second visitor is across the valley. Only combat initiative alternates.
  const first=parties.find(a=>!a.watch&&a.p.troops.some(u=>u.local))??
    parties.find(a=>!a.watch)??parties[0]
  const {p}=first,second=parties.find(a=>a!==first)
  const other=second&&!second.watch?second.p:undefined
  p.tick++
  p.effects = p.effects.filter(f => f.until > p.tick)
  const turns=second&&p.tick%2?[parties[1],parties[0]]:parties
  const allies:PassActor[]=[]
  for(const party of parties){
    const {p:q,input,watch}=party,partner=party===first?second:first
    setPassPeer(q,partner?.p,war,!!partner?.watch)
    shareTerrain(p,q)
    if(!watch){
      allies.push(q.hero)
      passGear(q)?.advance()
      if(input.order)orderPass(q,input.order)
      if(input.interact&&!q.foundry&&!q.outcome)interact(q)
      shareTerrain(q,p)
      if(q.outcome)return
    }
    allies.push(...q.troops)
  }
  const siege=p.siege,field=siege?.started!==undefined
  advanceSkadi(p,parties.some(a=>a.watch))
  const active=field?p.foes:p.foes.filter(inField)
  for(const {p:q,input,watch} of turns){
    shareTerrain(p,q)
    const enemies=passTargets(q,active)
    const friends=!war?allies:watch?q.troops:[q.hero,...q.troops]
    if(watch){
      const {at,order}=watch
      const field={...q,hero:{...q.hero,...at,skills:undefined},orders:{},order,hold:at}
      army(field,friends,enemies.filter(e=>e!==q.boss&&e!==q.ballista&&!q.towers.includes(e as PassTower)))
      shareTerrain(field,q)
    }else if(q.hero.hp){
      lead(q,input,enemies)
      army(q,friends,enemies)
    }
    shareTerrain(q,p)
    if(q.outcome)return
  }
  if(siege&&!first.watch)advanceSiege(p,damage)
  if(field&&siege.engine?.hp&&siege.gate.hp)allies.push(siege.engine)
  defenders(p,allies,other)
  for(const {p:q,watch} of parties)if(!watch&&q.explore&&siege?.flank)springTraps(q)
  if(p.tick%2===0){
    const troops=second?[...p.troops,...second.p.troops]:p.troops
    spread([...troops,...active],!war&&siege&&p.village&&troops.length>55?34:21)
  }
  if(first.watch)p.warnings=p.warnings.filter(w=>w.impact>p.tick)
  else{
    bridgeFire(p, allies)
    towerFire(p, allies)
    hammer(p,other)
    impacts(p,parties)
  }
  clinic(p, allies)
  if (p.sally && !p.sally.won && !p.foes.some(f => f.sortie && f.hp)) {
    p.sally.won = p.tick
    effect(p, 'heal', SITES.village, SITES.village, 265)
  }
  for(const {p:q,input,watch} of parties){
    shareTerrain(p,q)
    if(watch)continue
    if(q.explore){
      if(q.tick%10===0||input.interact)survey(q)
      if(!q.hero.hp)rescue(q)
    }
    if(!q.hero.hp)q.outcome='lost'
  }
}
