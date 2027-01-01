import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { Infantry } from './army'
import type { Mob, Kind } from './content'
import { MID, dist2, facing, type Side, type Vec } from './model'
import { ground } from './raids'
import { wildPlaces } from './wilderness'
import { aroundAllies, contain, waypoint } from './map'
import { stream, travelFactor } from './atlas'
import { Sorties, type Salvo } from './sorties'
import { roadAhead } from './kingsRoad'
import { volunteer, joinCompany } from './frontierRule'
import { needs } from './wealth'
import { coachTarget, hireTarget, previewLesson, receivingSquad, teacherRoute, teacherTarget, WORKSHOP_TICKS, workshopYard } from './workshop'
import type { RoadEvent } from './roadRecord'
import type { ArmyTrial } from './warTrial'
export { invention } from './workshop'

export type Craft='machine'|'dragon'|'alien'|'stone'|'storm'|'mirror'|'wolf'|'spirit'|'giant'
export type Manifest={craft:Craft;leader?:string}
export const arms={
  skyaxe:'fireDrake',ironwolf:'wolfRider',mercy:'healer',blink:'outrider',ironwing:'fireDrake',
  steam:'giant',relic:'graveKnight',warden:'warder',garden:'shaman',thunder:'wolfRider',
  glass:'spellblade',bolt:'rifle'
} as const satisfies Record<string,Kind>
export type Hybrid=keyof typeof arms
export type Workshop={
  unload?:Vec
  destination?:number
  expedition?:{to:number;at:number;name:string;won?:number}
  mastery?:Partial<Record<Hybrid,number>>; origins?:Partial<Record<Hybrid,Craft>>
  town:number; crafts:Craft[]; unit:Hybrid; arrived:number; established:number; source?:number
  known:boolean; owner:number; made:number; lessons:number; next:number; legacy?:string; call?:number; depart?:number; taught?:Hybrid[]
  routes?:{craft:Craft;wagon?:number;from?:number;at:number;leader?:string}[]
}
export type Caravan=Vec & {
  id:number; to:number; craft:Craft; from?:number; at:number; rescued:boolean; known:boolean
  hp:number; halt:number; dir:number; leader?:string; guided?:boolean; hit?:number
  waiting?:boolean; held?:boolean; permission?:'rival'|'orcs'
}
export type Kin={
  resident?:Mob; march?:number; officer?:string; craft?:Craft; taughtAt?:number; rally?:number
  town:number; kind:Hybrid; born:number; soldier?:number; side?:Side; serial?:number; guard?:number
  honors:number; veteran:boolean; leader?:string; ready:number; cast?:Salvo; revived?:boolean; shield?:number; ward?:number
}
export type DiasporaView={
  houses:Workshop[]; wagons:Caravan[]; members:Kin[]; salvos:Salvo[]
  last?:{what:'arrived'|'trained'|'mastered'|'called'|'ambush'|'saved'|'lost'|'discovered'|'ember'|'full'|'guiding'|'sent'|'revived'|'chorus'|'march'|'rally';at:number;town:number;kind?:Hybrid;name?:string}
  armored?:number; discovered:boolean; trail?:Vec; focus?:number; chorus?:number; united?:number; links:number; nearby?:number
}
const point=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const copy=({x,y}:Vec)=>({x,y})
const safe=(b:Basin,t:FrontierTown)=>!t.danger && !b.journey!.unliving.occupied(t)
const allegiance=(t:FrontierTown)=>t.orcs?'orcs':t.owner===1?'rival':undefined
type LessonStep=Extract<RoadEvent,{kind:'lesson'}>['step']

