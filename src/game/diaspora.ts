import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { Infantry } from './army'
import type { Mob, Kind } from './content'
import { MID, dist2, facing, type Side, type Vec } from './model'
import { ground } from './raids'
import { wildPlaces } from './wilderness'
import { aroundAllies, contain, waypoint } from './map'
import { stream } from './atlas'
import { Sorties, type Salvo } from './sorties'
import { volunteer, joinCompany } from './frontierRule'
import type { ArmyTrial } from './warTrial'

export type Craft='machine'|'dragon'|'alien'|'stone'|'storm'|'mirror'|'wolf'|'spirit'|'giant'
export const arms={
  skyaxe:'fireDrake',ironwolf:'wolfRider',mercy:'healer',blink:'outrider',ironwing:'fireDrake',
  steam:'giant',relic:'graveKnight',warden:'warder',garden:'shaman',thunder:'wolfRider',
  glass:'spellblade',bolt:'rifle'
} as const satisfies Record<string,Kind>
export type Hybrid=keyof typeof arms
export type Workshop={
  town:number; crafts:Craft[]; unit:Hybrid; arrived:number; established:number; source?:number
  known:boolean; owner:number; made:number; lessons:number; next:number; legacy?:string; spread?:boolean; call?:number; depart?:number; taught?:Hybrid[]
  routes?:{craft:Craft;wagon?:number;from?:number;at:number;leader?:string}[]
}
export type Caravan=Vec & {
  id:number; to:number; craft:Craft; from?:number; at:number; rescued:boolean; known:boolean
  hp:number; halt:number; dir:number; leader?:string; guided?:boolean; hit?:number
}
export type Kin={
  town:number; kind:Hybrid; born:number; soldier?:number; side?:Side; serial?:number; guard?:number
  honors:number; veteran:boolean; leader?:string; ready:number; cast?:Salvo; revived?:boolean; shield?:number; ward?:number
}
export type DiasporaView={
  houses:Workshop[]; wagons:Caravan[]; members:Kin[]; salvos:Salvo[]
  last?:{what:'arrived'|'trained'|'mastered'|'called'|'ambush'|'saved'|'lost'|'discovered'|'ember'|'full'|'guiding'|'sent'|'revived'|'chorus';at:number;town:number;kind?:Hybrid;name?:string}
  armored?:number; discovered:boolean; trail?:Vec; focus?:number; chorus?:number; united?:number; links:number; nearby?:number
}
const point=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const copy=({x,y}:Vec)=>({x,y})
const safe=(b:Basin,t:FrontierTown)=>!t.danger && !b.journey!.unliving.occupied(t)
export function invention(t:FrontierTown,crafts:Craft[]):Hybrid{
  const has=(k:Craft)=>crafts.includes(k),c=t.culture
  // Two ways of life sometimes meet a third. Existing companies keep the
  // equipment they shipped out with, even when their town changes course.
  if(has('machine') && has('dragon'))return 'ironwing'
  if(has('machine') && has('spirit'))return 'relic'
  if(has('wolf') && has('storm'))return 'thunder'
  const first=crafts[0]
  if(first==='dragon')return c==='forge'?'ironwing':'skyaxe'
  if(first==='giant')return c==='orchard'?'garden':'steam'
  if(first==='spirit')return c==='orc'?'relic':'mercy'
  if(first==='storm')return 'thunder'
  if(first==='wolf')return 'ironwolf'
  if(first==='mirror')return 'glass'
  if(first==='alien')return c==='forge'?'bolt':'blink'
  if(first==='stone')return c==='orchard'?'garden':'warden'
  return c==='orc'?'steam':c==='raider'?'blink':'bolt'
}

