import {BANK} from './atlas'
import type {Basin} from './basin'
import {TYPES,type Mob,type Owner} from './content'
import type {FrontierWagon} from './frontier'
import type {Hearth} from './heart'
import {linkRoad,placeWagon,roadPoint,trunk} from './kingsRoad'
import {FIELD,MID,clamp,dist2,facing,hits,type Fighter,type Strike,type Vec} from './model'
import {spend,stock} from './wealth'
import {WILD_ID} from './wilderness'

type Flash=Vec & {at:number}
type Harness='saddle'|'skyforge'|'infernal'
type Breath=Flash & {radius:number;landed?:boolean;dive?:Vec & {hits:number}}
type Wing=Vec & {
  town:number;owner:Owner;dir:number;alt:number;hp:number;gear:Harness
  resting:boolean;hit?:Flash;fell?:number;called?:number;fire?:Breath
  sling?:{lift:number;sign:number};landed?:number
}
type Keeper=Vec & {
  town:number;hp:number;hit?:Flash;fallen?:number;dir:number
  load?:'flock'|'timber';supplied?:number;fed:number;next:number
  saved:number;sorties:number
}
export type EmberView={wings:Wing[];keepers:Keeper[];call?:number;guest?:Vec}
type Flight={wagon:FrontierWagon;place:number;dest:Vec;start:Vec;at?:number}
const point=({x,y}:Vec)=>({x,y})
export const perch=138, towerLife=460
export const wingLife=(w:Wing)=>w.gear==='skyforge'?625:355
export const pen=(h:Vec)=>({x:h.x+(h.x<MID.x?-104:104),y:h.y+36})

// Both the sparks on the ground and the actual impacts follow this line.
// It is fixed when the rider commits, so a target can still escape.
export const diveTime=(i:number)=>42+12*i
export function divePoint(z:Breath,i:number){
  const d=z.dive!
  return {x:clamp(z.x+(i-1)*d.x,35,FIELD.width-35),y:clamp(z.y+(i-1)*d.y,35,FIELD.height-35)}
}

function approach(p:Vec & {dir:number},to:Vec,speed:number){
  const d=Math.sqrt(dist2(p,to))
  if(d<1)return true
  const step=Math.min(d,speed)
  p.dir=facing(p,to)
  p.x+=Math.cos(p.dir)*step
  p.y+=Math.sin(p.dir)*step
  return d<=speed
}

// A keeper, a vulnerable roost and its adult live in the same place even
// when the banner changes. Each wing can only be in one battle or sling.
export class EmberCrown {
  readonly view:EmberView={wings:[],keepers:[]}
  private flights=new Map<number,Flight>()
  private homes:Hearth[]=[]
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get f(){return this.b.frontier!}
  private get j(){return this.b.journey!}

  // Ember remains the same companion. She visits the landing ledge
  // only while her rider is resting close enough to call her right back.
  landing(hero:Vec){
    for(const k of this.view.keepers){
      if(!k.hp||this.f.towns[k.town].danger)continue
      const h=this.homes.find(a=>a.town===k.town&&a.owner===0)
      if(!h||dist2(h,hero)>222**2)continue
      const p={x:h.x+(h.x<MID.x?94:-94),y:h.y+12}
      if(dist2(p,hero)>85**2)return p
    }
  }

