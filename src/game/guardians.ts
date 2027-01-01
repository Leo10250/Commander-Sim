import type { Infantry } from './army'
import { wingHit } from './aerie'
import type { Basin } from './basin'
import { machine, TYPES, type Mob, type Owner } from './content'
import type { FrontierTown } from './frontier'
import { contain, isWater } from './map'
import { FIELD, clamp, dist2, facing, type Fighter, type Vec } from './model'
import { healHero, maxHealth } from './vitals'
import { affected } from './skirmish'

type Person=Infantry|Mob
type Body=Person|Fighter
export const LEAF_BREAK=32
type Rescue={
  medic:Person; patient:Person; side:Owner; due:number; end?:Vec
  worker:number; life:number; group?:number
}
type Hedge=Vec & { at:number; dir:number; side:Owner; medic:Person; next:number; caught:WeakSet<Body> }
type Shot=Vec & { at:number; archer:Person; life:number; side:Owner }
const id=(u:Body)=>'id' in u?u.id:'life' in u?u.life:u.serial
const sideOf=(u:Body)=>'id' in u?u.militia?.friendly?0:-1:u.side
const point=(p:Vec,a:number,d:number)=>({
  x:clamp(p.x+Math.cos(a)*d,35,FIELD.width-35),
  y:clamp(p.y+Math.sin(a)*d,35,FIELD.height-35)
})
const max=(u:Person)=>'id' in u?u.max:TYPES[u.kind].hp

// An orchard's archers work behind a hedge. The healer who planted it can
// leave immediately to fetch a wounded soldier, even after being recruited.
export class Guardians {
  private runs=new Set<Rescue>()
  private busy=new Set<Person>()
  private rested=new WeakMap<Body,number>()
  private shelters=new WeakMap<Body,{until:number; life:number}>()
  private hedges:Hedge[]=[]
  private shots:Shot[]=[]
  private ready=new WeakMap<Person,number>()
  private blossom=new WeakMap<Person,number>()
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get stand(){return this.b.journey!.stand}

  // A leaf breaks on the first hit. Slot reuse never transfers protection.
  protect(u:Body,amount:number,source?:Vec){
    const shield=this.shelters.get(u)
    if(!shield || shield.life!==id(u) || this.now>=shield.until || amount<=0)return amount
    this.shelters.delete(u)
    this.stand.cancel(u,'shelter')
    this.stand.emit('deflect',u,u,source??point(u,u.dir,25),0,19,0,LEAF_BREAK,sideOf(u))
    return 0
  }

  cover(u:Infantry|Fighter){
    this.shelter(u,u.side)
  }
  canopy(c:Infantry,rank:Infantry[]){
    this.stand.emit('mend',c,c,c,0,44,22,238,0)
    for(const u of rank){
      if(u.kind==='healer'){this.rested.delete(u);this.blossom.delete(u)}
      if(u.hp<TYPES[u.kind].hp || u.kind==='healer')this.cover(u)
    }
    for(const h of this.b.game.fighters)if(!h.side && h.hp && dist2(h,c)<238**2)this.shelter(h,0)
  }
  private shelter(u:Body,s:Owner){
    this.shelters.set(u,{until:this.now+98,life:id(u)})
    this.stand.emit('shelter',u,u,u,0,98,12,23,s)
  }

  private free(u:Person){
    const b=this.b,j=b.journey!
    if(!u.hp || j.sky.held(u) || j.war.held(u) || b.fight.locked(u))return false
    if('id' in u)return u.militia?.friendly ? this.stand.friends.includes(u) : b.wild.free(u)
    return !u.duty && !u.recovering && b.game.army.chops[u.side]?.slot!==u.slot &&
      (!u.group || (b.realms?.teamFor(u) ?? b.teams[u.side]).squads[u.group-1]?.mission!=='return')
  }

  private hostiles(p:Vec,s:Owner,r:number,fn:(v:Body)=>void){
    const b=this.b,g=b.game
    for(const h of g.fighters)if(h.side!==s && h.hp && dist2(p,h)<=r*r)fn(h)
    g.army.nearby(p,r,u=>{if(u.hp && u.side!==s)fn(u)})
    for(const m of b.creatures){
      if(!m.hp || dist2(p,m)>r*r || (s===-1 && m.kind==='guard'))continue
      if(s===0 && b.frontier?.horde?.mountain===m.id && b.frontier.horde.drum===undefined)continue
      fn(m)
    }
  }