export class Diaspora {
  readonly view:DiasporaView={houses:[],wagons:[],members:[],salvos:[],links:0,discovered:false}
  readonly sorties:Sorties
  private serial=0
  private sources=new Set<number>()
  private captain=new Map<number,number>()
  private roster=new WeakMap<Infantry,Kin>()
  private posts=new Map<number,Kin>()
  constructor(private b:Basin){this.sorties=new Sorties(b,this)}
  private get towns(){return this.b.frontier!.towns}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private get j(){return this.b.journey!}
  house(id:number){return this.view.houses.find(q=>q.town===id)}
  private local(p:Vec,r=432){return this.hero.hp && !this.hero.back && dist2(p,this.hero)<r*r}
  private note(what:NonNullable<DiasporaView['last']>['what'],town:number,kind?:Hybrid){
    this.view.last={what,town,kind,at:this.now}
  }

  dawn(){
    const places=wildPlaces(),roll=stream(this.b.worldSeed^0x986cf)
    // One rival has a head start. Other bloodlines need a real arrival.
    const rivals=this.towns.filter(t=>t.orcs && dist2(this.hero,t)>1700**2 &&
      dist2(this.j.unliving.view.bells[0],t)>1200**2).sort((a,b)=>dist2(a,this.hero)-dist2(b,this.hero))
    const target=rivals[0]
    if(target){
      const roost=places.filter(p=>p.kind==='roost'||p.kind==='caldera').sort((a,b)=>dist2(target,a)-dist2(target,b))[0]
      if(roost){
        const house=this.receive(target,'dragon')
        house.arrived=-1000;house.established=-600;house.next=90
        this.guard(house)
        house.routes![0].at=house.arrived
        house.source=places.indexOf(roost)
      }
    }
    const forge=this.towns.filter(t=>t.culture==='forge').sort((a,b)=>dist2(this.hero,a)-dist2(this.hero,b))[0]
    const den=forge&&places.filter(p=>p.kind==='lair').sort((a,b)=>dist2(forge,a)-dist2(forge,b))[0]
    if(den && forge)this.send(den,'wolf',forge.id)
    const road=this.towns.filter(t=>t.culture==='raider'&&t.id!==0 && dist2(this.hero,t)>1300**2)
    const camp=road[Math.floor(roll()*road.length)]
    if(camp)this.send(point(camp,roll()*6.28,360),'alien',camp.id)
  }
  send(p:Vec,craft:Craft,townId?:number,from?:number,leader?:string){
    const best=(t:FrontierTown)=>{
      const c=t.culture
      const fit=craft==='giant'||craft==='spirit'?c==='orchard':craft==='dragon'||craft==='machine'?c==='orc':
        craft==='alien'||craft==='mirror'?c==='raider':c==='forge'
      return (dist2(p,t)+840**2)*(fit ? .29 : 1)*(t.owner===0 ? .54 : 1)*
        ((t.x<MID.x)===(p.x<MID.x)?1:2.8)*(this.house(t.id)?.crafts.includes(craft)?6:1)
    }
    const to=this.towns[townId??-1]??this.towns.filter(t=>t.id!==from && !this.j.unliving.occupied(t))
      .sort((a,b)=>best(a)-best(b))[0]
    if(!to || this.view.wagons.length>=30)return
    const prior=this.view.wagons.find(w=>w.to===to.id && w.craft===craft && dist2(p,w)<230**2)
    if(prior)return prior
    const w:Caravan={...ground(this.b,copy(p)),id:++this.serial,to:to.id,from,craft,at:this.now,
      rescued:false,known:!!this.local(p),hp:130,halt:0,dir:facing(p,to),leader}
    this.view.wagons.push(w)
    if(w.known)this.view.discovered=true
    return w
  }
  // The cargo belongs to the people who actually arrive. A second craft
  // can change future recruits, but veterans keep their old equipment.
  refugees(t:FrontierTown,from:FrontierTown,city=false){
    const foreign=this.house(from.id)
    const skill=city?'giant':foreign?.crafts[0]??(from.culture==='orchard'?'spirit':from.culture==='orc'?'giant':
      from.culture==='raider'?'wolf':'stone')
    this.receive(t,skill,foreign?.legacy,from.id)
  }
  receive(t:FrontierTown,craft:Craft,leader?:string,from?:number,wagon?:number){
    let house=this.house(t.id)
    const route={craft,from,wagon,leader,at:this.now}
    if(!house){
      house={town:t.id,crafts:[craft],unit:invention(t,[craft]),arrived:this.now,established:0,
        known:!!this.local(t)||t.owner===0,owner:t.owner,made:0,lessons:0,next:0,legacy:leader,routes:[route],taught:[]}
      this.view.houses.push(house)
    }else{
      if(leader)house.legacy=leader
      if(house.crafts.includes(craft))return house
      house.crafts.unshift(craft)
      house.routes!.push(route)
      const next=invention(t,house.crafts)
      if(house.unit===next)return house
      if(house.established&&!house.taught!.includes(house.unit))house.taught!.push(house.unit)
      Object.assign(house,{unit:next,arrived:this.now,established:0,lessons:0,made:0,spread:false})
    }
    this.sorties.emit(house.unit,'school',t,t,0,82,109,t.owner===0)
    if(house.known)this.note('arrived',t.id,house.unit)
    return house
  }

