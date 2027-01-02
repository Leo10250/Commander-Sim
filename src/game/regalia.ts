import { stream } from './atlas'
import type { Basin } from './basin'
import type { Mob } from './content'
import { BLADE_REACH, bladeFan, type Crown } from './crown'
import { FIELD, MID, TILT, clamp, dist2, facing, type Side, type Vec } from './model'
import { ground } from './raids'
import { segment } from './weapons'
import { wildPlaces } from './wilderness'

type Volley = NonNullable<Crown['volley']> & { returnFire?: true }
type Hunter = Vec & { hp: number; dir: number }
export type RegaliaView = Vec & {
  holder: 'king' | 'rival' | 'ground' | 'you'
  name: string
  at: number
  mob?: number
  rival: string
  rivalPosition?: Hunter
  bolt?: Vec & { to: Vec; at: number }
  volley?: Volley
  reflected?: Vec & { at: number }
}

const point = ({ x, y }: Vec) => ({ x, y })
const offset = (p: Vec, a: number, r: number) => ({ x: p.x + Math.cos(a)*r, y: p.y + Math.sin(a)*r })
export const hunterHP = 450
export const windup = 60
export const fanWind = (q: Volley) => q.returnFire ? 42 : windup
export const bladeWidth = 20
export const reflection = 540

// Hit tests and the guard cue share the same locked attack lanes.
export function inFan(p: Vec, q: Volley, ends = bladeFan(q)) {
  return dist2(p,q) <= BLADE_REACH**2 && ends.some(end => segment(p,q,end,bladeWidth))
}

// Keep the orbit in step with its hit zones, even with motion effects off.
export function orbit(p: Vec, tick: number, i: number) {
  const a = tick / 40 + i * Math.PI * 2 / 3
  return { x: p.x + Math.cos(a)*65, y: p.y + Math.sin(a)*46/TILT }
}

// Start on the home bank, out of earshot of the wagon and the siege.
function huntingGround(b: Basin) {
  const world = b.frontier!, village = world.towns[1], roll = stream(b.worldSeed ^ 0xe4f65)
  // Give the blade lanes room to read. Overlapping a crater or a
  // roost at spawn makes its warning circles swallow the parry cue.
  const nests = wildPlaces().filter(p=>p.kind==='caldera' || p.kind==='roost' || p.kind==='lair')
  let best = -Infinity, goal: Vec = village
  for (let i = 0; i < 32; i++) {
    const p = offset(village, (i + roll())*Math.PI/16, 2150 + roll()*800)
    p.x = clamp(p.x, village.x < MID.x ? 440 : MID.x + 490, village.x < MID.x ? MID.x - 490 : FIELD.width - 440)
    p.y = clamp(p.y, 440, FIELD.height - 440)
    const score = Math.min(Math.sqrt(dist2(p,village)) - 1300,
      world.view.rescue ? Math.sqrt(dist2(p,b.game.heroes[0])) - 810 : Infinity,
      ...world.towns.map(t => Math.sqrt(dist2(p,t))),
      ...nests.map(t => Math.sqrt(dist2(p,t)) - 240),
      ...world.horde!.packs.map(t => Math.sqrt(dist2(p,t)) - 500))
    if (score > best) { best = score; goal = p }
  }
  return goal
}

// There is one Crown in the world. Veyr and a crowned Nyx are both
// attackable bodies. Bareheaded Nyx is an independent treasure hunter.
export class Regalia {
  readonly view: RegaliaView
  private seat: Vec
  private bearer?: Mob
  private wearer: Side = 0
  private shot = 0
  private next = 0
  private grazed = new WeakMap<Vec, number>()

  constructor(private b: Basin) {
    this.seat = huntingGround(b)
    const king = this.bearer = b.wild.roamer('guard', this.seat, 1920)
    const village = b.frontier!.towns[1], dir = facing(village, king)
    this.view = {
      ...point(king), mob: king.id, name: 'Veyr', holder: 'king', at: b.game.tick,
      rival: 'Nyx', rivalPosition: { ...ground(b, offset(village, dir, 225)), dir, hp: hunterHP },
    }
  }

