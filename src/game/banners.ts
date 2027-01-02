import type { Infantry } from './army'
import { orderCaptainRaid, recallCaptainRaid } from './captainRaid'
import { orderSiege } from './captainSiege'
import { orderOffensive, recallOffensive } from './offensive'
import { orderTide, regroupAtFlag } from './tide'
import { orderInitiative, recallRelief } from './initiative'
import { RELIEF_RESERVE, watchKey } from './initiativeTypes'
import { freeForRoad } from './roadVigil'
import type { Basin } from './basin'
import type { BannerOrder, BannerPost, BannersView } from './bannerRules'
import type { Companion } from './fellowship'
import { TYPES, type Dispatch } from './content'
import { guardPost, homeAlarm, HOME_RADIUS, HOME_SHARE } from './homeGuard'
import { isWater } from './map'
import { CAMPS, FIELD, dist2, type Side, type Vec } from './model'
import { TownDrill } from './townDrill'
import { GROWTH_SLOTS } from './muster'
import { FieldTactics } from './fieldTactics'
import { sendFieldOrder, temporaryGoal } from './fieldCommand'
import { advanceColumns, advanceSupport, dispatchPatrol, dropSupport, sendCompany, supplyBlocked } from './armySupport'
import { hasAlarm } from './kingdom'
import { invading } from './rivalCampaign'
import { center, disband, membersOf } from './squads'
import { countGuard, townPost, watchRadius } from './townDefense'
import { rivalInRange } from './kingdomCombat'
import { besideRider, summonSlot } from './mountedOrders'

// The soldier keeps a posting even while serving a field order. The posting
// belongs to this person, never the next recruit issued the same roster slot.
type Posting = {town:number; serial:number; called:boolean; delivered:boolean; loan?:boolean; target?:Vec; staging?:Vec & {until:number}}
const xy=(p:Vec)=>({x:p.x,y:p.y})
// The other player's captain is visible on a shared post, but only
// the captain's own company can count them towards its watch.
function localCaptain(p:BannerPost){
  const slot=p.captainSlot
  return slot!==undefined&&p.slots.includes(slot)?slot:undefined
}
// Meet visitors on the town side of the hall, even if its only open lot
// lies beyond the boundary where the captain can serve the settlement.
const hallPost=(home:Vec,hall:Vec)=>{
  const scale=Math.min(.8,82/Math.sqrt(dist2(home,hall)))
  return {x:home.x+(hall.x-home.x)*scale,y:home.y+(hall.y-home.y)*scale}
}
const empty=():BannersView=>({
  posts:[],detached:[],party:0,assigned:0,available:0,marching:0,joined:0,active:false,all:false,
})

export class KingdomBanners implements BannersView {
  posts:BannerPost[]=[]
  detached:number[]=[]
  homeSlots:number[]=[]
  unavailable:number[]=[]
  readonly tactics:FieldTactics
  party=0
  assigned=0
  available=0
  marching=0
  joined=0
  active=false
  all=false
  rally?:Vec
  private otherAll=false
  private otherRally?:Vec
  // Shared towns train both armies. Each ruler has a different roster,
  // assembly clock, route, and destination, even at the very same gate.
  private personal?:BannersView
  private otherPersonal?:BannersView
  // Read the last completed muster. Rebuilding a view could issue new orders.
  musterSnapshot(seat:Side){
    if(!this.b.game.partner)return this
    return seat===this.b.game.seatId?this.personal:this.otherPersonal
  }
  private otherSupport?:BannersView['support']
  private otherSupply?:import('./armySupport').SupportState
  private otherResting?:Record<number,boolean>
  private otherAssembling?:Record<number,number>
  private summonsHome?:Partial<Record<Side,true>>
  swapOrders(){
    const {all,rally,personal,support,supply,resting,assembling}=this
    this.all=this.otherAll
    this.rally=this.otherRally
    this.personal=this.otherPersonal
    this.support=this.otherSupport
    this.supply=this.otherSupply
    this.resting=this.otherResting
    this.assembling=this.otherAssembling
    this.otherAll=all
    this.otherRally=rally
    this.otherPersonal=personal
    this.otherSupport=support
    this.otherSupply=supply
    this.otherResting=resting
    this.otherAssembling=assembling
  }
  private flagFor(u:Infantry){return this.mine(u)?this.rally:this.otherRally}
  private mine(u:Infantry){return !this.b.game.partner || u.captain===this.b.game.seatId}
  // The dead have no training town. Guard the summoner's capital or
  // another held post if it falls. Never use a marching column's center.
  summonPost(){
    const b=this.b,j=b.journey!
    if(!this.summonsHome?.[b.game.seatId])return
    const town=j.seat>=0&&this.held(j.seat)?j.seat:this.posts.find(p=>p.town>=0&&this.held(p.town))?.town
    return town===undefined?b.realms?.returnPoint()??j.home:b.frontier!.towns[town]
  }
  note?:BannersView['note']
  support?:BannersView['support']
  supply?:import('./armySupport').SupportState
  // Leave the initial object graph intact for campaigns saved before
  // standing orders. An absent policy identifies one of those saves.
  private policy?:'auto'|'party'|'lead'='auto'
  private garrisons?:Record<number,number>
  private resting?:Record<number,boolean>
  private assembling?:Record<number,number>
  private postings=new Map<Infantry,Posting>()
  private interrupted?:WeakMap<Infantry,{serial:number; called?:boolean; guard?:Dispatch}>
  private captains=new Map<number,Companion>()
  private announced=new Set<number>()
  private previous=new Map<number,number>()
  readonly drill:TownDrill
  private hundred=false
  private guestHundred?:boolean
  constructor(private b:Basin){
    this.drill=new TownDrill(b)
    this.tactics=new FieldTactics(b)
  }

  private withSummons(view:BannersView){
    const dead=this.b.journey!.unliving
    if(!dead.view.allies.length)return view
    const h=this.b.game.heroes[0],home=this.summonPost()
    let count=0,marching=0,deployed=0,following=0
    for(const m of dead.view.allies)if(dead.mobile(m)){
      count++
      const cmd=m.undead.command
      if(!home&&(cmd?cmd.order!=='follow':!this.rally&&h.order!=='follow')){
        deployed++
        continue
      }
      const goal=home??(cmd?h:this.rally??h)
      const reach=goal===h?Math.max(watchRadius,summonSlot(following++).radius+24):watchRadius
      if(m.undead.role==='dragon'?dist2(m,goal)>reach**2:
          !besideRider(m,goal,this.b.freeze,reach,this.b.journey?.walking?.breaches))marching++
    }
    if(count){
      view.summons={count,home:!!home,returning:home?marching:0}
      if(!home){
        if(deployed)view.summons.deployed=deployed
        view.assigned+=deployed
        view.marching+=marching
        view.joined+=count-marching-deployed
      }
    }
    return view
  }

