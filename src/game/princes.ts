import { BANK } from './atlas'
import type { Basin } from './basin'
import type { Mob, Owner } from './content'
import type { Culture, FrontierTown, FrontierWagon } from './frontier'
import { advanceWagon, placeWagon, roadLength, trunk } from './kingsRoad'
import { MID, dist2, facing, type Vec } from './model'
import type { Find } from './treasures'
import type { Good } from './wealth'
import type { WildGuard } from './wilderness'

export type Merchant = FrontierWagon & {
  id:number; name:string; tier:0|1|2|3; purse:number; sales:number; guards:number[]
  good?:Good; wait:number; contract?:number; robbed?:number; thief?:number; underFire?:number
  shot?:Vec & {at:number}; grab?:{id:number;at:number}; known?:boolean
}
export type Harbor = Vec & {
  rank:1|2|3|4; owner:Owner; voyages:number; quarters:Culture[]; built:number; tribute:number
  claimed?:number; gift?:boolean; shot?:Vec & {at:number}; known?:boolean; toll?:number
}
export type PrincesView={
  merchants:Merchant[]; markets:Harbor[]; city?:Harbor
  news?:Vec & {at:number;kind:'pledge'|'gift'|'charter'|'loss'|'paid'|'rescued'|'fled'|'blocked';name?:string;find?:Find}
}
type Journey = {
  paid:number; accompanied:number; origin:number; crossed?:number; avoid?:number; dangerUntil:number
  robbers:{body:Mob;guard:WildGuard}[]; thief?:{body:Mob;good:Good;from:number}
}