  trial() {
    // On the trial seed, start on the clear approach north of the grove.
    // The same hunter can still arrive and race you to the Crown.
    const h=this.b.game.heroes[0]
    this.seat=ground(this.b,{x:this.seat.x,y:this.seat.y-335})
    Object.assign(this.view,this.seat)
    Object.assign(this.bearer!,this.seat)
    Object.assign(h,ground(this.b,offset(this.view,Math.PI,410)),{invuln:0,dir:0})
    this.b.survey[0].refresh(this.b,0)
  }

  private walk(actor: Vec & { dir: number }, to: Vec, speed: number) {
    const dest = this.b.navigation.roam(actor,to)
    actor.dir = facing(actor, dest)
    Object.assign(actor, offset(actor, actor.dir, Math.min(speed / 10, Math.sqrt(dist2(actor, dest)))))
    ground(this.b, actor)
  }

  private drop() {
    const { view: v, b } = this
    if (v.holder === 'rival') delete v.rivalPosition
    if (v.holder === 'you') b.game.asCaptain(this.wearer, () => delete b.teams[0].crown)
    v.at = b.game.tick
    v.holder = 'ground'
    v.name = ''
    delete v.mob
    delete v.volley
    this.bearer = undefined
  }

  private claim() {
    const { view: v, b } = this, h = b.game.nearestHero(0,v), n = v.rivalPosition, now = b.game.tick
    if (h.hp && !h.back && dist2(h,v) < 66**2 && !b.wild.sheltered(h,v)) {
      v.holder = 'you'
      v.at = now
      this.wearer = b.game.ownerOf(h)
      b.game.asCaptain(this.wearer, () => {
        b.teams[0].crown = { ...point(v), at: now, blades: 3 }
        b.journey!.report({kind:'duel',relic:'blades'})
      })
      Object.assign(v,point(h))
      b.game.signal(h, 'blades')
    } else if (n && now >= v.at + 78 && dist2(n,v) < 40**2 && !b.wild.sheltered(n,v)) {
      const m = this.bearer = b.wild.roamer('guard', n, 780 + n.hp)
      m.dir = n.dir
      Object.assign(v,point(m))
      this.seat = point(v)
      this.next = now + 42
      v.holder = 'rival'
      v.name = v.rival
      v.mob = m.id
      v.at = now
      v.rivalPosition = m
    }
  }

  // Nyx circles outside the blade ring, sprinting sideways when she
  // sees a fan wind up. Beat her to the prize and she trails you instead.
  private hunt(n: Hunter) {
    const { view: v, b } = this, now = b.game.tick
    const d = dist2(n,v)
    if (v.holder === 'ground') {
      this.walk(n,v,180)
      return
    }
    const foe = this.bearer ?? b.creatures.find(m => m.hp && dist2(m,v) < 230**2 && dist2(n,m) < 300**2)
    if (v.holder === 'you') {
      if (d > 188**2) this.walk(n,v,199)
    } else if (v.volley && v.volley.at > now) {
      this.walk(n, offset(v, facing(v,n) + .24, 177), 192)
    } else if (d > 220**2) this.walk(n,v,95)
    if (!foe || dist2(n,foe) > 275**2 || now < this.shot || b.wild.sheltered(n,foe)) return
    n.dir = facing(n,foe)
    this.shot = now + 84
    v.bolt = { ...point(n), to: point(foe), at: now }
    b.wild.clash(foe, this.bearer ? 132 : 52)
  }

