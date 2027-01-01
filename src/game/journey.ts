import {Officer} from './officer'
import { openPass, type MountainPass } from './mountainPass'
import { KingdomBanners } from './banners'
import { Stewards, type StewardView } from './stewards'
import type { TownMemory } from './townMemory'
import type { BannersView } from './bannerRules'
import { Conquest, type ConquestView } from './conquest'
import { Opening, type OpeningView } from './opening'
import type { Founding, Tradition } from './founding'
import type { RoadEvent, RoadRecord } from './roadRecord'
import {Patrol,type PatrolView} from './patrol'
import {Chronicle,type ChronicleView} from './chronicle'
import {Travelers,type TravelersView} from './travelers'
import {Relics,type RelicView} from './relics'
import type { Basin } from './basin'
import { Unliving } from './unliving'
import { WalkingRealm, type WalkingView } from './walkingRealm'
import { Diaspora, type DiasporaView } from './diaspora'
import { Forgotten, type ForgottenView } from './forgotten'
import { Harvesters, type HarvestView } from './harvesters'
import { Legion, type LegionView } from './legion'
import { Stand, type StandCue } from './stand'
import { IronLine } from './ironLine'
import { Guardians } from './guardians'
import { War, type WarCue } from './war'
import { DragonFlight, type SkyCue } from './dragonFlight'
import { Treasures, type Hoard } from './treasures'
import type { Kind, Mob } from './content'
import type { FrontierTown } from './frontier'
import { Regalia, type RegaliaView } from './regalia'
import { Wildheart, type WildheartView } from './wildheart'
import { Heart, chosen, foundingSeason, type HeartView } from './heart'
import { Nations, type WealthView } from './wealth'
import { Crossing, type RoadView } from './crossing'
import { wildPlaces } from './wilderness'
import { CAMPS, FIELD, HERO_HP, clamp, dist2, homeSign, reserveSize, type Vec } from './model'
import { baseLimit } from './muster'

type Envoy = Vec & { from: number; arrived: boolean }
export type Supplies = Vec & {
  at: number
  hp: number
  horn: number
  points: number
  healed: string[]
  revived: string[]
}
export type Discovery = 'dragon' | 'blades' | 'drum' | 'unliving' | 'walking' | 'harvest' | 'gods' | 'army'
export type JourneyView = {
  pass?:MountainPass
  memory?:TownMemory
  stewards?: StewardView[]
  captainTrial?: true
  banners?: BannersView
  unavailable?:number[]
  stances?:Record<number,import('./model').Order>
  conquest?: ConquestView
  opening?: OpeningView
  founding?: Founding
  reports?: RoadRecord[]
  founded: boolean
  foundedAt: number
  followers: number
  home: Vec
  town: number
  ready: boolean
  leap: boolean
  regalia: RegaliaView
  dragon: WildheartView
  discoveries: Discovery[]
  discoveredAt: number
  seat: number
  pledged: number[]
  envoy?: Envoy
  offers: number[]
  prospects: number[]
  dens: number[]
  schools: Kind[]
  escort: boolean
  supplies?: Supplies
  hoard: Hoard
  warCues?: WarCue[]
  skyCues?: SkyCue[]
  stands?: StandCue[]
  militia?: Mob[]
  challenge?:number
  standard?:LegionView
  afterlife?:import('./afterlife').UnlivingView
  walking?:WalkingView
  harvest?:HarvestView
  forgotten?:ForgottenView
  diaspora?:DiasporaView
  road?:RoadView
  wealth?:WealthView
  heart?:HeartView
  history?:ChronicleView
  posting?:PatrolView
  wanderers?:TravelersView
  relic?:RelicView
}

export const PLEDGE_RADIUS = 160
const near = (a: Vec, b: Vec) => dist2(a, b) <= PLEDGE_RADIUS ** 2

