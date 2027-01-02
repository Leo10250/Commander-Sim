import { clamp, dist2, STEP, SIDES, type Fighter, type Frame, type Unit, type Vec } from '../game/model'
import { MarchMotion } from './marchMotion'

type Segment = { from: Vec; to: Vec; started: number; tick: number; duration: number; traveled?:number }

// Worker deliveries straddle display frames. Keep the expected tick cadence
// through ordinary delivery jitter, but re-anchor on a pause or a new round.
export function sampleTime(previous: number, ticks: number, arrived: number) {
  const due = previous + ticks * STEP * 1000
  if (ticks <= 0 || ticks > 12 || Math.abs(arrived-due) > 45) return arrived
  return due + (arrived-due) * .125
}

// Integrate the spring's exponential response over a moving target. Treating
// the rider as stationary at the end of each frame changes the gap between
// rider and camera every time a display frame takes a little longer.
export function followAxis(camera:number, target:number, travel:number, seconds:number, direct=0) {
  if (seconds <= 0) return camera
  // Follow part of the travel immediately. This keeps a boosted mount
  // close to its screen anchor while retaining inertia through a turn.
  const t = 11*seconds, ease = -Math.expm1(-t)
  return camera + (target-camera)*ease - travel*((1-direct)*ease/t + ease - 1)
}

// Distance along the visible road, including bends and the return trip.
// A cart that stops or turns in place mustn't keep rolling or play its
// stride in reverse. Keep this state off the simulation and wire frames.
const wheels=new WeakMap<Vec,Segment>()
// Some actors only send positions. Their facing can track a target while
// stationary, so only the interpolated trip should trigger a walking pose.
const headings=new WeakMap<Vec,number>()
export function strideHeading(p:Vec) {
  return headings.get(p)
}
export function wheelTravel(cart:Vec) {
  const leg=wheels.get(cart)
  if(leg?.traveled===undefined)return
  return leg.traveled-Math.sqrt(dist2(leg.to,cart))
}

function sample(p: Vec, leg: Segment, now: number) {
  const t = clamp((now - leg.started) / leg.duration, 0, 1)
  p.x = leg.from.x + (leg.to.x - leg.from.x) * t
  p.y = leg.from.y + (leg.to.y - leg.from.y) * t
}

// The army atlas and the overlays above a recruited companion must use
// exactly the same feet, including on the first frame after a revive.
type Actor = Vec & {hp:number}
export function soldierPosition(u: Actor, before: Actor | undefined, alpha: number): Vec {
  if (!before?.hp || !u.hp || dist2(before, u) >= 100 ** 2) return u
  return { x: before.x + (u.x - before.x) * alpha, y: before.y + (u.y - before.y) * alpha }
}

// Frontier actors move every six ticks. The intervening worker snapshots
// often repeat the destination, so retain the last *distinct* segment.
// Only render copies move. Spells, pickups and attack footprints stay put.
export class FrontierMotion {
  private tracks = new Map<number | string, Segment>()
  private moving: { body: Vec; leg: Segment }[] = []
  private march=new MarchMotion()
  private soldiers: { body: Unit; unit: Unit; before: Unit }[] = []
  private view?: Frame

