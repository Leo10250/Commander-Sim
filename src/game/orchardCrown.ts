import type { Grave } from './afterlife'
import type { Basin } from './basin'
import { BANK } from './atlas'
import { machine, TYPES, type Owner } from './content'
import type { Culture, FrontierTown, FrontierWagon } from './frontier'
import type { Hearth } from './heart'
import { linkRoad, placeWagon, roadLength, roadPoint, trunk } from './kingsRoad'
import { HERO_HP, MID, dist2, facing, type Vec } from './model'
import { ground } from './raids'
import { spend, stock } from './wealth'

type Camp=Vec & {at:number;bridge:number;opened?:number;families:number}
export type Garden=Vec & {
  town:number;trees:Vec[];doses:number;camp?:Camp;families:Culture[];harvest?:number;master?:number
  beds:number;patient?:string
}
export type Medic=Vec & {
  town:number;dir:number;moving:boolean;lantern:boolean;pine?:Vec;carrying?:string
  call?:Vec;hit?:number;rest?:number;quiver?:boolean
}
type Report=Vec & {at:number;town:number;what:'crossing'|'ward'|'return'|'heal'|'arrive'|'hurt';who?:string}
type Deck={town:number;doses:number;patient?:Vec & {at:number};saved?:number}
export type OrchardView={gardens:Garden[];teams:Medic[];report?:Report;deck?:Deck}

type Ward={garden:Garden;medic:Medic;visits:number;harvest:number;invite:number;healing:number;patient?:Grave;dispatch?:Grave}
const pos=({x,y}:Vec)=>({x,y})
const bank=(p:Vec)=>p.x<MID.x?-1:1

