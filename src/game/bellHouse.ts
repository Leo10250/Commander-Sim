import type {Infantry} from './army'
import {BANK,travelFactor} from './atlas'
import type {Basin} from './basin'
import {machine,TYPES} from './content'
import {obstaclesNear} from './landscape'
import {waypoint} from './map'
import {dist2,MID,type Fighter,type Vec} from './model'
import { maxHealth } from './vitals'
import type {Watch} from './patrol'

export type ReliefKind='foot'|'wolf'|'orchard'|'ember'
type Runner=Vec & {tx:number;ty:number;kind:ReliefKind;back?:boolean}
export type BellHouse=Vec & {
  bridge:number;stage:1|2|3;stores:number;families:number;sheltered:number;sales:number
  rescues:number;lit?:number;runner?:Runner;hostile?:boolean;trial?:boolean
  aid?:Vec & {at:number;kind:ReliefKind;healed:number;watch:boolean;fromFamilies:boolean;radius:number}
}
type Patient=Infantry|Fighter
type Errand={patient:Patient;life:number;watch?:Watch;used:boolean;fromFamilies:boolean}
const life=(u:Patient)=>'life' in u?u.life:u.serial
const max=(u:Patient)=>'life' in u?maxHealth(u):TYPES[u.kind].hp
const point=(p:Vec)=>({x:p.x,y:p.y})
const speed={foot:306,wolf:490,orchard:322,ember:386}
const room=3
export const bellDuration=300
export function bellReady(h:BellHouse,p:Vec,tick:number,broken:boolean,flies:boolean){
  return !h.hostile&&h.stores>0&&!h.runner&&(h.lit===undefined||tick-h.lit>=360)&&
    dist2(h,p)<560**2&&(!broken||flies||p.x>MID.x+28)
}

