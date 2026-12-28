import { destination, reviewGoal } from './squads'
import { RouteAtlas } from './routes'
import { futileRaid, planRaid, threatenedProducer } from './strategy'
import { treats } from './care'
import type { Basin } from './basin'
import { CAMPS, CAMP_HP, HERO_HP, MID, FIELD, clamp, dist2, type Input, type Vec, type Order } from './model'
import { lineageOptions } from './lineage'
import { FAMILIES, PATHS, TYPES, type Plot } from './content'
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
const majorEvent = (name: string) =>
  ['blood', 'orcs', 'invasion', 'migration', 'nest', 'boss', 'giants'].includes(name)

/** A practice opponent has no economy, body or commands of its own. All
 * decisions issue the same inputs as a human, including the 1.5s commitment.
 * Intent is held between observations. Never force a new expedition merely
 * because a script reached a certain minute. */
export class Practice {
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
  private retreatStrength = 0
  private defendUntil = 0
  private pushUntil = 0
  private delayed = false
  constructor(
    private b: Basin,
    seed: number,
  ) {
    this.line = (Math.imul(seed, 1397) >>> 0) % 6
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
    for (const v of b.sites)
      if (v.owner === 1 && !v.contested && v.x > h.x + 245 && v.x >= MID.x && b.safe(v, 1)) candidates.push(v)
    for (const p of b.buildings)
      if (p.owner === 1 && online(p) && producer(p.kind) && p.x > h.x + 245 && p.x >= MID.x && b.safe(p, 1))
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
  // Sweep the two frontiers without knowing which trails end at a relic
  // or where the rival camp is. Recon parties cover a flank independently.
  private sweep=0
  private waypoint?:Vec
  private changed=0
  private explore() {
    const b=this.b,h=b.game.heroes[1], map=b.survey[1]
    if(this.waypoint && !map.known(this.waypoint) && b.game.tick-this.changed<38*sec)return this.waypoint
    const west=[650,1460,2210,3000]
    if(this.route)west.reverse()
    const trail=[
      {x:home.x-950,y:clamp(home.y,945,FIELD.height-945)},
      {x: MID.x+720,y:home.y},
      {x: MID.x+240,y:MID.y},
      {x: MID.x-440,y:MID.y},
      {x:1590,y:MID.y},
      ...west.map(y=>({x:600,y})),
    ]
    for(let i=0;i<trail.length;i++){
      const at=trail[this.sweep++%trail.length]
      if(!map.known(at)){
        this.changed=b.game.tick
        return this.waypoint=at
      }
    }
    return {x:600,y:h.y>MID.y?730:FIELD.height-730}
  }
  private decide() {
    const b = this.b,
      g = b.game,
      h = g.heroes[1],
      player = g.heroes[0],
      t = b.teams[1],
      tick = g.tick
    const v = b.sites[1],
      out = b.sites[5],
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
    const threat = danger?.hp && danger.owner === 1 && danger.x > MID.x ? danger : billet ? v : null
    const warning = b.event && !b.event.active && majorEvent(b.event.name)
    const seen=b.survey[1]
    const marching = b.creatures.find(
      (m) => m.hp && seen.live(m) && m.x > MID.x && m.mark >= 0 && b.buildings[m.mark]?.owner === 1,
    )
    const emergency =
      !!invader && (g.exposed[1] || g.camps[1] < CAMP_HP * 0.68 || h.x > MID.x - 140 || enemies < 2)
    const found=seen.known(enemy)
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
      h.x < home.x - 470 &&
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
        this.move('defend',{x:MID.x+405,y:MID.y})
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
    if (!finishing && tick >= this.pushUntil && h.x > MID.x - 300 && (threat || marching || invader)) {
      this.defendUntil = tick + 5 * sec
      this.move('defend', invader ?? threat ?? marching!)
      return
    }
    if (found && tick < this.pushUntil) {
      this.move('counter', seen.live(b.sites[0]) && h.x > b.sites[0].x + 135 && b.sites[0].owner !== 1 ? b.sites[0] : enemy)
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
    const build = work('barracks', 1)
    const time = tick / sec
    const wagon =
      !t.household && !provoked && !warning && ratio >= 0.52
        ? b.sites.find(
            (p, i) =>
              seen.live(p) && p.name === 'wagon' &&
              !p.spent &&
              p.x > MID.x &&
              t.candidates?.[i]?.ready &&
              !t.squads.some((q) => q?.site === i) &&
              dist2(h, p) < (this.route ? 1250 : 700) ** 2,
          )
        : undefined
    const relic = !t.relic && !t.legend && b.sites.find(p=>seen.known(p) && (p.name==='ruins'||p.name==='shrine') && !p.spent && p.x>MID.x)
    const event=b.event
    const targets=event?.active && event.remaining ? event.points.filter((_,i)=>(event.hold?.[i]??0)<1) : []
    const target=targets.sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
    if (tick - this.builtAt < sec && this.state === 'prepare') return
    if (!provoked && t.available && repair && tick - this.builtAt > 4 * sec && time < 300) {
      this.move('prepare', repair)
    } else if (seen.live(v) && v.owner !== 1 && time < 57) {
      this.move('expand', v)
    } else if (build && t.available && time < 49) {
      this.move('prepare', build)
    } else if (wagon && time < 59 && t.supply.active) {
      this.move('expand', wagon)
    } else if (relic && !provoked && time < 147){
      this.move('expand',relic)
    } else if (target && time>55 && !provoked && !finishing && n>5 &&
        (time<145 || dist2(h,target)<1600**2 || Math.floor(time/35)%3===0)){
      this.move('defend',target)
    } else if (seen.live(out) && out.owner !== 1 && time < 85) {
      this.move('expand', out)
    } else if (t.available && work('tower', 5) && time < 85) {
      this.move('prepare', work('tower', 5)!)
    } else if (!found || time<113) {
      const settlement=b.sites.find(p=>seen.live(p) && p.owner!==1 && ['ashwick','bramble','outpost','keep'].includes(p.name))
      this.move('expand',settlement??this.explore())
    } else if (warning && !this.delayed && ratio < 0.66 && t.supply.active && h.x > MID.x) {
      this.delayed = true
      this.defendUntil = tick + 12 * sec
      this.move('defend', threat ?? v)
    } else if (h.x < enemy.x + 458 || g.exposed[0] || time > 310 || (b.sites[0].owner === 1 && time > 148)) {
      this.move('siege', enemy)
    } else {
      const supply = b.buildings.find((p) => p.owner === 0 && seen.live(p) && p.kind === 'barracks' && p.hp && p.x < MID.x)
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
    const seen=b.survey[1]
    const pressured = this.withdrawing || this.state === 'defend'
    const mustRecall =
      t.squads.some(Boolean) && (this.withdrawing || b.strengths[1] < cohort * 0.17 || g.exposed[1])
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
    // Defensive plans deliberately opt in once there is a crew to spare.
    // Priority repairs, worker travel and the threatened-site locks still apply.
    if (
      !pressured &&
      this.line % 2 === 0 &&
      !t.maintenance.improve &&
      t.era >= 1 &&
      t.maintenance.available &&
      b.strengths[1] > 0.6 * cohort &&
      t.supply.active
    ) {
      cmd.works = worksOrder(b, -1, 'upgradeOn')
      return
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
        (t.available && p.action === 'barracks'))
    ) {
      cmd.interact = true
      cmd.expect = expectPlot(b, p)
      this.builtAt = tick
      return
    }
    if(!pressured && !t.squads[1] && tick>3*sec && b.strengths[1]>12 && !t.legend && !t.relic) {
      const north={x:FIELD.width-1480,y:295}, south={x:FIELD.width-1480,y:FIELD.height-295}
      const aim=(this.route?[north,south]:[south,north]).find(p=>!seen.known(p))
      if(aim){cmd.dispatch={...aim,slot:2,scout:true,share:10,op:'create'}; return}
    }
    const prior = t.squads[0]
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
      if (!warning && seen.known(enemy) && tick - this.lastRaid > 70 * sec) {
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
            p.x > MID.x &&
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
          cmd.dispatch={x:MID.x+108,y:MID.y,slot:1,share:10,scout:true,op:'create'}
          this.lastSquad=tick
        }
        return
      }
      if (!warning && site.owner === 1) return
      const at = site
      const goal = destination(b, 1, h, b.units(0), at)
      cmd.dispatch = { x: at.x, y: at.y, slot: 1, share: 15, op: 'create', review: reviewGoal(b, goal) }
      this.lastSquad = tick
    }
  }
  order(cmd: Input) {
    const tick = this.b.game.tick
    if (tick >= this.next) {
      this.next = tick + 24
      this.decide()
      this.b.legacies.practice(cmd)
      if (!cmd.awaken && !cmd.invoke) this.issue(cmd)
    }
    return this.objective
  }
}
