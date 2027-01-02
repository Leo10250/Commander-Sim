import { BANK, stream, travelFactor } from './atlas'
import type { Basin } from './basin'
import type { Mob, Kind } from './content'
import type { FrontierTown } from './frontier'
import type { Good } from './wealth'
import { raiderCamp, withdraw, type Raider } from './raiders'
import { wildPlaces } from './wilderness'
import { ground } from './raids'
import { obstaclesNear } from './landscape'
import { CAMPS, FIELD, MID, dist2, facing, type Vec } from './model'
import { exchangeRecruit, recruitReplacements } from './recruitExchange'

type Vein='dragon'|'wreck'|'giant'
export type RushSite=Vec & {
  id:number; at:number; kind:Vein; stock:number; stage:0|1|2; claimed:boolean; known:boolean
  cut:number; sold:number; changed:number; hired?:number; captain?:0|1
}
export type RushCrew=Vec & {
  id:number; site:number; home:number; name:string; dir:number; load?:Good; working?:number
  hostile?:number; hit?:number; pause?:number; robbed?:boolean
}
export type RushView={
  sites:RushSite[]; crews:RushCrew[]
  last?:Vec & {kind:'taken'|'saved'|'claim'|'hired'|'full'|'town'|'deliver';at:number;site:number}
}
const goods={dragon:'scale',giant:'storm',wreck:'scrap'} as const
export const rushPrizes={dragon:'phoenix',giant:'caldera',wreck:'wasp'} as const
export const rushHands={dragon:'fireDrake',giant:'giant',wreck:'gunner'} as const satisfies Record<Vein,Kind>
export type Specialist=typeof rushHands[Vein]
export const rushTarget=(s:RushSite,hire=s.claimed)=>(hire?'barter:hire:':'barter:claim:')+s.id
// A duplicate relic can only fill the horn. Keep that reward for later
// without blocking the camp's specialist or hiding a different nearby offer.
export const rushReward=(s:RushSite,horn:number,found:readonly string[])=>
  !s.claimed&&(horn<100||!found.includes(rushPrizes[s.kind]))
export function rushOffer(view:RushView,h:Vec,captain:0|1|undefined,horn:number,found:readonly string[]){
  let nearest:RushSite|undefined,range=137**2
  for(const q of view.sites){
    const d=dist2(h,q)
    if(d<range&&(rushReward(q,horn,found)||q.stage===2&&q.hired===undefined&&
       (q.captain===undefined||captain===q.captain))){
      nearest=q
      range=d
    }
  }
  return nearest
}
const names=['Iris','Tarn','Vika','Flint','Oona','Rook','Bram','Ilya','Anka','Kite','Edda','Rin','Tor','Voss','Kora']
const point=(p:Vec)=>({x:p.x,y:p.y})
const offset=(p:Vec,dx:number,dy:number)=>({x:p.x+dx,y:p.y+dy})
const opposite=(p:Vec,t:Vec)=>(p.x<MID.x)!==(t.x<MID.x)
const cost=(p:Vec,t:Vec)=>dist2(p,t)*(opposite(p,t)?3:1)

// The carcass is finite. A shipment lives in one place at a time, even
// if the carrier is killed between towns.
export class GoldRush {
  readonly view:RushView={sites:[],crews:[]}
  private serial=0
  private thieves=new Map<number,Raider & {victim?:RushCrew}>()
  private seen=new WeakSet<Mob>()
  private trialHunt=false
  constructor(private b:Basin){}
  private get h(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}
  private get towns(){return this.b.frontier!.towns}
  private note(kind:NonNullable<RushView['last']>['kind'],s:RushSite,p:Vec=s){
    if(dist2(this.b.game.nearestHero(0,p),p)<540**2)this.view.last={kind,at:this.now,site:s.id,...point(p)}
  }

