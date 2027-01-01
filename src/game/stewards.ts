import type { Basin } from './basin'
import type { BannerPost } from './bannerRules'
import { TYPES, type Kind } from './content'
import { frontierRank, type FrontierTown } from './frontier'
import { SETTLEMENTS } from './kingdom'
import { dist2, type Vec } from './model'
import { plot } from './townWorks'
import { asTownOwner, healTownHeroes } from './settlementService'
import { MEMORY_SECONDS, TownLife } from './townMemory'
import type { Succession } from './settlementTypes'

/** Seconds of actual service. Returning from a muster resumes the same project. */
export const STEWARD_STAGES = [20,45,80] as const
export const STEWARD_YEARS = [MEMORY_SECONDS.lodge,MEMORY_SECONDS.apprentice,MEMORY_SECONDS.successor] as const
export const STEWARD_RESIDENTS = [2,3,5] as const
// A hall can stand just beyond the walls. Walking up to its door should
// count as arriving, even when the town square is still out of reach.
export function atCaptainPost(p:Vec,t:Vec,hall?:Vec){
  return dist2(p,t)<310**2 || !!hall && dist2(p,hall)<150**2
}
type Stage = 0|1|2|3
type Gift = 'oath'|'volley'|'storm'
const pupils: Record<Gift,Kind> = { oath:'healer', volley:'archer', storm:'mage' }
export type StewardView = Vec & {
  town:number
  line?:Succession
  slow?:true
  persisted?:true
  slot?:number
  name:string
  gift:Gift
  stage:Stage
  state:'travel'|'working'|'defending'|'wounded'|'away'|'vacant'|'lost'
  seconds:number
  trained:number
  healed:number
  damage:number
  defenses:number
  residents:number
  prosperity:number
  awaySince?:number
  returned?:number
}
export type CaptainReport = {
  kind:'steward'
  apprentice?:string
  successor?:string
  event:'appointed'|'recalled'|'built'|'return'|'held'|'trained'
  town:number
  name:string
  gift:Gift
  stage:Stage
  before?:Snapshot
  after:Snapshot
}
type Snapshot = {
  at:number; rank:number; stage:Stage; residents:number; prosperity:number; population:number
  trained:number; healed:number; damage:number; defenses:number; guards:number
}
type Office = {
  elapsed:number
  nextService:number
  nextLesson:number
  defendedSince?:number
  departure?:Snapshot
}

export class Stewards {
  readonly view: StewardView[]=[]
  private readonly offices = new Map<StewardView,Office>()
  private readonly pupilsTaught = new Set<number>()
  townLife?:TownLife
  constructor(private b:Basin){this.townLife=new TownLife(b)}
  private get j(){return this.b.journey!}
  private get now(){return this.b.game.tick}
  private post(id:number){return this.j.banners!.posts.find(p=>p.town===id)}
  private snapshot(v:StewardView):Snapshot {
    const t=this.b.frontier!.towns[v.town]
    const {stage,residents,trained,healed,damage,defenses}=v
    return {at:this.now,rank:t.rank,population:t.population,prosperity:t.prosperity,
      stage,residents,trained,healed,damage,defenses,guards:this.post(t.id)?.stationed??0}
  }
  private report(v:StewardView,event:CaptainReport['event'],before?:Snapshot){
    const {name,town,stage,gift}=v
    const memory=this.j.memory
    const local=memory?.town===town?memory:undefined
    this.j.report({kind:'steward',event,name,town,stage,gift,before,after:this.snapshot(v),
      apprentice:v.line?.heir.name??(gift==='oath'?local?.apprentice:undefined),
      successor:v.line?.inherited!==undefined?v.line.heir.name:gift==='oath'?local?.successor:undefined})
  }
  private vacate(v:StewardView,lost=false){
    const office=this.offices.get(v)!
    delete office.departure
    delete office.defendedSince
    delete v.slot
    delete v.awaySince
    v.state=lost?'lost':'vacant'
    if(!lost)this.townLife?.relieve(v)
  }
  appoint(town:number,slot:number) {
    const current=this.view.find(q=>q.town===town&&!q.persisted)
    if(slot===-1){
      if(current && current.slot!==undefined){
        this.report(current,'recalled')
        this.vacate(current)
      }
      return
    }
    const c=this.b.frontier!.view.fellowship?.find(q=>q.index===slot)
    if(!c || current?.slot===slot)return
    for(const other of this.view)if(other.slot===slot || other.town===town && other.slot!==undefined)this.vacate(other)
    // An appointment changes the leader. Each craft keeps its own site,
    // clock and graduates, including when an old captain returns.
    let v=this.townLife?this.view.find(q=>q.town===town&&q.gift===c.gift):current
    if(current && current!==v)current.persisted=true
    const t=this.b.frontier!.towns[town]
    if(!v){
      const site=plot(this.b,t,[...this.j.opening!.works,...this.view,...(this.j.memory?.districts??[])],true)??{x:t.x-150,y:t.y-100}
      v={...site,town,slot,name:c.name,gift:c.gift,stage:0,state:'travel',
        slow:this.townLife?true:undefined,seconds:this.townLife?STEWARD_YEARS[0]:STEWARD_STAGES[0],
        trained:0,healed:0,damage:0,defenses:0,residents:0,prosperity:0}
      this.offices.set(v,{elapsed:0,nextService:0,nextLesson:0})
    }else{
      this.view.splice(this.view.indexOf(v),1)
      delete v.persisted
      Object.assign(v,{slot,name:c.name,gift:c.gift,state:'travel'})
    }
    const index=this.view.findIndex(q=>q.town===town)
    if(index<0)this.view.push(v)
    else this.view.splice(index,0,v)
    this.report(v,'appointed')
  }