  private nest(h:Hearth):Wing {
    this.view.keepers.push({...point(h),town:h.town,hp:towerLife,dir:0,fed:0,next:0,saved:0,sorties:0})
    const w:Wing={...point(h),town:h.town,owner:h.owner,dir:h.x<MID.x?0:Math.PI,
      alt:perch,hp:355,gear:'saddle',resting:true}
    this.view.wings.push(w)
    return w
  }
  private deed(h:Hearth){
    h.deeds++
    h.level=Math.max(h.level,h.deeds>=6?3:h.deeds>=2?2:1)
  }
  private raise(h:Hearth,k:Keeper,w:Wing){
    const t=this.f.towns[h.town],n=this.j.nations,q=n.view.stores[h.town]
    const can=(good:'timber'|'steel'|'scale')=>!n.crown.needs(h.town,good)&&stock(q,good)>0
    // A conquered stockade keeps its bone smiths. Forged barding requires
    // real imported metal and a molt; the Sun Gate's order has priority.
    if(k.hp&&w.gear==='saddle'&&w.hp&&can('scale')){
      if(t.culture==='orc'||t.quarter==='orc')w.gear='infernal'
      else if((t.culture==='forge'||h.owner===0&&this.j.schools.includes('pike'))&&can('steel')){
        spend(q,'steel')
        w.gear='skyforge'
        w.hp+=wingLife(w)-355
      }
      if(w.gear!=='saddle'){
        spend(q,'scale')
        q.craft='scale'
        q.crafted=this.now
        this.deed(h)
        this.j.stand.emit('pledge',h,h,h,0,42,18,78,h.owner)
      }
    }
    if(this.now<k.next)return
    if(!k.load){
      if(!approach(k,pen(h),7))return
      if(!k.hp&&t.danger)return
      if(!k.hp&&can('timber')&&spend(q,'timber'))k.load='timber'
      else k.load='flock'
      return
    }
    if(!approach(k,h,5))return
    if(!k.hp){
      if(t.danger)return
      // Scarce timber slows reconstruction. Keep a scorched ruin in
      // the meantime, even if the new ruler already has another roost.
      if(k.load!=='timber'&&this.now-k.fallen!<2700)return
      k.hp=towerLife
      delete k.fallen
    }else if(!w.hp){
      if(this.now-w.fell!<1560)return
      Object.assign(w,point(h),{resting:true,gear:'saddle',alt:perch,hp:355})
      delete w.fell
      this.j.sky.emit('gust',h,h,h,0,58,28,91)
      this.deed(h)
    }else {
      if(dist2(w,h)>320**2)return
      k.fed++
      if(w.resting)w.hp=Math.min(wingLife(w),w.hp+100)
      if(!t.danger)k.hp=Math.min(towerLife,k.hp+68)
      n.deliver(h.town,'scale',h.town)
      if(k.fed===1||k.fed%3===0)this.deed(h)
    }
    k.supplied=this.now
    k.next=this.now+552
    delete k.load
  }

  // Reserve the exact wagon before it turns onto the long alternate road.
  // Keep its itinerary and cargo. Returning loads travel the reverse path.
  private ferry(w:Wing,h:Hearth,royal:boolean) {
    const road=trunk()
    if(!road||!this.j.walking.breaches.some(g=>g.y===road.bridge))return
    const spot={x:MID.x,y:road.bridge}
    if(h.town!==road.to&&h.town!==road.from&&dist2(h,spot)>(royal?2200:1100)**2)return
    const cart=this.f.wagons.find(v=>v.load&&!v.stopped&&!v.flight&&!v.escort&&
      (v.from===road.from&&v.to===road.to||v.to===road.from&&v.from===road.to)&&
      dist2(spot,v)<(royal?900:665)**2&&(v.x-MID.x)*(this.f.towns[v.from].x-MID.x)>0&&
      [v.from,v.to].every(id=>this.f.towns[id].owner===-1||this.f.towns[id].owner===h.owner))
    if(!cart)return
    const place=(cart.from===road.from?road.mid:road.length-road.mid)+BANK+130
    const dest=roadPoint(linkRoad(cart.from,cart.to),place)
    cart.stopped=true
    this.flights.set(h.town,{wagon:cart,place,dest,start:point(cart)})
    w.resting=false
  }

  private release(w:Wing,delivered=false){
    const q=this.flights.get(w.town)
    if(!q)return
    const v=q.wagon
    if(this.f.wagons.includes(v)){
      if(delivered)placeWagon(v,q.place)
      else if(w.sling)Object.assign(v,q.start)
      if(v.load)v.stopped=false
      delete v.lift
    }
    delete w.sling
    this.flights.delete(w.town)
  }
  private carry(h:Hearth,k:Keeper,w:Wing,q:Flight){
    const {wagon:v,dest,start}=q
    if(!this.f.wagons.includes(v)||!v.load){this.release(w);return}
    if(q.at===undefined){
      const near=approach(w,v,11)
      w.alt+=clamp(65-w.alt,-3,3)
      if(!near||w.alt>66)return
      q.at=this.now
      const sign=Math.sign(dest.x-start.x)
      w.sling={lift:0,sign}
      w.dir=v.dir=sign>0?0:Math.PI
      this.j.sky.emit('gust',w,v,v,0,27,10,70)
    }
    const p=clamp((this.now-q.at)/216,0,1),t=p*p*(3-2*p)
    const lift=96*Math.sin(p*Math.PI)
    w.x=v.x=start.x+(dest.x-start.x)*t
    w.y=v.y=start.y+(dest.y-start.y)*t-41*Math.sin(Math.PI*p)
    v.lift=w.sling!.lift=lift
    w.alt=lift+65
    if(p===1){
      this.release(w,true)
      k.saved++
      if(k.saved===1&&h.owner===0&&this.j.heart.coronation?.kind==='fireDrake')
        this.j.chronicle.tell(h,h.name+'’s dragon carried a stranded wagon past the danger. Its cargo is back on the road.',
          h.name+' 的飞龙将受困的马车吊过险境，货物重新上路。',{chapter:'airlift',town:h.town})
      w.landed=this.now
      this.deed(h)
      this.j.stand.emit('pledge',w,v,v,0,44,14,68,h.owner)
    }
  }

