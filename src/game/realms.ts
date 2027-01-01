import { independentCity } from './cityStates'
import { countWardens } from './townDefense'
import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Kind, Structure, TeamView } from './content'
import type { FrontierTown } from './frontier'
import { pursuit, temporaryGoal } from './fieldCommand'
import { kingdomOf } from './kingdomCombat'
import { Heart } from './heart'
import type { Journey } from './journey'
import { isWater } from './map'
import { dist2, foe, SIDES, type Side, type Pair, type Vec } from './model'
import { rosterLimit, firstLimit } from './muster'
import { Opening } from './opening'
import { wildPlaces } from './wilderness'

export type RealmView = {
  mode: 'peace' | 'war'
  captain: Side
  otherTowns: number[]
  otherWild: number[]
  otherPosts: number[]
  otherSites?: number[]
  otherFounded: boolean
  otherUndying?: true
  otherFlag?: import('./flagDesign').FlagDesign
  otherSeat: number
  limit: number
  population: number
  entered: number
  canRecruit: boolean
  paid: number
}

// The AI owns red. Each blue soldier belongs to one captain. Switch only
// national records when the active captain changes. The physical world,
// including the goods in each town, has one authoritative copy.
type Progress = Pick<Journey, 'pass' | 'opening' | 'founding' | 'civilization' | 'seat' | 'home' |
  'schools' | 'discoveries' | 'discoveredAt' | 'envoy' | 'founded' | 'foundedAt' | 'escort'>

function exchange<K extends keyof Progress>(active: Progress, stored: Progress, key: K) {
  const value = active[key]
  active[key] = stored[key]
  stored[key] = value
}

export class Realms {
  private readonly teams: Pair<TeamView>
  private readonly other: Progress
  private readonly fields: (keyof Progress)[]
  private readonly flags = new Map<number, Side>()
  private readonly lastHolder = new Map<number, Side>()
  private readonly wild = new Map<number, Side>()
  private readonly sites = new Map<number, Side>()
  private readonly bases: Pair<Vec>
  private readonly honors: Pair<Set<string>>
  private readonly replacements: Pair<number> = [0, 0]
  private readonly owners = new WeakMap<Structure, Side>()
  private otherTech = 0
  private readonly j: Journey
  lastRecruit?: Infantry

  constructor(private b: Basin, guest: TeamView) {
    this.j = b.journey!
    this.teams = [b.teams[0], guest]
    this.honors = [b.awards[0], new Set()]
    const host = b.game.captain(0), visitor = b.game.captain(1)
    // Start beyond bow range. Each birthplace remains a fallback refuge.
    const candidates = Array.from({length: 48}, (_, i) => ({
      x: host.x + Math.cos(i * Math.PI / 8) * (720+Math.floor(i/16)*240),
      y: host.y + Math.sin(i * Math.PI / 8) * (720+Math.floor(i/16)*240),
    }))
    for (const p of candidates) b.constrain(p, 0)
    const threats = [...b.creatures, ...wildPlaces().filter((_,i) => b.wilderness[i].guards)]
    const score = (p: Vec) => threats.reduce((d,m) => Math.min(d, dist2(p,m)), 800 ** 2)
    const start = candidates.filter(p => dist2(host,p)>640**2 && !isWater(p,b.freeze) && b.safe(p,0))
      .sort((a,c) => score(c)-score(a))[0] ?? candidates[0]
    Object.assign(visitor, start)
    this.bases = [{x: host.x, y: host.y}, start]
    this.j.home = this.bases[0]
    this.other = {
      pass: undefined, opening: new Opening(b), founding: { deeds: {}, progress: 0, full: false },
      civilization: new Heart(b), seat: -1, home: start, schools: [], discoveries: [],
      discoveredAt: 0, envoy: undefined, founded: false, foundedAt: 0, escort: false,
    }
    this.fields = Object.keys(this.other) as (keyof Progress)[]
  }

  switchTo(id: Side) {
    const tech = this.b.tech[0]
    this.b.tech[0] = this.otherTech
    this.otherTech = tech
    this.b.teams[0] = this.teams[id]
    this.b.awards[0] = this.honors[id]
    for (const field of this.fields) exchange(this.j, this.other, field)
  }

