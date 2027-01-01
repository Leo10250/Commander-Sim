import type { Basin } from './basin'
import type { Infantry } from './army'
import type { FrontierTown } from './frontier'
import { TYPES, type Mob } from './content'
import type { WarTarget } from './war'
import { dist2, facing, type Side, type Vec } from './model'
import { healHero, maxHealth } from './vitals'
import { ground } from './raids'
import type { Hybrid, Kin, Diaspora } from './diaspora'

export const assists:Partial<Record<Hybrid,Hybrid>>={
  ironwolf:'thunder',skyaxe:'ironwing',relic:'mercy',steam:'bolt',garden:'warden',blink:'glass'
}

export type Salvo=Vec & {
  kind:Hybrid; action:'school'|'strike'|'pulse'|'spell'|'chorus'|'rise'|'link'|'guard'|'charge'
  to:Vec; at:number; wind:number; live:number; r:number; ally:boolean
  pair?:Hybrid; slot?:number
}

type Body=Infantry|Mob
const point=(p:Vec,a:number,d:number)=>({x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d})
const at=(p:Vec)=>({x:p.x,y:p.y})
const nearest=(p:Vec)=>(a:Vec,b:Vec)=>dist2(a,p)-dist2(b,p)
// Reach, tell, footprint, recovery. These are techniques on top of the
// existing weapon, movement, formation and local military traditions.
const rhythm:Record<Hybrid,[number,number,number,number]>={
  skyaxe:[319,50,54,142],ironwolf:[250,33,51,144],blink:[300,31,66,161],
  mercy:[265,48,117,191],ironwing:[375,59,31,149],steam:[205,54,85,144],
  relic:[154,38,141,172],warden:[191,22,156,203],garden:[225,41,164,177],
  thunder:[252,42,119,163],glass:[176,33,80,114],bolt:[336,53,87,148]
}

export class Sorties {
  private protection=new WeakMap<WarTarget,number>()
  // Keep the solo windup in its original campaign save field.
  private concert?:Salvo
  private pendingHorns?:{q:Salvo;captain:Side;links:number}[]
  private firstPiercing=false
  constructor(private b:Basin,private guilds:Diaspora){}
  private get v(){return this.guilds.view}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  emit(kind:Hybrid,action:Salvo['action'],p:Vec,to:Vec,wind:number,live:number,r:number,ally:boolean){
    const q:Salvo={...at(p),to:at(to),kind,action,at:this.now,wind,live,r,ally}
    if(this.v.salvos.length>=176)this.v.salvos.shift()
    this.v.salvos.push(q)
    return q
  }
  interrupt(k:Kin){
    if(k.cast)this.v.salvos=this.v.salvos.filter(s=>s!==k.cast)
    delete k.cast
    k.ready=this.now+63
  }
  disarm(p:WarTarget){this.protection.delete(p)}
  protect(p:WarTarget,power:number){
    return (this.protection.get(p)??0)>this.now?Math.max(1,Math.round(power*.41)):power
  }
  private ward(p:WarTarget,until:number){
    this.protection.set(p,Math.max(until,this.protection.get(p)??0))
    if('formation' in p){
      const k=this.guilds.member(p)
      if(k)k.shield=until
    }
  }
  private enemies(p:Vec,r:number,side?:Side,k?:Kin){
    const b=this.b,result:WarTarget[]=[]
    const march=k?.march
    if(k?.resident){
      // A free town protects its own gates without attacking passing armies.
      return b.creatures.filter(m=>m.hp&&dist2(m,p)<r*r&&
        (m.undead&&!m.undead.ally||m.hardware||b.frontier?.horde?.destination(m)===k.town))
    }
    for(const h of b.game.fighters)if(h.side!==side&&h.hp&&!h.back&&dist2(h,p)<r*r&&
      (h.side||this.j.harvest.flight===undefined))result.push(h)
    b.game.army.nearby(p,r,u=>{if(u.hp&&!u.captive)result.push(u)},side===undefined?undefined:side===0?1:0)
    if(march!==undefined){
      const t=b.frontier!.towns[march]
      if(!t.orcs){
        const militia=t.wild<0?this.j.stand.defenders(t.id):b.wild.militia(t.wild)
        for(const m of militia)if(m.hp&&dist2(m,p)<r*r)result.push(m)
      }
    }
    const horde=b.frontier?.horde
    for(const m of b.creatures){
      if(!m.hp||dist2(m,p)>r*r)continue
      if(side===undefined&&!m.undead&&!m.hardware)continue
      if(m.undead?.ally||m.militia?.friendly||m.id===this.j.dragon.mother||
        m.id===horde?.mountain&&horde.drum===undefined)continue
      result.push(m)
    }
    return result
  }
  private hit(p:WarTarget,from:Vec,power:number,side?:Side){
    if(!p.hp)return
    if('back'in p)this.b.game.hitHero(p,from,power,11,'special')
    else if('formation'in p)this.b.fight.hurt(p,power,from,side===0)
    else if(side===undefined)this.b.wild.clash(p,power,from)
    else this.b.wild.damage(p,power,side,false,false,undefined,false,false,from)
  }
  private area(k:Kin,p:Vec,r:number,power:number,from:Vec,control=0){
    const victims=this.enemies(p,r,k.side,k)
    for(const u of victims){
      this.hit(u,from,power,k.side)
      if(control&&u.hp&&'formation'in u)u.stun=Math.max(u.stun,control)
      if(control&&u.hp&&'id'in u&&!u.divinity&&!u.citadel&&!u.hardware)this.b.wild.stagger(u)
    }
    return victims.length
  }
  private shelter(k:Kin,origin:Vec,r:number,heal=0,guard=0){
    if(k.resident){
      for(const m of this.j.stand.defenders(k.town))if(dist2(m,origin)<r*r){
        m.hp=Math.min(m.max,m.hp+heal)
        if(guard&&m===k.resident)k.shield=this.now+guard
      }
      return
    }
    if(k.side===undefined)return
    const b=this.b,h=b.game.heroes[k.side]
    if(h.hp&&!h.back&&dist2(origin,h)<r*r){
      if(guard)this.ward(h,this.now+guard)
      if(heal)healHero(h,heal)
    }
    b.game.army.nearby(origin,r,u=>{
      if(!u.hp||u.captive)return
      if(heal)u.hp=Math.min(TYPES[u.kind].hp,u.hp+heal)
      if(guard)this.ward(u,this.now+guard)
    },k.side)
  }