// Each house belongs to one crossing. Its provisions come from sales
// at the far end of the road, never from a clock or a market's rank.
export class BellHouses{
  readonly houses:BellHouse[]=[]
  private errands=new Map<BellHouse,Errand>()
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private house(bridge:number){
    const existing=this.houses.find(h=>h.bridge===bridge)
    if(existing)return existing
    const door={x:MID.x+BANK+262,y:bridge-50}
    for(const [dx,dy] of [[262,-50],[298,-43],[225,-65],[250,8],[195,-14]]){
      const p={x:MID.x+BANK+dx,y:bridge+dy}
      if(dx===262&&travelFactor(p)>1)continue
      if(!obstaclesNear(p,44).length){Object.assign(door,p);break}
    }
    this.b.constrain(door,0)
    const h:BellHouse={...door,bridge,stage:1,stores:0,families:0,sheltered:0,sales:0,rescues:0}
    this.houses.push(h)
    return h
  }
  delivery(y:number){
    const h=this.house(y)
    h.sales++
    h.stores=Math.min(room,h.stores+1)
    if(h.stage===1&&(h.sales>=2||h.families))h.stage=h.rescues?3:2
  }
  settle(y:number,count:number,sheltered:boolean){
    const h=this.house(y)
    h.families+=count
    if(sheltered)h.sheltered+=count
    if(h.sales&&h.stage===1)h.stage=h.rescues?3:2
  }
  private service(){
    const oath=this.j.heart.coronation?.kind
    return oath==='wolfRider'?'wolf':oath==='healer'?'orchard':oath==='fireDrake'?'ember':'foot'
  }
  private closed(h:BellHouse){
    return this.j.wealth.princes.markets.some(p=>p.y===h.bridge&&p.owner===1)
  }
  private broken(h:BellHouse){
    return this.j.walking.breaches.some(g=>g.y===h.bridge)
  }
  private depart(h:BellHouse,p:Patient,watch?:Watch){
    const g=this.b.game,owner='life' in p?g.ownerOf(p):p.captain??0
    const kind=this.b.realms?g.asCaptain(owner,()=>this.service()):this.service()
    if(kind!=='ember'&&(p.x<=MID.x+28&&this.broken(h)||this.b.navigation.separated(h,p,0)))return
    h.stores--
    h.lit=this.now
    h.runner={...point(h),kind,tx:p.x,ty:p.y}
    this.errands.set(h,{patient:p,life:life(p),watch,used:false,fromFamilies:h.sheltered>0})
  }
  // A horn calls one known house even before the watch is wounded.
  horn(){
    const u=this.hero
    if(!u.hp||u.back||u.slot!==-1||!this.j.founded)return
    const h=this.houses.filter(h=>bellReady(h,u,this.now,this.broken(h),this.service()==='ember')&&
      !this.closed(h)&&this.b.survey[0].live(h))
      .sort((a,c)=>dist2(a,u)-dist2(c,u))[0]
    if(h)this.depart(h,u)
  }
  private posted(h:BellHouse,w:Watch,u:Infantry){
    return this.j.patrol.onDuty(u,h.bridge)===w&&
      !!u.hp&&!u.away&&!u.captive&&!u.recovering&&!machine(u.kind)&&this.b.game.armyLeader(0,u).slot!==u.slot&&dist2(w,u)<560**2
  }
  private listen(h:BellHouse){
    if(!this.b.realms&&!this.j.founded||h.hostile||!h.stores||h.stage===1||h.lit!==undefined&&this.now-h.lit<360)return
    // The families remember the rescue. A critical wound brings them
    // out for either captain, even if both horns were spent elsewhere.
    if(h.sheltered){
      const wounded=this.b.game.fighters
        .filter(u=>!u.side&&u.hp&&!u.back&&!u.away&&u.slot===-1&&u.hp<=maxHealth(u)*.35&&dist2(h,u)<540**2&&
          (!this.b.realms||this.b.realms.founded(this.b.game.ownerOf(u))))
        .sort((a,c)=>a.hp-c.hp||dist2(h,a)-dist2(h,c))
      for(const u of wounded){
        this.depart(h,u)
        if(h.runner)return
      }
    }
    const w=this.j.patrol.view.watch
    if(!w||w.y!==h.bridge||w.ended!==undefined)return
    if(this.b.realms&&!this.b.realms.founded(w.owner??this.b.units(0)[w.captain].captain??0))return
    const patient=this.b.units(0).filter(p=>this.posted(h,w,p)&&p.hp<max(p)*.8)
      .sort((a,c)=>a.hp/max(a)-c.hp/max(c))[0]
    if(patient)this.depart(h,patient,w)
  }
  private move(r:Runner,to:Vec){
    const air=r.kind==='ember'
    const dest=air?to:this.b.navigation.walk(r,waypoint(r,to,this.b.freeze,this.j.walking.breaches),0,to)
    const d=Math.sqrt(dist2(dest,r)),step=Math.min(d,speed[r.kind]/10)
    if(!step)return
    const dx=(dest.x-r.x)/d,dy=(dest.y-r.y)/d
    // Substep so a fast rider still collides with walls and riverbanks.
    for(let left=step;left>0;left-=8){
      r.x+=dx*Math.min(8,left)
      r.y+=dy*Math.min(8,left)
      if(!air)this.b.constrain(r,0)
    }
  }
  private reaches(h:BellHouse,at:Vec,p:Vec,radius:number){
    if(dist2(p,at)>radius**2||this.b.blocked(at,p,0))return false
    return !this.broken(h)||(p.x-MID.x)*(at.x-MID.x)>0
  }
  // The light stays where the runner arrived. Holding ground inside
  // the circle buys time, riding away or pursuing a thief leaves it.
  protect(u:Patient,amount:number){
    if(u.side||amount<=0)return amount
    for(const h of this.houses){
      const a=h.aid
      if(a&&!h.hostile&&this.now-a.at<bellDuration&&this.reaches(h,a,u,a.radius))
        return Math.min(amount,Math.max(1,Math.round(amount*.3)))
    }
    return amount
  }
  private tend(h:BellHouse,r:Runner,e:Errand){
    const b=this.b,j=this.j,orchard=r.kind==='orchard',radius=orchard?248:155
    let healed=0,watchHelped=false
    const help=(p:Patient)=>{
      if(!this.reaches(h,r,p,radius))return
      const hp=Math.min(max(p)-p.hp,Math.ceil(max(p)*(orchard?1:.62)))
      if(hp<=0)return
      p.hp+=hp
      healed+=hp
      if(e.watch&&'group' in p&&j.patrol.onDuty(p,h.bridge)===e.watch)watchHelped=true
    }
    for(const hero of b.game.fighters)if(!hero.side&&hero.hp&&!hero.back&&!hero.away&&hero.slot===-1)help(hero)
    for(const u of b.units(0))if(u.hp&&!u.away&&!u.captive&&!u.recovering&&b.game.armyLeader(0,u).slot!==u.slot&&!machine(u.kind))help(u)
    e.used=true
    h.aid={...point(r),at:this.now,kind:r.kind,healed,watch:!!e.watch,fromFamilies:e.fromFamilies,radius}
    j.stand.emit('mend',e.patient,r,r,0,44,20,radius,0)
    if(healed){
      h.rescues++
      if(h.stage===2)h.stage=3
      if(e.watch&&watchHelped)j.patrol.answered(e.watch,e.fromFamilies)
    }
  }
  private run(h:BellHouse,r:Runner,e:Errand){
    const p=e.patient
    const valid=life(p)===e.life&&('life' in p?p.hp&&!p.back&&p.slot===-1&&dist2(h,p)<715**2:
      e.watch&&this.posted(h,e.watch,p))
    const cutOff=r.kind!=='ember'&&p.x<=MID.x+28&&this.broken(h)
    const overdue=h.lit!==undefined&&this.now-h.lit>420
    if(!valid||h.hostile||cutOff||overdue)r.back=true
    const to=r.back?h:p
    r.tx=to.x;r.ty=to.y
    this.move(r,to)
    if(r.back){
      if(dist2(r,h)>28**2)return
      // A recalled or lost patient leaves an unopened pack. Only
      // the runner's physical return puts it back on the shelf.
      if(!e.used)h.stores=Math.min(room,h.stores+1)
      this.errands.delete(h)
      delete h.runner
    }else if(this.reaches(h,r,p,51)){
      this.tend(h,r,e)
      r.back=true
    }
  }
  advance(){
    for(const h of this.houses){
      h.hostile=this.closed(h)
      if(h.runner)this.run(h,h.runner,this.errands.get(h)!)
      else this.listen(h)
    }
  }
}
