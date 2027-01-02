import { diagnostics } from './diagnosticHooks'
import { stream } from './atlas'
import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Bell, Dead, DeadRole, Grave, Memory, Rite, RiteCue, UnlivingView } from './afterlife'
import { boundCaller, graveRole, hearseCapacity, mobileDead } from './afterlife'
import { Blackguard, type Escort } from './blackguard'
import { BloodMoon } from './bloodMoon'
import { EternalCrown, riteTargets } from './eternalCrown'
import { machine, TYPES, type Bite, type Kind, type Mob } from './content'
import { CAMPS, FIELD, MID, clamp, dist2, facing, homeSign, type Side, type Vec } from './model'
import { bankMeeting, summonStation } from './mountedOrders'
import { watchRadius } from './townDefense'
import { isWater } from './map'
import { inside, layout } from './rampart'
import { breachGoal, breachTarget } from './breach'
import { followContact } from './fieldCommand'
import { ground } from './raids'
import { localTroop } from './stand'
import { wildPlaces } from './wilderness'
import { Parish } from './parish'

const hp:Record<DeadRole,number>={ghoul:51,revenant:128,knight:316,caller:173,giant:780,king:950,dragon:650,wagon:152,standard:95,anchor:425}
const xy=({x,y}:Vec)=>({x,y})
const offset=(p:Vec,d:number,r:number)=>({x:p.x+r*Math.cos(d),y:p.y+r*Math.sin(d)})
const bones:Partial<Record<Mob['kind'],Kind>>={wolf:'wolfRider',invader:'orc',chief:'furyAxe',raider:'outrider',
  drake:'fireDrake',guard:'shield',colossus:'giant',overlord:'knight'}
type Haul={load:Grave[]; next:number; stop?:Grave}

