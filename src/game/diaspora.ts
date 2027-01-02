import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import type { Infantry } from './army'
import type { Mob, Kind } from './content'
import { MID, dist2, type Side, type Vec } from './model'
import { ground } from './raids'
import { rosterLimit } from './muster'
import { wildPlaces } from './wilderness'
import { Sorties, type Salvo } from './sorties'
import { volunteer, joinCompany } from './frontierRule'
import { needs } from './wealth'
import { hireTarget, invention, localCraft, originalCraft, regionalCrafts, receivingSquad, trainingOptions,
  trainingTarget, WORKSHOP_TICKS, workshopYard } from './workshop'
import type { HireIssue } from './roadRecord'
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
  idle?:true
  expedition?:{to:number;at:number;name:string;won?:number}
  mastery?:Partial<Record<Hybrid,number>>; origins?:Partial<Record<Hybrid,Craft>>
  town:number; crafts:Craft[]; unit:Hybrid; arrived:number; established:number; source?:number
  known:boolean; owner:number; made:number; lessons:number; next:number; legacy?:string; call?:number; taught?:Hybrid[]
  routes?:{craft:Craft;from?:number;at:number;leader?:string}[]
}
export type Kin={
  resident?:Mob; march?:number; officer?:string; craft?:Craft; taughtAt?:number; rally?:number
  town:number; kind:Hybrid; born:number; soldier?:number; side?:Side; serial?:number; guard?:number
  honors:number; veteran:boolean; leader?:string; ready:number; cast?:Salvo; revived?:boolean; shield?:number; ward?:number
}
export type DiasporaView={
  houses:Workshop[]; members:Kin[]; salvos:Salvo[]
  observed?:Hybrid[]
  last?:{what:'arrived'|'trained'|'mastered'|'called'|'discovered'|'ember'|'full'|'revived'|'chorus'|'march'|'rally';at:number;town:number;kind?:Hybrid;name?:string}
  armored?:number; discovered:boolean; chorus?:number; united?:number; links:number; nearby?:number
}
type HornResponse=Pick<DiasporaView,'links'|'chorus'|'united'|'last'>
const point=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const copy=({x,y}:Vec)=>({x,y})
const safe=(b:Basin,t:FrontierTown)=>!t.danger && !b.journey!.unliving.occupied(t)
export class Diaspora {
  readonly view:DiasporaView={houses:[],members:[],salvos:[],links:0,discovered:false}
  readonly sorties:Sorties
  private serial=0
  private engineeringAt?:number
  private roster=new WeakMap<Infantry,Kin>()
  private posts=new Map<number,Kin>()
  private responses?:Partial<Record<Side,HornResponse>>
  private nearbyKinds?:Set<Hybrid>
  private otherObserved?:Hybrid[]
  private regionalSchools?:true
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
  // A co-ruler shares discoveries. Independent rulers share the physical
  // workshop and its veterans, never the right to order a new specialty.
  observed(id=this.b.game.seatId){
    return this.b.realms&&id?(this.otherObserved??=[]):(this.view.observed??=[])
  }
  private learned(t:FrontierTown,role:Hybrid){
    return !this.j.opening||t.owner!==0||this.observed(this.b.realms?.owner(t)).includes(role)
  }
  // Old saves have no observation list. Only recover actual service and
  // training records, not every default recipe on an unstaffed plot.
  restoreSightings(){
    if(!this.j.opening||this.view.observed||this.otherObserved)return
    for(const q of this.view.houses){
      const t=this.towns[q.town]
      if(t.owner!==0)continue
      const known=this.observed(this.b.realms?.owner(t))
      const history=Object.keys(q.mastery??{}) as Hybrid[]
      for(const role of [q.unit,...q.taught??[],...history]){
        if((!q.idle||this.lessons(q,role)>0)&&!known.includes(role))known.push(role)
      }
    }
    for(const k of this.view.members){
      if(k.side!==0||k.soldier===undefined)continue
      const u=this.b.units(0)[k.soldier]
      if(!u?.hp||u.serial!==k.serial)continue
      const known=this.observed(u.captain??0)
      if(!known.includes(k.kind))known.push(k.kind)
    }
  }

