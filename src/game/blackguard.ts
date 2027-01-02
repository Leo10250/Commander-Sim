import type { Dead, Grave, Rite, RiteCue } from './afterlife'
import type { Basin } from './basin'
import { captainFocus, flagDefenses, nearestDefense, openBreach, type FocusTarget as Target } from './breach'
import { isTraveller } from './contact'
import { pursuit } from './fieldCommand'
import { TYPES, ranged, type Structure } from './content'
import { enemyKingdom, kingdomOf, rivalBuilding } from './kingdomCombat'
import { cityHostiles, hostileGuard } from './cityWatch'
import { buildingRadius, contain, fortification, waypoint } from './map'
import { CAMPS, CAMP_RADIUS, FIELD, SIEGE_RADIUS, clamp, dist2, facing, type Order, type Vec } from './model'
import { contact, edgeOf, intersects, solid, MAX_HALF_SPAN } from './rampart'
import { watchRadius } from './townDefense'
import { summonSpeed } from './troopMovement'
import type { Unliving } from './unliving'
import type { WarTarget } from './war'
import type { Traveller } from './frontier'
import { segment } from './weapons'

type Opponent=WarTarget|Traveller
export type Escort={focus?:Target; gap?:Structure; defenses?:Target[]}
type Cast={
  cue:RiteCue; power:number; hp:number; target?:Target; grave?:Grave
  campReach?:number; truce?:true
  hit?:Set<Opponent>; standard?:Dead
}
type Mind={
  ready:number; next:number; scan:number; beat:number
  target?:Opponent; cast?:Cast; rush?:number; rebuild?:Dead; weaving?:Dead
}

const point=(p:Vec,dir:number,d:number)=>({x:p.x+Math.cos(dir)*d,y:p.y+Math.sin(dir)*d})
const spot=(t:Target,m:Dead)=>'site' in t?contact(t,m):t
const awake=(m:Dead)=>m.hp>0 && !m.undead.shattered
const ranker=(m:Dead)=>m.undead.role==='ghoul'||m.undead.role==='revenant'
// A caller can just reach the landing of the first pass. Lure the skull
// farther from the procession to deny it a return.
const tether=450

// The two armies share their tactics. Changing allegiance changes who can
// be hurt, and which side gets credit, without replacing a captain's drill.
export class Blackguard {
  private minds=new WeakMap<Dead,Mind>()
  constructor(private b:Basin,private u:Unliving){}
  private get now(){return this.b.game.tick}
  private kin(m:Dead){
    if(!m.undead.ally)return this.u.hostiles
    return this.b.realms?this.u.view.allies.filter(v=>v.undead.captain===m.undead.captain):this.u.view.allies
  }
  private mind(m:Dead){
    let state=this.minds.get(m)
    if(!state){
      state={ready:0,next:0,scan:0,beat:0}
      this.minds.set(m,state)
    }
    return state
  }

  // A ghoul can have its hand on a specific soldier between the wind-up
  // and the hit. Clear that reference as well as the next search target.
  ceasefire(){
    for(const m of this.u.view.allies){
      const state=this.minds.get(m)
      if(!state)continue
      const former=m.undead.captain===1?0:1
      if(kingdomOf(this.b,state.target)===former)delete state.target
      if(kingdomOf(this.b,state.cast?.target)===former)this.interrupt(m)
      else if(state.cast)state.cast.truce=true
    }
  }

  interrupt(m:Dead){
    const mind=this.mind(m), c=mind.cast
    if(c){
      const list=this.u.view.cues,i=list.indexOf(c.cue)
      if(i>=0)list.splice(i,1)
      if(c.grave&&c.cue.kind==='raise')this.u.emit('sever',m,c.grave,0,24,31,m.undead.ally)
      delete mind.cast
      delete m.undead.cast
    }
    if(mind.weaving){
      delete this.mind(mind.weaving).rebuild
      delete mind.weaving
    }
    mind.ready=Math.max(mind.ready,this.now+42)
    m.undead.moving=false
  }

