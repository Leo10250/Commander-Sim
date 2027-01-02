import type { Basin } from './basin'
import { machine, TYPES } from './content'
import type { FrontierTown, FrontierWagon } from './frontier'
import { advanceWagon, placeWagon, roadLength } from './kingsRoad'
import { dist2, type Vec } from './model'
import type { StewardView } from './stewards'
import { plot } from './townWorks'
import { healTownHeroes } from './settlementService'
import { stock } from './wealth'

export type District = Vec & { kind:'homes'|'orchard'|'sanctuary'; start:number; done?:number }
export type ReliefCart = FrontierWagon & { start:number; hp:number; max:number }
export type TownMemory = {
  town:number
  trial?:true
  lodge?:Vec
  founder?:string
  apprentice?:string
  successor?:string
  inherited?:number
  independent?:number
  seconds:number
  reason?:'danger'|'lost'|'captain'|'residents'|'fruit'|'trade'
  districts:District[]
  cart?:ReliefCart
  delivered:number
  treated:number
  lastVisit?:number
  departed?:number
  history:MemoryReport[]
}
export type MemoryReport = {
  kind:'memory'; town:number; at:number
  event:'apprentice'|'successor'|'independent'|'homes'|'orchard'|'sanctuary'|'sent'|'delivered'|'lost'|'return'
  name:string; founder:string; to?:number; healed?:number
  stage?:number; opened?:boolean
  changes?:MemoryReport['event'][]
  before?:number; population:number
}
// Regular play uses the same clock as the Ashwick checkpoint.
export const MEMORY_SECONDS = {lodge:75,apprentice:150,successor:270,homes:150,orchard:360,sanctuary:660} as const

type Work = District['kind']
const projects:Work[]=['homes','orchard','sanctuary']
const lots:Record<Work,number[][]>={
  homes:[[490,-110],[475,70],[335,125],[-310,75]],
  orchard:[[536,151],[300,82],[310,206],[-300,-172]],
  sanctuary:[[550,-95],[258,-235],[420,-244],[-244,-251]]
}
const point=({x,y}:Vec)=>({x,y})

// The lodge belongs to Ashwick. Only teaching depends on the appointment.
// Keep the road, the town's clock and the last visit independent of the roster.
export class TownLife {
  readonly view:TownMemory={town:1,seconds:0,districts:[],delivered:0,treated:0,history:[]}
  private work=0
  private lastCare=0
  private nextCart=0
  private lastHarvest=0
  private departure?:{population:number; stage:number; events:Set<MemoryReport['event']>}
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  private get home(){return this.b.frontier!.towns[this.view.town]}
  private held(t:FrontierTown){return this.j.opening!.construction.held(t)}
  private tell(event:MemoryReport['event'],extra:Partial<MemoryReport>={}){
    const v=this.view
    const e:MemoryReport={kind:'memory',at:this.now,event,town:v.town,founder:v.founder!,
      name:v.successor??v.apprentice??v.founder!,population:this.home.population,...extra}
    if(event!=='return'){
      this.departure?.events.add(event)
      // Keep the founding story even on a long campaign with many deliveries.
      if(!v.history.some(p=>p.event===event))v.history.push(e)
    }
    this.j.report(e)
  }

  milestone(t:FrontierTown,hall:StewardView){
    const v=this.view
    if(t.id!==v.town || hall.gift!=='oath')return false
    v.lodge=point(hall)
    v.founder=hall.name
    if(hall.stage===1)return false
    if(hall.stage===2){
      // Never take the same artisan away from a royal garden or a caravan.
      const mira=this.j.civilization.mira,m=mira.view
      v.apprentice=m.stage==='apprentice' && m.active===undefined && m.town===t.id &&
        mira.posting===t.id && !this.j.heart.travelers.some(a=>a.name===m.name)?m.name:'Lina'
      this.tell('apprentice')
    }
    if(hall.stage===3)this.inherit(hall)
    return true
  }
  private inherit(hall:StewardView){
    const v=this.view
    if(v.inherited!==undefined || !v.apprentice)return
    v.successor=v.apprentice
    v.inherited=this.now
    v.seconds=0
    this.tell('successor',{stage:hall.stage})
  }
  relieve(hall:StewardView){
    const v=this.view
    if(hall.town!==v.town || hall.gift!=='oath' || !v.successor || v.independent!==undefined)return
    v.independent=this.now
    this.tell('independent')
  }