  horn(){
    let answered=false
    for(const w of this.view.wings){
      if(w.owner!==0||!w.hp||this.flights.has(w.town)||!this.view.keepers.find(k=>k.town===w.town)?.hp)continue
      w.called=this.now
      answered=true
    }
    if(answered)this.view.call=this.now
  }
  strike(h:Fighter,move:Strike,power:number){
    if(h.slot!==-1||h.back||!h.hp||h.weapon==='bow'&&move==='heavy')return
    for(const t of this.homes){
      if(t.owner!==1)continue
      const k=this.view.keepers.find(k=>k.town===t.town)
      if(k?.hp&&hits(h,h.dir,t,move,42))this.damage(k,t,power,h)
      const w=this.view.wings.find(w=>w.town===t.town)
      if(w?.hp&&!w.resting&&w.alt<65&&hits(h,h.dir,w,move,26))this.damage(w,w,power,h)
    }
  }
  private damage(p:Wing|Keeper,at:Vec,power:number,source:Vec){
    const damage='gear' in p&&p.gear==='skyforge'?Math.ceil(power*.58):power
    p.hp=Math.max(0,p.hp-damage)
    p.hit={...point(source),at:this.now}
    if(p.hp)return
    if('gear' in p){
      p.fell=this.now
      if(p.owner===1&&dist2(at,this.b.game.heroes[0])<430**2)this.b.earn(this.b.game.heroes[0],4,'beast')
      delete p.called
      delete p.fire
      this.release(p)
    }else{
      p.fallen=this.now
      p.next=this.now+600
      delete p.load
    }
    this.b.game.emit('cleave',0,at)
    this.j.sky.emit('slam',at,at,at,0,48,20,100)
  }
  private hostile(w:Wing,m:Mob){
    if(!m.hp||m.undead?.ally||m.militia||m.id===this.j.dragon.mother||m.id===this.f.horde?.view.mountain)return false
    // An independent stockade's original defenders can wake up when
    // the adventurer arrives. Their own roost should still protect them.
    return m.id<WILD_ID||Math.floor((m.id-WILD_ID)/5)!==this.f.towns[w.town].wild
  }
  private raid(h:Hearth,k:Keeper,w:Wing){
    if(this.now%42)return
    const b=this.b
    if(h.owner!==-1){
      const enemy=h.owner===0?1:0
      const u=b.game.army.closest(enemy,h,108)
      if(k.hp&&u)this.damage(k,h,46,u)
      let volleys=0
      if(w.hp)b.game.army.nearby(w,255,v=>{
        if(!w.hp||!v.hp||v.recovering||v.captive||volleys>=4)return
        const spec=TYPES[v.kind]
        if(spec.reach<141&&!spec.air||spec.attack==='heal'||dist2(w,v)>(spec.air?140:spec.reach)**2)return
        this.damage(w,w,spec.damage+10,v)
        volleys++
      },enemy)
    }
    if(h.owner!==1){
      const foe=b.creatures.find(m=>dist2(h,m)<97**2&&this.hostile(w,m))
      if(k.hp&&foe)this.damage(k,h,47,foe)
      if(!w.hp)return
      const hunter=b.creatures.find(m=>dist2(m,w)<112**2&&this.hostile(w,m)&&
        (m.kind==='drake'||m.kind==='saucer'||w.alt<65))
      if(hunter)this.damage(w,w,39,hunter)
    }
  }