  // The crown and the first Black Bell can raise a company before any
  // town is held. Bound callers and a partner's dead stay out of it.
  private get canCommand(){return this.posts.length>0||this.b.journey!.unliving.hasMobile}

  // A view read (including the guest's network snapshot) must never
  // advance an assembly timer, release a patrol or change an order.
  get commandPosts(){return this.b.game.partner?(this.personal??this.personalView()).posts:this.posts}
  // A shared clinic still packs just one set of dressings per cooldown.
  get sharedPacking(){return this.b.realms?undefined:this.otherSupply?.packed}

  get view():BannersView|undefined{
    if(!this.canCommand)return
    const {posts,detached,party,assigned,available,marching,joined,active,all,rally,note,mode,support}=this
    const recruitment=this.drill.snapshot()
    if(this.b.game.partner)return this.withSummons({...(this.personal??this.personalView()),all,rally,support,recruitment,
      note:note&&(!this.b.realms||this.held(note.town))?note:undefined})
    return this.withSummons({posts,detached,homeSlots:this.homeSlots,party,assigned,available,marching,joined,active,all,rally,note,mode:posts.length?mode:undefined,support,recruitment})
  }

  // Legacy expedition saves have no per-seat snapshots. Project their
  // current postings immediately, even before the first simulation tick.
  private personalView(alarms?:Set<number>){
    // The buildings and training clock are national. Only offer the troops
    // this captain can actually call, release, or order into the field.
    const units=this.b.units(0), own=(i:number)=>this.mine(units[i])
    const view=empty(),destination=this.rally??this.b.game.heroes[0]
    let assembled=0
    view.posts=this.posts.filter(p=>!this.b.realms || this.held(p.town)).map(p=>{
      const slots=p.slots.filter(own)
      const home=p.town<0 ? CAMPS[0] : this.b.frontier!.towns[p.town]
      const local:BannerPost={...p,slots,stationed:0,marching:0,joined:0,deployed:0,center:xy(home),returning:undefined,atFlag:0}
      let x=0,y=0,arrived=0
      for(const i of slots){
        const u=units[i],a=this.postings.get(u)!
        if(!a.called){
          local.stationed++
          countGuard(this.b,local,u,home)
        }
        else if(a.delivered)local.joined++
        else {local.marching++;x+=u.x;y+=u.y}
        if(a.called&&dist2(u,destination)<260**2)arrived++
      }
      if(local.marching)local.center={x:x/local.marching,y:y/local.marching}
      if(local.returning){
        local.returning.x/=local.returning.count
        local.returning.y/=local.returning.count
      }
      view.joined+=local.joined
      view.marching+=local.marching
      assembled+=arrived
      if(alarms)this.trackArrival(local,arrived)
      return local
    })
    for(const u of units)if(u.hp && this.mine(u)){
      const post=this.postings.get(u)
      const local=post && view.posts.find(p=>p.town===post.town)
      if(local?.slots.includes(u.slot))continue
      if(!post&&!this.busy(u)){
        view.party++
        if(dist2(u,destination)<260**2)assembled++
      }
      else {
        view.assigned++
        if(local&&!this.unavailableForDuty(u)&&(post?.called||u.group)){
          local.deployed=(local.deployed??0)+1
          if(post?.called)view.active=true
        }
      }
    }
    const spare=view.posts.length?this.spares().length:0
    for(const p of view.posts){
      this.setWatch(p,spare)
      if(p.town>=0){
        if(alarms)this.prepare(p,alarms.has(p.town))
        else p.resting=this.resting?.[p.town]??true
      }else if(alarms)p.calls=this.companyCalls(p,alarms.has(p.town))
      view.available+=p.stationed-p.guards
    }
    view.active ||= view.marching+view.joined>0
    view.detached=this.detached.filter(own)
    view.homeSlots=this.homeSlots.filter(own)
    if(!alarms)return view
    this.personal=view
    if(this.b.realms)this.trackArmy(assembled,view.active)
    if(!view.posts.length)this.all=false
    if(!view.active&&this.rally&&!view.posts.some(p=>p.resting===false)&&!this.b.journey!.unliving.hasMobile)
      this.rally=undefined
    return view
  }

  private get defended(){
    const j=this.b.journey!
    return j.seat>=0&&j.opening?.result==='saved'
  }

  get mode():BannersView['mode']{
    // Each co-op commander calls their own columns. National automatic
    // dispatch cannot choose a destination on behalf of both commanders.
    if(this.b.game.partner||!this.b.journey?.stewards)return
    if(this.all)return 'all'
    if(this.policy==='auto')return this.defended?'lead':'party'
    return this.policy??(this.active?'lead':'party')
  }
  get standingOrders(){return !!this.mode||!!this.b.game.partner}

  reinforcing(town:number){
    if(this.b.game.partner)return !this.all&&town>=0&&this.resting?.[town]===false&&this.held(town)
    return this.mode==='lead'?this.resting?.[town]!==true:
      this.mode==='party'&&this.resting?.[town]===false
  }

  private restorePolicy(){
    if(this.policy!==undefined||!this.b.journey?.stewards)return
    // Old saves have the actual postings, but no record of the last button
    // pressed. Preserve a stand-down and any individual towns left behind.
    this.policy=this.active||this.all?'lead':this.defended?'party':'auto'
    if(this.active&&!this.all)for(const p of this.posts)
      if(p.stationed>p.guards&&!p.marching&&!p.joined&&!p.deployed)(this.resting??={})[p.town]=true
  }

  private held(id:number){
    const j=this.b.journey!,town=this.b.frontier!.towns[id]
    return id===-1?j.founded:!!town&&j.opening!.construction.held(town)
  }

  post(u:Infantry,town:number){
    if(u.side || !u.hp || !this.held(town))return
    this.tactics.forget(u)
    u.guard=false
    u.rotation=undefined
    this.postings.set(u,{town,serial:u.serial,called:this.mine(u)?this.all:this.otherAll,delivered:false})
  }