  // Leave a destructible rib cage in the field. Finishing it or killing
  // the actual summoner during the weave prevents the second flight.
  fatal(m:Dead){
    this.interrupt(m)
    const d=m.undead
    if(d.role!=='dragon')return false
    if(d.shattered){
      const caster=this.mind(m).rebuild
      if(caster)this.interrupt(caster)
      return false
    }
    if(d.ally&&!this.b.game.asCaptain(d.captain??0,()=>this.u.vacancies()))return false
    let caller:Dead|undefined, gap=tether**2
    for(const v of this.kin(m)){
      if(v.undead.role!=='caller'||!awake(v)||dist2(v,m)>=gap||this.mind(v).weaving||
          !v.undead.ally&&!this.b.wild.free(v))continue
      caller=v
      gap=dist2(v,m)
    }
    if(!caller)return false
    this.interrupt(caller)
    const s=this.mind(caller)
    s.weaving=m
    this.mind(m).rebuild=caller
    m.hp=Math.ceil(m.max*.23)
    d.shattered=this.now+168
    this.u.emit('fall',m,m,0,33,73,d.ally)
    this.start(caller,s,'build',m,168,20,58,0,45)
    return true
  }

  escort(post?:Vec):Escort{
    const b=this.b,h=b.game.heroes[0]
    if(post)return {defenses:flagDefenses(b,post,true)?.defenses}
    return {focus:captainFocus(b,h),gap:openBreach(b,h),defenses:h.hp?flagDefenses(b,h)?.defenses:undefined}
  }

  private walk(m:Dead,to:Vec,speed:number,station?:Vec,bypass=false){
    const air=m.undead.role==='dragon'
    const nav=this.b.navigation
    // Share the long road, then steer to the individual slot. A tree
    // blocking the last few steps must not redirect every rank to the hero.
    const marching=station&&dist2(m,station)>345**2
    const p=air?to:marching||bypass||m.undead.ally&&nav.cuts(m,to,0)?
      nav.walk(m,waypoint(m,to,this.b.freeze,this.b.journey?.walking?.breaches),0,station,bypass):nav.roam(m,to)
    const distance=Math.sqrt(dist2(m,p))
    if(distance<=2)return
    m.dir=facing(m,p)
    const n=Math.min(1,speed/30/distance)
    m.x=clamp(m.x+(p.x-m.x)*n,30,FIELD.width-30)
    m.y=clamp(m.y+(p.y-m.y)*n,30,FIELD.height-30)
    if(!air)contain(m,this.b,m.undead.ally?0:-1)
    m.undead.moving=true
  }

  private enemies(m:Dead,p:Vec,r:number,visit:(v:Opponent,d:number)=>void,cast?:Cast){
    const b=this.b,j=b.journey!,ally=m.undead.ally,horde=b.frontier?.horde
    const rival=ally&&!cast?.truce?enemyKingdom(b,m):undefined
    for(const h of b.game.fighters)if(h.hp>0&&!h.back&&(!ally||h.side||rival!==undefined&&b.game.ownerOf(h)===rival)&&dist2(h,p)<=r*r)visit(h,dist2(h,p))
    b.game.army.nearby(p,r,visit,ally?1:undefined)
    if(rival!==undefined){
      b.game.army.nearby(p,r,(u,d)=>{if(u.captain===rival)visit(u,d)},0)
      for(const v of this.u.enemiesOf(m.undead.captain??0))if(dist2(v,p)<=r*r)visit(v,dist2(v,p))
      for(const v of b.frontier?.view.folk??[])if(v.hp&&v.posted&&dist2(v,p)<=r*r&&
        b.realms?.owner(b.frontier!.towns[v.home])===rival)visit(v,dist2(v,p))
    }
    const watch=ally?cityHostiles(b,0,m.undead.captain):this.u.expanding?b.cityGuards:undefined
    for(const v of watch??[])if(v.hp&&dist2(v,p)<=r*r)visit(v,dist2(v,p))
    for(const v of b.creatures){
      if(!v.hp||Math.abs(v.x-p.x)>r||dist2(v,p)>r*r)continue
      if(v.undead&&!ally)continue
      if(ally&&(v.militia?.friendly||v.id===j.dragon.mother||v.id===horde?.mountain&&horde.drum===undefined))continue
      visit(v,dist2(v,p))
    }
    if(!ally){
      if(this.u.expanding)for(const v of b.frontier?.view.folk??[])
        if(v.hp&&v.posted&&dist2(v,p)<=r*r)visit(v,dist2(v,p))
      for(const v of j.stand.friends)if(v.hp&&dist2(v,p)<=r*r)visit(v,dist2(v,p))
      for(const k of j.guilds.view.members){
        const v=k.resident
        if(v?.hp&&dist2(v,p)<=r*r)visit(v,dist2(v,p))
      }
      for(const v of this.u.view.allies)if(v.hp&&dist2(v,p)<=r*r)visit(v,dist2(v,p))
    }
  }

