import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES, type Mob } from './content'
import type { SkyCue } from './dragonFlight'
import { isWater } from './map'
import { clamp, dist2, facing, FIELD, type Fighter, type Vec } from './model'
import { maxHealth, maxStamina } from './vitals'
import { affected } from './skirmish'
import type { WildheartView } from './wildheart'

type Prey = Mob | Infantry
type Target = Prey | Fighter
type Action =
  | { kind:'strafe'; cue:SkyCue; hit:Set<object> }
  | { kind:'fetch'; prey:Prey; serial?:number; until:number; cue?:SkyCue }
  | { kind:'rescue'; life:number; until:number; cue?:SkyCue }

const point=(v:Vec,angle:number,d:number)=>({
  x:clamp(v.x+d*Math.cos(angle),40,FIELD.width-40),
  y:clamp(v.y+d*Math.sin(angle),40,FIELD.height-40),
})
const progress=(c:SkyCue,now:number)=>{
  const t=clamp((now-c.at-c.wind)/c.live,0,1)
  return {x:c.x+(c.tx-c.x)*t,y:c.y+(c.ty-c.y)*t}
}
const liftable=(v:Target):v is Prey=>{
  if('act' in v)return false
  if('id' in v)return !v.divinity && !v.hardware && !v.citadel && v.undead?.role!=='anchor' && ['invader','raider','wolf','zombie','guard'].includes(v.kind)
  return !machine(v.kind) && !TYPES[v.kind].air && !TYPES[v.kind].major &&
    !['giant','frostColossus','beast','behemoth'].includes(v.kind)
}

// One dragon, one childhood. The way the player travels and fights
// determines which of Ember's instincts becomes strongest at first molt.
export class Ember {
  private guardian=0
  private tempest=0
  private ready=0
  private savedUntil=0
  private last=0
  private idle=0
  private pass=0
  private action?:Action
  constructor(private b:Basin, private v:WildheartView) {}

  private get now(){return this.b.game.tick}
  private get wing(){return this.v.ally!}
  private get hero(){return this.b.game.heroes[0]}
  private get sky(){return this.b.journey!.sky}
  private get small(){return !this.grown && this.v.growth<.42}
  private get grown(){return this.v.stage==='grown'}

  private fly(to:Vec,speed:number) {
    const w=this.wing,d=Math.sqrt(dist2(w,to))
    if(d<1)return
    w.dir=facing(w,to)
    Object.assign(w,point(w,w.dir,Math.min(d,speed)))
  }

  private grow(amount:number) {
    const {v,wing:w}=this
    if(this.grown)return
    v.growth=Math.min(1,v.growth+amount)
    if(!this.small && !v.temper){
      v.temper=this.guardian>this.tempest && this.guardian>0?'guardian':this.tempest>0?'tempest':'hunter'
      this.sky.emit('molt',w,w,w,0,50,20,78)
    }
    if(v.growth>=1){
      v.stage='grown'
      v.changed=this.now
      this.sky.emit('molt',w,w,w,0,66,28,132)
      this.b.game.signal(w,'grown')
    }
  }

  private escort(stride:number) {
    const {hero:h,wing:w,now}=this
    if(!this.small){
      if(stride>1)this.idle=now
      const roost=this.grown&&now-this.idle>98&&this.b.journey?.civilization?.dragons
      const perch=roost&&roost.landing(h)
      if(perch){
        this.fly(perch,11)
        if(dist2(perch,w)<2){
          roost.view.guest=perch
          w.dir=facing(w,h)
        }
        return
      }
      const a=now/104
      this.fly({x:h.x+144*Math.cos(a),y:h.y-68+61*Math.sin(a)},dist2(h,w)>265**2?24:12)
      return
    }
    // Little feet fall behind, then scamper to catch their rider. When
    // the rider rests the hatchling comes round to face them.
    if(stride>1){
      this.idle=now
      const d=Math.sqrt(dist2(w,h))
      if(d>46)this.fly(h,d>102?16:5)
    } else {
      const side=h.x>w.x?1:-1
      this.fly({x:h.x-side*49,y:h.y-11},9)
      w.dir=facing(w,h)
      if(now-this.idle>=215){
        this.idle=now
        this.sky.emit('spark',w,w,h,0,16,15,19)
      }
    }
  }

