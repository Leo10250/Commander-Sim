import { atlas } from './atlas'
import { DAY_SECONDS, warSeason } from './campaignTime'
import { Empire } from './empire'
import { rival, rivalBranch } from './rivals'
import { hasAlarm } from './kingdom'
import { wildPlaces, wildTier } from './wilderness'
import { destination, reviewGoal } from './squads'
import { RouteAtlas } from './routes'
import { futileRaid, planRaid, threatenedProducer } from './strategy'
import { treats } from './care'
import type { Basin } from './basin'
import { CAMPS, CAMP_HP, HERO_HP, MID, FIELD, homeBank, homeSign, clamp, dist2, type Input, type Vec, type Order } from './model'
import { lineageOptions } from './lineage'
import { FAMILIES, PATHS, TYPES, GUARD_ORDERS, type Plot } from './content'
import {
  SITE_RADIUS,
  worksOrder,
  serviceAction,
  expectPlot,
  choices,
  fortification,
  online,
  producer,
} from './map'

export type Disposition =
  | 'expand'
  | 'prepare'
  | 'defend'
  | 'assault'
  | 'withdraw'
  | 'recover'
  | 'counter'
  | 'siege'
const home = CAMPS[1],
  enemy = CAMPS[0],
  sec = 60
const nearHome = (p:Vec) => dist2(p,home) < 2600**2
const majorEvent = (name: string) =>
  ['blood', 'orcs', 'invasion', 'migration', 'nest', 'boss', 'giants'].includes(name)

/** A practice opponent has no economy, body or commands of its own. All
 * decisions issue the same inputs as a human, including the 1.5s commitment.
 * Intent is held between observations. Never force a new expedition merely
 * because a script reached a certain minute. */
