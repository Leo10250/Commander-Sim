import { TYPES, type Kind, type Weapon } from './content'
import { Button, clamp, dist2, facing, STAMINA, type Input, type Order, type Vec } from './model'
import { attackShape, inShape } from './weapons'
import { bound, waypoint } from './passCrossing'
import { rescue, restPosition, restStop, springTraps, survey, type Exploration } from './passExplore'
import { INFIRMARY, SITES, type PassSite, type PassSupport } from './passRegion'
import { advanceSiege, defendGate, fireHeart, launchSiege, muster, secureSite, siegeGoal, siegeKill, type Siege } from './passSiege'

export { SITES, type PassSite } from './passRegion'

// The pass is its own 60 Hz playfield. All positions, cooldowns and warnings
// are data, so a save taken during a hammer swing can replay the same strike.
export type PassLeader = { hp: number; max: number; stamina: number; cap: number; weapon: Weapon }
export type PassSoldier = { slot: number; name?: string; kind: Kind; hp: number; max: number }
export type PassActor = Vec & {
  hp: number; max: number; dir: number; moving: boolean; swing: number; hurt: number; cooldown: number
}
export type PassHero = PassActor & PassLeader & {
  guard: boolean; dash: number; dashWait: number; parry: number; invulnerable: number
}
export type PassTroop = PassActor & PassSoldier & { kills: number; local?:true }
export type PassFoe = PassActor & { kind: Kind; site: PassSite; home: Vec; sortie?: true; marshal?:true; pack?:true }
export type PassTower = PassActor & { site: 'west' | 'east' }
export type PassBoss = PassActor & { active: boolean; open: number; enraged: boolean; cycle: number }
export type PassWarning = Vec & {
  kind: 'sweep' | 'slam' | 'volley' | 'tower' | 'ballista'
  source?: 'west' | 'east' | 'bridge' | 'gate'
  dir: number; arc: number; radius: number; at: number; impact: number
}
export type PassEffect = Vec & {
  kind: 'slash' | 'arrow' | 'parry' | 'heal' | 'blast' | 'dash' | 'nova' | 'shell' | 'breach'
  at: number; until: number; to: Vec; radius: number; enemy: boolean
}
export type PassBattle = {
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
const actor = (at: Vec, hp: number): PassActor => ({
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
  if (p.outcome || p.boss.active) return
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

function effect(p: PassBattle, kind: PassEffect['kind'], from: Vec, to: Vec, radius: number, enemy = false) {
  const life = kind === 'heal' || kind === 'parry' ? 27 : kind === 'blast' ? 20 : 11
  p.effects.push({ ...point(from), to: point(to), kind, at: p.tick, until: p.tick+life, radius, enemy })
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
  u.x += Math.cos(dir)*distance
  u.y += Math.sin(dir)*distance
  bound(u)
}

function approach(u: PassActor, goal: Vec, speed: number) {
  if (!near(u, goal, 4)) move(u, facing(u, waypoint(u, goal)), speed/60)
}

function hurt(u: PassActor, power: number) {
  u.hp = Math.max(0, u.hp - Math.round(power))
  u.hurt = 9
}

function damage(p: PassBattle, from: PassTroop | PassHero, enemy: PassActor, strength: number) {
  if(!enemy.hp)return
  let amount = strength * (p.village ? 1.35 : 1)
  if(enemy===p.siege?.gate&&strength<500)amount*=.52
  if (enemy === p.ballista && from.x > enemy.x) amount *= 3
  if (enemy === p.boss && !p.boss.open) {
    // Its breastplate faces the next hammer blow. A detachment behind it can
    // still cut the exposed joints while the commander draws its attention.
    amount *= Math.cos(facing(enemy, from) - enemy.dir) > -.15 ? .10 : .48
  }
  hurt(enemy, Math.max(1, amount))
  if (enemy === p.boss && !p.boss.enraged && enemy.hp <= enemy.max*.5) {
    // A second front opens at half health. Falling back on the crew to
    // break the ambush is safer than leaving the archers undefended.
    p.boss.enraged = true
    p.boss.open = 0
    p.boss.cooldown = 102
    effect(p, 'blast', p.boss, p.boss, 168, true)
    for (let i = 0; i < 8; i++) {
      const home = offset(p.boss, i*Math.PI/4, 278)
      bound(home)
      const kind = i % 2 ? 'axe' : 'archer'
      p.foes.push({ ...actor(home, 162), kind, site: 'boss', home, cooldown: 74 })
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

function guard(p: PassBattle, from: Vec, power: number) {
  const h = p.hero
  if (h.invulnerable || h.dash) return
  if (h.parry) {
    h.invulnerable = 18
    h.stamina = Math.min(h.cap, h.stamina + 18)
    effect(p, 'parry', h, from, 120)
    if(p.siege?.heart)p.siege.charged=true
    for (const f of p.foes) if (f.hp && (f.site!=='gate'||p.siege?.started!==undefined) && near(h, f, 124)) {
      damage(p,h,f,95)
      f.cooldown = Math.max(f.cooldown, 66)
    }
    return
  }
  if (h.guard && h.stamina >= STAMINA.guard) {
    h.stamina -= STAMINA.guard
    power *= .2
  }
  hurt(h, power)
  h.invulnerable = 15
}

function lead(p: PassBattle, cmd: Input, enemies: PassActor[]) {
  const h = p.hero
  reset(h)
  if (h.invulnerable) h.invulnerable--
  if (h.dashWait) h.dashWait--
  if (h.parry) h.parry--
  const held = cmd.held | cmd.press
  const direction = cmd.dx || cmd.dy ? Math.atan2(cmd.dy, cmd.dx) : undefined
  if (cmd.press & Button.dash && !h.dashWait && h.stamina >= STAMINA.dash) {
    h.stamina -= STAMINA.dash
    h.dash = 12
    h.dashWait = 28
    h.dir = direction ?? cmd.aim ?? h.dir
    h.parry = 0
    effect(p, 'dash', h, offset(h, h.dir, 130), 19)
  }
  h.guard = false
  if (h.dash) {
    move(h, h.dir, 11)
    h.dash--
    h.invulnerable = 2
    return
  }
  if (cmd.press & Button.block && h.stamina >= STAMINA.parry) {
    h.parry = 14
    h.stamina -= STAMINA.parry
  }
  h.guard = !!(held & Button.block) || !!h.parry
  if (!h.guard) h.stamina = Math.min(h.cap, h.stamina + STAMINA.regen/60)
  if (direction !== undefined) move(h, direction, (h.guard ? 95 : 170)/60)
  if (cmd.aim !== null) h.dir = cmd.aim
  if (h.guard || h.cooldown || !(held & Button.attack) && !cmd.auto) return
  const spec = attackShape({ weapon: h.weapon, back: 0 }, 'light')
  const aim = target(h, enemies, spec.reach+52)
  if (!aim && cmd.auto && !(held & Button.attack)) return
  if (aim) h.dir = facing(h, aim)
  h.cooldown = Math.round((spec.wind + spec.recovery)*60)
  h.swing = 11
  const arrow = h.weapon === 'bow'
  const s=p.siege
  if(s?.charged)fireHeart(p,enemies,damage)
  else if(s?.heart===3&&aim)s.embers++
  effect(p, arrow ? 'arrow' : 'slash', h, arrow && aim ? aim : offset(h, h.dir, spec.reach), spec.reach)
  for (const f of enemies) {
    if (f.hp && (!arrow || !aim || f === aim) && inShape(h, h.dir, f, spec, f === p.boss ? 54 : 20))
      damage(p, h, f, spec.damage)
  }
}

function tend(p: PassBattle, u: PassTroop, allies: PassActor[]) {
  if (u.cooldown) return
  const stats = TYPES[u.kind]
  let patient: PassActor | undefined
  for (const a of allies) {
    if (!a.hp || a.hp >= a.max || !near(a, u, stats.reach)) continue
    if (!patient || a.hp/a.max < patient.hp/patient.max) patient = a
  }
  if (patient) {
    patient.hp = Math.min(patient.max, patient.hp + stats.damage)
    u.cooldown = Math.round(stats.period*60)
    u.swing = 11
    effect(p, 'heal', u, patient, 23)
  }
}

function army(p: PassBattle, allies: PassActor[], enemies: PassActor[]) {
  const contacts = new Map<{order: Order; hold: Vec}, PassActor[]>()
  const stop=restStop(p)
  const ranks=p.siege&&p.village&&!p.siege.breach&&near(p.hero,SITES.line,1250)
  let front=0,rear=0
  for (let i = 0; i < p.troops.length; i++) {
    const u = p.troops[i]
    if (!u.hp) continue
    reset(u)
    const command = p.orders[u.kind] ?? p
    const {order} = command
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
    if (medic) tend(p, u, allies)
    // Issue Charge at the edge of a camp to send the line in first. Hold
    // limits melee pursuit but still allows a volley from the back row.
    const ranged = stats.reach > 90
    const n=ranged?rear++:front++
    const enemy = !medic && (target(u, nearby, leash+210) ||
      (ranged || order === 'hold' ? target(u, enemies, stats.reach) : undefined))
    if (!enemy) {
      // Rank up facing the citadel. Leave a center aisle for the engine.
      // Counts include soldiers making contact so the back row holds shape.
      const home = stop&&order!=='hold'&&!u.name?
        stop==='village'&&u.hp<u.max?place(INFIRMARY,i):restPosition(stop,i):
        ranks?{x:anchor.x+(n%2?-1:1)*(57+Math.floor(n%18/2)*41),
        y:anchor.y+(ranged?86:-89)+Math.floor(n/18)*36}:place(anchor, i)
      bound(home)
      const pace = near(home, u, 130) ? 186 : 234
      approach(u, home, pace*clamp(stats.speed, .92, 1.18))
      continue
    }
    const range = Math.max(37, stats.reach) + (enemy === p.boss ? 48 : 6)
    if (!near(u, enemy, range)) {
      approach(u, enemy, (order === 'charge' ? 180 : 156)*stats.speed)
      continue
    }
    u.dir = facing(u, enemy)
    if (u.cooldown) continue
    u.cooldown = Math.round(stats.period*60)
    u.swing = 11
    effect(p, ranged ? 'arrow' : 'slash', u, enemy, ranged ? 12 : 32)
    const siege = stats.attack === 'shell' || stats.attack === 'ram'
    const power = stats.damage * (u.name ? 1.5 : 1)
    damage(p, u, enemy, siege && (enemy === p.ballista || enemy===p.siege?.gate || p.towers.some(t => t === enemy)) ? power*6 : power)
  }
}

// Soft separation is local to a crowd. Keep fronts readable when a hundred
// troops charge together, without an all-pairs collision or pathfinding grid.
function spread(actors: PassActor[],spacing=21) {
  const cells = new Map<number, PassActor[]>()
  for (const a of actors) if (a.hp) {
    const cell = Math.floor(a.y / spacing)*512 + Math.floor(a.x / spacing)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const others = cells.get(cell + i + j*512)
      if (!others) continue
      for (const b of others) {
        const d = dist2(a, b)
        if (d > spacing*spacing) continue
        const push = (spacing-Math.sqrt(d))*.22/Math.sqrt(d || 1)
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
    if (near(a, SITES.outpost, 125)) skirt(a, SITES.outpost)
    else if (near(a, SITES.village, 125)) skirt(a, SITES.village)
    else if (near(a, SITES.east, 125)) skirt(a, SITES.east)
    else if (near(a, SITES.west, 125)) skirt(a, SITES.west)
    bound(a)
  }
}

// Soft steering leaves followers a way through a crowded doorway. Snapping
// them back to a wall traps soldiers on the wrong side when recalled.
function skirt(u: PassActor, site: Vec) {
  const dx = u.x-site.x, dy = u.y-site.y+48
  if (u.moving && Math.abs(dx) < 79 && Math.abs(dy) < 45)
    u.x += Math.abs(Math.sin(u.dir)) * (dx < 0 ? -1.6 : 1.6)
}

function defenders(p: PassBattle, allies: PassActor[]) {
  for (const f of p.foes) if (f.hp) {
    const field=f.site==='gate'
    const rally=field?defendGate(p,f):undefined
    if(field&&!rally)continue
    reset(f)
    if(field&&f.kind==='wolfRider'&&!f.marshal&&p.explore?.snared!==undefined&&p.tick-p.explore.snared<300)continue
    const rider = f.kind === 'wolfRider'
    // Freeing the prisoners draws the actual mounted reserve out of the
    // village. These riders can be intercepted or fought at the pen.
    const sortie = rider && f.site === 'village' && !p.village && p.freedAt !== undefined && p.tick - p.freedAt < 60*16
    const home = rally ?? (sortie ? SITES.pen : f.home)
    const disciplined=field&&rider&&p.tick-p.siege!.started!<(f.marshal?960:560)
    const prey = target(f, allies, disciplined?117:field ? 610 : rider ? 438 : 368)
    if (!prey || !near(prey, home, field||f.sortie ? 1900 : rider ? 880 : 565)) {
      approach(f, home, rider ? 167 : f.sortie ? 107 : 84)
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
    else if(field&&prey!==p.siege!.engine)hurt(prey,power*.63)
    else hurt(prey, power)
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

function hammer(p: PassBattle) {
  const b = p.boss
  reset(b)
  if (!b.active || !b.hp) return
  if (b.open) { b.open--; return }
  if (p.warnings.some(w => !w.source)) return
  const h = p.hero
  b.dir = facing(b, h)
  if (b.cooldown) {
    if (!near(b, h, 121) && near(SITES.boss, h, 510)) approach(b, h, b.enraged ? 87 : 54)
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

function impacts(p: PassBattle) {
  const b = p.boss, h = p.hero
  const hit = new Set<PassTroop>()
  for (const w of p.warnings) {
    if (w.impact !== p.tick) continue
    const covers = (u: Vec) => near(w, u, w.radius) &&
      (w.kind !== 'sweep' || Math.cos(facing(w, u)-w.dir) >= Math.cos(w.arc/2))
    const strike = w.kind === 'sweep' || w.kind === 'slam'
    const parried = strike && covers(h) && h.parry
    if (!w.source) {
      b.swing = 11
      b.cooldown = b.enraged ? 51 : 81
      if (parried || w.kind === 'slam') b.open = parried ? 240 : 162
    }
    if (parried) {
      guard(p, b, 0)
      damage(p, h, b, 320)
      effect(p, 'parry', b, h, 232)
      continue
    }
    effect(p, 'blast', w, w, w.radius, true)
    const power = p.ruins && !strike ? .7 : 1
    if (covers(h)) guard(p, w, (w.kind === 'tower' ? 40 : strike ? 99 : 64)*power)
    for (const u of p.troops) if (u.hp && !hit.has(u) && covers(u)) {
      hit.add(u)
      hurt(u, (w.kind === 'ballista' ? 21 : strike ? 15 : 8)*power)
    }
  }
  p.warnings = p.warnings.filter(w => w.impact > p.tick)
}

export function stepPass(p: PassBattle, input: Input) {
  if (p.outcome) return
  p.tick++
  p.effects = p.effects.filter(f => f.until > p.tick)
  if (input.order) orderPass(p, input.order)
  if (input.interact) interact(p)
  const allies:PassActor[] = [p.hero, ...p.troops]
  const siege=p.siege,field=siege?.started!==undefined
  const active=field?p.foes:p.foes.filter(f=>f.site!=='gate')
  const enemies: PassActor[] = active.filter(f => f.hp)
  if (p.ballista.hp) enemies.push(p.ballista)
  if(!siege?.ridge&&!siege?.breach)for (const t of p.towers) if (t.hp) enemies.push(t)
  if(field&&siege.gate.hp)enemies.push(siege.gate)
  if (p.boss.active) enemies.push(p.boss)
  lead(p, input, enemies)
  army(p, allies, enemies)
  if (p.outcome) return
  if(siege)advanceSiege(p,damage)
  if(field&&siege.engine?.hp&&siege.gate.hp)allies.push(siege.engine)
  defenders(p, allies)
  if(p.explore&&siege?.flank)springTraps(p)
  if (p.tick % 2 === 0) spread([...p.troops, ...active],siege&&p.village&&p.troops.length>55?34:21)
  bridgeFire(p, allies)
  towerFire(p, allies)
  hammer(p)
  impacts(p)
  clinic(p, allies)
  if (p.sally && !p.sally.won && !p.foes.some(f => f.sortie && f.hp)) {
    p.sally.won = p.tick
    effect(p, 'heal', SITES.village, SITES.village, 265)
  }
  if(p.explore){
    if(p.tick%10===0||input.interact)survey(p)
    if(!p.hero.hp)rescue(p)
  }
  if (!p.hero.hp) p.outcome = 'lost'
}