// The kingdom and the player draw from one battlefield. A claimed grave can
// still be saved until the cart reaches it. Cargo exists only on that cart.
export class Unliving {
  readonly guard:Blackguard
  private readonly firstCrown:EternalCrown
  private secondCrown?:EternalCrown
  get crown(){
    return this.b.game.visitingPartner ? this.secondCrown??=new EternalCrown(this.b,this) : this.firstCrown
  }
  readonly parish:Parish
  readonly eclipse:BloodMoon
  readonly view:UnlivingView
  private cargo=new Map<number,Haul>()
  private fallen=new WeakMap<Infantry,number>()
  private memorial=new WeakSet<Mob>()
  private serial=0
  private oath=60000
  private mother?:number
  private retreat=false
  private newsUntil=0
  constructor(private b:Basin){
    this.guard=new Blackguard(b,this)
    this.firstCrown=new EternalCrown(b,this)
    this.view={bells:[],graves:[],allies:[],cues:[],crown:this.crown.view,anchorKnown:false,returns:0,discovered:false}
    this.parish=new Parish(b,this)
    this.eclipse=new BloodMoon(b,this)
  }
  private get now(){return this.b.game.tick}
  get expanding(){return !!this.b.journey?.memory||this.view.capacity!==undefined}
  // Create the retinue after the save graph is seeded. Loading an older
  // campaign must not add guards to a caller who already lost them.
  mobilize(){
    if(this.view.capacity!==undefined)return
    this.view.capacity=hearseCapacity
    const host=this.hostiles,caller=host.find(m=>m.undead.role==='caller'&&m.undead.home===0)
    if(!caller||caller.undead.born!==0||host.some(m=>m.undead.escort===caller.id))return
    for(let i=0;i<5;i++){
      const soldier=this.spawn(i===4?'giant':'revenant',offset(caller,i*2.4,i<3?54:125),0)
      if(i<3)soldier.undead.escort=caller.id
    }
  }
  private get hero(){return this.b.game.heroes[0]}
  get hostiles(){return this.b.creatures.filter((m):m is Dead=>!!m.hp && !!m.undead)}
  mobile(m:Dead){
    return mobileDead(m,this.view.bells,this.b.game.seatId)
  }
  get hasMobile(){return this.view.allies.some(m=>this.mobile(m))}
  /** A summoned guard still occupies one army place while stationed at a bell.
   * Never compare this number to the lifetime first-enlistment counter. */
  ranks(){
    const b=this.b,r=b.realms,h=b.game.heroes[0],roster=b.units(0)
    const summoned=this.view.allies.reduce((n,m)=>n+Number(m.hp>0&&(!r||(m.undead.captain??0)===b.game.seatId)),0)
    const ordinary=r?r.population()+Number(h.hp>0&&h.slot>=0):b.game.army.count(h)
    const reserved=b.frontier?.view.fellowship?.filter(c=>{
      const unit=roster[c.index]
      return unit&&!unit.hp&&unit.slot!==h.slot&&(!r||r.mine(unit))
    }).length??0
    return {used:ordinary+reserved+summoned,limit:r?.limit??b.fieldLimit(0),summoned}
  }
  vacancies(){
    const {used,limit}=this.ranks()
    return Math.max(0,limit-used)
  }
  enemiesOf(owner:Side){
    return this.b.game.kingdoms==='war'?this.view.allies.filter(m=>m.hp>0&&(m.undead.captain??0)!==owner):[]
  }
  damage(m:Dead,power:number,source:Vec){
    if(!m.hp||!m.undead.ally||power<=0)return false
    this.b.wild.clash(m,power,source)
    return !m.hp
  }
  converted(u:Infantry){
    return !u.side&&!!(this.b.realms?this.b.realms.undying(u.captain??0):this.b.journey?.founding?.undying)
  }
  selected(ids?:number[]){
    if(!ids?.length||this.b.journey!.banners?.summonPost())return []
    const picked=new Set(ids)
    return this.view.allies.filter(m=>picked.has(m.id)&&this.mobile(m))
  }
  regroup(){
    for(const m of this.view.allies)if(this.mobile(m))delete m.undead.command
  }
  occupied(p:Vec){return this.view.bells.some(t=>t.state==='black' && dist2(p,t)<2**2)}
  threat(p:Vec){
    return this.view.bells.some(t=>dist2(p,t)<2**2 && (t.state==='black' ||
      t.state==='blight' && this.hostiles.some(m=>dist2(m,p)<490**2)))
  }
  emit(kind:Rite,p:Vec,q:Vec,wind:number,live:number,radius:number,ally=false):RiteCue{
    const cue:RiteCue={...xy(p),kind,at:this.now,tx:q.x,ty:q.y,wind,live,radius,ally}
    if(ally&&this.b.game.partner){
      if(p===this.b.game.heroes[0])cue.captain=this.b.game.seatId
      else if('undead' in p)cue.captain=(p as Dead).undead?.captain
      else if('formation' in p)cue.captain=(p as Infantry).captain
      else if('captain' in p)cue.captain=(p as Bell).captain
      else cue.captain=this.b.game.actingCaptain
    }
    const list=this.view.cues
    if(list.length>=132)list.shift()
    list.push(cue)
    return cue
  }
  recordFront(state:'loaded'|'intercepted'|'delivered'|'raised'|'conquered'|'liberated'|'sortie'|'retreated'|'battlefront',
    bell:Bell, count:number, grave?:Grave, from?:number){
    diagnostics.get(this.b.game)?.add('events',{tick:this.now,kind:'necromancy',state,town:bell.town,id:bell.id,
      count,grave:grave?.id,side:grave?.side,unit:grave?.kind,from})
  }
  news(kind:string,name?:string){
    if(this.now<this.newsUntil && kind==='found')return
    this.view.last={kind,name,at:this.now}
    this.newsUntil=this.now+180
  }