  private seek(m:Dead,s:Mind,r:number,station?:Vec){
    if(m.undead.ally&&s.target&&'cityGuard' in s.target&&s.target.cityGuard!==undefined&&
      !hostileGuard(this.b,s.target,0,m.undead.captain))delete s.target
    if(s.scan>this.now&&(!s.target||s.target.hp>0&&dist2(m,s.target)<(r+48)**2&&
        (!station||dist2(station,s.target)<=watchRadius**2)))return s.target
    s.scan=this.now+8+Math.abs(m.id%5)
    let best=Infinity
    delete s.target
    this.enemies(m,m,r,(v,d)=>{
      if(station&&dist2(station,v)>watchRadius**2)return
      if(!m.undead.ally&&this.b.fight.starBlocked(m,v))return
      const hurt='formation' in v&&v.hp<TYPES[v.kind].hp*.6
      const weight=m.undead.role==='ghoul'&&hurt ? .47 : 'back' in v ? .87 : 1
      if(d*weight<best){best=d*weight;s.target=v}
    })
    return s.target
  }

  // A mass of bodies will batter the section they actually reach. A ranged
  // ghost cannot keep shooting through a wall while the front rank stalls.
  private wall(m:Dead,to:Vec,reach:number){
    for(const w of this.b.plots.at(m,reach+MAX_HALF_SPAN,this.b.buildings)){
      if(!solid(w)||!fortification(w.kind)||m.undead.ally&&w.owner===0&&!rivalBuilding(this.b,w,enemyKingdom(this.b,m)))continue
      const edge=edgeOf(w),r=buildingRadius(w.kind)
      if(edge?intersects(edge,m,to,4):segment(w,m,to,r+4))return w
    }
  }

  private hit(m:Dead,v:Opponent,power:number,push=0,shot=false){
    const b=this.b,hp=v.hp
    if(!hp||!m.undead.ally&&b.fight.starBlocked(m,v))return false
    if(isTraveller(v)){
      const rival=enemyKingdom(b,m)
      if(!v.posted||m.undead.ally&&(rival===undefined||b.realms?.owner(b.frontier!.towns[v.home])!==rival))return false
      v.hp=Math.max(0,v.hp-Math.round(power*.62))
      return v.hp<hp
    }
    if('back' in v){
      const result=b.game.hitHero(v,m,power,Math.max(3,push),shot?'projectile':'special')
      if(result==='parry'&&!shot)b.wild.stagger(m)
      return result==='hit'
    }
    if('formation' in v)b.fight.hurt(v,power,m)
    else if(v.undead?.ally)this.u.damage(v as Dead,power,m)
    else if(m.undead.ally)b.wild.damage(v,power,0,false,false,undefined,false,false,v.cityGuard===undefined?undefined:m)
    else b.wild.clash(v,power,m)
    if(hp<=v.hp)return false
    if(push&&v.hp)b.journey!.sky.carry(v,point(v,facing(m,v),push))
    return true
  }

  private start(m:Dead,s:Mind,kind:Rite,to:Vec,wind:number,live:number,radius:number,power:number,rest:number,target?:Target){
    const cue=this.u.emit(kind,m,to,wind,live,radius,m.undead.ally)
    if(kind==='beam')cue.source=m.id
    m.dir=facing(m,to)
    m.undead.cast=this.now+wind
    s.ready=this.now+wind+rest
    const c:Cast={cue,power,hp:m.hp,target}
    if(m.undead.ally&&this.b.game.kingdoms==='peace')c.truce=true
    s.cast=c
    return c
  }