  // The Homecoming checkpoint begins with an established lodge. Seed only
  // its history, leaving every subsequent project on the campaign clock.
  established(t:FrontierTown,gift:Gift='oath',remaining=0){
    const v=this.view.find(q=>q.town===t.id&&q.gift===gift)!
    this.offices.get(v)!.elapsed=(STEWARD_YEARS[2]-remaining)*60
    v.seconds=remaining
    while(v.stage<(remaining?2:3))this.build(v,t)
    if(v.line)v.line.seconds=v.line.total-remaining
  }

  private build(v:StewardView,t:FrontierTown) {
    const phase=v.stage
    if(phase===3)return
    const before=this.snapshot(v),residents=STEWARD_RESIDENTS[phase]
    v.stage++
    v.residents+=residents
    t.population+=residents
    const prosperity=Math.max(0,Math.min(SETTLEMENTS[4]-t.prosperity,[15,30,55][phase]))
    v.prosperity+=prosperity
    t.prosperity+=prosperity
    // Long campaigns award ranks in Frontier.grow after sustained safety.
    if(!this.townLife){
      if(t.site>=0)this.b.sites[t.site].prosperity=t.prosperity
      const rank=frontierRank(t.prosperity)
      if(rank>t.rank){
        t.rank=rank
        t.built=this.now
        this.b.award(0,'develop',100+t.id*5+rank)
      }
    }
    this.j.stand.emit('pledge',t,v,v,0,85,24,112,0)
    if(this.townLife?.milestone(t,v))return
    if(this.b.frontier!.settlements[t.id]?.school.captain(v,STEWARD_YEARS[2]-STEWARD_YEARS[1]))return
    this.report(v,'built',before)
  }

  // Refit one ordinary local. Never spend a new roster slot or overwrite
  // a workshop graduate, a companion or a soldier on another assignment.
  private teach(v:StewardView,t:FrontierTown,p:BannerPost,office:Office) {
    const b=this.b,team=b.teams[0],army=this.j.banners!,role=pupils[v.gift]
    office.nextLesson=this.now+120
    const candidates=p.slots.map(i=>b.units(0)[i]).filter(u=>u.hp && army.homeSlots.includes(u.slot) &&
      !b.companion(u) && !u.duty && !u.group && !u.recovering && !u.captive && u.slot!==team.crew &&
      u.slot!==team.assetSlot && !u.swing && u.stun<=0 && !b.fight.locked(u) && dist2(t,u)<345**2)
    if(candidates.filter(u=>u.kind===role).length>=Math.max(1,Math.ceil(candidates.length/4)))return
    const pupil=candidates.find(u=>u.kind!==role && ['shield','pike','archer'].includes(u.kind) &&
      !this.pupilsTaught.has(u.serial))
    if(!pupil)return
    b.train(pupil,role)
    this.pupilsTaught.add(pupil.serial)
    pupil.inspiredUntil=this.now+300
    const c=b.frontier!.view.fellowship?.find(q=>q.index===v.slot)
    if(c)c.trained++
    v.trained++
    this.j.stand.emit('pledge',pupil,v,pupil,0,48,20,56,0)
    office.nextLesson=this.now+30*60
    if(v.trained===1)this.report(v,'trained')
  }