  dawn(){
    const b=this.b,j=b.journey!, roll=stream(b.worldSeed^0x350ac),start=b.sites[0]
    this.mother=j.dragon.mother
    const avoid=[...wildPlaces(),...b.sites], left=start.x<MID.x
    // The opening starts well outside Ashwick. Keep the entire procession,
    // including the wagon ahead of the king, off the first fight.
    const rescue=b.frontier?.view.rescue
    let best=-Infinity,site:Vec=start
    for(let i=0;i<170;i++){
      const p=offset(start,roll()*Math.PI*2,1330+roll()*1290)
      p.x=clamp(p.x,left?480:MID.x+540,left?MID.x-540:FIELD.width-480)
      p.y=clamp(p.y,480,FIELD.height-480)
      const score=Math.min(1,dist2(p,start)/1450**2,dist2(p,j.regalia)/1220**2,
        rescue ? Math.min(dist2(p,b.game.heroes[0]),dist2(p,rescue))/1250**2 : 1,
        dist2(p,j.dragon.nest)/1250**2,...CAMPS.map(q=>dist2(p,q)/1240**2),...avoid.map(q=>dist2(p,q)/570**2))
      if(score>best){site=p;best=score}
      if(best===1)break
    }
    const root=this.parish.bell(site,-1)
    root.state='black'
    this.spawn('anchor',{x:site.x+63,y:site.y+4},0)
    this.spawn('king',offset(site,2.5,92),0)
    this.spawn('caller',offset(site,.8,108),0)
    for(let i=0;i<5;i++)this.spawn(i===3?'revenant':'ghoul',offset(site,i*1.43,133),0)
    // The first procession was on the road before the adventurer arrived.
    const road=facing(site,start),field=offset(site,road,655)
    this.spawn('wagon',offset(site,road,368),0)
    for(const [i,k] of (['shield','pike','archer','warrior','knight','axe','wolfRider'] as const).entries())
      this.remember(ground(b,offset(field,i*2.4,24+i*14)),k,{gear:i%2})
  }