  private fight(m: Mob) {
    const { b, view: v } = this, now = b.game.tick
    // The Crown retains its second volley if Nyx beats Veyr to the draw.
    const duel = !!b.journey?.opening
    // Once the swords have launched a string of ordinary stuns
    // cannot save the line. A parry can, even with an army at your back.
    if (!b.wild.free(m) && !(duel && v.volley && v.volley.at>=now)) {
      if (v.volley && v.volley.at > now - 6) delete v.volley
      return
    }
    const blades = [0,1,2].map(i => orbit(m,now,i))
    const launch = v.volley?.at === now ? v.volley : undefined
    const fan = launch && bladeFan(launch)
    let closest = BLADE_REACH**2, target: Vec | undefined
    const strike = (p: Vec, damage: (power: number) => void) => {
      const d = dist2(m,p)
      if (d > BLADE_REACH**2 || b.wild.sheltered(m,p)) return
      if (d < closest) { closest = d; target = p }
      if (launch && inFan(p, launch, fan)) {
        if(!duel || v.reflected?.at!==now)damage(duel ? launch.returnFire ? 136 : 174 : 114)
      } else if ((!v.volley || v.volley.at + 24 < now) && d < 90**2 &&
          (this.grazed.get(p) ?? 0) <= now && blades.some(t => dist2(t,p) < 25**2)) {
        this.grazed.set(p,now+54)
        damage(24)
      }
    }
    for (const h of b.game.fighters) if (h.hp) strike(h, power => {
      if (b.game.hitHero(h,m,power,9,'projectile') === 'parry' && launch) {
        v.reflected = { ...point(h), at: now }
        const reflect = () => b.wild.damage(m,reflection,h.side,true,true)
        if (!h.side && b.game.partner) b.game.asCaptain(b.game.ownerOf(h),reflect)
        else reflect()
      }
    })
    b.game.army.nearby(m,BLADE_REACH,u => strike(u, power => b.fight.hurt(u,Math.ceil(power*(duel ? .23 : .48)),m)))
    const n = v.rivalPosition
    if (n && n !== m) {
      strike(n, power => { n.hp = Math.max(0,n.hp-power) })
      if (!n.hp) delete v.rivalPosition
    }
    for (const u of b.frontier!.view.folk ?? []) if (u.hp) strike(u, power => { u.hp = Math.max(0,u.hp-power) })
    for (const u of b.creatures) if (u.hp && (u.kind === 'invader' || u.kind === 'chief'))
      strike(u, power => b.wild.clash(u,power))
    // Below half health a second wave fills the gaps in the first.
    // Aim from the first volley, never at the player's new position.
    const first=v.volley
    if (duel && m.hp && m.hp<=m.max/2 && first && !first.returnFire &&
        now===first.at+18 && v.reflected?.at!==first.at) {
      const second={...first,dir:first.dir+.115,returnFire:true as const}
      second.at=now+fanWind(second)
      v.volley=second
      this.next=second.at+54
      return
    }
    if (v.volley && now < v.volley.at + 24) return
    if (target && now >= this.next) {
      m.dir = facing(m,target)
      v.volley = { ...point(m), dir:m.dir, heavy:true, blades:3, hits:[], at:now+windup }
      this.next = now + windup + 54
    } else if (!target) {
      this.walk(m, offset(this.seat, now / 360, 350), 75)
    } else if (closest > 150**2) this.walk(m,target,79)
  }

  advance() {
    const { b, view: v } = this
    if (v.holder === 'you') {
      const h = b.game.captain(this.wearer)
      // On succession the hero's coordinates may already be those of an
      // infantryman across the map. Leave the relic on the last battlefield.
      if (!h.back || b.game.partner || b.wandering(0)) Object.assign(v, point(h))
      if (!h.hp || h.back) this.drop()
    }
    if (this.bearer) {
      if (this.bearer.hp) this.fight(this.bearer)
      Object.assign(v, point(this.bearer))
      if (!this.bearer.hp) this.drop()
    }
    if (v.rivalPosition && v.holder !== 'rival') {
      this.hunt(v.rivalPosition)
      if (this.bearer && !this.bearer.hp) this.drop()
    }
    if (v.holder === 'ground' && b.game.tick > v.at) this.claim()
  }
}