  private nearest(p:Vec,s:Owner,r:number){
    let target:Body|undefined,best=Infinity
    this.hostiles(p,s,r,v=>{
      const d=dist2(p,v)
      if(d<best){best=d;target=v}
    })
    return target
  }

  private hazard(s:Owner,p:Vec){
    return this.b.zones.some(z=>z.owner!==s && (z.kind==='fire'||z.kind==='slam'||z.kind==='spell'||z.kind==='shell') && affected(z,p,12))
  }

  private safe(medic:Person,u:Person,s:Owner){
    // A wall, a burning landing or another pack can turn "back" into a
    // worse place to be. Try both flanks before attempting a short pull.
    const b=this.b, danger:Body[]=[]
    this.hostiles(u,s,280,v=>danger.push(v))
    const home='id' in medic ? b.frontier!.towns[medic.militia!.town] : b.game.armyLeader(medic.side,medic)
    let best=-Infinity,end:Vec|undefined
    for(let i=0;i<12;i++){
      const a=Math.PI*i/6,p=point(u,a,128)
      if(dist2(u,p)<95**2 || isWater(p,b.freeze) || isWater(point(u,a,64),b.freeze) ||
        b.wild.sheltered(u,p) || this.hazard(s,p))continue
      let gap=220**2
      for(const v of danger)gap=Math.min(gap,dist2(p,v))
      const score=Math.sqrt(gap)-.28*Math.sqrt(dist2(home,p))
      if(score>best){end=p;best=score}
    }
    return end
  }

  private walk(u:Person,p:Vec,step:number){
    if(dist2(u,p)<1)return
    u.dir=facing(u,p)
    const to=point(u,u.dir,Math.min(step,Math.sqrt(dist2(u,p))))
    contain(to,this.b,sideOf(u))
    if(dist2(u,to)<= (step+3)**2)Object.assign(u,to)
  }

  // After learning the rescue drill, the company covers the retreat.
  // The escort wears leaves for one blow and archers fire back at the pursuer.
  private screen(m:Person,u:Person,s:Owner){
    const b=this.b
    if(s!==0 || !b.journey!.legion.knows(m,'root'))return
    this.shelter(m,s)
    const target=this.nearest(u,s,250)
    let leaves=3,bows=3
    b.game.army.nearby(u,148,v=>{
      if(v===m || v===u || !this.free(v) || this.busy.has(v) || v.stun>0 ||
         ('formation' in m && v.group!==m.group))return
      if(TYPES[v.kind].job==='line' && leaves>0){
        this.shelter(v,s)
        leaves--
      }else if(target && bows>0 && (v.kind==='archer'||v.kind==='fireBow'||v.kind==='rifle') &&
          !b.fight.blocked(v,target,s)){
        this.fire(v,target,s)
        bows--
      }
    },s)
  }

  private rescue(r:Rescue){
    const {medic:m,patient:u,side:s}=r
    if(!this.free(m)||!this.free(u)||id(u)!==r.life||id(m)!==r.worker || this.now>r.due ||
      ('formation' in m && (m.stun>0 || m.group!==r.group || m.kind!=='healer')) ||
      ('formation' in u && 'formation' in m && u.group!==r.group))return false
    if(!r.end){
      if(dist2(m,u)>23**2){this.walk(m,u,8.5);return true}
      r.end=this.safe(m,u,s)
      if(!r.end)return false
      r.due=this.now+70
      this.stand.emit('drag',m,m,r.end,0,52,8,18,s,u)
      this.screen(m,u,s)
      // First aid at pickup, the full treatment only after extraction.
      u.hp=Math.min(max(u),u.hp+9)
    }
    if(dist2(m,u)>58**2)return false
    const a=facing(u,r.end)
    this.walk(m,point(r.end,a,19),7.2)
    // Pull the patient in the healer's tracks, leaving room for the litter.
    if(dist2(m,u)>18**2)this.walk(u,m,5.9)
    if(dist2(r.end,u)>20**2)return true
    u.hp=Math.min(max(u),u.hp+Math.round(max(u)*.52))
    if('formation' in u){u.tendedAt=this.now;u.rotation=undefined}
    if('formation' in m){m.rescues++;m.merit++;m.actionAt=this.now;m.wait=1}
    this.b.journey!.legion.feat(m,'rescue')
    this.stand.emit('mend',m,u,u,0,28,16,57,s)
    return false
  }