export class Practice {
  empire?: Empire
  state: Disposition = 'expand'
  private since = 0
  private next = 0
  private objective: Vec = home
  private lastDanger = -Infinity
  private fellBack = -Infinity
  private launched = -Infinity
  private lastRaid = 0
  private atlas = new RouteAtlas()
  private lastSquad = 0
  private repairUntil = 0
  private contact = -1
  private startStrength = 0
  private route = 0
  private readonly line: number
  private builtAt = 0
  private investment = 0
  private readonly dynasty: ReturnType<typeof rival>
  private retreatStrength = 0
  private defendUntil = 0
  private pushUntil = 0
  private delayed = false
  constructor(
    private b: Basin,
    seed: number,
  ) {
    this.line = rivalBranch(seed)
    this.dynasty = rival(seed)
    this.route = (seed >>> 2) % 2
  }
  get withdrawing() {
    return this.state === 'withdraw'
  }
  get resting() {
    return this.state === 'recover'
  }
  get pace() {
    if (this.state === 'withdraw') return 0.53
    if (this.state === 'defend') return 0.53
    if (this.state === 'recover') return 0.33
    return this.state === 'siege' ? 0.45 : 0.36
  }
  private move(state: Disposition, to: Vec) {
    if (this.state !== state) this.since = this.b.game.tick
    this.state = state
    this.objective = to
  }
  private shelter() {
    const b = this.b,
      h = b.game.heroes[1]
    const asset = b.units(1)[b.teams[1].major]
    const repair = asset?.hp && asset.hp < TYPES[asset.kind].hp * 0.75
    const candidates: Vec[] = [home]
    const closer = (p: Vec) => Math.sqrt(dist2(p,home))+245 < Math.sqrt(dist2(h,home))
    for (const v of b.sites)
      if (v.owner === 1 && !v.contested && closer(v) && b.safe(v, 1)) candidates.push(v)
    for (const p of b.buildings)
      if (p.owner === 1 && online(p) && producer(p.kind) && closer(p) && b.safe(p, 1))
        candidates.push(p)
    const score = (v: Vec) => {
      const d = Math.sqrt(dist2(v, h))
      const screen = b.buildings.some(
        (p) => p.owner === 1 && online(p) && fortification(p.kind) && dist2(p, v) < 265 ** 2,
      )
      const aid =
        repair &&
        b.buildings.some(
          (p) =>
            p.owner === 1 && p.beds && !p.beds.closed && treats(p.kind, asset.kind) && dist2(v, p) < 96 ** 2,
        )
      return Math.abs(d - 670) + (screen ? -155 : 0) - (aid ? 385 : 0)
    }
    return candidates.sort((a, c) => score(a) - score(c))[0]
  }
  // Look at the ends of the roads we can see. Project their last visible
  // heading into fog, without consulting the destination at the far end.
  private waypoint?:Vec
  private changed=0
  private nextRecon=0
  // The rival still settles its half of the map and fights intruders.
  // Start contesting roads and towns before pursuing the capital itself.
  private regional=false
  private inReach(p:Vec){
    return !this.regional || (dist2(p,home)<=dist2(p,enemy) &&
      !this.b.frontier!.towns.some(t=>(t.id===1 || t.owner===0)&&dist2(p,t)<900**2))
  }
  private roadEnd(scout:boolean){
    const b=this.b, seen=b.survey[1], h=b.game.heroes[1]
    let target:Vec|undefined, best=Infinity
    const booked=b.teams[1].squads
    for(const trail of atlas.trails) {
      const path=trail.points
      for(let i=1;i<path.length;i++){
        const a=path[i-1], c=path[i]
        if(!seen.known(a)||!seen.known(c))continue
        const len=Math.sqrt(dist2(a,c))
        if(len<40)continue
        for(const [start,tip] of [[a,c],[c,a]]){
          const d=(scout?1180:779)/len
          const p={x:clamp(tip.x+(tip.x-start.x)*d,96,FIELD.width-96),
            y:clamp(tip.y+(tip.y-start.y)*d,96,FIELD.height-96)}
          if(seen.known(p) || !this.inReach(p) || booked.some(q=>q?.scout && dist2(q,p)<615**2))continue
          const step={x:tip.x+(p.x-tip.x)*.46,y:tip.y+(p.y-tip.y)*.46}
          if(seen.known(step))continue
          const score=Math.sqrt(dist2(h,tip))-(scout ? .6 : .38)*Math.sqrt(dist2(home,p))-
            trail.radius*(scout?44:103)+(scout&&this.waypoint&&dist2(p,this.waypoint)<900**2?1200:0)
          if(score<best){best=score;target=p}
        }
      }
    }
    return target
  }
  private explore() {
    const b=this.b,h=b.game.heroes[1], map=b.survey[1]
    if(this.waypoint && !map.known(this.waypoint) && b.game.tick-this.changed<34*sec)return this.waypoint
    this.changed=b.game.tick
    const path=this.roadEnd(false)
    if(path)return this.waypoint=path
    let best=Infinity, target:Vec=this.regional?home:MID
    for(let x=376;x<FIELD.width;x+=780)for(let y=390;y<FIELD.height;y+=745){
      const p={x,y}
      if(map.known(p)||!this.inReach(p))continue
      const score=Math.sqrt(dist2(h,p))-.57*Math.sqrt(dist2(home,p))
      if(score<best){best=score;target=p}
    }
    return this.waypoint=target
  }
  // Keep a real field army between the frontier and the supply towns.
  // Spending every class on exploration strands a lone king across the
  // river while his next replacements die trying to reach him.
  private rallyPoint():Vec|undefined{
    const b=this.b,j=b.journey,v=j?.conquest?.rival
    if(!b.deeds||!j||!v||v.trial||j.peaceAt!==undefined)return
    const n=b.strengths[1],now=b.game.tick,guarding=v.launching||j.recovery
    if(hasAlarm(b.teams[1],now)||b.game.exposed[1])return home
    const local=b.frontier!.towns.filter(t=>t.owner===1&&!t.orcs&&!j.unliving.occupied(t)&&
      dist2(t,home)<dist2(t,enemy))
    const threatened=local.filter(t=>t.danger).sort((a,c)=>dist2(a,home)-dist2(c,home))[0]
    if(threatened&&n>=8)return threatened
    // The king can ride with the marshal while the capital is safe.
    // Follow the column's actual position, not a separate charge at
    // the enemy capital. Escorts, sentries and the watch keep their jobs.
    const column=b.teams[1].squads[2],attack=j.rivalInvasion
    if(v.launching&&column&&attack&&!attack.counter&&b.game.heroes[1].hp>HERO_HP*.55){
      if(attack.stage==='muster'||attack.stage==='battle')return column
      if(attack.stage==='march')return column.center
    }
    // Don't squander the army on a separate raid right before dawn.
    // A full realm can otherwise keep expanding between expeditions.
    const dawn=now%(DAY_SECONDS*sec)
    if(!guarding&&n>=Math.min(88,Math.max(32,v.capacity-4))&&dawn<(DAY_SECONDS-120)*sec)return
    if(!guarding&&n>=12&&local.length<2){
      // A dispossessed kingdom must be able to reclaim a productive flag.
      const free=b.frontier!.towns.filter(t=>t.site>=0&&t.owner!==1&&!t.danger&&
        dist2(t,home)<dist2(t,enemy)&&b.survey[1].known(t)&&
        (t.owner===-1||!b.realms&&warSeason(now,j.foundedAt)))
      const target=free.sort((a,c)=>dist2(a,home)-dist2(c,home))[0]
      if(target)return target
      if(!local.length)return
    }
    const safe=local.filter(t=>!t.danger)
    const anchor=n<12||guarding?home:enemy
    return safe.sort((a,c)=>dist2(a,anchor)-dist2(c,anchor))[0]??home
  }
  private decide() {
    const b = this.b,
      g = b.game,
      h = g.heroes[1],
      player = g.heroes[0],
      t = b.teams[1],
      tick = g.tick
    const v = b.sites[1],
      out = b.sites[4+homeBank(1)],
      n = b.strengths[1],
      cohort = b.cohort(1)
    let support = 0,
      enemies = 0
    g.army.nearby(h, 252, (u) => {
      if (u.side) support++
      else enemies++
    })
    if (player.hp && dist2(player, h) < 235 ** 2) enemies += 3
    if (enemies || h.hurt > 0) {
      this.lastDanger = tick
      if (this.contact < 0) {
        this.contact = tick
        this.startStrength = n
      }
    } else if (tick - this.lastDanger > 14 * sec) this.contact = -1
    const provoked = tick - this.lastDanger < 5 * sec
    const invader = player.hp && dist2(player, home) < 455 ** 2 ? player : g.army.closest(0, home, 390)
    const threatened = threatenedProducer(b, 1, g.size, g.army.reserves[1])
    const danger = b.buildings[threatened >= 0 ? threatened : t.signals.risk]
    // A contested billet can send a due wave all the way back to camp.
    // Use the same public alarm as B, without reading a pending enemy order.
    const billet = v.owner === 1 && (v.contested || (v.evacuation && v.evacuation.clear === undefined))
    const threat = danger?.hp && danger.owner === 1 && nearHome(danger) ? danger : billet ? v : null
    const warning = b.event && !b.event.active && majorEvent(b.event.name)
    const seen=b.survey[1]
    const marching = b.creatures.find(
      (m) => m.hp && seen.live(m) && nearHome(m) && m.mark >= 0 && b.buildings[m.mark]?.owner === 1,
    )
    const emergency =
      !!invader && (g.exposed[1] || g.camps[1] < CAMP_HP * 0.68 || nearHome(h) || enemies < 2)
    const found=!b.wandering(0) && seen.known(enemy) &&
      (!b.journey?.memory || (b.journey.founded && warSeason(tick,b.journey.foundedAt)))
    const finishing = found && g.exposed[0] && g.camps[0] < CAMP_HP * 0.44 && g.camps[1] > g.camps[0] && n > 2
    const major = b.units(1)[t.major]
    const hurt = !!major?.hp && major.hp < TYPES[major.kind].hp * 0.36
    const ratio = n / Math.max(cohort, 1)
    const backup = g.army.reserves[1] > 0
    const strain =
      t.signals.recent >= cohort * 0.145 || (this.startStrength >= 8 && n < this.startStrength * 0.8)
    const weak = h.hp < HERO_HP * 0.43 || hurt || strain || enemies > support * 1.55 + 3
    const canRetreat =
      tick - this.fellBack > 67 * sec &&
      dist2(h,home)>470**2 &&
      !h.back &&
      h.hp &&
      this.contact >= 0 &&
      tick - this.contact > (h.hp < HERO_HP * 0.4 ? 0.3 : 3) * sec &&
      (support > 0 || backup || h.hp < HERO_HP * 0.55)
    if (emergency && !finishing) {
      this.defendUntil = tick + 6 * sec
      this.move('defend', invader!)
      return
    }
    // Fight from our own bank, backing out of the tell and closing when
    // the exposed core opens. A real attack at home still takes priority.
    if (!finishing && b.event?.name==='giants' && !h.back && !invader) {
      const giants=b.creatures.filter(m=>m.hp && m.kind==='colossus')
      const closest=giants.sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
      if(!b.event.active || (closest && (n<5 || h.hp<155))){
        this.move('defend',{x:MID.x-homeSign(1)*405,y:MID.y})
        return
      }
      if(closest){
        this.move('defend',closest)
        return
      }
    }
    if (this.withdrawing) {
      if (h.back) {
        this.move('defend', invader ?? v)
        return
      }
      if (dist2(this.objective, h) < 115 ** 2 || tick - this.since > 21 * sec) {
        this.move('recover', this.objective)
        this.repairUntil = tick + (hurt ? 27 : backup ? 18 : 14) * sec
        this.retreatStrength = n
      }
      return
    }
    if (this.resting) {
      const recovered = h.hp > HERO_HP * 0.77 && !hurt && (n > this.retreatStrength || ratio > 0.5 || !backup)
      if (tick >= this.repairUntil || (tick - this.since > 8 * sec && (recovered || provoked))) {
        this.launched = tick
        this.pushUntil = tick + 44 * sec
        this.contact = -1
        this.move(found?'counter':'expand', threat ?? (found?enemy:this.explore()))
      }
      return
    }
    if (!finishing && canRetreat && weak && provoked && tick - this.launched > 17 * sec) {
      this.fellBack = tick
      this.move('withdraw', this.shelter())
      return
    }
    if (tick < this.defendUntil && this.state === 'defend') return
    if (!finishing && tick >= this.pushUntil && nearHome(h) && (threat || marching || invader)) {
      this.defendUntil = tick + 5 * sec
      this.move('defend', invader ?? threat ?? marching!)
      return
    }
    if(!finishing&&!invader){
      const rally=this.rallyPoint()
      if(rally){
        this.move('defend',rally)
        return
      }
    }
    if (found && tick < this.pushUntil) {
      this.move('counter', seen.live(b.sites[0]) && dist2(h,enemy)>dist2(b.sites[0],enemy) && b.sites[0].owner !== 1 ? b.sites[0] : enemy)
      return
    }
    const projects = choices(b, 1, false)
    const work = (a: string, i: number) =>
      projects.find((p) => p.action === a && p.target === i && !p.blocked)
    const repair = projects.find(
      (p) =>
        (p.action === 'mend' || p.action === 'restart') &&
        !p.blocked &&
        dist2(h, p) < 350 ** 2 &&
        ['barracks', 'training', 'tower'].includes(b.buildings[p.target].kind),
    )
    const build = work(this.dynasty.home[0], -1)
    const places=wildPlaces()
    const prize=places.find((p,i)=>seen.live(p) && b.wilderness[i]?.owner===-1 &&
      dist2(p,h)<(p.kind==='cache'?740:435)**2 && (!b.wilderness[i].guards || support>[0,16,36,58,102][wildTier[p.kind]]))
    const time = tick / sec
    const border = !provoked && !finishing && !found && this.empire?.frontier(h)
    const wagon =
      !t.household && !provoked && !warning && ratio >= 0.52
        ? b.sites.find(
            (p, i) =>
              seen.live(p) && p.name === 'wagon' &&
              !p.spent &&
              nearHome(p) &&
              t.candidates?.[i]?.ready &&
              !t.squads.some((q) => q?.site === i) &&
              dist2(h, p) < (this.route ? 1250 : 700) ** 2,
          )
        : undefined
    const relic = !t.relic && !t.legend && b.sites.find(p=>seen.known(p) && (p.name==='ruins'||p.name==='shrine') && !p.spent && dist2(p,h)<(this.line>>1 === 1 ? 3500 : 1900)**2)
    const event=b.event
    const targets=event?.active && event.remaining ? event.points.filter((_,i)=>(event.hold?.[i]??0)<1) : []
    const target=targets.sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
    if (tick - this.builtAt < sec && this.state === 'prepare') return
    if (!provoked && t.available && repair && tick - this.builtAt > 4 * sec && time < 300) {
      this.move('prepare', repair)
    } else if (build && t.available && time < 33 && nearHome(h)) {
      this.move('prepare', build)
    } else if (prize && time < 106 && !provoked) {
      this.move('expand',prize)
    } else if (seen.live(v) && v.owner !== 1 && time < 57) {
      this.move('expand', v)
    } else if (border && this.inReach(border) && (this.empire!.report.holds < 2 || !event?.active) && n > 9) {
      this.move('expand', border)
    } else if (wagon && time < 59 && t.supply.active) {
      this.move('expand', wagon)
    } else if (relic && !provoked && time < this.dynasty.attack){
      this.move('expand',relic)
    } else if (target && this.inReach(target) && time>55 && !provoked && !finishing && n>5 &&
        (time<145 || dist2(h,target)<1600**2 || Math.floor(time/35)%3===0)){
      this.move('defend',target)
    } else if (seen.live(out) && out.owner !== 1 && time < 85) {
      this.move('expand', out)
    } else if (t.available && work('tower', 4+homeBank(1)) && time < 85) {
      this.move('prepare', work('tower', 4+homeBank(1))!)
    } else if (!found || time<this.dynasty.attack) {
      const settlement=b.sites.find(p=>seen.live(p) && p.owner!==1 && this.inReach(p) && ['ashwick','bramble','outpost','keep'].includes(p.name))
      this.move('expand',settlement??this.explore())
    } else if (warning && !this.delayed && ratio < 0.66 && t.supply.active && nearHome(h)) {
      this.delayed = true
      this.defendUntil = tick + 12 * sec
      this.move('defend', threat ?? v)
    } else if (dist2(h,enemy)<458**2 || g.exposed[0] || time > 310 || (b.sites[0].owner === 1 && time > 148)) {
      this.move('siege', enemy)
    } else {
      const supply = b.buildings.find((p) => p.owner === 0 && seen.live(p) && p.kind === 'training' && p.hp && dist2(p,enemy)<1950**2)
      this.move('assault', time < 208 && supply ? supply : enemy)
    }
  }
  private issue(cmd: Input) {
    const b = this.b,
      g = b.game,
      h = g.heroes[1],
      tick = g.tick,
      cohort = b.cohort(1),
      t = b.teams[1]
    // In the two-column field exercise Vaska has the entire reserve.
    if(b.journey?.conquest?.rival?.marshal?.trial)return
    const seen=b.survey[1]
    const pressured = this.withdrawing || this.state === 'defend'
    // A depleted home force must not recall a paid expedition at the
    // gates. The expedition tracks its own casualties and home exposure.
    const deployed=b.journey?.conquest?.rival?.launching
    const mustRecall =
      t.squads.some(Boolean) && ((!this.empire && this.withdrawing) || !deployed&&b.strengths[1] < cohort * 0.17 || g.exposed[1])
    const order: Order =
      this.state === 'siege' || this.state === 'counter' || this.state === 'assault'
        ? 'charge'
        : this.resting && dist2(h, this.objective) < 150 ** 2
          ? 'hold'
          : 'follow'
    if (mustRecall) {
      cmd.order = 'follow'
      cmd.recallAll = true
      return
    }
    if (h.order !== order) {
      cmd.order = order
      return
    }
    const options = lineageOptions(t)
    if (options.length) {
      const intended = t.phase === 0 ? FAMILIES[this.line >> 1] : t.phase === 1 ? PATHS[this.line] :
        this.line < 2 ? 'enchant' : 'plating'
      cmd.lineage = options.includes(intended) ? intended : options[0]
      return
    }
    // Use the same visible guard orders and remote building slots as a
    // player. The Iron Court keeps its reserve until it can mount a siege.
    const house = this.line >> 1
    const posture = hasAlarm(t, tick) || (house === 0 && !t.primary) ? 2 :
      house === 2 && !this.withdrawing && b.strengths[1] >= 24 ? 0 : 1
    if (t.policy !== posture) {
      cmd.works = worksOrder(b, -1, GUARD_ORDERS[posture])
      return
    }
    const detachment = this.empire?.order()
    if (detachment) {
      cmd.dispatch = detachment
      return
    }
    if (tick >= this.investment && (!pressured || (this.empire && !hasAlarm(t, tick))) && t.available && !h.back) {
      this.investment = tick + 2 * sec
      const plots = choices(b, 1, false)
      const sites = [-1, ...b.sites.flatMap((v,i) => v.owner === 1 && !v.contested ? [i] : [])]
      // Once the capital is established, put the next crew to work at
      // an unserved flag before filling every remaining plot in the rear.
      if (this.empire && b.buildings.some(p => p.owner === 1 && p.site === -1 && online(p) &&
          this.dynasty.home.some(k => k === p.kind))) {
        const priority = (site: number) => site < 0 ? 1 :
          b.buildings.some(p => !p.vacant && p.site === site && ['training','tower','smith','barracks'].includes(p.kind)) ? 2 : 0
        sites.sort((a,c) => priority(a) - priority(c))
      }
      for (const i of sites) {
        const sequence = i < 0 ? this.dynasty.home : this.dynasty.frontier
        const next = sequence.find(k => plots.some(p => p.action === k && p.target === i && !p.blocked))
        if (!next) continue
        cmd.works = worksOrder(b, i, next)
        this.investment = tick + (house === 0 ? 16 : 21) * sec
        this.builtAt = tick
        return
      }
    }
    const p = t.focus
    const goal = this.objective as Partial<Plot>
    if (
      !this.withdrawing &&
      p &&
      !p.blocked &&
      ((goal.action === p.action && goal.target === p.target) ||
        p.action === 'rally' ||
        serviceAction(p.action) ||
        (t.available && p.action === this.dynasty.home[0]))
    ) {
      cmd.interact = true
      cmd.expect = expectPlot(b, p)
      this.builtAt = tick
      return
    }
    // Leave one order free while the watch covers a shipment. Existing
    // patrols still finish their route, even if help has to wait for them.
    const war=b.journey?.conquest?.rival,initiative=war?.initiative,officer=initiative?.officer
    if(war?.tide?.phase==='rally')return
    const standby=officer&&initiative?.watch?.[officer.slot]?.serial===officer.serial&&!initiative.active.some(r=>r.side)&&
      (war?.convoys?.some(c=>c.state==='moving'||c.state==='contested')||
       b.frontier?.towns.some(town=>town.owner===1&&town.danger))
    if(!pressured && !t.squads[1] && !(standby&&t.squads[0]) && tick>Math.max(3*sec,this.nextRecon) && b.strengths[1]>12 && !seen.known(enemy)) {
      const aim=this.roadEnd(true)
      this.nextRecon=tick+(aim?this.dynasty.scout:3)*sec
      if(aim){cmd.dispatch={...aim,slot:2,scout:true,share:10,op:'create'}; return}
    }
    // Keep the occupation guard in place and the reserve at home until
    // the kingdom's field army has finished its expedition.
    if(b.journey?.rivalInvasion)return
    const prior = t.squads[0]
    if(prior?.convoy!==undefined||prior?.ironConvoy!==undefined||prior?.captain!==undefined||(!prior&&standby&&t.squads[1]))return
    if (prior && futileRaid(b, 1, prior)) {
      cmd.dispatch = { slot: 1, stamp: prior.ordered, op: 'recall', x: h.x, y: h.y }
      this.lastSquad = tick
      return
    }
    if (!pressured && tick - this.lastSquad > 22 * sec && b.strengths[1] > cohort * 0.49) {
      if (prior && (tick - prior.ordered > 43 * sec || this.state === 'siege')) {
        cmd.dispatch = { slot: 1, stamp: prior.ordered, op: 'recall', x: h.x, y: h.y }
        this.lastSquad = tick
        return
      }
      if (prior || this.resting || this.state === 'siege') return
      const warning = b.event && !b.event.active && majorEvent(b.event.name)
      // Market squares are public. Dispatch a real company to settle
      // the frontier, even while the commander explores somewhere else.
      if (b.frontier && !warning && b.strengths[1]>=16) {
        const distance = (p:Vec) => Math.min(dist2(p,h),dist2(p,CAMPS[1]))
        // Fill a shortage with a real expedition. A known, free forge
        // can replace a lost one even when the capital is still safe.
        const need=war&&(!war.sources.some(s=>s.held&&s.iron)?'forge':war.food<war.waveLimit?'orchard':undefined)
        const supplier=need&&b.frontier.towns.filter(q=>q.culture===need&&q.owner===-1&&
          !q.orcs&&seen.known(q)&&this.inReach(q)&&distance(q)<3000**2)
          .sort((a,c)=>distance(a)-distance(c))[0]
        // A fallen market can threaten the next supplier. Divert a real
        // company only when no royal offensive needs it, on known roads.
        const towns=b.frontier.towns,dead=b.journey?.unliving
        const frontier=dead?.expanding&&b.strengths[1]>=26?towns.filter(q=>
          q.owner===-1&&(q.orcs||dead.occupied(q))&&this.inReach(q)&&seen.known(q)&&
          towns.some(home=>home.owner===1&&dist2(home,q)<3300**2))
          .sort((a,c)=>Number(dead.occupied(c))-Number(dead.occupied(a))||distance(a)-distance(c))[0]:undefined
        const target = frontier??supplier??towns.filter(q=>q.wild>=0 && q.owner!==1 && !q.city?.watch && this.inReach(q) &&
          distance(q)<3000**2 && (q.culture!=='orc' || b.strengths[1]>=28))
          .sort((a,c)=>distance(a)-distance(c))[0]
        if (target) {
          cmd.dispatch={x:target.x,y:target.y,slot:1,share:frontier||b.strengths[1]<28?50:30,op:'create'}
          this.lastSquad=tick
          return
        }
      }
      if (!this.empire && !warning && seen.known(enemy) && tick - this.lastRaid > this.dynasty.raid * sec) {
        const raid = planRaid(b, 1, this.atlas)
        if (raid && seen.live(raid)) {
          this.lastRaid = this.lastSquad = tick
          cmd.dispatch = raid
          return
        }
      }
      const wagon =
        !t.household &&
        this.route === 0 &&
        tick < sec * 68 &&
        b.sites.find(
          (p, i) =>
            nearHome(p) &&
            seen.live(p) && p.name === 'wagon' &&
            !p.spent &&
            p !== this.objective &&
            t.candidates?.[i]?.ready &&
            // Sentries also mark a neutral flag contested. A small
            // expedition can fight them, but should avoid a rival force.
            !p.inside?.[0] &&
            (!g.heroes[0].hp || dist2(g.heroes[0], p) >= SITE_RADIUS ** 2),
        )
      const site = warning ? b.sites[1] : wagon || b.sites[this.route ? 3 : 2]
      if(!seen.live(site)){
        if(!warning && !seen.known(enemy)){
          const target=this.roadEnd(true)
          if(!target)return
          cmd.dispatch={...target,slot:1,share:10,scout:true,op:'create'}
          this.lastSquad=tick
        }
        return
      }
      if (!this.inReach(site) || (!warning && site.owner === 1)) return
      const at = site
      const goal = destination(b, 1, h, b.units(0), at)
      cmd.dispatch = { x: at.x, y: at.y, slot: 1, share: 15, op: 'create', review: reviewGoal(b, goal) }
      this.lastSquad = tick
    }
  }
  order(cmd: Input) {
    const tick = this.b.game.tick
    if (tick >= this.next) {
      if (this.b.game.growth) {
        this.empire ??= new Empire(this.b)
        this.empire.observe()
      }
      this.next = tick + 24
      const j=this.b.journey
      this.regional=!!j?.memory && (!j.founded || tick<DAY_SECONDS*sec || tick-j.foundedAt<4*60*sec)
      this.decide()
      if(this.state==='expand' && !this.inReach(this.objective))this.move('expand',this.explore())
      this.b.legacies.practice(cmd)
      if (!cmd.awaken && !cmd.invoke) this.issue(cmd)
    }
    return this.objective
  }
}
