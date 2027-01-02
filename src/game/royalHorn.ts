import type { Basin } from './basin'
import { hostileCreatures, hostileGuard } from './cityWatch'
import { TYPES } from './content'
import { dist2, facing, type Vec } from './model'
import { maxHealth } from './vitals'
import type { WarTarget } from './war'

// An order draws on real nearby soldiers. It never recalls a squad,
// releases a captive or interrupts another special attack.
export function responders(b:Basin,kind:'orcHunter'|'healer'){
  const h=b.game.heroes[0],j=b.journey!
  return b.units(0).filter(u=>u.kind===kind&&u.hp&&!u.captive&&!u.duty&&!u.recovering&&
    u.stun<=0&&dist2(h,u)<=420**2&&!j.sky.held(u)&&!j.war.held(u)&&
    !b.fight.locked(u)&&!j.guilds.member(u)?.cast)
}

const point=({x,y}:Vec)=>({x,y})
const life=(p:WarTarget)=>'formation'in p?p.serial:'id'in p?p.id:p.life
const fraction=(p:WarTarget)=>p.hp/('id'in p?p.max:p.kind?TYPES[p.kind].hp:maxHealth(p))

export type PursuitView={
  at:number; until:number; mark?:Vec
  volleys:(Vec & {at:number;to:Vec})[]
}

// The first volley includes the ruler, even if no hunter could enlist.
// Once locked the mark follows a single life. A replacement in the same
// army slot never inherits the old target's sentence.
export class Pursuit {
  readonly view:PursuitView
  private quarry?:{body:WarTarget;life:number}
  private next=0
  private first=true
  private hunters=0
  private finished=false
  constructor(private b:Basin){
    const at=b.game.tick
    this.view={at,until:at+480,volleys:[]}
    this.seek()
    if(!this.quarry)this.report('waiting')
  }
  private report(state:'waiting'|'marked'|'slain'|'expired'){
    this.b.journey!.report({kind:'pursuit',state,hunters:this.hunters})
  }
  private hostile(p:WarTarget){
    if('back'in p)return !p.back
    if('formation'in p)return !p.captive
    const j=this.b.journey!,herd=this.b.frontier?.horde
    return !p.militia?.friendly&&!p.undead?.ally&&p.id!==j.dragon.mother&&
      !(p.citadel&&j.walking.ally)&&!(p.id===herd?.mountain&&herd.drum===undefined)
  }
  private archers(p:WarTarget){
    return responders(this.b,'orcHunter').filter(u=>dist2(u,p)<=500**2&&!this.b.fight.blocked(u,p,0))
  }
  private seek(){
    const b=this.b,h=b.game.heroes[0]
    let target:WarTarget|undefined,best=1
    for(const p of [b.game.heroes[1],...b.units(1),...hostileCreatures(b,0)]){
      if(!p.hp||dist2(h,p)>420**2||!this.hostile(p))continue
      const wounded=fraction(p)
      if(wounded>=best||b.fight.blocked(h,p,0))continue
      target=p
      best=wounded
    }
    if(!target)return
    this.quarry={body:target,life:life(target)}
    this.view.mark=point(target)
    this.view.until=b.game.tick+240
    this.next=b.game.tick+8
    this.hunters=this.archers(target).length
    this.report('marked')
  }
  private volley(p:WarTarget){
    const b=this.b,now=b.game.tick,h=b.game.heroes[0]
    const shooters:WarTarget[]=this.archers(p)
    if(this.first&&!b.fight.blocked(h,p,0))shooters.unshift(h)
    this.first=false
    for(const u of shooters){
      if(!p.hp)break
      this.view.volleys.push({...point(u),at:now,to:point(p)})
      const hunter='formation'in u?u:undefined
      if(hunter){
        hunter.dir=facing(hunter,p)
        hunter.swing=.24
        hunter.actionAt=now
      }
      const power=hunter?(fraction(p)<.5?42:28):54
      if('back'in p)b.game.hitHero(p,u,power,4,'projectile')
      else if('formation'in p){
        if(b.fight.hurt(p,power,u,!hunter)&&hunter)hunter.merit++
      }else if(b.wild.damage(p,power,0,false,!hunter,hunter,true,true,u)&&hunter)hunter.merit+=2
    }
    this.next=now+60
  }
  private end(result:'slain'|'expired'){
    this.finished=true
    this.view.until=this.b.game.tick
    this.report(result)
    return this.view.volleys.length>0
  }
  advance(){
    const now=this.b.game.tick,v=this.view,h=this.b.game.heroes[0]
    if(v.volleys.length)v.volleys=v.volleys.filter(a=>now-a.at<30)
    if(this.finished)return v.volleys.length>0
    if(now>=v.until||!h.hp||h.back||h.slot!==-1)return this.end('expired')
    if(!this.quarry){
      if(now%6===0)this.seek()
      return true
    }
    const p=this.quarry.body
    if(this.quarry.life!==life(p)||!this.hostile(p)||dist2(h,p)>500**2||
        'id'in p&&p.hp&&!this.b.creatures.includes(p)&&!hostileGuard(this.b,p,0))return this.end('expired')
    v.mark=point(p)
    if(p.hp&&now>=this.next)this.volley(p)
    return !!p.hp||this.end('slain')
  }
}