export class Journey implements JourneyView {
  // Never publish the actual enemy roll. RivalView carries sightings only.
  enemyCompanies?:import('./enemyCompanies').EnemyCompany[]
  operation?:import('./offensive').Operation
  recovery?:import('./tide').Recovery
  pass?:MountainPass
  readonly stewardService?: Stewards
  get stewards(){return this.stewardService?.view}
  get memory(){return this.stewardService?.townLife?.view}
  captainTrial?: true
  readonly banners?:KingdomBanners
  private campaign?: Conquest
  get conquest(){return this.campaign?.view}
  readonly opening?: Opening
  readonly founding?: Founding
  private sequence=0
  readonly reports:RoadRecord[]=[]
  report(event:RoadEvent, credit?:number) {
    if(!this.opening)return
    this.reports.push({...event,id:++this.sequence,at:this.b.game.tick,credit})
    // Bridge skipped worker frames. The journal keeps the complete run locally.
    if(this.reports.length>20)this.reports.shift()
  }
  earn(oath:Tradition,town?:number){
    const v=this.founding
    if(!v||this.founded||oath==='pike'||v.deeds[oath])return
    v.deeds[oath]={at:this.b.game.tick,town}
    this.report({kind:'deed',oath,town})
    if(this.envoy?.arrived)this.civilization.gather()
  }
  founded = false
  foundedAt = 0
  readonly home = CAMPS[0]
  seat = -1
  hunt!: Regalia
  roost!: Wildheart
  unliving!: Unliving
  citadel!:WalkingRealm
  harvesters!:Harvesters
  gods!:Forgotten
  guilds!:Diaspora
  officer!:Officer
  chronicle!:Chronicle
  patrol!:Patrol
  travelers!:Travelers
  relics!:Relics
  get history(){return this.chronicle?.view}
  get wanderers(){return this.travelers?.view}
  get relic(){return this.relics?.view}
  civilization!:Heart
  get heart(){return this.civilization?.view}
  nations!:Nations
  get wealth(){return this.nations?.view}
  crossing!:Crossing
  get road(){return this.crossing?.view}
  private defended = new Set<number>()
  private trialAttackAt?:number
  envoy?: Envoy
  escort = false
  supplies?: Supplies
  readonly schools: Kind[] = []
  readonly discoveries: Discovery[] = []
  discoveredAt = 0
  get regalia() { return this.hunt.view }
  get dragon() { return this.roost.view }
  get afterlife(){return this.unliving?.view}
  get walking(){return this.citadel?.view}
  get diaspora(){return this.guilds?.view}
  get forgotten(){return this.gods?.view}
  get harvest(){return this.harvesters?.view}
  get pledged() { return this.b.frontier!.towns.filter(t=>t.owner===0).map(t=>t.id) }
  get offers() { return this.founded ? [] : this.b.frontier!.towns.filter(t=>this.offer(t)).map(t=>t.id) }
  readonly treasures: Treasures
  get hoard() { return this.treasures.view }
  readonly war: War
  readonly sky: DragonFlight
  readonly stand: Stand
  readonly iron: IronLine
  readonly grove: Guardians
  readonly legion: Legion
  constructor(private b: Basin, opening = false, staged = false) {
    if (opening) {
      this.opening = new Opening(b)
      this.banners=new KingdomBanners(b)
      if(!staged)this.stewardService=new Stewards(b)
      this.founding = {deeds:{},progress:0,full:false}
    }
    this.treasures=new Treasures(b)
    this.war=new War(b)
    this.sky=new DragonFlight(b)
    this.stand=new Stand(b)
    this.iron=new IronLine(b)
    this.grove=new Guardians(b)
    this.legion=new Legion(b)
  }

