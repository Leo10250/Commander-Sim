import type { Basin } from './basin'
import type { Infantry } from './army'
import { CAMPS, MID } from './model'
import { stream, inWoods } from './atlas'
import { wildPlaces } from './wilderness'
import type { HarvestTrial } from './warTrial'
import { machine, TYPES, type Kind, type Mob, type Structure } from './content'
import { Button, FIELD, clamp, dist2, facing, type Fighter, type Input, type Side, type Vec } from './model'
import { ground } from './raids'
import { arms } from './diaspora'

export type Hardware='mother'|'probe'|'sentinel'|'cage'|'harvester'|'forge'|'relay'|'walker'|'drone'|'wyrm'|'yard'
type Blueprint='wyrm'|'sentinel'
type Salvage=Vec & {id:number; owner?:number; design?:Blueprint}
type Trait='shield'|'repair'|'scorch'
type Victim=Infantry|Fighter
type Cycle='scan'|'shot'|'shock'|'lock'|'lift'|'fuse'|'pulse'|'scorch'|'guard'|'split'|'mend'|'sever'|'build'|'freedom'|'spark'|'reflect'|'recall'
export type Pulse=Vec & {kind:Cycle; at:number; wind:number; life:number; to:Vec; r:number; id:number; friendly?:boolean; role?:Hardware; product?:Hardware}
type Prisoner={kind:Kind; slot?:number; serial?:number; name?:string; from?:number}
export type Machine=Mob & {
  role:Hardware; born:number; ally:boolean; loaded?:boolean; cast?:Pulse; prisoner?:Prisoner
  origin:'fleet'|'forge'; tag?:number; ruptured?:number; shield?:number; leg?:number
  learned?:Trait; drake?:boolean; stores?:{stock:number;design?:Blueprint;known?:boolean}
}
export type HarvestView={
  mother:Machine; forge:Machine; machines:Machine[]; wrecks:Salvage[]; effects:Pulse[]
  stock:number; delivered:number; level:number; stolen:number; freed:number; foundry:boolean
  fleet:boolean; liberated:boolean; mode:'escort'|'guard'|'hunt'; partnerForge?:boolean
  boardingAllowed?:boolean
  gate?:Vec & {home:Vec; open:boolean}; design?:Blueprint
  discovered:boolean; trail?:Vec; flight?:number; marked?:Vec; last?:{kind:string;at:number}
}
export const canBoardBeam=(v:HarvestView,visiting?:boolean)=>v.boardingAllowed ?? !visiting
type Job={
  ready:number; destination:Vec; tow?:Salvage; prey?:Victim; life?:number; carried?:boolean
  town?:number; build?:Hardware; takeoff?:Vec; repairAt?:number; rescuer?:Side
}

const copy=(p:Vec)=>({x:p.x,y:p.y})
const ahead=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const offset=(p:Vec,x:number,y:number)=>({x:p.x+x,y:p.y+y})
const life=(v:Victim)=>'formation' in v?v.serial:v.life
const health:Record<Hardware,number>={mother:890,forge:645,cage:87,harvester:254,probe:94,sentinel:226,drone:86,
  walker:325,relay:115,wyrm:404,yard:246}
const airborne=(k:Hardware)=>k==='probe'||k==='harvester'||k==='drone'||k==='wyrm'
const fixed=(k:Hardware)=>k==='mother'||k==='cage'||k==='forge'||k==='relay'||k==='yard'
const iron=(k:Hardware)=>k==='forge'||k==='walker'||k==='relay'||k==='drone'||k==='yard'

