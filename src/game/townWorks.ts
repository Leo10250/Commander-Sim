import { projectMaterial as material, buildSeconds as duration } from './buildQueue'
import { BANK } from './atlas'
import type { Basin } from './basin'
import { TYPES } from './content'
import type { FrontierTown } from './frontier'
import { townPlots, urbanPlot } from './townLots'
import { enemyKingdom } from './kingdomCombat'
import { obstaclesNear } from './landscape'
import { dist2, FIELD, MID, type Vec } from './model'
import { healAmount, maxHealth } from './vitals'
import { stock, type Good } from './wealth'
import { advanceUpgrade, carried, crewBusy, pay } from './estates'
import { care, RESCUE_THRESHOLD, routineCare, towerStats, wardens, type Improvement } from './estateRules'

export const projectKinds = ['tower', 'barracks', 'infirmary'] as const
export type ProjectKind = typeof projectKinds[number]

export type Project = Vec & Improvement & {
  town: number; kind: ProjectKind; start: number; done: number; cost?: Good; paused?: number
}
export type TownOffer = {
  town: number; kind: ProjectKind; site: Vec; seconds: number; stock: number; cost?: Good
  reason?: 'danger' | 'first' | 'busy' | 'built' | 'stock' | 'reserved' | 'site'
  project?: Project; carried?:number
}

// Keep the square, the workshop road to the southeast and the southern
// council approach clear. Prefer the two back corners and the high ground.
const lots = [[190,-121],[-190,-121],[265,124],[-265,124],[163,-243],[-163,-243],
  [290,-95],[-290,-95],[256,215],[-256,215],[0,-233],[0,-312],[185,-30],[-185,-30]]

export function plot(b: Basin, t: FrontierTown, works: readonly Vec[], hall=false, preferred:number[][]=[],
    use:'farm'|'work'|'local'=hall||preferred.length?'local':'work') {
  if(t.site>=0){
    const site=urbanPlot(b,t,use,townPlots(b,t),works)
    if(site)return site
  }
  const open = (p: Vec, margin: number) => {
    if (p.x < 68 || p.x > FIELD.width - 68 || p.y < 130 || p.y > FIELD.height - 48 ||
        (p.x - MID.x)*Math.sign(t.x - MID.x) < BANK + 50) return false
    if (works.some(w => dist2(w, p) < 156**2) || b.journey!.heart.homes.some(h => dist2(h, p) < 148**2) ||
        b.buildings.some(s => !s.vacant && dist2(s, p) < 77**2)) return false
    if (obstaclesNear(p, margin).length || b.navigation.separated(t, p, 0)) return false
    const check = { ...p }
    b.constrain(check, 0)
    return dist2(p, check) < 1
  }
  // The first lots in the square remain available for the player's own
  // defenses even when the residents have already built outside the gate.
  const local=t.life?.projects
  const farm=b.journey!.opening?.estate?.farms.find(p=>p.town===t.id)
  if(farm)works=[...works,farm]
  const forge=b.journey!.pass?.forge
  if(forge?.town===t.id)works=[...works,forge]
  const road=b.journey!.pass?.road
  if(road?.town===t.id)works=[...works,road.stall]
  for(const l of b.journey!.pass?.letters??[])if(l.town===t.id)works=[...works,l.site]
  if(local?.length)works=[...works,...local]
  // Put a captain's hall by a side entrance, visible on the approach
  // from the main road even after the central square fills with houses.
  for (const [x,y] of [...preferred,...(hall ? [[352,-78],[-352,-78],[302,66],[-302,66],...lots] : lots)]) {
    const p = { x: t.x+x, y: t.y+y }
    if (open(p, 56)) return p
  }
  // A tree line, river bend or wall can leave a town only one clear side.
  for (const r of (preferred.length?[233,301,161,395,455]:[233,301,161])) for (let i = 0; i < 24; i++) {
    const a = Math.PI * i/12
    const p = { x: t.x+Math.round(r*Math.sin(a)), y: t.y-Math.round(r*Math.cos(a)) }
    if (open(p, 36)) return p
  }
}

export class TownWorks {
  readonly projects: Project[] = []
  private next = new WeakMap<Project, number>()
  constructor(private b: Basin) {}
  private get j() { return this.b.journey! }
  private get now() { return this.b.game.tick }