  // Project a column through the last position of a target. A charge
  // obeys solid walls. A railgun crosses the entire clearing.
  private line(p:Vec,to:Vec,power:number,width:number,length:number,side?:Side,k?:Kin){
    const a=facing(p,to),x=Math.cos(a),y=Math.sin(a)
    let n=0
    for(const v of this.enemies(p,length+width,side,k)){
      const dx=v.x-p.x,dy=v.y-p.y,t=dx*x+dy*y
      if(t< -width||t>length||Math.abs(dx*y-dy*x)>width)continue
      this.hit(v,p,power,side)
      n++
    }
    return n
  }
  private move(body:Body,p:Vec){
    Object.assign(body,ground(this.b,at(p)))
    if('formation'in body){body.vx=body.vy=0;body.moving=false}
  }
  private fallen(k:Kin,to:Vec,r:number){
    if(k.side!==0)return
    return this.j.afterlife.graves.filter(g=>g.side===k.side&&g.claimed===undefined&&
      dist2(g,to)<r*r&&this.j.unliving.crown.canRaise(g)).sort(nearest(to))[0]
  }
  private raise(k:Kin,to:Vec,r:number){
    // Recheck on impact. A hearse or another medic may have acted during the windup.
    const g=this.fallen(k,to,r)
    if(!g||!this.j.unliving.crown.assist([g],1,0))return false
    this.emit('mercy','rise',g,g,0,54,64,true)
    this.v.last={what:'revived',town:k.town,at:this.now,kind:'mercy',name:g.name}
    k.revived=true
    return true
  }
  // A partner can follow a real attack into the fray, even under a distant
  // captain. Check the original position so a charge doesn't leave its
  // partner behind before the hit resolves.
  private assist(k:Kin,u:Body,q:Salvo){
    const partner=assists[k.kind]
    if(!partner||k.side===undefined&&k.march===undefined)return
    let second:Body|undefined,d=305**2
    for(const mate of this.v.members){
      if(mate.side!==k.side||mate.march!==k.march||mate.kind!==partner)continue
      const p=this.guilds.body(mate)
      if(!p||('formation'in p?p.captive||p.duty||p.recovering||p.stun>0:!this.b.wild.free(p))||
        this.j.sky.held(p)||this.j.war.held(p)||dist2(q,p)>=d)continue
      second=p
      d=dist2(q,p)
    }
    if(!second)return
    const {to,ally}=q
    switch(k.kind){
      case 'ironwolf':{
        for(const foe of this.enemies(u,152,k.side,k).sort(nearest(u)).slice(0,4)){
          this.emit('thunder','link',u,foe,0,28,19,ally)
          this.hit(foe,u,29,k.side)
        }
        break
      }
      case 'relic':
        if(!this.raise(k,u,243))this.shelter(k,u,176,23)
        this.emit('mercy','pulse',second,u,0,46,176,ally)
        break
      case 'skyaxe':
        this.emit('ironwing','link',second,to,0,38,29,ally)
        this.line(second,to,56,29,550,k.side,k)
        break
      case 'steam':
        this.emit('bolt','spell',second,u,0,32,118,ally)
        this.area(k,u,118,51,second)
        break
      case 'garden':
        this.emit('warden','guard',second,to,0,56,171,ally)
        this.shelter(k,to,171,13,195)
        break
      case 'blink':
        this.emit('glass','strike',second,q,0,29,98,ally)
        this.area(k,q,98,49,second,.9)
        break
    }
    this.emit(partner,'link',second,u,0,32,22,ally).pair=k.kind
  }
  private fire(k:Kin,u:Body,q:Salvo){
    const {to,r,ally}=q,a=facing(q,to),b=this.b
    const power=(n:number)=>Math.round(n*(k.veteran?1.34:1))
    let success=false
    switch(k.kind){
      case 'skyaxe':{
        const d=Math.sqrt(dist2(q,to))
        for(const s of [-1,0,1]){
          const p=point(q,a+s*.36,d)
          this.emit(k.kind,'strike',q,p,0,29,r,ally)
          if(this.area(k,p,r,power(s?24:39),q))success=true
        }
        break
      }
      case 'ironwolf':case 'steam':{
        const ram=k.kind==='steam'
        const end=point(to,a,ram?0:37)
        const len=Math.min(265,Math.sqrt(dist2(q,end)))
        for(let i=10;i<=len;i+=10){
          const p=point(q,a,i),next=ground(b,at(p))
          if(dist2(next,p)>11**2)break
          this.move(u,next)
        }
        this.emit(k.kind,'charge',q,u,0,28,r,ally)
        success=!!this.line(q,u,power(ram?53:38),ram?62:39,Math.sqrt(dist2(u,q))+36,k.side,k)
        if(ram){
          for(const post of b.buildings)if(post.hp&&!post.vacant&&post.owner!==k.side&&
            dist2(post,u)<119**2){b.land.hit(post,310,k.side??-1,u);success=true}
          this.emit('steam','pulse',u,u,0,31,r,ally)
        }else{
          this.shelter(k,u,148,0,115)
          k.shield=this.now+100
        }
        break
      }
      case 'mercy':{
        if(!this.raise(k,to,66))this.shelter(k,to,r,31)
        success=true
        break
      }
      case 'blink':{
        this.move(u,point(to,a,64))
        this.emit(k.kind,'charge',q,u,0,38,45,ally)
        success=!!this.area(k,to,77,power(46),u)
        k.shield=this.now+52
        if('formation'in u)this.ward(u,k.shield)
        break
      }
      case 'ironwing':{
        const hits=this.line(q,to,power(69),r,406,k.side,k)
        success=hits>0
        if(success&&k.side===0&&!this.firstPiercing){
          this.firstPiercing=true
          this.j.report({kind:'piercing',town:k.town,hits,name:k.leader})
        }
        break
      }
      case 'relic':{
        const n=this.area(k,q,r,power(32),q)
        if(n){
          u.hp=Math.min('formation'in u?TYPES[u.kind].hp:u.max,u.hp+n*11)
          this.emit('relic','pulse',q,q,0,44,r,ally)
        }
        success=!!n
        break
      }
      case 'warden':
        this.shelter(k,q,r,0,176)
        this.area(k,q,112,power(25),q,.48)
        k.ward=this.now+176
        k.shield=k.ward
        success=true
        break
      case 'garden':
        this.shelter(k,q,r,24)
        this.area(k,to,r,power(24),q,1.25)
        this.emit('garden','pulse',q,q,0,60,r,ally)
        success=true
        break
      case 'thunder':{
        let p:Vec=q
        const seen=new Set<WarTarget>()
        for(let i=0;i<6;i++){
          const v=this.enemies(i?p:to,i?137:84,k.side,k).filter(v=>!seen.has(v)).sort(nearest(p))[0]
          if(!v)break
          seen.add(v)
          this.emit('thunder','link',p,v,0,28,16,ally)
          this.hit(v,p,power(43-i*4),k.side)
          p=v
        }
        if(seen.size)this.move(u,point(p,a,33))
        success=!!seen.size
        break
      }
      case 'glass':{
        const mirror=point(to,a,66)
        this.emit('glass','strike',mirror,to,0,27,r,ally)
        success=!!this.area(k,to,r,power(57),mirror)
        break
      }
      case 'bolt':
        success=!!this.area(k,to,r,power(58),q)
        break
    }
    if(success){
      this.assist(k,u,q)
      this.guilds.lesson(k,u)
    }
  }