  private travel(w:Caravan){
    const t=this.towns[w.to],b=this.b
    if(this.local(w)){
      if(!w.known)this.note('discovered',t.id)
      w.known=this.view.discovered=true
    }
    if(this.now<w.halt)return true
    if(this.now%30===0){
      const m=b.creatures.find(m=>m.hp && (m.undead?.role==='ghoul'||m.undead?.role==='revenant'||
        m.hardware==='harvester'||m.kind==='wolf'||m.kind==='raider')&&dist2(m,w)<105**2)
      if(m){
        w.hp-=13
        w.hit=this.now
        if(w.known)this.note('ambush',t.id)
        this.sorties.emit('relic','strike',m,w,0,20,28,false)
        if(w.hp<=0){
          if(w.known)this.note('lost',t.id)
          this.j.unliving.remember(w,'builder')
          return false
        }
      }
    }
    if(w.guided&&(!this.hero.hp||this.hero.back))w.guided=false
    if(!w.guided && dist2(t,w)<107**2){
      if(this.j.unliving.occupied(t)){
        const refuge=this.towns.filter(q=>q.id!==t.id&&q.id!==w.from&&safe(b,q)).sort((a,c)=>dist2(w,a)-dist2(w,c))[0]
        if(refuge)w.to=refuge.id
        return true
      }
      const house=this.receive(t,w.craft,w.leader,w.from,w.id)
      if(w.known){
        house.known=true
        this.note('arrived',t.id,house.unit)
      }
      t.population++
      if(w.rescued && t.owner===-1 && !t.orcs && t.site>=0)this.j.win(t)
      return false
    }
    const target=w.guided?this.hero:t
    if(w.guided&&dist2(target,w)<77**2)return true
    const side=w.guided||t.owner!==1?0:1
    const road=waypoint(w,target,b.freeze)
    const q=aroundAllies(w,b.navigation.walk(w,road,side),b,side)
    w.dir=facing(w,q)
    const speed=w.guided?248:w.rescued?185:119
    const next=point(w,w.dir,Math.min(Math.sqrt(dist2(w,q)),speed/30))
    // Use the same gates as the receiving town's reinforcements.
    contain(next,b,side)
    Object.assign(w,next)
    return true
  }