  start() {
    const t = this.b.teams[0]
    t.muster!.entered = 0
    t.available = false
    this.b.frontier?.dawn(this.b)
    this.hunt = new Regalia(this.b)
    this.roost = new Wildheart(this.b, this.regalia)
    this.unliving = new Unliving(this.b)
    this.unliving.dawn()
    this.citadel=new WalkingRealm(this.b)
    this.citadel.dawn()
    this.harvesters=new Harvesters(this.b)
    this.harvesters.dawn()
    this.gods=new Forgotten(this.b)
    this.gods.dawn()
    this.guilds=new Diaspora(this.b)
    this.guilds.dawn()
    this.crossing=new Crossing(this.b)
    this.crossing.dawn()
    this.relics=new Relics(this.b)
    this.nations=new Nations(this.b)
    this.nations.dawn()
    this.civilization=new Heart(this.b)
    this.civilization.dawn()
    this.chronicle=new Chronicle(this.b)
    this.patrol=new Patrol(this.b)
    this.travelers=new Travelers(this.b)
    this.officer=new Officer(this.b)
    this.chronicle.dawn()
    this.travelers.dawn()
  }

  get followers() { return this.b.game.army.count(this.b.game.heroes[0]) }
  get leap() { return this.founded && this.b.teams[0].era >= 3 }
  get ready() { return this.canFound() }
  get view(): JourneyView {
    const { founded, foundedAt, followers, home, town, ready, leap, seat, envoy, schools, escort } = this
    const {pledged, offers, regalia, dragon}=this
    const { prospects, dens, discoveries, discoveredAt, supplies } = this
    return { founded, foundedAt, followers, home, town, ready, leap, seat, envoy, schools, escort, opening:this.opening?.view,
      founding:this.founding,conquest:this.conquest,banners:this.banners?.view,pass:this.pass,
      stewards:this.stewards,memory:this.memory,captainTrial:this.captainTrial,
      unavailable:this.banners?.unavailable,stances:this.banners?.tactics.view,
      reports:this.opening?this.reports:undefined,
      pledged, offers, prospects, dens, regalia, dragon, discoveries, discoveredAt, supplies, hoard:this.hoard, road:this.road, wealth:this.wealth, heart:this.heart,
      history:this.history,wanderers:this.wanderers,relic:this.relic,posting:this.patrol.view,
      skyCues:this.sky.cues.length?this.sky.cues:undefined,
      stands:this.stand.cues.length?this.stand.cues:undefined,
      militia:this.stand.friends.length?this.stand.friends:undefined,
      challenge:this.stand.challenge?.id,
      standard:this.legion.view, afterlife:this.unliving?.view, walking:this.walking, harvest:this.harvest, forgotten:this.forgotten, diaspora:this.diaspora,
      warCues:this.war.cues.length?this.war.cues:undefined }
  }

  get prospects() {
    // The journal can hear of a fight or an invitation, even when the
    // remembered town on the map has no up-to-date garrison count.
    return this.founded || this.pledged.length >= 2 ? [] : this.b.frontier!.towns
      .filter(p => p.owner === -1 && (this.offer(p) || this.b.wilderness[p.wild]?.guards ||
        this.b.frontier!.horde?.guarded(p.id) || this.guilds?.guarded(p)))
      .map(p => p.id)
  }

  get dens() {
    const needsDen=this.founding?this.envoy?.arrived&&!this.founding.deeds.wolfRider:!this.schools.length
    return !this.founded && needsDen && this.pledged.length >= 2
      ? wildPlaces().flatMap((p,i) => p.kind === 'lair' && this.b.wilderness[i].owner === -1 ? [i] : [])
      : []
  }

  // Follow the actual attackers home to their target. A fight on the
  // approach counts. During a flight, credit defeating the actual ambush
  // or protecting the families, even if a detachment does the fighting.
  battle(m: Mob, place?: number) {
    const f = this.b.frontier!
    const id = place === undefined ? f.horde?.destination(m) : f.towns.find(t=>t.wild===place)?.id
    if(id===undefined)return
    const t=f.towns[id]
    if(t.culture==='orchard' && !t.orcs){
      const e=f.wagons.find(w=>w.from===id && w.escort && !w.escort.road)?.escort
      if(e && !e.lost && !e.saved && e.hunters.includes(m.id) && dist2(m,t)>170**2)e.intercepted=true
      if(e || t.salvage || dist2(m,t)<226**2)return
    }
    this.defended.add(id)
  }

