import { independentCity } from './cityStates'
import { BANK } from './atlas'
import type { Basin } from './basin'
import type { Mob, Owner } from './content'
import type { Ware } from './estateRules'
import type { Culture, FrontierTown, FrontierWagon } from './frontier'
import { advanceRaids } from './highway'
import type { Dispute, RaidView } from './highwayRules'
import { advanceWagon, placeWagon, roadLength, trunk } from './kingsRoad'
import { stormStops } from './stormRules'
import { MID, dist2, facing, type Side, type Vec } from './model'
import { advanceDisputes, isEmbargoed, routeEmbargoed } from './reprisals'
import type { Find } from './treasures'
import type { Good } from './wealth'
import { raiderCamp, withdraw, type Raider } from './raiders'

export type Merchant = FrontierWagon & {
  id:number; name:string; tier:0|1|2|3; purse:number; sales:number; guards:number[]
  city?:number
  good?:Good; wait:number; contract?:number; robbed?:number; thief?:number; underFire?:number
  hiring?:boolean
  voyage?:number; origin?:number; domestic?:boolean; challenged?:boolean
  // One spare parcel per material. Its value is the actual source town.
  spares?:Partial<Record<Ware,number>>
  traded?:{bought?:true;sold?:true}
  ambushed?:boolean; unguarded?:boolean
  quote?:{price:number; gift?:Find; deed?:boolean}
  shot?:Vec & {at:number}; grab?:{id:number;at:number}; known?:boolean
}
export type Harbor = Vec & {
  rank:1|2|3|4; owner:Owner; voyages:number; quarters:Culture[]; built:number; tribute:number
  claimed?:number; gift?:boolean; shot?:Vec & {at:number}; known?:boolean; toll?:number; captain?:Side
}
export type PrincesView={
  merchants:Merchant[]; markets:Harbor[]; city?:Harbor
  raids?:RaidView[]; disputes?:Dispute[]
  news?:Vec & {at:number;kind:'pledge'|'gift'|'charter'|'loss'|'paid'|'rescued'|'fled'|'blocked'|'turned';name?:string;find?:Find}
}
type Journey = {
  signer?: Side
  sortie?:number
  paid:number; accompanied:number; origin:number; crossed?:number; avoid?:number; dangerUntil:number
  robbers:Raider[]; thief?:{body:Mob;good:Good;from:number}
}

const pos=(p:Vec)=>({x:p.x,y:p.y})
const by=(p:Vec)=>(a:Vec,b:Vec)=>dist2(p,a)-dist2(p,b)
const houses=['Darya','Kestrel','Miko','Jin','Laleh']
export const cityHouses={harbor:'Nerina',citadel:'Halvar'} as const
export const MERCHANT_LIMIT=houses.length+Object.keys(cityHouses).length
const keepsakes:Find[]=['fox','wasp','moth','drumling','wisp']
export const harborName=['','Jetty','Lantern Wharf','Gold Meridian','City of Ten Thousand Flags']
// A refused load may cross several towns before a sale. Protect the original
// supplier as well as the last port and never intercept a commissioned load.
export function foreignWagon(w:Merchant,towns:readonly FrontierTown[]){
  const source=towns[w.origin??w.from],from=towns[w.from]
  return !!source && !!from && !w.domestic && w.bannerSeat===undefined && from.owner!==0 && source.owner!==0
}
// A rejected sale keeps the original supplier and its political protection
// across further legs. Once a city falls its ordinary banner rules apply.
export function independentSupplier(w:Merchant,towns:readonly FrontierTown[]){
  const town=towns[w.origin??w.from]
  return independentCity(town)?town:undefined
}
export function tradingWagon(v:PrincesView,w:Merchant,relicMerchant?:number){
  return w.from!==w.to && w.kind==='trade' && w.load===1 && !!w.good && w.good!=='quiver' &&
    !w.wait && !w.stopped && !w.returning && !w.hiring && !w.challenged &&
    !w.requested && w.requestedBy===undefined && !w.convoy && !w.escort && !w.blue && !w.manifest &&
    !w.grab && w.thief===undefined && w.underFire===undefined && w.id!==relicMerchant &&
    v.merchants[w.id]?.id===w.id && !v.raids?.some(r=>r.merchant===w.id)
}
export function raidWagon(v:PrincesView,w:Merchant,towns:readonly FrontierTown[],relicMerchant?:number){
  return !w.traded && w.contract===undefined && !!towns[w.to] && foreignWagon(w,towns) && tradingWagon(v,w,relicMerchant)
}
export const raidCoins=(w:Merchant)=>4+2*w.tier+Math.min(8,w.purse)
export const raidGift=(w:Merchant)=>w.guards.some(hp=>hp>0)?w.quote?.gift:undefined
export function patron(v:PrincesView,h:Vec){
  return v.merchants.filter(w=>w.good && !w.wait && !w.returning && !w.challenged && dist2(h,w)<156**2)
    .sort((a,b)=>Number(!!b.hiring)-Number(!!a.hiring)||by(h)(a,b))[0]
}
export function port(v:PrincesView,h:Vec){
  return v.markets.find(p=>dist2(h,p)<198**2)
}