  private announce(kind:NonNullable<BannersView['note']>['kind'],town:number,count:number){
    this.note={kind,town,count,at:this.b.game.tick}
    if(kind!=='lost')this.b.journey!.report({kind:'muster',state:kind,town,count,
      captain:this.captains.get(town)?.name,flag:!!this.rally})
  }
  private trackArmy(assembled:number,active:boolean){
    const guest=this.b.realms&&this.b.game.seatId===1
    if(!active||assembled<100||(guest?this.guestHundred:this.hundred))return
    if(guest)this.guestHundred=true
    else this.hundred=true
    this.announce('army',-1,assembled)
  }
  // Each player may rally the same town's troops separately. Reserve
  // key -1 for the host camp and -2 for the guest camp.
  private arrivalKey(town:number){return this.b.game.seatId?-3-town:town}
  private trackArrival(p:BannerPost,arrived:number){
    const n=p.marching+p.joined
    if(this.mode||!n)return
    const key=this.arrivalKey(p.town),old=this.previous.get(key)??0,threshold=Math.ceil(n*.75)
    // Supply columns send their own delivery report, with cargo and losses.
    if(arrived>=threshold&&old<threshold&&!this.support?.columns.some(c=>c.town===p.town))
      this.announce('arrived',p.town,arrived)
    this.previous.set(key,Math.max(arrived,old))
  }

  trained(town:number,count:number){
    if(!count||this.mode)return
    if(!this.announced.has(town)){
      this.announced.add(town)
      this.announce('ready',town,count)
    }else if(this.b.game.tick-(this.note?.at??0)>900)this.announce('trained',town,count)
  }

  // No squad slot is consumed. Squads, medical recovery and civilian work
  // temporarily supersede the standing order and release it when done.
  target(u:Infantry){
    if(u.side||u.group||u.duty||u.recovering)return
    if(this.tactics.directive(u))return this.tactics.target(u)
    const v=this.b.journey?.pass?.vigil
    if(v?.meeting&&v.phase==='offer'&&u.slot===v.slot&&u.serial===v.serial)return v.meeting
    const p=this.postings.get(u)
    if(p?.serial===u.serial)return p.target
  }
  posted(u:Infantry){return this.postings.get(u)?.serial===u.serial}
  arrived(u:Infantry){return this.posted(u)&&!!this.postings.get(u)?.delivered}
  // A direct map selection can recall individual guards without emptying
  // every settlement. Keep their original post for the next Home order.
  callSelected(u:Infantry) {
    const posting=this.postings.get(u)
    if (!this.b.game.partner || !this.mine(u) || posting?.serial!==u.serial || posting.called) return
    posting.called=true
    posting.delivered=false
    posting.target=undefined
    u.guard=false
    u.rotation=undefined
  }
  stationed(u:Infantry){
    const p=this.postings.get(u)
    return p?.serial===u.serial&&!p.called&&!u.group
  }
  // A wounded captain keeps their post. A captain on campaign recovers
  // with the party instead, just like any other companion.
  captainHome(u:Infantry){
    const p=this.postings.get(u)
    if(!this.b.journey?.stewards||p?.serial!==u.serial||p.called||
       this.captains.get(p.town)?.index!==u.slot)return
    const home=this.b.frontier!.towns[p.town]
    const held=()=>this.held(p.town)?home:undefined
    return this.b.realms&&u.captain!==undefined ? this.b.game.asCaptain(u.captain,held) : held()
  }
  guardTown(u:Infantry){
    if(!u.hp||u.side||!this.stationed(u)||this.busy(u))return
    return this.b.frontier!.towns[this.postings.get(u)!.town]
  }
  braced(u:Infantry){
    const t=this.guardTown(u)
    return t&&dist2(u,t)<=watchRadius**2&&!this.b.navigation.cuts(u,t,0)
  }
  private key(town:number){return this.b.game.seatId?~town:town}
  private watch(p:BannerPost){
    const percent=p.town<0?HOME_SHARE[this.b.teams[0].policy??1]:20
    const target=p.town>=0?this.garrisons?.[this.key(p.town)]:undefined
    return target??Math.ceil((p.slots.length+(p.deployed??0))*percent/100)
  }
  private setWatch(p:BannerPost,spare:number){
    const units=this.b.units(0),watch=this.watch(p)
    if(p.town>=0){
      p.minimum=watch
      p.manual=this.garrisons?.[this.key(p.town)]!==undefined
      p.capacity=spare+p.slots.filter(i=>i!==p.captainSlot&&!this.tactics.directive(units[i])).length
    }
    const slot=localCaptain(p),captain=slot!==undefined&&this.stationed(units[slot])
    p.guards=Math.min(watch,p.stationed-Number(captain))
    if(captain&&(this.b.journey?.stewards||p.manual))p.guards++
  }
  // A higher minimum can draw from ordinary field recruits. Never transfer
  // another town's watch, companions, siege assets, crews or ordered squads.
  private spares(){
    const friends=this.b.frontier!.view.fellowship
    return this.b.units(0).filter(u=>u.hp&&this.mine(u)&&!this.busy(u)&&!this.posted(u)&&
      !TYPES[u.kind].air&&!TYPES[u.kind].major&&!this.tactics.directive(u)&&!friends?.some(c=>c.index===u.slot))
  }
  private lend(u:Infantry,town:number){
    this.post(u,town)
    this.postings.get(u)!.loan=true
  }
  // Local trainees already go straight to their post. Once per second,
  // route newly available field recruits to the nearest unfilled watch.
  // Never take guards from a different post or reverse a direct summons.
  private fillWatches(){
    if(this.all||!this.garrisons||this.b.game.heroes[0].order!=='follow')return
    const vacancies=new Map<number,number>()
    for(const key in this.garrisons){
      const town=this.b.game.seatId?~Number(key):Number(key)
      const n=this.garrisons[Number(key)]
      if(n>0&&town>=0&&this.held(town))vacancies.set(town,n)
    }
    if(!vacancies.size)return
    for(const [u,a] of this.postings){
      const n=vacancies.get(a.town)
      if(!n||!this.mine(u)||u.serial!==a.serial||!u.hp||a.called||this.busy(u)||
        this.captains.get(a.town)?.index===u.slot||this.tactics.directive(u))continue
      if(n===1)vacancies.delete(a.town)
      else vacancies.set(a.town,n-1)
      if(!vacancies.size)return
    }
    const towns=this.b.frontier!.towns
    for(const u of this.spares()){
      let id=-1,nearest=Infinity
      for(const town of vacancies.keys()){
        const d=dist2(towns[town],u)
        if(d<nearest){id=town;nearest=d}
      }
      if(id<0)break
      this.lend(u,id)
      const n=vacancies.get(id)!
      if(n===1)vacancies.delete(id)
      else vacancies.set(id,n-1)
    }
  }
  private garrison(town:number,change:Extract<BannerOrder,{action:'garrison'}>['count']){
    const local=this.view?.posts.find(p=>p.town===town)
    if(town<0||!local)return false
    // Resolve each press on the authority. A second press may arrive before
    // the first roster snapshot, especially when a guest is setting a watch.
    const goal=local.minimum??0
    const count=change==='more'?Math.min(GROWTH_SLOTS,goal+1):change==='less'?Math.max(0,goal-1):change
    if(count!=='auto'&&(!Number.isInteger(count)||count<0||count>GROWTH_SLOTS))return false
    this.restoreWatch()
    const key=this.key(town)
    if(count==='auto'){
      if(this.garrisons)delete this.garrisons[key]
    }else (this.garrisons??={})[key]=count
    const home=this.b.frontier!.towns[town],units=this.b.units(0)
    const near=(a:Infantry,c:Infantry)=>dist2(a,home)-dist2(c,home)
    const rows=local.slots.filter(i=>i!==local.captainSlot).map(i=>units[i]).filter(u=>!this.tactics.directive(u))
    const native=rows.filter(u=>!this.postings.get(u)!.loan)
    const loans=rows.filter(u=>this.postings.get(u)!.loan).sort(near)
    const keep=count==='auto'?0:Math.max(0,count-native.length)
    for(const u of loans.slice(keep))this.postings.delete(u)
    const extra=this.spares().sort(near).slice(0,Math.max(0,keep-loans.length))
    for(const u of extra)this.lend(u,town)
    const target=count==='auto'?Math.ceil((native.length+Number(localCaptain(local)!==undefined)+(local.deployed??0))*.2):count
    const candidates=native.concat(loans.slice(0,keep),extra)
    candidates.sort((a,c)=>Number(this.stationed(c))-Number(this.stationed(a))||near(a,c))
    for(const u of candidates.slice(0,target)){
      const a=this.postings.get(u)!
      a.called=false
      a.delivered=false
      delete a.staging
      u.rotation=undefined
    }
    this.refresh()
    return true
  }
  // Leaving total mobilization restores the watch and the captain. Do
  // not pull anyone out of a detached squad or a tactical assignment.
  private restoreWatch(){
    if(!this.all)return
    this.all=false
    this.policy='lead'
    for(const p of this.view?.posts??[]){
      let need=this.watch(p)
      for(const [u,a] of this.postings){
        if(!this.mine(u)||a.town!==p.town||!u.hp||a.serial!==u.serial||this.busy(u)||this.tactics.directive(u))continue
        if(u.slot!==p.captainSlot){
          if(!need)continue
          need--
        }
        a.called=false
      }
    }
    this.refresh()
  }
  // An explicit change of camp policy (including "Send help" during a
  // siege) can recall a watch without disturbing the town companies.
  setCampWatch(){
    this.restoreWatch()
    const camp=this.view?.posts.find(p=>p.town===-1)
    if(!camp)return
    const watch=Math.ceil(camp.slots.length*HOME_SHARE[this.b.teams[0].policy??1]/100)
    let need=watch-camp.stationed
    if(need>0)this.all=false
    for(const i of camp.slots){
      const a=this.postings.get(this.b.units(0)[i])
      if(need<=0)break
      if(a?.called){a.called=false;this.tactics.forget(this.b.units(0)[i]);need--}
    }
    this.refresh()
  }
  private unavailableForDuty(u:Infantry){
    const t=this.b.realms?.teamFor(u)??this.b.teams[0]
    return u.duty||u.captive||u.recovering||u.slot===t.crew||u.slot===t.assetSlot
  }
  private busy(u:Infantry){
    return u.group||this.unavailableForDuty(u)
  }
  private relieve(town:number,recall=false){
    const c=this.captains.get(town)
    if(!c)return false
    this.captains.delete(town)
    if(c.earnedRank!==undefined){
      c.rank=c.earnedRank
      delete c.earnedRank
    }
    const u=this.b.units(0)[c.index]
    if(this.postings.get(u)?.town===town&&this.posted(u)){
      this.postings.delete(u)
      if(recall&&this.b.journey?.stewards){
        this.tactics.forget(u)
        if(u.hp&&u.group)sendFieldOrder(this.b,0,[c.index],{mission:'return',site:-1,post:-1,x:0,y:0})
      }
    }
    return true
  }
  private appoint(town:number,slot:number){
    if(town<0 || !this.held(town))return false
    const old=this.captains.get(town)
    if(old&&!this.mine(this.b.units(0)[old.index]))return false
    if(slot===-1)return this.relieve(town,true)
    const troop=this.b.units(0),u=troop[slot],stewards=this.b.journey?.stewards
    const c=this.b.frontier!.view.fellowship?.find(v=>v.index===slot)
    if(!c||(!stewards&&c.rank!==2)||c.down||!u?.hp||!this.mine(u)||this.busy(u))return false
    this.restoreWatch()
    // Validate the incoming captain before disturbing either post.
    for(const [id,member] of this.captains)if(member===c)this.relieve(id)
    this.relieve(town,true)
    this.captains.set(town,c)
    this.post(u,town)
    const a=this.postings.get(u)!
    if(stewards){
      if(c.rank!==2){c.earnedRank=c.rank;c.rank=2}
      a.called=false
      this.all=false
    }else if(this.posts.find(p=>p.town===town)?.slots.some(i=>this.mine(troop[i])&&this.postings.get(troop[i])?.called))a.called=true
    return true
  }