  win(t:FrontierTown){
    if(this.defended.has(t.id))return
    this.defended.add(t.id)
    this.stand.emit('pledge',t,t,t,0,65,24,96,0)
  }

  private offer(p: FrontierTown) {
    if (p.owner !== -1 || this.unliving?.occupied(p)) return false
    if (p.culture==='orchard' && this.b.frontier!.wagons.some(w=>w.from===p.id && w.escort && !w.escort.road && !w.escort.saved && !w.escort.lost))
      return false
    if (this.defended.has(p.id) || (this.opening?.result==='lost' && this.opening.town===p.id)) return true
    const road=this.escort || this.b.frontier!.view.rescue?.phase==='missed'
    if (p.id===0 && road && !p.orcs && !this.b.wilderness[p.wild].guards) return true
    if (p.orcs) return false
    // The displaced families will vouch for the company that brought
    // them to Ashwick, once it wins their home back.
    if (p.site === 0) return this.dragon.stage==='grown' ||
      (road && this.b.frontier!.towns[0].owner===0)
    return p.culture==='forge' && !!this.b.teams[0].crown
  }

  // This is the adventurer's journal. Scouts, distant siege reports and
  // watching a town from above can't write an entry on their behalf.
  private discover() {
    const b = this.b, h = b.game.heroes[0]
    if (!h.hp || h.back) return
    const nearby = (p?: Vec) => !!p && dist2(h, p) <= 410 ** 2
    const creature = (id?: number) => id !== undefined && b.creatures.some(m => m.id === id && m.hp && nearby(m))
    const record = (id: Discovery) => {
      this.discoveries.push(id)
      this.discoveredAt = b.game.tick
    }
    const d = this.dragon, r = this.regalia, q = b.frontier?.horde?.view
    if (!this.discoveries.includes('dragon') && (d.stage !== 'nest' || nearby(d.nest) || creature(d.mother)))
      record('dragon')
    // Meeting Nyx on the starting road gives away nothing. Only the
    // actual bearer or the fallen Crown reveals what she's hunting.
    if (!this.discoveries.includes('blades') && (r.holder === 'you' || nearby(r)))
      record('blades')
    if (!this.discoveries.includes('drum') && q && (q.stolen || nearby(q.spoils) || nearby(q.drumsAt) || creature(q.mountain)))
      record('drum')
    if(this.unliving.view.discovered && !this.discoveries.includes('unliving'))record('unliving')
    if(this.walking.discovered && !this.discoveries.includes('walking'))record('walking')
    if(this.harvest.discovered && !this.discoveries.includes('harvest'))record('harvest')
    if(this.forgotten.discovered && !this.discoveries.includes('gods'))record('gods')
    if(this.diaspora.discovered && !this.discoveries.includes('army'))record('army')
  }