  private grave(m:Dead,r:number){
    let pick:Grave|undefined, best=Infinity
    for(const g of this.u.view.graves){
      if(g.claimed!==undefined||dist2(m,g)>r*r)continue
      if(m.undead.ally&&!this.u.crown.canRaise(g))continue
      const d=dist2(m,g)/(g.name||g.vesper?12:1)
      if(d<best){pick=g;best=d}
    }
    return pick
  }
  private raise(m:Dead,g:Grave,p:Vec=g){
    if(m.undead.ally)this.u.crown.assist([g],1,m.undead.home)
    else this.u.raise(g,p,false,m.undead.home)
  }

  private rally(m:Dead,enemy:Target){
    const d=m.undead,drill=d.memory?.drill??'iron', to=spot(enemy,m),dir=facing(m,to)
    if(d.ally && d.memory?.name)this.b.journey!.legion.answer(m,drill)
    let n=0
    for(const v of this.kin(m)){
      if(!awake(v)||!ranker(v)||dist2(v,m)>196**2)continue
      const s=this.mind(v)
      if(drill==='root'){
        v.hp=Math.min(v.max,v.hp+32)
        this.u.emit('ward',m,v,0,30,28,d.ally)
      }else if(drill==='sky'&&!s.cast&&n<7){
        // A volley brackets the position the victim stood in at the call.
        this.start(v,s,'volley',point(to,dir+Math.PI/2,((n+1)>>1)*(n%2?30:-30)),30+n*3,12,27,16,48)
      }else if(drill==='mountain'&&!s.cast&&n<5){
        this.start(v,s,'crush',point(v,dir,68),36+n*4,16,56,22,46)
      }else{
        s.rush=this.now+102
        if(!s.cast)s.ready=this.now
        this.u.emit('call',m,v,0,19,22,d.ally)
      }
      n++
    }
    if(drill==='oath'){
      const g=this.grave(m,220)
      if(g)this.raise(m,g)
    }
  }

  private grasp(m:Dead,v:Opponent,power:number){
    let pack=0
    for(const other of this.kin(m))
      if(awake(other)&&other.undead.role==='ghoul'&&dist2(v,other)<76**2)pack++
    if(!this.hit(m,v,power+(pack>=3?5:0))||!v.hp)return
    if('formation' in v){
      if(!m.undead.ally)this.u.bite(v,m)
      if(pack>=3)v.slowedUntil=Math.max(v.slowedUntil??0,this.now+65)
    }
    if(pack>=3&&!isTraveller(v)){
      this.b.journey!.sky.carry(v,point(v,facing(v,m),16))
      this.u.emit('grasp',m,v,0,23,23,m.undead.ally)
    }
  }

  // The green flame travels rather than exploding across an entire lane.
  // A body can cross behind the skull safely, even during the pass.
  private fly(m:Dead,c:Cast,t:number){
    const q=c.cue, hit=c.hit??=new Set()
    m.x=clamp(q.x+(q.tx-q.x)*t,30,FIELD.width-30)
    m.y=clamp(q.y+(q.ty-q.y)*t,30,FIELD.height-30)
    m.undead.moving=true
    this.enemies(m,m,q.radius,(v)=>{
      if(hit.has(v))return
      hit.add(v)
      this.hit(m,v,c.power,10)
    },c)
    if(!c.grave){
      const g=this.grave(m,q.radius)
      if(g){
        c.grave=g
        this.raise(m,g)
      }
    }
  }

  // The camp core has no Structure. Use the same exposure, visibility,
  // ground and order checks as ordinary infantry, including at impact.
  private siege(m:Dead,station?:Vec,order?:Order){
    const b=this.b,g=b.game,d=m.undead,camp=CAMPS[1]
    if(!d.ally||d.role==='dragon'||!g.exposed[1]||!g.camps[1]||b.teams[0].sightedAt===undefined||
        b.journey?.peaceAt!==undefined||d.memory&&TYPES[d.memory.kind].attack==='heal')return false
    if(order==='follow'){
      if(!g.heroes[0].hp||dist2(g.heroes[0],camp)>SIEGE_RADIUS**2)return false
    }else if(order!=='charge'||station&&dist2(station,camp)>1)return false
    return dist2(m,camp)<=420**2&&!b.blocked(m,camp,0)
  }