  accept(f: Frame, previous: Frame | undefined, now: number) {
    const v = f.basin, j = v?.journey, world = v?.frontier
    this.moving.length = this.soldiers.length = 0
    this.view = undefined
    const continuous = previous && previous.round === f.round && previous.basin?.worldSeed === v?.worldSeed &&
      previous.basin?.borderlands === v?.borderlands &&
      f.tick >= previous.tick && f.tick - previous.tick <= 12
    // Keep all troop overlays, including selection rings, on the same
    // interpolated feet as the atlas. Diving actors have their own path.
    const armies: Frame['armies'] = [f.armies[0], f.armies[1]]
    this.march.begin(f.tick,now,!!continuous && f.outcome===null)
    const marchTicks=continuous?f.tick-f.tick%2-(previous.tick-previous.tick%2):0
    if ((continuous || j && world) && f.outcome === null) for (const s of SIDES) {
      const dives = v?.zones.filter(z=>z.kind==='dive' && z.owner===s)
      for (let i = 0; i < f.armies[s].length; i++) {
        const unit = f.armies[s][i], before = previous?.armies[s][i]
        if (!unit.hp) continue
        if (dives?.some(z=>z.source===i) || unit.kind === 'dragon' &&
          previous?.basin?.zones.some(z=>z.kind==='dive' && z.owner===s && z.source===i)) continue
        if(j&&world){
          // Positive keys belong to creature IDs. Army slots are stable by
          // side, including while a player takes direct control of a unit.
          const body=this.march.follow(-1-2*i-s,unit,unit.moving&&!unit.swing,before?.hp?before:undefined,marchTicks)
          if(body!==unit){
            if(armies[s]===f.armies[s])armies[s]=f.armies[s].slice()
            armies[s][i]=body
          }
          continue
        }
        if(!before?.hp || unit.x===before.x && unit.y===before.y)continue
        if (armies[s] === f.armies[s]) armies[s] = f.armies[s].slice()
        const body = armies[s][i] = { ...unit }
        this.soldiers.push({body, unit, before})
      }
    }
    if (!j || !world || f.outcome !== null) {
      if (this.soldiers.length) this.view = {...f, armies}
      this.tracks.clear()
      return
    }
    const last = continuous ? this.tracks : undefined
    this.tracks = new Map()
    const follow = <T extends Vec>(id: number | string, p: T, cart=false,maxTicks=6): T => {
      let leg = last?.get(id)
      const landing = typeof id === 'number' && previous?.basin?.zones.some(z=>z.kind==='dive' && z.source===-id-2)
      if (!leg || landing || dist2(leg.to, p) >= 100 ** 2) {
        leg = { from: p, to: p, started: now, tick: f.tick, duration: 1, traveled:cart?0:undefined }
      } else if (p.x !== leg.to.x || p.y !== leg.to.y) {
        const from = { x: 0, y: 0 }
        sample(from, leg, now)
        // Ordinary creatures can also be present. Their positions change
        // every two ticks, so don't delay them by a full frontier step.
        const ticks = clamp(f.tick - leg.tick, 2, maxTicks)
        const traveled=cart?(leg.traveled??0)-Math.sqrt(dist2(leg.to,from))+Math.sqrt(dist2(from,p)):undefined
        leg = { from, to: p, started: now, tick: f.tick, duration: ticks * STEP * 1000, traveled }
      }
      this.tracks.set(id, leg)
      const moving=leg.from!==leg.to && now<leg.started+leg.duration
      if (!moving && !cart) return p
      const body = { ...p }
      if(cart)wheels.set(body,leg)
      if(moving)this.moving.push({ body, leg })
      return body
    }

    const creatures = v.creatures.map(m => !m.hp?m:m.undead?.ally?
      this.march.follow(m.id,m,!!m.undead.moving):follow(m.id,m))
    const frontier = { ...world, folk: world.folk?.map(u => follow('folk'+u.id, u)) }
    if (world.horde) {
      const packs = world.horde.packs.map(p => follow('band'+p.from+'/'+p.to, p))
      frontier.horde = { ...world.horde, packs }
    }
    const dragon = { ...j.dragon }
    if (dragon.ally) dragon.ally = dragon.mounted || dragon.partnerMounted ? {...dragon.ally} : follow('Ember', dragon.ally)
    if (dragon.warden) dragon.warden = follow('Vesper',dragon.warden)
    const regalia = { ...j.regalia }
    if (regalia.rivalPosition && regalia.holder !== 'rival')
      regalia.rivalPosition = follow('Nyx', regalia.rivalPosition)
    const bearer = creatures.find(m => m.hp && m.id === regalia.mob)
    if (bearer) {
      const leg = this.tracks.get(bearer.id)!
      this.moving.push({ body: regalia, leg })
      if (regalia.holder === 'rival') regalia.rivalPosition = bearer
    }
    const envoy = j.envoy && follow('envoy'+j.envoy.from, j.envoy)
    const militia=j.militia?.map(m=>follow(m.id,m))
    const afterlife=j.afterlife && {...j.afterlife, allies:j.afterlife.allies.map(m=>m.hp?this.march.follow(m.id,m,!!m.undead?.moving):m)}
    const walking=j.walking && (j.walking.aboard || j.walking.partnerAboard ? {...j.walking} : follow('city',j.walking))
    const harvest=j.harvest&&{...j.harvest,machines:j.harvest.machines.map(m=>follow('hardware'+m.id,m))}
    const road=j.road&&{...j.road,bells:j.road.bells?.map(h=>h.runner?
      {...h,runner:follow('runner/'+h.bridge,h.runner)}:h)}
    const diaspora=j.diaspora&&{...j.diaspora,
      members:j.diaspora.members.map(k=>k.resident?{...k,resident:follow('local'+k.resident.id,k.resident)}:k)}
    const vTrade=j.wealth
    const wealth=vTrade&&{...vTrade,
      riches:{...vTrade.riches,fields:vTrade.riches.fields.map((s,i)=>({...s,worker:follow('miner'+i,s.worker)}))},
      princes:{...vTrade.princes,merchants:vTrade.princes.merchants.map(m=>follow('merchant'+m.id,m,true))},
      rush:{...vTrade.rush,crews:vTrade.rush.crews.map(c=>follow('rush'+c.id,c))},
      crown:{...vTrade.crown,patrol:vTrade.crown.patrol&&follow('patrol',vTrade.crown.patrol),
        expedition:vTrade.crown.expedition&&follow('expedition',vTrade.crown.expedition)}}
    const vHeart=j.heart
    const heart=vHeart&&{...vHeart,
      mira:vHeart.mira.stage==='apprentice'?follow('Mira',vHeart.mira):vHeart.mira,
      travelers:vHeart.travelers.map(a=>follow('craft'+a.name,a)),
      wolves:{...vHeart.wolves,lodges:vHeart.wolves.lodges.map(l=>({...l,
        pack:l.pack.map((w,i)=>follow('pack'+l.town+'/'+i,w))}))},
      dragons:{...vHeart.dragons,wings:vHeart.dragons.wings.map(w=>follow('aerie'+w.town,w)),
        keepers:vHeart.dragons.keepers.map(k=>follow('keeper'+k.town,k))},
      gardens:{...vHeart.gardens,teams:vHeart.gardens.teams.map(m=>follow('medic'+m.town,m))}}
    if(heart)frontier.wagons=frontier.wagons.map(w=>w.lift!==undefined?follow('sling'+w.from+'/'+w.to,w):w)
    const travelers=j.wanderers
    const wanderers=travelers && { ...travelers, parties:travelers.parties.map(p=>follow('pathfinder/'+p.name,{
      ...p,
      escort:p.escort.map((r,i)=>follow('rider/'+p.name+'/'+i,r)),
    })) }
    const memory=j.memory?.cart?{...j.memory,cart:follow('relief/'+j.memory.cart.start,j.memory.cart,true)}:j.memory
    // A road report samples the obstruction once a second. Ease its marker
    // independently without moving the destination of a patrol order.
    const support=j.banners?.support
    const banners=j.banners&&support?.blocks.length?{...j.banners,support:{...support,
      blocks:support.blocks.map(b=>follow('block/'+b.town,b,false,18))}}:j.banners
    const journey = { ...j, heart, dragon, regalia, envoy, militia, afterlife, walking, harvest, diaspora, wealth, wanderers, road, memory, banners }
    const war=j.conquest,rival=war?.rival,marshal=rival?.marshal
    if(war&&rival&&marshal?.rider)journey.conquest={...war,rival:{...rival,
      marshal:{...marshal,rider:follow('Vaska',marshal.rider)}}}
    this.view = { ...f, armies, basin: { ...v, frontier, creatures, journey } }
  }