  // An old wreck is already being dismantled on the frontier when the
  // player wakes. New deposits need actual kills, including by other armies.
  dawn(){
    const roll=stream(this.b.worldSeed^0x7bbd172)
    const avoid=[...CAMPS,...this.towns,...wildPlaces(),...this.b.sites,this.j.dragon.nest,
      this.j.harvest.mother,this.j.harvest.forge,this.j.walking,...this.j.forgotten.shrines]
    let best=-1,site:Vec|undefined
    for(let i=0;i<150;i++){
      const p={x:260+roll()*(FIELD.width-520),y:285+roll()*(FIELD.height-570)}
      if(Math.abs(p.x-MID.x)<BANK+240||dist2(p,this.h)<1300**2||obstaclesNear(p,138).length)continue
      const safety=Math.min(...avoid.map(q=>dist2(p,q)),690**2)
      const score=safety/Math.sqrt(Math.min(...this.towns.map(t=>cost(p,t))))
      if(safety>390**2&&score>best){best=score;site=p}
    }
    if(!site)return
    const s=this.open(site,'wreck',true)
    s.at=s.changed=-900
    s.stage=1
    s.cut=1
    s.stock--
    const pioneer=this.view.crews.find(c=>c.site===s.id)
    if(pioneer)Object.assign(pioneer,offset(s,80,32),{load:goods.wreck})
  }

  // Called while resolving lethal damage. A tame Vesper or a fleeing
  // migration is removed from the roster too, but never calls this hook.
  fall(m:Mob){
    if(m.hp||m.undead||m.hybrid||m.divinity||m.citadel||this.seen.has(m))return
    const kind:Vein|undefined=m.hardware?
      (m.hardware==='mother'||m.hardware==='forge'||m.hardware==='wyrm'?'wreck':undefined):
      m.kind==='drake'?'dragon':m.kind==='colossus'?'giant':m.kind==='saucer'?'wreck':undefined
    if(!kind)return
    this.seen.add(m)
    const v=this.view
    const old=v.sites.find(q=>q.kind===kind&&dist2(q,m)<258**2)
    if(old){
      old.stock+=2
      if(!v.crews.some(c=>c.site===old.id&&!c.hostile))this.dispatch(old)
      return
    }
    const s=this.open(m,kind)
    if(this.trialHunt&&kind==='dragon'){
      this.arrivals(s)
      this.trialHunt=false
    }
  }
  private open(p:Vec,kind:Vein,historic=false){
    const s:RushSite={...ground(this.b,point(p)),id:++this.serial,kind,at:this.now,stock:6,cut:0,sold:0,
      known:dist2(this.b.game.nearestHero(0,p),p)<500**2,stage:0,claimed:false,changed:this.now}
    this.view.sites.push(s)
    this.dispatch(s,historic)
    return s
  }
  private crew(s:RushSite,t:FrontierTown){
    const c:RushCrew={...point(t),id:++this.serial,site:s.id,home:t.id,dir:facing(t,s),
      name:names[(t.id+s.id)%names.length]}
    this.view.crews.push(c)
    return c
  }
  private dispatch(s:RushSite,historic=false){
    const sorted=this.towns.filter(t=>!this.j.unliving.occupied(t)).sort((a,b)=>cost(s,a)-cost(s,b))
    const civil=sorted.filter(t=>!t.orcs&&t.owner!==1)
    for(const t of (civil.length>=2?civil:sorted).slice(0,3))this.crew(s,t)
    if(!historic)this.raid(s)
  }
  private raid(s:RushSite){
    const sorted=this.towns.filter(t=>!this.j.unliving.occupied(t)).sort((a,b)=>cost(s,a)-cost(s,b))
    // A raid spends a real defender. Camp guards do not magically
    // respawn at the quarry, and keep their wounds on the way back.
    const t=sorted.find(t=>t.id>1&&raiderCamp(this.b,t)&&!this.j.travelers.protects(t.id)&&
      !t.danger&&this.b.wilderness[t.wild].guards>2&&
      !this.view.crews.some(c=>c.site===s.id&&c.home===t.id))
    if(!t)return
    const body=this.b.wild.muster(t.wild).findLast(m=>m.kind==='raider'&&this.b.wild.free(m))
    if(!body)return
    const guard=this.b.wild.march(body)
    if(!guard)return
    const c=this.crew(s,t)
    c.hostile=body.id
    c.name='Varr'
    Object.assign(c,point(body))
    this.thieves.set(c.id,{body,guard})
  }

