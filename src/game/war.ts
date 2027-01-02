import { hunt } from './hunt'
import { ambush } from './ambush'
import { breach } from './warband'
import { TYPES } from './content'
import { contain } from './map'
import { FIELD, clamp, dist2, facing } from './model'
import type { WildGuard } from './wilderness'

import type { Infantry } from './army'
import type { Basin } from './basin'
import type { FocusTarget } from './breach'
import { enemyKingdom } from './kingdomCombat'
import type { Mob } from './content'
import type { Fighter, Vec } from './model'

export type WarActor = Mob | Infantry
export type WarTarget = WarActor | Fighter
export type WarCue = Vec & {
  kind: `wolf${string}` | `raid${string}` | `orc${string}`
  tx: number
  ty: number
  at: number
  ticks: number
  source: number
  size: number
  ally: boolean
  pose?: 'lift' | 'cut' | 'follow' | 'sprint' | 'guard' | 'recoil'
}

export interface WarTurn {
  b: Basin
  now: number
  self: WarActor
  life: object
  wild: boolean
  place: number
  slot: number
  home: Vec
  pack: WarActor[]
  targets: WarTarget[]
  target?: WarTarget
  move(to: Vec, speed: number): void
  strike(v: WarTarget, damage: number): boolean
  shift(v: WarTarget, to: Vec): void
  fx(kind: WarCue['kind'], from: Vec, to: Vec, ticks: number, size?: number, pose?: WarCue['pose']): void
}

type Style = 'lair' | 'camp' | 'stockade'
const tactics = { lair: hunt, camp: ambush, stockade: breach }
const school = (u: Infantry): Style | undefined =>
  u.kind==='wolfRider' ? 'lair' : u.kind==='outrider' ? 'camp' : u.kind==='giant' ? 'stockade' : undefined

type Member = { place:number; slot:number; serial:number; style:Style; group:number; life:object }
const grounded = (v:WarTarget) => 'id' in v ? v.kind!=='saucer' && v.kind!=='drake' : !v.kind || !TYPES[v.kind].air

// The battlefield has two different movement systems. Each fighting style
// gets the same turn on both sides of conquest. Defenders keep their
// territory, soldiers still answer to their current company and banner.
export class War {
  readonly cues: WarCue[]=[]
  private members=new WeakMap<Infantry,Member>()
  private carried=new WeakMap<WarTarget,number>()
  private casting=new WeakMap<WarCue,WarActor>()
  private b:Basin
  constructor(b:Basin){this.b=b}

  advance(){
    const now=this.b.game.tick
    for(let i=this.cues.length-1;i>=0;i--){
      const c=this.cues[i]
      const caster=this.casting.get(c)
      const broken=caster && (this.held(caster) || ('id' in caster
        ? !this.b.wild.free(caster) : !caster.hp || caster.stun>0))
      if(broken || c.at+c.ticks<=now)this.cues.splice(i,1)
    }
  }

  // Real departures, including later volunteers, keep their home and
  // their file. Reusing an army slot must never inherit a dead unit's move.
  enlist(u:Infantry,place:number,slot:number) {
    const style=school(u)
    if(!style||u.side)return
    this.members.set(u,{style,place,slot:slot%4,serial:u.serial,group:u.group,life:{}})
  }

  private member(u:Infantry,style:Style){
    let m=this.members.get(u)
    if(!m || m.serial!==u.serial || m.style!==style){
      // Additional students trained in towns also know the style.
      this.enlist(u,-1,u.slot)
      m=this.members.get(u)!
    }
    if(m.group!==u.group){m.group=u.group;m.life={}}
    return m
  }

  private clear(self:WarActor, to:Vec){
    return 'id' in self ? !this.b.wild.sheltered(self,to) : !this.b.blocked(self,to,self.side)
  }

  held(v:WarTarget){
    return (this.carried.get(v)??-1)>=this.b.game.tick
  }

  private shift(v:WarTarget,to:Vec) {
    if(!v.hp || ('back' in v && (v.act==='dash'||v.invuln>0)) || 'id' in v && (v.divinity||v.hardware||v.citadel||v.undead?.role==='anchor'))return
    const k=36/Math.max(36,Math.sqrt(dist2(v,to)))
    const p={x:clamp(v.x+(to.x-v.x)*k,34,FIELD.width-34),y:clamp(v.y+(to.y-v.y)*k,34,FIELD.height-34)}
    if(this.b.wild.sheltered(v,p))return
    contain(p,this.b,'id' in v?-1:v.side)
    if(dist2(v,p)>38**2)return
    v.x=p.x;v.y=p.y
    if('formation' in v)v.vx=v.vy=0
    if(!('back' in v))this.carried.set(v,this.b.game.tick+1)
  }

  private hit(self:WarActor,v:WarTarget,damage:number) {
    if(!self.hp||!v.hp||!this.clear(self,v))return false
    const b=this.b
    self.dir=facing(self,v)
    if('id' in self)self.hit=.22
    else {
      self.swing=.24
      self.actionAt=b.game.tick
      damage*=b.arms.attack(self)
    }
    if('formation' in v){
      if(b.fight.hurt(v,damage,self)&&'formation' in self)self.merit++
    }else if('id' in v){
      if('formation' in self){
        if(b.wild.damage(v,damage,self.side,false,false,self))self.merit+=2
      }else if(v.undead||v.cityPatrol)b.wild.clash(v,damage,self)
      else return false
    }else{
      const result=b.game.hitHero(v,self,damage,3)
      if(result==='parry' && 'id' in self)b.wild.stagger(self)
      return result==='hit'
    }
    return true
  }