  private aid(p:Vec,radius:number,power:number){
    let hp=healTownHeroes(this.b,power,h=>dist2(h,p)<radius**2)
    this.b.game.army.nearby(p,radius,u=>{
      if(!u.hp || u.captive || u.recovering || machine(u.kind) || this.b.realms&&!this.b.realms.mine(u))return
      const gain=Math.min(power,Math.max(0,TYPES[u.kind].hp-u.hp))
      u.hp+=gain
      hp+=gain
    },0)
    if(hp)this.j.stand.emit('mend',p,p,p,0,50,20,radius,0)
    return Math.round(hp)
  }
  private localCare(hall:StewardView){
    const v=this.view
    if(this.now<this.lastCare+300 || !v.lodge || hall.state==='working'||hall.state==='defending')return
    this.lastCare=this.now
    // The local staff keep the dispensary open during a recall. A qualified
    // successor can also serve the square and cover the garrison in a siege.
    v.treated+=this.aid(v.lodge,155,v.successor?24:10)
    if(v.successor)v.treated+=this.aid(this.home,195,18)
  }
  private build(t:FrontierTown){
    const v=this.view, market=this.j.nations
    const count=v.districts.filter(d=>d.done!==undefined).length
    const kind=projects[count]
    if(!kind)return
    const end=MEMORY_SECONDS[kind]
    let district=v.districts[count]
    const start=end-60
    // Pause at the next decision if the town lacks the means. A windfall
    // cannot complete three projects on the same tick after a long siege.
    if(!district && this.work>=start*60){
      if(t.population<7){v.reason='residents';return}
      if(kind==='orchard'&&!market.exportable(t.id,'fruit')){v.reason='fruit';return}
      if(kind==='sanctuary' && (t.lastTrade??0)<=v.inherited!){v.reason='trade';return}
      const site=plot(this.b,t,[...this.j.opening!.works,...this.j.stewards!,...v.districts],false,lots[kind])
      if(!site)return
      if(kind==='orchard'&&!market.take(t.id,undefined,'fruit'))return
      district={...site,kind,start:this.now}
      v.districts.push(district)
    }
    this.work+=6
    v.seconds=Math.floor(this.work/60)
    if(!district||this.work<end*60)return
    district.done=this.now
    if(kind==='homes')t.population+=4
    if(kind==='orchard')this.lastHarvest=this.now
    if(kind==='sanctuary')this.nextCart=this.now+30*60
    this.j.stand.emit('pledge',t,district,district,0,85,24,112,0)
    this.tell(kind)
  }

  private dispatch(t:FrontierTown){
    const v=this.view,market=this.j.nations
    if(!v.districts.some(d=>d.kind==='sanctuary'&&d.done!==undefined)||v.cart||this.now<this.nextCart)return
    this.nextCart=this.now+15*60
    const others=this.b.frontier!.towns.filter(p=>p!==t&&this.held(p)&&(roadLength(t.id,p.id)??0)>0)
    const dest=others.sort((a,b)=>Number(b.danger)-Number(a.danger)||dist2(a,t)-dist2(b,t))[0]
    if(!dest||!market.take(t.id,dest.id,'fruit'))return
    v.cart={...point(t),from:t.id,to:dest.id,kind:'trade',load:1,cargo:'fruit',dir:0,start:this.now,hp:120,max:120}
    placeWagon(v.cart,0)
    this.nextCart=this.now+180*60
    this.tell('sent',{to:dest.id})
  }
  private travel(cart:ReliefCart){
    const b=this.b,v=this.view,t=b.frontier!.towns[cart.to]
    if(this.now%30===0){
      const attack=b.game.army.closest(1,cart,116)||b.creatures.find(m=>m.hp&&dist2(m,cart)<116**2&&b.frontier!.horde?.destination(m)!==undefined)
      if(attack)cart.hp-=b.game.army.closest(0,cart,154)?3:16
    }
    if(cart.hp<=0 || !this.held(t) || !advanceWagon(cart,6.5,this.j.walking?.breaches,b.starAge)){
      this.tell('lost',{to:t.id})
      delete v.cart
      return
    }
    if(dist2(t,cart)>42**2)return
    delete v.cart
    v.delivered++
    const healed=this.aid(t,310,46)
    v.treated+=healed
    this.j.nations.deliver(t.id,'fruit',v.town)
    this.tell('delivered',{to:t.id,healed})
  }
  private visit(t:FrontierTown,hall:StewardView){
    const h=this.b.game.heroes[0],v=this.view
    if(!h.hp||h.back||h.slot!==-1)return
    if(!this.departure && dist2(h,t)>700**2){
      v.departed=this.now
      this.departure={population:t.population,stage:hall.stage,events:new Set()}
    }else if(this.departure && (dist2(h,t)<310**2 || dist2(h,hall)<150**2 ||
      v.districts.some(d=>dist2(d,h)<112**2))){
      const {population,stage,events}=this.departure
      const elapsed=this.now-v.departed!
      delete this.departure
      delete v.departed
      if(!events.size && stage===hall.stage && elapsed<45*60)return
      v.lastVisit=this.now
      this.tell('return',{before:population,changes:[...events],opened:!stage&&!!hall.stage,stage:hall.stage})
      this.j.stand.emit('pledge',t,hall,hall,0,80,22,112,0)
    }
  }
  advance(halls:StewardView[]){
    const v=this.view
    if(v.cart)this.travel(v.cart)
    const hall=halls.find(a=>a.town===v.town && a.gift==='oath')
    if(!hall)return
    v.founder=hall.name
    const t=this.home
    delete v.reason
    if(!this.held(t)){v.reason='lost';return}
    this.localCare(hall)
    if(!v.successor){
      v.seconds=(hall.stage===0?MEMORY_SECONDS.lodge:hall.stage===1?MEMORY_SECONDS.apprentice:MEMORY_SECONDS.successor)-hall.seconds
      if(hall.state!=='working')v.reason=t.danger?'danger':'captain'
    }else if(t.danger)v.reason='danger'
    else{
      this.build(t)
      if(v.districts.some(d=>d.kind==='orchard'&&d.done!==undefined)&&this.now-this.lastHarvest>=90*60){
        const q=this.j.wealth.stores[t.id]
        q.stock.fruit=Math.min(9,stock(q,'fruit')+2)
        this.lastHarvest=this.now
      }
      this.dispatch(t)
    }
    this.visit(t,hall)
  }
}
