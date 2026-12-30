import { BANK, inWoods } from './atlas'
import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Mob } from './content'
import type { FrontierWagon } from './frontier'
import type { Hearth } from './heart'
import { trunk } from './kingsRoad'
import { obstaclesNear } from './landscape'
import { contain } from './map'
import { FIELD, MID, clamp, dist2, facing, hits, type Fighter, type Strike, type Vec } from './model'
import { spend } from './wealth'

type Runner=Vec & {
  hp:number;dir:number;moving:boolean;bite:number;hurt:number;mail:boolean
  pine?:number
}
export type WolfLodge=Vec & {
  town:number;owner:Hearth['owner'];pack:Runner[];trail:Vec
  duty:'patrol'|'escort'|'alarm'|'ambush'|'hunt'|'return'|'feast'|'rally'
  trophies:number;bell:number;hammer:number;homecoming:number;called:number
  rider?:number;giant?:number;royal?:true
  quarry?:Vec
}
export type WolfView={lodges:WolfLodge[]}
type Prey=Mob|Infantry|Fighter
type Pursuit={
  cart?:FrontierWagon;prey?:Prey;serial?:number;alarm?:number
  struck:boolean;joined:boolean;carrying:boolean;bred:number
}
const around=(p:Vec,a:number,r:number)=>({
  x:clamp(p.x+Math.cos(a)*r,45,FIELD.width-45),y:clamp(p.y+Math.sin(a)*r,45,FIELD.height-45)
})
const timber=(p:Vec)=>inWoods(p)&&obstaclesNear(p,155).some(o=>o.kind==='tree')
const great=(v:Prey)=>'id' in v&&(v.kind==='colossus'||v.kind==='overlord'||v.kind==='chief'&&v.max>=750)
export const wolfHealth=(i:number)=>i===0?180:94
export const answered=(l:WolfLodge,now:number)=>l.owner===0&&now-l.called<810
const pup=(h:Vec,i:number):Runner=>({
  ...around(h,i*2.4,12),hp:wolfHealth(i),dir:i%2?Math.PI:0,moving:false,bite:-200,hurt:-200,mail:false,
})