  private get id() { return this.b.game.seatId }
  get otherRoad(){return this.other.pass?.road}
  private get towns() { return this.b.frontier!.towns }
  team(id: Side) { return this.teams[id] }
  teamFor(u: Infantry) { return u.side ? this.b.teams[1] : this.team(u.captain ?? 0) }
  // A former ally's watch must not silently become a siege, nor should a
  // peace agreement keep the two captains chasing one another through fog.
  reconcileOrders() {
    const b = this.b, g = b.game, peace = g.kingdoms === 'peace'
    for (const seat of SIDES) g.asCaptain(seat, () => {
      const other = foe(seat), hero = g.heroes[0], team = this.team(seat)
      const theirs = (p: Vec) => kingdomOf(b, pursuit.get(p)) === other || this.otherObjective(p)
      const call = b.fight.calls?.get(hero)
      if (call && kingdomOf(b,call.target) === other) b.fight.calls!.delete(hero)
      for (const [i,q] of team.squads.entries()) {
        if (!q || q.mission === 'return' || q.scout || q.seal !== undefined) continue
        if (!theirs(q)) continue
        const helping = q.mission === 'guard' && q.reclaimTown === undefined
        if (peace ? helping : !helping) continue
        pursuit.delete(q)
        if (q.banner && temporaryGoal(q,b) && this.j.banners) this.j.banners.finishOrder(q)
        else {
          if (team.sailing === i+1) team.sailing = team.ferry = 0
          Object.assign(q, {mission:'return',state:'returning',x:hero.x,y:hero.y,site:-1,post:-1,changed:g.tick})
        }
        team.squadNews = {id:i+1, at:g.tick, event:'displaced'}
      }
      // One contact may be shared by all summons in the same order.
      const cancelled = new Set<Vec>()
      for (const m of this.j.unliving.view.allies) {
        const order = m.undead.command
        if (m.undead.captain !== seat || !order?.post || !theirs(order.post)) continue
        if (order.order === (peace ? 'charge' : 'hold')) {
          cancelled.add(order.post)
          m.undead.command = {order:'follow'}
        }
      }
      for (const point of cancelled) pursuit.delete(point)
    })
  }
  otherObjective(p: Vec & {site?:number; post?:number}) {
    const other = foe(this.id)
    if (p.post !== undefined && p.post >= 0) {
      const post = this.b.buildings[p.post]
      return !!post && this.buildingOwner(post) === other
    }
    if (p.site !== undefined && p.site >= 0)
      return this.b.sites[p.site]?.owner === 0 && this.siteOwner(p.site) === other
    return this.towns.some(t => dist2(t,p) < 1 && this.owner(t) === other)
  }
  mine(u: Infantry) { return !u.side && u.captain === this.id }
  private banner(t: FrontierTown) {
    return t.site >= 0 ? this.b.sites[t.site] : this.b.wilderness[t.wild]
  }
  owner(t: FrontierTown) {
    return this.banner(t).owner === 0 ? this.flags.get(t.id) : undefined
  }
  held(t: FrontierTown) { return this.owner(t) === this.id }
  founded(id: Side) { return id === this.id ? this.j.founded : this.other.founded }
  undying(id: Side) { return (id === this.id ? this.j : this.other).founding?.undying }
  occupiedWild(index: number, id: Side) {
    const town = this.towns.find(t => t.wild === index)
    if (town) this.assign(town, id)
  }
  occupiedSite(index: number, id: Side) {
    this.sites.set(index, id)
    const town = this.towns.find(t => t.site === index)
    if (town) this.assign(town, id)
  }
  siteOwner(index: number) {
    const town = this.towns.find(t => t.site === index)
    return town ? this.owner(town) : this.sites.get(index)
  }
  townsOf(id: Side) { return this.towns.filter(t => this.owner(t) === id).map(t => t.id) }
  buildingOwner(post: Structure) {
    if (post.owner !== 0) return
    const town = post.site >= 0 && this.towns.find(t => t.site === post.site)
    if (town) return this.owner(town)
    return this.owners.get(post) ?? 0
  }
  built(post: Structure) { if (!post.owner) this.owners.set(post, this.id) }
  wildOwner(index: number) {
    const town = this.towns.find(t => t.wild === index)
    return town ? this.owner(town) : this.wild.get(index)
  }
  markWild(index: number, id: Side) {
    this.wild.set(index, id)
    if (wildPlaces(this.b)[index].kind === 'lair') this.b.game.asCaptain(id, () => this.j.earn('wolfRider'))
  }
  view(): RealmView {
    const {issued,u} = this.intake()
    return { mode: this.b.game.kingdoms!, captain:this.id, otherTowns: this.townsOf(foe(this.id)),
      otherSites: this.b.sites.flatMap((p,i) => p.owner===0 && this.siteOwner(i)===foe(this.id) ? [i] : []),
      otherWild: this.b.wilderness.flatMap((p,i) =>
        p.owner === 0 && this.wildOwner(i) === foe(this.id) ? [i] : []),
      otherPosts: this.b.buildings.flatMap((p,i) => this.buildingOwner(p)===foe(this.id) ? [i] : []),
      otherFounded: this.other.founded, otherUndying:this.other.founding?.undying,
      otherFlag: this.other.founding?.flag, otherSeat: this.other.seat, limit: this.limit,
      population: this.population(), paid: this.replacements[this.id],
      entered: issued, canRecruit: !!u }
  }
  returnPoint() {
    const town = this.towns[this.j.seat]
    const p = town && this.held(town) && !town.danger ? town : this.bases[this.id]
    return {x: p.x, y: p.y + 54}
  }