  private resolve(m:Dead,s:Mind,c:Cast,station?:Vec,order?:Order){
    const {cue:q,target:v,power}=c, end=q.at+q.wind
    const d=m.undead
    if((q.kind==='raise'||q.kind==='build')&&m.hp<c.hp-21 ||
        q.kind==='raise'&&!this.u.view.graves.includes(c.grave!) ||
        q.kind==='call'&&c.standard&&!c.standard.hp){
      if(q.kind==='call')d.broken=true
      this.interrupt(m)
      return
    }
    if(this.now<end)return
    if(q.kind==='beam'){
      const t=Math.min(1,(this.now-end)/q.live)
      this.fly(m,c,t)
      if(t<1)return
    }
    delete s.cast
    delete d.cast
    if(c.campReach!==undefined){
      if(this.siege(m,station,order)&&dist2(m,CAMPS[1])<c.campReach**2)
        this.b.game.campHit(1,power,m)
      return
    }
    if(q.kind==='build'){
      delete s.weaving
      return
    }
    if(q.kind==='beam')return
    const p={x:q.tx,y:q.ty}
    if(q.kind==='raise'){
      this.raise(m,c.grave!,p)
      return
    }
    if(q.kind==='call'&&v){this.rally(m,v);return}
    if(q.kind==='ward'){
      if(v?.hp&&'max' in v&&dist2(m,v)<200**2)v.hp=Math.min(v.max,v.hp+power)
      return
    }
    if(v&&'site' in v){
      if(!d.ally&&this.b.fight.starBlocked(m,p))return
      if(v.hp&&(!d.ally||v.owner!==0||rivalBuilding(this.b,v,enemyKingdom(this.b,m))))this.b.land.hit(v,power,d.ally?0:-1,m)
      return
    }
    if(q.kind==='grasp'){
      if(v&&v.hp&&dist2(v,m)<53**2&&dist2(v,p)<q.radius**2&&!this.wall(m,v,60))this.grasp(m,v,power)
      return
    }
    // Attacks commit to a place and can be dodged, blocked or parried.
    const sweep=q.kind==='sweep', shot=q.kind==='volley', drain=q.kind==='curse'
    if(drain&&d.role==='king')s.rush=this.now+92
    this.enemies(m,sweep?m:p,q.radius,(body)=>{
      if(sweep&&Math.cos(facing(m,body)-m.dir)<.18||this.wall(m,body,330))return
      if(!this.hit(m,body,power,drain?-27:shot?0:sweep?8:29,shot))return
      if(drain){
        m.hp=Math.min(m.max,m.hp+9)
        this.u.emit('siphon',body,m,0,29,21,d.ally)
      }else if(q.kind==='crush'&&'formation' in body)body.stun=Math.max(body.stun,.38)
    },c)
  }

  private limbs(m:Dead){
    const d=m.undead,lost=Number(m.hp<=m.max*.66)+Number(m.hp<=m.max*.33)
    if((d.rank??0)<lost){
      this.interrupt(m)
      this.mind(m).ready=this.now+42
    }
    while((d.rank??0)<lost){
      d.rank=(d.rank??0)+1
      if(d.ally&&(!this.u.crown.canSummon||!this.u.vacancies()))continue
      const p=point(m,m.dir+(d.rank===1?1:-1)*Math.PI/2,52)
      contain(p,this.b,d.ally?0:-1)
      const arm=this.u.spawn('ghoul',p,d.home,d.ally)
      arm.undead.pause=this.now+22
      this.u.emit('fall',m,p,0,30,41,d.ally)
    }
  }