  walking(id: number, tick: number) {
    const leg = this.tracks.get(id)
    return leg && leg.from !== leg.to && tick - leg.tick <= 6
  }

  draw(f: Frame, now: number, alpha: number, rider: Fighter = f.heroes[0], partner = f.partner, residual?: Vec) {
    if (!this.view) return f
    // A controlled mount shares the rider's predicted origin. Independent
    // interpolation would put the dragon's muzzle a packet behind its body.
    const j = this.view.basin?.journey === f.basin?.journey ? undefined : this.view.basin?.journey
    const pilot = j?.dragon.mounted ? rider : j?.dragon.partnerMounted ? partner : undefined
    if (pilot && j?.dragon.ally) {
      j.dragon.ally.x = pilot.x
      j.dragon.ally.y = pilot.y
      j.dragon.ally.dir = pilot.dir
    }
    const driver = j?.walking?.aboard ? rider : j?.walking?.partnerAboard ? partner : undefined
    if (driver && j?.walking) {
      j.walking.x = driver.x
      j.walking.y = driver.y
    }
    for (const { body, leg } of this.moving) {
      sample(body, leg, now)
      if(now<leg.started+leg.duration)
        headings.set(body,Math.atan2(leg.to.y-leg.from.y,leg.to.x-leg.from.x))
      else headings.delete(body)
    }
    this.march.draw(now,alpha,headings,residual)
    for (const { body, unit, before } of this.soldiers) {
      const p = soldierPosition(unit, before, alpha)
      body.x = p.x + (residual?.x ?? 0)
      body.y = p.y + (residual?.y ?? 0)
    }
    return this.view
  }
}