  private enemies(reach:number,threats=false) {
    const {b,hero:h}=this, list:Target[]=[]
    const add=(v:Target)=>{
      if(v.hp && dist2(v,h)<reach**2 && !b.blocked(h,v,0))list.push(v)
    }
    // Ember won't attack its own mother, but can still carry you away from her.
    for(const m of b.creatures)if(threats || m.id!==this.v.mother)add(m)
    b.game.army.nearby(h,reach,add,1)
    add(b.game.heroes[1])
    if (b.game.kingdoms==='war' && b.game.partner) {
      add(b.game.partner)
      b.game.army.nearby(h,reach,u=>{ if ((u.captain??0)!==b.game.seatId) add(u) },0)
    }
    return list
  }

  private canFetch(target:Target):target is Prey {
    return liftable(target) && !this.b.fight.locked(target) && !this.b.journey!.war.held(target) && !this.sky.held(target)
  }

  private fight(list:Target[]) {
    const {v,hero:h,wing:w,now}=this
    const nearby=list.sort((a,b)=>dist2(a,h)-dist2(b,h))
    const target=nearby[0]
    if(this.small){
      // Real skirmishes and keeping wounded friends safe leave an imprint.
      if(h.hp<maxHealth(h)*.6 || this.b.frontier?.towns.some(t=>t.owner===0 && (!this.b.realms || this.b.realms.held(t)) && dist2(t,h)<280**2))this.guardian++
      else if(list.length>=3)this.tempest++
      w.dir=facing(w,target)
      v.breath={x:target.x,y:target.y,radius:71,at:now}
      this.sky.burn(w,target,71,75,true,new Set())
      this.ready=now+(h.buff>0?72:112)
      this.grow(.085)
      return
    }

    // Hunters open with a talon run. Tempests favor broad passes.
    const grab=v.temper==='hunter'?this.pass%2===0:v.temper==='tempest'?this.pass%3===2:this.pass%2===1
    this.pass++
    if(grab){
      const prey=nearby.find((u):u is Prey=>this.canFetch(u))
      if(prey){
        this.action={kind:'fetch',prey,serial:'serial' in prey?prey.serial:undefined,until:now+50}
        return
      }
    }
    // Draw the pass through a second enemy when a formation presents
    // itself. Once committed the fire runs along that line, even on a miss.
    const second=nearby.find(u=>dist2(target,u)>82**2 && dist2(target,u)<255**2)
    const a=second?facing(target,second):facing(w,target)
    const from=point(target,a,-92),to=point(target,a,second?Math.sqrt(dist2(target,second))+84:172)
    const radius=(this.grown?77:55)+(v.temper==='tempest'?21:0)
    const cue=this.sky.emit('strafe',w,from,to,24,44,60,radius)
    this.action={kind:'strafe',cue,hit:new Set()}
  }

  private hunt(a:Exclude<Action,{kind:'rescue'}>) {
    const {now,wing:w,sky,v}=this
    if(a.kind==='strafe'){
      const {cue:c,hit}=a
      if(now<c.at+c.wind){
        this.fly(c,Math.sqrt(dist2(w,c))*2/(c.at+c.wind-now))
        return
      }
      w.dir=facing(c,{x:c.tx,y:c.ty})
      Object.assign(w,progress(c,now))
      sky.burn(w,w,c.radius,this.grown?166:105,true,hit)
      // Leave three burning footprints with gaps for a counterattack.
      // Don't ignite the ground beneath Ember's own mother.
      if(v.temper==='tempest' && (now-c.at-c.wind)%16===6 &&
          !this.b.creatures.some(m=>m.id===v.mother && dist2(m,w)<135**2))
        this.b.fight.warn('fire',0,w,w,36,1.1,6)
      if(now<c.at+c.wind+c.live)return
      if(hit.size)this.grow(.12)
    } else {
      const {prey:p,cue:c}=a
      if(!p.hp || ('serial' in p && p.serial!==a.serial) || (!c && (now>a.until || !this.canFetch(p)))){
        if(c)sky.cancel(w,'snatch')
        this.action=undefined
        this.ready=now+12
        return
      }
      if(!c){
        this.fly(p,20)
        if(dist2(p,w)>18**2)return
        // Drop the front rank on its own reinforcements.
        const mark=this.enemies(430).find(u=>dist2(u,p)>80**2 && dist2(u,p)<218**2)
        const end=mark??point(p,facing(this.hero,p),139)
        w.dir=facing(p,end)
        a.cue=sky.emit('snatch',w,p,end,0,38,10,36,p)
        return
      }
      sky.carry(p,progress(c,now))
      w.x=p.x;w.y=p.y
      if(now<c.at+c.live)return
      sky.emit('slam',w,w,w,0,16,22,76)
      sky.burn(w,w,76,(this.grown?179:111)+(v.temper==='hunter'?55:0),true,new Set())
      this.grow(.12)
    }
    this.action=undefined
    this.ready=now+(this.hero.buff>0?20:48)
  }