  advance() {
    const b = this.b, f = b.frontier!, towns = f.towns
    this.opening?.advance()
    if (this.supplies && b.game.tick - this.supplies.at >= 300) delete this.supplies
    this.treasures.advance()
    this.hunt.advance()
    this.discover()
    if (f.roadsfolk?.rescued) this.escort=true
    const teach = (kind:Kind) => { if (!this.schools.includes(kind)) this.schools.push(kind) }
    if (this.dragon.stage==='grown') {
      teach('fireDrake')
      this.earn('fireDrake')
    }
    if (b.teams[0].crown) teach('spellblade')
    if (f.horde?.view.stolen) teach('demolisher')
    if ((!this.schools.includes('wolfRider') || this.founding&&!this.founding.deeds.wolfRider&&!this.founded) &&
        b.wilderness.some((q,i)=>q.owner===0 && wildPlaces()[i].kind==='lair')){
      teach('wolfRider')
      this.earn('wolfRider')
    }
    if(this.founded){
      openPass(b)
      this.campaign?.advance()
      if(this.trialAttackAt!==undefined&&b.game.tick>=this.trialAttackAt){
        delete this.trialAttackAt
        const h=b.game.heroes[0]
        h.hp=Math.min(h.hp,Math.round(HERO_HP*.6))
        // Stay just inside the 258-unit detection radius. Beyond it the
        // undead turn around and head home instead of attacking.
        const giant=this.unliving.spawn('giant',{x:h.x+234,y:h.y+62},0)
        giant.hp=Math.ceil(giant.max*.55)
        for(const angle of [-.68,-.37,-.06,.55,.86,1.17])
          this.unliving.spawn('revenant',{x:h.x+249*Math.cos(angle),y:h.y+249*Math.sin(angle)},0)
      }
      return
    }
    const v=this.founding
    const held=(t:FrontierTown)=>t && (this.opening?this.opening.construction.held(t):t.owner===0)
    const lost=this.envoy && (!held(towns[this.seat])||!held(towns[this.envoy.from]))
    if(lost&&this.envoy&&v)this.report({kind:'envoy',town:this.seat,from:this.envoy.from,state:'recalled'})
    if (!held(towns[this.seat])) {
      this.seat=towns.find(held)?.id ?? -1
      delete this.envoy
    }
    const seat=towns[this.seat]
    if(lost)delete this.envoy
    if(v){
      const team=b.teams[0]
      v.full=team.muster!.entered>=baseLimit(team.era)
      if(!this.envoy)v.progress=0
      if(lost){
        v.blocked='occupied'
        this.civilization.gather()
      }
    }
    if (!seat || (this.opening?this.opening.result!=='saved':!this.schools.length)) return
    if (!this.envoy) {
      const t=towns.find(t=>t!==seat && held(t))
      if (!t) return
      this.envoy={x:t.x,y:t.y,from:t.id,arrived:false}
      if(v)this.report({kind:'envoy',town:seat.id,from:t.id,state:'sent'})
    }
    const e=this.envoy
    if(v){
      v.blocked=this.blocked(seat)?'danger':undefined
      if(e.arrived)v.progress=1
      // The delegates can point out an occupation, without revealing the
      // garrison, scouting the road or changing which towns offer a pledge.
      const fort=v.fort===undefined?undefined:towns[v.fort]
      if(!v.deeds.orcHunter&&(!fort?.orcs||fort.owner!==-1||this.unliving.occupied(fort)))
        v.fort=towns.filter(t=>t.owner===-1&&t.orcs&&!this.unliving.occupied(t))
          .sort((a,c)=>dist2(a,seat)-dist2(c,seat))[0]?.id
    }
    if (e.arrived) return
    const p=v?b.navigation.walk(e,seat,0):b.navigation.roam(e,seat), d=Math.max(1,Math.sqrt(dist2(e,p)))
    if(v && (dist2(e,p)<1 || b.navigation.separated(e,seat,0))){
      v.blocked='road'
      return
    }
    e.x+=(p.x-e.x)*Math.min(1,21/d)
    e.y+=(p.y-e.y)*Math.min(1,21/d)
    e.arrived=dist2(e,seat)<92**2
    if(v){
      const start=Math.max(1,Math.sqrt(dist2(towns[e.from],seat))-92)
      v.progress=e.arrived?1:Math.max(v.progress,1-(Math.sqrt(dist2(e,seat))-92)/start)
    }
    if (e.arrived) {
      if(v)this.civilization.gather()
      b.game.signal(seat,'council')
      if(v)this.report({kind:'envoy',town:seat.id,from:e.from,state:'arrived'})
    }
  }