  private offer(){
    const h=this.h
    if(!h.hp||h.back||h.slot!==-1||this.j.walking.aboard||this.j.harvest.flight!==undefined||this.j.dragon.mounted)return
    const horn=this.b.teams[0].horn,found=this.j.hoard.found
    const s=rushOffer(this.view,h,this.b.game.seatId,horn,found)
    if(s)return {s,claim:rushReward(s,horn,found)}
  }
  get replacements(){
    const offer=this.offer()
    if(offer&&!offer.claim)return recruitReplacements(this.b,rushHands[offer.s.kind])
  }

  // A claim takes one artifact, never the village's entire supply.
  // The master of a settled camp also offers an actual specialist.
  act(target?:string){
    const offer=this.offer()
    if(!offer)return false
    const {s,claim}=offer,h=this.h
    if(claim){
      if(target!==undefined&&target!==rushTarget(s,false))return false
      s.known=s.claimed=true
      if(this.b.realms)s.captain=this.b.game.seatId
      if(!this.j.treasures.award(rushPrizes[s.kind],s))this.b.teams[0].horn=100
      this.b.earn(h,4,'beast')
      this.j.stand.emit('pledge',h,s,h,0,48,28,105,0)
      this.note('claim',s)
      return true
    }
    const p=offset(s,25,66),role=rushHands[s.kind]
    let replaced:Kind|undefined
    if(target!==undefined&&target!==rushTarget(s,true)){
      replaced=exchangeRecruit(this.b,s.id,role,target,p)
      if(!replaced)return false
    }else if(!this.j.join(p,role)){
      this.note('full',s)
      this.j.report({kind:'changed',hireIssue:this.b.realms?'company':'roster'})
      return true
    }
    s.hired=this.now
    this.j.stand.emit('pledge',h,s,h,0,48,28,105,0)
    this.note('hired',s)
    this.j.report({kind:'specialist',role,replaced})
    return true
  }
  private move(c:RushCrew,p:Vec,speed:number,body?:Mob){
    const end=this.b.navigation.roam(c,p)
    const step=Math.min(Math.sqrt(dist2(end,c)),speed*travelFactor(c)/30)
    if(step<.1)return
    c.dir=facing(c,end)
    const q=ground(this.b,offset(c,Math.cos(c.dir)*step,Math.sin(c.dir)*step))
    Object.assign(c,q)
    if(body)Object.assign(body,q,{dir:c.dir})
  }
  private arrive(s:RushSite,c:RushCrew,t:FrontierTown){
    this.j.nations.deliver(t.id,c.load!,-1)
    delete c.load
    s.sold++
    t.prosperity+=5
    this.note('deliver',s,t)
  }
  private dig(s:RushSite,c:RushCrew){
    c.working??=this.now
    if(this.now-c.working<108)return
    delete c.working
    c.load=goods[s.kind]
    s.cut++
    s.stock--
    if(s.cut===1||s.cut===3){
      s.changed=this.now
      s.stage=s.cut===1?1:2
      if(s.stage===2)this.note('town',s)
    }
  }
  private prospect(s:RushSite,c:RushCrew){
    const home=this.towns[c.home]
    if(c.robbed)return false
    if(c.pause&&this.now<c.pause)return true
    if(!c.load){
      if(!s.stock)return false
      const goal=offset(s,(c.id%3-1)*48,35)
      if(dist2(goal,c)<39**2&&dist2(s,c)<96**2)this.dig(s,c)
      else this.move(c,dist2(c,s)>170**2?s:goal,178)
    }else if(dist2(c,home)<119**2){
      if(!this.j.nations.want(home.id,c.load)){
        const refuge=this.towns.filter(t=>this.j.nations.want(t.id,c.load!)).sort((a,b)=>cost(c,a)-cost(c,b))[0]
        if(refuge)c.home=refuge.id
        return true
      }
      this.arrive(s,c,home)
      c.pause=this.now+135
      return !!s.stock
    }else this.move(c,home,143)
    return true
  }
  private plunder(s:RushSite,c:RushCrew){
    const gang=this.thieves.get(c.id)!,m=gang.body,b=this.b,home=this.towns[c.home]
    const retreat=c.load||gang.refuge!==undefined||!raiderCamp(b,home)||this.j.travelers.protects(home.id)
    const held=!b.wild.free(m)||this.j.sky.held(m)||this.j.war.held(m)
    if(gang.victim&&!c.load&&(!m.hp||held||retreat)){
      delete gang.victim.hit
      delete gang.victim.pause
      delete gang.victim
    }
    if(!m.hp){
      if(c.load){
        // Restore the very load to its driver, wherever the chase ended.
        const driver=gang.victim!
        Object.assign(driver,point(m),{load:c.load,pause:this.now+18,robbed:false})
        if(!this.view.crews.includes(driver))this.view.crews.push(driver)
        const rescuer=b.game.nearestHero(0,m)
        if(dist2(rescuer,m)<520**2){
          b.earn(rescuer,3,'beast')
          this.j.stand.emit('pledge',m,m,driver,0,56,22,90,0)
        }
        this.note('saved',s,m)
      }
      this.thieves.delete(c.id)
      return false
    }
    Object.assign(c,point(m))
    if(held)return true
    if(retreat){
      const dest=withdraw(b,gang,home,to=>this.move(c,to,c.load?137:164,m),96)
      if(dest==='moving')return true
      if(c.load&&dest!=='escaped')this.arrive(s,c,dest)
      this.thieves.delete(c.id)
      return false
    }
    const victim=this.view.crews.find(p=>p.site===s.id&&!p.hostile&&p.load&&dist2(c,p)<340**2)
    if(victim){
      if(dist2(victim,c)>47**2||b.wild.sheltered(m,victim))this.move(c,victim,201,m)
      else{
        if(!victim.hit||this.now-victim.hit>87){
          victim.hit=this.now
          victim.pause=this.now+87
          gang.victim=victim
          this.j.war.cues.push({kind:'raidFlare',source:-2-m.id,x:m.x,y:m.y,tx:victim.x,ty:victim.y,
            at:this.now,ticks:58,size:1,ally:false})
        }
        if(this.now-victim.hit>=75){
          c.load=victim.load
          delete victim.load
          victim.robbed=true
          this.note('taken',s,c)
        }
      }
      return true
    }
    if(!s.stock){gang.refuge=home;return true}
    if(!this.j.war.defend(m,gang.guard,m,196,(to,speed)=>this.move(c,to,speed,m))&&dist2(c,s)>61**2)
      this.move(c,s,173,m)
    return true
  }
  advance(){
    if(this.now%2)return
    for(const s of this.view.sites)if(!s.known&&this.b.survey[0].live(s))s.known=true
    for(let i=this.view.crews.length-1;i>=0;i--){
      const c=this.view.crews[i],s=this.view.sites.find(p=>p.id===c.site)!
      if(!(c.hostile?this.plunder(s,c):this.prospect(s,c)))this.view.crews.splice(i,1)
    }
  }
  private arrivals(s:RushSite){
    let n=0
    for(const c of this.view.crews){
      if(c.site!==s.id)continue
      const p=ground(this.b,c.hostile?offset(s,276,-92):offset(s,-240+n++*170,205))
      Object.assign(c,p)
      const body=this.thieves.get(c.id)?.body
      if(body)Object.assign(body,p)
    }
  }
  trial(mode:'dragon'|'salvage'){
    const h=this.h
    if(mode==='dragon'){
      const m=this.b.creatures.find(p=>p.id===this.j.dragon.mother)!
      m.hp=302
      this.trialHunt=true
      Object.assign(h,offset(m,-153,16),{dir:0})
      this.j.join(offset(h,24,-44),'shield')
      this.j.join(offset(h,-18,37),'archer')
    }else{
      const s=this.view.sites[0]??this.open(offset(this.j.harvest.mother,-430,0),'wreck')
      s.known=true
      if(!this.view.crews.some(c=>c.site===s.id&&c.hostile))this.raid(s)
      this.arrivals(s)
      Object.assign(h,offset(s,-113,56),{dir:0})
      this.j.join(offset(h,-18,37),'shield')
    }
    this.b.constrain(h,0)
    this.b.survey[0].refresh(this.b,0)
  }
}