  private target(k:Kin,u:Body,r:number):Vec|undefined {
    if(k.kind==='mercy'&&k.resident)return this.j.stand.defenders(k.town)
      .filter(m=>m.hp<m.max&&dist2(m,u)<r*r).sort((a,b)=>a.hp/a.max-b.hp/b.max)[0]
    if(k.kind==='mercy'&&k.side!==undefined){
      const fallen=this.fallen(k,u,r)
      if(fallen)return fallen
      let hp=1,patient:Vec|undefined
      this.b.game.army.nearby(u,r,v=>{
        const ratio=v.hp/TYPES[v.kind].hp
        if(!v.captive&&ratio<hp){hp=ratio;patient=v}
      },k.side)
      const h=this.b.game.heroes[k.side]
      if(h.hp&&!h.back&&h.hp/maxHealth(h)<hp&&dist2(u,h)<r*r)return h
      return patient
    }
    if(k.kind==='steam'&&!k.resident){
      const wall=this.b.buildings.find(p=>p.hp&&!p.vacant&&p.owner!==k.side&&dist2(u,p)<r*r)
      if(wall)return wall
    }
    return this.enemies(u,r,k.side,k).sort(nearest(u))[0]
  }

  fight(k:Kin,u:Body,t:FrontierTown){
    const m='formation' in u
    const squad=m&&u.group?(this.b.realms?.teamFor(u) ?? this.b.teams[u.side]).squads[u.group-1]:undefined
    const hero=m?this.b.game.armyLeader(u.side,u):undefined
    const returning=squad?.mission==='return'||squad?.scout||
      (m&&!squad&&!u.guard&&hero?.order==='follow'&&dist2(u,hero)>395**2)
    if(m&&(returning||u.duty||u.captive||u.recovering||u.stun>0||this.b.fight.locked(u)||
      this.j.war.held(u)||this.j.sky.held(u)||this.j.grove.held(u))||
      !m&&!k.resident&&!this.b.wild.free(u)){
      if(k.cast)this.interrupt(k)
      return
    }
    if(k.cast){
      if(this.now<k.cast.at+k.cast.wind)return
      const spell=k.cast
      delete k.cast
      if(m){u.actionAt=this.now;u.swing=.26}
      this.fire(k,u,spell)
      k.ready=this.now+rhythm[k.kind][3]-(k.veteran?20:0)
      return
    }
    if(m&&this.now<k.ready)return
    const [range,wind,r]=rhythm[k.kind]
    const stationed=!m&&k.march===undefined
    const mark=this.target(k,u,range)
    if(stationed){
      // A rival patrol will not chase a lone scout across the world and
      // leave the stockade impossible to capture.
      const atHome=dist2(u,t)<215**2
      const prey=mark??this.enemies(u,392,undefined,k).sort(nearest(u))[0]
      const watching=prey&&dist2(prey,t)>395**2
      if(!mark||!atHome||watching){
        const dest=atHome&&prey&&!watching?prey:point(t,k.born+u.id+this.now/205,129)
        u.dir=facing(u,dest)
        this.move(u,point(u,u.dir,Math.min(Math.sqrt(dist2(dest,u)),prey?4.25:2.31)))
        return
      }
      u.dir=facing(u,mark)
    }
    if(!mark||this.now<k.ready)return
    if(!m)u.dir=facing(u,mark)
    k.cast=this.emit(k.kind,'spell',u,mark,wind,29,r,!!k.resident||k.side===0)
    k.cast.slot=k.soldier
  }