  private threatened(id:number,alarm:boolean){
    const b=this.b,j=b.journey!,war=j.conquest
    if(alarm||war?.fronts.some(a=>a.town===id)||
       (war?.invasion?.town===id&&invading(war.invasion)))return true
    if(id<0)return hasAlarm(b.teams[0],b.game.tick)
    const f=b.frontier!
    return f.towns[id].danger||j.opening?.raid?.to===id||
      f.horde?.packs.some(a=>a.to===id&&a.count>0)
  }

  // A clock belongs to a post, not a particular recruit. A second recruit
  // can complete a column earlier. Danger resets the assembly clock.
  private readyAtHome(p:BannerPost){
    const a=this.b.journey?.conquest?.rival?.initiative
    return a&&p.captainSlot!==undefined&&this.mine(this.b.units(0)[p.captainSlot])&&a.orders[watchKey(this.b,p.town)]!=='hold'&&
      !a.active.some(r=>!r.side&&r.home===p.town)?RELIEF_RESERVE:0
  }
  private watchOfficer(p:BannerPost){
    const b=this.b,j=b.journey!,v=j.conquest?.rival
    if(p.town<0||p.captainSlot!==undefined||!j.memory||!v?.initiative||v.trial)return
    const active=v.initiative.active.find(r=>!r.side&&r.home===p.town&&(r.commander??0)===b.game.seatId)
    if(active)return {slot:active.slot,serial:active.serial,name:active.name}
    const t=b.frontier!.towns[p.town],roster=b.units(0)
    return j.legion.watchOfficer(p.slots.map(i=>roster[i]).filter(u=>freeForRoad(b,u)&&
      this.stationed(u)&&!this.tactics.directive(u)&&!b.frontier!.view.comrades?.[u.slot]&&dist2(u,t)<480**2))
  }
  // A deliberate call can release a company without changing any standing
  // order. The last sentries stay even when their own captain is leaving.
  private companyCalls(p:BannerPost,alarm:boolean){
    const b=this.b,j=b.journey!,companies=j.legion.view?.companies
    if(!companies?.length||j.conquest?.rival?.trial)return
    const roster=b.units(0),spare=p.stationed-(p.returning?.count??0)-p.guards
    const calls:NonNullable<BannerPost['calls']>=[]
    for(const c of companies){
      const head=c.captain
      if(!head||!p.slots.includes(head.slot))continue
      const captain=roster[head.slot]
      if(head.serial!==captain.serial||!this.mine(captain)||!this.stationed(captain))continue
      const ready=(u:Infantry)=>freeForRoad(b,u)&&this.stationed(u)&&!this.tactics.directive(u)&&
        !u.swing&&u.stun<=0&&u.slot!==p.captainSlot&&!b.frontier!.view.comrades?.[u.slot]
      const blocked=this.threatened(p.town,alarm)?'danger':supplyBlocked(this,p.town)?'road':
        spare<1?'watch':!ready(captain)||j.pass?.staging&&p.town===1?'busy':undefined
      const slots:number[]=[]
      if(!blocked){
        slots.push(head.slot)
        for(const m of c.members){
          if(slots.length>=spare)break
          if(m.slot!==head.slot&&p.slots.includes(m.slot)&&roster[m.slot].serial===m.serial&&ready(roster[m.slot]))slots.push(m.slot)
        }
      }
      calls.push({name:head.name,serial:head.serial,slots,blocked})
    }
    return calls.length?calls:undefined
  }
  private prepare(p:BannerPost,alarm:boolean){
    p.calls=this.companyCalls(p,alarm)
    p.watchOfficer=this.watchOfficer(p)
    p.reliefReserve=Math.min(p.stationed-p.guards,this.readyAtHome(p))
    const id=p.town,free=p.stationed-p.guards-p.reliefReserve
    p.resting=this.resting?.[id]??(this.b.game.partner?true:undefined)
    if(this.threatened(id,alarm))p.reason='danger'
    else if(this.reinforcing(id)&&supplyBlocked(this,id))p.reason='blocked'
    else if(this.b.journey?.pass?.staging&&id===1)p.reason='orders'
    else if(free>0&&this.reinforcing(id)){
      const h=this.b.game.heroes[0]
      if(!this.rally&&(!h.hp||h.order!=='follow'))p.reason='orders'
      else{
        const now=this.b.game.tick,duration=free>1?12:18
        const old=this.b.game.partner?this.personal?.posts:this.posts
        const cleared=old?.find(post=>post.town===id)?.reason==='blocked'
        const timers=this.assembling??={}
        const start=timers[id]??=cleared?now-(duration-2)*60:now
        p.reason='gathering'
        p.departIn=Math.max(0,duration-Math.floor((now-start)/60))
        return
      }
    }
    if(this.assembling)delete this.assembling[id]
  }