// A lodge has one pack. A hunt far from the crossing leaves the next
// merchant unescorted. The hunter stays with the cart if the pups take
// the fallen pine. A wounded hunter takes longer to recover than a wolf.
export class WolfCrown {
  readonly view:WolfView={lodges:[]}
  private lodges=new WeakMap<Hearth,WolfLodge>()
  private parties=new WeakMap<WolfLodge,Pursuit>()
  private giants=new WeakMap<Hearth,{m:Mob;next:number}>()
  private trophies=new WeakSet<Prey>()
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}
  private establish(h:Hearth,royal:boolean){
    let trail=around(h,h.x<MID.x?Math.PI:0,245),best=Infinity
    for(const o of obstaclesNear(h,525)){
      if(o.kind!=='tree'||(o.x-MID.x)*(h.x-MID.x)<0)continue
      const d=Math.abs(Math.sqrt(dist2(o,h))-310)
      if(d<best){trail=around(o,facing(o,h),o.r+27);best=d}
    }
    const l:WolfLodge={
      x:h.x,y:h.y,town:h.town,owner:h.owner,trail,
      pack:Array.from({length:(royal?6:4)+h.level},(_,i)=>pup(h,i)),
      duty:'patrol',trophies:0,bell:-200,hammer:-200,homecoming:-400,called:-1000
    }
    this.lodges.set(h,l)
    this.parties.set(l,{struck:false,joined:false,carrying:false,bred:this.now})
    return l
  }
  // A returning pack can collect iron barding. Local armorers use real
  // stock and cannot touch metal reserved for a charter.
  private kennel(h:Hearth,l:WolfLodge,s:Pursuit){
    const atHome=(u:Runner)=>u.hp>0&&dist2(u,l)<135**2
    const n=this.j.nations,q=n.view.stores[h.town],town=this.b.frontier!.towns[h.town]
    if(!q||town.danger)return
    const bare=l.pack.filter(u=>atHome(u)&&!u.mail)
    if(bare.length&&this.now-l.hammer>=180&&!n.crown.needs(h.town,'steel')&&spend(q,'steel')){
      l.hammer=this.now
      q.crafted=this.now
      q.craft='steel'
      for(const u of bare.slice(0,3))u.mail=true
    }
    l.pack.forEach((u,i)=>{
      if(atHome(u)&&this.now-u.hurt>180)u.hp=Math.min(wolfHealth(i),u.hp+6)
    })
    // One replacement at a time. The named hunter recovers, while new
    // wolves need a working kennel and a settled family to raise them.
    const fallen=l.pack.findIndex(u=>!u.hp)
    if(this.now-s.bred<420||town.population<3)return
    if(fallen!==-1){
      if(this.now-l.pack[fallen].hurt<(fallen?840:1620))return
      l.pack[fallen]=pup(l,fallen)
    }else if(l.pack.length<(l.royal?2:0)+Math.min(9,4+h.level+l.trophies)){
      l.pack.push(pup(l,l.pack.length))
    }else return
    s.bred=this.now
  }
  private move(l:WolfLodge,u:Runner,to:Vec,speed:number,small:boolean){
    const j=this.j,road=trunk(),log=j.road.log
    const x=u.x-MID.x,other=to.x-MID.x
    if(small&&log!==undefined&&road&&j.walking.breaches.some(g=>g.y===road.bridge)&&
       Math.abs(u.y-log)<Math.abs(u.y-road.alternate)&&
       x*other<0&&Math.abs(u.y-log)<1420&&Math.abs(to.y-log)<1420&&Math.abs(x)>=BANK){
      to={x:MID.x+Math.sign(x)*(BANK+15),y:log}
      if(dist2(u,to)<12**2)u.pine=-Math.sign(x)
    }
    if(u.pine&&log!==undefined){
      // Finish a crossing even if our target vanishes or the span is mended.
      u.dir=u.pine===1?0:Math.PI
      u.y=log
      u.x+=u.pine*8
      if((u.x-MID.x)*u.pine>BANK+12)delete u.pine
      u.moving=true
      return
    }
    const p=this.b.navigation.roam(u,to)
    const d=Math.sqrt(dist2(u,p))
    u.moving=d>4
    if(!u.moving)return
    const sprint=l.royal&&answered(l,this.now)
    const step=Math.min(d,speed*(inWoods(u)?1.32:1)*(sprint?1.85:1)/30)
    u.dir=facing(u,p)
    u.x+=step*Math.cos(u.dir)
    u.y+=step*Math.sin(u.dir)
    contain(u,this.b,l.owner)
  }
  private deed(h:Hearth,l:WolfLodge,hunt=false){
    h.deeds++
    h.level=Math.max(h.level,Math.min(3,hunt?3:1+Math.floor((h.deeds+1)/2)))
    const t=this.b.frontier!.towns[l.town]
    t.prosperity+=hunt?18:3
    l.bell=this.now
  }
  private seek(h:Hearth,l:WolfLodge,s:Pursuit){
    const b=this.b,f=b.frontier!,watch=this.j.road.watch
    if(s.cart&&!f.wagons.includes(s.cart)){
      const cart=s.cart,dest=f.towns[cart.to]
      if(cart.load&&dist2(dest,cart)<20**2&&dest.source===cart.from&&
         l.pack.some(u=>u.hp&&dist2(u,cart)<178**2))this.deed(h,l)
      s.cart=undefined
    }
    const call=answered(l,this.now)
    const cut=this.j.walking.breaches.some(g=>g.y===trunk()?.bridge)
    const royalHunt=call&&l.royal
    const experienced=h.level>=2||royalHunt
    const range=call?3600:l.royal?2400:h.capital?1880:1060
    if(s.cart&&(!s.cart.load||dist2(l,s.cart)>range**2))s.cart=undefined
    if(!s.cart){
      const serves=(w:FrontierWagon)=>w.load>0&&
        (w.from===h.town||w.to===h.town)&&dist2(w,l)<range**2
      s.cart=f.wagons.filter(serves).sort((a,c)=>dist2(a,l)-dist2(c,l))[0]
    }
    const scout=l.pack.find(u=>u.hp)
    if(!scout)return
    let prey:Prey|undefined,best=Infinity
    const consider=(m:Prey)=>{
      if(!m.hp||dist2(m,l)>range**2)return
      const greatBeast=great(m)&&experienced
      const raid='id' in m&&watch?.men.includes(m.id)
      const near=Math.min(dist2(m,l),dist2(m,scout),s.cart?dist2(m,s.cart):Infinity)
      // A healthy crossing belongs to the wagon. Only break formation to
      // chase the raiding party if the span falls or they close on the cart.
      if(raid&&!cut&&!call&&near>196**2&&watch?.thief===undefined)return
      if(call&&dist2(b.game.heroes[0],m)>460**2&&dist2(scout,m)>360**2)return
      if(!raid&&!greatBeast&&near>480**2&&!call)return
      const value=near+(greatBeast?0:raid?range**2:2*range**2)
      if(value<best){best=value;prey=m}
    }
    // No freeing a den, breaking a story encounter or slaughtering a
    // settlement's own militia on behalf of a passing merchant.
    for(const m of b.creatures){
      if(m.militia||m.citadel||m.divinity||m.hardware||m.hybrid||m.undead?.ally||m.id===f.horde?.view.mountain)continue
      if(m.kind==='raider'&&(call||watch?.men.includes(m.id))||m.kind==='zombie'||m.kind==='invader'||
        great(m)&&experienced&&!f.towns.some(t=>t.wild>=0&&dist2(t,m)<290**2))consider(m)
    }
    if(l.owner!==-1)b.game.army.nearby(l,range,u=>{
      if(u.side!==l.owner&&!u.captive&&!TYPES[u.kind].air)consider(u)
    })
    if(l.owner===1&&!b.game.heroes[0].back)consider(b.game.heroes[0])
    if(royalHunt&&!b.game.heroes[1].back)consider(b.game.heroes[1])
    if(!prey)return
    s.prey=prey
    s.serial='serial' in prey?prey.serial:undefined
    s.struck=s.joined=false
    s.alarm=this.now
    // The horn has already gathered these hunters. They can pounce on
    // another target without running back to ring the bell at the lodge.
    if(royalHunt){
      l.bell=this.now
      l.duty=great(prey)?'hunt':'ambush'
    }else l.duty='alarm'
  }
  private fight(l:WolfLodge,u:Runner,i:number,q:Prey,s:Pursuit){
    const d=dist2(u,q)
    const strong=great(q)
    const facingAway=Math.cos(facing(q,u)-q.dir)<-.25
    const age=this.now-u.bite
    const k=i%2?1:-1
    // Staggered feints. The lead rider pins the front while the others
    // swing to the flanks, pounce, and peel away to do it again.
    if(d>44**2||age<42||u.pine||this.b.wild.sheltered(q,u)){
      const circling=d<192**2&&d>95**2&&i&&
        !facingAway&&Math.abs(u.y-q.y)<67
      const to=age<23?around(q,facing(q,u)+k*.55,103):
        circling?around(q,q.dir+k*1.85,84):q
      this.move(l,u,to,d<145**2?357:216,i>0)
      return
    }
    u.moving=false;u.dir=facing(u,q);u.bite=this.now
    const forest=timber(u)
    const power=(i?29:41)+(facingAway?17:0)+(forest?16:0)+(l.trophies?13:0)
    if('id' in q)this.b.wild.clash(q,power,u)
    else if('formation' in q){
      this.b.fight.hurt(q,power,u)
      q.slowedUntil=this.now+45
    }else{
      if(this.b.game.hitHero(q,u,26,3)==='parry')this.hurt(u,110)
      return
    }
    s.struck=true
    if(q.hp){
      const harm=(strong?35:23)*(forest?.48:1)*(facingAway?.7:1)
      this.hurt(u,harm)
    }
  }
  private hurt(u:Runner,damage:number){
    u.hurt=this.now
    u.hp=Math.max(0,u.hp-Math.round(damage*(u.mail?.64:1)))
    if(!u.hp)this.b.game.emit('cleave',0,u)
  }
  strike(h:Fighter,move:Strike,power:number){
    if(h.slot!==-1||h.back||!h.hp||h.weapon==='bow'&&move==='heavy')return
    for(const l of this.view.lodges)if(l.owner===1){
      for(const u of l.pack)if(u.hp&&hits(h,h.dir,u,move,16)&&!this.b.wild.sheltered(h,u))
        this.hurt(u,power)
    }
  }
  horn(){
    for(const l of this.view.lodges){
      if(l.owner!==0||(!l.royal&&!l.trophies)||dist2(l,this.b.game.heroes[0])>3000**2)continue
      l.called=l.bell=this.now
      this.parties.get(l)!.prey=undefined
      delete l.quarry
    }
  }
  // A prosperous lodge can attract one wandering giant to its forest.
  // Other hunts are against real beasts already roaming the world.
  private giant(h:Hearth,at:Vec){
    const m=this.b.wild.roamer('colossus',at,2180)
    this.b.constrain(m,1)
    this.giants.set(h,{m,next:this.now+52})
  }
  private tracks(h:Hearth,l:WolfLodge){
    const giant=this.giants.get(h),b=this.b
    if(!giant){
      const last=this.j.wealth.stores[h.town]?.last
      if(h.capital&&h.level>=3&&!l.trophies&&h.deeds>=3&&last&&last.from!==h.town&&
          this.now-last.at<120&&timber(l.trail))this.giant(h,l.trail)
      return
    }
    const {m}=giant
    l.giant=m.id
    if(!b.wild.free(m)||this.now<giant.next)return
    const hero=b.game.heroes[0]
    const target=hero.hp&&!hero.back&&dist2(m,hero)<345**2?hero:l
    if(dist2(m,target)<133**2&&!b.wild.sheltered(m,target)){
      m.dir=facing(m,target)
      if(b.fight.warn('slam',-1,m,target,99,1.1,64,m))giant.next=this.now+142
    }else{
      m.dir=facing(m,b.navigation.roam(m,target))
      m.x+=2.1*Math.cos(m.dir)
      m.y+=2.1*Math.sin(m.dir)
      contain(m,b,-1)
    }
  }
  private run(h:Hearth,l:WolfLodge){
    const s=this.parties.get(l)!,now=this.now,b=this.b
    if(l.owner!==h.owner){
      l.owner=h.owner
      s.cart=undefined
      s.prey=undefined
      l.called=-1000
      delete l.quarry
    }
    this.tracks(h,l)
    if(now%24===0)this.kennel(h,l,s)
    if(s.prey){
      const q=s.prey
      if(!q.hp||dist2(q,l)>(answered(l,now)?3600:l.royal?2400:2100)**2||
        'serial' in q&&s.serial!==q.serial||'back' in q&&q.back){
        if(!q.hp&&s.struck&&l.pack.some(u=>u.hp&&dist2(u,q)<190**2)){
          if(great(q)&&!this.trophies.has(q)){
            this.trophies.add(q)
            s.carrying=true
          }
          else this.deed(h,l)
        }
        s.prey=undefined
        delete l.quarry
      }
    }
    const road=trunk(),call=answered(l,now)
    const feast=!call&&now-l.homecoming<336
    if(!feast&&!s.carrying&&!s.prey&&now%12===0)this.seek(h,l,s)
    const q=s.prey
    const first=l.pack.find(u=>u.hp)
    if(s.carrying){
      l.duty='return'
      if(!first)s.carrying=false
      else if(dist2(first,l)<56**2){
        l.trophies++;l.homecoming=now
        this.deed(h,l,true)
        if(l.trophies===1&&h.owner===0&&l.royal)
          this.j.chronicle.tell(h,h.name+'’s pack brought its first trophy home. The lodge is feasting.',
            h.name+' 的狼群带回第一件猎物，狼舍正设宴庆祝。',{chapter:'trophy',town:h.town})
        s.carrying=false
        // On a shared hunt a rider carrying the lodge's teachings joins
        // the army at the door. Absent rulers still get a stronger pack.
        if(s.joined&&h.owner===0){
          if(this.j.join(l,'wolfRider'))l.rider=now
          b.teams[0].horn=100
          b.game.emit('horn',0,l)
        }
      }
    }else if(q){
      l.quarry={x:q.x,y:q.y}
      if(dist2(q,b.game.heroes[0])<165**2&&b.game.heroes[0].hp)s.joined=true
      if(l.duty==='alarm'&&first&&(dist2(first,l)<74**2||now-s.alarm!>144)){
        l.bell=now
        l.duty=great(q)?'hunt':'ambush'
      }
    }else l.duty=call?'rally':feast?'feast':s.cart?'escort':'patrol'
    for(const [i,u] of l.pack.entries()){
      if(!u.hp)continue
      const mounted=i===0
      if(mounted&&!call&&!s.carrying){
        const escort=this.j.civilization.gardens.escortGoal(u)
        if(escort){
          this.move(l,u,escort,340,false)
          continue
        }
      }
      const hold=mounted&&road&&this.j.walking.breaches.some(g=>g.y===road.bridge)&&q&&
        (u.x-MID.x)*(q.x-MID.x)<0
      if(q&&l.duty!=='alarm'&&!hold){
        if(q.hp&&now-l.bell>i*8+(great(q)?36:0))this.fight(l,u,i,q,s)
        else u.moving=false
        continue
      }
      const watch=l.duty==='alarm'&&u!==first
      const a=i*2.4+now/265
      const target=watch?around(l,a,58):s.carrying||l.duty==='alarm'?l:
        call?around(b.game.heroes[0],a,102+i*8):
        feast?around(l,Math.PI*(1+i)/9,77):
        s.cart?around(s.cart,s.cart.dir+i*2.4,54+i*7):
        around((Math.floor(now/311)+i)%3===0?l:l.trail,a,54+i*5)
      this.move(l,u,target,l.duty==='alarm'?243:l.duty==='patrol'?117:193,!mounted)
    }
  }
  advance(homes:Hearth[]){
    if(this.now%2)return
    this.view.lodges=homes.map(h=>{
      const royal=h.owner===0&&this.j.heart.coronation?.kind===h.kind
      const lodge=this.lodges.get(h)??this.establish(h,royal)
      lodge.royal=royal||undefined
      this.run(h,lodge)
      return lodge
    })
  }
  trial(h:Hearth){
    h.level=3
    this.giant(h,{x:h.x+22,y:h.y+310})
  }
}