  private observe(){
    const b=this.b,j=this.j,known=this.observed()
    if(known.length===Object.keys(arms).length||j.pass?.expedition)return
    const other=b.realms?undefined:b.game.partner
    const see=(kind:Hybrid,p:Vec)=>{
      if(known.includes(kind)||!b.survey[0].live(p))return
      if(!this.local(p)&&!(other?.hp&&!other.back&&dist2(other,p)<432**2))return
      known.push(kind)
      j.report({kind:'sighting',role:kind})
    }
    for(const k of this.view.members){
      if(known.includes(k.kind))continue
      const p=this.body(k)
      if(p)see(k.kind,p)
    }
  }
  private note(what:NonNullable<DiasporaView['last']>['what'],town:number,kind?:Hybrid){
    this.view.last={what,town,kind,at:this.now}
  }

  dawn(){
    const places=wildPlaces()
    // One rival starts with a mixed garrison.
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
        // In legacy adventures the foundry's distance set the pace of the
        // first mixed raid. Keep that travel time (119 units per second)
        // even though the rival now learns engineering at home.
        if(!this.j.opening)this.engineeringAt=Math.sqrt(dist2(target,this.j.harvest.forge))*60/119
      }
    }
  }

  // Give regional specialties a place in the war. Unclaimed towns fit
  // their existing workshops and garrisons according to local craft.
  private establishRegionalSchools(){
    if(this.regionalSchools||!this.j.memory)return
    this.regionalSchools=true
    const towns=this.towns.filter(t=>t.id!==0&&!t.city&&!t.changed&&t.owner===-1&&this.owner(t)===-1&&safe(this.b,t))
    const fields=this.j.wealth.riches.fields
    for(const [role,craft,culture] of regionalCrafts){
      if(this.view.houses.some(q=>q.unit===role&&this.towns[q.town].owner===-1))continue
      const sources=fields.filter(p=>p.good===needs[role])
      const distance=(t:FrontierTown)=>Math.min(...sources.map(p=>dist2(p,t)))
      const town=towns.filter(t=>!this.house(t.id)&&invention(t,[craft])===role).sort((a,b)=>
        Number(b.culture===culture)-Number(a.culture===culture)||distance(a)-distance(b)||a.id-b.id)[0]
      if(!town)continue
      const house=this.receive(town,craft)
      house.established=this.now
      house.next=this.now+WORKSHOP_TICKS
      if(town.orcs||town.site<0)this.guard(house)
      else this.stationGuard(house,town)
    }
  }

  // Called as soon as the town and banner agree. Reopening a captured
  // or restored town keeps the current unit, mastery, quota and cooldown.
  open(t:FrontierTown){
    if(!this.j.opening||t.owner!==0||t.orcs||this.owner(t)!==0)return
    let q=this.house(t.id)
    if(!q){
      q=this.receive(t,localCraft[t.culture])
      // Simply taking the flag cannot redirect the local levy or reserve
      // materials. Only an explicit hire or training order starts that.
      q.idle=true
    }
    q.established ||= this.now||1
    if(!this.learned(t,q.unit))q.idle=true
    q.known=this.view.discovered=true
    return q
  }

  // Ordinary settlers may bring a tradition to an independent town.
  manifest(t:FrontierTown):Manifest{
    const q=this.house(t.id)
    if(q?.established)return {craft:q.crafts[0],leader:q.legacy}
    return {craft:t.culture==='orchard'?'spirit':t.culture==='orc'?'giant':
      t.culture==='raider'?'wolf':'stone'}
  }
  refugees(t:FrontierTown,from:FrontierTown,city=false,cargo=this.manifest(from)){
    if(this.j.opening&&t.owner===0)return
    if(city)this.receive(t,'giant',cargo.leader,from.id)
    // Preserve the knowledge they left with, even if their old town fell
    // or learned a different craft while the cart was on the road.
    if(!city||cargo.craft!=='giant')this.receive(t,cargo.craft,cargo.leader,from.id)
  }
  private lessons(q:Workshop,kind:Hybrid){
    return kind===q.unit?q.lessons:q.mastery?.[kind]??0
  }
  private training(q:Workshop,kind:Hybrid):Craft{
    return originalCraft(this.towns[q.town],q,kind)
  }
  private teacher(q:Workshop,kind:Hybrid){
    const craft=this.training(q,kind)
    return q.routes?.find(r=>r.craft===craft)?.leader??(craft===q.crafts[0]?q.legacy:undefined)
  }
  private selectTraining(q:Workshop,role:Hybrid){
    const previous=q.unit
    delete q.idle
    q.origins??={}
    q.origins[role]??=this.training(q,role)
    q.taught??=[]
    if(!q.taught.includes(previous))q.taught.push(previous)
    q.mastery??={}
    q.mastery[previous]=q.lessons
    q.unit=role
    q.lessons=q.mastery[role]??0
  }
  receive(t:FrontierTown,craft:Craft,leader?:string,from?:number){
    let house=this.house(t.id)
    const route={craft,from,leader,at:this.now}
    const seen=t.owner===0||!!this.local(t)
    if(!house){
      house={town:t.id,crafts:[craft],unit:invention(t,[craft]),arrived:this.now,established:0,
        known:seen,owner:t.owner,made:0,lessons:0,next:0,legacy:leader,routes:[route],taught:[]}
      this.view.houses.push(house)
    }else{
      if(seen)house.known=true
      // Even an arrival already in transit in an old save cannot change
      // the player's selection or restart the town's hiring clock.
      if(this.j.opening&&t.owner===0||house.crafts.includes(craft))return house
      const oldCraft=this.training(house,house.unit)
      house.crafts.unshift(craft)
      house.routes??=[]
      house.routes.push(route)
      house.legacy=leader
      house.origins??={}
      house.origins[house.unit]=oldCraft
      const next=invention(t,house.crafts)
      if(house.unit===next||house.taught?.includes(next))return house
      house.origins[next]=craft
      this.selectTraining(house,next)
      house.arrived=this.now
      house.established=0
      house.made=0
      delete house.call
    }
    // Opening recruitment on capture or load is not an arrival event.
    if(!this.j.opening||t.owner!==0){
      this.sorties.emit(house.unit,'school',t,t,0,82,109,t.owner===0)
      if(house.known)this.note('arrived',t.id,house.unit)
    }
    return house
  }

  member(u:Infantry){
    const k=this.roster.get(u)
    return k?.serial===u.serial?k:undefined
  }
  // Use the ordinary enlistment pipeline. The additional craft is tied
  // to this life and this squad, not to the next occupant of the slot.
  enlist(u:Infantry,t:FrontierTown,force:boolean|{requested:Hybrid}=false,kind?:Hybrid,manual=false){
    const q=this.house(t.id)
    if(!q?.established || !force && (q.idle || t.recruits%3!==2 || t.site>=0 && t.recruits<8))return
    if(this.member(u)||t.owner!==u.side||this.owner(t)!==u.side)return
    // A standing order commissions a specific design for one real recruit.
    // Only the legacy exhibition (kind) bypasses workshop fees and reports.
    const requested=typeof force==='object'?force.requested:undefined
    const design=requested??kind??q.unit
    if(!this.learned(t,design))return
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
      if(!requested)delete q.idle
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
    if(!t.owner && this.b.realms && !this.b.realms.held(t))return
    const q=this.house(t.id)
    if(!q?.established||!this.learned(t,q.unit)||q.made>=2&&!this.j.nations?.canOutfit(t.id,q.unit))return
    const u=volunteer(this.b,t,t.owner)
    if(!u)return
    if(manual&&!u.side&&this.b.game.partner)u.captain=this.b.game.seatId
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
  private stationGuard(q:Workshop,t:FrontierTown){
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
        if(!j.opening)q.made=0
      }
    }
    if(t.owner===0)q.known=true
    if(q.known)this.view.discovered=true
    if(!safe(b,t))return
    if(!q.established && this.now-q.arrived>=WORKSHOP_TICKS){
      q.established=this.now
      q.next=this.now+45
      this.sorties.emit(q.unit,'school',t,t,0,100,159,t.owner===0)
      if(this.local(t))this.note('trained',t.id,q.unit)
    }
    if(!q.established)return
    // The rival still fields its second company without a civilian convoy.
    if(t.orcs&&q.source!==undefined&&this.now>=Math.max(240,this.engineeringAt??0)&&!q.crafts.includes('machine')){
      this.receive(t,'machine')
      return
    }
    if((j.opening||q.crafts.includes('machine')) && !this.view.armored && j.dragon.stage==='grown' &&
      t.owner===0 && this.local(t,260)){
      this.view.armored=this.now
      if(!j.opening&&!q.crafts.includes('dragon'))this.receive(t,'dragon','Ember')
      this.note('ember',t.id,'ironwing')
      this.sorties.emit('ironwing','school',t,j.dragon.ally??this.hero,0,86,128,true)
    }
    if(t.owner===-1&&t.orcs)this.expedition(q,t)
    // In the main campaign TownDrill owns automatic training. Opening
    // a town must not issue a second wave or spend its stores on its own.
    if(t.owner===0&&j.opening||!q.established||this.now<q.next)return
    const stationed=this.view.members.filter(k=>k.town===q.town&&k.kind===q.unit&&k.march===undefined)
    if(t.owner!==-1){
      if(!(t.owner===1 && j.conquest?.rival) && stationed.filter(k=>k.side===t.owner).length<2 && q.made<6)this.recruit(t)
    }else if(t.site>=0&&t.owner===-1&&!t.orcs&&!q.made){
      this.stationGuard(q,t)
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
  act(lead:boolean,target?:string){
    const h=this.hero,b=this.b,j=this.j
    const changed=(hireIssue:HireIssue='town')=>{
      if(target)j.report({kind:'changed',hireIssue})
    }
    const train=target?.startsWith('guilds:train:')
    if(lead||target!==undefined&&!train&&!target.startsWith('guilds:recruit:'))return
    // The target always identifies the town being charged, regardless of
    // where the commander is standing. Older battle trials use a local key.
    const held=(t:FrontierTown)=>j.opening?j.opening.construction.held(t):t.owner===0&&this.owner(t)===0
    const t=target===undefined?this.towns.find(t=>this.local(t,188)&&held(t)&&this.house(t.id)?.established):
      this.towns[Number(target.split(':',3)[2])]
    const q=t&&this.house(t.id)
    if(!t||!q?.established||!held(t)||!safe(b,t))return changed(train?'training':'town')
    if(train){
      const role=trainingOptions(t,q).find(k=>trainingTarget(q,k)===target)
      if(!role)return changed('training')
      if(!this.learned(t,role))return changed('unseen')
      const previous=q.unit
      this.selectTraining(q,role)
      j.report({kind:'lesson',step:'switched',town:t.id,role,previous,craft:this.training(q,role)})
      return
    }
    if(!this.learned(t,q.unit))return changed('unseen')
    if(!h.hp||h.back)return j.report({kind:'changed',issue:'wounded'})
    if(h.slot!==-1||j.harvest.flight!==undefined||j.dragon.mounted||j.walking.aboard)
      return j.report({kind:'changed',issue:'foot'})
    if(this.now>=(q.call??0)){
      if(target&&target!==hireTarget(q,receivingSquad(t,b.teams[0].squads)))return changed('changed')
      if(q.made>=2&&!j.nations.canOutfit(t.id,q.unit))return changed('supplies')
      const recruit=this.recruit(t,true)
      if(!recruit){
        this.note('full',t.id,q.unit)
        if(b.realms)return changed(b.realms.canRecruit?'space':'company')
        if(!this.j.unliving.vacancies())return changed('company')
        if(b.teams[0].muster!.entered>=rosterLimit(b.teams[0].era,b.teams[0].muster)){
          if(!b.game.army.reserves[0])return changed('reserves')
          if(!b.teams[0].muster!.eligible)return changed('recover')
        }
        return changed('space')
      }
      q.call=this.now+780
      this.note('called',t.id,q.unit)
    }else changed('cooldown')
  }
  private canAnswer(k:Kin){
    if(k.side!==0)return false
    const u=this.body(k)
    return u && 'formation' in u&&(!this.b.game.partner||u.captain===this.b.game.seatId)&&
      !u.captive&&!u.duty&&!u.recovering&&dist2(u,this.hero)<450**2
  }
  private nearby(kinds=new Set<Hybrid>()){
    kinds.clear()
    for(const k of this.view.members)if(this.canAnswer(k))kinds.add(k.kind)
    return kinds.size
  }
  snapshot():DiasporaView{
    const v=this.view,game=this.b.game
    const discoveries=this.j.opening?{observed:this.observed()}:undefined
    if(!game.partner)return discoveries?{...v,...discoveries}:v
    // Both screens draw all troops and salvos. Only the viewing captain's
    // company can answer their horn, including in a shared kingdom.
    const own=this.responses?.[game.seatId]
    const nearby=this.nearby(this.nearbyKinds??=new Set<Hybrid>())
    return {...v,...discoveries,nearby,links:own?.links??0,chorus:own?.chorus,united:own?.united,
      last:v.last?.what==='chorus'?own?.last:v.last}
  }
  horn(){
    const pack=this.view.members.filter(k=>this.canAnswer(k))
    if(!pack.length&&!this.view.armored)return
    this.sorties.horn(pack)
    if(this.view.links>1)this.note('chorus',pack[0].town)
    const game=this.b.game
    if(game.partner){
      this.responses??={}
      const own:HornResponse=this.responses[game.seatId]??={links:0}
      const {links,chorus,united,last}=this.view
      own.links=links
      if(links)own.chorus=chorus
      if(links>1)own.last=last
      if(links>=4)own.united=united
    }
  }
  private inherit(){
    const j=this.j
    // An experienced standard still contributes to local veteran training.
    const l=j.legion.view,c=l&&l.captain>=0?this.b.units(0)[l.captain]:undefined
    if(c?.hp&&l&&!c.captive&&!c.recovering){
      const t=this.towns.find(t=>t.owner===0&&(!this.b.realms||this.b.realms.owner(t)===c.captain)&&safe(this.b,t)&&dist2(t,c)<199**2)
      if(t){
        const q=this.house(t.id)
        if(q?.established&&!q.legacy){q.legacy=l.name;q.lessons++}
      }
    }
    this.companies()
  }

  private companies(){
    // A detached company elects an experienced specialist in the field.
    // Commands remain the player's. Captains decide when to protect their
    // own line, and teach a friendly settlement they reach with survivors.
    const groups=new Map<import('./content').Dispatch,Kin[]>(),roster=this.b.units(0)
    for(const k of this.view.members){
      if(k.side!==0||k.soldier===undefined)continue
      const u=roster[k.soldier],order=this.b.squadsFor(u)[u.group-1]
      if(!order||order.scout||order.mission==='return'||!this.body(k)||u.captive||u.recovering||u.duty)continue
      const company=groups.get(order)??[]
      company.push(k)
      groups.set(order,company)
    }
    for(const company of groups.values()){
      const officer=company.find(k=>k.officer)??company.find(k=>k.veteran)
      if(!officer)continue
      const u=roster[officer.soldier!]
      const rank=roster.filter(p=>p.hp&&!p.duty&&!p.captive&&!p.recovering&&p.group===u.group&&
        (!this.b.realms||p.captain===u.captain)&&dist2(u,p)<266**2)
      if(rank.length<2)continue
      if(!officer.officer){
        const l=this.j.legion.view
        officer.officer=l?.captain===u.slot?l.name:
          ['Senna','Kato','Briar','Linn','Rook','Ansel','Yara','Gareth'][(u.slot+u.serial)%8]
        this.sorties.emit(officer.kind,'school',u,u,0,60,69,true)
      }
      if(!this.j.opening&&!officer.taughtAt&&officer.craft){
        const t=this.towns.find(t=>t.owner===0&&t.id!==officer.town&&safe(this.b,t)&&
          (!this.b.realms||this.b.realms.owner(t)===u.captain)&&dist2(u,t)<199**2&&!this.house(t.id)?.crafts.includes(officer.craft!))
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
  advance(){
    const v=this.view
    if(v.salvos.length)v.salvos=v.salvos.filter(c=>this.now<c.at+c.wind+c.live)
    if(this.now%12===0){
      if(this.j.opening){
        this.establishRegionalSchools()
        this.observe()
        if(this.b.realms)this.b.game.asCaptain(1,()=>this.observe())
        for(const t of this.towns)if(t.owner===0)this.open(t)
      }
      this.inherit()
      for(const q of v.houses){
        const owner=this.b.realms?.owner(this.towns[q.town])
        if(owner===undefined)this.workshop(q)
        else this.b.game.asCaptain(owner,()=>this.workshop(q))
      }
    }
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
      const fight=()=>this.sorties.fight(k,body,this.towns[k.town])
      if(this.b.game.partner && 'formation' in body && !body.side)this.b.game.asCaptain(body.captain??0,fight)
      else fight()
      return true
    })
    if(!this.b.game.partner)v.nearby=this.nearby()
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
      b.land.occupy(forge.site,0)
      forge.owner=0
      j.seat=forge.id
    }
    h.dir=0
    b.teams[0].horn=100
    v.discovered=true
    if(id==='witness'){
      // The rehearsal starts just before the second company trains.
      delete this.engineeringAt
      move(enemy,-416,117)
      this.house(enemy.id)!.known=true
    }else if(id==='road'){
      move(forge,-421,103)
      built('wolf')
      add('shield',-31,-59);add('archer',-45,31)
      raid(2,155)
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
      allies('ironwolf','ironwolf','thunder')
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
    b.survey[0].refresh(b,0)
  }
}