  // Frontier ownership is refreshed every six ticks. Validate the actual
  // banner too, so an order cannot spend stores in the gap after capture.
  held(t: FrontierTown) {
    const banner = t.site >= 0 ? this.b.sites[t.site] : this.b.wilderness[t.wild]
    return t.owner === 0 && banner.owner === 0 && (!this.b.realms || this.b.realms.held(t)) &&
      !t.orcs && !this.j.unliving.occupied(t)
  }
  private choices(t: FrontierTown): TownOffer[] {
    if (!this.held(t)) return []
    const id = t.id, local = this.projects.filter(p => p.town === id)
    const free = !this.projects.length && id === this.j.seat && id === this.j.opening!.town
    const site = local.length < projectKinds.length ? plot(this.b, t, [...this.projects,...(this.j.stewards??[]),...(this.j.memory?.districts??[])]) : undefined
    const busy = crewBusy(this.b,id), bag = carried(this.b,t)
    const market = this.j.nations
    return projectKinds.map((kind): TownOffer => {
      const project = local.find(p => p.kind === kind)
      const cost = project ? project.cost : free ? undefined : material[kind]
      const count = cost ? stock(market.view.stores[id], cost) : 0
      const extra = cost ? bag?.[material[kind]]??0 : 0
      const reason = project ? 'built' : !free && !this.projects.length ? 'first' :
        t.danger ? 'danger' : busy ? 'busy' : !site ? 'site' :
        cost && !extra && market.crown.needs(id, cost) ? 'reserved' : cost && !count && !extra ? 'stock' : undefined
      return { town:id, kind, site:project ?? site ?? {x:t.x, y:t.y}, reason, project,
        seconds:cost ? duration[kind] : 6, cost, stock:count, carried:extra||undefined }
    })
  }
  get offers() {
    return this.b.frontier!.towns.flatMap(t => this.choices(t))
  }
  // Keep a single copy for construction. Other uses (healing, smithing,
  // recruiting or a royal tribute) may still spend it from the same store.
  needs(town: number, good: Good) {
    const t = this.b.frontier!.towns[town]
    return !!t && this.held(t) && (this.projects.length > 0 || this.j.seat !== town) &&
      projectKinds.some(kind => material[kind] === good &&
        !this.projects.some(p => p.town === town && p.kind === kind))
  }
  supplied(town: number, cost: Good, from: number) {
    if (!this.needs(town, cost)) return
    const choice = this.choices(this.b.frontier!.towns[town]).find(q => q.cost === cost && !q.reason)
    if (choice) this.j.report({kind:'works', state:'supplied', town, cost, from, project:choice.kind})
  }
  start(kind: ProjectKind, town: number, queued=false) {
    // Losing a capital in rival play can leave only unfunded plans.
    // Let the replacement capital start its grant before those plans.
    if(!queued&&this.projects.length&&this.j.opening?.queue?.towns[town]?.items.length)return false
    const t = this.b.frontier!.towns[town]
    if (!t) return false
    const order = this.choices(t).find(q => q.kind === kind)
    if (!order || order.reason) return false
    const { cost, seconds, site } = order
    if (cost && !pay(this.b,t,{[cost]:1},queued)) return false
    const p: Project = { ...site, kind, town, cost, start:this.now, done:this.now + seconds*60 }
    this.projects.push(p)
    this.j.report(cost ? {kind:'works', state:'started', town, cost, project:kind} :
      {kind:'build', town, project:kind})
    this.j.stand.emit('pledge', p, t, p, 0, 54, 24, 75, 0)
    return true
  }

  // One cooldown per building. Only the original commission contributes to
  // the opening defense result, even if another town is already firing.
  advance() {
    let help = 0
    for (const p of this.projects) {
      const t = this.b.frontier!.towns[p.town]
      const report = (state: 'paused'|'resumed'|'ready') => {
        if (p.cost) this.j.report({kind:'works', state, town:p.town, project:p.kind, cost:p.cost})
      }
      const owned=this.held(t)
      if(advanceUpgrade(this.b,p,owned&&!t.danger))this.next.delete(p)
      if (!owned) {
        if (p.paused === undefined) {
          p.paused = this.now
          this.next.delete(p)
          report('paused')
        }
        continue
      }
      if (p.paused !== undefined) {
        if (p.paused < p.done) {
          const delay = this.now-p.paused
          p.start += delay
          p.done += delay
        }
        delete p.paused
        report('resumed')
      }
      if (this.now < p.done) continue
      if (p.cost && !this.next.has(p) && this.now-p.done < 6) {
        report('ready')
        this.j.stand.emit('pledge', p, p, t, 0, 60, 21, 112, 0)
      }
      const amount = this.defend(p, t)
      if (!p.cost) help = amount
    }
    return help
  }