  private turn(style:Style,self:WarActor,member:{place:number;slot:number},life:object,home:Vec,
      pack:WarActor[],targets:WarTarget[],move:(to:Vec,speed:number)=>void,preferred?:FocusTarget) {
    const b=this.b,now=b.game.tick,wild='id' in self
    const source=wild?-2-self.id:self.slot
    let target:WarTarget|undefined,nearest=Infinity
    for(const v of targets){
      if(preferred===v){target=v;break}
      const d=dist2(v,self)
      if(d<nearest){target=v;nearest=d}
    }
    return tactics[style]({
      b,now,self,life,wild,home,pack,targets,target,move,
      place:member.place,slot:member.slot,
      shift:(v,to)=>this.shift(v,to),
      strike:(v,power)=>this.hit(self,v,power),
      fx:(kind,from,to,ticks,size=1,pose)=>{
        if(kind==='orcBrace'||kind==='orcBreak'||kind==='orcToss'){
          for(let i=this.cues.length-1;i>=0;i--){
            const c=this.cues[i]
            if(c.source===source && (c.kind==='orcRush'||c.kind==='orcLine'))this.cues.splice(i,1)
          }
        }
        if(this.cues.length>=96)return
        const cue={kind,x:from.x,y:from.y,tx:to.x,ty:to.y,source,at:now,ticks,size,pose,ally:!wild}
        if(kind==='orcLine'||kind==='orcDrum'||kind==='orcHook'||kind==='wolfCrouch')this.casting.set(cue,self)
        this.cues.push(cue)
      },
    })
  }

  defend(self:Mob,guard:WildGuard,home:Vec,reach:number,move:WarTurn['move']){
    const b=this.b
    const style=self.kind==='wolf'?'lair':self.kind==='raider'?'camp':'stockade'
    const targets:WarTarget[]=[]
    const consider=(v:WarTarget)=>{
      if(v.hp && grounded(v) && this.clear(self,v))targets.push(v)
    }
    for(const h of b.game.fighters)if(dist2(h,home)<=reach**2)consider(h)
    b.game.army.nearby(home,reach,consider)
    for(const m of b.creatures)if(m.undead && dist2(m,home)<reach**2)consider(m)
    if(style==='stockade')for(const m of b.cityGuards??[])if(m.cityPatrol&&dist2(m,home)<reach**2)consider(m)
    const pack=targets.length||style==='stockade' ? b.wild.militia(guard.place) : []
    return this.turn(style,self,guard,guard,home,pack,targets,(p,speed)=>{
      const k=Math.min(1,(reach+70)/Math.max(1,Math.sqrt(dist2(home,p))))
      move({x:home.x+(p.x-home.x)*k,y:home.y+(p.y-home.y)*k},speed)
    })
  }

  recruit(u:Infantry,anchor:Vec,march:boolean,leaving:boolean,radius:number,preferred?:FocusTarget){
    const style=school(u)
    if(!style)return false
    const b=this.b,m=this.member(u,style)
    if(leaving || (!march && dist2(u,anchor)>(radius+95)**2)){
      m.life={}
      return false
    }
    const home=march ? {x:u.x,y:u.y} : anchor
    const targets:WarTarget[]=[]
    const consider=(v:WarTarget)=>{
      // Leave demolition to the normal weapon strike. These special
      // maneuvers can only target a live body, never a section of wall.
      if(preferred && ('site' in preferred || 'home' in preferred))return
      if (!v.hp || dist2(v,home)>radius**2 || dist2(v,u)>340**2 || !grounded(v))return
      if(this.clear(u,v))targets.push(v)
    }
    consider(b.game.heroes[1])
    b.game.army.nearby(u,340,consider,1)
    const rival = enemyKingdom(b, u)
    if (rival !== undefined) {
      consider(b.game.captain(rival))
      b.game.army.nearby(u, 340, v => {
        if (v.captain === rival) consider(v)
      }, 0)
    }
    for(const mob of b.targets.at(u,340,b.creatures))consider(mob)
    const pack:WarActor[]=[]
    if(targets.length)b.game.army.nearby(u,370,v=>{
        if(v.kind===u.kind && v.group===u.group && v.captain===u.captain && !v.guard && !v.duty && this.member(v,style).place===m.place)pack.push(v)
    },0)
    if(!pack.includes(u))pack.push(u)
    return this.turn(style,u,m,m.life,home,pack,targets,(to,speed)=>{
      const point=b.navigation.roam(u,to)
      const dx=point.x-u.x,dy=point.y-u.y,d=Math.hypot(dx,dy)
      if(d<1)return
      const scale=Math.min(30,speed/d)*((u.slowedUntil??0)>b.game.tick?.82:1)
      u.dir=Math.atan2(dy,dx)
      u.vx=dx*scale;u.vy=dy*scale
      u.moving=true
    },preferred)
  }
}
