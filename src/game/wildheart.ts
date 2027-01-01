import { inWoods, stream } from './atlas'
import { Ember } from './ember'
import type { Basin } from './basin'

import { CAMPS, FIELD, MID, clamp, dist2, type Side, type Vec } from './model'
import { Vesper } from './vesper'
import { DragonRider } from './dragonRider'
import { wildPlaces } from './wilderness'

type Wing = Vec & { dir: number }
type Flame = Vec & { at: number; radius: number }
export type WildheartView = {
  nest: Vec
  egg: Vec
  gold: Vec
  plundered?: number
  stage: 'nest' | 'carried' | 'lost' | 'hatched' | 'grown'
  changed: number
  heat: number
  growth: number
  mother?: number
  warden?: Wing
  hunting: boolean
  temper?: 'hunter'|'guardian'|'tempest'
  mounted?: boolean
  partnerOwned?: boolean
  partnerMounted?: boolean
  boarded?: number
  boost?: number
  jet?: Vec & {at:number}
  strike?: Flame
  ally?: Wing
  breath?: Flame
}

// Search outward from the refugee settlement on its bank of the river.
// Avoid the road to the other legend and leave room to kite Vesper.
function roost(b: Basin, crown: Vec) {
  const roll = stream(b.worldSeed ^ 0x682c3e31), start = b.sites[0]
  const occupied = [...b.sites, ...wildPlaces()]
  const left = start.x < MID.x
  let best = -Infinity, choice = { x: 0, y: 0 }
  for (let i = 0; i < 180; i++) {
    const a = roll() * 2 * Math.PI, d = 1650 + roll() * 1000
    const p = {
      x: Math.round(clamp(start.x + d * Math.cos(a), left ? 360 : MID.x + 450, left ? MID.x - 450 : FIELD.width - 360)),
      y: Math.round(clamp(start.y + d * Math.sin(a), 375, FIELD.height - 375)),
    }
    const clearance = Math.min(1, dist2(p, start) / 1540 ** 2, dist2(p, crown) / 1560 ** 2,
      b.journey?.opening ? dist2(p,b.game.heroes[0]) / 1030 ** 2 : 1,
      ...CAMPS.map(q => dist2(p, q) / 1010 ** 2), ...occupied.map(q => dist2(p, q) / 555 ** 2))
    const score = clearance - (inWoods(p) ? .08 : 0)
    if (score > best) { choice = p; best = score }
    if (score >= 1) break
  }
  return choice
}

const position = ({ x, y }: Vec) => ({ x, y })
export class Wildheart {
  readonly view: WildheartView
  private mother:Vesper
  private ember: Ember
  readonly rider: DragonRider
  private last: Vec
  private keeper?: Side
  get owner() { return this.keeper ?? 0 }

  snapshot(): WildheartView {
    const game = this.b.game, v = this.view
    if (!game.kingdoms) return game.visitingPartner && v.mounted ? { ...v, mounted: false, partnerMounted: true } : v
    if (v.stage === 'nest' || v.stage === 'lost') return v
    if (this.owner === game.seatId) return { ...v, partnerOwned: false }
    return { ...v, partnerOwned: true, partnerMounted: v.mounted, mounted: false }
  }

  constructor(private b: Basin, crown: Vec) {
    const nest = roost(b, crown)
    const dam = b.wild.roamer('drake', { x: nest.x + 93, y: nest.y - 58 }, 1740)
    this.last = position(nest)
    this.view = { nest, egg: position(nest), stage: 'nest', changed: 0, heat: 0, growth: 0,
      gold:{x:nest.x+147,y:nest.y-85}, mother: dam.id, hunting: false }
    this.mother=new Vesper(b,dam,this.view)
    this.ember=new Ember(b,this.view)
    this.rider=new DragonRider(b,this.view)
  }

  private change(stage: WildheartView['stage']) {
    this.view.stage = stage
    this.view.changed = this.b.game.tick
  }

  call(){
    if (!this.b.game.kingdoms || this.owner === this.b.game.seatId) this.mother.call()
  }

  advance() {
    const game = this.b.game, v = this.view
    if (!game.kingdoms) return this.update()
    // Only the loose egg can change hands. Once hatched, Ember follows
    // the same captain through death, respawn and reconnect.
    if (v.stage === 'nest' || v.stage === 'lost') {
      const finder = game.nearestHero(0, v.egg)
      if (finder.hp && !finder.back && dist2(finder, v.egg) < 68 ** 2) {
        this.keeper = game.ownerOf(finder)
        this.last = position(finder)
      }
    }
    if (this.keeper === undefined) this.update()
    else game.asCaptain(this.keeper, () => this.update())
  }

  private update() {
    const { b, view: v } = this, h = b.game.heroes[0]
    const stride = h.hp ? Math.min(99, Math.sqrt(dist2(this.last, h))) : 0
    this.last = position(h)
    if ((v.stage === 'nest' || v.stage === 'lost') && h.hp && (!b.game.kingdoms || this.keeper !== undefined) && dist2(h, v.egg) < 68 ** 2) {
      this.change('carried')
      b.game.signal(h, 'egg')
    }
    if (v.stage === 'carried') {
      if (!h.hp) {
        this.change('lost')
        this.keeper = undefined
      }
      else {
        v.egg = position(h)
        v.heat += stride / 3700
      }
    }
    this.mother.advance()
    if (v.stage === 'carried' && h.hp && v.heat >= 1) {
      v.heat = 1
      this.change('hatched')
      // Emerge clear of the rider and the center of the last fireball.
      v.ally = { x: h.x + (h.x < MID.x ? 68 : -68), y: Math.max(34, h.y - 70), dir: h.dir }
      b.game.signal(h, 'hatched')
    }
    if (v.mounted && (!h.hp || h.back || h.slot>=0)) this.rider.land()
    if (v.ally && !v.mounted) this.ember.advance(stride)
    if (v.ally && !v.warden && v.mother!==undefined)this.mother.accept()
    if(v.stage==='grown' && v.changed===b.game.tick)b.teams[0].horn=100
  }
}