  private support(m:Dead,s:Mind,enemy:Target|undefined){
    const d=m.undead,role=d.role
    if(s.next>this.now||s.ready>this.now)return false
    if(role==='caller'){
      const g=this.grave(m,254)
      if(g){
        this.start(m,s,'raise',g,98,27,49,0,58).grave=g
        s.next=this.now+224
        return true
      }
      s.next=this.now+18
    }
    if(role==='knight'&&enemy&&!d.broken){
      const flag=this.kin(m).find(v=>v.undead.role==='standard'&&v.undead.leader===m.id&&v.hp>0)
      if(!d.ally&&!flag)d.broken=true
      else if(!flag||dist2(flag,m)<270**2){
        this.start(m,s,'call',flag??m,43,27,196,0,26,enemy).standard=flag
        s.next=this.now+318
        return true
      }
    }
    if(role==='revenant'&&d.memory&&TYPES[d.memory.kind].attack==='heal'){
      let patient:Dead|undefined
      for(const a of this.kin(m)){
        if(!awake(a)||a.hp>=a.max||dist2(a,m)>157**2)continue
        if(!patient||a.hp/a.max<patient.hp/patient.max)patient=a
      }
      if(patient){
        this.start(m,s,'ward',patient,24,20,42,31,74,patient)
        return true
      }
      s.next=this.now+15
    }
    return false
  }

  private focusPoint(m:Dead,v:Target){
    if('cityGuard' in v&&v.cityGuard!==undefined&&!hostileGuard(this.b,v,0,m.undead.captain))return
    const post='site' in v?v:undefined
    const p=spot(v,m)
    if(dist2(m,p)>400**2)return
    if(!this.b.fight.blocked(m,p,0,post))return p
    // The adjacent wall can cover a shared corner. Recheck line of sight
    // to the selected section itself, and use the same point for the blow.
    if(post?.span!==undefined&&dist2(m,post)<=400**2&&!this.b.fight.blocked(m,post,0,post))return post
  }
  private attack(m:Dead,s:Mind,v:Target,p:Vec){
    const d=m.undead,dir=facing(m,p), distance=Math.sqrt(dist2(m,p))
    const rushing=(s.rush??0)>this.now
    if('site' in v){
      const big=d.role==='giant'||d.role==='king'
      this.start(m,s,big?'crush':'sweep',p,big?44:22,15,big?79:39,big?116:17,49,v)
    }else if(d.role==='dragon'){
      this.start(m,s,'beam',point(m,dir,Math.max(350,distance+136)),65,53,62,41,98)
    }else if(d.role==='king'){
      const rank=d.rank??1
      if(s.beat++%3===0||distance>120){
        this.start(m,s,'curse',p,65,31,94+rank*7,24+rank*3,23)
      }else if(s.beat%3===0){
        this.start(m,s,'shock',m,46,24,148,36+rank*4,61)
      }else this.start(m,s,'sweep',p,26,19,136,34+rank*3,16)
    }else if(d.role==='giant'){
      if(d.rank===2)this.start(m,s,'shock',m,29,21,108,27,39)
      else this.start(m,s,'crush',p,d.rank?48:58,21,d.rank?76:97,d.rank?35:47,48)
    }else if(d.role==='caller'){
      this.start(m,s,'curse',p,53,21,67,18,39)
    }else if(d.role==='ghoul'){
      this.start(m,s,'grasp',p,rushing?7:15,17,39,rushing?14:9,46,v)
    }else{
      const kind=d.memory?.kind??'warrior', spec=TYPES[kind]
      const power=Math.round(spec.damage*([1,1.22,1.48][d.memory?.gear??0]??1))
      if(d.role==='knight')this.start(m,s,'sweep',p,24,16,88,Math.max(power,26),44)
      else if(ranged(kind))this.start(m,s,'volley',p,Math.round(9+distance/13),12,spec.attack==='shell'?56:31,power,Math.round(spec.period*47))
      else this.start(m,s,'sweep',p,rushing?8:17,14,spec.reach+23,power+(rushing?9:0),Math.round(spec.period*39))
    }
  }