  spawn(role:DeadRole,p:Vec,home:number,ally=false,memory?:Memory):Dead{
    const pos=ground(this.b,xy(p)),life=hp[role]+(memory?.gear??0)*7
    const kind=role==='dragon'?'drake':role==='giant'?'colossus':role==='king'||role==='caller'?'caller':
      role==='anchor'||role==='wagon'||role==='standard'?'guard':'zombie'
    const base:Mob=ally?{...pos,id:++this.oath,dir:0,kind,hp:life,max:life,mark:-1,hit:0}:this.b.wild.roamer(kind,pos,life)
    const m:Dead=Object.assign(base,{undead:{role,home,ally,born:this.now,memory}})
    if(ally){
      if(this.b.game.partner)m.undead.captain=this.b.game.seatId
      this.view.allies.push(m)
    }
    else if(role==='king')this.view.king=m.id
    else if(role==='anchor')this.view.anchor=m.id
    else if(role==='wagon')this.cargo.set(m.id,{load:[],next:0})
    else if(role==='knight'){
      const flag=this.spawn('standard',offset(m,-.65,69),home)
      flag.undead.leader=m.id
    }
    return m
  }
  remember(p:Vec,kind:Kind,info:Partial<Memory>={}){
    const g:Grave={...xy(p),gear:0,side:-1,...info,kind,at:this.now,id:++this.serial}
    if(g.side===0&&this.b.game.partner)g.captain??=this.b.game.seatId
    const list=this.view.graves
    if(list.length>=144){
      const expired=list.find(v=>!v.name && !v.vesper && !v.claimed)
      if(expired)this.bury(expired)
      else this.bury(list[0])
    }
    list.push(g)
    return g
  }
  record(u:Infantry){
    if(this.fallen.get(u)===u.serial || machine(u.kind))return
    const entrusted=this.b.journey?.relics?.loss(u)
    if(this.b.companion(u)&&!entrusted)return
    this.fallen.set(u,u.serial)
    const b=this.b,q=b.bites.find(v=>v.side===u.side&&v.slot===u.slot)
    if(q && q.bell===undefined&&!entrusted)return
    const v=b.journey!.legion.view, captain=!u.side && v?.captain===u.slot?v:undefined
    const k=b.journey!.guilds?.member(u)
    const officer=k?.officer?b.journey!.guilds.memory(k):undefined
    const company=!u.side?v?.companies?.find(c=>c.captain?.serial===u.serial&&c.captain.slot===u.slot):undefined
    const name=entrusted??captain?.name??company?.captain?.name??officer?.name
    // Ordinary undead crumble. Named veterans still leave their one memory.
    if((this.converted(u)||u.kind==='graveKnight')&&!name)return
    const g=this.remember(u,u.kind,{name,captain:u.captain,drill:captain?.drills[0]??company?.drill??officer?.drill??(entrusted?'sky':undefined),
      town:k?.town??company?.home,color:captain?.color??company?.color,
      serial:u.serial,side:u.side,gear:b.teams[u.side].gear??0})
    if(q?.bell!==undefined)this.raise(g,g,false,q.bell)
  }
  // The orchard brought this same soldier home. A later wound is a new event.
  revived(u:Infantry){this.fallen.delete(u)}
  bury(g:Grave){
    const list=this.view.graves,i=list.indexOf(g)
    if(i<0)return false
    list.splice(i,1)
    return true
  }
  burn(at:Vec,r:number){
    for(const g of [...this.view.graves])if(dist2(g,at)<r*r && this.bury(g))
      this.emit('burn',g,g,0,29,g.vesper?67:24)
  }
  raise(g:Grave,p:Vec,ally:boolean,home:number){
    if(ally&&!this.crown.canRaise(g))return
    if(!this.bury(g))return
    return this.rise(g,p,ally,home)
  }
  reinforce(g:Grave,p:Vec,home:number){return this.rise(g,p,false,home)}
  // Once delivered there is no grave on the ground to take a second time.
  private rise(g:Grave,p:Vec,ally:boolean,home:number){
    const role=graveRole(g)
    const m=this.spawn(role,p,home,ally,g)
    const bell=!ally&&this.view.bells.find(t=>t.id===home)
    if(bell)this.recordFront('raised',bell,1,g)
    this.emit('raise',m,m,0,45,role==='dragon'?83:39,ally)
    if(g.name && !g.vesper){
      this.b.journey!.legionFor(g).remembrance(g.name,ally?'returned':'stolen')
      if(!ally)this.news('stolen',g.name)
    }
    return m
  }
  bite(u:Infantry,m:Dead){
    const b=this.b
    if(!u.hp || this.converted(u) || b.companion(u) || machine(u.kind) || TYPES[u.kind].major || TYPES[u.kind].air ||
      b.bites.some(v=>v.side===u.side&&v.slot===u.slot) || b.fight.ward(u.side,u))return
    b.bites.push({side:u.side,slot:u.slot,by:m.id,bell:m.undead.home,left:8})
    this.emit('bite',m,u,0,47,25)
    if(!u.side && dist2(u,this.hero)<450**2)this.news('bite')
  }
  cured(u:Infantry,q:Bite){
    if(!u?.hp || this.converted(u) || u.recovering || this.b.units(q.side).some(v=>v.hp && TYPES[v.kind].attack==='heal' && dist2(u,v)<104**2) ||
      this.view.bells.some(t=>t.state==='free' && dist2(t,u)<216**2) ||
      this.b.journey!.stand.friends.some(m=>m.hp && m.militia && localTroop(this.b.frontier!.towns[m.militia.town],m.militia.slot)==='healer' && dist2(m,u)<125**2)){
      if(u?.hp)this.emit('purify',u,u,0,35,26,true)
      return true
    }
    return false
  }
  death(m:Mob){
    if(this.memorial.has(m))return
    this.memorial.add(m)
    const d=m.undead,b=this.b,v=this.view
    if(!d){
      const guard=m.militia,kind=guard?localTroop(b.frontier!.towns[guard.town],guard.slot):bones[m.kind]
      if(kind){
        const vesper=this.mother===m.id
        if(vesper && b.journey!.dragon.warden)return
        this.remember(m,kind,{vesper,name:vesper?'Vesper':undefined,town:guard?.town})
      }
      return
    }
    const nearby=dist2(m,b.game.nearestHero(0,m))<640**2
    if(d.role==='wagon'){
      const w=this.cargo.get(m.id),home=v.bells.find(t=>t.id===d.home)
      if(home?.state==='black'&&this.expanding)home.rebuild=this.now+45*60
      for(const [i,g] of (w?.load??[]).entries()){
        const p=offset(m,i*2.39,48)
        this.view.graves.push({...g,...p,at:this.now,claimed:undefined})
        if(home)this.recordFront('intercepted',home,1,g)
        this.emit('sever',m,p,0,32,34,true)
      }
      if(w?.stop)delete w.stop.claimed
      this.cargo.delete(m.id)
      if(nearby){
        if(home){
          home.known=true
          if(!home.id)v.anchorKnown=true
          this.emit('return',m,home,0,77,65)
        }
        this.news('spill')
      }
    }
    if(d.role==='standard'){
      const knight=this.hostiles.find(q=>q.id===d.leader)
      if(knight){
        knight.undead.broken=true
        this.guard.interrupt(knight)
        if(knight.undead.memory?.name && nearby){
          b.game.asCaptain(b.wild.lastAttacker(m)??b.game.claimant(m),()=>{b.teams[0].horn=100})
          this.news('hear',knight.undead.memory.name)
        }
      }
    }
    if(d.role==='king'){
      delete v.king
      this.retreat=false
      if(!this.firstCrown.view.stage && !this.secondCrown?.view.stage && !v.relic)v.relic=xy(m)
      if(v.anchor!==undefined){
        v.rebirth=this.now+60*29
        this.emit('return',m,v.bells[0],0,123,80)
        if(v.discovered||nearby){v.anchorKnown=true;v.bells[0].known=true;this.news('return')}
      }else if(nearby)this.news('ruin')
    }
    if(d.role==='anchor'){
      if(nearby){v.bells[0].known=true;v.anchorKnown=true}
      delete v.anchor
      delete v.rebirth
      if(nearby)this.news(v.king===undefined?'ruin':'sever')
    }
    this.emit('fall',m,m,0,d.role==='king'?104:32,d.role==='king'?125:m.max>300?71:26,d.ally)
  }
  horn(){
    const b=this.b
    if(b.journey?.founding?.undying){
      const h=this.hero
      this.emit('ward',h,h,0,55,340,true)
      b.game.army.nearby(h,340,u=>{
        if(!u.hp||!this.converted(u)||b.realms&&!b.realms.mine(u))return
        u.hp=Math.min(TYPES[u.kind].hp,u.hp+32)
      },0)
      for(const a of this.view.allies){
        if(!a.hp||dist2(h,a)>340**2||b.realms&&(a.undead.captain??0)!==b.game.seatId)continue
        a.hp=Math.min(a.max,a.hp+32)
      }
    }
    const k=this.hostiles.find(m=>m.undead.role==='knight' && m.undead.memory?.name &&
      m.undead.memory.side===0 && (!b.realms||(m.undead.memory.captain??0)===b.game.seatId) &&
      dist2(m,this.hero)<=360**2)
    if(!k)return false
    if(!k.undead.broken){
      this.emit('recall',this.hero,k,0,45,51,true)
      k.undead.pause=this.now+143
      this.news('banner',k.undead.memory?.name)
      return true
    }
    if(!this.crown.recall())return false
    this.guard.interrupt(k)
    const sworn=this.spawn('knight',k,k.undead.home,true,k.undead.memory)
    k.hp=0
    this.memorial.add(k)
    this.emit('recall',this.hero,sworn,0,69,85,true)
    if(k.undead.memory?.name)this.b.journey!.legionFor(k.undead.memory).remembrance(k.undead.memory.name,'returned')
    this.news('soul',k.undead.memory?.name)
    return true
  }
  moon(warning?:number,town?:number){
    if(this.b.journey?.opening)return this.eclipse.warn(warning,town)
    if(!this.view.bells.some(t=>t.state==='black'))return
    this.view.blood=this.now+60*45
    if(this.view.discovered)this.news('moon')
  }