// Each ship is also a real traveller in the local battle. The small private
// job table keeps references to carried bodies out of the render snapshots.
export class Harvesters {
  readonly view:HarvestView={machines:[],wrecks:[],effects:[],stock:0,delivered:0,level:1,
    stolen:0,freed:0,foundry:false,discovered:false,liberated:false,fleet:false,mode:'escort',mother:null!,forge:null!}
  private serial=82000
  private tasks=new Map<number,Job>()
  private ruins=new WeakSet<Structure>()
  private immune=new WeakMap<Victim,number>()
  private delivery=new Map<number,number>()
  private escapees=new Map<Infantry,number>()
  private reflected:Pulse[]=[]
  private strafes:Pulse[]=[]
  private markedAt=0
  private scripted=false
  private forgeCaptain:Side=0
  private passenger:Side=0
  constructor(private b:Basin){}
  get partnerForge(){return this.view.forge?.ally && this.forgeCaptain!==this.b.game.seatId}
  snapshot():HarvestView {
    const game=this.b.game, v=this.view
    const other=this.passenger!==game.seatId
    if(!game.kingdoms && !this.partnerForge && !(other && v.flight!==undefined))return v
    return {
      ...v, partnerForge:this.partnerForge,
      flight:other?undefined:v.flight,
      gate:game.kingdoms && other?undefined:v.gate,
      boardingAllowed:game.kingdoms ? this.canBoard() : undefined,
    }
  }
  private get h(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private job(m:Machine){return this.tasks.get(m.id)!}
  private commander(m:Machine){return this.job(m).rescuer??this.forgeCaptain}
  private nearby(p:Vec,r=490){
    const h=this.b.game.nearestHero(0,p)
    return h.hp>0 && !h.back && dist2(h,p)<r*r
  }
  private news(kind:string,p:Vec){if(this.nearby(p))this.view.last={at:this.now,kind}}
  private emit(k:Cycle,m:Machine,p:Vec,wind:number,duration:number,r:number){
    const pulse:Pulse={...copy(m),kind:k,at:this.now,wind,life:duration,to:copy(p),r,id:m.id,friendly:m.ally,role:m.role}
    if(this.view.effects.length>72)this.view.effects.shift()
    this.view.effects.push(pulse)
    return pulse
  }
  private start(m:Machine,k:Cycle,p:Vec,wind:number,r:number){
    m.cast=this.emit(k,m,p,wind,22,r)
    m.dir=facing(m,p)
  }
  private spawn(role:Hardware,at:Vec,ally=false,origin:Machine['origin']=iron(role)?'forge':'fleet'){
    const hp=health[role],p=ground(this.b,copy(at))
    const kind=role==='wyrm'?'drake':airborne(role)?'saucer':'guard'
    const actor:Mob=ally?{...p,id:++this.serial,kind,hp,max:hp,dir:0,hit:0,mark:-1}:this.b.wild.roamer(kind,p,hp)
    const m:Machine=Object.assign(actor,{role,ally,origin,hardware:role,born:this.now})
    this.view.machines.push(m)
    this.tasks.set(m.id,{destination:p,ready:this.now+49})
    return m
  }

  // Separate streams keep the sky prison and the wreck yard off existing
  // settlements and out of the opening escort, even on new adventure seeds.
  private clearing(salt:number,other?:Vec){
    const b=this.b,j=b.journey!,start=b.sites[0],roll=stream(b.worldSeed^salt)
    const fixed=[...CAMPS,j.dragon.nest,j.regalia,j.walking,...j.afterlife.bells,this.h]
    const terrain=[...wildPlaces(),...b.sites]
    let best=-Infinity,site:Vec={x:0,y:0}
    for(let i=0;i<260;i++){
      const p=ahead(start,roll()*Math.PI*2,1100+roll()*2850)
      if(p.x<525||p.x>FIELD.width-525||p.y<500||p.y>FIELD.height-500||Math.abs(p.x-MID.x)<540)continue
      const score=Math.min(1.4,...fixed.map(t=>dist2(t,p)/1050**2),
        ...terrain.map(t=>dist2(t,p)/550**2),other?dist2(p,other)/1380**2:2)
        -(inWoods(p) ? .15 : 0)
      if(score>best){best=score;site=p}
      if(score>=1.3)break
    }
    return ground(b,site)
  }
  dawn(){
    const site=this.clearing(0xa74e1)
    const v=this.view
    v.mother=this.spawn('mother',site)
    for(const d of [-1,1]){
      const pod=this.spawn('cage',offset(site,d*112,48))
      pod.prisoner={kind:d===1?'fireDrake':'healer'}
      this.spawn('sentinel',offset(site,d*162,-42))
    }
    const toTown=this.b.frontier!.towns.filter(t=>t.id>1).sort((x,y)=>dist2(site,x)-dist2(site,y))[0]
    const field=ahead(site,facing(site,toTown),422)
    this.raid(field)
    const work=this.clearing(0xdea41,site)
    v.forge=this.spawn('forge',work)
    for(const d of [-1,1]){
      this.spawn('relay',offset(work,d*115,50))
      this.spawn('drone',offset(work,d*44,79))
    }
    // A ruined workshop provides the first material. Every subsequent
    // haul must come from actual fallen machinery or destroyed structures.
    for(let i=0;i<6;i++)this.debris(ground(this.b,ahead(work,i*2.4,140+i*31)))
    // A second crash site gives the workers somewhere to expand. Only
    // wreckage starts here. The yard needs a surviving drone to reach it.
    const roll=stream(this.b.worldSeed^0xb179)
    for(let i=0;i<30;i++){
      const p=ahead(work,roll()*6.28,690)
      if(p.x<240||p.x>FIELD.width-240||p.y<240||p.y>FIELD.height-240||Math.abs(p.x-MID.x)<280||
        dist2(p,site)<650**2||dist2(p,this.h)<890**2||
        [...wildPlaces(),...this.b.sites].some(t=>dist2(t,p)<310**2))continue
      for(let n=0;n<5;n++)this.debris(ahead(p,n*2.4,44+n*17))
      break
    }
  }
  private raid(at:Vec){
    if(!this.view.mother?.hp)return
    const m=this.spawn('harvester',offset(at,115,-30))
    this.job(m).destination=copy(at)
    this.spawn('probe',offset(at,93,66))
  }
  debris(at:Vec,design?:Blueprint){
    const list=this.view.wrecks
    if(list.length>=54){
      const i=list.findIndex(w=>!w.owner)
      if(i<0)return
      list.splice(i,1)
    }
    list.push({...copy(at),id:++this.serial,design})
  }
  private walk(m:Machine,p:Vec,speed:number){
    const end=airborne(m.role)?p:this.b.navigation.roam(m,p),d=Math.sqrt(dist2(end,m))
    if(d<=1)return
    m.dir=facing(m,end)
    const q=ahead(m,m.dir,Math.min(d,speed/30))
    if(!airborne(m.role))ground(this.b,q)
    m.x=clamp(q.x,30,FIELD.width-30);m.y=clamp(q.y,30,FIELD.height-30)
  }
  private allyRank(kind:Kind,p:Vec){
    const j=this.b.journey!
    const slot=this.b.teams[0].muster!.entered
    if(j.join(p,kind))return this.b.realms?.lastRecruit ?? this.b.units(0)[slot]
    if(kind!=='fireDrake'){
      if(!j.schools.includes(kind))j.schools.push(kind)
      this.b.teams[0].points+=7
    }
  }

  // A soldier retains their slot while held. Only a living matching serial
  // can come out of a pod, so a replacement never inherits a captivity.
  lost(u:Infantry){
    delete u.captive
    if(machine(u.kind))this.debris(u)
  }
  private setFree(m:Machine){
    const c=m.prisoner
    if(!c)return
    delete m.prisoner
    let rescued:Infantry|undefined
    if(c.slot===undefined){
      if(c.from!==undefined){
        const t=this.b.frontier!.towns[c.from]
        t.population++
        if(this.nearby(m)||this.view.forge.ally)this.b.journey!.win(t)
      }
      rescued=this.allyRank(c.kind,ground(this.b,copy(m)))
    }else{
      const u=this.b.units(0)[c.slot]
      if(!u?.hp||u.serial!==c.serial)return
      rescued=u
      delete u.captive
      u.stun=0
      u.hp=TYPES[u.kind].hp
      this.b.constrain(u,0)
    }
    const v=this.view
    if(rescued)this.immune.set(rescued,this.now+900)
    if(v.gate&&dist2(v.mother,m)<330**2){
      v.gate.open=true
      if(rescued)this.escapees.set(rescued,rescued.serial)
    }
    // The captive drake fights its way out, even if no army slot is
    // available. A full company gets an independent airborne escort.
    if(c.kind==='fireDrake'){
      if(!rescued){
        const drake=this.spawn('wyrm',m,true,'fleet')
        drake.drake=true
        this.job(drake).rescuer=this.b.game.seatId
      }
      for(const guard of v.machines){
        if(guard===m||guard.ally||!guard.hp||guard.role==='cage'||dist2(guard,m)>340**2)continue
        const jet=this.emit('scorch',m,guard,0,44,51)
        jet.friendly=true
        this.b.wild.damage(guard,137,0,false,true,undefined,false,false,m)
      }
    }
    v.freed++
    this.emit('freedom',m,this.h,0,53,88).friendly=true
    this.news('rescue',m)
  }
  private cease(m:Machine){
    if(m.cast)this.view.effects=this.view.effects.filter(q=>q!==m.cast)
    delete m.cast
    const job=this.job(m)
    if(!job)return
    job.ready=this.now+107
    if(job.tow){
      delete job.tow.owner
      delete job.tow
    }
    if(job.prey && job.carried){
      const p=job.prey
      if(life(p)===job.life){
        this.immune.set(p,this.now+510)
        if('formation' in p){p.stun=0;delete p.captive}
        else p.invuln=Math.max(p.invuln,1.3)
        this.b.constrain(p,0)
      }
      this.emit('sever',m,p,0,28,39)
    }
    if(m.role==='harvester' && m.prisoner)this.setFree(m)
    if(this.view.flight===m.id)delete this.view.flight
    delete m.tag
    delete job.carried
    delete job.prey
    delete job.town
    delete m.loaded
  }

  private retire(m:Machine){
    this.tasks.delete(m.id)
    this.view.machines=this.view.machines.filter(s=>s!==m)
  }
  private bindForge(){
    const v=this.view,f=v.forge
    this.forgeCaptain=this.b.game.seatId
    // Swap the hostile target out of the battle. Its replacement inherits
    // the half-finished assembly, including material already in the press.
    for(const m of [...v.machines])if(m.hp&&!m.ally&&m.origin==='forge'){
      const job=this.job(m),build=job.build,cast=m.cast
      this.cease(m)
      if(m.role!=='relay'){
        const q=this.spawn(m.role,m,true,'forge')
        q.hp=Math.max(m.hp,m.max*.62)
        q.learned=m.learned
        if(m===f||m.role==='yard'){
          if(m===f)v.forge=q
          q.stores=m.stores
          if(build && cast){
            this.job(q).build=build
            this.start(q,'build',cast.to,Math.max(12,cast.at+cast.wind-this.now),cast.r)
            q.cast!.product=build
          }
        }
        this.emit('freedom',q,q,0,52,m===f?170:56)
      }
      m.hp=0
      this.retire(m)
    }
    const j=this.b.journey!
    for(const k of ['repairDrone','gunner'] as const)if(!j.schools.includes(k))j.schools.push(k)
    this.allyRank('repairDrone',offset(f,-52,67))
    this.allyRank('artillery',offset(f,52,67))
    this.b.teams[0].horn=100
    this.news('bound',f)
  }
  death(dead:Mob){
    const v=this.view,m=v.machines.find(q=>q.id===dead.id)
    if(!m)return
    // Deaths are processed after both captains have finished attacking.
    // Keep the attacker for the horn, renown and any prisoners freed here.
    const game=this.b.game
    if(game.partner && !m.ally){
      const owner=this.b.wild.lastAttacker(m)??(m===v.mother && v.forge.ally?this.forgeCaptain:game.claimant(m))
      game.asCaptain(owner,()=>this.destroy(m))
    }else this.destroy(m)
  }
  private destroy(m:Machine){
    const v=this.view
    this.cease(m)
    this.retire(m)
    if(m.role==='cage')this.setFree(m)
    if(m.role==='forge'||m.role==='mother'){
      const ship=m.role==='mother'
      if(ship)v.liberated=true
      for(const s of [...v.machines]){
        if(!s.hp)continue
        if(ship && s.role==='harvester')this.cease(s)
        if((ship && s.role==='cage')||(!ship&&s.role==='relay')){
          this.cease(s)
          this.setFree(s)
          s.hp=0
          this.retire(s)
        }
      }
      this.emit('pulse',m,m,0,62,213)
      if(!m.ally && (this.nearby(m)||ship&&v.forge.ally)){
        this.b.teams[0].horn=100
        this.b.earn(this.h,12,'boss')
        if(this.nearby(m))this.b.deeds?.achieve('hunt',m.id)
        this.allyRank(ship?'interceptor':'gunner',m)
      }
      this.news(ship?'freedom':'ruins',m)
    }
    if(m.stores){
      for(let i=0;i<m.stores.stock;i++)this.debris(ahead(m,i*2.4,43),i?undefined:m.stores.design)
      this.emit('split',m,m,0,46,106)
    }
    if(m.role==='walker'){
      this.emit('split',m,m,0,36,95)
      if(v.forge.hp)for(const s of [-1,1])this.spawn('drone',offset(m,s*35,0),m.ally)
    }
    if(m.role!=='cage'&&m.role!=='drone'&&!m.drake)
      this.debris(m,m.role==='wyrm'||m.role==='sentinel'?m.role:undefined)
    this.emit('spark',m,m,0,27,m.max>300?78:31)
  }
  damage(body:Mob,amount:number,from:Vec,interrupt:boolean,projectile=false){
    const m=body as Machine
    if(amount<=0||!this.tasks.has(m.id))return amount
    if(interrupt && ['harvester','probe','drone','sentinel'].includes(m.role)){
      this.cease(m)
      m.shield=0
    }
    if(m.role==='sentinel'&&m.learned==='shield'&&!interrupt){
      const cover=this.view.machines.find(q=>q!==m&&q.hp&&q.ally===m.ally&&q.role==='sentinel'&&
        (q.shield??0)>this.now&&dist2(q,m)<191**2)
      if(cover){
        this.emit('mend',cover,m,0,20,54)
        amount*=.37
      }
    }
    if(m.role==='forge'||m.role==='mother'){
      const pylon=m.role==='forge'?'relay':'cage'
      const count=this.view.machines.filter(q=>q.hp&&q.role===pylon).length
      if(count){
        if(m.hit<=0)this.emit('guard',m,from,0,17,64)
        return Math.max(1,amount/(1+count*3))
      }
    }
    if(m.role==='sentinel'&&(m.shield??0)>this.now && Math.cos(facing(m,from)-m.dir)>.14){
      if(projectile){
        // Reflected rounds fly back to the point of release. Move aside
        // or lead the reflection into another machine, even its own relay.
        this.reflected.push(this.emit('reflect',m,from,29,14,43))
        return 0
      }
      if(m.hit<=0)this.emit('guard',m,from,0,19,46)
      return Math.max(1,amount*.17)
    }
    return amount
  }

  private canRide(h=this.h):boolean {
    const game=this.b.game,j=this.b.journey!
    if(h!==this.h)return game.asCaptain(game.ownerOf(h),()=>this.canRide())
    return h.hp>0&&!h.back&&h.slot===-1&&!j.dragon.mounted&&!j.walking.aboard&&!j.sky.held(h)&&!j.war.held(h)
  }
  private canBoard(){
    return this.view.flight===undefined && (!this.b.game.kingdoms || !this.view.gate)
  }
  private engage(m:Machine,p:Victim){
    const job=this.job(m)
    job.prey=p
    job.life=life(p)
    job.carried=true
    if('back' in p){
      job.takeoff=copy(p)
      this.passenger=this.b.game.ownerOf(p)
      this.view.flight=m.id
      p.act='idle'
      p.time=0
      p.moving=false
      p.invuln=Math.max(.3,p.invuln)
      m.tag=-1
    }else{
      m.tag=p.slot
      p.stun=.21
      p.captive=true
      this.view.fleet=this.view.discovered=true
    }
    m.loaded=true
    this.start(m,'lift',p,34,42)
  }
  control(h:Fighter,input:Input){
    if(h!==this.h||this.view.flight===undefined||this.passenger!==this.b.game.seatId)return false
    const m=this.view.machines.find(q=>q.id===this.view.flight)
    if(!m?.hp||!this.canRide()||input.press&Button.dash){
      if(m)this.cease(m)
      else delete this.view.flight
      return false
    }
    h.act='idle'
    h.invuln=.2
    h.moving=false
    return true
  }
  act(order:boolean,intent?:string){
    const v=this.view,h=this.h
    const matches=(id:string)=>intent===undefined||intent==='harvest:'+id
    if(order){
      if(!v.forge.ally||!v.forge.hp||this.partnerForge||!matches('orders:'+v.mode))return false
      v.mode=v.mode==='escort'?'guard':v.mode==='guard'?'hunt':'escort'
      this.emit('recall',v.forge,h,0,32,76)
      this.news('orders',h)
      return true
    }
    if(v.flight!==undefined && this.passenger===this.b.game.seatId){
      const m=v.machines.find(q=>q.id===v.flight)
      if(!m||!matches('jump:'+m.id))return false
      this.cease(m)
      return true
    }
    if(!this.canRide())return false
    const device=panel(v,h)
    if(v.gate?.open&&device?.role!=='cage'&&dist2(h,v.gate)<76**2 &&
      (!this.b.game.kingdoms || this.passenger===this.b.game.seatId)){
      if(!matches('escape'))return false
      this.escape(v.gate.home)
      return true
    }
    if(!device)return false
    if(device.role==='forge'){
      if(!matches('forge')||v.machines.some(m=>m.hp&&m.role==='relay'))return false
      this.bindForge()
    }else if(device.role==='harvester'){
      if(!matches('ride:'+device.id)||!this.canBoard() || (this.b.game.visitingPartner && !this.b.game.kingdoms))return false
      this.cease(device)
      this.engage(device,h)
    }else if(device.role==='cage'&&matches('free:'+device.id))this.b.wild.damage(device,device.hp,0,true,true)
    else return false
    return true
  }

  private escape(home:Vec){
    const h=this.h,v=this.view
    this.emit('freedom',v.mother,home,0,51,132).friendly=true
    Object.assign(h,ground(this.b,copy(home)))
    h.invuln=1.7
    this.immune.set(h,this.now+600)
    let i=0
    for(const [u,id] of this.escapees){
      if(!u.hp||u.serial!==id||u.captive||dist2(u,v.mother)>475**2)continue
      if(this.b.game.kingdoms && (u.captain??0)!==this.passenger)continue
      Object.assign(u,ground(this.b,ahead(h,2.4*i++,52)))
    }
    for(const m of v.machines)if(m.drake&&dist2(m,v.mother)<475**2 &&
      (!this.b.game.kingdoms || this.commander(m)===this.passenger))Object.assign(m,offset(h,58,-48))
    this.escapees.clear()
    delete v.gate
    const beam=this.emit('freedom',v.mother,h,0,49,116)
    Object.assign(beam,copy(h))
    beam.friendly=true
    this.news('escaped',h)
  }
  private imprison(p:Prisoner,ship:Machine){
    const v=this.view,mother=v.mother
    const doors=[[-129,-91],[129,-91],[0,-253],[-202,12],[202,12]]
    const [x,y]=doors.find(([x,y])=>!v.machines.some(q=>q.role==='cage' && dist2(q,offset(mother,x,y))<49**2))??doors[0]
    const cell=this.spawn('cage',offset(mother,x,y))
    cell.prisoner=p
    if(p.slot!==undefined){
      const u=this.b.units(0)[p.slot]
      u.captive=true
      Object.assign(u,copy(cell))
      u.stun=.21
    }
    v.stolen++
    this.emit('build',ship,cell,0,56,75).product='cage'
    // Keep the live specimen inside the scanner until the copy finishes.
    // A timely rescue destroys the template and cancels the entire build.
    const beast=p.kind==='dragon'||p.kind==='fireDrake'
    const healer=TYPES[p.kind].attack==='heal'||p.kind==='graveKnight'
    cell.learned=beast?'scorch':healer?'repair':'shield'
    this.start(cell,'build',ground(this.b,offset(cell,0,-81)),281,47)
    cell.cast!.product=beast?'wyrm':'sentinel'
    if(p.slot!==undefined)v.last={at:this.now,kind:'taken'}
    else this.news('taken',cell)
  }
  private returnTrip(m:Machine){
    const v=this.view,job=this.job(m),p=job.prey
    if(!v.mother.hp || p && (!p.hp||life(p)!==job.life||'back' in p&&!this.canRide(p))){
      this.cease(m)
      return
    }
    const t=Math.min(1,(this.now-m.cast!.at)/34),door=offset(v.mother,0,141)
    if(t>=1)this.walk(m,door,339)
    const to=offset(m,0,17)
    m.cast!.to=to
    if(p){
      p.x+=(to.x-p.x)*(.16+t*.84)
      p.y+=(to.y-p.y)*(.16+t*.84)
      if('formation' in p){p.stun=.21;p.moving=false}
    }
    if(dist2(m,door)>24**2||t<1)return
    const prisoner=m.prisoner
    delete m.prisoner
    this.cease(m)
    job.ready=this.now+330
    if(!p){
      if(prisoner)this.imprison(prisoner,m)
    }else if('back' in p){
      // Land on the prison deck next to a real occupied pod. One trip
      // back is available for the people you manage to break out.
      v.gate={...door,home:job.takeoff!,open:!v.machines.some(q=>q.hp&&q.role==='cage')}
      this.escapees.clear()
      Object.assign(p,ground(this.b,offset(v.mother,55,97)))
      this.emit('freedom',m,p,0,47,94)
      this.news('landed',p)
    }else{
      const l=this.b.journey!.legion.view
      this.imprison({kind:p.kind,slot:p.slot,serial:p.serial,name:l?.captain===p.slot?l.name:undefined},m)
    }
  }
  private prey(m:Machine){
    const b=this.b,j=b.journey!,h=b.game.kingdoms?b.game.nearestHero(0,m):this.h
    if(this.canBoard()&&dist2(h,m)<220**2 && h.invuln<=0 && (this.immune.get(h)??0)<this.now && this.canRide(h))return h
    if(this.view.machines.filter(q=>q.role==='cage').length>=5)return
    return b.units(0).find(u=>u.hp&&!u.recovering&&!u.duty&&!TYPES[u.kind].major&&
      dist2(m,u)<234**2&&!b.companion(u)&&(this.immune.get(u)??0)<this.now&&
      !u.captive&&!j.sky.held(u)&&!j.war.held(u)&&!b.fight.locked(u))
  }
  private harvest(m:Machine){
    const v=this.view,job=this.job(m),towns=this.b.frontier!.towns
    if(job.carried)return this.returnTrip(m)
    if(m.cast){
      const c=m.cast,p=job.prey
      if(job.town!==undefined){
        const t=towns[job.town]
        if(t.population<=5||t.orcs)return this.cease(m)
        if(this.now<c.at+c.wind)return
        t.population--
        // A raid on a mixed settlement can hand its new craft to the fleet.
        const workshop=this.b.journey!.guilds.house(t.id)
        const local=({forge:'rifle',orchard:'healer',orc:'orcHunter',raider:'outrider'} as const)[t.culture]
        m.prisoner={kind:workshop?.established?arms[workshop.unit]:local,from:t.id}
        this.delivery.set(t.id,this.now+3600)
        job.carried=m.loaded=true
        this.start(m,'lift',t,34,42)
        return
      }
      if(!p?.hp||life(p)!==job.life||dist2(p,c.to)>c.r**2||'back' in p &&
        (!this.canBoard()||!this.canRide(p)||p.act==='dash'||p.invuln>0))return this.cease(m)
      if(this.now>=c.at+c.wind)this.engage(m,p)
      return
    }
    const target=job.ready<=this.now?this.prey(m):undefined
    if(target){
      job.prey=target;job.life=life(target)
      this.start(m,'lock',target,72,66)
      return
    }
    if(!this.scripted&&dist2(m,job.destination)<111**2){
      const next=towns.filter(t=>t.id>1 && !t.orcs && t.population>5 && t.owner!==1 &&
        (this.delivery.get(t.id)??0)<=this.now&&!this.b.journey!.unliving.occupied(t))
        .sort((a,b)=>dist2(a,m)-dist2(b,m))
      const t=next[0]
      if(t && dist2(m,t)<140**2 && job.ready<=this.now && v.machines.filter(q=>q.role==='cage').length<5){
        job.town=t.id
        this.start(m,'lock',t,150,81)
        return
      }
      const town=next.find(t=>dist2(m,t)>147**2)
      if(town)job.destination=copy(town)
    }
    this.walk(m,ahead(job.destination,this.now/168,61),105)
  }
  private scavenge(m:Machine){
    const v=this.view,j=this.job(m)
    const yard=v.machines.find(q=>q.role==='yard'&&q.hp)
    const source=j.tow??m
    const mill=yard&&(!v.forge.hp||dist2(source,yard)<dist2(source,v.forge))?yard:v.forge
    if(!mill.hp){
      if(j.tow)this.cease(m)
      return
    }
    if(m.cast?.product==='yard'&&j.tow){
      if(this.now<m.cast.at+m.cast.wind)return
      const shop=this.spawn('yard',m.cast.to,m.ally)
      shop.stores={stock:0,design:j.tow.design}
      this.emit('spark',shop,shop,0,51,89)
      v.wrecks=v.wrecks.filter(q=>q!==j.tow)
      delete j.tow
      delete m.loaded
      delete m.cast
      j.ready=this.now+20
      return
    }
    if(!j.tow && this.now>=j.ready){
      const haul=v.wrecks.filter(q=>!q.owner).sort((a,b)=>dist2(a,m)-dist2(b,m))[0]
      if(haul){j.tow=haul;haul.owner=m.id}
    }
    if(!j.tow){this.walk(m,ahead(mill,m.id+this.now/107,83),96);return}
    if(!m.loaded){
      this.walk(m,j.tow,165)
      if(dist2(m,j.tow)<23**2){
        m.loaded=true
        this.emit('mend',m,j.tow,0,20,19)
        if(v.delivered>=4&&!yard&&dist2(m,mill)>450**2&&
          !v.machines.some(q=>q.cast?.product==='yard')&&
          v.wrecks.some(w=>w!==j.tow&&dist2(w,m)<285**2)){
          const site=ground(this.b,ahead(m,facing(mill,m),77))
          if(!this.b.frontier!.towns.some(t=>dist2(site,t)<158**2)){
            Object.assign(j.tow,offset(m,0,19))
            this.start(m,'build',site,159,68)
            m.cast!.product='yard'
          }
        }
      }
    }else{
      this.walk(m,mill,104)
      Object.assign(j.tow,offset(m,0,19))
      if(dist2(m,mill)<45**2){
        const scrap=j.tow
        v.wrecks=v.wrecks.filter(w=>w!==scrap)
        delete j.tow
        delete m.loaded
        const stores=mill.stores??v
        stores.stock++
        if(scrap.design)stores.design=scrap.design
        if(mill===v.forge){
          v.delivered++
          v.level=v.delivered>=6?3:v.delivered>=2?2:1
        }
        this.emit('mend',mill,m,0,42,57)
        if(mill.hp<mill.max)mill.hp=Math.min(mill.max,mill.hp+16)
        j.ready=this.now+36
      }
    }
  }
  private fabricate(m:Machine){
    const v=this.view,j=this.job(m),stores=m.stores??v
    if(!m.cast && stores.stock>=2 && this.now>=j.ready){
      const active=v.machines.filter(q=>q.hp&&q.origin==='forge')
      if(active.length>=14)return
      const p=ground(this.b,ahead(m,(v.delivered*2.4+1)%6,142))
      j.build=stores.design??(m===v.forge&&v.level===3?'wyrm':'walker')
      delete stores.design
      this.start(m,'build',p,135,58)
      m.cast!.product=j.build
      stores.stock-=2
    }else if(m.cast && this.now>=m.cast.at+m.cast.wind){
      const product=this.spawn(j.build!,m.cast.to,m.ally,'forge')
      if(product.role==='sentinel')product.learned='shield'
      this.emit(m.ally?'freedom':'spark',product,m.cast.to,0,49,55)
      j.ready=this.now+62
      delete m.cast
      delete j.build
    }
  }

  private hostile(m:Machine,p:Victim|Mob){
    if(!p.hp||p===m)return false
    if(!('id' in p)){
      const game=this.b.game
      if(m.ally && p.side===0){
        const seat='formation' in p?p.captain??0:game.ownerOf(p)
        if(game.kingdoms!=='war'||seat===this.commander(m))return false
      }
      if('formation' in p)return !p.captive
      return !p.back && (this.view.flight===undefined || p!==game.captain(this.passenger))
    }
    if(p.hardware)return (p as Machine).ally!==m.ally
    // Neither faction wakes a different undiscovered encounter. Captured
    // machines recognise Ember, friendly militias and bound revenants.
    if(p.citadel)return this.b.journey!.walking.discovered
    if(!m.ally)return !!p.militia?.friendly||!!p.undead?.ally
    const horde=this.b.frontier?.horde
    return !p.undead?.ally && !p.militia?.friendly && p.id!==this.b.journey!.dragon.mother &&
      !(p.id===horde?.mountain && horde.drum===undefined)
  }
  private seek(m:Machine,r:number){
    let best=r*r,target:Victim|Mob|undefined
    const add=(p:Victim|Mob)=>{
      const d=dist2(p,m)
      if(d<best&&this.hostile(m,p)){target=p;best=d}
    }
    for(const h of this.b.game.fighters)add(h)
    this.b.game.army.nearby(m,r,add)
    for(const p of this.b.creatures)add(p)
    if(!m.ally)for(const p of this.view.machines)if(p.ally)add(p)
    return target
  }
  private blast(m:Machine,c:Pulse){
    const b=this.b,overload=c.kind==='fuse',shot=c.kind==='shot',reflect=c.kind==='reflect'
    const power=overload?132:reflect?32:shot?18:c.kind==='scorch'?54:c.kind==='recall'?133:39
    const hit=(p:Victim|Mob)=>{
      if(!p.hp||p===m||dist2(c.to,p)>c.r*c.r)return
      if(!this.hostile(m,p)&&!((reflect||overload)&&'hardware' in p&&p.hardware&&!m.ally))return
      if('back' in p)b.game.hitHero(p,m,power,shot?4:14,shot||reflect?'projectile':'special')
      else if('formation' in p)b.fight.hurt(p,power,m)
      else if(p.hardware && (p as Machine).ally){
        p.hp=Math.max(0,p.hp-power)
        p.hit=.18
        if(!p.hp)this.death(p)
      }else if(m.ally)b.game.asCaptain(this.commander(m),()=>b.wild.damage(p,power,0,false,false,undefined,false,false,m))
      else b.wild.clash(p,power,m)
    }
    for(const h of b.game.fighters)hit(h)
    b.game.army.nearby(c.to,c.r,hit)
    for(const p of b.creatures)hit(p)
    if(!m.ally)for(const p of [...this.view.machines])if(p.ally)hit(p)
    if(overload){
      m.hp=0
      if(m.ally)this.death(m)
    }
  }
  private fight(m:Machine){
    const j=this.job(m),v=this.view
    if(m.learned==='repair'&&this.now>=(j.repairAt??0)){
      const scrap=v.wrecks.find(q=>!q.owner&&q.design&&dist2(q,m)<289**2)
      if(scrap&&v.machines.filter(q=>q.origin==='fleet').length<14){
        const copy=this.spawn(scrap.design!,scrap,m.ally,'fleet')
        copy.hp=copy.max*.6
        this.emit('mend',m,copy,0,56,51)
        this.emit('spark',copy,copy,0,40,63)
        v.wrecks.splice(v.wrecks.indexOf(scrap),1)
        j.repairAt=this.now+264
      }
    }
    if(m.role==='walker'&&m.hp<m.max*.33 && m.ruptured===undefined){
      m.ruptured=this.now
      this.start(m,'fuse',m,124,147)
      this.news('fuse',m)
    }
    if(m.cast){
      const c=m.cast
      if(c.kind==='fuse'){
        const target=this.seek(m,330)
        if(target)this.walk(m,target,80)
        c.to=copy(m)
      }
      if(this.now>=c.at+c.wind){
        if(c.kind==='scan'){
          v.marked=c.to
          this.markedAt=this.now
          const ship=v.machines.find(q=>q.hp&&q.role==='harvester'&&!q.loaded)
          if(ship)this.job(ship).destination=copy(c.to)
        }else this.blast(m,c)
        delete m.cast
        j.ready=this.now+(m.role==='mother'?97:62)
      }
      return
    }
    // On a rescue run the machines can scout the prison for you. Break
    // occupied pods first, even if a sentry is closer than the prisoner.
    const captain=this.commander(m)
    const mode=captain===this.forgeCaptain?v.mode:'escort'
    const hunt=m.ally&&mode==='hunt'&&v.mother.hp
    if(hunt && dist2(m,v.mother)<245**2)v.fleet=true
    const prisoner=hunt?v.machines.find(q=>q.hp&&q.role==='cage'&&q.prisoner?.slot!==undefined):undefined
    const anchor=m.ally?(hunt?prisoner??v.mother:mode==='guard'?v.forge:this.b.game.captain(captain)):
      m.role==='probe'?v.machines.find(s=>s.hp&&s.role==='harvester')??v.mother:
      m.origin==='forge'?(v.machines.find(q=>q.hp&&q.role==='yard'&&
        (!v.forge.hp||dist2(q,m)<dist2(v.forge,m)))??v.forge):v.mother
    const target=prisoner&&dist2(prisoner,m)<381**2?prisoner:this.seek(m,m.role==='mother'?363:381)
    const distance=dist2(anchor,m)
    if(target && (fixed(m.role)||!m.ally||distance<600**2||dist2(target,m)<158**2)){
      if(m.role!=='sentinel'||(m.shield??0)<this.now)m.dir=facing(m,target)
      if(m.role==='sentinel'&&this.now>=j.ready-31)m.shield=this.now+23
      const melee=m.role==='walker',reach=melee?92:m.role==='wyrm'?308:220
      if(!fixed(m.role)&&dist2(target,m)>reach**2)this.walk(m,target,melee?113:136)
      else if(j.ready<=this.now){
        if(m.role==='probe')this.start(m,'scan',target,40,46)
        else if(m.role==='mother')this.start(m,'pulse',target,71,116)
        else if(melee)this.start(m,'shock',target,49,89)
        else if(m.role==='wyrm')this.start(m,'scorch',target,47,98)
        else this.start(m,'shot',target,30,47)
      }
    }else if(!fixed(m.role)){
      const p=ahead(anchor,m.id+this.now/230,m.ally?92:156)
      if(m.ally&&distance<158**2&&m.role==='walker')return
      this.walk(m,p,m.ally?235:114)
    }
  }
  horn(){
    const v=this.view
    if(!v.forge.ally||!v.forge.hp||this.partnerForge)return
    const squad=v.machines.filter(q=>q.hp&&q.ally&&this.commander(q)===this.forgeCaptain&&(q.role==='walker'||q.role==='wyrm'))
    const targets=this.b.creatures.filter(m=>this.hostile(v.forge,m)&&dist2(m,this.h)<540**2)
      .sort((a,b)=>dist2(a,this.h)-dist2(b,this.h))
    // One pulse from the forge and one per surviving combat chassis.
    const beacon=this.emit('recall',v.forge,this.h,0,58,166)
    Object.assign(beacon,copy(this.h))
    for(const [i,m] of [v.forge,...squad].entries()){
      const target=targets[i%Math.max(1,targets.length)]??ahead(this.h,this.h.dir+(i%3-1)*.36,135+48*i)
      const cue=this.emit('recall',m,target,28+i*7,29,92)
      Object.assign(cue,offset(target,31,-220))
      this.strafes.push(cue)
    }
  }

  private track(){
    const v=this.view,h=this.h
    if(!v.discovered)return
    const rescue=v.machines.find(m=>m.hp&&((m.tag??-1)>=0 || m.prisoner?.slot!==undefined))
    const forge=v.foundry && v.forge.hp && !v.forge.ally
    const sky=v.fleet && v.mother.hp
    const yard=v.machines.find(q=>q.hp&&q.stores?.known)
    const target=rescue??(yard&&(!v.forge.hp||dist2(h,yard)<360**2)?yard:
      sky&&(!forge||dist2(h,v.mother)<dist2(h,v.forge))?v.mother:
      forge||v.forge.ally&&v.forge.hp?v.forge:undefined)
    v.trail=target&&copy(target)
  }

  advance(){
    const v=this.view,b=this.b
    if(v.effects.length)v.effects=v.effects.filter(e=>this.now<e.at+e.wind+e.life)
    if(v.marked&&this.now-this.markedAt>180)delete v.marked
    const rider=b.game.captain(this.passenger)
    if(v.gate&&(b.game.kingdoms?(!rider.hp||rider.back||dist2(rider,v.mother)>505**2):!this.nearby(v.mother,505))){
      delete v.gate
      this.escapees.clear()
    }
    for(const queue of [this.reflected,this.strafes]){
      while(queue.length&&this.now>=queue[0].at+queue[0].wind){
        const c=queue.shift()!
        const actor=v.machines.find(q=>q.id===c.id)
        if(actor?.hp)this.blast(actor,c)
      }
    }
    if(this.now%30===0&&(v.forge.hp||v.machines.some(m=>m.role==='yard'&&m.hp))){
      for(const p of b.buildings){
        if(p.hp){this.ruins.delete(p);continue}
        if(!p.vacant&&!this.ruins.has(p)){this.ruins.add(p);this.debris(p)}
      }
    }
    for(const m of [...v.machines]){
      if(!m.hp)continue
      if(m.stores&&(m.ally||this.nearby(m,460)))m.stores.known=true
      if(this.nearby(m,460)){
        if(m.origin==='forge')v.foundry=true
        else v.fleet=true
        v.discovered=true
      }
      if(m.ally)m.hit=Math.max(0,m.hit-1/30)
      if(!m.ally && m.role!=='cage' && !b.wild.free(m)){
        if(m.loaded||m.cast?.kind==='lock')this.cease(m)
        continue
      }
      switch(m.role){
        case 'relay':break
        case 'yard':case 'forge':this.fabricate(m);break
        case 'drone':this.scavenge(m);break
        case 'harvester':if(v.mother.hp)this.harvest(m);else this.fight(m);break
        case 'cage':{
          const s=m.prisoner
          if(s?.slot!==undefined){
            const u=b.units(0)[s.slot]
            if(!u.hp||u.serial!==s.serial){delete m.prisoner;m.hp=0;break}
            u.stun=.21
            u.moving=false
            Object.assign(u,copy(m))
          }
          if(m.cast?.product&&s&&this.now>=m.cast.at+m.cast.wind){
            const copy=this.spawn(m.cast.product,m.cast.to,false,'fleet')
            copy.learned=m.learned
            this.emit('spark',copy,copy,0,39,69)
            delete m.cast
          }
          break
        }
        default:this.fight(m)
      }
    }
    this.track()
  }

  trial(id:HarvestTrial){
    const v=this.view,h=this.h,b=this.b,j=b.journey!,ship=v.machines.find(m=>m.role==='harvester')!
    this.scripted=true
    const at=(p:Vec)=>Object.assign(h,ground(b,copy(p)))
    const squad=(...kinds:Kind[])=>kinds.forEach((k,i)=>this.allyRank(k,ahead(h,2.5+i*.42,57+i%2*21)))
    const scout=v.machines.find(m=>m.role==='probe')!
    if(id==='abduction'){
      at(offset(v.mother,-630,159))
      Object.assign(ship,offset(h,151,-36))
      this.job(ship).destination=copy(ship)
      this.job(ship).ready=134
      Object.assign(scout,offset(h,-143,-115))
      h.dir=facing(h,ship)
      squad('shield','archer')
    }else if(id==='prison'){
      at(offset(v.mother,-239,115))
      squad('knight','shield','archer','healer')
      const captain=b.units(0)[0]
      j.legion.feat(captain,'impale')
      const standard=j.legion.view!
      standard.name=standard.story[0].name='Rowan'
      this.imprison({kind:captain.kind,name:standard.name,slot:captain.slot,serial:captain.serial},ship)
      h.dir=facing(h,v.mother)
    }else if(id==='mirror'){
      at(offset(v.mother,-600,45))
      const mirror=v.machines.find(m=>m.role==='sentinel')!
      Object.assign(mirror,offset(h,164,0),{dir:Math.PI,shield:151})
      this.job(mirror).ready=157
      Object.assign(ship,offset(v.mother,182,167))
      Object.assign(scout,offset(v.mother,146,159))
      this.job(ship).destination=copy(ship)
      h.weapon=b.teams[0].plan.weapon='bow'
      h.invuln=0
      h.dir=0
    }else{
      at(offset(v.forge,-197,146))
      h.dir=facing(h,v.forge)
      v.stock=2;v.delivered=2;v.level=2
      if(id==='foundry')squad('pike','rifle','healer')
      if(id==='fuse'){
        const tank=this.spawn('walker',offset(h,150,2))
        tank.hp=85
        this.spawn('walker',offset(h,300,88))
        squad('shield','rifle','pike','healer')
      }
      if(id==='uprising'){
        this.spawn('walker',offset(h,36,-91))
        this.spawn('wyrm',offset(h,-136,42),false,'forge')
        this.bindForge()
        v.foundry=true
        v.level=3
        v.delivered=6
        Object.assign(ship,offset(h,342,-46))
        this.job(ship).destination=copy(h)
        Object.assign(scout,offset(h,274,73))
        for(let i=0;i<3;i++)this.spawn('sentinel',offset(h,308+i*42,-124+i*90))
      }
    }
    b.survey[0].refresh(b,0)
  }
}

export function panel(v:HarvestView,h:Vec){
  const close=(role:Hardware,r:number)=>v.machines.filter(m=>m.role===role&&m.hp&&dist2(h,m)<r*r)
    .sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
  const ship=v.mother.hp && v.boardingAllowed!==false?close('harvester',251):undefined
  const board=ship && (ship.loaded || ship.cast?.kind==='lock' || dist2(h,v.mother)>260**2)
  return close('cage',94)??(v.forge.ally?undefined:close('forge',133))??(board?ship:undefined)
}