  member(u:Infantry){
    const k=this.roster.get(u)
    return k?.serial===u.serial?k:undefined
  }
  // Use the ordinary enlistment pipeline. The additional craft is tied
  // to this life and this squad, not to the next occupant of the slot.
  enlist(u:Infantry,t:FrontierTown,force=false,kind?:Hybrid){
    const q=this.house(t.id)
    if(!q?.established || !force && (t.recruits%3!==2 || t.site>=0 && t.recruits<8))return
    if(this.member(u))return
    const design=kind??q.unit
    this.b.train(u,arms[design])
    const k:Kin={town:t.id,kind:design,soldier:u.slot,side:u.side,serial:u.serial,
      born:this.now,ready:this.now+20,honors:0,veteran:q.lessons>=3,leader:q.legacy}
    this.roster.set(u,k)
    this.view.members.push(k)
    q.made++
    if(!u.side)this.note('trained',t.id,design)
    this.sorties.emit(design,'school',t,u,0,55,49,!u.side)
    return k
  }
  private recruit(t:FrontierTown){
    const u=volunteer(this.b,t,0)
    if(!u)return
    joinCompany(this.b,t,u)
    this.j.legion.enlist(u,t)
    return this.enlist(u,t,true)
  }
  guard(q:Workshop){
    const t=this.towns[q.town]
    const m=this.b.wild.roamer(q.unit==='skyaxe'||q.unit==='ironwing'?'drake':'guard',
      ground(this.b,point(t,2.4*q.made,130)),q.unit==='skyaxe'||q.unit==='steam'?345:173)
    m.hybrid=q.unit
    const k:Kin={town:t.id,kind:q.unit,guard:m.id,born:this.now,ready:this.now+50,
      honors:0,veteran:q.lessons>=3,leader:q.legacy}
    q.made++
    this.view.members.push(k)
    this.posts.set(m.id,k)
    return m
  }
  guarded(t:FrontierTown){
    return this.view.members.some(k=>k.town===t.id && k.guard!==undefined && this.b.creatures.some(m=>m.hp && m.id===k.guard && dist2(t,m)<355**2))
  }
  private workshop(q:Workshop){
    const t=this.towns[q.town],j=this.j,b=this.b
    if(this.local(t)&&!q.known){q.known=true;this.note('discovered',t.id,q.unit)}
    if(q.owner!==t.owner){
      q.owner=t.owner
      q.next=this.now+103
      // Capture passes on the craft even if every defender fell.
      if(t.owner!==-1){
        for(const k of this.view.members)if(k.guard!==undefined&&k.town===t.id){
          const m=b.creatures.find(m=>m.id===k.guard)
          if(m){m.hp=0;this.posts.delete(m.id)}
        }
        q.made=0
      }
    }
    if(t.owner===0)q.known=true
    if(q.known)this.view.discovered=true
    if(!safe(b,t))return
    if(!q.established && this.now-q.arrived>=390){
      q.established=this.now
      q.next=this.now+45
      this.sorties.emit(q.unit,'school',t,t,0,100,159,t.owner===0)
      if(this.local(t))this.note('trained',t.id,q.unit)
    }
    if(!q.established)return
    if(q.crafts.includes('machine') && !this.view.armored && j.dragon.stage==='grown' &&
      t.owner===0 && this.local(t,260)){
      this.view.armored=this.now
      if(!q.crafts.includes('dragon'))this.receive(t,'dragon','Ember')
      this.note('ember',t.id,'ironwing')
      this.sorties.emit('ironwing','school',t,j.dragon.ally??this.hero,0,86,128,true)
    }
    if(!q.established || this.now<q.next)return
    const stationed=this.view.members.filter(k=>k.town===q.town&&k.kind===q.unit)
    if(t.owner===0){
      // Keep the founding formation intact and let the new unit emerge
      // from home instead of refitting a volunteer somewhere else.
      if(stationed.filter(k=>k.side===0).length<2 && q.made<6)this.recruit(t)
    }else if(t.owner===-1 && (t.orcs||t.culture==='raider') && q.made<3 &&
      stationed.filter(k=>k.guard!==undefined).length<2)this.guard(q)
    q.next=this.now+490
  }
  body(k:Kin){
    const u=k.soldier===undefined?undefined:this.b.units(k.side!)[k.soldier]
    return u?(u.serial===k.serial && u.hp?u:undefined):this.b.creatures.find(m=>m.hp&&m.id===k.guard)
  }
  damage(m:Mob,amount:number,interrupt:boolean){
    const k=this.posts.get(m.id)
    if(!k)return amount
    if(interrupt)this.sorties.interrupt(k)
    return amount*((k.shield??0)>this.now ? .42 : 1)
  }
  death(m:Mob){
    const k=this.posts.get(m.id)
    if(!k)return
    this.posts.delete(m.id)
    this.sorties.interrupt(k)
    this.sorties.emit(k.kind,'strike',m,m,0,42,54,false)
    this.j.unliving.remember(m,arms[k.kind],{town:k.town,gear:1})
  }
  lost(u:Infantry){
    this.sorties.disarm(u)
    const k=this.member(u)
    if(k){
      this.sorties.interrupt(k)
      this.sorties.emit(k.kind,'strike',u,u,0,37,45,!u.side)
      this.roster.delete(u)
    }
  }
  lesson(k:Kin,body:Mob|Infantry){
    const q=this.house(k.town)
    if(!q)return
    k.honors++
    if(!k.veteran && k.honors>=3){
      k.veteran=true
      q.lessons++
      this.sorties.emit(k.kind,'school',body,body,0,58,67,k.side===0)
      if(!k.side && k.soldier!==undefined){
        this.note('mastered',q.town,k.kind)
        if('formation' in body)this.j.legion.feat(body,k.kind==='mercy'||k.kind==='garden'?'rescue':
          k.kind==='skyaxe'||k.kind==='ironwing'?'sky':k.kind==='steam'?'giant':'rush')
      }
    }
  }
  act(lead:boolean){
    const h=this.hero,v=this.view,b=this.b,j=this.j
    if(!h.hp||h.back||h.slot!==-1||j.harvest.flight!==undefined)return
    const guide=v.wagons.find(w=>w.guided)
    const w=v.wagons.filter(w=>this.local(w,132)).sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
    if(lead&&guide){
      const dest=this.towns.filter(t=>this.local(t,200)&&t.id!==guide.from&&!j.unliving.occupied(t))
        .sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
      if(dest)guide.to=dest.id
      guide.guided=false
      guide.halt=this.now+18
      this.note('sent',guide.to)
      this.sorties.emit(invention(this.towns[guide.to],[guide.craft]),'school',h,guide,0,33,40,true)
      return
    }
    if(w){
      if(!lead&&w.rescued)return
      if(!w.rescued)w.hp=130
      w.known=v.discovered=w.rescued=true
      w.guided=lead
      w.halt=0
      this.note(lead?'guiding':'saved',w.to)
      this.sorties.emit(invention(this.towns[w.to],[w.craft]),'school',h,w,0,42,45,true)
      return
    }
    const q=v.houses.find(q=>this.local(this.towns[q.town],188)&&this.towns[q.town].owner===0)
    if(!q?.established)return
    const t=this.towns[q.town]
    if(!safe(b,t))return
    if(lead){
      if(this.now<(q.depart??0))return
      const coach=this.send(point(h,h.dir,60),q.crafts[0],undefined,q.town,q.legacy)
      if(!coach)return
      q.depart=this.now+1800
      coach.guided=coach.rescued=coach.known=true
      this.note('guiding',coach.to)
      this.sorties.emit(q.unit,'school',t,coach,0,43,53,true)
    }else if(this.now>=(q.call??0)){
      if(!this.recruit(t)){this.note('full',t.id,q.unit);return}
      q.call=this.now+780
      this.note('called',t.id,q.unit)
    }
  }
  private company(){
    return this.view.members.filter(k=>{
      if(k.side!==0)return false
      const u=this.body(k)
      return u && 'formation' in u&&!u.captive&&!u.duty&&!u.recovering&&dist2(u,this.hero)<450**2
    })
  }
  horn(){
    const pack=this.company()
    if(!pack.length&&!this.view.armored)return
    this.sorties.horn(pack)
    if(this.view.links>1)this.note('chorus',pack[0].town)
  }
  private inherit(){
    const j=this.j
    const road=(id:number,p:Vec,craft:Craft,to?:number)=>{
      if(this.sources.has(id))return
      if(this.send(p,craft,to))this.sources.add(id)
    }
    // Prior adventures become actual journeys. Capturing a source or
    // learning a power starts one caravan, not a permanent spawn timer.
    if(j.harvest.forge.ally)road(900,j.harvest.forge,'machine')
    if(j.harvest.liberated)road(901,j.harvest.mother,'alien')
    if(j.dragon.stage==='grown')road(902,j.dragon.ally??this.hero,'dragon')
    if(j.walking.ally)road(903,j.walking,'giant')
    for(const [i,s] of j.forgotten.shrines.entries()){
      if(s.earned===undefined)continue
      const craft=({mirror:'mirror',storm:'storm',architect:'stone',sorcerer:'alien',overlord:'spirit'} as const)[s.kind]
      road(910+i,s,craft)
    }
    for(const [i,w] of this.b.wilderness.entries()){
      if(w.owner!==0||this.sources.has(i))continue
      const p=wildPlaces()[i]
      if(p.kind!=='lair'&&p.kind!=='roost'&&p.kind!=='caldera')continue
      road(i,p,p.kind==='lair'?'wolf':'dragon')
    }
    for(const t of j.unliving.view.bells){
      if(t.state!=='bound'&&t.state!=='free'||this.sources.has(500+t.id))continue
      road(500+t.id,t,'spirit',t.town>=0?t.town:undefined)
    }
    const l=j.legion.view
    if(!l || l.captain<0)return
    const c=this.b.units(0)[l.captain]
    if(!c.hp||c.captive)return
    for(const q of this.view.houses){
      const t=this.towns[q.town]
      if(!q.established||t.owner!==0||!safe(this.b,t)||dist2(t,c)>199**2)continue
      if(!q.legacy){q.legacy=l.name;q.lessons++}
      // A veteran takes one craft on the road with the standard. It
      // survives the loss of the source, but cannot be copied by everyone.
      const previous=this.captain.get(c.serial*10000+c.slot)
      const home=previous===undefined?undefined:this.house(previous)
      if(home && home!==q && !home.spread && !q.crafts.includes(home.crafts[0])){
        if(this.send(c,home.crafts[0],q.town,home.town,l.name))home.spread=true
      }
      this.captain.set(c.serial*10000+c.slot,q.town)
    }
  }
  private track(){
    const v=this.view,h=this.hero
    if(!v.discovered)return
    const wagons=v.wagons.filter(w=>w.known).sort((a,c)=>dist2(h,a)-dist2(h,c))
    const w=wagons.find(w=>w.guided)??wagons[0]
    const target=w?this.towns[w.to]:v.houses.filter(q=>q.known).map(q=>this.towns[q.town])
      .sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
    v.focus=target?.id
    v.trail=target&&copy(w&&!w.guided&&!w.rescued?w:target)
  }
  advance(){
    const v=this.view
    if(v.salvos.length)v.salvos=v.salvos.filter(c=>this.now<c.at+c.wind+c.live)
    if(this.now%12===0){
      this.inherit()
      for(const q of v.houses)this.workshop(q)
    }
    if(v.wagons.length)v.wagons=v.wagons.filter(w=>this.travel(w))
    this.sorties.advance()
    v.members=v.members.filter(k=>{
      const body=this.body(k)
      if(!body)return false
      this.sorties.fight(k,body,this.towns[k.town])
      return true
    })
    v.nearby=new Set(this.company().map(k=>k.kind)).size
    this.track()
  }