  private triage(m:Person,town?:FrontierTown){
    if(this.busy.has(m) || !this.free(m))return
    const b=this.b,now=this.now,s=sideOf(m)
    const threat=this.nearest(m,s,158)
    if(threat && now>=(this.blossom.get(m)??0))this.plant(m,m,threat,s)
    if((this.rested.get(m)??0)>now)return
    let best=0,patient:Person|undefined
    const consider=(u:Person)=>{
      if(!u.hp || m===u || this.busy.has(u) || !this.free(u) || (this.rested.get(u)??0)>now)return
      if('formation' in u && (TYPES[u.kind].major || machine(u.kind) || TYPES[u.kind].air ||
          ('formation' in m && u.group!==m.group)))return
      const ratio=u.hp/max(u),d=dist2(m,u)
      if(ratio>.82 || d>190**2)return
      const danger=this.hazard(s,u)
      if((!danger && ratio>.55) || b.wild.sheltered(m,u))return
      if(!danger && !this.nearest(u,s,175))return
      const score=1-ratio+(danger?1:0)-d/190**2*.2
      if(score>best){best=score;patient=u}
    }
    if(town)for(const other of this.stand.guards(town.id))consider(other)
    if(s!==-1)b.game.army.nearby(m,190,consider,s)
    if(!patient){
      if(town && s===0){
        const h=b.game.nearestHero(0,m)
        if(h.hp && h.hp<maxHealth(h)*.7 && dist2(m,h)<155**2 && (this.rested.get(h)??0)<=now){
          this.shelter(h,s)
          healHero(h,54)
          this.stand.emit('mend',m,h,h,0,28,16,57,s)
          this.rested.set(h,now+360)
        }
      }
      return
    }
    const u=patient
    this.busy.add(m);this.busy.add(u)
    this.rested.set(m,now+305);this.rested.set(u,now+240)
    this.shelter(u,s)
    const foe=this.nearest(u,s,175)
    if(foe)this.plant(m,u,foe,s)
    this.runs.add({medic:m,patient:u,side:s,due:now+78,worker:id(m),life:id(u),group:'formation' in m?m.group:undefined})
  }

  private plant(m:Person,p:Vec,target:Body,s:Owner){
    if((this.blossom.get(m)??0)>this.now)return
    const dir=facing(p,target),center=point(p,dir,Math.min(53,Math.sqrt(dist2(p,target))*.55))
    if(isWater(center,this.b.freeze) || this.hedges.some(h=>h.side===s && dist2(h,center)<112**2))return
    this.blossom.set(m,this.now+420)
    this.hedges.push({...center,dir,side:s,at:this.now,medic:m,next:this.now+14,caught:new WeakSet()})
    this.stand.emit('thorns',m,point(center,dir-Math.PI/2,76),point(center,dir+Math.PI/2,76),14,166,16,14,s)
  }

  private harm(actor:Person,target:Body,power:number){
    const b=this.b
    if('id' in target){
      if('id' in actor){
        if(target.kind==='drake' && !target.undead && target.id!==b.journey!.dragon.mother)
          power=wingHit(b,target,power,false,false)
        b.wild.clash(target,power,actor)
      }
      else b.wild.damage(target,power,actor.side,false,false,actor)
    }else if('formation' in target)b.fight.hurt(target,power,actor)
    else b.game.hitHero(target,actor,power,3,'projectile')
  }

  private fire(m:Person,target:Body,s:Owner){
    const a=facing(m,target)
    m.dir=a
    if('id' in m)m.hit=.22
    else {m.actionAt=this.now;m.swing=.23;m.wait=1}
    this.shots.push({x:target.x,y:target.y,at:this.now,archer:m,life:id(m),side:s})
    this.stand.emit('thornshot',m,m,target,10,16,8,22,s)
  }

