import { independentCity } from './cityStates'
import { wardensHere } from './townDefense'
import type { Bell, Dead, Grave } from './afterlife'
import type { Basin } from './basin'
import { DAY_SECONDS } from './campaignTime'
import type { Kind } from './content'
import { dist2, type Vec } from './model'
import type { Unliving } from './unliving'
import { wildPlaces } from './wilderness'

const ring=(p:Vec,i:number,r=70)=>({x:p.x+Math.cos(i*2.4)*r,y:p.y+Math.sin(i*2.4)*r})
const fighter=(m:Dead)=>!['standard','wagon','anchor'].includes(m.undead.role)
const local:Record<string,Kind>={orc:'furyAxe',raider:'outrider',forge:'armored',orchard:'healer',
  lair:'wolfRider',roost:'fireDrake',caldera:'fireDrake'}

// A bell marks a real settlement. At first it is just a destination for a
// marching court. Only a force that can stand in its square can take it.
export class Parish {
  private serial=0
  private next=0
  private store=new Map<number,Grave[]>()
  private reserves?:Map<number,Grave[]>
  constructor(private b:Basin,private u:Unliving){}
  private get v(){return this.u.view}
  private get now(){return this.b.game.tick}
  private get towns(){return this.b.frontier!.towns}
  bell(p:Vec,town:number,wild?:number){
    const t:Bell={id:this.serial++,x:p.x,y:p.y,town,wild,state:'blight',level:1,souls:0,bones:0,
      at:this.now,known:false,siege:0}
    this.v.bells.push(t)
    return t
  }
  private trade(t:Bell){
    return local[this.towns[t.town]?.culture??wildPlaces()[t.wild??-1]?.kind]??'graveKnight'
  }
  // Captured trades change what the dead can do. The gates of a forge
  // still temper armour. A stockade knows how to build a giant sooner.
  threshold(t:Bell){return this.towns[t.town]?.culture==='orc'?3:5}
  cartSpeed(t:Bell){return this.towns[t.town]?.culture==='raider'?164:103}
  deliver(t:Bell,load:Grave[],rise:(g:Grave,p:Vec)=>void){
    const pile=this.store.get(t.id)??[]
    this.store.set(t.id,pile)
    const kind=this.trade(t)
    if(kind==='armored')for(const m of this.u.hostiles){
      if(!fighter(m) || dist2(m,t)>246**2 || m.hp===m.max)continue
      m.hp=Math.min(m.max,m.hp+49)
      this.u.emit('ward',t,m,0,34,39)
    }
    for(const [i,g] of load.entries()){
      if(g.name||g.kind==='dragon'||g.kind==='fireDrake'||g.kind==='giant')rise(g,ring(t,i))
      else if((i===0 || t.souls>=10 && i<=2 && !t.id) && this.v.king!==undefined)pile.push(g)
      else if(this.u.hostiles.length<(this.u.expanding?this.capacity():85)){
        const craft=t.id && i===1
        rise(craft?{...g,kind,gear:Math.max(g.gear,1)}:g,ring(t,i))
      }else if(this.u.expanding){
        const reserves=this.reserves??=new Map<number,Grave[]>()
        const row=reserves.get(t.id)??[]
        reserves.set(t.id,row)
        t.reserve=row.push(g)
      }
    }
    if(pile.length>=this.threshold(t)){
      pile.splice(0,this.threshold(t))
      const p=ring(t,t.souls,113)
      const giant=this.u.spawn('giant',p,t.id)
      giant.undead.pause=this.now+119
      this.u.emit('build',t,p,119,43,87)
      if(t.known)this.u.news('giant')
    }
    t.bones=pile.length
    t.level=t.souls>=15?3:t.souls>=5?2:1
  }
  march(p:Vec,town:number,wild?:number){
    const target=this.bell(p,town,wild)
    this.v.target=target.id
    this.v.procession=this.now
    return target
  }
  private capacity(){
    return 85+this.v.bells.filter(t=>t.id&&t.state==='black').length*12
  }
  private destination(root:Bell,secondary=false){
    const b=this.b,j=b.journey!
    const kingdom=()=>({seat:j.seat,founded:j.founded,escort:j.escort,foundedAt:j.foundedAt,invasion:!!j.conquest?.invasion})
    const courts=b.realms?[b.game.asCaptain(0,kingdom),b.game.asCaptain(1,kingdom)]:[kingdom()]
    // Let the procession roam and take neutral ground. It can besiege a
    // new kingdom after a full day, with room between the Moon and a march.
    const choices=this.towns.filter(t=>{
      if(independentCity(t)&&!this.u.expanding)return false
      if(secondary&&(t.owner===0||t.id<2))return false
      const realm=courts[b.realms?.owner(t)??0]
      return (t.id>=2 || realm.founded || realm.escort && t.id===1) && !courts.some(c=>c.seat===t.id) &&
        !(j.memory && (t.owner===0||t.id<2) && (!realm.founded ||
          this.now-Math.max(t.changed,realm.foundedAt)<DAY_SECONDS*60 || realm.invasion || this.v.moon))
    })
      .map(t=>({p:t as Vec,town:t.id,wild:t.wild,weight:this.u.expanding?(t.orcs?0.61:t.owner===1?0.72:0.93):t.orcs?1.14:1}))
    if(!secondary)for(const [i,p] of wildPlaces().entries())if(p.kind==='lair'||p.kind==='roost'||p.kind==='caldera')
      choices.push({p,town:-1,wild:i,weight:p.kind==='lair'?1.28:1.53})
    const score=(c:typeof choices[number])=>{
      const graves=this.u.expanding?this.v.graves.filter(g=>!g.claimed&&dist2(g,c.p)<435**2).length:0
      return dist2(root,c.p)*c.weight/(1+Math.min(8,graves)*.18)
    }
    const target=choices.filter(c=>c.town!==this.v.moon?.town && !this.v.bells.some(t=>dist2(t,c.p)<100**2)).sort((a,b)=>score(a)-score(b))[0]
    return target
  }
  private road(root:Bell){
    const target=this.destination(root)
    if(target){
      const order=this.march(target.p,target.town,target.wild)
      this.u.recordFront('sortie',order,this.u.hostiles.filter(m=>m.undead.home===0&&fighter(m)).length,undefined,-1)
    }
    else this.next=this.now+30*60
  }
  goal(m:Dead,home:Bell){
    const {role}=m.undead,target=this.v.bells.find(q=>q.id===this.v.target)
    const p=target && (home.id===0 || role==='king')?target:home
    return ring(p,m.id,role==='caller'?102:role==='king'?41:45+(m.id%5)*15)
  }
  private overrun(t:Bell,host:Dead[]){
    const b=this.b,town=this.towns[t.town]
    if(town){
      if(town.city)town.city.annexed=true
      if(town.site>=0){
        const site=b.sites[town.site]
        if(site.owner!==-1){
          const owner=b.realms?.owner(town)
          const former=owner===undefined?b.teams[site.owner]:b.realms!.team(owner)
          if(former.rally===town.site)former.rally=-1
          for(const post of b.buildings)if(post.site===town.site && post.hp && !post.vacant)b.land.hit(post,post.hp,-1,t)
        }
        site.owner=site.raising=-1
        site.raisedAt=this.now
        site.progress=0
        delete site.evacuation
      }
      town.owner=-1
      town.orcs=false
      town.changed=this.now
      town.recruits=town.enlisted=0
      town.population=Math.max(3,town.population-2)
      delete town.sanctuary
    }
    const wild=b.wilderness[t.wild??-1]
    if(wild){wild.owner=wild.claim=-1;wild.at=this.now;wild.progress=0}
    this.u.recordFront('conquered',t,host.filter(m=>m.hp&&fighter(m)&&dist2(m,t)<222**2).length)
    t.state='black'
    t.at=this.now
    t.level=1
    this.u.emit('claim',t,t,0,107,179)
    if(t.known)this.u.news('taken')
    if(this.v.target===t.id){
      delete this.v.target
      this.next=this.now+60*(this.u.expanding?40:24)
    }
    // The occupying garrison comes out of the marching host.
    for(const m of host.filter(m=>fighter(m) && m.undead.role!=='king' &&
      (!this.u.expanding||m.undead.role!=='caller'&&m.undead.escort===undefined)&&dist2(m,t)<222**2).slice(0,3))
      m.undead.home=t.id
    const g=this.v.graves.find(q=>!q.name && q.claimed===undefined && dist2(q,t)<417**2)
    if(g){
      g.kind=this.trade(t);g.gear=1
      this.u.raise(g,ring(t,1),false,t.id)
    }
    this.u.spawn('wagon',ring(t,4,101),t.id)
  }
  siege(t:Bell,host:Dead[]){
    const b=this.b,town=this.towns[t.town],invader=host.find(m=>fighter(m) && dist2(m,t)<478**2)
    if(invader){
      if(town && town.site>=0 && town.owner!==1)b.journey!.stand.raise(town,true,invader)
      if(t.wild!==undefined && t.wild>=0 && b.wilderness[t.wild].guards)b.wild.muster(t.wild)
      const here=(m:Vec)=>dist2(m,t)<177**2
      const defended=town&&wardensHere(b,town,177)||b.game.fighters.some(h=>h.hp && !h.back && !h.away && here(h)) ||
        b.game.army.closest(0,t,164)||b.game.army.closest(1,t,164)||
        b.journey!.stand.guards(t.town).length || b.cityGuards?.some(m=>m.hp&&here(m)) || this.v.allies.some(m=>m.hp&&here(m)) ||
        b.creatures.some(m=>!m.undead && m.hp && here(m)) || (b.wilderness[t.wild??-1]?.guards??0)>0
      if(!defended && host.some(m=>fighter(m)&&here(m))){
        // The HUD and Moon both read a 0–240 capture meter. A defended
        // kingdom gets sixteen seconds to respond once its square empties.
        const step=b.journey?.memory && town?.owner===0?1.5:6
        t.siege=(t.siege??0)+step
        if(t.siege===step)this.u.emit('claim',t,t,240*6/step-5,19,129)
        if(t.siege>=240)this.overrun(t,host)
      }else t.siege=0
    }else if(this.v.target===t.id && (!this.v.king || this.now-t.at>60*100)){
      this.v.bells=this.v.bells.filter(q=>q!==t)
      delete this.v.target
      this.next=this.now+60*(this.u.expanding?32:21)
    }else t.siege=0
  }
  choice(){
    const h=this.b.game.heroes[0]
    return this.v.bells.find(t=>t.state==='black' && dist2(h,t)<146**2 &&
      (t.id!==0 || this.v.anchor===undefined && this.v.king===undefined) &&
      !this.u.hostiles.some(m=>dist2(m,t)<220**2 && fighter(m)))
  }
  take(t:Bell,free:boolean){
    if(t!==this.choice()||this.u.crown.path==='sealed')return false
    const b=this.b,j=b.journey!,town=this.towns[t.town],kind=free && !t.id?'warder':this.trade(t)
    if(!free&&j.opening&&(!j.founding?.undying||this.u.crown.path==='mercy'))return false
    t.state=free?'free':'bound'
    if(b.game.partner)t.captain=b.game.seatId
    t.at=this.now
    if(!b.game.partner)delete this.v.relic
    for(const m of this.u.hostiles)if(m.undead.role==='wagon'&&m.undead.home===t.id)m.hp=0
    if(town){
      // The bell already brings volunteers or a bound caller. A generic
      // first-pledge shield must not spend the caller's last open place.
      if(b.realms)j.opening?.pledgedVolunteers.add(town.id)
      if(town.site>=0){
        b.land.occupy(town.site,0)
        b.realms?.occupiedSite(town.site,b.game.seatId)
      }
      town.owner=0
      town.changed=this.now
      town.population+=free?5:1
      if(!j.founded && j.seat<0)j.seat=town.id
      j.legion.pledge(town)
    }
    const wild=b.wilderness[t.wild??-1]
    if(wild){
      wild.owner=0;wild.at=this.now;wild.claim=-1;wild.progress=1
      b.realms?.occupiedWild(t.wild!,b.game.seatId)
      b.teams[0].captures++
      b.award(0,'capture',b.sites.length+t.wild!)
    }
    this.u.crown.conquer(t)
    // The smith's unfinished giant comes apart. Each of its bodies is
    // available to the victor for a last rite at the captured bell.
    this.release(t)
    this.u.recordFront('liberated',t,1)
    this.u.emit(free?'purify':'bind',t,t,0,110,206,true)
    if(!free&&this.u.vacancies())this.u.spawn('caller',ring(t,7),t.id,true)
    for(const [i,k] of [kind,kind,free?'warder' as const:'graveKnight' as const].entries()){
      if(!this.u.vacancies())break
      const p=ring(t,i,92)
      if(free){if(!j.join(p,k))break}
      else this.u.spawn(k==='graveKnight'?'knight':k==='fireDrake'?'dragon':'revenant',p,t.id,true,
        {id:-100-t.id*4-i,side:0,kind:k,gear:1})
      this.u.emit('raise',t,p,0,39,39,true)
    }
    this.u.news(free?'freed':'bound')
    return true
  }
  private release(t:Bell){
    const stored=[...this.store.get(t.id)??[],...this.reserves?.get(t.id)??[]]
    for(const [i,g] of stored.entries()){
      this.v.graves.push({...g,...ring(t,i,112),at:this.now,claimed:undefined})
    }
    this.store.delete(t.id)
    this.reserves?.delete(t.id)
    t.bones=0
    delete t.reserve
  }
  // An orc band must win the usual occupation contest. The rival must
  // also hold the cleared square before its ordinary flag rules take over.
  dislodge(town:number){
    const t=this.v.bells.find(q=>q.town===town&&q.state==='black'&&q.id!==0)
    if(!t)return
    for(const m of this.u.hostiles)if(m.undead.home===t.id){
      if(m.undead.role==='wagon')m.hp=0
      else m.undead.home=0
    }
    this.release(t)
    this.u.recordFront('liberated',t,1)
    this.v.bells=this.v.bells.filter(q=>q!==t)
    this.u.emit('burn',t,t,0,60,138)
  }

