import { BANK, CROSSINGS, crossingWidth } from './atlas'
import { MID, FIELD, HERO_HP, dist2, facing, type Vec, type Fighter, type Strike } from './model'
import { fell, raiseLandscape, obstaclesNear, type Clearing } from './landscape'
import { trunk, placeWagon } from './kingsRoad'
import type { Basin } from './basin'
import { TYPES, type Mob, type BasinView } from './content'
import type { FrontierWagon, FrontierTown } from './frontier'
import type { WildGuard } from './wilderness'

export type RoadView = {
  clearings:Clearing[]
  felled:{id:number;at:number;dir:number}[]
  log?:number
  timber:boolean
  fuse?:{y:number;at:number}
  event?:{y:number;at:number;kind:'down'|'mend'|'market'|'loot'|'raid'|'wood'}
  watch?:{y:number;from:number;men:number[];grab?:{id:number;at:number};thief?:number}
  stops:{y:number;visits:number;at:number;meal:boolean}[]
}
export type RoadTrial='crossing'|'orchards'|'highroad'
export const roadTrial=(id:string|null):id is RoadTrial=>id==='crossing'||id==='orchards'||id==='highroad'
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
  private crossed=new WeakSet<FrontierWagon>()
  private men:{body:Mob;guard:WildGuard}[]=[]
  private origin?:FrontierTown
  private raidDone=false
  private retreat=false
  private victim?:FrontierWagon
  private booty?:{load:number;thief:Mob;cart:FrontierWagon;crossedAt?:number}
  constructor(private b:Basin){}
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
    if(road){
      const {bridge,alternate}=road
      v.clearings.push(point(post(bridge),0),point(post(alternate),0))
      for(const offset of [272,344,405,502]){
        const y=bridge+offset*(alternate>bridge?-1:1)
        if(y>100&&y<FIELD.height-100&&CROSSINGS.every(a=>Math.abs(y-a)>crossingWidth(a)+100)){
          v.log=y
          v.clearings.push(point(post(y),BANK+120))
          break
        }
      }
    }
    raiseLandscape(v.clearings)
  }
  act(){
    const v=this.view,h=this.hero,y=winch(h,this.b)
    if(!y||v.fuse)return
    const gap=this.j.walking.breaches.find(p=>p.y===y)
    if(gap){
      if((gap.until??gap.at+480)-this.now<=105)return
      const builder=this.b.units(0).some(u=>u.hp&&u.kind==='builder'&&dist2(u,post(y))<238**2)
      if(!v.timber&&!builder){
        this.note('wood',y)
        return
      }
      if(!builder)v.timber=false
      gap.until=this.now+105
      this.note('mend',y)
      this.b.game.emit('horn',0,post(y))
      return
    }
    v.fuse={y,at:this.now}
  }
  chop(p:Vec,dir:number,smash=false){
    for(const o of obstaclesNear(p,smash?55:97)){
      if(o.kind!=='tree'||(!smash&&Math.cos(facing(p,o)-dir)<.37)||!fell(o.id))continue
      this.view.felled.push({id:o.id,at:this.now,dir})
      if(!smash)this.view.timber=true
      this.b.game.emit('cleave',0,o,dir)
      if(!smash)break
    }
  }
  strike(h:Fighter,move:Strike){
    if(h.slot===-1&&!h.back&&!this.j.dragon.mounted&&!this.j.walking.aboard&&
      (move==='bash'||move==='heavy'&&h.weapon!=='bow'))this.chop(h,h.dir)
  }
  private sendRaid(y:number,staged=false){
    if(this.raidDone)return
    const b=this.b,p=post(y)
    const camp=b.frontier!.towns.filter(t=>t.id>1&&t.culture==='raider'&&t.owner===-1&&!t.orcs&&!t.danger&&
      !this.j.unliving.occupied(t)&&b.wilderness[t.wild].guards>1)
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
  private ambush(carts:FrontierWagon[]){
    const b=this.b,raid=this.view.watch,home=this.origin
    if(!raid||!home)return
    const open=home.owner===-1&&!home.orcs&&!this.j.unliving.occupied(home)
    if(this.booty&&(!this.booty.thief.hp||!open)){
      const {cart,thief,load,crossedAt}=this.booty
      if(carts.includes(cart)){
        cart.load=load
        if(cart.blue)cart.stopped=false
        if(crossedAt!==undefined)this.market(crossedAt,cart)
      }
      if(dist2(this.hero,thief)<600**2||b.game.army.closest(0,thief,400)){
        b.earn(this.hero,load,'beast')
        this.j.stand.emit('pledge',thief,thief,cart,0,58,18,90,0)
      }
      delete raid.thief
      this.booty=undefined
    }
    const goal=post(raid.y),gaps=this.j.walking.breaches
    const passing=(w:FrontierWagon)=>w.kind==='trade'&&w.load>0&&dist2(goal,w)<368**2
    const cart=!this.retreat&&(carts.find(w=>w.blue&&passing(w))??carts.find(passing))
    let grabbing=false
    // The last knife cuts the harness while the other raiders run their
    // normal feints and snares. A stun breaks the attempt, even mid-grab.
    const cutter=cart&&this.men.findLast(u=>u.body.hp)
    this.men=this.men.filter(({body:m,guard},i)=>{
      if(!m.hp)return false
      if(!b.wild.free(m)||this.j.war.held(m)||this.j.sky.held(m))return true
      if(this.retreat&&open){
        if(dist2(m,home)>65**2)this.move(m,home,136)
        else if(b.wild.returnGuard(m,guard)){
          if(this.booty?.thief===m){
            home.prosperity+=5*this.booty.load
            this.j.nations?.stolen(this.booty.cart,home,m.id)
            if(this.booty.cart.blue)this.booty.cart.stopped=false
            this.booty=undefined
            delete raid.thief
          }
          return false
        }
        return true
      }
      // A broken span severs both the line of fire and the grab. Even an
      // arrow already in flight needs a valid target on impact.
      const split=gaps.some(g=>Math.abs(g.y-m.y)<250)
      const reach=split?Math.min(244,Math.abs(m.x-MID.x)):244
      if(cart&&cutter&&m===cutter.body&&dist2(m,goal)<439**2){
        if(dist2(m,cart)>Math.min(44,reach)**2||b.wild.sheltered(m,cart)){
          this.move(m,cart,164)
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
          this.booty={thief:m,load:cart.load,cart}
          this.retreat=true
          raid.thief=m.id
          cart.load=0
          if(cart.blue)cart.stopped=true
          this.note('loot',raid.y)
          b.game.emit('cleave',1,m,m.dir)
        }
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
  }
  intercept(y:number){
    if(this.view.watch||this.booty)return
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
      const hungry=h.hp>0&&!h.back&&h.slot===-1&&h.hp<HERO_HP&&dist2(p,h)<114**2
      if(!hungry&&!guests.length)continue
      s.meal=false
      if(hungry)h.hp=Math.min(HERO_HP,h.hp+150)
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
    const carts=b.frontier!.wagons
    const down=this.j.walking.breaches.some(g=>g.y===road.bridge)
    if(v.watch&&down)v.watch.y=road.alternate
    this.ambush(carts)
    if(now%24===0)this.feed()
    for(const w of carts){
      if(this.crossed.has(w)||Math.abs(w.x-MID.x)>9)continue
      const y=CROSSINGS.find(q=>Math.abs(q-w.y)<crossingWidth(q))
      if(!y||down&&y===road.bridge)continue
      this.crossed.add(w)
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