  // Reserve equal lifetime slots. A full roster on one side must never
  // consume the other player's last slot, even during a simultaneous hire.
  get limit() {
    const {era,muster} = this.team(this.id)
    return rosterLimit(era, muster, true)
  }
  population() { return this.b.units(0).reduce((n,u) => n + Number(this.mine(u) && u.hp > 0), 0) }
  get issued() { return this.intake().issued }
  get canRecruit() { return !!this.intake().u }
  private intake() {
    const b = this.b, roster = b.units(0), m = b.teams[0].muster!
    let issued = 0
    let casualty: Infantry | undefined
    for (const u of roster) {
      if (!this.mine(u) || !u.serial) continue
      issued++
      if (!u.hp && !b.companion(u) && u.vacantUntil !== undefined && u.vacantUntil <= b.game.tick)
        casualty ??= u
    }
    const first = issued < this.limit && m.entered < firstLimit(m)
    const full = this.j.unliving && !this.j.unliving.vacancies()
    return {issued, first, u: full ? undefined : first ? roster[m.entered] : casualty}
  }
  recruit(p: Vec, kind: Kind) {
    this.lastRecruit = undefined
    const {first,u} = this.intake()
    const b = this.b, m = b.teams[0].muster!
    if (!u) return
    if (first) {
      m.entered++
      b.enlist(u,p)
    } else {
      m.paid++
      this.replacements[this.id]++
      b.arrive(u,0,p)
    }
    u.captain = this.id
    b.train(u,kind)
    b.constrain(u,0)
    b.strengths[0] = b.game.army.count(b.game.heroes[0])
    this.lastRecruit = u
    return u
  }

  defenders(t: FrontierTown) {
    const rival=this.b.game.partner!
    let count=rival.hp && dist2(rival,t)<225**2 ? 1 : 0
    for(const u of this.b.units(0))if(u.hp && !u.away && !this.mine(u) && dist2(u,t)<225**2)count++
    return count + countWardens(this.b,t,225)
  }
  canClaim(t: FrontierTown) {
    const b = this.b, banner = this.banner(t)
    // An independent city can fall only through the contested flag.
    if (independentCity(t) && banner.owner===-1) return false
    if (banner.owner === 1 || this.j.unliving.occupied(t) ||
        (t.site >= 0 ? b.wild.guarded(t.site) : b.wilderness[t.wild].guards)) return false
    if (banner.owner === 0) {
      if (this.owner(t) !== foe(this.id) || b.game.kingdoms !== 'war') return false
      if (this.defenders(t)) return false
    }
    return !this.j.guilds.guarded(t) && !b.frontier!.horde?.guarded(t.id) && b.safe(t,0)
  }

  nearby() {
    const j = this.j, h = this.b.game.heroes[0]
    if (!h.hp || h.back || h.slot >= 0 || j.dragon.mounted || j.walking.aboard || j.harvest.flight !== undefined) return -1
    const capital = this.towns[j.seat]
    if (!j.founded && capital && this.held(capital) && j.envoy?.arrived && j.pledged.length >= 2 &&
        dist2(h,capital) <= 215 ** 2 && this.b.safe(capital,0)) return capital.id
    return this.towns.find(t => dist2(h,t) <= 160 ** 2 && this.canClaim(t))?.id ?? -1
  }

