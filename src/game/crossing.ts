import { BANK, CROSSINGS, crossingWidth } from './atlas'
import { MID, FIELD, dist2, facing, type Side, type Vec, type Fighter, type Strike } from './model'
import { healHero, maxHealth } from './vitals'
import { fell, raiseLandscape, obstaclesNear, type Clearing, type Landmark } from './landscape'
import { approachDistance, roadPoint, trunk, placeWagon } from './kingsRoad'
import {passingFamily,RoadRescue} from './roadRescue'
import {BellHouses,type BellHouse} from './bellHouse'
import { strikeResource } from './estates'
import type { Basin } from './basin'
import { TYPES, type Mob, type BasinView } from './content'
import type { FrontierWagon, FrontierTown } from './frontier'
import { raiderCamp, withdraw, type Raider } from './raiders'
import type { Good } from './wealth'
import { ground } from './raids'

export type RoadCargo=Vec & {at:number;yBridge:number;thief:number;load:number;good?:Good;carrier?:number;cart?:Vec}
export type RoadOutcome={y:number;at:number;kind:'saved'|'recovered'|'escaped';thief?:number;survivors:number;slot?:number;watchSince?:number}
type Defense={cart:FrontierWagon;load:number;cargo?:Good;watchSince:number;from:number;to:number;y:number}
export type RoadView = {
  bells?:BellHouse[]
  clearings:Clearing[]
  felled:{id:number;at:number;dir:number}[]
  log?:number
  timber:boolean
  fuse?:{y:number;at:number}
  event?:{y:number;at:number;kind:'down'|'mend'|'market'|'loot'|'raid'|'wood'}
  watch?:{y:number;from:number;men:number[];grab?:{id:number;at:number};thief?:number}
  cargo?:RoadCargo
  outcome?:RoadOutcome
  peace?:{y:number;at:number;visits:number}
  stops:{y:number;visits:number;at:number;meal:boolean}[]
}
export type RoadTrial='crossing'|'orchards'|'highroad'|'away'|'pursuit'|'bell'
export const roadTrial=(id:string|null):id is RoadTrial=>id==='crossing'||id==='orchards'||id==='highroad'||id==='away'||id==='pursuit'||id==='bell'
export const wayside=(y:number)=>({x:MID.x+BANK+85,y:y+crossingWidth(y)+57})
export const onFootbridge=(p:Vec,v?:RoadView)=>v?.log!==undefined&&Math.abs(p.x-MID.x)<BANK+6&&'act' in p&&'slot' in p&&p.slot===-1&&Math.abs(p.y-v.log)<15
export const byWinch=(h:Vec)=>Math.abs(h.x-MID.x)<BANK+98&&CROSSINGS.find(y=>crossingWidth(y)===64&&Math.abs(h.y-y)<99)
export function winch(h:Fighter,v:BasinView){
  const j=v.journey
  if(!j?.road||!h.hp||h.back||h.slot!==-1||j.ready||j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined||
     v.loot.some(l=>l.owner===-1&&dist2(l,h)<69**2))return
  return byWinch(h)||undefined
}
const point=(p:Vec,r:number)=>({x:Math.round(p.x),y:Math.round(p.y),r})
const post=(y:number)=>({x:MID.x,y})