  // Local volunteers keep their own jobs. During the founding season
  // another school needs a teacher here to lead specialist training.
  student(town:FrontierTown) {
    const n=town.recruits
    if (n%2===0) return
    const classNumber=(n-1)/2
    const oath=this.heart.coronation?.kind
    if(!oath)return this.schools.length?this.schools[classNumber%this.schools.length]:undefined
    const guests=this.schools.filter(k=>k!==oath)
    if(classNumber%3!==2||!guests.length)return oath
    const guest=guests[Math.floor(classNumber/3)%guests.length]
    if(this.b.game.tick-this.foundedAt<foundingSeason&&
      !this.heart.homes.some(a=>a.town===town.id&&a.kind===guest))return oath
    return guest
  }

  // Use first lives from the same roster that will later fill the army.
  // The first volunteers keep their identities when the kingdom is born.
  join(p: Vec, kind: Kind) {
    const b = this.b, t = b.teams[0], m = t.muster!
    if (m.entered >= baseLimit(t.era)) return false
    const u = b.units(0)[m.entered++]
    if(this.founding)this.founding.full=m.entered>=baseLimit(t.era)
    m.staged = Math.min(m.staged, baseLimit(t.era) - m.entered)
    b.enlist(u, p)
    b.train(u, kind)
    b.constrain(u, 0)
    b.strengths[0] = this.followers
    t.ground = b.onGround(0)
    return true
  }

  private clear(p: Vec) {
    const b = this.b, rival = b.game.heroes[1]
    return !(rival.hp && dist2(rival, p) < 200 ** 2) &&
      !b.units(1).some(u => u.hp && dist2(u, p) < 200 ** 2) &&
      !b.creatures.some(m => m.hp && dist2(m, p) < 226 ** 2 &&
        (m.id!==b.frontier?.horde?.mountain || b.frontier?.horde?.drum!==undefined))
  }

  private blocked(t: FrontierTown) {
    return !!(this.opening&&t.danger) || !this.clear(t) || this.guilds.guarded(t) || this.b.frontier!.horde?.guarded(t.id)
  }

  // The guards of a wild stronghold can be out on the road. A nearby
  // friendly traveller is welcome, but a surviving garrison must be beaten.
  get town() {
    if (this.founded) return this.seat
    const b = this.b, h = b.game.heroes[0]
    return b.frontier?.towns.find(p => {
      const council=p.id===this.seat
      if(council&&this.opening){
        const from=this.envoy&&b.frontier!.towns[this.envoy.from]
        return this.opening.result==='saved' && this.envoy?.arrived && from && from!==p &&
          this.opening.construction.held(p) && this.opening.construction.held(from) &&
          near(h,p) && h.slot===-1 && !this.dragon.mounted && !this.walking.aboard &&
          this.harvest.flight===undefined && !this.blocked(p)
      }
      if (council ? !this.envoy?.arrived || !chosen(this.heart.delegates,h) : !near(h,p)) return false
      if (!this.clear(p) || this.guilds.guarded(p) || b.frontier?.horde?.guarded(p.id)) return false
      if (council) return p.owner===0 && b.frontier?.towns[this.envoy!.from].owner===0
      if (!this.offer(p)) return false
      if (p.site >= 0) return b.sites[p.site].owner === -1 && !b.wild.guarded(p.site)
      const wild = b.wilderness[p.wild]
      return wild.owner === -1 && !wild.guards && !b.frontier?.horde?.guarded(p.id)
    })?.id ?? -1
  }

  canFound() {
    const h = this.b.game.heroes[0]
    return !this.founded && h.hp > 0 && !h.back && this.town>=0
  }