  // The patrol and the marching column leave the same sentries on duty.
  surplus(p:BannerPost){
    const slots:number[]=[],units=this.b.units(0)
    const captain=localCaptain(p)
    let watch=p.guards-Number(captain!==undefined&&this.homeSlots.includes(captain))
    for(const slot of p.slots){
      const u=units[slot],a=this.postings.get(u)!
      if(!this.mine(u)||slot===p.captainSlot||a.called||this.busy(u)||this.tactics.directive(u))continue
      if(watch>0){watch--;continue}
      slots.push(slot)
    }
    return slots
  }
  reserves(){
    // The co-op toggle is only for routine reinforcements. A deliberate
    // emergency call can still borrow one's own surplus from a quiet town.
    return this.commandPosts.filter(p=>(!p.resting||this.b.game.partner)&&p.reason!=='danger'&&!supplyBlocked(this,p.town))
      .flatMap(p=>this.surplus(p))
  }
  mobilize(units:Infantry[]){
    for(const u of units){
      const a=this.postings.get(u)
      if(!a||a.serial!==u.serial||!this.mine(u))continue
      a.called=true
      a.delivered=false
      delete a.staging
      u.rotation=undefined
      u.guard=false
    }
  }
  // A road patrol already cleared the way. Let its survivors wait there
  // during the brief assembly instead of riding back to town, then out again.
  stagePatrol(u:Infantry){
    const a=this.postings.get(u)
    if(a?.serial===u.serial)a.staging={...xy(u),until:this.b.game.tick+2*60}
  }
  // A temporary objective masks each soldier's stance while u.group is
  // active. Keep the original assignment across a second emergency too.
  borrow(u:Infantry){
    const prior=this.b.squadsFor(u)[u.group-1]
    const saved=this.interrupted??=new WeakMap()
    if(prior&&temporaryGoal(prior,this.b)&&saved.get(u)?.serial===u.serial)return
    const guard=prior?.mission==='guard'&&!temporaryGoal(prior,this.b)&&prior.roadPatrol===undefined?prior:undefined
    saved.set(u,{serial:u.serial,called:this.postings.get(u)?.called,guard})
  }
  // A search or pursuit can finish on the world tick. Match the dispatch
  // itself; both rulers can be fighting under their first banner at once.
  finishOrder(q:Dispatch){
    const b=this.b
    if(b.game.partnerSquads?.includes(q))b.game.withPartner(()=>this.resumeOrder(q))
    else this.resumeOrder(q)
  }
  resumeOrder(q:Dispatch){
    const b=this.b,squads=b.teams[0].squads,id=squads.indexOf(q)+1
    if(!id)return
    const returning=new Set<Dispatch>()
    const group=b.units(0).filter(u=>u.group===id&&u.hp&&this.mine(u))
    disband(b,0,id)
    for(const u of group){
      const prior=this.interrupted?.get(u),a=this.postings.get(u)
      this.interrupted?.delete(u)
      if(prior&&prior.serial!==u.serial)continue
      if(a?.serial===u.serial){
        // Saves made before suspended orders only know the town policy.
        if(q.reliefTown!==undefined||prior?.called!==undefined)
          a.called=prior?.called??(this.all||this.reinforcing(a.town))
        a.delivered=false
      }
      const guard=prior?.guard
      if(!guard)continue
      // A temporary patrol may outlive the alliance it was covering.
      if(b.game.kingdoms==='war'&&b.realms?.otherObjective(guard))continue
      let slot=squads.indexOf(guard)
      if(slot<0){
        slot=squads.indexOf(null)
        // A newer squad may occupy a vacated banner. Keep the original
        // position in that case without taking control of the new squad.
        if(slot<0){this.tactics.holdAt(u,guard);continue}
        squads[slot]=guard
        guard.state='march'
        guard.changed=b.game.tick
        if(guard.banner)delete guard.banner.planted
      }
      u.group=slot+1
      returning.add(guard)
    }
    for(const guard of returning){
      const members=membersOf(b,0,squads.indexOf(guard)+1)
      guard.left=guard.start=members.length
      guard.center=center(members,guard)
    }
  }
  // Explicit guard squads have no expiry, even when their anchor
  // coincides with a completed defense or reconquest.
  private releaseRelief(){
    const b=this.b
    for(const q of b.teams[0].squads){
      const id=q?.reliefTown??q?.reclaimTown
      if(!q||id===undefined)continue
      const held=this.held(id)
      if(q.reclaimTown!==undefined&&!held)continue
      if(held&&this.threatened(id,!!homeAlarm(b,0,b.frontier!.towns[id],id<0?HOME_RADIUS:360)))continue
      this.resumeOrder(q)
    }
  }