  trial(id:ArmyTrial){
    const b=this.b,j=this.j,h=this.hero,v=this.view
    const forge=this.towns.find(t=>t.site===4)!
    const enemy=this.towns[v.houses.find(q=>q.unit==='skyaxe')!.town]
    const move=(p:Vec,x:number,y:number)=>Object.assign(h,ground(b,{x:p.x+x,y:p.y+y}))
    const add=(kind:Kind,x:number,y:number)=>{
      const slot=b.teams[0].muster!.entered
      if(!j.join(ground(b,{x:h.x+x,y:h.y+y}),kind))return
      return b.units(0)[slot]
    }
    const allies=(...units:Hybrid[])=>{
      for(const [i,kind] of units.entries()){
        const n=Math.ceil(units.length/2)
        const u=add(arms[kind],i<n?64:-76,((i%n)-(n-1)/2)*65)
        if(u)this.enlist(u,forge,true,kind)
      }
    }
    const raid=(n:number,x:number)=>{
      for(let i=0;i<n;i++){
        const p={x:h.x+x+Math.floor(i/6)*47,y:h.y+(i%6-2.5)*57}
        j.unliving.spawn(i%5?'ghoul':'revenant',ground(b,p),0)
      }
    }
    const built=(craft:Craft)=>{
      const q=this.receive(forge,craft)
      q.arrived=-930
      q.established=-430
      q.next=420
      q.known=true
      return q
    }
    v.wagons=v.wagons.filter(w=>w.to!==forge.id)
    h.dir=0
    b.teams[0].horn=100
    b.land.occupy(forge.site,0)
    forge.owner=0
    j.seat=forge.id
    v.discovered=true
    if(id==='road'){
      move(forge,-421,103)
      const wagon=this.send({x:h.x+75,y:h.y-14},'wolf',forge.id)!
      wagon.known=true
      wagon.hp=57
      wagon.halt=245
      add('shield',-31,-59);add('archer',-45,31)
      j.unliving.spawn('ghoul',{x:wagon.x+65,y:wagon.y-36},0)
      j.unliving.spawn('ghoul',{x:wagon.x+106,y:wagon.y+41},0)
    }else if(id==='skyaxe'){
      j.founded=true
      j.foundedAt=b.game.tick
      b.raiseCamp(0)
      b.teams[0].available=true
      move(enemy,-329,64)
      this.house(enemy.id)!.known=true
      for(let i=0;i<19;i++)add(i<5?'shield':i<9?'pike':i<13?'archer':i<15?'healer':'rifle',
        67-42*Math.floor(i/5),(i%5-2)*41)
    }else if(id==='wolves'){
      move(forge,-126,-91)
      built('wolf')
      allies('ironwolf','ironwolf')
      const coach=this.send({x:h.x-86,y:h.y-50},'storm',forge.id)!
      coach.known=true
      coach.halt=355
    }else if(id==='heirs'){
      move(forge,-112,135)
      const q=built('spirit')
      const captain=add('knight',77,19)!
      allies('mercy','warden','garden','relic')
      j.legion.feat(captain,'impale')
      q.legacy=j.legion.view!.name=j.legion.view!.story[0].name='Rowan'
      captain.hp=0
      b.game.fallen(captain)
      raid(15,335)
    }else if(id==='forgewing'){
      move(forge,-145,104)
      built('machine')
      const d=j.dragon
      d.stage='grown'
      d.heat=d.growth=1
      d.temper='tempest'
      d.ally={x:h.x-69,y:h.y-63,dir:0}
      this.sources.add(902)
      allies('bolt','blink')
      raid(11,403)
    }else{
      move(j.harvest.forge,-368,140)
      const q=built('mirror')
      q.legacy='Rowan'
      allies('skyaxe','ironwolf','steam','thunder','warden','glass',
        'ironwing','blink','garden','mercy','bolt','relic')
      raid(24,188)
      // The production line, the battlefield casualties and every arrival
      // after this point belong to the ordinary simulation.
      j.harvest.stock=4
      j.harvest.delivered=6
      j.harvest.level=3
    }
    delete v.last
    this.track()
    b.survey[0].refresh(b,0)
  }
}