// Each ward has one real stretcher. The dead cart, the reliquary and the
// stretcher can race to a casualty. Only whoever reaches it can take it.
export class OrchardCrown {
  readonly view:OrchardView={gardens:[],teams:[]}
  private wards=new Map<number,Ward>()
  private aboard?:Grave
  private passengers=new Set<FrontierWagon>()
  private invited=new Set<number>()
  constructor(private b:Basin){}
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}
  private get f(){return this.b.frontier!}
  patientPosition(serial:number):Vec|undefined{
    if(this.aboard?.side===0&&this.aboard.serial===serial)return this.j.walking
    for(const w of this.wards.values())
      if(w.patient?.side===0&&w.patient.serial===serial)return w.medic
  }
  private ward(h:Hearth){
    const old=this.wards.get(h.town)
    if(old)return old
    const garden:Garden={...pos(h),town:h.town,doses:0,trees:[],beds:0,families:[]}
    const medic:Medic={...pos(h),town:h.town,dir:0,moving:false,lantern:false}
    const w:Ward={garden,medic,visits:this.f.towns[h.town].visits,harvest:this.now+600,invite:this.now+240,healing:0}
    this.wards.set(h.town,w)
    this.view.gardens.push(garden)
    this.view.teams.push(medic)
    return w
  }
  private report(h:Hearth,p:Vec,what:Report['what'],who?:string){
    if(what==='heal'&&this.view.report&&this.now-this.view.report.at<120)return
    if(h.owner===0 || this.b.survey[0].live(p))
      this.view.report={...pos(p),at:this.now,town:h.town,what,who}
  }
  private deed(h:Hearth,w:Ward){
    h.deeds++
    h.level=Math.max(h.level,h.deeds>=4?3:h.deeds>=1?2:1)
    if(h.level===3&&w.garden.master===undefined){
      w.garden.master=this.now
      this.f.towns[h.town].sanctuary=this.now
      this.j.stand.emit('pledge',h,h,h,0,66,16,130,h.owner)
    }
  }
  // Plant beside an actual road, extending the avenue with each visit.
  private plant(w:Ward,t:FrontierTown){
    const g=w.garden
    if(g.trees.length>=12)return
    const links=this.f.roads.filter(v=>v.includes(t.id))
    if(!links.length)return
    const pair=links[Math.floor(g.trees.length/4)%links.length]
    const to=pair[0]===t.id?pair[1]:pair[0]
    const path=linkRoad(t.id,to)
    if(!path.length)return
    const distance=(t.site<0?233:333)+63*Math.floor(g.trees.length/2)
    if(distance>(roadLength(t.id,to)??0)-160)return
    const p=roadPoint(path,distance),sign=g.trees.length%2?1:-1
    const q=ground(this.b,{x:p.x-sign*44*Math.sin(p.dir),y:p.y+sign*44*Math.cos(p.dir)})
    if(Math.abs(q.x-MID.x)>BANK+18)g.trees.push(q)
  }
  private tend(h:Hearth,w:Ward,t:FrontierTown){
    const g=w.garden,q=this.j.wealth.stores[t.id]
    if(g.camp?.opened&&g.camp.families<6){
      // A stranded household can stay. Only settlers hand over population.
      // Merchant wagons, escorted refugees and their goods are untouched.
      const c=g.camp
      const family=this.j.walking.breaches.some(p=>p.y===c.bridge)&&this.f.wagons.find(v=>
        v.kind==='settlers'&&v.load&&!v.stopped&&!v.manifest&&bank(v)===bank(h)&&
        bank(this.f.towns[v.to])!==bank(h)&&dist2(v,c)<300**2&&this.f.towns[v.from].owner===h.owner)
      if(family){
        t.population+=family.load
        c.families+=family.load
        this.f.wagons.splice(this.f.wagons.indexOf(family),1)
        this.report(h,c,'arrive',String(family.load))
        this.deed(h,w)
      }
    }
    if(!t.danger){
      const desired=2*h.level+2*Math.max(0,t.visits-w.visits)
      if(g.trees.length<desired)this.plant(w,t)
      if(this.now>=w.harvest){
        w.harvest=this.now+900
        if(g.trees.length>=2){
          q.stock.fruit=Math.min(9,stock(q,'fruit')+Math.floor(g.trees.length/2))
          g.harvest=this.now
        }
      }
      if(g.doses<2&&!this.j.nations.crown.needs(t.id,'fruit')&&spend(q,'fruit'))g.doses+=3
    }
    if(h.level>=3&&this.now>=w.invite&&g.doses&&!t.danger){
      w.invite=this.now+900
      const from=this.f.roads.filter(link=>link.includes(t.id)).map(([a,b])=>this.f.towns[a===t.id?b:a])
        .find(a=>!this.invited.has(a.id)&&a.population>8&&(a.danger||a.scorched||a.orcs||
          this.j.unliving.occupied(a)||a.prosperity<t.prosperity*.7)&&!this.f.wagons.some(v=>v.from===a.id&&v.kind==='refugees'))
      if(from)this.invite(from,t)
    }
    for(const v of this.f.wagons)if(v.to===h.town&&v.kind==='refugees')this.passengers.add(v)
    for(const v of this.passengers){
      if(v.to!==t.id||this.f.wagons.includes(v))continue
      this.passengers.delete(v)
      if(dist2(v,t)>58**2)continue
      const culture=this.f.towns[v.from].culture
      if(!g.families.includes(culture))g.families.push(culture)
      this.deed(h,w)
      this.report(h,h,'arrive',String(v.load))
    }
  }
  private invite(from:FrontierTown,t:FrontierTown,remaining?:number){
    const load=Math.min(6,from.population-4)
    if(load<=0)return
    const wagon:FrontierWagon={...pos(from),from:from.id,to:t.id,kind:'refugees',load,
      manifest:this.j.guilds.manifest(from),dir:facing(from,t)}
    from.population-=load
    this.invited.add(from.id)
    placeWagon(wagon,remaining===undefined?0:Math.max(0,(roadLength(from.id,t.id)??0)-remaining))
    this.f.wagons.push(wagon)
    this.passengers.add(wagon)
  }

  private walk(m:Medic,to:Vec,s:Owner){
    const b=this.b,log=this.j.road.log,step=(m.lantern?244:142)/30
    if(!m.pine&&m.lantern&&log!==undefined&&bank(m)!==bank(to)&&Math.abs(log-m.y)<960&&
      this.j.walking.breaches.some(p=>p.y===trunk()?.bridge)){
      const edge={x:MID.x+bank(m)*(BANK+10),y:log}
      if(dist2(m,edge)<9**2)m.pine={x:MID.x-bank(m)*(BANK+10),y:log}
      else to=edge
    }
    const q=m.pine??b.navigation.roam(m,to)
    const d=Math.min(step,Math.sqrt(dist2(m,q)))
    if(d>.2){
      m.dir=facing(m,q)
      m.x+=Math.cos(m.dir)*d
      m.y+=Math.sin(m.dir)*d
      m.moving=true
    }
    if(m.pine){
      if(dist2(m,m.pine)<1)delete m.pine
    }else b.constrain(m,s===1?1:0)
  }
  private valid(g:Grave){
    if(g.side===-1||g.serial===undefined||TYPES[g.kind].major||TYPES[g.kind].air)return
    const u=this.b.units(g.side).find(u=>u.serial===g.serial)
    if(u&&!u.hp&&u.vacantUntil!==undefined&&!u.captive&&this.b.game.heroes[g.side].slot!==u.slot)return u
  }
  private bringHome(h:Hearth,w:Ward,at:Vec){
    const g=w.patient!
    delete w.patient
    delete w.medic.carrying
    this.admit(h,w,g,at)
  }
  private admit(h:Hearth,w:Ward,g:Grave,at:Vec){
    const u=this.valid(g),b=this.b
    if(!u||u.side!==h.owner){this.drop(g,at);return}
    // Same body, serial, experience and class. Do not buy a reserve and
    // do not undo the loss if this slot already received a replacement.
    const s=u.side
    Object.assign(u,pos(at),{hp:Math.ceil(TYPES[u.kind].hp*.72),vacantUntil:undefined,rest:0,stun:0,
      hurt:0,swing:0,moving:false,vx:0,vy:0,coveredUntil:this.now+120,defeatedBy:undefined})
    b.constrain(u,s)
    this.j.unliving.revived(u)
    b.record[s].losses=Math.max(0,b.record[s].losses-1)
    b.teams[s].muster!.losses=b.record[s].losses
    b.strengths[s]=b.game.army.count(b.game.heroes[s])
    if(g.name)this.j.legion.rescued(u,g.name)
    this.j.legion.enlist(u,this.f.towns[h.town])
    this.j.stand.emit('mend',u,u,u,0,55,26,108,s)
    w.garden.beds=this.now+168
    w.garden.patient=g.name
    this.deed(h,w)
    this.report(h,u,'return',g.name)
    if(g.name)this.j.chronicle.tell(u,`${h.name} brought ${g.name} back from the battlefield.`,`${h.name} 把 ${g.name} 从战场救了回来。`)
  }
  private drop(g:Grave,p:Vec){
    const {name,side,serial,color,town,drill,gear}=g
    this.j.unliving.remember(ground(this.b,pos(p)),g.kind,{name,side,serial,color,town,drill,gear})
  }
  private heal(h:Hearth,w:Ward,p:Vec){
    const s=h.owner,b=this.b
    let treated=false
    if(s!==-1){
      const hero=b.game.heroes[s]
      if(hero.hp&&!hero.back&&hero.slot<0&&hero.hp<HERO_HP&&dist2(hero,p)<140**2){
        hero.hp=Math.min(HERO_HP,hero.hp+165)
        treated=true
      }
      b.game.army.nearby(p,140,u=>{
        if(!u.hp||u.captive||machine(u.kind))return
        const max=TYPES[u.kind].hp
        if(u.hp<max){
          u.hp=Math.min(max,u.hp+46)
          treated=true
        }
      },s)
    }
    for(const u of this.f.view.folk??[]){
      if(!u.hp||u.hp>=u.max||u.side!==-1&&u.side!==s||dist2(u,p)>140**2)continue
      u.hp=Math.min(u.max,u.hp+75)
      treated=true
    }
    if(treated){
      w.garden.doses--
      this.j.stand.emit('mend',p,p,p,0,44,16,140,s)
      this.deed(h,w)
      this.report(h,p,'heal')
    }
  }
  private dispatch(h:Hearth,w:Ward){
    const {garden:g,medic:m}=w
    const t=this.f.towns[h.town]
    const j=this.j
    m.moving=false
    delete m.quiver
    if(m.pine){this.walk(m,m.pine,h.owner);return}
    if(m.rest&&m.rest>this.now)return
    if(this.now%30===0){
      // An ambush spills the litter. The hearse can take the patient again.
      const foe=this.b.creatures.find(v=>v.hp&&dist2(m,v)<43**2&&(!v.undead||v.undead.role!=='wagon'))
      if(foe||h.owner!==-1&&this.b.game.army.closest(h.owner===0?1:0,m,42)){
        if(w.patient)this.drop(w.patient,m)
        delete w.patient
        delete w.dispatch
        delete m.carrying
        delete m.call
        m.hit=this.now
        m.rest=this.now+78
        this.report(h,m,'hurt')
        return
      }
    }
    const gap=this.j.walking.breaches.find(p=>p.y===trunk()?.bridge)
    if(g.camp&&!g.camp.families&&!gap&&(!g.camp.opened||this.now-g.camp.opened>720))delete g.camp
    const shelter=g.camp?.opened?g.camp:h
    if(w.patient){
      if(dist2(m,shelter)>26**2)this.walk(m,shelter,h.owner)
      else this.bringHome(h,w,shelter)
      return
    }
    if(!g.doses){
      if(dist2(m,h)>28**2)this.walk(m,h,h.owner)
      return
    }
    if(!g.camp&&gap&&this.now%12===0&&dist2(h,{x:MID.x,y:gap.y})<2400**2&&
      this.f.wagons.some(v=>v.load&&bank(v)===bank(h)&&Math.abs(v.x-MID.x)<680&&Math.abs(v.y-gap.y)<380)){
      const p=ground(this.b,{x:MID.x+bank(h)*(BANK+112),y:gap.y+119})
      g.camp={...p,bridge:gap.y,at:this.now,families:0}
      if(!m.lantern&&w.dispatch&&bank(w.dispatch)!==bank(h)){
        delete w.dispatch
        delete m.call
      }
      this.report(h,p,'crossing')
    }
    if(g.camp&&!g.camp.opened){
      if(dist2(m,g.camp)>17**2){this.walk(m,g.camp,h.owner);return}
      g.camp.opened=this.now
      g.doses--
      this.j.stand.emit('evacuate',m,m,m,0,58,18,120,h.owner)
      this.report(h,m,'ward')
      this.deed(h,w)
      return
    }
    if(w.dispatch&&(!j.afterlife.graves.includes(w.dispatch)||!this.valid(w.dispatch)||w.dispatch.side!==h.owner)){
      delete w.dispatch
      delete m.call
    }
    const frost=j.nations.frost,ford=j.road.log
    const blocked=!!gap&&!m.lantern&&!frost.view.ice
    if(!w.dispatch&&this.now%12===0&&h.owner!==-1){
      const reach=m.lantern?2400:1240
      const fordInReach=ford!==undefined&&Math.abs(m.y-ford)<870&&frost.canBridge(h.town)
      const reachable=(a:Grave)=>!blocked||bank(a)===bank(m)||
        (fordInReach&&(a.name||a.claimed!==undefined)&&Math.abs(a.y-ford)<870)
      const best=(a:Grave)=>dist2(m,a)/(a.name?8:a.claimed?4:1)
      const casualty=j.afterlife.graves.filter(a=>a.side===h.owner&&this.now-a.at<1500&&
        dist2(shelter,a)<reach**2&&reachable(a)&&this.valid(a)&&
        ![...this.wards.values()].some(q=>q.dispatch===a)).sort((a,b)=>best(a)-best(b))[0]
      if(casualty){
        w.dispatch=casualty
        m.call=pos(casualty)
      }
    }
    const a=w.dispatch
    if(a){
      // A lantern wolf can take the pine for free. Otherwise send the
      // fletcher to the water. If archers have used the last quiver, turn
      // back. An ally can still repair the bridge and restart the rescue.
      if(blocked&&bank(a)!==bank(m)){
        if(ford===undefined||!frost.canBridge(h.town)){
          delete w.dispatch
          delete m.call
          return
        }
        const edge={x:MID.x+bank(m)*(BANK+41),y:ford}
        if(dist2(m,edge)>15**2){
          m.quiver=true
          this.walk(m,edge,h.owner)
        }
        else frost.rescue(h.town,m,a.name)
        return
      }
      if(dist2(m,a)>23**2){this.walk(m,a,h.owner);return}
      const u=this.valid(a)
      if(u&&j.unliving.bury(a)){
        u.vacantUntil=Math.max(u.vacantUntil!,this.now+900)
        w.patient=a
        m.carrying=a.name??''
        g.doses--
        j.unliving.emit('purify',a,m,0,44,35,true)
      }
      delete w.dispatch
      delete m.call
      return
    }
    const hero=h.owner===-1?undefined:this.b.game.heroes[h.owner]
    const aid=hero?.hp&&!hero.back&&hero.hp<HERO_HP*.65&&dist2(hero,shelter)<(m.lantern?2200:1010)**2&&
      (m.lantern||!gap||bank(hero)===bank(m))?hero:undefined
    const folk=this.f.view.folk?.find(u=>u.hp&&u.hp<u.max*.55&&(u.side===h.owner||u.side===-1)&&
      dist2(u,shelter)<600**2&&(!gap||bank(u)===bank(m)))
    const goal=aid??folk??shelter
    if(dist2(m,goal)>(aid||folk?58:26)**2)this.walk(m,goal,h.owner)
    if(this.now>=w.healing){
      w.healing=this.now+78
      this.heal(h,w,m)
      // The apprentices tend the ward while their teacher is in the field.
      if(h.level>=2&&g.doses&&dist2(m,h)>145**2&&!t.danger)this.heal(h,w,h)
    }
  }
  // The mobile ward brings its own stock from a real garden. The crew
  // can recover one veteran at a time, even while the city is moving.
  private deck(homes:Hearth[]){
    const city=this.j.walking,v=this.view
    const open=city.ally&&city.hp&&city.crew.some(u=>u.kind==='healer'&&u.hp)
    let h=homes.find(a=>a.town===v.deck?.town&&a.owner===0)
    if(v.deck&&(!open||!h)){
      if(this.aboard)this.drop(this.aboard,city)
      delete this.aboard
      delete v.deck
    }
    if(!open)return
    const near=homes.find(a=>a.owner===0&&
      (dist2(a,city)<240**2||dist2(this.f.towns[a.town],city)<205**2))
    if(near&&!this.aboard&&(!v.deck||!v.deck.doses||v.deck.town===near.town)){
      const q=this.wards.get(near.town)!.garden
      const count=Math.min(q.doses,3-(v.deck?.doses??0))
      if(count>0){
        q.doses-=count
        h=near
        v.deck={town:h.town,doses:(v.deck?.doses??0)+count}
        this.j.stand.emit('mend',city,h,city,0,49,30,124,0)
      }
    }
    const deck=v.deck
    if(!h||!deck)return
    if(this.aboard&&deck.patient){
      if(this.now-deck.patient.at<100)return
      const at=ground(this.b,{x:city.x+95,y:city.y+35})
      this.admit(h,this.wards.get(h.town)!,this.aboard,at)
      deck.saved=this.now
      delete deck.patient
      delete this.aboard
      return
    }
    if(!deck.doses)return
    const g=this.j.afterlife.graves.find(a=>a.side===0&&this.now-a.at<1500&&dist2(city,a)<172**2&&this.valid(a))
    if(!g||!this.j.unliving.bury(g))return
    const u=this.valid(g)!
    u.vacantUntil=Math.max(u.vacantUntil!,this.now+180)
    this.aboard=g
    deck.patient={...pos(g),at:this.now}
    deck.doses--
    this.j.unliving.emit('purify',g,city,0,44,35,true)
  }
  advance(homes:Hearth[]){
    for(const [id,w] of this.wards)if(!homes.some(h=>h.town===id)){
      if(w.patient)this.drop(w.patient,w.medic)
      this.view.teams.splice(this.view.teams.indexOf(w.medic),1)
      this.view.gardens.splice(this.view.gardens.indexOf(w.garden),1)
      this.wards.delete(id)
    }
    for(const h of homes){
      const w=this.ward(h),t=this.f.towns[h.town]
      w.medic.lantern=(h.owner===0&&this.j.schools.includes('wolfRider'))||
        !!this.j.guilds.house(h.town)?.crafts.includes('wolf')||
        !!this.j.heart?.homes.some(q=>q.town===h.town&&q.kind==='wolfRider')
      if(this.now%30===0)this.tend(h,w,t)
      this.dispatch(h,w)
    }
    if(this.now%6===0)this.deck(homes)
  }
  trial(h:Hearth){
    const t=this.f.towns[h.town],w=this.ward(h)
    const q=this.j.wealth.stores[h.town]
    q.stock.fruit=5
    for(let i=0;i<6;i++)this.plant(w,t)
    if(this.j.heart?.trial==='sanctuary'){
      h.level=3
      h.deeds=5
      w.garden.master=0
      t.sanctuary=1
      const origin=this.f.towns.find(v=>v.culture==='orc'&&linkRoad(v.id,t.id).length)
      if(origin)this.invite(origin,t,760)
      const hero=this.b.game.heroes[0]
      Object.assign(hero,{x:h.x+80,y:h.y+72,hp:300})
      this.b.constrain(hero,0)
      return
    }
    const road=trunk()
    if(!road)return
    const settlers:FrontierWagon={from:road.from,to:road.to,kind:'settlers',load:3,dir:0,...pos(t)}
    placeWagon(settlers,road.mid-619)
    t.population-=settlers.load
    this.f.wagons.push(settlers)
    w.medic.rest=this.now+156
    // The scout outside the gate uses a genuine company slot. Even the
    // introductory crossing can be lost to the Unliving before help arrives.
    const side=this.j.heart.trial==='refuge'?1:-1
    const p={x:MID.x+side*bank(h)*(BANK+54),y:road.bridge+185}
    if(this.j.join(p,'knight')){
      const u=this.b.units(0)[this.b.teams[0].muster!.entered-1]
      u.hp=0
      u.merit=4
      this.b.game.fallen(u)
    }
  }
}
