import type {Basin} from './basin'
import type {Mob} from './content'
import type {FrontierWagon} from './frontier'
import {dist2,facing,MID,type Vec} from './model'

type Pursuit={hunter:Mob;wagon:FrontierWagon;wind?:number;last?:number}

export function passingFamily(w:FrontierWagon,post:Vec){
  return w.kind==='refugees'&&!w.flight&&!w.escort&&!w.stopped&&w.lift===undefined&&w.load>1&&dist2(w,post)<550**2
}

// One member of a passing band can break away to attack a refugee wagon.
// The same chase runs whether the player posted a watch or left it undefended.
export class RoadRescue {
  private pursuit?:Pursuit
  constructor(private b:Basin){}
  private reachable(m:Mob,w:FrontierWagon){
    if(this.b.journey!.walking.breaches.some(p=>Math.abs(m.y-p.y)<250)&&
      (m.x-MID.x)*(w.x-MID.x)<=0)return false
    return !this.b.wild.sheltered(m,w)
  }
  prepare(y:number,men:Mob[],carts:FrontierWagon[]){
    const chase=this.pursuit
    if(chase){
      const {hunter,wagon}=chase
      if(hunter.hp&&men.includes(hunter)&&carts.includes(wagon)&&
        !wagon.escort?.lost&&!wagon.escort?.saved&&dist2(hunter,wagon)<510**2)return
      this.pursuit=undefined
    }
    if(!men.length)return
    const b=this.b,post={x:MID.x,y}
    for(const w of carts){
      if(!passingFamily(w,post))continue
      const m=men.find(m=>m.kind==='raider'&&b.wild.free(m)&&dist2(m,w)<390**2&&this.reachable(m,w))
      if(!m)continue
      this.pursuit={hunter:m,wagon:w}
      w.escort={road:true,originalLoad:w.load,leg:{x:w.x,y:w.y},at:b.game.tick,close:0,
        integrity:100,hit:-80,hunters:[m.id]}
      b.journey!.stand.emit('evacuate',w,w,w,0,70,20,95,0)
      return
    }
  }
  target(m:Mob){
    if(this.pursuit?.hunter===m)return this.pursuit.wagon
  }
  attack(m:Mob,w:FrontierWagon,move:(to:Vec,speed:number)=>void){
    const chase=this.pursuit,e=w.escort,b=this.b,now=b.game.tick,h=b.game.nearestHero(0,m)
    if(!chase||chase.hunter!==m||chase.wagon!==w||!e||e.saved||e.lost)return false
    // A stun, missed turn, blocked path or a defender cutting in breaks
    // the wind-up. A guard in reach draws the raider into normal combat.
    if(chase.last!==now-6)delete chase.wind
    chase.last=now
    if(!b.wild.free(m)||!this.reachable(m,w)){
      delete chase.wind
      return false
    }
    const blocks=(u:Vec)=>dist2(u,m)<150**2&&dist2(u,w)<118**2&&!b.blocked(u,m,0)
    if(h.hp&&!h.back&&blocks(h)||b.units(0).some(u=>u.hp&&!u.captive&&!u.recovering&&blocks(u))){
      delete chase.wind
      e.heldOff=true
      return false
    }
    if(dist2(m,w)>53**2){
      delete chase.wind
      move(w,234)
      return true
    }
    m.dir=facing(m,w)
    move(w,135)
    const cue={source:-2-m.id,x:m.x,y:m.y,tx:w.x,ty:w.y,at:now,size:1,ally:false}
    if(chase.wind===undefined){
      chase.wind=now
      b.journey!.war.cues.push({...cue,kind:'raidFlare',ticks:48})
    }else if(now-chase.wind>=48){
      delete chase.wind
      e.hit=now
      e.integrity=Math.max(0,e.integrity-50)
      b.journey!.war.cues.push({...cue,kind:'raidSlash',ticks:21})
    }
    return true
  }
}