  private defend(p: Project, t: FrontierTown) {
    // The accelerated coronation checkpoint already has a quest tower.
    // Moonwell's active construction queue owns the actual bridge defence.
    if (p.kind === 'tower' && this.b.starAge?.works && t.id === this.j.seat) return 0
    if (this.now < (this.next.get(p) ?? 0)) return 0
    const b = this.b
    this.next.set(p, this.now + 24)
    if (p.kind === 'barracks') {
      if (!t.danger || this.now - p.done < 6) {
        const stats=wardens[p.level==='bastion'||p.level==='muster'||p.level==='barracks'?p.level:'base']
        this.next.set(p, this.now + stats.replace*60)
        return b.frontier!.roadsfolk!.postWardens(t, p, stats.count, stats.hp)
      }
    } else if (p.kind === 'tower') {
      const enemy=b.game.heroes[1]
      const stats=towerStats[p.level==='tower'||p.level==='marksman'||p.level==='volley'?p.level:'base']
      const targets:(Vec&{hp:number})[]=[]
      const valid=(u:Vec&{hp:number})=>u.hp>0&&dist2(u,t)<stats.range**2&&
        !b.fight.blocked(p,u,0,undefined,t.site>=0?t.site:undefined)
      for(const m of b.creatures)if(!m.militia?.friendly&&!m.undead?.ally&&valid(m))targets.push(m)
      if(valid(enemy))targets.push(enemy)
      b.game.army.nearby(t,stats.range,u=>{if(!u.captive&&!u.recovering&&valid(u))targets.push(u)},1)
      const rival=enemyKingdom(b,t)
      if(rival!==undefined){
        const leader=b.game.captain(rival)
        if(valid(leader))targets.push(leader)
        b.game.army.nearby(t,stats.range,u=>{
          if(u.captain===rival&&!u.captive&&!u.recovering&&valid(u))targets.push(u)
        },0)
      }
      if(p.level==='marksman')targets.sort((a,c)=>c.hp-a.hp)
      else if(p.level==='volley')targets.sort((a,c)=>dist2(a,t)-dist2(c,t))
      let fired=0
      for(const target of targets.slice(0,p.level==='volley'?3:1)){
        if(b.fight.warn('towerShot',0,p,target,stats.radius,stats.delay,stats.damage,undefined,undefined,
          p.level==='marksman'))fired++
      }
      if(fired)this.next.set(p,this.now+stats.cooldown)
      return fired
    } else {
      const stats=care[p.level==='infirmary'||p.level==='hospice'||p.level==='rescue'?p.level:'base']
      let restored = 0
      const heal = (u: Vec & {hp: number}, max: number, amount: number) => {
        if (!u.hp || u.hp >= max || dist2(u, t) > stats.radius ** 2) return
        if(p.level==='rescue'&&u.hp>max*RESCUE_THRESHOLD)amount=routineCare(amount)
        restored += Math.min(max-u.hp, amount)
        u.hp = Math.min(max, u.hp + amount)
      }
      for(const h of b.game.fighters)
        if(!h.side&&!h.back&&h.slot===-1&&(!b.realms||h===b.game.heroes[0]))heal(h,maxHealth(h),healAmount(h,stats.hero))
      b.game.army.nearby(t,stats.radius,u=>{
        if(!b.realms||b.realms.mine(u))heal(u,TYPES[u.kind].hp,stats.amount)
      },0)
      for(const guard of b.frontier!.view.folk??[])
        if(guard.posted&&guard.home===t.id)heal(guard,guard.max,stats.amount)
      if (restored) {
        this.j.stand.emit('mend', p, p, t, 0, 48, 18, stats.radius, 0)
        this.next.set(p, this.now + stats.period)
      }
      return restored
    }
    return 0
  }
}