  claim(banner?: number, flag?:import('./flagDesign').FlagDesign) {
    const b = this.b, j = this.j, t = this.towns[this.nearby()]
    if (!t) return false
    if (t.id === j.seat && this.held(t)) {
      if (!j.civilization.coronation(banner,flag)) return false
      j.founded = true
      j.foundedAt = b.game.tick
      j.beginCampaign()
      j.envoy = undefined
      b.teams[0].available = true
      const oath = j.heart.coronation!.kind
      if (!j.schools.includes(oath)) j.schools.unshift(oath)
      const joined = this.recruit({x:t.x+55,y:t.y-35},oath)
      j.report({kind:'founded',town:t.id,oath,recruit:joined ? oath : undefined},b.deeds?.achieve('kingdom',0,true))
      b.game.signal(t,'crowned')
      return true
    }
    if (banner !== undefined && banner !== -1) return false
    const first = j.pledged.length === 0
    if (t.site >= 0) b.land.occupy(t.site, 0)
    else {
      Object.assign(b.wilderness[t.wild], {owner:0,at:b.game.tick,claim:-1,progress:1})
      b.award(0,'capture',b.sites.length+t.wild)
      b.teams[0].captures++
    }
    this.assign(t, this.id)
    j.report({kind:'pledge',town:t.id,first,count:j.pledged.length},b.deeds?.achieve('settlement',t.id,true))
    b.game.signal(t,'pledge')
    return true
  }

  private assign(t: FrontierTown, id: Side) {
    // A captured settlement keeps its buildings and goods. Move completed
    // and ongoing projects with the square, without awarding another grant.
    const former = this.lastHolder.get(t.id)
    if (former !== undefined && former !== id) {
      if (t.site >= 0 && this.team(former).rally === t.site) this.team(former).rally = -1
      const projects = this.b.game.asCaptain(former, () => this.j.opening!.works)
      const acquired = projects.filter(p => p.town === t.id)
      for (const p of acquired) projects.splice(projects.indexOf(p), 1)
      const farms=this.b.game.asCaptain(former,()=>this.j.opening!.estate?.farms)
      const parcel=farms?.find(p=>p.town===t.id)
      if(parcel)farms!.splice(farms!.indexOf(parcel),1)
      this.b.game.asCaptain(id, () => {
        this.j.opening!.works.push(...acquired)
        if(parcel)this.j.opening!.estate!.farms.push(parcel)
      })
    }
    this.flags.set(t.id,id)
    this.lastHolder.set(t.id,id)
    t.owner = 0
    t.changed = this.b.game.tick
    t.orcs = false
    t.recruits = t.enlisted = 0
    this.b.game.asCaptain(id, () => {
      this.j.legion.pledge(t)
      if (t.culture === 'orc') this.j.earn('orcHunter', t.id)
      if (t.culture === 'orchard') this.j.earn('healer', t.id)
      this.j.guilds.open(t)
      const opening = this.j.opening!
      if (!opening.pledgedVolunteers.has(t.id)) {
        opening.pledgedVolunteers.add(t.id)
        this.recruit({x:t.x+40,y:t.y+38},'shield')
      }
    })
    for (const seat of SIDES) this.b.game.asCaptain(seat, () => this.council())
    this.j.banners?.refresh()
  }

  private council() {
    const j = this.j, pledged = j.pledged
    if (!pledged.includes(j.seat)) j.seat = pledged[0] ?? -1
    // A ruler may inherit a running commission before founding a capital.
    // Opening.advance reads the project town even while the charter moves.
    const opening = j.opening!
    opening.town = opening.project?.town ?? j.seat
    if (opening.raid && opening.raid.to !== opening.town) delete opening.raid
    const seat = this.towns[j.seat]
    j.home = seat ? {x:seat.x,y:seat.y} : this.bases[this.id]
    const from = pledged.find(i => i !== j.seat)
    if (!j.founded && seat && from !== undefined) {
      j.envoy = {x:seat.x,y:seat.y,from,arrived:true}
    } else j.envoy = undefined
    j.civilization.gather()
  }

  advance() {
    const game = this.b.game
    for (const town of this.towns) {
      if (this.banner(town).owner !== 0) this.flags.delete(town.id)
      else if (!this.flags.has(town.id)) this.assign(town,game.claimant(town))
    }
    for (const id of SIDES) game.asCaptain(id, () => {
      this.council()
      const j = this.j
      j.opening!.advance()
      if (j.founded && game.tick % 300 === 0) this.team(id).points += j.pledged.length
    })
  }
}
