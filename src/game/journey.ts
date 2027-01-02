import { independentCity } from './cityStates'
import { serviceRoll, type ServiceRow } from './soldierService'
import type { RecruitReplacement } from './recruitExchange'
import { peopleView, recordRoad } from './people'
import { decisionView, type SharedDecision } from './sharedDecision'
import type { PeopleBook, PeopleView } from './peopleRules'
import { convoyOfficers, type ConvoyOfficer } from './convoy'
import {Officer} from './officer'
import { openPass, type MountainPass } from './mountainPass'
import { ownsVigil } from './roadVigil'
import { KingdomBanners } from './banners'
import { Stewards, type StewardView } from './stewards'
import type { TownMemory } from './townMemory'
import type { BannersView } from './bannerRules'
import { Conquest, type ConquestView } from './conquest'
import { campaignView, exchangeFront, type CaptainFront } from './captainFront'
import { diagnostics } from './diagnosticHooks'
import { Opening, type OpeningView } from './opening'
import type { Founding, Tradition } from './founding'
import { validFlag, type FlagDesign } from './flagDesign'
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
import { TYPES, type Kind, type Mob } from './content'
import type { FrontierTown } from './frontier'
import { Regalia, type RegaliaView } from './regalia'
import { Wildheart, type WildheartView } from './wildheart'
import { Heart, chosen, foundingSeason, type HeartView } from './heart'
import { Nations, type WealthView } from './wealth'
import { Crossing, type RoadView } from './crossing'
import { CLAIM_RADIUS, wildPlaces } from './wilderness'
import { CAMPS, FIELD, HERO_HP, clamp, dist2, homeSign, reserveSize, type Vec } from './model'
import { rosterLimit } from './muster'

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
  peaceAt?:number
  people?:PeopleView
  service?:ServiceRow[]
  replacements?:RecruitReplacement[]
  convoyOfficers?:ConvoyOfficer[]
  pass?:MountainPass
  memory?:TownMemory
  stewards?: StewardView[]
  captainTrial?: true
  decision?:SharedDecision
  realms?: import('./realms').RealmView
  company?: number[]
  partnerCompany?: number[]
  partnerScouts?: number[]
  partnerLegion?:import('./legion').LegionView
  partnerWorn?: Hoard['worn']
  partnerMastery?: number
  partnerCrown?: import('./crown').Crown
  partnerDrum?: boolean
  partnerStandard?: boolean
  carryingPartnerStandard?: boolean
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
  localFlag?: {
    site:number; town?:number; guards:number; unsafe:boolean
    claimant?:import('./model').Side; pressure?:import('./construction').FlagPressure
  }
  companyFlags?: NonNullable<JourneyView['localFlag']>[]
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
  peaceAt?:number
  peopleBook?:PeopleBook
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
  private otherCampaign?:Conquest
  private firstRuler?:import('./model').Side
  private otherFront?:CaptainFront
  get conquest(){return (this.b.game.visitingPartner&&this.otherCampaign||this.campaign)?.view}
  // Only the first crowned seat advances the rival. The king needs its
  // real orders even before the other ruler has a war map of their own.
  get rivalInvasion(){return (this.firstRuler?this.otherCampaign:this.campaign)?.view.invasion}
  get partnerCommitted(){
    return !!(this.otherFront?.offensive?.phase==='active'||this.otherFront?.operation?.reserve||
      this.otherFront?.siege?.occupation?.counter&&!this.otherFront.siege.occupation.outcome)
  }
  beginCampaign(){
    if(this.campaign)return
    const b=this.b,g=b.game
    if(!b.realms){this.campaign=new Conquest(b);return}
    this.firstRuler=g.seatId
    this.campaign=g.asCaptain(0,()=>new Conquest(b))
    this.otherCampaign=g.asCaptain(1,()=>new Conquest(b))
  }
  opening?: Opening
  founding?: Founding
  private sequence=0
  reports:RoadRecord[]=[]
  private partnerReports?:RoadRecord[]
  private partnerPass?:MountainPass
  // Diagnostics read both co-rulers without swapping the active ruler.
  sharedPass(){return this.partnerPass}
  sharedLegion(){return this.secondLegion?.view}
  private secondLegion?:Legion
  private secondEstate?:import('./estateRules').Estate
  preparePartner(){
    this.treasures.addPartner()
    this.secondLegion=new Legion(this.b)
    const rocks={},farms:import('./estateRules').Farm[]=[]
    const crews:import('./estateRules').SupplyCrew[]=[]
    this.opening!.estate={rocks,farms,crews,pack:{},serial:0}
    if(this.b.realms)this.b.game.withPartner(()=>{
      this.opening!.estate={rocks,farms:[],pack:{},serial:0}
    })
    else this.secondEstate={rocks,farms,crews,pack:{},serial:0}
  }
  swapJournals(){
    if(this.secondLegion){
      const active=this.legion
      this.legion=this.secondLegion
      this.secondLegion=active
    }
    const war=this.conquest?.rival
    if(war){
      if(this.otherCampaign){
        this.campaign!.view.rival=war
        this.otherCampaign.view.rival=war
      }
      exchangeFront(this.b,war,this.otherFront??={})
    }
    // A shared realm has one forge, one wagon and one gate. The travellers,
    // roster, charge, exploration and active menus belong to each captain.
    if(!this.b.realms&&this.pass){
      const s=this.pass,next=this.partnerPass??{gate:s.gate,revealed:s.revealed}
      if(s.forge&&s.road&&!next.forge){
        next.forge=s.forge
        next.road=s.road
      }
      if(s.vigil&&s.road===next.road)next.vigil=s.vigil
      if(s.invited)next.invited=true
      this.pass=next
      this.partnerPass=s
    }
    if(this.secondEstate){
      const active=this.opening!.estate!
      this.opening!.estate=this.secondEstate
      this.secondEstate=active
    }
    this.banners?.swapOrders()
    this.treasures?.swapWearer()
    const active=this.reports
    this.reports=this.partnerReports??[]
    this.partnerReports=active
  }
  report(event:RoadEvent,credit?:number){
    if(!this.opening)return
    if(event.kind==='shipment'||event.kind==='supplyCrew'||event.kind==='reinforce')recordRoad(this.b,event)
    const entry={...event,id:++this.sequence,at:this.b.game.tick,credit}
    diagnostics.get(this.b.game)?.road(entry,this.b.game.seatId)
    this.reports.push(entry)
    if(this.reports.length>20)this.reports.shift()
    // The red army and the intelligence on it belong to one world.
    // Local deployments, individual rewards and civic decisions do not.
    const news=event.kind==='rivalDraft'||event.kind==='rivalSupply'||event.kind==='enemyCompany'||
      event.kind==='marshalMarch'||event.kind==='marshalBreak'||event.kind==='marshalResult'||
      (event.kind==='initiative'&&event.side===1)||
      (event.kind==='tide'&&!['post','follow','regroup'].includes(event.event))
    if(this.b.game.partner&&(!this.b.realms||news)&&!(event.kind==='immortal'&&!event.converted)&&
      !(event.kind==='pass'&&event.result!=='forge'&&event.result!=='post')&&
      !['promotion','milestone','gear','guards','ally','escort','failed','contract','robbery','changed','specialist','missed','duel','horn','crown','firstRite','forage','market','caravanTrade','request','family','rescueTalent','reinforce'].includes(event.kind)){
      const other=this.partnerReports??=[]
      other.push(this.b.realms&&entry.kind==='tide'?{...entry,support:undefined,credit:undefined}:
        credit?{...entry,credit:undefined}:entry)
      if(other.length>20)other.shift()
    }
  }
  earn(oath:Tradition,town?:number){
    const v=this.founding
    if(!v||v.undying||this.founded||oath==='pike'||v.deeds[oath])return
    v.deeds[oath]={at:this.b.game.tick,town}
    this.report({kind:'deed',oath,town})
    if(this.envoy?.arrived)this.civilization.gather()
  }
  founded = false
  foundedAt = 0
  home = CAMPS[0]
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
  get relic(){return this.relics?.snapshot()}
  civilization!:Heart
  get heart(){return this.civilization?.view}
  nations!:Nations
  get wealth(){
    if (this.b.realms && this.b.game.visitingPartner) return {...this.nations.view,crown:this.nations.crown.view}
    return this.nations?.view
  }
  crossing!:Crossing
  get road(){return this.crossing?.view}
  private defended = new Set<number>()
  private trialAttackAt?:number
  envoy?: Envoy
  escort = false
  private receipts: (Supplies | undefined)[] = []
  get supplies(){ return this.receipts[this.b.game.seatId] }
  set supplies(value: Supplies | undefined){ this.receipts[this.b.game.seatId]=value }
  schools: Kind[] = []
  discoveries: Discovery[] = []
  discoveredAt = 0
  get regalia() { return this.hunt.view }
  get dragon() {
    return this.roost.snapshot()
  }
  get afterlife(){
    return this.b.game.visitingPartner ? this.unliving?.snapshot() : this.unliving?.view
  }
  get walking(){
    const v = this.citadel?.view
    return this.citadel?.partnerOwned ? { ...v, partnerOwned:true, partnerAboard:v.aboard, aboard:false } : v
  }
  get diaspora(){return this.guilds?.view}
  get forgotten(){return this.gods?.view}
  get harvest(){
    return this.harvesters?.snapshot()
  }
  get pledged() { return this.b.realms?.townsOf(this.b.game.seatId) ?? this.b.frontier!.towns.filter(t=>t.owner===0).map(t=>t.id) }
  get offers() {
    if (this.b.realms) return this.b.frontier!.towns.filter(t=>this.b.realms!.canClaim(t)).map(t=>t.id)
    return this.founded ? [] : this.b.frontier!.towns.filter(t=>this.offer(t)).map(t=>t.id)
  }
  readonly treasures: Treasures
  get hoard() { return this.treasures.view }
  readonly war: War
  readonly sky: DragonFlight
  readonly stand: Stand
  readonly iron: IronLine
  readonly grove: Guardians
  legion: Legion
  legionFor(u:{captain?:import('./model').Side}){
    return this.secondLegion&&u.captain!==undefined&&u.captain!==this.b.game.seatId?this.secondLegion:this.legion
  }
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
  private nearbyFlag():JourneyView['localFlag'] {
    const b=this.b, h=b.game.heroes[0]
    if(!h.hp)return
    let town: FrontierTown|undefined, site=-1, distance=268**2
    for(const t of b.frontier!.towns){
      const d=dist2(t,h)
      if(d<distance){town=t; site=t.site; distance=d}
    }
    for(let i=0;i<b.sites.length;i++){
      const d=dist2(b.sites[i],h)
      if(d<distance){town=b.frontier!.towns.find(t=>t.site===i); site=i; distance=d}
    }
    if(!town && site<0)return
    return this.flagReport(site,town)
  }
  private flagReport(site:number,town?:FrontierTown):JourneyView['localFlag'] {
    const b=this.b, h=b.game.heroes[0]
    if(town && town.owner===0 && (!b.realms || b.realms.held(town)))return
    const defenders=town && town.owner===0 && b.realms && b.game.kingdoms==='war'?b.realms.defenders(town):0
    const guards=site>=0?b.wild.guardCount(site):independentCity(town)?town.city.guards:b.wilderness[town!.wild].guards
    const extra=town?(b.frontier!.horde?.guardCount(town.id)??0)+
      (this.guilds?.guarded(town)?this.guilds.garrison(town).length:0):0
    let pressure=site>=0?b.land.pressure(site):undefined
    if(site<0 && town){
      let here=0, enemy=0
      for(const hero of b.game.fighters){
        if(!hero.hp || hero.kind && TYPES[hero.kind].air || dist2(hero,town)>CLAIM_RADIUS**2)continue
        if(hero.side)enemy++
        else if(!b.realms || hero===h)here++
      }
      b.game.army.nearby(town,CLAIM_RADIUS,u=>{
        if(TYPES[u.kind].air)return
        if(u.side)enemy++
        else if(!b.realms || b.realms.mine(u))here++
      })
      pressure={here,need:1,enemy,resisted:enemy>0}
    }
    return {site,town:town?.id,guards:guards+extra+defenders,pressure,
      claimant:site>=0?b.land.claimant(site):b.wild.frontier.claimant(town!.wild),
      unsafe:!!town && (b.realms?!b.safe(town,0):!this.founded&&!this.clear(town))}
  }
  get view(): JourneyView {
    const { founded, foundedAt, followers, home, town, ready, leap, seat, envoy, schools, escort } = this
    const {pledged, offers, regalia, dragon}=this
    const { prospects, dens, discoveries, discoveredAt, supplies } = this
    const localFlag=this.nearbyFlag()
    const companyFlags:NonNullable<JourneyView['localFlag']>[]=[]
    for(const [id,site] of this.b.sites.entries()){
      if(localFlag?.site===id || !site.inside?.[0] || !this.b.land.pressure(id))continue
      const report=this.flagReport(id,this.b.frontier!.towns.find(t=>t.site===id))
      if(report)companyFlags.push(report)
    }
    for(const town of this.b.frontier!.towns){
      if(town.wild<0 || town.id===localFlag?.town || this.b.wilderness[town.wild].claim!==0)continue
      const report=this.flagReport(-1,town)
      if(report)companyFlags.push(report)
    }
    const g=this.b.game
    const company:number[]=[], partnerCompany:number[]=[],partnerScouts:number[]=[]
    const reserved=this.b.realms?.otherRoad?.guest
    let pass=reserved&&this.pass?.road?{...this.pass,road:{...this.pass.road,reserved},
      ...(this.pass.expedition?.peace&&{expedition:{...this.pass.expedition,peace:{...this.pass.expedition.peace,reserved}}})}:this.pass
    if(pass?.vigil?.phase==='offer'&&!ownsVigil(this.b,pass.vigil))pass={...pass,vigil:undefined}
    if (g.partner) for(const u of this.b.units(0)) if(u.hp){
      ((u.captain??0)===g.seatId ? company : partnerCompany).push(u.slot)
      if(!this.b.realms&&!u.away&&u.group&&(u.captain??0)!==g.seatId&&g.partnerSquads?.[u.group-1]?.scout)
        partnerScouts.push(u.slot)
    }
    return { founded, foundedAt, followers:g.partner ? company.length : followers, home, town, ready, leap, seat, envoy, schools, escort, opening:this.opening?.view,
      realms:this.b.realms?.view(),peaceAt:this.peaceAt,localFlag,companyFlags:companyFlags.length?companyFlags:undefined,
      people:peopleView(this.b),
      service:this.opening?serviceRoll(this.b):undefined,
      replacements:this.nations.rush.replacements,
      convoyOfficers:this.opening&&this.seat>=0?convoyOfficers(this.b):undefined,
      ...(g.partner && {company, partnerCompany,partnerScouts:partnerScouts.length?partnerScouts:undefined, decision:decisionView(this.b),partnerMastery:g.partnerMastery,
        partnerCrown:g.partnerCrown, partnerDrum:this.b.frontier?.horde?.drummer===g.partner,
        partnerStandard:this.legion.carrier===g.partner,
        carryingPartnerStandard:!this.b.realms&&this.secondLegion?.carrier===g.heroes[0],
        partnerLegion:this.b.realms?undefined:this.secondLegion?.view,
        partnerWorn:this.treasures.forSeat(g.seatId ? 0 : 1).worn}),
      founding:this.founding,conquest:this.founded?campaignView(this.b):undefined,banners:this.banners?.view,pass,
      stewards:this.stewards,memory:this.memory,captainTrial:this.captainTrial,
      unavailable:this.banners?.unavailable,stances:this.banners?.tactics.view,
      reports:this.opening?this.reports:undefined,
      pledged, offers, prospects, dens, regalia, dragon, discoveries, discoveredAt, supplies, hoard:this.hoard, road:this.road, wealth:this.wealth, heart:this.heart,
      history:this.history,wanderers:this.wanderers,relic:this.relic,posting:this.patrol.snapshot(),
      skyCues:this.sky.cues.length?this.sky.cues:undefined,
      stands:this.stand.cues.length?this.stand.cues:undefined,
      militia:this.stand.friends.length?this.stand.friends:undefined,
      challenge:this.stand.challenge?.id,
      standard:this.legion.view, afterlife:this.unliving?.snapshot(), walking:this.walking, harvest:this.harvest, forgotten:this.gods?.snapshot(), diaspora:this.guilds?.snapshot(),
      warCues:this.war.cues.length?this.war.cues:undefined }
  }

  get prospects() {
    // The journal can hear of a fight or an invitation, even when the
    // remembered town on the map has no up-to-date garrison count.
    return this.founded || this.pledged.length >= 2 ? [] : this.b.frontier!.towns
      .filter(p => !independentCity(p) && p.owner === -1 && (this.offer(p) || this.b.wilderness[p.wild]?.guards ||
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
    if (independentCity(p) || p.owner !== -1 || this.unliving?.occupied(p)) return false
    if (p.culture==='orchard' && this.b.frontier!.wagons.some(w=>w.from===p.id && w.escort && !w.escort.road && !w.escort.saved && !w.escort.lost))
      return false
    if (this.defended.has(p.id) || (this.opening?.result==='lost' && this.opening.town===p.id)) return true
    const road=this.escort || this.b.frontier!.view.rescue?.phase==='missed'
    if (p.id===0 && road && !p.orcs && !this.b.wilderness[p.wild].guards) return true
    if (p.orcs) return false
    // The displaced families will vouch for the company that brought
    // them to Ashwick, once it wins their home back.
    if (p.site === 0) return this.dragon.stage==='grown' && !this.dragon.partnerOwned ||
      (road && this.b.frontier!.towns[0].owner===0)
    return p.culture==='forge' && this.regalia.holder==='you' && !this.b.game.partnerCrown
  }

  // This is the adventurer's journal. Scouts, distant siege reports and
  // watching a town from above can't write an entry on their behalf.
  private discover() {
    const b = this.b
    if (!b.game.fighters.some(h => !h.side && h.hp && !h.back)) return
    const nearby = (p?: Vec) => !!p && b.game.fighters.some(h => !h.side && h.hp && !h.back &&
      (!b.realms || h===b.game.heroes[0]) && dist2(h,p) <= 410 ** 2)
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
    if (!this.discoveries.includes('blades') && ((r.holder === 'you' && !b.game.partnerCrown) || nearby(r)))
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
    if (!b.realms) this.opening?.advance()
    for (const [i,receipt] of this.receipts.entries())
      if (receipt && b.game.tick-receipt.at>=300) this.receipts[i]=undefined
    this.treasures.advance()
    this.hunt.advance()
    if (b.realms) {
      b.realms.advance()
      // The first coronation starts one rival clock, even if the guest
      // founded first. Each ruler keeps a separate chart of fronts and losses.
      if(this.firstRuler!==undefined&&this.otherCampaign&&this.campaign){
        const first=this.firstRuler,primary=first?this.otherCampaign:this.campaign
        const second=first?this.campaign:this.otherCampaign
        b.game.asCaptain(first,()=>primary.advance())
        b.game.asCaptain(first?0:1,()=>{
          if(this.founded)second.advance(false,primary.view.invasion)
        })
      }
      for (const seat of [0,1] as const) b.game.asCaptain(seat,()=>{
        if(this.founded)openPass(b)
        this.discover()
        if(this.dragon.stage==='grown' && !this.dragon.partnerOwned) this.earn('fireDrake')
      })
      return
    }
    this.discover()
    if (f.roadsfolk?.rescued) this.escort=true
    const teach = (kind:Kind) => { if (!this.schools.includes(kind)) this.schools.push(kind) }
    if (this.dragon.stage==='grown') {
      teach('fireDrake')
      this.earn('fireDrake')
    }
    if (this.regalia.holder==='you') teach('spellblade')
    if (f.horde?.view.stolen) teach('demolisher')
    if ((!this.schools.includes('wolfRider') || this.founding&&!this.founding.deeds.wolfRider&&!this.founded) &&
        b.wilderness.some((q,i)=>q.owner===0 && wildPlaces(b)[i].kind==='lair')){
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
      v.full=team.muster!.entered>=rosterLimit(team.era,team.muster)||!this.unliving.vacancies()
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
    if (this.unliving && !this.unliving.vacancies()) return false
    if (b.realms) return !!b.realms.recruit(p,kind)
    if (m.entered >= rosterLimit(t.era,m)) return false
    const u = b.units(0)[m.entered++]
    if(this.founding)this.founding.full=m.entered>=rosterLimit(t.era,m)
    m.staged = Math.min(m.staged, rosterLimit(t.era,m) - m.entered)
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
    if (this.b.realms) return this.b.realms.nearby()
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
    return (!!this.b.realms || !this.founded) && h.hp > 0 && !h.back && this.town>=0
  }

  found(expected?:number,flag?:FlagDesign) {
    if (!this.canFound()) return false
    if(flag!==undefined&&(!this.founding||this.town!==this.seat||!validFlag(flag)))return false
    const b = this.b, g = b.game, t = b.teams[0]
    if (b.realms) return b.realms.claim(expected,flag)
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
    if (!this.civilization.coronation(expected,flag)) return false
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
      this.beginCampaign()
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

  respite(p: Vec, safe: (q: Vec) => boolean) {
    // Retreat a little way toward the ruins. Try either flank when a
    // patrol, a river or a wall blocks that route.
    const toward = Math.atan2(this.home.y - p.y, this.home.x - p.x)
    for (const r of [260, 410, 600, 760]) for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = toward + turn * Math.PI / 4
      const q = { x: clamp(p.x + Math.cos(a) * r, 34, FIELD.width - 34),
        y: clamp(p.y + Math.sin(a) * r, 34, FIELD.height - 34) }
      if (safe(q)) return q
    }
  }
}