export class Diaspora {
  readonly view:DiasporaView={houses:[],wagons:[],members:[],salvos:[],links:0,discovered:false}
  readonly sorties:Sorties
  private serial=0
  private offered=false
  private sources=new Set<number>()
  private captain=new WeakMap<Infantry,Manifest & {town:number;serial:number}>()
  private roster=new WeakMap<Infantry,Kin>()
  private posts=new Map<number,Kin>()
  constructor(private b:Basin){this.sorties=new Sorties(b,this)}
  private get towns(){return this.b.frontier!.towns}
  private get now(){return this.b.game.tick}
  private get hero(){return this.b.game.heroes[0]}
  private get j(){return this.b.journey!}
  private owner(t:FrontierTown){
    return (t.site>=0?this.b.sites[t.site]:this.b.wilderness[t.wild]).owner
  }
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
        // A defecting engineer must survive the journey from the actual
        // foundry. Catch the cart first and the rivals never learn steel.
        this.send(this.j.harvest.forge,'machine',target.id)
      }
    }
    const forge=this.towns.filter(t=>t.culture==='forge').sort((a,b)=>dist2(this.hero,a)-dist2(this.hero,b))[0]
    const den=forge&&places.filter(p=>p.kind==='lair').sort((a,b)=>dist2(forge,a)-dist2(forge,b))[0]
    if(den && forge)this.send(den,'wolf',forge.id)
    const road=this.towns.filter(t=>t.culture==='raider'&&t.id!==0 && dist2(this.hero,t)>1300**2)
    const camp=road[Math.floor(roll()*road.length)]
    if(camp)this.send(point(camp,roll()*6.28,360),'alien',camp.id)
  }
  send(p:Vec,craft:Craft,townId?:number,from?:number,leader?:string,unique=false){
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
    const prior=!unique && this.view.wagons.find(w=>w.to===to.id && w.craft===craft && dist2(p,w)<230**2)
    if(prior)return prior
    const w:Caravan={...ground(this.b,copy(p)),id:++this.serial,to:to.id,from,craft,at:this.now,
      rescued:false,known:!!this.local(p),hp:130,halt:0,dir:facing(p,to),
      leader:leader??(this.j.opening?['Oren','Tess','Nima','Taro','Juno','Ivo','Bran','Leif'][(this.serial-1)%8]:undefined)}
    this.view.wagons.push(w)
    if(w.known)this.view.discovered=true
    return w
  }
  private news(step:LessonStep,w:Caravan,from=w.from){
    const t=this.towns[w.to]
    this.j.report({kind:'lesson',step,wagon:w.id,town:t.id,craft:w.craft,name:w.leader,from,
      ...previewLesson(t,w.craft,this.house(t.id))})
  }
  // A survivor at the first safe square is an invitation, never a timed
  // contract. She leaves only by the player's order and needs a real road.
  private invitation(){
    const o=this.j.opening
    if(this.offered||o?.result!=='saved')return
    const home=this.towns[o.town]
    if(home.owner!==0||!safe(this.b,home))return
    const forges=this.towns.filter(t=>t.culture==='forge'&&!this.j.unliving.occupied(t))
    const score=(t:FrontierTown)=>{
      const {hostile,role,known}=previewLesson(t,'dragon',this.house(t.id))
      return (hostile?8:0)+(role!=='ironwing'?4:0)+(known?2:0)+(t.danger?1:0)
    }
    const to=forges.sort((a,b)=>score(a)-score(b)||dist2(a,home)-dist2(b,home))[0]
    if(!to)return
    const cart=this.send(point(home,2.7,90),'dragon',to.id,home===to?undefined:home.id,'Suri',true)
    if(!cart)return
    this.offered=cart.waiting=cart.known=this.view.discovered=true
    this.news('offered',cart,home.id)
  }
  // The cargo belongs to the people who actually arrive. A second craft
  // can change future recruits, but veterans keep their old equipment.
  manifest(t:FrontierTown):Manifest{
    const q=this.house(t.id)
    if(q?.established)return {craft:q.crafts[0],leader:q.legacy}
    return {craft:t.culture==='orchard'?'spirit':t.culture==='orc'?'giant':
      t.culture==='raider'?'wolf':'stone'}
  }
  refugees(t:FrontierTown,from:FrontierTown,city=false,cargo=this.manifest(from)){
    if(city)this.receive(t,'giant',cargo.leader,from.id)
    // Preserve the knowledge they left with, even if their old town fell
    // or learned a different craft while the cart was on the road.
    if(!city||cargo.craft!=='giant')this.receive(t,cargo.craft,cargo.leader,from.id)
  }
  private lessons(q:Workshop,kind:Hybrid){
    return kind===q.unit?q.lessons:q.mastery?.[kind]??0
  }
  private training(q:Workshop,kind:Hybrid):Craft{
    return q.origins?.[kind]??q.crafts[0]
  }
  private teacher(q:Workshop,kind:Hybrid){
    const craft=this.training(q,kind)
    return q.routes?.find(r=>r.craft===craft)?.leader??(craft===q.crafts[0]?q.legacy:undefined)
  }
  receive(t:FrontierTown,craft:Craft,leader?:string,from?:number,wagon?:number){
    let house=this.house(t.id)
    const route={craft,from,wagon,leader,at:this.now}
    const cart=wagon===undefined?undefined:this.view.wagons.find(w=>w.id===wagon)
    const seen=t.owner===0||this.local(t)||cart?.known
    const lesson=previewLesson(t,craft,house)
    if(seen&&(wagon!==undefined||!lesson.known))this.j.report({kind:'lesson',step:'arrived',
      ...lesson,town:t.id,craft,name:leader,from,wagon})
    if(!house){
      house={town:t.id,crafts:[craft],unit:lesson.role,arrived:this.now,established:0,
        known:!!seen,owner:t.owner,made:0,lessons:0,next:0,legacy:leader,routes:[route],taught:[]}
      this.view.houses.push(house)
    }else{
      if(seen)house.known=true
      if(lesson.known){
        // The same lesson never resets training. A tracked wagon can still
        // reach its destination and be traced back to this particular trip.
        if(wagon!==undefined&&!house.routes!.some(r=>r.wagon===wagon))house.routes!.push(route)
        return house
      }
      const oldCraft=this.training(house,house.unit)
      house.crafts.unshift(craft)
      house.routes!.push(route)
      house.legacy=leader
      house.origins??={}
      house.origins[house.unit]=oldCraft
      const next=lesson.role
      if(house.unit===next)return house
      if(house.established&&!house.taught!.includes(house.unit))house.taught!.push(house.unit)
      house.origins[next]=craft
      house.mastery??={}
      house.mastery[house.unit]=house.lessons
      Object.assign(house,{unit:next,arrived:this.now,established:0,lessons:house.mastery[next]??0,
        made:0,call:undefined})
    }
    house.unload=cart&&copy(cart)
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
    if(w.waiting||this.now<w.halt)return true
    if(this.now%30===0){
      const m=b.creatures.find(m=>m.hp && !m.undead?.ally && !m.militia?.friendly &&
        (m.undead?.role==='ghoul'||m.undead?.role==='revenant'||
        m.hardware==='harvester'||m.kind==='wolf'||m.kind==='raider')&&dist2(m,w)<105**2)
      if(m){
        w.hp-=13
        if(w.hp>0&&w.known&&(w.hit===undefined||this.now-w.hit>240))this.news('ambushed',w)
        w.hit=this.now
        if(w.known)this.note('ambush',t.id)
        this.sorties.emit('relic','strike',m,w,0,20,28,false)
        if(w.hp<=0){
          if(w.known){
            this.note('lost',t.id)
            this.news('lost',w)
          }
          this.j.unliving.remember(w,'builder')
          return false
        }
      }
    }
    if(w.guided&&(!this.hero.hp||this.hero.back)){
      w.guided=false
      delete w.permission
      this.news('diverted',w)
    }
    if(!w.guided&&w.rescued&&dist2(t,w)<177**2){
      // Town flags settle a few ticks before the frontier rolls over. Do
      // not let a preview of a friendly school silently arm its captors.
      if(this.owner(t)!==t.owner)return true
      const faction=allegiance(t)
      if(this.j.unliving.occupied(t)||faction&&faction!==w.permission){
        if(!w.held)this.news('held',w)
        w.held=true
        return true
      }
      delete w.held
    }
    if(!w.guided && dist2(t,w)<107**2){
      if(this.j.unliving.occupied(t)){
        const refuge=this.towns.filter(q=>q.id!==t.id&&q.id!==w.from&&safe(b,q)).sort((a,c)=>dist2(w,a)-dist2(w,c))[0]
        if(refuge){
          w.to=refuge.id
          if(w.known)this.news('diverted',w)
        }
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
    const gaps=this.j.walking?.breaches
    const approach=w.guided?undefined:roadAhead(w,t,gaps)
    const road=waypoint(w,approach??target,b.freeze,gaps)
    const q=aroundAllies(w,b.navigation.walk(w,road,side),b,side)
    w.dir=facing(w,q)
    const speed=(w.guided?248:w.rescued?185:119)*Math.max(1,travelFactor(w))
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
  enlist(u:Infantry,t:FrontierTown,force=false,kind?:Hybrid,manual=false){
    const q=this.house(t.id)
    if(!q?.established || !force && (t.recruits%3!==2 || t.site>=0 && t.recruits<8))return
    if(this.member(u)||t.owner!==u.side||this.owner(t)!==u.side)return
    // Mature schools keep teaching the older companies between new intakes.
    const archive=q.taught?.filter(k=>k!==q.unit)
    const design=kind??(!force&&archive?.length&&q.made%3===1?archive[Math.floor(q.made/3)%archive.length]:q.unit)
    const resident=this.view.members.find(k=>k.town===t.id&&k.resident?.hp&&k.kind===design)
    const charged=!resident&&!kind&&q.made>=2
    if(charged&&!this.j.nations?.outfit(t.id,design))return
    this.b.train(u,arms[design])
    const door=workshopYard(t)
    if(this.j.opening&&!kind){
      // Start on the doorstep and let the ordinary formation take over.
      // Keep the original muster point when the door is under attack.
      for(const dx of [0,-26,26,-48,48]){
        const p={x:door.x+dx,y:door.y+28}
        this.b.constrain(p,u.side)
        if(dist2(door,p)>64**2||!this.b.supply.clear(u.side,p))continue
        if(this.b.navigation.separated(t,p,u.side))continue
        const h=this.b.game.heroes[u.side]
        if(h.hp&&dist2(p,h)<25**2||this.b.game.army.closest(u.side,p,18))continue
        Object.assign(u,p)
        break
      }
    }
    const record=(k:Kin)=>{
      q.made++
      if(u.side===0){
        this.note('trained',t.id,design)
        if(!kind)this.j.report({kind:'hire',town:t.id,role:design,name:k.leader,craft:k.craft,
          squad:u.group,cost:charged?needs[design]:undefined,auto:!manual,
          posted:!manual&&this.j.founded&&!!this.j.banners&&!this.j.banners.all})
      }
      return k
    }
    if(resident?.resident){
      const m=resident.resident
      this.posts.delete(m.id)
      this.sorties.interrupt(resident)
      delete resident.resident
      u.hp=Math.max(1,Math.round(u.hp*m.hp/m.max))
      Object.assign(resident,{soldier:u.slot,side:u.side,serial:u.serial,born:this.now})
      this.roster.set(u,resident)
      this.sorties.emit(design,'school',m,u,0,55,49,!u.side)
      return record(resident)
    }
    const k:Kin={town:t.id,kind:design,soldier:u.slot,side:u.side,serial:u.serial,
      born:this.now,ready:this.now+20,honors:0,veteran:this.lessons(q,design)>=3,
      craft:this.training(q,design),leader:this.teacher(q,design)}
    this.roster.set(u,k)
    this.view.members.push(k)
    this.sorties.emit(design,'school',this.j.opening?door:t,u,0,55,49,!u.side)
    return record(k)
  }
  private recruit(t:FrontierTown,manual=false){
    if(t.owner===-1||this.owner(t)!==t.owner)return
    if((this.house(t.id)?.made??0)>=2&&!this.j.nations?.canOutfit(t.id,this.house(t.id)!.unit))return
    const u=volunteer(this.b,t,t.owner)
    if(!u)return
    joinCompany(this.b,t,u)
    this.j.legion.enlist(u,t)
    const member=this.enlist(u,t,true,undefined,manual)
    if(member&&!manual&&!u.side&&this.j.founded)this.j.banners?.post(u,t.id)
    return member
  }
  // Free towns train a real guard too. Keep it out of the hostile list
  // until the player challenges the square, just like the local militia.
  residents(id:number){
    return this.view.members.flatMap(k=>k.town===id&&k.resident?.hp?[k.resident]:[])
  }
  private patrol(q:Workshop,t:FrontierTown){
    const p=ground(this.b,this.j.opening?point(workshopYard(t),1.57,36):point(t,2.4,113))
    const m:Mob={...p,id:60000+(++this.serial),kind:'guard',hybrid:q.unit,hp:173,max:173,dir:0,hit:0,mark:-1}
    const k:Kin={resident:m,town:t.id,kind:q.unit,craft:this.training(q,q.unit),born:this.now,ready:this.now+20,
      honors:0,veteran:q.lessons>=3,leader:this.teacher(q,q.unit)}
    this.view.members.push(k)
    this.posts.set(m.id,k)
    this.sorties.emit(q.unit,'school',t,p,0,55,49,true)
    q.made++
  }
  challenge(t:FrontierTown){
    for(const k of this.view.members){
      if(k.town!==t.id||!k.resident?.hp)continue
      const m=this.b.wild.roamer('guard',copy(k.resident),k.resident.hp)
      m.max=k.resident.max
      m.hybrid=k.kind
      this.posts.delete(k.resident.id)
      this.sorties.interrupt(k)
      this.posts.set(m.id,k)
      delete k.resident
      k.guard=m.id
    }
  }
  guard(q:Workshop){
    const t=this.towns[q.town]
    const m=this.b.wild.roamer(q.unit==='skyaxe'||q.unit==='ironwing'?'drake':'guard',
      ground(this.b,point(t,2.4*q.made,130)),q.unit==='skyaxe'||q.unit==='steam'?345:173)
    m.hybrid=q.unit
    const k:Kin={town:t.id,kind:q.unit,guard:m.id,born:this.now,ready:this.now+50,
      honors:0,veteran:q.lessons>=3,leader:this.teacher(q,q.unit),craft:this.training(q,q.unit)}
    q.made++
    this.view.members.push(k)
    this.posts.set(m.id,k)
    return m
  }
  // A fallen captain can return with the tactics of their old company.
  memory(k:Kin){
    const drill=k.kind==='ironwing'||k.kind==='skyaxe'||k.kind==='bolt'?'sky':
      k.kind==='garden'||k.kind==='mercy'?'root':k.kind==='steam'?'mountain':
      k.kind==='relic'?'oath':'iron'
    return {name:k.officer,drill,town:k.town} as const
  }
  casting(m:Mob){return this.posts.get(m.id)?.cast}
  // The second school can launch a real expedition with surviving graduates
  // of the first. These riders leave holes in the garrison when they go.
  private expedition(q:Workshop,t:FrontierTown){
    const f=this.b.frontier!,horde=f.horde
    if(!horde||!t.orcs||q.expedition||t.population<7||!q.established||!q.taught?.length)return
    const company=new Map<Hybrid,Mob>()
    for(const k of this.view.members){
      if(k.guard===undefined||k.march!==undefined||k.town!==t.id||k.cast||company.has(k.kind))continue
      const u=this.body(k)
      if(u&&'id'in u&&dist2(u,t)<264**2)company.set(k.kind,u)
    }
    if(company.size<2||!company.has(q.unit))return
    const dest=this.towns.filter(p=>p.id>1&&!p.orcs&&!p.danger&&!this.j.unliving.occupied(p)&&
      (p.x<MID.x)===(t.x<MID.x)&&!horde.packs.some(a=>a.to===p.id)).sort((a,b)=>dist2(a,t)-dist2(b,t))[0]
    if(!dest)return
    const party=[...company.values()]
    const name=['Varka','Orun','Kesh','Torga','Brakka'][(t.id+(this.b.worldSeed>>>0))%5]
    q.expedition={name,to:dest.id,at:this.now}
    for(const m of party)this.posts.get(m.id)!.march=dest.id
    this.posts.get(party[0].id)!.officer=name
    horde.send(this.b,t,dest,false,party)
    this.sorties.emit(q.unit,'guard',t,t,0,68,155,false)
    if(q.known)this.note('march',t.id,q.unit)
  }
  occupy(dest:FrontierTown,warriors:Mob[]){
    for(const m of warriors){
      const k=this.posts.get(m.id)
      if(!k||k.march!==dest.id||!m.hp||!k.craft||dist2(m,dest)>265**2)continue
      const q=this.house(k.town)
      if(q?.expedition?.to===dest.id)q.expedition.won=this.now
      this.receive(dest,k.craft,k.officer,k.town)
    }
  }
  garrison(t:FrontierTown){
    return this.b.creatures.filter(m=>{
      if(!m.hybrid||!m.hp||dist2(m,t)>=355**2)return false
      const k=this.posts.get(m.id)
      return k?.town===t.id&&k.march===undefined
    })
  }
  guarded(t:FrontierTown){
    return !!this.house(t.id)&&this.garrison(t).length>0
  }
  private workshop(q:Workshop){
    const t=this.towns[q.town],j=this.j,b=this.b
    // A teacher picks a road using current conditions, before fog hides
    // distant fighting from the player. Recheck the offer on confirmation.
    q.destination=t.owner===0&&q.established&&this.local(t,240)&&this.now>=(q.depart??0)
      ?teacherRoute(this.towns,this.view.houses,t,q.crafts[0],town=>j.unliving.occupied(town))?.id
      :undefined
    // The flag changes immediately. Frontier synchronizes town ownership
    // every six ticks, so pause both musters until they agree.
    if(this.owner(t)!==t.owner)return
    if(this.local(t)&&!q.known){q.known=true;this.note('discovered',t.id,q.unit)}
    if(q.owner!==t.owner){
      q.owner=t.owner
      q.next=this.now+103
      // Capture passes on the craft even if every defender fell.
      if(t.owner!==-1){
        for(const k of this.view.members)if(k.guard!==undefined&&k.town===t.id&&k.march===undefined){
          const m=b.creatures.find(m=>m.id===k.guard)
          if(m){m.hp=0;this.posts.delete(m.id)}
        }
        q.made=0
      }
    }
    if(t.owner===0)q.known=true
    if(q.known)this.view.discovered=true
    if(!safe(b,t))return
    if(!q.established && this.now-q.arrived>=WORKSHOP_TICKS){
      delete q.unload
      q.established=this.now
      q.next=this.now+45
      this.sorties.emit(q.unit,'school',t,t,0,100,159,t.owner===0)
      if(this.local(t))this.note('trained',t.id,q.unit)
      if(q.known){
        const craft=this.training(q,q.unit), route=q.routes?.find(r=>r.craft===craft)
        this.j.report({kind:'lesson',step:'ready',town:t.id,role:q.unit,name:this.teacher(q,q.unit),
          craft,wagon:route?.wagon,from:route?.from,hostile:!!allegiance(t)})
      }
    }
    if(!q.established)return
    if(q.crafts.includes('machine') && !this.view.armored && j.dragon.stage==='grown' &&
      t.owner===0 && this.local(t,260)){
      this.view.armored=this.now
      if(!q.crafts.includes('dragon'))this.receive(t,'dragon','Ember')
      this.note('ember',t.id,'ironwing')
      this.sorties.emit('ironwing','school',t,j.dragon.ally??this.hero,0,86,128,true)
    }
    if(t.owner===-1&&t.orcs)this.expedition(q,t)
    if(!q.established || this.now<q.next)return
    const stationed=this.view.members.filter(k=>k.town===q.town&&k.kind===q.unit&&k.march===undefined)
    if(t.owner!==-1){
      // Keep the founding formation intact and let the new unit emerge
      // from home instead of refitting a volunteer somewhere else.
      // Until the crown can levy specialists the player hires them in
      // person. A workshop changing craft mustn't grant a new free pair.
      const hiring=t.owner===0 && j.opening && !j.founded
      if(!hiring && !(t.owner===1 && this.b.journey?.conquest?.rival) &&
        stationed.filter(k=>k.side===t.owner).length<2 && q.made<6)this.recruit(t)
    }else if(t.site>=0&&t.owner===-1&&!t.orcs&&!q.made){
      this.patrol(q,t)
    }else if(t.owner===-1 && (t.orcs||t.culture==='raider') && q.made<3 &&
      stationed.filter(k=>k.guard!==undefined).length<2&&(q.made<2||j.nations.outfit(t.id,q.unit)))this.guard(q)
    q.next=this.now+490
  }
  body(k:Kin){
    if(k.resident)return k.resident.hp?k.resident:undefined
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
    this.wreck(k,m)
    this.j.unliving.remember(m,arms[k.kind],{...this.memory(k),gear:1})
  }
  private wreck(k:Kin,p:Vec){
    if(k.kind==='ironwing'||k.kind==='steam')this.j.harvesters.debris(p,k.kind==='ironwing'?'wyrm':'sentinel')
  }
  lost(u:Infantry){
    this.sorties.disarm(u)
    const k=this.member(u)
    if(k){
      this.sorties.interrupt(k)
      this.sorties.emit(k.kind,'strike',u,u,0,37,45,!u.side)
      this.wreck(k,u)
      this.roster.delete(u)
    }
  }
  lesson(k:Kin,body:Mob|Infantry){
    const q=this.house(k.town)
    if(!q)return
    k.honors++
    if(!k.veteran && k.honors>=3){
      k.veteran=true
      // A survivor cannot train the captors of a fallen hometown.
      if((k.side??-1)===this.towns[q.town].owner){
        if(k.kind===q.unit)q.lessons++
        else (q.mastery??={})[k.kind]=this.lessons(q,k.kind)+1
      }
      this.sorties.emit(k.kind,'school',body,body,0,58,67,k.side===0)
      if(!k.side && k.soldier!==undefined){
        this.note('mastered',q.town,k.kind)
        if('formation' in body)this.j.legion.feat(body,k.kind==='mercy'||k.kind==='garden'?'rescue':
          k.kind==='skyaxe'||k.kind==='ironwing'?'sky':k.kind==='steam'?'giant':'rush')
      }
    }
  }
  private direct(w:Caravan,t:FrontierTown,guiding:boolean){
    const role=previewLesson(t,w.craft,this.house(t.id)).role
    if(!w.rescued)w.hp=130
    w.halt=w.guided&&!guiding?this.now+18:0
    w.known=this.view.discovered=w.rescued=true
    w.guided=guiding
    w.to=t.id
    delete w.waiting
    delete w.held
    w.permission=guiding?undefined:allegiance(t)
    this.note(guiding?'guiding':'sent',w.to)
    this.j.report({kind:'teacher',town:w.to,craft:w.craft,guiding,name:w.leader,wagon:w.id,role})
    this.sorties.emit(role,'school',this.hero,w,0,42,45,true)
  }
  act(lead:boolean,target?:string){
    const h=this.hero,v=this.view,b=this.b,j=this.j
    const changed=()=>{if(target)j.report({kind:'changed'})}
    if(!h.hp||h.back||h.slot!==-1||j.harvest.flight!==undefined||j.dragon.mounted||j.walking.aboard)return changed()
    const guide=v.wagons.find(w=>w.guided)
    if(lead&&guide){
      const local=this.towns.filter(t=>this.local(t,200)&&t.id!==guide.from&&!j.unliving.occupied(t))
        .sort((a,c)=>dist2(h,a)-dist2(h,c))
      const choices=[...local,this.towns[guide.to]]
      const dest=target?choices.find(t=>teacherTarget(guide,t,this.house(t.id))===target):choices[0]
      if(!dest||j.unliving.occupied(dest)||this.owner(dest)!==dest.owner)return changed()
      return this.direct(guide,dest,false)
    }
    const wagon=!guide&&v.wagons.filter(w=>w.hp>0&&this.local(w,132)&&(!target||target===(lead?
      'guilds:lead:'+w.id:teacherTarget(w,this.towns[w.to],this.house(w.to))))).sort((a,c)=>dist2(h,a)-dist2(h,c))[0]
    if(wagon){
      const dest=this.towns[wagon.to]
      if(!lead&&(wagon.rescued&&!wagon.held||j.unliving.occupied(dest)||this.owner(dest)!==dest.owner))return changed()
      return this.direct(wagon,dest,lead)
    }
    const q=v.houses.find(q=>this.local(this.towns[q.town],188)&&this.towns[q.town].owner===0)
    if(!q?.established)return changed()
    const t=this.towns[q.town]
    if(!safe(b,t)||this.owner(t)!==0)return changed()
    if(lead){
      const to=teacherRoute(this.towns,v.houses,t,q.crafts[0],town=>j.unliving.occupied(town))
      if(!to||this.now<(q.depart??0))return changed()
      if(target&&target!==coachTarget(q,to,this.house(to.id)))return changed()
      const coach=this.send(point(h,h.dir,60),q.crafts[0],to.id,q.town,q.legacy,true)
      if(!coach)return changed()
      q.depart=this.now+1800
      this.direct(coach,to,true)
    }else if(this.now>=(q.call??0)){
      if(target&&target!==hireTarget(q,receivingSquad(t,b.teams[0].squads)))return changed()
      const recruit=this.recruit(t,true)
      if(!recruit){this.note('full',t.id,q.unit);return changed()}
      q.call=this.now+780
      this.note('called',t.id,q.unit)
    }else changed()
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
    // The standard remembers the craft at the moment of its visit.
    // It can found a school in a town which never had one.
    const l=j.legion.view,c=l&&l.captain>=0?this.b.units(0)[l.captain]:undefined
    if(c?.hp&&l&&!c.captive&&!c.recovering){
      const t=this.towns.find(t=>t.owner===0&&safe(this.b,t)&&dist2(t,c)<199**2)
      if(t){
        const learned=this.captain.get(c)
        const q=this.house(t.id)
        if(learned&&learned.serial===c.serial&&learned.town!==t.id&&!q?.crafts.includes(learned.craft)){
          this.receive(t,learned.craft,l.name,learned.town)
          this.captain.delete(c)
        }else if(q?.established){
          if(!q.legacy){q.legacy=l.name;q.lessons++}
          this.captain.set(c,{...this.manifest(t),town:t.id,serial:c.serial})
        }
      }
    }
    this.companies()
  }

  private companies(){
    // A detached company elects an experienced specialist in the field.
    // Commands remain the player's. Captains decide when to protect their
    // own line, and teach a friendly settlement they reach with survivors.
    const groups=new Map<number,Kin[]>(),roster=this.b.units(0)
    for(const k of this.view.members){
      if(k.side!==0||k.soldier===undefined)continue
      const u=roster[k.soldier],order=this.b.teams[0].squads[u.group-1]
      if(!order||order.scout||order.mission==='return'||!this.body(k)||u.captive||u.recovering||u.duty)continue
      const company=groups.get(u.group)??[]
      company.push(k)
      groups.set(u.group,company)
    }
    for(const [id,company] of groups){
      const officer=company.find(k=>k.officer)??company.find(k=>k.veteran)
      if(!officer)continue
      const u=roster[officer.soldier!]
      const rank=roster.filter(p=>p.hp&&!p.duty&&!p.captive&&!p.recovering&&p.group===id&&dist2(u,p)<266**2)
      if(rank.length<2)continue
      if(!officer.officer){
        const l=this.j.legion.view
        officer.officer=l?.captain===u.slot?l.name:
          ['Senna','Kato','Briar','Linn','Rook','Ansel','Yara','Gareth'][(u.slot+u.serial)%8]
        this.sorties.emit(officer.kind,'school',u,u,0,60,69,true)
      }
      if(!officer.taughtAt&&officer.craft){
        const t=this.towns.find(t=>t.owner===0&&t.id!==officer.town&&safe(this.b,t)&&
          dist2(u,t)<199**2&&!this.house(t.id)?.crafts.includes(officer.craft!))
        if(t){
          this.receive(t,officer.craft,officer.officer,officer.town)
          officer.taughtAt=this.now
        }
      }
      if((officer.rally??-600)+480>this.now||u.stun>0)continue
      if(this.sorties.rally(officer,u,rank)){
        officer.rally=this.now
        if(this.local(u,560))this.view.last={what:'rally',town:officer.town,at:this.now,name:officer.officer}
      }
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
      this.invitation()
      this.inherit()
      for(const q of v.houses)this.workshop(q)
    }
    if(v.wagons.length)v.wagons=v.wagons.filter(w=>this.travel(w))
    this.sorties.advance()
    v.members=v.members.filter(k=>{
      if(k.resident){
        const t=this.towns[k.town]
        if(!k.resident.hp)this.death(k.resident)
        else if(t.orcs||t.owner===1){
          this.posts.delete(k.resident.id)
          this.sorties.interrupt(k)
          return false
        }else k.resident.hit=Math.max(0,k.resident.hit-1/30)
      }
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
    if(id!=='witness'){
      v.wagons=v.wagons.filter(w=>w.to!==forge.id)
      b.land.occupy(forge.site,0)
      forge.owner=0
      j.seat=forge.id
    }
    h.dir=0
    b.teams[0].horn=100
    v.discovered=true
    if(id==='witness'){
      // Catch the ordinary engineer caravan on its last stretch. Intercept
      // it, or stand clear and shadow the company after it forms.
      const coach=v.wagons.find(w=>w.craft==='machine'&&w.to===enemy.id)!
      Object.assign(coach,{x:enemy.x-387,y:enemy.y+190,known:true,halt:102})
      move(enemy,-416,117)
      this.house(enemy.id)!.known=true
    }else if(id==='road'){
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