  private wall(h:Hedge){
    if(this.now-h.at>=180)return false
    if(this.now-h.at<14)return true
    const b=this.b, j=b.journey!, s=h.side
    const dx=Math.cos(h.dir),dy=Math.sin(h.dir)
    let broken=false
    this.hostiles(h,s,84,u=>{
      if(broken || j.sky.held(u)||j.war.held(u))return
      if('id' in u ? u.kind==='drake'||u.kind==='saucer' : u.kind && TYPES[u.kind].air)return
      if('act' in u && (u.act==='dash' || !u.side && j.dragon.mounted))return
      const x=u.x-h.x,y=u.y-h.y,depth=dx*x+dy*y
      if(Math.abs(depth)>16 || Math.abs(x*dy-y*dx)>76)return
      // An ordinary attacker has to go round the ends. Giant bodies tear
      // straight through the brambles, paying in blood to clear the lane.
      broken=u.kind==='giant' || u.kind==='colossus' || u.kind==='frostColossus' || u.kind==='behemoth'
      if(broken){
        const impact={x:u.x-dx*depth,y:u.y-dy*depth}
        this.stand.emit('deflect',h.medic,impact,point(impact,h.dir,25),0,19,0,LEAF_BREAK,s)
      }
      if(!h.caught.has(u)){
        h.caught.add(u)
        this.harm(h.medic,u,broken?36:13)
      }
      if(broken || !u.hp)return
      const push=(depth<0?-16:16)-depth
      const p={x:u.x+dx*push,y:u.y+dy*push}
      contain(p,b,'id' in u?-1:u.side)
      if(dist2(u,p)<=18**2)Object.assign(u,p)
      if('formation' in u)u.slowedUntil=this.now+28
    })
    if(broken){this.stand.cancel(h.medic,'thorns');return false}
    if(s!==-1 && this.now>=h.next){
      h.next=this.now+76
      const target=this.nearest(h,s,196)
      if(target){
        let bows=0
        b.game.army.nearby(h,144,v=>{
          if((v.kind!=='archer' && v.kind!=='fireBow' && v.kind!=='rifle') ||
            !this.free(v)||this.busy.has(v)||v.stun>0||bows>=3 ||
            (v.x-h.x)*dx+(v.y-h.y)*dy>4 || b.fight.blocked(v,target,s))return
          this.fire(v,target,s)
          bows++
        },s)
      }
    }
    return true
  }

  advance(){
    for(const r of this.runs)if(!this.rescue(r)){
      this.runs.delete(r)
      this.busy.delete(r.medic);this.busy.delete(r.patient)
      this.stand.cancel(r.medic,'drag')
    }
    for(let i=this.hedges.length-1;i>=0;i--)if(!this.wall(this.hedges[i]))this.hedges.splice(i,1)
    for(let i=this.shots.length-1;i>=0;i--){
      const a=this.shots[i]
      if(this.now<a.at+26)continue
      this.shots.splice(i,1)
      if(id(a.archer)!==a.life)continue
      const hit=this.nearest(a,a.side,22)
      if(hit){
        const amount='id' in hit?37:'act' in hit?26:15
        const bow=a.archer
        const bonus='id' in bow?1:this.b.arms.attack(bow)*(bow.kind==='rifle'?1.65:1)
        this.harm(bow,hit,Math.round(amount*bonus))
        if('formation' in bow && bow.kind==='fireBow')this.b.fight.warn('fire',bow.side,bow,a,31,1.2,5)
      }
    }
    if(this.now%6===0)for(const s of [0,1] as const)for(const u of this.b.units(s))
      if(u.hp && u.kind==='healer' && u.stun<=0 && !u.guard)this.triage(u)
  }

  held(u:Person){return this.busy.has(u)}

  move(u:Infantry){
    if(!this.busy.has(u))return false
    u.moving=true
    return true
  }

  defend(m:Mob,t:FrontierTown,slot:number){
    if(!this.free(m)||this.busy.has(m))return true
    if(slot<2 && this.now%6===0)this.triage(m,t)
    if(this.busy.has(m))return true
    const s=sideOf(m),target=this.nearest(t,s,358)
    if(!target){
      this.walk(m,point(t,slot*Math.PI/3,85),2.3)
      return true
    }
    const a=facing(t,target),bow=slot>=2 && slot<=4
    const range=bow?305:slot===5?51:38
    const line=point(t,a,slot===5?Math.min(155,Math.sqrt(dist2(t,target))):bow?40:74)
    const flank=slot<2?(slot?42:-42):bow?(slot-3)*57:0
    this.walk(m,point(line,a+Math.PI/2,flank),3.3)
    m.dir=facing(m,target)
    if(dist2(m,target)<=range**2 && this.now>=(this.ready.get(m)??0) && !this.b.wild.sheltered(m,target)){
      this.ready.set(m,this.now+(bow?95:68))
      if(bow)this.fire(m,target,s)
      else {m.hit=.19;this.harm(m,target,slot===5?17:9)}
    }
    return true
  }
}