  private mobilize(t:Bell,host:Dead[]){
    const here=host.filter(m=>m.hp&&fighter(m)&&m.undead.home===t.id&&dist2(m,t)<360**2)
    const reserve=this.reserves?.get(t.id)
    if(reserve?.length&&host.length<this.capacity()){
      const g=reserve.shift()!
      t.reserve=reserve.length
      this.u.reinforce(g,ring(t,g.id),t.id)
    }
    // Losing the first hearse buys time, but should not strand an entire
    // kingdom. Two ordinary soldiers give up their bodies for the new cart.
    if(t.rebuild!==undefined&&this.now>=t.rebuild&&here.length>=6){
      const bodies=here.filter(m=>m.undead.role==='ghoul'&&!m.undead.memory?.name).slice(0,2)
      if(bodies.length===2){
        for(const m of bodies)this.b.wild.retireRoamer(m)
        const wagon=this.u.spawn('wagon',ring(t,t.id),t.id)
        this.u.emit('build',t,wagon,0,51,68)
        delete t.rebuild
      }
    }
    if(!t.id)return
    if(t.town>=0){
      const foe=this.b.game.army.closest(1,t,143,true)??this.b.game.heroes[1]
      const challenged=foe.hp&&dist2(t,foe)<143**2&&!host.some(m=>m.hp&&fighter(m)&&dist2(m,t)<221**2)
      if(!challenged)delete t.relief
      else if(this.now-(t.relief??=this.now)>=4*60){
        this.dislodge(t.town)
        return
      }
    }
    if(this.b.wilderness[t.wild??-1]?.guards)return
    if(this.now<(t.next??t.at+18*60)||this.v.bells.some(p=>p.state==='blight'&&p.source===t.id))return
    const field=here.filter(m=>m.hp&&m.undead.role!=='caller'&&m.undead.escort===undefined&&m.undead.role!=='king')
    if(field.length<=3)return
    const root=this.v.bells[0]
    const target=field.length>=8?this.destination(t,true):undefined
    const order=target?this.bell(target.p,target.town,target.wild):root
    if(order===root&&(root.state!=='black'||this.v.king===undefined))return
    if(order!==root)order.source=t.id
    // Keep three actual defenders. The rest walk from this bell, including
    // veterans raised from the previous battle and any standards they carry.
    const column=field.slice(3)
    this.transfer(column,order)
    const to=order===root?this.v.bells.find(p=>p.id===this.v.target)??root:order
    t.lastMarch={at:this.now,count:column.length,to:to.town}
    this.u.recordFront('sortie',to,column.length,undefined,t.town)
    t.next=this.now+24*60
    this.u.emit('call',t,t,0,65,140)
  }
  transfer(men:Dead[],home:Bell){
    for(const m of men)m.undead.home=home.id
    for(const m of this.u.hostiles)if(m.undead.role==='standard'&&men.some(v=>v.id===m.undead.leader))
      m.undead.home=home.id
  }
  private expedition(t:Bell,host:Dead[]){
    const column=host.filter(m=>m.hp&&m.undead.home===t.id)
    if(column.some(fighter)&&this.now-t.at<130*60){
      this.siege(t,column)
      return
    }
    const home=this.v.bells.find(p=>p.id===t.source&&p.state==='black')??this.v.bells[0]
    this.transfer(column,home)
    this.v.bells=this.v.bells.filter(q=>q!==t)
  }
  advance(host:Dead[]){
    if(this.now%6)return
    const root=this.v.bells[0],target=this.v.bells.find(t=>t.id===this.v.target)
    if(target)this.siege(target,this.u.expanding?host.filter(m=>m.undead.home===0):host)
    else if(this.now>=this.next && this.v.king!==undefined && root.state==='black' &&
      (root.souls>=5||this.v.blood) && host.filter(m=>fighter(m)&&m.undead.home===0).length>=5)this.road(root)
    for(const t of this.v.bells){
      if(this.u.expanding){
        if(t.state==='blight'&&t.source!==undefined)this.expedition(t,host)
        if(t.state==='black'&&this.now%60===0)this.mobilize(t,host)
      }
      if(t.state==='black' && t.id && this.now%900===0){
        const town=this.towns[t.town]
        if(town)town.prosperity=Math.max(0,town.prosperity-3)
      }
      if(t.state==='bound'||t.state==='free'){
        const town=this.towns[t.town],wild=this.b.wilderness[t.wild??-1]
        if(town && town.owner!==0 || wild && wild.owner!==0){
          this.v.bells=this.v.bells.filter(q=>q!==t)
          continue
        }
        if(t.state==='free' && this.now%60===0){
          for(const g of [...this.v.graves])if(dist2(t,g)<147**2 && !g.name && this.u.bury(g))
            this.u.emit('purify',g,t,0,51,31,true)
        }
      }
    }
  }
}