  private target(w:Wing,p:Vec,range:number){
    const b=this.b
    if(w.owner!==-1){
      const enemy=w.owner===0?1:0
      const u=b.game.army.closest(enemy,p,range),hero=b.game.heroes[enemy]
      if(u)return u
      if(hero.hp&&!hero.back&&dist2(hero,p)<range**2)return hero
    }
    if(w.owner===1)return
    // Each rider breaks for the flank nearest their approach. A single
    // distant giant shouldn't draw every wing away from a surrounded king.
    let best=Infinity,target:Vec|undefined
    for(const m of b.creatures){
      if(dist2(p,m)>=range**2||!this.hostile(w,m))continue
      const score=dist2(p,m)+dist2(w,m)*.41
      if(score<best){target=m;best=score}
    }
    return target
  }
  private burst(h:Hearth,w:Wing,z:Vec & {radius:number}){
    const b=this.b
    const together=w.called!==undefined&&this.view.wings.some(a=>
      a!==w&&a.hp&&a.called!==undefined&&dist2(w,a)<540**2)
    const damage=(w.gear==='infernal'?142:82)*(together?2:1)
    if(w.owner!==-1){
      const enemy=w.owner===0?1:0
      b.game.army.nearby(z,z.radius,u=>{
        if(u.hp&&!u.captive&&!u.recovering)b.fight.hurt(u,damage,w,h.owner===0)
      },enemy)
      const hero=b.game.heroes[enemy]
      if(hero.hp&&!hero.back&&dist2(hero,z)<z.radius**2)b.game.hitHero(hero,w,damage,12,'special')
    }
    if(w.owner!==1){
      for(const m of b.creatures){
        if(dist2(m,z)>=z.radius**2||!this.hostile(w,m))continue
        if(w.owner===0)b.wild.damage(m,damage,0,true,true,undefined,false,true,w)
        else b.wild.clash(m,damage,w)
      }
      this.j.unliving.burn(z,z.radius)
    }
    b.game.emit('cleave',w.owner===1?1:0,z)
  }
  private fly(h:Hearth,k:Keeper,w:Wing,index:number){
    const now=this.now,hero=this.b.game.heroes[0]
    if(w.called!==undefined&&(w.owner!==0||!hero.hp||now-w.called>1140))delete w.called
    const called=w.called!==undefined
    const royal=h.owner===0&&this.j.heart.coronation?.kind===h.kind
    const center=called?hero:h
    const t=now*.013+index*2.4
    const shot=w.fire
    if(shot&&now-shot.at<87){
      const age=now-shot.at,dive=shot.dive
      if(dive){
        // Approach behind the first mark, skim the line, then fly through.
        approach(w,divePoint(shot,clamp((age-48)/12,-.55,2.6)),13)
      }else w.dir=facing(w,shot)
      w.alt=Math.max(47,w.alt-3)
      if(!shot.landed&&age>=(dive?diveTime(dive.hits):54)){
        const hit=dive?{...divePoint(shot,dive.hits++),radius:shot.radius}:shot
        this.burst(h,w,hit)
        shot.landed=!dive||dive.hits===3
        if(shot.landed){
          k.sorties++
          if(k.sorties===1)this.deed(h)
        }
      }
      return
    }
    if(!called&&now%6===0){
      this.ferry(w,h,royal)
      if(this.flights.has(h.town))return
    }
    // Look from the roost (or battle standard) and fight only after the
    // real patrol has reached it. The fire ring can be dodged.
    // A patrol can commit on the very tick the horn sounds.
    const dive=royal&&w.called!==undefined&&
      (!shot||shot.at<w.called||shot.at===w.called&&!shot.dive)
    if(now%12===0&&(dive||!shot||now-shot.at>=150)&&dist2(w,center)<550**2){
      const prey=this.target(w,center,royal?490:called?355:310)
      if(prey&&dist2(w,prey)<(royal?570:480)**2){
        w.resting=false
        w.fire={...point(prey),at:now,radius:w.gear==='infernal'?118:84}
        // One diving pass per horn, even when the wing had to finish a
        // normal attack at home before flying to the ruler's side.
        if(dive){
          const a=facing(w,prey)
          w.fire.dive={x:144*Math.cos(a),y:144*Math.sin(a),hits:0}
        }
        return
      }
    }
    const rest=!called&&!this.f.towns[h.town].danger&&(now-h.born+index*89)%909<344
    w.resting=false
    if(rest){
      const near=approach(w,h,9)
      w.alt+=clamp(perch-w.alt,-3,3)
      w.resting=near&&w.alt===perch
      return
    }
    const r=called?175:245
    const goal={x:clamp(center.x+Math.cos(t)*r,49,FIELD.width-49),
      y:clamp(center.y+Math.sin(t)*r*.63,49,FIELD.height-49)}
    approach(w,goal,called?21:10)
    w.alt+=clamp(112+Math.sin(t*2)*21-w.alt,-3,3)
  }
  advance(homes:Hearth[]){
    delete this.view.guest
    this.homes=homes
    const {wings,keepers}=this.view
    for(let i=wings.length-1;i>=0;i--){
      const w=wings[i]
      if(homes.some(h=>h.town===w.town))continue
      this.release(w)
      wings.splice(i,1)
      keepers.splice(i,1)
    }
    for(const [i,h] of homes.entries()){
      const w=wings.find(q=>q.town===h.town)??this.nest(h)
      const k=keepers.find(q=>q.town===h.town)!
      if(w.owner!==h.owner){
        this.release(w)
        delete w.called
        delete w.fire
        w.owner=h.owner
      }
      this.raid(h,k,w)
      if(this.now%6===0)this.raise(h,k,w)
      if(!w.hp)continue
      const flight=this.flights.get(w.town)
      if(flight)this.carry(h,k,w,flight)
      else if(!k.hp){
        delete w.called
        delete w.fire
        w.resting=false
        approach(w,pen(h),10)
        w.alt=Math.max(2,w.alt-3)
      }else this.fly(h,k,w,i)
    }
  }
}