  // The horn couples the living company to a single point on the ground.
  // One fighter per discipline leads. A second voice shields the formation;
  // four or more bring down the whole attack, even if the target has moved.
  rally(k:Kin,u:Infantry,rank:Infantry[]){
    if(!rank.some(p=>p.hp<TYPES[p.kind].hp*.5))return false
    const heal=k.kind==='mercy'||k.kind==='garden'||k.kind==='relic'
    const cover=k.kind==='warden'||k.kind==='ironwolf'||k.kind==='steam'
    for(const p of rank){
      this.ward(p,this.now+(cover?213:112))
      if(heal)p.hp=Math.min(TYPES[p.kind].hp,p.hp+33)
      const mate=this.guilds.member(p)
      if(mate&&!mate.cast)mate.ready=Math.min(mate.ready,this.now+6)
    }
    this.emit(k.kind,'guard',u,u,0,51,213,true)
    if(!heal&&!cover){
      for(const foe of this.enemies(u,270,0).sort(nearest(u)).slice(0,3)){
        this.emit(k.kind,'strike',u,foe,0,27,38,true)
        this.hit(foe,u,47,0)
      }
    }
    return true
  }
  horn(pack:Kin[]){
    const h=this.b.game.heroes[0],v=this.v
    const leaders=new Map<Hybrid,Body>()
    for(const k of pack){
      const u=this.guilds.body(k)
      if(!u)continue
      if(!leaders.has(k.kind))leaders.set(k.kind,u)
      k.ready=this.now
    }
    const candidates=this.enemies(h,501,0)
    const power=(p:WarTarget)=>Math.min(570,p.hp)-Math.sqrt(dist2(p,h))*.54
    const target=candidates.sort((a,b)=>power(b)-power(a))[0]??point(h,h.dir,185)
    v.links=leaders.size
    if(v.armored&&this.j.dragon.ally){
      const from=this.j.dragon.ally
      this.emit('ironwing','link',from,target,0,43,39,true)
      this.line(from,target,148,56,550,0)
    }
    if(!leaders.size)return
    v.chorus=this.now
    for(const [kind,m] of leaders){
      const q=this.emit(kind,'link',m,target,0,47,30,true)
      q.pair=pack[0].kind
    }
    if(leaders.size>=2){
      this.shelter(pack[0],h,450,17,183)
      this.emit('warden','guard',h,h,0,58,147,true)
    }
    if(leaders.size>=4){
      v.united=this.now
      const q=this.emit(pack[0].kind,'chorus',h,target,59,57,145+leaders.size*6,true)
      // Both captains can sound a horn during the same windup. The shared
      // view only shows the latest call, even if it just raised a shield.
      if(this.b.game.partner){
        this.pendingHorns??=[]
        this.pendingHorns.push({q,captain:this.b.game.seatId,links:leaders.size})
      }else this.concert=q
    }
  }
  private hornImpact(q:Salvo,links:number){
    for(const p of this.enemies(q.to,q.r,0))this.hit(p,q,90+links*22,0)
    for(const post of this.b.buildings)if(post.hp&&post.owner===1&&dist2(post,q.to)<q.r*q.r)
      this.b.land.hit(post,365,0,q)
    // Leave the dead for medics, bells and hearses to fight over.
  }
  advance(){
    const solo=this.concert
    if(solo&&this.now>=solo.at+solo.wind){
      this.concert=undefined
      this.hornImpact(solo,this.v.links)
    }
    while(this.pendingHorns?.length){
      const {q,captain,links}=this.pendingHorns[0]
      if(this.now<q.at+q.wind)return
      this.pendingHorns.shift()
      this.b.game.asCaptain(captain,()=>this.hornImpact(q,links))
    }
  }
}