// Every wagon belongs to one house. The merchant bears the risk until a
// buyer takes the cargo, even if they must carry it on to a different buyer.
export class Princes {
  readonly view:PrincesView={merchants:[],markets:[]}
  private trips:Journey[]=[]
  private get bourse(){return this.b.journey!.nations}
  private get towns(){return this.b.frontier!.towns}
  private get tick(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  constructor(private b:Basin){}
  private news(kind:NonNullable<PrincesView['news']>['kind'],p:Vec,name?:string,find?:Find){
    this.view.news={...pos(p),at:this.tick,kind,name,find}
  }

  dawn(){
    const r=trunk()
    if(!r)return
    const starts=[r.from,r.to,...this.towns.filter(t=>t.id!==r.from&&t.id!==r.to&&t.id!==0&&!t.orcs&&!t.city&&
      this.destinations(t).some(dest=>!dest.orcs))
      .sort(by(this.hero)).map(t=>t.id)]
    for(let id=0;id<houses.length&&id<starts.length;id++){
      const hiring=!!this.b.journey?.opening && id===2
      const from=hiring?1:starts[id]
      this.view.merchants.push({...pos(this.towns[from]),id,name:houses[id],kind:'trade',load:0,from,to:from,dir:0,
        tier:0,purse:0,sales:0,guards:[],wait:60+id*38})
      this.trips.push({paid:0,accompanied:0,origin:from,dangerUntil:0,robbers:[]})
      if(hiring)this.view.merchants[id].hiring=true
    }
    for(const town of this.towns){
      if(!town.city||!this.destinations(town).length)continue
      const id=this.view.merchants.length,from=town.id
      if(id>=MERCHANT_LIMIT)break
      this.view.merchants.push({...pos(town),id,name:cityHouses[town.city.kind],city:from,kind:'trade',
        load:0,from,to:from,dir:0,tier:1,purse:1,sales:0,guards:[86],wait:2})
      this.trips.push({paid:0,accompanied:0,origin:from,dangerUntil:0,robbers:[]})
    }
  }
  private open(t:FrontierTown){
    return !t.danger&&!t.orcs&&!this.b.journey!.unliving.occupied(t)&&!this.bourse.crown.closed(t.id)
  }
  private destinations(here:FrontierTown){
    return this.b.frontier!.roads.filter(pair=>pair.includes(here.id))
      .map(([a,b])=>this.towns[a===here.id?b:a])
  }
  // Old saves store the original supplier only on the private itinerary.
  origin(w:Merchant){return w.origin??this.trips[w.id].origin}
  private loadSpare(w:Merchant,from:number,to:number,good?:Good){
    if(!this.b.journey!.opening||!good||good==='quiver'||w.spares?.[good]!==undefined)return
    const n=this.bourse,store=n.view.stores[from]
    // Keep one unit locally. For the town's specialty, leave a regular export
    // (including the Frosthaven return trip) after empty carts here load up.
    const keep=good===store.specialty?2+this.view.merchants.filter(m=>
      m!==w&&m.to===from&&m.wait&&!m.load).length:1
    if((store.stock[good]??0)<=keep)return
    const supplier=this.b.realms?.owner(this.towns[from])??0
    if(this.b.game.asCaptain(supplier,()=>n.take(from,to,good))){
      w.spares??={}
      w.spares[good]=from
    }
  }
  private leaveHiring(w:Merchant){
    delete w.hiring
    w.stopped=false
    w.wait=0
    if(this.open(this.towns[w.from]))this.loadSpare(w,w.from,w.to,w.good)
  }
  private dispatch(w:Merchant,t:Journey){
    w.voyage=(w.voyage??0)+1
    w.origin=t.origin
    const supplier=this.towns[t.origin]
    if(supplier.owner===0){
      w.domestic=true
      w.bannerSeat??=this.b.realms?.owner(supplier)??0
    }
  }
  // Miko reserves a single ordinary load in Ashwick. If the player rides
  // straight to Redwake, she takes the same road on her own.
  private recruiting(w:Merchant) {
    const r=this.b.frontier!.view.rescue
    if(!w.good) {
      const town=this.towns[w.from]
      const forge=this.destinations(town).filter(t=>t.culture==='forge'&&this.open(t))
        .sort((a,b)=>roadLength(w.from,a.id)!-roadLength(w.from,b.id)!)[0]
      const cargo=forge&&this.bourse.take(w.from,forge.id)
      if(!forge||!cargo){delete w.hiring;return false}
      w.to=forge.id
      w.good=cargo
      w.load=1
      w.stopped=true
      this.dispatch(w,this.trips[w.id])
      placeWagon(w,0)
    }
    if(r?.phase==='company')w.wait=0
    if(!r || r.phase==='missed' || this.b.journey!.seat>=0 ||
        (r.joined!==undefined && (this.tick-r.joined>1800 || dist2(this.b.game.nearestHero(0,w),w)>425**2))) {
      this.leaveHiring(w)
      return false
    }
    return true
  }
  private depart(w:Merchant,t:Journey){
    const here=this.towns[w.to],r=trunk()!
    // An independent house takes local produce out, then physically
    // returns for the next load. No restock on the road or free imports.
    const home=w.city===undefined?undefined:this.towns[w.city]
    const city=independentCity(home)?home:undefined
    const returning=city&&city!==here
    const choices=this.destinations(here).filter(dest=>this.open(dest)&&
      (returning?dest===city:!routeEmbargoed(this.b,here,dest)))
    if(!choices.length){
      w.wait=this.tick+120
      if(w.contract!==undefined){
        this.fail(w,'blocked')
        delete w.contract
        this.news('blocked',w,w.name)
      }
      return
    }
    const available=w.good?[w.good]:Object.keys(this.bourse.view.stores[here.id].stock) as Good[]
    const score=(dest:FrontierTown)=>{
      const len=roadLength(here.id,dest.id)!
      const risk=(t.avoid===dest.id&&this.tick<t.dangerUntil?9:0)+
        (dest.culture==='raider'&&dest.owner===-1&&w.guards.length===0?2:0)
      const rivals=this.view.merchants.filter(other=>other!==w&&other.to===dest.id&&other.good===w.good).length
      const distant=r.from===here.id&&r.to===dest.id||r.to===here.id&&r.from===dest.id
      // River courier, foreign trader, guild supplier, city outfitter and
      // smuggler. The houses differ even when they read the same prices.
      const bid=[distant?7:0,dest.culture!==here.culture?2:0,dest.culture==='forge'?2:0,dest.rank,
        dest.culture==='raider'?3:0][w.id]??0
      const charter=this.bourse.crown.view.charter===dest.id?3:0
      const best=Math.max(0,...available.map(g=>this.bourse.want(dest.id,g)))
      const safePassage=this.b.journey!.travelers.protects(dest.id)?3:0
      return charter+best+safePassage-risk-rivals-len/2300+bid+(dest.id===w.from?-1:0)
    }
    const dest=choices.sort((a,b)=>score(b)-score(a))[0]
    if(!returning&&!w.good&&this.open(here)){
      // Rerouting a rejected load keeps the original stock and both players'
      // purchases. Only a new consignment reopens the till.
      delete w.traded
      w.good=this.bourse.take(here.id,dest.id,city?this.bourse.view.stores[here.id].specialty:undefined)
      this.loadSpare(w,here.id,dest.id,w.good)
      t.origin=here.id
      delete w.challenged
      delete w.domestic
      delete w.bannerSeat
    }
    if(city&&!returning&&!w.good){
      w.wait=this.tick+120
      return
    }
    w.from=here.id
    w.to=dest.id
    w.load=w.good?1:0
    // A refused city load is being returned to its own store. It will
    // earn no sale, so never quote another escort on the way back.
    if(returning&&w.good)w.returning=true
    else delete w.returning
    w.stopped=false
    w.wait=0
    t.accompanied=0
    t.crossed=undefined
    this.dispatch(w,t)
    placeWagon(w,0)
  }
  private fail(w:Merchant,reason:'blocked'|'lost'|'distance'|'fallen'){
    if(w.contract!==undefined)this.b.game.asCaptain(this.trips[w.id].signer??0,()=>
      this.b.journey!.report({kind:'failed',name:w.name,town:w.to,reason}))
  }
  private price(id:number,good:Good){
    return 3+this.bourse.want(id,good)+(this.bourse.crown.view.charter===id?2:0)
  }
  private route(w:Merchant){
    return Math.min(w.from,w.to)+'-'+Math.max(w.from,w.to)
  }
  private payEscort(w:Merchant,t:Journey,price:number,closed=false){
    if(w.contract===undefined)return
    this.b.game.asCaptain(t.signer??0,()=>this.settleContract(w,t,price,closed))
  }
  private settleContract(w:Merchant,t:Journey,price:number,closed:boolean){
    if(t.accompanied>=96&&this.protected(w)){
      const gift=t.paid===0?keepsakes[w.id]:undefined
      const j=this.b.journey!, before=this.b.teams[0].renown
      this.b.earn(this.hero,price,'escort')
      // The contract is for safe passage, even when the buyer shuts the gate.
      const credit=this.b.deeds?.achieve('tradeRun',this.route(w),true)
      this.b.teams[0].points+=price
      this.b.journey!.stand.emit('pledge',this.hero,w,this.hero,0,55,22,115,0)
      const won=gift&&j.treasures.award(gift,w,false)?gift:undefined
      this.news(closed?'turned':'paid',w,w.name,won)
      j.report({kind:'escort',name:w.name,town:w.to,price,closed,renown:this.b.teams[0].renown-before,
        gift:won,equipped:!!won&&j.hoard.worn.familiar===won,banked:!j.founded},credit)
      this.b.journey!.relics.paid(w)
      t.paid++
    }else {
      this.news('fled',w,w.name)
      this.fail(w,(!this.hero.hp || this.hero.back) && t.accompanied>=96?'fallen':'distance')
    }
    delete w.contract
  }
  private settle(w:Merchant,t:Journey){
    const dest=this.towns[w.to]
    Object.assign(w,pos(dest))
    w.stopped=true
    w.wait=this.tick+165
    if(!w.good)return
    if(!this.open(dest)||routeEmbargoed(this.b,this.towns[t.origin],dest)){
      // The company promised passage to this gate. The trader still
      // owns the cargo and must find a different buyer without them.
      if(this.b.journey?.opening)this.payEscort(w,t,3,true)
      t.avoid=dest.id
      t.dangerUntil=this.tick+1800
      return
    }
    const price=this.price(dest.id,w.good)
    this.bourse.deliver(dest.id,w.good,t.origin)
    if(dest.id===t.origin){
      this.fail(w,'blocked')
      delete w.good
      delete w.contract
      w.load=0
      return
    }
    w.sales++
    w.purse+=price
    this.b.journey!.travelers.toll(dest,w)
    if(t.crossed!==undefined){
      this.invest(t.crossed,this.towns[t.origin].culture)
      this.b.journey!.crossing.bells.delivery(t.crossed)
    }
    this.payEscort(w,t,price)
    // Pay to replace fallen escorts before hiring another. All seals and
    // wounds survive a change of direction, even after a lost contract.
    w.tier=w.sales>=6?3:w.sales>=3?2:1
    w.guards=w.guards.filter(hp=>hp>0)
    while(w.purse>=3&&w.guards.length<w.tier){
      w.purse-=3
      w.guards.push(86)
    }
    delete w.good
    w.load=0
  }
  private protected(w:Merchant){
    const signer=this.trips[w.id].signer??0,game=this.b.game,escort=game.captain(signer)
    if(escort.hp&&!escort.back&&!escort.away&&dist2(escort,w)<336**2)return true
    if(!game.partner)return !!game.army.closest(0,w,226)
    let guarded=false
    game.army.nearby(w,226,u=>{if(u.captain===signer&&!u.away&&!u.captive&&!u.recovering)guarded=true},0)
    return guarded
  }

  // The camp has to spend a real defender. Away from this road the same
  // outlaw remains missing from its garrison until it gets home alive.
  private hunt(w:Merchant,t:Journey,home:FrontierTown,staged=false){
    if(this.b.journey!.travelers.protects(home.id))return
    if(this.tick<t.dangerUntil || t.robbers.length || !raiderCamp(this.b,home) || !this.open(home))return
    if(this.b.wilderness[home.wild].guards<3)return
    const party=this.b.wild.muster(home.wild).filter(m=>m.kind==='raider'&&this.b.wild.free(m)).slice(staged?-2:-1)
    for(const [i,m] of party.entries()){
      const guard=this.b.wild.march(m)
      if(!guard)continue
      if(staged){
        m.x=w.x+225*Math.cos(w.dir)+(i?31:-27)*Math.sin(w.dir)
        m.y=w.y+225*Math.sin(w.dir)+(i?-31:27)*Math.cos(w.dir)
        this.b.constrain(m,1)
      }
      t.robbers.push({body:m,guard})
    }
    if(t.robbers.length){
      if(staged && w.contract!==undefined)this.b.journey!.report({kind:'ambush',town:home.id,count:t.robbers.length,name:w.name})
      t.avoid=home.id
      t.dangerUntil=this.tick+2350
      w.underFire=this.tick
    }
  }
  private walk(m:Mob,target:Vec,speed:number){
    const p=this.b.navigation.roam(m,target)
    const step=Math.min(speed/10,Math.sqrt(dist2(m,p)))
    m.dir=facing(m,p)
    m.x+=Math.cos(m.dir)*step
    m.y+=Math.sin(m.dir)*step
    this.b.constrain(m,1)
  }
  private robbery(w:Merchant,t:Journey){
    const b=this.b,j=b.journey!
    const recover=()=>{
      if(!t.thief)return
      // The pursuit can outlast the cart waiting on the roadside. Once
      // the cart has moved on there is no merchant left to reclaim it.
      if(w.stopped&&w.robbed!==undefined&&this.tick-w.robbed<800){
        w.good=t.thief.good
        w.load=1
        w.stopped=false
        delete w.robbed
        this.news('rescued',w,w.name)
      }
      t.thief=undefined
      delete w.thief
    }
    if(t.thief&&!t.thief.body.hp)recover()
    if(!t.robbers.length&&w.good&&!w.wait&&!w.storm&&this.tick>=t.dangerUntil){
      const camp=this.towns.find(q=>q.culture==='raider'&&q.id>1&&q.wild>=0&&q.id!==w.from&&dist2(w,q)<395**2)
      if(camp)this.hunt(w,t,camp)
    }
    let grab=false
    t.robbers=t.robbers.filter((raider,i)=>{
      const {body:m,guard}=raider
      if(!m.hp)return false
      const home=this.towns.find(q=>q.wild===guard.place)!
      if(!b.wild.free(m)||j.war.held(m)||j.sky.held(m))return true
      if(raider.refuge!==undefined||!raiderCamp(b,home)||!w.good||w.wait||t.thief||
          j.travelers.protects(home.id)||this.tick-(w.underFire??0)>720){
        const dest=withdraw(b,raider,home,to=>this.walk(m,to,155),69)
        if(dest==='moving')return true
        if(t.thief?.body===m){
          if(dest!=='escaped'){
            this.bourse.deliver(dest.id,t.thief.good,t.thief.from)
            j.travelers.loot(dest)
          }
          t.thief=undefined
          delete w.thief
          if(!w.good&&!w.wait){
            w.stopped=false
            this.fail(w,'lost')
            delete w.contract
          }
        }
        return false
      }
      if(i&&j.war.defend(m,guard,m,225,(p,s)=>this.walk(m,p,s)))return true
      if(dist2(m,w)>49**2||b.wild.sheltered(m,w)){
        this.walk(m,w,177)
        return true
      }
      if(grab)return true
      grab=true
      w.stopped=true
      if(w.grab?.id!==m.id){
        w.grab={id:m.id,at:this.tick}
        j.war.cues.push({kind:'raidFlare',source:-2-m.id,x:m.x,y:m.y,tx:w.x,ty:w.y,at:this.tick,ticks:36,size:1,ally:false})
      }
      const guardId=w.guards.findIndex(hp=>hp>0)
      if(guardId>=0){
        if(this.tick%42===0){
          w.guards[guardId]=Math.max(0,w.guards[guardId]-30)
          w.shot={...pos(m),at:this.tick}
          b.wild.clash(m,59,w)
        }
        w.grab.at=this.tick
      }else if(this.tick-w.grab.at>=164){
        t.thief={body:m,good:w.good,from:t.origin}
        j.relics.stolen(w,m,home)
        w.thief=m.id
        delete w.good
        w.load=0
        w.purse=Math.max(0,w.purse-2)
        w.robbed=this.tick
        b.game.emit('cleave',1,m,m.dir)
        this.news('loss',w,w.name)
      }
      return true
    })
    // Knockback breaks the thief's grip, but the cart is still in danger.
    // Keep the warning steady until the attackers fall or leave the road.
    if(!t.robbers.length)delete w.underFire
    if(w.contract!==undefined && t.robbers.some(({body,refuge})=>
      body.hp && refuge===undefined && dist2(body,w)<240**2))w.ambushed=true
    else delete w.ambushed
    if(!grab){
      if(w.grab&&!t.thief)w.stopped=!!w.wait
      delete w.grab
    }
    if(t.thief&&w.robbed!==undefined&&this.tick-w.robbed>=800&&w.stopped&&!w.wait){
      // After the chase leaves sight a stripped team continues to the next
      // gate. The same load can never arrive at both destinations.
      w.stopped=false
      this.fail(w,'lost')
      delete w.contract
    }
  }
  market(y:number,w:FrontierWagon){
    this.invest(y,this.towns[w.from].culture)
  }
  private invest(y:number,culture:Culture){
    let q=this.view.markets.find(p=>p.y===y)
    if(!q)this.view.markets.push(q={x:MID.x,y,rank:1,owner:-1,voyages:0,quarters:[],built:this.tick,tribute:0})
    if(!q.quarters.includes(culture))q.quarters.push(culture)
    const n=++q.voyages
    const rank=n>=7?4:n>=4?3:n>=2?2:1
    // Deliveries pay taxes immediately. In a campaign the river market
    // needs a new delivery after 4, 8 and 12 minutes at each size.
    if(q.rank<rank && (!this.b.journey?.memory || this.tick-q.built>=q.rank*4*3600)){
      q.rank=q.rank===1?2:q.rank===2?3:4
      q.built=this.tick
    }
    if(q.owner!==-1){
      const tax=2+q.rank
      q.tribute+=tax
      if(q.owner===0){
        this.b.game.asCaptain(q.captain??0,()=>{
          this.b.teams[0].points+=tax
          this.bourse.crown.view.coins++
        })
        q.toll=this.tick
      }else this.b.teams[1].points+=tax
    }
    if(!this.view.city||this.view.city.voyages<q.voyages)this.view.city=q
  }

  private quays(){
    const b=this.b
    for(const q of this.view.markets){
      if(b.survey[0].live(q))q.known=true
      if(q.rank<2)continue
      const invader=b.game.army.closest(1,q,139)
      if(invader&&!b.game.army.closest(0,q,190)&&dist2(b.game.nearestHero(0,q),q)>202**2&&q.owner!==1){
        q.claimed??=this.tick
        if(this.tick-q.claimed>=200){
          q.owner=1
          delete q.captain
          q.claimed=this.tick
        }
      }else if(q.owner!==1)delete q.claimed
      if(this.tick%60)continue
      if(q.owner!==-1){
        const foe=b.game.army.closest(q.owner===0?1:0,q,222)
        if(foe&&!b.wild.sheltered(q,foe)){
          q.shot={...pos(foe),at:this.tick}
          b.fight.hurt(foe,12*q.rank,q)
          continue
        }
      }
      // Harbormasters fire on nearby highwaymen. The city's defense gets
      // stronger as its trade increases, even before a crown rules it.
      const attacker=b.creatures.filter(m=>m.kind==='raider'&&m.hp&&dist2(m,q)<231**2).sort(by(q))[0]
      if(attacker&&!b.wild.sheltered(q,attacker)){
        q.shot={...pos(attacker),at:this.tick}
        b.wild.clash(attacker,26*q.rank,q)
      }
    }
  }
  act(intent?:string):boolean{
    const b=this.b,h=this.hero
    if(!h.hp||h.back||h.slot!==-1)return false
    const p=port(this.view,h)
    if(p&&p.rank>=3&&!p.gift&&p.owner!==1&&(b.teams[0].horn<100||!b.journey!.hoard.found.includes('tide'))&&
        (p.captain===undefined||p.captain===b.game.seatId)){
      if(intent!==undefined&&intent!=='barter:gift:'+this.view.markets.indexOf(p))return false
      p.gift=true
      const gift:Find='tide'
      this.news('gift',p,undefined,b.journey!.treasures.award(gift,p)?gift:undefined)
      b.teams[0].horn=100
      b.game.signal(p,'pledge')
      return true
    }
    if(p&&p.rank>=2&&b.journey!.founded&&p.owner!==0&&!b.game.army.closest(1,p,190)){
      if(intent!==undefined&&intent!=='barter:port:'+this.view.markets.indexOf(p))return false
      p.owner=0
      if(b.realms)p.captain=b.game.seatId
      p.claimed=this.tick
      b.game.signal(p,'pledge')
      this.news('charter',p)
      return true
    }
    const w=patron(this.view,h)
    return !!w && (intent===undefined||intent==='barter:escort:'+w.id) && this.sign(w.id,w.to,w.good)
  }
  sign(id:number,town:number,cargo?:Good){
    const b=this.b,h=this.hero,j=b.journey!,w=this.view.merchants[id]
    if(!h.hp||h.back||h.slot!==-1||j.dragon.mounted||j.walking.aboard||j.harvest.flight!==undefined||
      !w||w.wait||w.returning||w.challenged||w.to!==town||!w.good||w.good!==cargo||dist2(w,h)>=156**2||
      this.view.merchants.some(m=>m.contract!==undefined)||
      [w.from,w.to,this.origin(w)].some(t=>isEmbargoed(b,t)))return false
    w.contract=this.tick
    this.trips[w.id].signer=b.game.seatId
    delete w.unguarded
    j.report({kind:'contract',name:w.name,town:w.to,cargo:w.good})
    if(w.hiring) {
      this.leaveHiring(w)
      this.trips[w.id].sortie=this.tick+420
    }
    this.trips[w.id].accompanied=0
    this.news('pledge',w,w.name)
    b.journey!.stand.emit('pledge',h,h,w,0,42,10,92,0)
    return true
  }
  advance(){
    advanceRaids(this.b)
    advanceDisputes(this.b)
    if(!this.view.merchants.length)return
    const b=this.b,road=trunk()!
    if(this.tick%12===0)this.quays()
    for(const w of this.view.merchants){
      if(!w.wait&&!w.hiring&&stormStops(b.event,w.from,w.to))w.storm=true
      else if(w.storm)delete w.storm
      if(this.view.raids?.some(r=>r.merchant===w.id))continue
      const t=this.trips[w.id]
      // A later Winterglass handoff must always reopen the escort offer.
      if(w.challenged && b.journey!.relics.view.bow.merchant===w.id)delete w.challenged
      if(w.good && w.origin===undefined)w.origin=t.origin
      const waiting=w.hiring&&this.recruiting(w)
      const near=b.game.nearestHero(0,w)
      if(b.journey!.opening&&w.good&&!w.returning&&!w.challenged&&w.contract===undefined&&!w.wait&&dist2(near,w)<200**2){
        const gift=keepsakes[w.id],j=b.journey!
        w.quote={price:this.open(this.towns[w.to])?this.price(w.to,w.good):3,
          deed:b.deeds?.available('tradeRun',this.route(w)),
          gift:gift&&!t.paid&&!j.treasures.claimed(gift)&&!j.relics.away(gift)?gift:undefined}
      }else delete w.quote
      if(waiting)continue
      if(!w.storm&&t.sortie!==undefined && this.tick>=t.sortie) {
        delete t.sortie
        // The ambush costs Redwake two of its own defenders. If they get
        // away with the fruit, the same wounded robbers return to camp.
        if(w.contract!==undefined && w.good && !w.wait && !w.stopped)
          this.hunt(w,t,this.towns[0],true)
      }
      if(this.tick%6===0){
        if(b.survey[0].live(w))w.known=true
        this.robbery(w,t)
        // Let the pennant report the exact credit check, including party
        // protection. The renderer sees interpolated positions, not captives.
        // A storm never grants escort credit for standing beside an idle
        // wagon. Existing combat still resolves and trading remains possible.
        if(w.contract!==undefined&&!w.storm){
          w.unguarded=!this.protected(w)
          if(!w.unguarded)t.accompanied+=6
        }else delete w.unguarded
      }
      if(w.wait){
        if(this.tick>=w.wait)this.depart(w,t)
        continue
      }
      if(w.stopped||w.storm)continue
      // The basin moves every other battle tick. Even a guild
      // caravan stays slower than a running escort.
      advanceWagon(w,(111+w.tier*12)/30,b.journey!.walking.breaches,b.starAge)
      if(t.crossed===undefined&&Math.abs(w.x-MID.x)<6)
        t.crossed=Math.abs(w.y-road.bridge)<67?road.bridge:road.alternate
      if(dist2(w,this.towns[w.to])<3**2)this.settle(w,t)
    }
  }
  freeport(home:FrontierTown,from:FrontierTown){
    const length=roadLength(from.id,home.id)!
    for(const [id,w] of this.view.merchants.slice(0,2).entries()){
      const t=this.trips[id]
      Object.assign(w,{from:from.id,to:home.id,purse:id?7:2,load:1,wait:0,good:id?'steel':'timber'})
      t.origin=from.id
      this.dispatch(w,t)
      placeWagon(w,Math.max(0,length-(id?1050:368)))
      if(!id)this.hunt(w,t,home,true)
    }
  }
  trial(mode:'prince'|'city'){
    const road=trunk()
    if(!road)return
    const w=this.view.merchants[0],t=this.trips[0],h=this.hero
    const city=mode==='city'
    w.from=city?road.from:road.to
    w.to=city?road.to:road.from
    w.tier=city?3:0
    w.sales=city?8:0
    w.guards=city?[86,86,86]:[]
    w.purse=city?18:1
    w.wait=0
    w.load=1
    w.good=city?'steel':'spores'
    t.origin=w.from
    this.dispatch(w,t)
    placeWagon(w,city?road.mid-274:road.length-1120)
    if(city){
      const j=this.b.journey!
      j.founded=true
      j.foundedAt=this.tick
      j.seat=road.from
      this.b.raiseCamp(0)
      this.b.teams[0].available=true
      this.b.land.occupy(this.towns[road.from].site,0)
      this.towns[road.from].owner=0
      for(const culture of ['orchard','forge','raider','orc','orchard','forge'] as const)this.invest(road.bridge,culture)
      h.x=MID.x+BANK+30
      h.y=road.bridge+14
      h.dir=Math.PI
    }else{
      h.x=w.x+46*Math.cos(w.dir+Math.PI*.5)
      h.y=w.y+46*Math.sin(w.dir+Math.PI*.5)
      h.dir=w.dir
      const camp=this.towns.filter(p=>p.culture==='raider'&&p.id>1&&!p.orcs&&this.b.wilderness[p.wild].guards>=3)
        .sort(by(w))[0]
      if(camp)this.hunt(w,t,camp,true)
    }
    this.b.constrain(h,0)
    this.b.survey[0].refresh(this.b,0)
  }
}