  found(expected?:number) {
    if (!this.canFound()) return false
    const b = this.b, g = b.game, t = b.teams[0]
    const town = b.frontier!.towns[this.town]
    if (town.id!==this.seat) {
      const first=this.seat<0 && !this.opening?.project, known=this.schools.length
      if (expected!==undefined && expected!==-1) return false
      if (town.site>=0) b.land.occupy(town.site,0)
      else {
        const state=b.wilderness[town.wild]
        state.owner=0
        state.at=g.tick
        state.claim=-1
        state.progress=1
        t.captures++
        b.award(0,'capture',b.sites.length+town.wild)
      }
      // A liberated garrison knows the horde's tactics. Conquerors can
      // earn their banner without ever chasing a magical artifact.
      if (town.orcs && !this.schools.includes('orcHunter')) this.schools.push('orcHunter')
      if (this.seat<0) this.seat=town.id
      this.defended.delete(town.id)
      this.legion.pledge(town)
      this.report({kind:'pledge',town:town.id,first,count:new Set([...this.pledged,town.id]).size,school:this.schools[known]},
        this.b.deeds?.achieve('settlement',town.id,true))
      if(town.orcs)this.earn('orcHunter',town.id)
      g.signal(town,'pledge')
      return true
    }
    if (!this.civilization.coronation(expected)) return false
    this.founded=true
    this.foundedAt=g.tick
    delete this.envoy
    b.raiseCamp(0)
    t.available = true
    g.army.reserves[0] = reserveSize(g.size)
    const h = g.heroes[0], oath=this.heart.coronation!.kind
    // The oath's first volunteer has priority over the camp guards. A
    // full roster keeps every veteran, and the receipt claims no new hire.
    if(this.opening){
      this.campaign=new Conquest(b)
      const joined=this.join({x:h.x+55,y:h.y-35},oath)
      this.report({kind:'founded',town:town.id,oath,recruit:joined?oath:undefined},this.b.deeds?.achieve('kingdom',0,true))
    }
    const x = this.home.x + homeSign(0) * 100
    for (const dy of [-42, 42]) {
      if(this.join({ x, y: this.home.y + dy }, 'shield'))this.banners?.post(b.units(0)[t.muster!.entered-1],-1)
    }
    if (!this.opening) {
      this.join({ x: h.x, y: h.y - 42 }, 'shield')
      this.join({ x: h.x, y: h.y + 42 }, 'archer')
      const company:Kind[]=oath==='wolfRider'?['wolfRider','outrider','wolfRider']:
        oath==='healer'?['healer','knight','healer']:
        oath==='fireDrake'?['fireDrake','drakeGuard','fireDrake']:this.schools
      for (const [i,kind] of company.entries()) this.join({x:h.x+55,y:h.y+i*30-35},kind)
    }
    // In the local three-oath encounter each ruler faces the same assault.
    if(this.heart.trial==='oaths'){
      h.hp=Math.min(h.hp,360)
      for(let i=0;i<12;i++)this.unliving.spawn(i%5?'revenant':'giant',
        {x:h.x+(i-5)*37,y:h.y+253+i%3*43},0)
    }
    // The paired rehearsal leaves the ceremony clear before the same
    // wounded giant arrives from the east for the two horn orders.
    if(this.heart.trial==='council')this.trialAttackAt=g.tick+180
    g.signal(h, 'crowned')
    b.survey[0].refresh(b, 0)
    return true
  }

  respite(p: Vec) {
    // Retreat a little way toward the ruins. Try either flank when a
    // patrol, a river or a wall blocks that route.
    const toward = Math.atan2(this.home.y - p.y, this.home.x - p.x)
    for (const r of [260, 410, 600]) for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = toward + turn * Math.PI / 4
      const q = { x: clamp(p.x + Math.cos(a) * r, 34, FIELD.width - 34),
        y: clamp(p.y + Math.sin(a) * r, 34, FIELD.height - 34) }
      if (this.clear(q) && this.b.supply.clear(0, q) && !this.b.navigation.separated(p, q, 0)) return q
    }
  }
}