// Traffic pays for a wayside market. The only clock here is for the repair
// crew. A raid spends actual camp defenders and can only rob a passing cart.
export class Crossing {
  readonly view:RoadView={clearings:[],felled:[],timber:false,stops:[]}
  private crossed=new WeakMap<FrontierWagon,number>()
  private men:Raider[]=[]
  private origin?:FrontierTown
  private raidDone=false
  private retreat=false
  private victim?:FrontierWagon
  private booty?:{load:number;thief:Mob;cart:FrontierWagon;crossedAt?:number}
  private dispute?:{held:boolean;survivors:number;staged:boolean;defense?:Defense}
  private pending?:Defense & {survivors:number}
  private attacking?:{m:Mob;cart:FrontierWagon}
  private relief:RoadRescue
  private signalled=-Infinity
  private scoutAt=0
  private stranded?:{cart:FrontierWagon;crossedAt?:number;serial?:number;captain?:Side}
  readonly bells:BellHouses
  constructor(private b:Basin){
    this.relief=new RoadRescue(b)
    this.bells=new BellHouses(b)
    this.view.bells=this.bells.houses
  }
  // Only a completed journey supports the crossing. A wagon can also
  // have passed *beside* the bridge while under the watch's protection.
  arrived(w:FrontierWagon,escortBridge?:number){
    const y=escortBridge??this.crossed.get(w)
    if(y===undefined||w.flight||w.returning||!w.load||w.blue||w.escort?.lost)return
    if(w.kind==='trade'){
      if(w.cargo&&w.cargo!=='quiver')this.bells.delivery(y)
    }else if(w.kind==='settlers'||w.escort?.helped)this.bells.settle(y,w.load,!!w.escort?.helped)
  }
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}
  private get hero(){return this.b.game.heroes[0]}
  private note(kind:NonNullable<RoadView['event']>['kind'],y:number){
    this.view.event={kind,y,at:this.now}
  }
  dawn(){
    const v=this.view,j=this.j,road=trunk()
    v.clearings=[point(this.hero,180),point(j.dragon.nest,234),point(j.regalia,145),point(j.walking,190),
      point(j.harvest.mother,260),point(j.harvest.forge,235),...j.forgotten.shrines.map(s=>point(s,188)),
      ...j.afterlife.bells.map(p=>point(p,200))]
    const rescue=this.b.frontier?.view.rescue
    if(rescue)v.clearings.push(point(rescue,135))
    if(road){
      const {bridge,alternate}=road
      v.clearings.push(point(post(bridge),0),point(post(alternate),0))
      // Prefer the original spot away from the causeway. At the edge of
      // the map, search back upstream before giving up the pine and ford.
      const direction=Math.sign(bridge-alternate)
      const offsets=[272,344,405,502]
      const y=[direction,-direction].flatMap(d=>offsets.map(n=>bridge+n*d))
        .find(y=>y>100&&y<FIELD.height-100&&CROSSINGS.every(a=>Math.abs(y-a)>crossingWidth(a)+100))
      if(y!==undefined){
        v.log=y
        v.clearings.push(point(post(y),BANK+120))
      }
    }
    raiseLandscape(v.clearings)
  }
  act(intent?:string):'bridge'|'fuse'|'mending'|'timber'|undefined{
    const v=this.view,h=this.hero,y=winch(h,this.b)
    if(!y)return 'bridge'
    if(v.fuse)return 'fuse'
    const gap=this.j.walking.breaches.find(p=>p.y===y)
    if(intent!==undefined && intent!=='crossing:'+y+(gap?':repair':':cut'))return 'bridge'
    if(gap){
      if((gap.until??gap.at+480)-this.now<=105)return 'mending'
      const builder=this.b.units(0).some(u=>u.hp&&u.kind==='builder'&&dist2(u,post(y))<238**2)
      if(!v.timber&&!builder){
        this.note('wood',y)
        return 'timber'
      }
      if(!builder)v.timber=false
      gap.until=this.now+105
      this.note('mend',y)
      this.b.game.emit('horn',0,post(y))
      return
    }
    v.fuse={y,at:this.now}
  }
  collect(o:Landmark,dir:number,smash=false){
    if(o.kind==='tree'){
      if(!fell(o.id))return false
      this.view.felled.push({id:o.id,at:this.now,dir})
      this.b.game.emit('cleave',0,o,dir)
      if(!smash)this.view.timber=true
    }
    if(!smash)strikeResource(this.b,o.kind,o.id,o)
    return true
  }
  chop(p:Vec,dir:number,smash=false){
    const near=obstaclesNear(p,smash?55:97)
    for(const o of near){
      if(o.kind!=='tree'||(!smash&&Math.cos(facing(p,o)-dir)<.37))continue
      this.collect(o,dir,smash)
      if(!smash)return
    }
    if(!smash){
      const rock=near.find(o=>o.kind==='rock'&&Math.cos(facing(p,o)-dir)>=.37)
      if(rock)this.collect(rock,dir)
    }
  }
  strike(h:Fighter,move:Strike){
    if(h.slot===-1&&!h.back&&!this.j.dragon.mounted&&!this.j.walking.aboard&&
      (move==='bash'||move==='heavy'&&h.weapon!=='bow'))this.chop(h,h.dir)
  }
  private sendRaid(y:number,staged=false){
    if(this.raidDone||this.view.cargo)return
    const b=this.b,p=post(y)
    const camp=b.frontier!.towns.filter(t=>t.id>1&&raiderCamp(b,t)&&!t.danger&&
      !this.j.travelers.protects(t.id)&&b.wilderness[t.wild].guards>1)
      .sort((a,c)=>dist2(a,p)-dist2(c,p))[0]
    if(!camp)return
    // Distant camps sleep until approached. Wake one before drawing on its
    // actual garrison, leaving the captain at home if possible.
    const party=b.wild.muster(camp.wild).filter(m=>m.kind==='raider' && b.wild.free(m))
      .slice(-Math.min(3,b.wilderness[camp.wild].guards-1))
    for(const [i,m] of party.entries()){
      const guard=b.wild.march(m)
      if(!guard)continue
      if(staged){
        m.x=MID.x-Math.sign(this.hero.x-MID.x)*(BANK+170+i*31)
        m.y=y+(i-1)*32
        m.dir=facing(m,p)
        b.constrain(m,1)
      }
      this.men.push({body:m,guard})
    }
    if(!this.men.length)return
    this.origin=camp
    this.raidDone=true
    this.view.watch={from:camp.id,y,men:this.men.map(u=>u.body.id)}
    if(this.view.peace?.y===y)delete this.view.peace
  }
  // Posting a captain after the first market visit can draw the next
  // surviving band out of a real camp. Reissuing orders cannot clone it.
  patrol(y:number,staged=false){
    const v=this.view,road=trunk()
    if(!road||!CROSSINGS.includes(y)||v.peace?.y===y)return false
    if(v.cargo)return v.cargo.yBridge===y
    if(v.watch&&v.watch.y!==y)return false
    if(this.dispute)return true
    const cart=staged?this.b.frontier!.wagons.find(w=>w.kind==='trade'&&w.load&&!w.blue&&
      (w.from===road.from&&w.to===road.to||w.from===road.to&&w.to===road.from)):undefined
    if(staged&&(!cart||road.bridge!==y))return false
    if(!v.watch)this.intercept(y)
    if(!v.watch)return false
    this.dispute={held:false,survivors:0,staged}
    delete this.pending
    delete v.outcome
    // A company can take up pursuit after the cutter has already fled.
    // Keep that same driver on hand for the handoff.
    if(this.booty)this.booty.cart.stopped=true
    if(cart&&!this.booty){
      // The scene starts just before the ambush. The cutter must still
      // reach the wagon and survive the full grab, as in an ordinary game.
      const forward=cart.from===road.from
      placeWagon(cart,(forward?road.mid:road.length-road.mid)-165)
      cart.stopped=false
      const side=Math.sign(MID.x-cart.x)
      this.men.forEach(({body:m},i)=>{
        const cutter=i===this.men.length-1
        m.x=MID.x+side*(BANK+(cutter?14:65+i*33))
        m.y=y+(cutter?0:i%2?44:-44)
        m.dir=facing(m,cart)
        this.b.constrain(m,1)
      })
      this.relief.prepare(y,this.men.slice(0,-1).map(r=>r.body),this.b.frontier!.wagons)
    }
    return true
  }

  private settle(y:number,kind:RoadOutcome['kind'],thief?:number,slot?:number){
    const raid=this.dispute!
    this.view.outcome={y,kind,thief,slot,at:this.now,survivors:raid.survivors+this.men.filter(r=>r.body.hp).length}
  }
  // A quiet bridge and a saved shipment are different events. Require
  // actual company to stop or stun the cutter attacking this load.
  defend(m:Mob,u:import('./army').Infantry){
    const fight=this.dispute,a=this.attacking,raid=this.view.watch
    if(!fight||!a||a.m!==m||!raid)return
    const w=this.j.patrol.onDuty(u,raid.y)
    if(!w)return
    const {cart}=a
    if(!cart.load||cart.returning||cart.blue||dist2(m,cart)>140**2||this.b.wild.sheltered(m,cart))return
    fight.defense={cart,from:cart.from,to:cart.to,load:cart.load,cargo:cart.cargo,y:w.y,watchSince:w.since}
  }
  private confirm(d:Defense,survivors:number){
    const {cart,y,watchSince}=d
    if(cart.load!==d.load||cart.cargo!==d.cargo||cart.from!==d.from||cart.to!==d.to||cart.returning)return
    this.view.outcome={kind:'saved',at:this.now,y,survivors,watchSince}
  }
  // The stranded driver can sound the alarm from the approach. The
  // company still has to find the thief with its own eyes.
  alarm(y:number){
    if(!this.booty||!this.dispute||this.dispute.staged||this.view.watch?.y!==y)return
    const {cart}=this.booty
    if(!cart.blue&&cart.stopped&&dist2(cart,post(y))<550**2)return cart
  }
  private peace(y:number){
    const v=this.view,raid=this.dispute
    if(!raid||v.watch||v.cargo)return
    if(!v.outcome&&raid.defense?.y===y){
      if(this.crossed.get(raid.defense.cart)===y)this.confirm(raid.defense,raid.survivors)
      else this.pending={...raid.defense,survivors:raid.survivors}
    }
    if(v.outcome?.kind==='recovered'||raid.held&&v.outcome?.kind!=='escaped'){
      v.peace={y,at:this.now,visits:0}
      this.reopen(y)
    }
    this.dispute=undefined
    this.scoutAt=this.now+1800
  }
  // Merchants can risk a run under a staffed watch even when settlers
  // occupy the road. The same caravan can't be commissioned again at peace.
  signal(y:number){
    if(this.now-this.signalled<45*60||this.view.cargo||this.booty||this.view.peace?.y===y)return
    this.reopen(y)
  }
  private reopen(y:number){
    const road=trunk(),f=this.b.frontier!
    if(!road||road.bridge!==y||this.j.walking.breaches.some(p=>p.y===y))return
    if(this.now-this.signalled<45*60||f.wagons.some(w=>w.kind==='trade'&&!w.blue&&!w.returning&&
      w.load&&(approachDistance(w)??-1)>0))return
    const a=f.towns[road.from],c=f.towns[road.to]
    if([a,c].some(t=>t.orcs||t.owner===1||t.danger||this.j.unliving.occupied(t)))return
    const ends=road.mid<road.length-road.mid?[a,c]:[c,a]
    for(const from of ends){
      const to=from===a?c:a
      const cargo=this.j.nations.take(from.id,to.id)
      if(!cargo)continue
      const w:FrontierWagon={x:from.x,y:from.y,from:from.id,to:to.id,kind:'trade',dir:0,load:1+from.rank,cargo}
      placeWagon(w,0)
      f.wagons.push(w)
      this.signalled=this.now
      return
    }
  }
  private recover(){
    const v=this.view,p=v.cargo,waiting=this.stranded,game=this.b.game
    if(!p||!waiting)return
    const {cart,crossedAt}=waiting,troops=this.b.units(0)
    const near=(a:Vec)=>dist2(a,p)<72**2&&!this.b.fight.blocked(a,p,0)
    if(p.carrier===undefined){
      const hero=game.fighters.filter(h=>!h.side&&h.hp&&!h.back&&h.slot===-1&&near(h))
        .sort((a,b)=>dist2(a,p)-dist2(b,p)).at(0)
      const bearer=hero??troops.find(u=>u.group&&u.hp&&!u.captive&&!u.recovering&&near(u))
      if(!bearer)return
      p.carrier=bearer.slot
      waiting.captain='life' in bearer?game.ownerOf(bearer):bearer.captain??0
      waiting.serial='life' in bearer?bearer.life:bearer.serial
    }
    // Both heroes use slot -1 and can even have the same life number.
    const h=game.captain(waiting.captain??0)
    const slot=p.carrier,u=troops[slot],bearer=h.slot===slot?h:u
    const serial=slot===-1?h.life:u?.serial
    const lost=slot===-1?h.back:u&&game.partner&&(u.captain??0)!==waiting.captain
    if(lost||serial!==waiting.serial||!bearer?.hp||u?.captive||u?.recovering){
      delete p.carrier
      delete waiting.serial
      delete waiting.captain
      p.at=this.now
      ground(this.b,p)
      return
    }
    p.x=bearer.x;p.y=bearer.y
    if(!near(cart)||!this.b.frontier!.wagons.includes(cart))return
    delete this.stranded
    delete v.cargo
    cart.load=p.load
    cart.stopped=false
    cart.recoveredAt=this.now
    cart.recoveredAtBridge=p.yBridge
    cart.recoveredByWatch=!!u?.group&&!!this.j.patrol.onDuty(u,p.yBridge)
    if(crossedAt!==undefined)this.market(crossedAt,cart)
    this.b.earn(h,p.load,'beast')
    this.j.stand.emit('pledge',p,p,cart,0,58,18,90,0)
    this.settle(p.yBridge,'recovered',p.thief,slot)
    this.peace(p.yBridge)
  }
  private move(m:Mob,to:Vec,speed:number){
    const b=this.b,p=b.navigation.roam(m,to)
    const step=Math.min(Math.sqrt(dist2(m,p)),speed/10)
    if(step<1)return
    m.dir=facing(m,p)
    m.x+=Math.cos(m.dir)*step
    m.y+=Math.sin(m.dir)*step
    b.constrain(m,1)
  }
  // If the convoy is coming from the other side, let it cross and catch
  // it on the way out. Don't walk a cutter into the garrison to wait.
  private lookout(y:number,home:FrontierTown,carts:FrontierWagon[]){
    const r=trunk()
    if(!r||r.bridge!==y||!this.dispute||this.dispute.staged||this.retreat||
       this.j.walking.breaches.some(g=>g.y===y))return
    const incoming=carts.find(w=>w.kind==='trade'&&w.load&&!w.returning&&!w.stopped&&!w.blue&&
      (approachDistance(w)??-Infinity)>-760)
    if(!incoming)return
    const nearForge=(home.x-MID.x)*(this.b.frontier!.towns[r.from].x-MID.x)>0
    // On a bend 450 paces down the lane can still be right under the
    // bridge archers. Wait beyond their reach on the actual road.
    for(let along=470;along<=710;along+=40){
      const spot=roadPoint(r.points,r.mid+(nearForge?-along:along))
      if(dist2(spot,post(y))>=455**2||along===710)return spot
    }
  }
  private ambush(carts:FrontierWagon[]){
    const b=this.b,raid=this.view.watch,home=this.origin
    if(!raid||!home)return
    const goal=post(raid.y),gaps=this.j.walking.breaches
    if(this.dispute&&!this.dispute.held&&this.men.some(r=>r.body.hp&&dist2(r.body,goal)<560**2)){
      this.dispute.held=!!(this.hero.hp&&!this.hero.back&&dist2(this.hero,goal)<390**2)||
        b.units(0).some(u=>u.hp&&u.group&&!u.captive&&dist2(u,goal)<520**2)
    }
    const open=raiderCamp(b,home)
    if(!open||this.j.travelers.protects(home.id))this.retreat=true
    if(this.booty&&!this.booty.thief.hp){
      const {cart,thief,load,crossedAt}=this.booty
      if(this.dispute&&!cart.blue){
        const p=ground(b,{x:thief.x,y:thief.y})
        this.view.cargo={...p,at:this.now,yBridge:raid.y,thief:thief.id,load,good:cart.cargo,cart:{x:cart.x,y:cart.y}}
        this.stranded={cart,crossedAt}
      }else if(carts.includes(cart)){
        cart.load=load
        if(cart.blue){
          cart.stopped=false
          if(this.dispute)this.j.patrol.quiverRestored(raid.y)
        }
        if(crossedAt!==undefined)this.market(crossedAt,cart)
        const hero=b.game.nearestHero(0,thief),close=dist2(hero,thief)<600**2
        const guard=close?undefined:b.game.army.closest(0,thief,400)
        if(close||guard){
          const attacker=b.wild.lastAttacker(thief)
          const captain=attacker!==undefined?b.game.captain(attacker):guard?b.game.armyLeader(0,guard):hero
          b.earn(captain,load,'beast')
          this.j.stand.emit('pledge',thief,thief,cart,0,58,18,90,0)
        }
      }
      delete raid.thief
      this.booty=undefined
    }
    const lookout=this.lookout(raid.y,home,carts)
    // Send a runner ahead when families are actually passing. The rest
    // can wait on the merchant road, even if it is on the opposite bank.
    const familyAhead=!this.retreat&&carts.find(w=>passingFamily(w,goal))
    const passing=(w:FrontierWagon)=>w.kind==='trade'&&w.load>0&&!w.returning&&
      dist2(goal,w)<(lookout&&!w.blue?520:368)**2
    const cart=!this.retreat&&(carts.find(w=>w.blue&&passing(w))??carts.find(passing))
    let grabbing=false
    // The last knife cuts the harness while the other raiders run their
    // normal feints and snares. A stun breaks the attempt, even mid-grab.
    const cutter=cart&&this.men.findLast(u=>u.body.hp&&!this.relief.target(u.body))
    this.attacking=undefined
    this.relief.prepare(raid.y,this.retreat?[]:this.men.filter(r=>r!==cutter&&r.body.hp).map(r=>r.body),carts)
    this.men=this.men.filter((raider,i)=>{
      const {body:m,guard}=raider
      if(!m.hp)return false
      if(!b.wild.free(m)||this.j.war.held(m)||this.j.sky.held(m))return true
      if(this.retreat){
        // The cutter hauls the chest off the crossing before breaking
        // into a run. The company has one chance to close the distance.
        const hauling=this.dispute&&this.booty?.thief===m&&!this.booty.cart.blue&&
          (this.dispute.staged?dist2(m,goal)<245**2:dist2(m,this.booty.cart)<290**2)
        const dest=withdraw(b,raider,home,to=>this.move(m,to,hauling?52:136))
        if(dest==='moving')return true
        if(this.dispute)this.dispute.survivors++
        if(this.booty?.thief===m){
          if(dest!=='escaped'){
            dest.prosperity+=5*this.booty.load
            const cart=this.booty.cart
            if(cart.requested && cart.cargo)b.game.asCaptain(cart.requestedBy??0,()=>this.j.report({kind:'shipment',town:cart.to,from:cart.from,cargo:cart.cargo!,state:'lost'}))
            this.j.nations.stolen(cart,dest,m.id)
            if(this.dispute)this.j.travelers.loot(dest)
          }
          if(this.dispute)this.settle(raid.y,'escaped',m.id)
          if(this.dispute||this.booty.cart.blue)this.booty.cart.stopped=false
          this.booty=undefined
          delete raid.thief
        }
        return false
      }
      // A broken span severs both the line of fire and the grab. Even an
      // arrow already in flight needs a valid target on impact.
      const split=gaps.some(g=>Math.abs(g.y-m.y)<250)
      const reach=split?Math.min(244,Math.abs(m.x-MID.x)):244
      const family=this.relief.target(m)
      if(family&&this.relief.attack(m,family,(to,speed)=>this.move(m,to,speed)))return true
      if(familyAhead&&i===0&&raider!==cutter&&!family&&!split&&dist2(m,familyAhead)>390**2){
        this.move(m,familyAhead,234)
        return true
      }
      const withinReach=cart&&(cart.x-MID.x)*(m.x-MID.x)>=0&&
        ((approachDistance(cart)??0)>0||dist2(cart,goal)>305**2||dist2(cart,m)<100**2)
      if(cart&&cutter&&m===cutter.body&&dist2(m,goal)<(lookout?635:439)**2&&
        (!lookout||cart.blue||withinReach)){
        this.attacking={m,cart}
        if(dist2(m,cart)>Math.min(44,reach)**2||b.wild.sheltered(m,cart)){
          this.move(m,cart,lookout?212:164)
          return true
        }
        this.move(m,cart,95)
        if(this.victim!==cart||raid.grab?.id!==m.id){
          raid.grab={id:m.id,at:this.now}
          this.victim=cart
          this.note('raid',raid.y)
          this.j.war.cues.push({kind:'raidFlare',source:-2-m.id,x:m.x,y:m.y,tx:cart.x,ty:cart.y,at:this.now,ticks:36,size:1,ally:false})
        }
        grabbing=this.now-raid.grab.at<72
        if(!grabbing){
          if(this.dispute)delete this.dispute.defense
          this.booty={thief:m,load:cart.load,cart}
          this.retreat=true
          raid.thief=m.id
          cart.load=0
          if(cart.blue||this.dispute)cart.stopped=true
          this.note('loot',raid.y)
          b.game.emit('cleave',1,m,m.dir)
        }
        return true
      }
      if(lookout&&!family){
        const spot={x:lookout.x,y:lookout.y+(i-1)*36}
        if(dist2(m,spot)>45**2)this.move(m,spot,182)
        else this.j.war.defend(m,guard,m,reach,(to,speed)=>this.move(m,to,speed))
        return true
      }
      if(this.j.war.defend(m,guard,m,reach,(to,speed)=>this.move(m,to,speed)))return true
      const wait={x:MID.x+Math.sign(home.x-MID.x)*(BANK+54+i*30),y:raid.y+(i-1)*29}
      this.move(m,wait,122)
      return true
    })
    if(!grabbing){
      delete raid.grab
      this.victim=undefined
    }
    if(!this.men.length)delete this.view.watch
    else if(raid.men.length!==this.men.length)raid.men=this.men.map(u=>u.body.id)
    if(this.dispute&&this.view.outcome)this.view.outcome.survivors=this.dispute.survivors+this.men.length
    this.peace(raid.y)
  }
  intercept(y:number){
    if(this.view.watch||this.booty||this.view.cargo)return
    this.raidDone=this.retreat=false
    this.sendRaid(y)
  }
  private market(y:number,w:FrontierWagon){
    this.j.nations?.princes.market(y,w)
    const stops=this.view.stops
    let s=stops.find(s=>s.y===y)
    if(!s)stops.push(s={y,visits:0,at:this.now,meal:false})
    // A toll pays for the first supper. Further meals need actual food.
    if(!s.visits||w.cargo==='fruit'||w.kind==='settlers')s.meal=true
    s.visits++
    s.at=this.now
    if(this.pending?.cart===w&&this.pending.y===y){
      this.confirm(this.pending,this.pending.survivors)
      delete this.pending
    }
    const peace=this.view.peace
    if(peace?.y===y&&w.kind==='trade'&&!w.returning){
      peace.visits++
      this.b.frontier!.towns[w.from].prosperity+=w.load
    }
    this.note('market',y)
    if(s.visits===1&&y===trunk()?.bridge)this.sendRaid(y)
  }
  // One hot meal per delivery. A passing company can use it even
  // while the adventurer is on the far side of the world.
  private feed(){
    for(const s of this.view.stops){
      if(!s.meal)continue
      const p=wayside(s.y),h=this.hero
      const guests=this.b.units(0).filter(u=>u.hp>0&&u.hp<TYPES[u.kind].hp&&!u.recovering&&dist2(p,u)<114**2)
      const hungry=h.hp>0&&!h.back&&h.slot===-1&&h.hp<maxHealth(h)&&dist2(p,h)<114**2
      if(!hungry&&!guests.length)continue
      s.meal=false
      if(hungry)healHero(h,150)
      for(const u of guests){
        const max=TYPES[u.kind].hp
        u.hp=Math.min(max,u.hp+Math.ceil(max*.4))
      }
      this.j.stand.emit('mend',guests[0]??h,p,p,0,36,18,114,0)
    }
  }
  advance(){
    const b=this.b,v=this.view,road=trunk(),now=this.now
    if(v.fuse&&now-v.fuse.at>=52){
      const {y}=v.fuse
      delete v.fuse
      if(!this.j.walking.breaches.some(g=>g.y===y)){
        this.j.walking.breaches.push({y,at:now,until:now+60*48})
        this.note('down',y)
        b.game.emit('cleave',0,post(y))
        if(road?.bridge===y){
          this.sendRaid(road.alternate)
          if(v.watch)v.watch.y=road.alternate
        }
      }
    }
    if(!road||now%6)return
    this.bells.advance()
    const carts=b.frontier!.wagons
    const down=this.j.walking.breaches.some(g=>g.y===road.bridge)
    if(v.watch&&down)v.watch.y=road.alternate
    if(this.pending&&!carts.includes(this.pending.cart))delete this.pending
    // Families leaving a siege can draw out a nearby surviving band
    // whether or not a player has ordered a company to protect them.
    if(this.j.founded&&!this.j.patrol.view.trial&&!down&&!v.watch&&!v.cargo&&v.peace?.y!==road.bridge&&
       now>=this.scoutAt&&now%30===0&&carts.some(w=>passingFamily(w,post(road.bridge)))){
      this.intercept(road.bridge)
      this.scoutAt=now+(v.watch?1800:180)
    }
    if(v.cargo)this.recover()
    this.ambush(carts)
    if(now%24===0)this.feed()
    for(const w of carts){
      if(this.crossed.has(w)||Math.abs(w.x-MID.x)>9)continue
      const y=CROSSINGS.find(q=>Math.abs(q-w.y)<crossingWidth(q))
      if(!y||down&&y===road.bridge)continue
      this.crossed.set(w,y)
      if(w.load)this.market(y,w)
      else if(this.booty?.cart===w)this.booty.crossedAt=y
    }
  }
  trial(mode:RoadTrial,reverse=false){
    const road=trunk(),b=this.b,f=b.frontier!,h=this.hero
    if(!road)return
    const home=f.towns[reverse?road.to:road.from],sign=Math.sign(home.x-MID.x)
    const y=road.bridge
    const w=f.wagons.find(w=>w.from===road.from&&w.to===road.to||w.from===road.to&&w.to===road.from)
    if(w){
      w.from=mode==='orchards'||reverse?road.to:road.from
      w.to=mode==='orchards'||reverse?road.from:road.to
      w.load=4
      placeWagon(w,mode==='crossing'?(reverse?road.length-road.mid:road.mid)-491:118)
    }
    if(mode==='crossing'){
      h.x=MID.x+sign*(BANK+42);h.y=y+29;h.dir=sign>0?Math.PI:0
      for(const [i,k] of (['shield','shield','shield','pike','archer','builder'] as const).entries()){
        this.j.join({x:h.x+sign*(42+Math.floor(i/3)*40),y:y+(i%3-1)*49},k)
      }
      this.sendRaid(y,true)
    }else if(w){
      h.x=w.x-32*Math.cos(w.dir);h.y=w.y+47;h.dir=w.dir
    }
    b.constrain(h,0)
    b.survey[0].refresh(b,0)
  }
}