  private danger(p:Vec) {
    return this.b.zones.some(z=>z.owner!==0 && z.kind!=='ward' && (z.kind==='fire' ||
      (z.total>.4 && z.left<.46)) && affected(z,p))
  }

  // Choose a clear landing on this bank, favoring open ground away
  // from the danger over any fixed retreat direction.
  private refuge(enemies:Target[]) {
    const {hero:h,b}=this
    let best:Vec=h,safety=0
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, p=point(h,a,188)
      if(dist2(h,p)<96**2 || b.wild.sheltered(h,p) || isWater(p,b.freeze) || isWater(point(h,a,94),b.freeze) || this.danger(p))continue
      let near=Infinity
      for(const u of enemies)near=Math.min(near,dist2(p,u))
      if(near>safety){best=p;safety=near}
    }
    return best
  }

  private rescue(a:Extract<Action,{kind:'rescue'}>) {
    const {hero:h,wing:w,sky,now}=this
    if(!h.hp || h.life!==a.life || (!a.cue && (now>a.until || h.act==='dash'))){
      this.action=undefined
      sky.cancel(w,'rescue')
      return
    }
    h.invuln=Math.max(h.invuln,.15)
    if(!a.cue){
      this.fly(h,32)
      if(dist2(w,h)>28**2)return
      const threats=this.enemies(395,true),end=this.refuge(threats)
      w.dir=facing(h,end)
      a.cue=sky.emit('rescue',w,h,end,0,34,13,32,h)
      sky.emit('gust',w,h,end,0,20,16,110)
      if(this.v.temper==='guardian'){
        for(const u of threats)if(liftable(u) && dist2(u,h)<110**2)sky.carry(u,point(u,facing(h,u),34))
        sky.burn(w,h,120,97,true,new Set())
      }
    }
    sky.carry(h,progress(a.cue,now))
    w.x=h.x;w.y=h.y
    if(now<a.cue.at+a.cue.live)return
    h.invuln=Math.max(h.invuln,this.v.temper==='guardian'?1.55:.85)
    h.stamina=maxStamina(h)
    this.action=undefined
    this.ready=now+12
  }

  advance(stride:number) {
    const {v,hero:h,wing:w,now}=this
    if(!h.hp || h.back || (this.last && now-this.last>4)){
      // Riding or losing the hero abandons the previous attack.
      if(this.action)this.sky.cancel(w,this.action.kind==='fetch'?'snatch':this.action.kind)
      this.action=undefined
      delete v.breath
    }
    this.last=now
    if(v.breath && now-v.breath.at>=30)delete v.breath
    if(!h.hp || h.back)return
    this.grow(stride/6900)
    if(!this.small && now>=this.savedUntil && h.hp<=maxHealth(h)*.25 && h.slot<0 &&
        h.invuln<=.04 && h.act!=='dash' && (this.enemies(140,true).length || this.danger(h))){
      this.sky.cancel(w)
      delete v.breath
      this.savedUntil=now+(v.temper==='guardian'?1320:2400)
      this.action={kind:'rescue',life:h.life,until:now+32}
    }
    if(this.action?.kind==='rescue')return this.rescue(this.action)
    if(this.action)return this.hunt(this.action)
    if(v.breath)return
    if(now>=this.ready && dist2(h,w)<370**2){
      const targets=this.enemies(this.small?235:this.grown?365:295)
      if(targets.length)return this.fight(targets)
      this.ready=now+8
    }
    this.escort(stride)
  }
}