  act(m:Dead,goal:Vec,station?:Vec,order?:Order,escort?:Escort){
    const d=m.undead,role=d.role,s=this.mind(m),j=this.b.journey!
    d.moving=false
    if(!m.hp)return
    if(d.shattered){
      const caster=s.rebuild
      if(!caster?.hp||dist2(caster,m)>(tether+60)**2){
        this.u.emit('sever',caster??m,m,0,30,58,d.ally)
        m.hp=0
      }else if(this.now>=d.shattered){
        delete d.shattered
        delete s.rebuild
        m.hp=Math.ceil(m.max*.64)
        this.u.emit('return',caster,m,0,37,74,d.ally)
      }
      return
    }
    if((d.pause??0)>this.now||!d.ally&&!this.b.wild.free(m)||j.sky.held(m)||j.war.held(m)){
      if(s.cast)this.interrupt(m)
      return
    }
    if(role==='giant')this.limbs(m)
    if(s.cast){this.resolve(m,s,s.cast,station,order);return}
    const air=role==='dragon',kind=d.memory?.kind??'warrior'
    const archer=role==='revenant'&&ranged(kind)
    const speed=summonSpeed(m)
    const rush=(s.rush??0)>this.now
    const reach=air?368:archer?TYPES[kind].reach:role==='caller'?224:role==='king'?(rush?87:248):
      role==='knight'?66:role==='giant'?(d.rank===2?82:103):role==='ghoul'?34:TYPES[kind].attack==='heal'?36:TYPES[kind].reach+7
    const catchUp=d.ally?(station?dist2(m,station)>watchRadius**2:order!=='charge'&&dist2(m,goal)>530**2):
      d.escort!==undefined&&!!station&&dist2(m,station)>156**2
    const mark=d.command?.post&&pursuit.get(d.command.post)
    const call=mark??escort?.focus
    const aim=call?.hp&&(mark||dist2(m,this.b.game.heroes[0])<=400**2)?this.focusPoint(m,call):undefined
    const gap=escort?.gap
    let enemy=aim?call:catchUp?undefined:this.seek(m,s,air?440:ranker(m)?258:333,station)
    if(!enemy&&station&&escort?.defenses?.length&&!mark&&dist2(m,station)<355**2)
      enemy=nearestDefense(this.b,escort.defenses,m,0,air)
    if(gap&&enemy&&!aim&&!air&&this.b.navigation.cuts(m,spot(enemy,m),0))enemy=undefined
    const wall=!air&&!gap&&!aim&&this.wall(m,enemy?spot(enemy,m):goal,Math.max(82,reach))
    const v=wall||enemy, p=aim??(v?spot(v,m):goal)
    if(!catchUp&&this.support(m,s,v))return
    if(!v&&this.siege(m,station,order)){
      const camp=CAMPS[1],range=CAMP_RADIUS+reach-5
      if(dist2(m,camp)>=range**2)this.walk(m,camp,speed)
      else if(this.now>=s.ready){
        const big=role==='giant'||role==='king'||TYPES[kind].attack==='shell'
        const power=TYPES[kind].attack==='ram'?25:big?15:reach>100?4:7
        this.start(m,s,big?'crush':reach>100?'volley':'sweep',camp,big?44:20,15,big?79:39,
          power,archer?Math.round(TYPES[kind].period*47):49).campReach=range
      }else m.dir=facing(m,camp)
      return
    }
    const distance=Math.sqrt(dist2(m,p))
    const range=v&&'site' in v?(role==='giant'?92:archer?reach:42)+buildingRadius(v.kind):reach
    if(!v||distance>range||!d.ally&&this.b.fight.starBlocked(m,p)){
      // Spread across the front instead of stacking on the same pixel.
      const to=ranker(m)&&(v||order!=='follow')&&distance>68?point(p,m.id*2.4,Math.min(39,distance/3)):p
      // Falling out of formation changes target selection, never speed.
      // Combat rushes from a rally or drain remain temporary bonuses.
      this.walk(m,to,rush?speed*2.55:speed,v?undefined:station,!!gap)
    }else if(this.now>=s.ready)this.attack(m,s,v,p)
    else if(!wall&&(air||archer||role==='caller')&&distance<range*.53){
      this.walk(m,point(m,facing(v,m)+(m.id%2 ? .52 : -.52),90),speed*.76)
      m.dir=facing(m,v)
    }else m.dir=facing(m,p)
  }
}