  private walk(m:Dead,goal:Vec,speed:number){
    const q=this.b.navigation.roam(m,goal),gap=Math.sqrt(dist2(q,m))
    if(gap<2)return
    m.dir=facing(m,q)
    Object.assign(m,ground(this.b,offset(m,m.dir,Math.min(speed/30,gap))))
    m.undead.moving=true
  }
  carriage(serial:number){
    for(const [id,haul] of this.cargo)if(haul.load.some(g=>g.side===0&&g.serial===serial))
      return this.b.creatures.find(m=>m.hp&&m.id===id)
  }
  private collect(m:Dead,t:Bell){
    const v=this.view,w=this.cargo.get(m.id)!,d=m.undead
    d.moving=false
    if(!this.b.wild.free(m) || this.now<w.next)return
    if(t.state!=='black'){m.hp=0;return}
    if(w.stop && !v.graves.includes(w.stop))delete w.stop
    if(!w.stop && w.load.length<(this.view.capacity??5)){
      let cost=Infinity
      for(const g of v.graves){
        if(g.claimed!==undefined)continue
        const score=dist2(m,g)/(g.name?9:1)
        if(score<cost && (!w.load.length||score<(this.expanding?520:280)**2)){cost=score;w.stop=g}
      }
      if(w.stop)w.stop.claimed=m.id
    }
    const target=w.stop??t
    if(dist2(m,target)>45**2){
      this.walk(m,target,this.parish.cartSpeed(t)*(v.blood?1.5:1)*(w.load.length?.84:1))
      return
    }
    if(w.stop){
      const g=w.stop
      if(this.bury(g)){
        this.emit('siphon',g,m,0,34,23)
        w.load.push(g)
        this.recordFront('loaded',t,w.load.length,g)
        d.cargo=w.load.length
        w.next=this.now+(this.expanding?28:43)
      }
      delete w.stop
    }else if(w.load.length){
      t.souls+=w.load.length
      this.emit('build',m,t,0,56,99)
      const pile=w.load.splice(0)
      this.recordFront('delivered',t,pile.length)
      this.parish.deliver(t,pile,(g,p)=>this.rise(g,p,false,t.id))
      d.cargo=0
      w.next=this.now+119
    }else w.next=this.now+30
  }
  // The bell state is shared, but the offer depends on the viewing captain.
  snapshot():UnlivingView {
    const crown=this.crown
    const current=crown.view.path===crown.path?crown.view:{...crown.view,path:crown.path}
    return {...this.view,crown:current,choice:this.parish.choice()?.id,ranks:this.ranks()}
  }
  requiresConsent(mercy:boolean,expect?:number|'crown'|'throne',convert?:boolean){
    const b=this.b
    if(!b.game.partner||b.realms||!b.journey?.opening||b.journey.founding?.undying||mercy||
      !this.hero.hp||this.hero.back)return false
    if(expect==='throne')return this.crown.path==='sealed'
    return convert===true&&typeof expect==='number'&&this.parish.choice()?.id===expect&&!this.crown.view.stage
  }
  private decide(mercy:boolean){
    const j=this.b.journey!,v=this.crown.view
    v.path=mercy?'mercy':'undying'
    if(!mercy){
      j.civilization.becomeUndying()
      this.emit('crown',this.hero,this.hero,0,102,198,true)
    }else this.emit('purify',this.hero,this.hero,0,90,152,true)
    const ranks=this.ranks()
    j.report({kind:'immortal',converted:!mercy,troops:ranks.used-ranks.summoned})
  }
  rite(mercy:boolean,expect?:number|'crown'|'throne',graves?:number[],convert?:boolean,approved=false){
    if(!this.hero.hp || this.hero.back)return false
    const b=this.b,j=b.journey!,c=this.crown
    if(!approved&&this.requiresConsent(mercy,expect,convert))return false
    if(expect==='throne'){
      if(c.path!=='sealed'||graves||convert||!j.founding)return false
      this.decide(mercy)
      return true
    }
    if(c.path==='sealed')return false
    const bell=this.parish.choice()
    // A partner can resolve the bell while this captain has the menu open.
    if(expect!==undefined && expect!==(bell?.id??'crown'))return false
    // A live partner, a hearse or a summoner may have spent the previewed
    // bodies. Never silently substitute another grave, even on a wall cast.
    if(graves){
      if(bell)return false
      const current=riteTargets(this.view.graves,this.hero,c.view.stage,mercy,this.vacancies(),b.realms?b.game.seatId:undefined)
      if(graves.length!==current.length || current.some(g=>!graves.includes(g.id)))return false
    }
    if(bell){
      // The conversion is committed only after rechecking this exact bell.
      // Normal bell orders can never silently become a permanent decision.
      const transforms=!!j.opening&&!mercy&&!j.founding?.undying
      if(transforms!==!!convert||transforms&&(expect!==bell.id||!!c.view.stage||!j.founding))return false
      if(transforms)this.decide(false)
      return this.parish.take(bell,mercy)
    }
    return !convert&&c.cast(mercy)
  }
  private ruler(host:Dead[]){
    const v=this.view,root=v.bells[0],king=host.find(m=>m.id===v.king)
    if(v.rebirth && this.now>=v.rebirth && v.anchor!==undefined && root.state==='black'){
      const m=this.spawn('king',offset(root,2,80),0)
      v.returns++
      this.emit('return',root,m,0,95,123)
      delete v.rebirth
      if(v.discovered)this.news('risen')
    }
    // Once exposed, the broken soul tether lets its hunter follow the
    // surviving King even if he was marching on a different settlement.
    v.hunt=king && v.anchorKnown && v.anchor===undefined?xy(king):undefined
    if(!king)return
    const rank=Math.min(3,1+Math.floor(root.souls/10)+v.returns+v.bells.filter(t=>t.id && t.state==='black').length)
    if((king.undead.rank??1)<rank){
      king.max+=180;king.hp+=180
      this.emit('crown',king,king,0,68,109)
    }
    king.undead.rank=rank
    if(v.anchor!==undefined && king.hp<king.max*.34)this.retreat=true
    if(this.retreat && dist2(root,king)<170**2 && v.anchor!==undefined){
      king.hp=Math.min(king.max,king.hp+2)
      if(king.hp===king.max)this.retreat=false
    }
    if(v.anchor===undefined)this.retreat=false
  }
  advance(){
    if(this.b.journey?.memory&&this.view.capacity===undefined){
      if(this.now<=2)this.mobilize()
      else this.view.capacity=hearseCapacity
    }
    const v=this.view,game=this.b.game,host=this.hostiles,root=v.bells[0]
    if(this.b.journey?.opening)this.eclipse.advance()
    if(!root)return
    v.cues=v.cues.filter(q=>this.now<q.at+q.wind+q.live)
    if(v.blood && this.now>=v.blood)delete v.blood
    for(const explorer of this.b.game.fighters)if(!explorer.side && explorer.hp && !explorer.back){
      for(const t of v.bells)if(!t.known && dist2(explorer,t)<462**2){
        t.known=true
        if(!t.id)v.anchorKnown=true
      }
      if(!v.discovered && (host.some(m=>dist2(explorer,m)<427**2) || v.bells.some(t=>t.known))){
        v.discovered=true
        this.news('found')
      }
    }
    if(v.relic){
      const relic=v.relic
      const finder=game.fighters.filter(h=>!h.side&&h.hp&&!h.back&&dist2(h,relic)<87**2&&
          !(game.ownerOf(h)===1?this.secondCrown:this.firstCrown)?.view.stage)
        .sort((a,b)=>dist2(a,relic)-dist2(b,relic))[0]
      if(finder){
        game.asCaptain(game.ownerOf(finder),()=>this.crown.take(relic))
        delete v.relic
      }
    }
    this.ruler(host)
    this.parish.advance(host)
    for(const m of host){
      if(!m.hp)continue
      const d=m.undead,t=v.bells.find(q=>q.id===d.home)??root
      if(d.role==='anchor')continue
      if(d.role==='wagon'){this.collect(m,t);continue}
      if(d.role==='standard'){
        const knight=host.find(k=>k.id===d.leader)
        if(!knight?.hp)m.hp=0
        else if(dist2(knight,m)>88**2)this.walk(m,knight,110)
        continue
      }
      if(d.escort!==undefined){
        const caller=host.find(c=>c.id===d.escort&&c.hp&&c.undead.home===d.home)
        if(caller){
          this.guard.act(m,offset(caller,m.id*2.4,50),caller)
          continue
        }
        delete d.escort
      }
      const goal=this.parish.goal(m,t)
      if(d.role==='king' && this.retreat && this.b.wild.free(m)){
        if(dist2(m,root)>122**2){this.guard.interrupt(m);this.walk(m,root,127);continue}
      }
      this.guard.act(m,goal)
    }
    // One destination per commander. Charging scouts advance along the
    // current latitude until they see a gate or discover the rival camp.
    const charges:Vec[]=[],escorts:Escort[]=[]
    const sieges=new Map<Vec,Escort>()
    const followers=[0,0]
    for(const m of v.allies){
      if(!m.hp){
        if(!this.guard.fatal(m))this.death(m)
        continue
      }
      m.hit=Math.max(0,m.hit-1/30)
      // A caller can itself raise more soldiers or earn kill rewards. Run
      // the entire turn for its summoner, even after that player moves away.
      game.asCaptain(m.undead.captain??0,()=>{
        const bell=boundCaller(m,v.bells)
        if(bell)return this.guard.act(m,bell,bell)
        const j=this.b.journey!,army=j.banners,h=this.hero,cmd=m.undead.command
        if(cmd?.order==='charge'&&cmd.post)followContact(this.b,0,cmd.post)
        const post=army?.summonPost()??(cmd?cmd.post:army?.rally??h.post)
        const order=cmd?.order??(post?'hold':h.order)
        let escort:Escort|undefined
        if(!post)escort=escorts[game.seatId]??=this.guard.escort()
        else if(order==='charge'){
          escort=sieges.get(post)
          if(!escort)sieges.set(post,escort=this.guard.escort(post))
        }
        let station=post??undefined
        if(!station&&order==='follow')station=h
        if(station&&m.undead.role!=='dragon'&&isWater(station,this.b.freeze))station=bankMeeting(m,station)
        if(!station&&order==='charge'&&!charges[game.seatId]){
          const gate=escort?.gap??breachTarget(this.b,0,h)
          charges[game.seatId]=j.peaceAt!==undefined?h:gate?breachGoal(this.b,0,gate,true):
            this.b.teams[0].sightedAt!==undefined?CAMPS[1]:{x:homeSign(0)<0?535:FIELD.width-535,y:h.y}
        }
        const center=station??charges[game.seatId]??h
        const following=order==='follow'&&!post
        const goal=following ? summonStation(center,game.army.marchDirection(game.seatId),followers[game.seatId]++) :
          offset(center,m.id*2.4,51+(m.id%6)*14)
        if(m.undead.role!=='dragon'){
          this.b.constrain(goal,0)
          const gap=escort?.gap,ring=gap&&layout(gap.site,gap.owner)
          // Fold the rear ranks through a breach without sending them
          // back outside or putting the whole formation on the captain.
          if(ring){
            const entered=inside(ring,center)
            for(let i=0;i<3&&inside(ring,goal)!==entered;i++){
              goal.x=(goal.x+center.x)/2
              goal.y=(goal.y+center.y)/2
            }
            if(inside(ring,goal)!==entered)Object.assign(goal,xy(center))
          }
        }
        // Large rear ranks defend their own place in the formation.
        if(following&&dist2(goal,center)>watchRadius**2)station=goal
        this.guard.act(m,goal,station,order,escort)
      })
    }
    v.allies=v.allies.filter(m=>m.hp)
    this.crown.advance()
    if(this.secondCrown?.view.stage)game.asCaptain(1,()=>this.crown.advance())
  }
}