const pos=(p:Vec)=>({x:p.x,y:p.y})
const by=(p:Vec)=>(a:Vec,b:Vec)=>dist2(p,a)-dist2(p,b)
const houses=['Darya','Kestrel','Miko','Jin','Laleh']
const keepsakes:Find[]=['fox','wasp','moth','drumling','wisp']
export const harborName=['','Jetty','Lantern Wharf','Gold Meridian','City of Ten Thousand Flags']
export function patron(v:PrincesView,h:Vec){
  return v.merchants.filter(w=>w.good && !w.wait && dist2(h,w)<156**2).sort(by(h))[0]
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
    const starts=[r.from,r.to,...this.towns.filter(t=>t.id!==r.from&&t.id!==r.to&&t.id!==0&&!t.orcs&&
      this.destinations(t).some(dest=>!dest.orcs))
      .sort(by(this.hero)).map(t=>t.id)]
    for(let id=0;id<houses.length&&id<starts.length;id++){
      const from=starts[id]
      this.view.merchants.push({...pos(this.towns[from]),id,name:houses[id],kind:'trade',load:0,from,to:from,dir:0,
        tier:0,purse:0,sales:0,guards:[],wait:60+id*38})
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
  private depart(w:Merchant,t:Journey){
    const here=this.towns[w.to],r=trunk()!
    const choices=this.destinations(here).filter(dest=>this.open(dest))
    if(!choices.length){
      w.wait=this.tick+120
      if(w.contract!==undefined){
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
        dest.culture==='raider'?3:0][w.id]
      const charter=this.bourse.crown.view.charter===dest.id?3:0
      const best=Math.max(0,...available.map(g=>this.bourse.want(dest.id,g)))
      const safePassage=this.b.journey!.travelers.protects(dest.id)?3:0
      return charter+best+safePassage-risk-rivals-len/2300+bid+(dest.id===w.from?-1:0)
    }
    const dest=choices.sort((a,b)=>score(b)-score(a))[0]
    if(!w.good&&this.open(here)){
      w.good=this.bourse.take(here.id,dest.id)
      t.origin=here.id
    }
    w.from=here.id
    w.to=dest.id
    w.load=w.good?1:0
    w.stopped=false
    w.wait=0
    t.accompanied=0
    t.crossed=undefined
    placeWagon(w,0)
  }
  private settle(w:Merchant,t:Journey){
    const dest=this.towns[w.to]
    Object.assign(w,pos(dest))
    w.stopped=true
    w.wait=this.tick+165
    if(!w.good)return
    if(!this.open(dest)){
      t.avoid=dest.id
      t.dangerUntil=this.tick+1800
      return
    }
    const price=3+this.bourse.want(dest.id,w.good)+(this.bourse.crown.view.charter===dest.id?2:0)
    this.bourse.deliver(dest.id,w.good,t.origin)
    if(dest.id===t.origin){
      delete w.good
      delete w.contract
      w.load=0
      return
    }
    w.sales++
    w.purse+=price
    this.b.journey!.travelers.toll(dest,w)
    if(t.crossed!==undefined)this.invest(t.crossed,this.towns[t.origin].culture)
    if(w.contract!==undefined){
      if(t.accompanied>=96&&this.protected(w)){
        const gift=t.paid===0?keepsakes[w.id]:undefined
        this.b.earn(this.hero,price,'beast')
        this.b.teams[0].points+=price
        this.b.journey!.stand.emit('pledge',this.hero,w,this.hero,0,55,22,115,0)
        this.news('paid',w,w.name,gift&&this.b.journey!.treasures.award(gift,w)?gift:undefined)
        this.b.journey!.relics.paid(w)
        t.paid++
      }else this.news('fled',w,w.name)
      delete w.contract
    }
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
    return !!(this.hero.hp&&!this.hero.back&&dist2(this.hero,w)<336**2||this.b.game.army.closest(0,w,226))
  }

  // The camp has to spend a real defender. Away from this road the same
  // outlaw remains missing from its garrison until it gets home alive.
  private hunt(w:Merchant,t:Journey,home:FrontierTown,staged=false){
    if(this.b.journey!.travelers.protects(home.id))return
    if(this.tick<t.dangerUntil || t.robbers.length || home.owner!==-1 || !this.open(home))return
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
    if(!t.robbers.length&&w.good&&!w.wait&&this.tick>=t.dangerUntil){
      const camp=this.towns.find(q=>q.culture==='raider'&&q.id>1&&q.wild>=0&&q.id!==w.from&&dist2(w,q)<395**2)
      if(camp)this.hunt(w,t,camp)
    }
    let grab=false
    t.robbers=t.robbers.filter(({body:m,guard},i)=>{
      if(!m.hp)return false
      const home=this.towns.find(q=>q.wild===guard.place)!
      if(!b.wild.free(m)||j.war.held(m)||j.sky.held(m))return true
      const safe=home.owner===-1&&!home.orcs&&!j.unliving.occupied(home)
      if(!safe){
        // If the thieves lose their home they can no longer fence the goods.
        if(t.thief?.body===m)recover()
        j.war.defend(m,guard,m,225,(p,s)=>this.walk(m,p,s))
        return true
      }
      if(!w.good||w.wait||t.thief||j.travelers.protects(home.id)||this.tick-(w.underFire??0)>720){
        if(dist2(m,home)>69**2)this.walk(m,home,155)
        else if(b.wild.returnGuard(m,guard)){
          if(t.thief?.body===m){
            this.bourse.deliver(home.id,t.thief.good,t.thief.from)
            j.travelers.loot(home)
            t.thief=undefined
            delete w.thief
            if(!w.good&&!w.wait){
              w.stopped=false
              delete w.contract
            }
          }
          return false
        }
        return true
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
    if(!grab){
      if(w.grab&&!t.thief)w.stopped=!!w.wait
      delete w.grab
    }
    if(t.thief&&w.robbed!==undefined&&this.tick-w.robbed>=800&&w.stopped&&!w.wait){
      // After the chase leaves sight a stripped team continues to the next
      // gate. The same load can never arrive at both destinations.
      w.stopped=false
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
    if(q.rank!==rank){
      q.rank=rank
      q.built=this.tick
    }
    if(q.owner!==-1){
      const tax=2+q.rank
      this.b.teams[q.owner].points+=tax
      q.tribute+=tax
      if(q.owner===0){
        this.bourse.crown.view.coins++
        q.toll=this.tick
      }
    }
    if(!this.view.city||this.view.city.voyages<q.voyages)this.view.city=q
  }

  private quays(){
    const b=this.b
    for(const q of this.view.markets){
      if(b.survey[0].live(q))q.known=true
      if(q.rank<2)continue
      const invader=b.game.army.closest(1,q,139)
      if(invader&&!b.game.army.closest(0,q,190)&&dist2(this.hero,q)>202**2&&q.owner!==1){
        q.claimed??=this.tick
        if(this.tick-q.claimed>=200){
          q.owner=1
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
  act():boolean{
    const b=this.b,h=this.hero
    if(!h.hp||h.back||h.slot!==-1)return false
    const p=port(this.view,h)
    if(p&&p.rank>=3&&!p.gift&&p.owner!==1){
      p.gift=true
      const gift:Find='tide'
      this.news('gift',p,undefined,b.journey!.treasures.award(gift,p)?gift:undefined)
      b.teams[0].horn=100
      b.game.signal(p,'pledge')
      return true
    }
    if(p&&p.rank>=2&&b.journey!.founded&&p.owner!==0&&!b.game.army.closest(1,p,190)){
      p.owner=0
      p.claimed=this.tick
      b.game.signal(p,'pledge')
      this.news('charter',p)
      return true
    }
    const w=patron(this.view,h)
    if(!w||this.view.merchants.some(m=>m.contract!==undefined))return false
    w.contract=this.tick
    this.trips[w.id].accompanied=0
    this.news('pledge',w,w.name)
    b.journey!.stand.emit('pledge',h,h,w,0,42,10,92,0)
    return true
  }
  advance(){
    if(!this.view.merchants.length)return
    const b=this.b,road=trunk()!
    if(this.tick%12===0)this.quays()
    for(const w of this.view.merchants){
      const t=this.trips[w.id]
      if(this.tick%6===0){
        if(b.survey[0].live(w))w.known=true
        this.robbery(w,t)
        if(w.contract!==undefined&&this.protected(w))t.accompanied+=6
      }
      if(w.wait){
        if(this.tick>=w.wait)this.depart(w,t)
        continue
      }
      if(w.stopped)continue
      // The basin moves every other battle tick. Even a guild
      // caravan stays slower than a running escort.
      advanceWagon(w,(111+w.tier*12)/30,b.journey!.walking.breaches)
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