  // Automatic arrivals must not reissue Follow or recall a detachment.
  // Only change the postings of the actual soldiers leaving the gate.
  private depart(p:BannerPost,automatic=false){
    if(!this.reinforcing(p.town)||p.reason==='danger'||supplyBlocked(this,p.town))return false
    const slots=this.surplus(p).slice(automatic?this.readyAtHome(p):0)
    if(!slots.length)return false
    this.mobilize(slots.map(i=>this.b.units(0)[i]))
    if(this.assembling)delete this.assembling[p.town]
    sendCompany(this.b,this,p.town,slots)
    return true
  }

  // A regular call leaves a local watch. Recall the entire field army only
  // on the explicit all-in order. Neither order creates or teleports a body.
  order(order:BannerOrder){
    this.refresh()
    if(!this.commandPosts.length&&!this.b.journey!.unliving.hasMobile)return false
    const {action}=order
    if(action==='recruitment')return this.drill.setGoals(order.goals)
    if(action==='callCompany'){
      const post=this.commandPosts.find(p=>p.town===order.town)
      const call=post?.calls?.find(c=>c.serial===order.serial)
      if(!post||!call||call.blocked||!call.slots.length||call.slots.length!==order.count)return false
      this.mobilize(call.slots.map(slot=>this.b.units(0)[slot]))
      sendCompany(this.b,this,post.town,call.slots)
      this.refresh()
      return true
    }
    if(action==='offensive')return orderOffensive(this.b,order)
    if(action==='tide')return order.regroup?regroupAtFlag(this.b,order.town):orderTide(this.b,order.town)
    if(action==='stance'||action==='recallRelief')return orderInitiative(this.b,order)
    if(action==='siege'||action==='recallSiege'||action==='recallGuard'){
      const accepted=orderSiege(this.b,order)
      if(accepted)this.refresh()
      return accepted
    }
    if(action==='raid'||action==='recallRaid'){
      const accepted=action==='raid'?orderCaptainRaid(this.b,order.wagon,order.standing,order.bend):recallCaptainRaid(this.b)
      if(accepted)this.refresh()
      return accepted
    }
    if(action==='captain'){
      if(!this.appoint(order.town,order.slot))return false
      recallRelief(this.b,order.town)
      this.refresh()
      this.b.journey?.stewardService?.appoint(order.town,order.slot)
      return true
    }
    const town='town' in order?order.town:undefined
    if(town!==undefined&&(!this.held(town)||!this.commandPosts.some(p=>p.town===town)))return false
    if(action==='garrison')return this.garrison(order.town,order.count)
    if(action==='reinforce'){
      if(!this.b.game.partner||order.town<0||typeof order.enabled!=='boolean')return false
      if(order.enabled){
        this.restoreWatch()
        const local=this.resting??={}
        local[order.town]=false
      }else if(this.resting)delete this.resting[order.town]
      this.refresh()
      advanceSupport(this.b,this,true)
      this.refresh()
      return true
    }
    if(action==='patrol'){
      if(!this.reinforcing(order.town)||!dispatchPatrol(this.b,this,order.town))return false
      this.refresh()
      return true
    }
    if(action==='rally'){
      const {x,y}=order.point
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<20||y<20||x>FIELD.width-20||y>FIELD.height-20||
          isWater(order.point,this.b.freeze))return false
      this.rally={x,y}
      this.regroup()
    }else if(town===undefined){
      if(this.rally&&action==='call')for(const [u,p] of this.postings)if(this.mine(u))p.delivered=false
      this.rally=undefined
      // An expedition muster is an immediate recall. Posted guards on a
      // previous map or tactical order are absent from the free roster.
      // Bring those ranks back too, without pulling in independent scouts.
      if(action==='call'&&this.b.game.partner)this.regroup()
    }
    if(town===undefined){
      const seat=this.b.game.seatId
      this.b.journey!.unliving.regroup()
      if(action==='home')(this.summonsHome??={})[seat]=true
      else if(this.summonsHome)delete this.summonsHome[seat]
    }
    if(action!=='all')this.restoreWatch()
    if(this.b.game.partner&&(action==='home'||action==='all')){
      if(town===undefined)this.resting=undefined
      else if(this.resting)delete this.resting[town]
    }
    // Calling the dead before founding must leave future town policy on auto.
    if(this.mode&&this.posts.length){
      if(town!==undefined){
        const local=this.resting??={}
        if(action==='home')local[town]=true
        else if(this.mode==='party')local[town]=false
        else delete local[town]
      }else{
        this.policy=action==='home'?'party':'lead'
        if(action==='all'||action==='home')this.resting=undefined
      }
    }
    if(action==='all'){
      recallOffensive(this.b)
      orderTide(this.b,-1)
      recallRelief(this.b)
      recallCaptainRaid(this.b)
      orderSiege(this.b,{action:'recallSiege'})
      const guard=this.b.journey?.conquest?.rival?.siege?.occupation
      if(guard&&!guard.outcome)orderSiege(this.b,{action:'recallGuard',at:guard.at})
      this.tactics.clear()
      this.b.recall(0)
      this.b.teams[0].pin=null
      this.refresh()
    }
    if(action==='all')this.all=true
    else if(action==='home')this.all=false
    if(this.mode&&(action==='call'||action==='rally')){
      this.refresh()
      advanceSupport(this.b,this,true)
    }
    const troops=this.b.units(0)
    for(const p of this.view!.posts){
      if(town!==undefined&&p.town!==town)continue
      if(this.mode&&(action==='call'||action==='rally')){
        if(town===undefined||p.reason!=='orders')this.depart(p)
        continue
      }
      const captain=localCaptain(p)
      const keeper=action!=='all'&&(this.b.journey?.stewards||p.manual)&&captain!==undefined&&
        this.homeSlots.includes(captain)?captain:undefined
      let leave=action==='all'?0:p.guards-Number(keeper!==undefined)
      for(const i of p.slots){
        const u=troops[i],a=this.postings.get(u)!
        if(i===keeper)continue
        if(action!=='home'&&!a.called&&i!==p.captainSlot&&leave>0){leave--;continue}
        a.called=action!=='home'
        if(action==='home')this.tactics.forget(u)
        a.delivered=false
        u.rotation=undefined
        u.guard=false
      }
      this.previous.delete(this.arrivalKey(p.town))
    }
    if(action==='home'){
      this.regroup(town,true)
    }else if(action==='all'){
      for(const [u,p] of this.postings)if(this.mine(u))p.called=true
    }
    if(!this.rally&&(town===undefined||action==='call'&&!this.mode)){
      this.b.teams[0].pin=null
      this.b.game.commandArmy(this.b.game.heroes[0],'follow')
    }
    this.refresh()
    if((this.mode&&(action==='home'||action==='all'))||(this.b.game.partner&&this.supply)){
      advanceSupport(this.b,this,true)
      this.refresh()
    }
    return true
  }

  // Disband the summoned companies on a full stand-down. Party members
  // fighting alongside them rejoin the hero. Independent scouts stay out.
  private regroup(town?:number,home=false){
    const returning:number[]=[]
    for(const [u,p] of this.postings)if(this.mine(u)&&p.called&&(town===undefined||p.town===town)){
      if(u.group&&u.hp)returning.push(u.slot)
      this.tactics.forget(u)
      p.delivered=false
      p.called=!home
    }
    if(home&&town===undefined){
      this.tactics.clear()
      const troops=this.b.units(0)
      const groups=new Set(returning.map(i=>troops[i].group))
      for(const u of troops)if(u.hp&&this.mine(u)&&!this.posted(u)&&groups.has(u.group))returning.push(u.slot)
    }
    if(returning.length)sendFieldOrder(this.b,0,returning,{mission:'return',site:-1,post:-1,x:0,y:0})
  }

  // An explicit Follow/Hold/Charge after staging at a map flag returns
  // control of the summoned ranks to the commander, leaving homes alone.
  lead(){
    this.tactics.clear()
    this.b.journey!.unliving.regroup()
    this.rally=undefined
    for(const [u,a] of this.postings)if(this.mine(u)&&a.called)a.delivered=false
    this.refresh()
  }
  advance(){
    this.drill.advance()
    if(this.standingOrders&&this.b.game.tick%60===0){
      this.releaseRelief()
      if(this.b.game.partner)this.b.game.withPartner(()=>this.releaseRelief())
    }
    if (this.b.realms) this.b.game.asCaptain(1, () => this.drill.advance())
    if(this.garrisons&&this.b.game.tick%60===0){
      this.fillWatches()
      if(this.b.game.partner)this.b.game.asCaptain(1,()=>this.fillWatches())
    }
    this.refresh()
    this.advanceDispatch()
    if(this.b.game.partner&&(this.otherResting||this.otherSupply))
      this.b.game.withPartner(()=>this.advanceDispatch())
  }
  private advanceDispatch(){
    if(!this.standingOrders)return
    if(!this.supply&&(!this.commandPosts.length||this.b.game.partner&&!this.resting))return
    advanceColumns(this.b,this)
    if(this.b.game.tick%60)return
    const wasBlocked=this.support?.blocks.length
    advanceSupport(this.b,this)
    // Re-evaluate eligibility after a road closes, a patrol returns, or
    // the road reopens, before any column steps off this second.
    if(wasBlocked||this.support?.blocks.length)this.refresh()
    let sent=false
    for(const p of this.commandPosts)if(p.departIn===0&&this.depart(p,true))sent=true
    if(sent)this.refresh()
  }
  // In war a town can pass directly to the other player without ever
  // disappearing from the combined list. A recapture must start fresh.
  private releasePosts(){
    for(const {town} of this.commandPosts)if(!this.held(town)){
      this.previous.delete(this.arrivalKey(town))
      if(this.resting)delete this.resting[town]
      if(this.assembling)delete this.assembling[town]
      if(this.garrisons)delete this.garrisons[this.key(town)]
      dropSupport(this.b,this,town)
    }
  }
  refresh(){
    this.restorePolicy()
    const b=this.b, h=b.game.heroes[0], f=b.frontier!,units=b.units(0)
    const next=empty(),posts=new Map<number,BannerPost>()
    const alarms=b.game.partner?new Set<number>():undefined
    for(const t of f.towns)if(b.realms ? b.realms.owner(t)!==undefined : this.held(t.id)){
      const record = () => posts.set(t.id,{town:t.id,role:this.drill.role(t),slots:[],stationed:0,guards:0,marching:0,joined:0,
        center:xy(t),drill:this.drill.progress(t),nextBatch:this.drill.batch(t),
        seconds:this.drill.seconds(t),paused:this.drill.paused(t)})
      const owner = b.realms?.owner(t)
      if (owner===undefined) record()
      else b.game.asCaptain(owner,record)
    }
    if(!b.realms && this.held(-1))posts.set(-1,{town:-1,role:'shield',slots:[],stationed:0,guards:0,marching:0,joined:0,
      center:xy(CAMPS[0]),drill:0,seconds:0,nextBatch:0})
    for(const [town,c] of this.captains){
      const p=posts.get(town),u=units[c.index]
      if(!p||(b.realms&&b.realms.owner(f.towns[town])!==u.captain)||!this.posted(u)||this.postings.get(u)?.town!==town||!f.view.fellowship?.includes(c)){
        this.relieve(town)
        continue
      }
      p.captainSlot=c.index
      p.captain=c.name
    }
    if(b.game.partner){
      if(this.personal?.posts.some(p=>!this.held(p.town)))this.releasePosts()
      if(this.otherPersonal?.posts.some(p=>!posts.has(p.town)||b.realms&&this.held(p.town)))
        b.game.withPartner(()=>this.releasePosts())
    }
    for(const p of this.posts)if(!posts.has(p.town)){
      this.announced.delete(p.town)
      this.previous.delete(p.town)
      if(this.garrisons&&p.town>=0){
        delete this.garrisons[p.town]
        delete this.garrisons[~p.town]
      }
      if(this.resting)delete this.resting[p.town]
      if(this.assembling)delete this.assembling[p.town]
      if(p.slots.length)this.announce('lost',p.town,p.slots.length)
    }
    let assembled=0,dispatched=false
    const unavailable:number[]=[],homeSlots:number[]=[]
    for(const u of units){
      const h=b.game.armyLeader(0,u), rally=this.flagFor(u)
      let a=this.postings.get(u)
      if(a&&a.serial!==u.serial){this.postings.delete(u);a=undefined}
      if(a&&(!posts.has(a.town) || (b.realms && b.realms.owner(f.towns[a.town])!==u.captain))){
        // Survivors of a lost post fall back to the closest safe flag.
        const fallback=[...posts.values()].filter(p=>!b.realms || b.realms.owner(f.towns[p.town])===u.captain)
          .sort((x,y)=>dist2(x.center,u)-dist2(y.center,u))[0]
        if(fallback)a.town=fallback.town
        else {this.postings.delete(u);a=undefined}
      }
      if(a)a.target=undefined
      if(!u.hp){
        this.tactics.forget(u)
        if(u.slot===h.slot&&h.hp)next.assigned++
        continue
      }
      const directive=this.tactics.directive(u)
      const fieldOrder=directive?directive!=='follow'||!!rally:!rally&&h.order!=='follow'
      if(this.busy(u)||(a?.called&&fieldOrder)){
        if(this.unavailableForDuty(u))unavailable.push(u.slot)
        else if(a&&(a.called||this.mode&&u.group)){
          // A patrol still belongs to its town. Keep its original watch
          // intact while the patrol is away, without starting a muster.
          const p=posts.get(a.town)!
          p.deployed=(p.deployed??0)+1
          if(a.called)dispatched=true
        }
        next.assigned++
        continue
      }
      if(!a){
        next.party++
        if(dist2(u,rally??h)<260**2)assembled++
        continue
      }
      posts.get(a.town)!.slots.push(u.slot)
    }
    const spare=b.game.partner||!posts.size?0:this.spares().length
    const gaps=b.journey?.citadel?.view.breaches
    const flagIndex=[0,0],called=[0,0]
    for(const p of posts.values())for(const i of p.slots){
      const u=units[i]
      if(this.postings.get(u)!.called)called[u.captain??0]++
    }
    const widths=called.map(n=>Math.ceil(Math.sqrt(n)))
    for(const p of posts.values()){
      const home=p.center
      const homeCount=p.slots.filter(i=>!this.postings.get(units[i])!.called).length
      // The caller can be looking at a different map. Only the defenders'
      // own vision decides whether their town is safe to send a column.
      const owner=b.realms?.owner(f.towns[p.town])
      const check=()=>homeAlarm(b,0,home,p.town<0?HOME_RADIUS:360)
      const threat=!homeCount?undefined:owner===undefined?check():b.game.asCaptain(owner,check)
      const alarm=homeCount&&b.realms&&p.town>=0?rivalInRange(b,f.towns[p.town],360,threat):threat
      if(alarm)alarms?.add(p.town)
      let x=0,y=0,arrived=0
      for(const i of p.slots){
        const u=units[i],a=this.postings.get(u)!
        if(a.called){
          const h=b.game.armyLeader(0,u),rally=this.flagFor(u)
          if(rally){
            const seat=u.captain??0,n=flagIndex[seat]++,width=widths[seat]
            const line=Math.min(width,called[seat]-Math.floor(n/width)*width)
            a.target={x:rally.x+(n%width-(line-1)/2)*27,
              y:rally.y+(Math.floor(n/width)-(Math.ceil(called[seat]/width)-1)/2)*26}
            b.constrain(a.target,0)
          }
          const goal=a.target??h
          // Reopen the march when a rider outruns an already joined
          // company. Opposite banks do not count as a rendezvous.
          if(!rally&&!besideRider(u,h,b.freeze,340,gaps))a.delivered=false
          if(rally?dist2(goal,u)<105**2:besideRider(u,h,b.freeze,206,gaps))a.delivered=true
          if(!a.delivered&&!a.target)a.target=xy(h)
          if(a.delivered)p.joined++
          else {p.marching++;x+=u.x;y+=u.y}
          if(dist2(u,rally??h)<260**2)arrived++
        }else{
          homeSlots.push(i)
          const n=p.stationed++,row=Math.floor(n/8)
          const columns=Math.min(8,homeCount-row*8)
          const hall=i===p.captainSlot&&b.journey?.stewards?.find(s=>s.town===p.town)
          if(a.staging){
            const stop=()=>!this.reinforcing(p.town)||this.threatened(p.town,!!alarm)||!this.rally&&(!h.hp||h.order!=='follow')
            if(b.game.tick>=a.staging.until||(this.mine(u)?stop():b.game.asCaptain(u.captain!,stop)))delete a.staging
          }
          a.target=p.town<0?(alarm?guardPost(u,alarm,home):
            {x:home.x+(n%8-(columns-1)/2)*27,y:home.y+170+row*26}):
            a.staging??(hall&&!alarm?hallPost(home,hall):townPost(n,homeCount,home,alarm))
          b.constrain(a.target,0)
          countGuard(b,p,u,home)
        }
        if(a.target)next.detached.push(i)
      }
      if(p.marching)p.center={x:x/p.marching,y:y/p.marching}
      if(p.returning){
        p.returning.x/=p.returning.count
        p.returning.y/=p.returning.count
      }
      this.setWatch(p,spare)
      if(this.mode)this.prepare(p,!!alarm)
      if(!p.resting&&p.reason!=='danger'&&p.reason!=='blocked')next.available+=p.stationed-p.guards
      next.marching+=p.marching
      next.joined+=p.joined
      assembled+=arrived
      if(!b.game.partner)this.trackArrival(p,arrived)
    }
    this.posts=[...posts.values()]
    if(!this.posts.length)this.all=this.otherAll=false
    this.detached=next.detached
    this.homeSlots=homeSlots
    this.unavailable=unavailable
    this.party=next.party
    this.assigned=next.assigned
    this.available=next.available
    this.joined=next.joined
    this.marching=next.marching
    this.active=this.joined+this.marching>0||dispatched
    if(alarms){
      this.personalView(alarms)
      b.game.withPartner(()=>this.personalView(alarms))
    }else if(!this.active&&(!this.mode||!this.posts.length)&&this.rally&&!b.journey!.unliving.hasMobile)this.rally=undefined
    if(!b.realms)this.trackArmy(assembled,this.active)
  }
}