  private service(v:StewardView,t:FrontierTown,office:Office) {
    const b=this.b,g=b.game
    office.nextService=this.now+30
    if(v.gift==='oath'){
      let healed=healTownHeroes(b,48,h=>atCaptainPost(h,t,v))
      g.army.nearby(t,Math.max(310,Math.sqrt(dist2(t,v))+150),u=>{
        if(!u.hp || u.recovering || b.realms&&!b.realms.mine(u) || !atCaptainPost(u,t,v))return
        const gain=Math.min(TYPES[u.kind].hp-u.hp,18)
        if(gain>0){u.hp+=gain;healed+=gain}
      },0)
      if(healed>0){
        v.healed+=Math.round(healed)
        this.j.stand.emit('mend',t,v,t,0,46,18,300,0)
        office.nextService=this.now+3*60
      }
    }else if(t.danger){
      const rival=g.heroes[1]
      const target=g.army.closest(1,t,340)??(rival.hp&&dist2(rival,t)<340**2?rival:
        b.creatures.find(m=>m.hp&&!m.militia?.friendly&&!m.undead?.ally&&!('ally' in m && m.ally)&&
          m.id!==this.j.dragon.mother && m.id!==b.frontier!.horde?.view.mountain && dist2(m,t)<340**2))
      if(!target)return
      const hp=target.hp,storm=v.gift==='storm',power=storm?65:39
      if('id' in target)b.wild.damage(target,power,0,storm,false,undefined,false)
      else if('formation' in target)b.fight.hurt(target,power,v)
      else g.hitHero(target,v,power,0,'projectile')
      v.damage+=Math.max(0,Math.round(hp-target.hp))
      this.j.stand.emit(storm?'thornshot':'salvo',t,v,target,0,24,12,35,0,target)
      office.nextService=this.now+(storm?144:90)
    }
  }

  // Only the captain trains soldiers. A qualified resident keeps the
  // established hall's healing or defenses running while they are away.
  private cover(v:StewardView,t:FrontierTown,office:Office){
    if(v.line?.inherited===undefined||this.now<office.nextService)return
    this.service(v,t,office)
  }

  private visit(v:StewardView,t:FrontierTown,office:Office) {
    const h=this.b.game.heroes[0]
    if(!h.hp || h.back || h.slot!==-1)return
    const distance=dist2(h,t)
    if(!office.departure && distance>600**2){
      office.departure=this.snapshot(v)
      v.awaySince=this.now
    }else if(office.departure && atCaptainPost(h,t,v)){
      const before=office.departure
      delete office.departure
      delete v.awaySince
      if(this.now-before.at<6*60 && before.stage===v.stage)return
      if(v.stage)v.returned=this.now
      this.report(v,'return',before)
      this.j.stand.emit('pledge',t,v,v,0,80,22,112,0)
    }
  }

  // The frontier ticks every six frames. Travel, injuries and field orders
  // suspend work without wiping the settlement's established improvements.
  advance(){
    const towns=this.b.frontier!.towns
    for(const v of this.view)asTownOwner(this.b,towns[v.town],()=>{
      const office=this.offices.get(v)!,t=towns[v.town],p=this.post(t.id)
      if(!p || !this.j.opening!.construction.held(t)){
        if(v.state!=='lost')this.vacate(v,true)
        return
      }
      if(v.slot===undefined || p.captainSlot!==v.slot){
        if(v.state!=='vacant')this.vacate(v)
        this.cover(v,t,office)
        return
      }
      const u=this.b.units(0)[v.slot]
      v.state=!u.hp?'wounded':!this.j.banners!.homeSlots.includes(v.slot)?'away':
        dist2(u,t)>325**2?'travel':t.danger?'defending':'working'
      if(v.state==='defending')office.defendedSince??=this.now
      else if(v.state==='working'){
        if(office.defendedSince!==undefined && this.now-office.defendedSince>=180){
          v.defenses++
          this.report(v,'held')
        }
        if(v.stage<3){
          office.elapsed+=6
          const stages=v.slow?STEWARD_YEARS:STEWARD_STAGES
          const next=stages.at(v.stage)!
          if(office.elapsed>=next*60)this.build(v,t)
          v.seconds=Math.max(0,(stages.at(v.stage)??0)-Math.floor(office.elapsed/60))
          if(v.line&&v.stage===2)v.line.seconds=v.line.total-v.seconds
        }
        if(v.stage>=2 && this.now>=office.nextLesson)this.teach(v,t,p,office)
      }
      if(v.state!=='defending')delete office.defendedSince
      if(v.stage && (v.state==='working'||v.state==='defending') && this.now>=office.nextService)
        this.service(v,t,office)
      else if(v.state!=='working'&&v.state!=='defending')this.cover(v,t,office)
      if(!this.townLife || v.town!==this.townLife.view.town || !this.townLife.view.lodge && v.gift!=='oath')this.visit(v,t,office)
    })
    const life=this.townLife
    if(life)asTownOwner(this.b,towns[life.view.town],()=>life.advance(this.view))
  }
}
