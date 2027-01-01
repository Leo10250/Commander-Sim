import { diagnostics } from './diagnosticHooks'
import type { Block } from './journalHistory'
import type { Basin } from './basin'
import { DAY_SECONDS, dayPhase, warSeason } from './campaignTime'
import type { Infantry } from './army'
import { TYPES, type Dispatch } from './content'
import { CAMPS, dist2, type Side, type Vec } from './model'
import { hasAlarm } from './kingdom'
import { center } from './selection'
import { companyPriority } from './enemyCompanies'
import { disband } from './squads'
import { RivalLevy } from './rivalLevy'
import { advanceTide, finishTide } from './tide'
import { rivalRanks } from './rivalEconomy'
import { advanceMarshal, drillMarshal, finishMarshal, musterMarshal } from './marshal'

export type InvasionReport = {
  counter?:true
  defender?:Side // in separate kingdoms, also survives the loss of the flag
  town:number
  stage:'muster'|'march'|'battle'|'repelled'|'captured'|'withdraw'
  count:number
  start:number
  since:number
  ready:number
  center?:Vec
}
export function invading(r?:InvasionReport){
  return r?.stage==='muster'||r?.stage==='march'||r?.stage==='battle'
}

const SLOT=3, SECOND=60
const point=(v:Vec)=>({x:v.x,y:v.y})

// The rival uses its third company for the kingdom's main expedition.
// Assemble the actual roster at an allied flag, then commit to one town.
// The public report never supplies unit positions or grants vision.
export class RivalCampaign {
  private levy:RivalLevy
  private report?:InvasionReport
  private column?:Dispatch
  private next=0
  private source=-1
  private last=-1
  private quota=0
  private previousTick?:number
  constructor(private b:Basin){
    this.levy=new RivalLevy(b)
  }

  private mobilize():Block|undefined{
    const b=this.b, team=b.teams[1], now=b.game.tick
    if(now<this.next)return 'cooldown'
    if(team.squads[SLOT-1])return 'occupied'
    if(hasAlarm(team,now))return 'alarm'
    if(b.game.exposed[1])return 'exposed'
    const j=b.journey!,v=j.conquest?.rival,exercise=v?.marshal?.trial?v.marshal:undefined
    if(v?.tide?.trial||b.journey?.recovery||v?.offensive?.trial&&v.offensive.phase!=='ended')return 'operation'
    if(!b.game.heroes[1].hp)return 'kingDown'
    // A scout who saw a garrison leave can point the next invasion at
    // that gap while another town fights. Normal muster costs still apply.
    const opening=(id:number)=>{
      const at=v?.initiative?.sightings?.[id]?.open
      return !v?.trial&&at!==undefined&&now-at<45*SECOND
    }
    const towns=b.frontier!.towns
    // Either ruler can start the rival's clock. A neighbor still gathering
    // their first pledges must not inherit a crowned ruler's invasion.
    const eligible=(t:typeof towns[number])=>{
      if(t.owner!==0)return false
      if(!b.realms)return true
      const owner=b.realms.owner(t)
      return owner!==undefined&&b.realms.founded(owner)
    }
    const otherFront=!!j.memory&&!v?.trial&&towns.some(t=>eligible(t)&&t.danger)
    // The rehearsal starts two drafts before the first march. Solo still
    // observes the existing quiet season and the Blood Moon truce.
    if(exercise){
      if(exercise.bouts&&(!exercise.rematch||now<exercise.rematch))return 'exercise'
    }else if(v?.trial){
      if(v.wave<2)return 'exercise'
    }else if(j.memory){
      if(!team.era)return 'era'
      if(!warSeason(now,j.foundedAt))return 'season'
      if(dayPhase(now)>=2)return 'night'
      if(j.afterlife.moon)return 'moon'
    }
    const quota=exercise?Math.min(v!.mobilize,exercise.bouts?40:24):v?v.mobilize:this.levy.rehearsalQuota
    if(!quota)return !v?.capital?'capital':v.food*8<24?'food':'ranks'
    if(rivalRanks(b).length-this.levy.reserve<Math.ceil(quota*.74))return 'reserve'
    const held=towns.filter(t=>eligible(t)&&!t.orcs&&!b.journey!.unliving.occupied(t)&&
      (!otherFront||!t.danger&&opening(t.id)))
    if(!held.length)return otherFront?'otherFront':'noTarget'
    const forts=towns.filter(t=>t.owner===1&&!t.orcs&&!j.unliving.occupied(t)&&!t.danger)
    const closest=(p:Vec)=>forts.reduce<Vec>((a,c)=>dist2(c,p)<dist2(a,p)?c:a,CAMPS[1])
    const lostForge=(id:number)=>v?.sources.some(s=>s.town===id&&!s.held&&s.iron)
    const score=(t:typeof towns[number])=>Math.sqrt(dist2(t,closest(t)))+(t.id===this.last?2300:0)
      -t.rank*90-(lostForge(t.id)?1800:0)-(opening(t.id)?1800:0)
    const target=exercise?held.find(t=>t.id===exercise.home):held.sort((a,c)=>score(a)-score(c))[0]
    if(!target)return 'noTarget'
    const base=exercise?.base??closest(target)
    this.source=forts.find(t=>t===base)?.id??-1
    this.quota=quota
    if(v){
      v.food-=Math.ceil(quota/8)
      v.launching=true
      musterMarshal(b,v,target.id,base)
    }
    // Fold the frontier patrol into the muster. Recon and crews stay out.
    if(team.squads[0]&&team.squads[0].convoy===undefined&&team.squads[0].ironConvoy===undefined&&team.squads[0].captain===undefined)disband(b,1,1)
    this.column=team.squads[SLOT-1]={
      ...point(base),mission:'guard',site:-1,post:-1,
      ordered:now,changed:now,state:'march',start:0,left:0,center:point(base)
    }
    this.report={town:target.id,stage:'muster',start:0,count:0,since:now,ready:now+(exercise?4:18)*SECOND}
    if(b.realms)this.report.defender=b.realms.owner(target)
    this.reinforce()
  }

  private reinforce(){
    const q=this.column!,r=this.report!,eligible=rivalRanks(this.b)
    const current=eligible.filter(u=>u.group===SLOT)
    const needed=Math.min(this.quota,eligible.length-this.levy.reserve)-current.length
    if(needed<=0)return
    // Prefer troops near the rally point. Release distant camp guards last.
    const priority=companyPriority(this.b,1)
    const score=(u:typeof eligible[number])=>dist2(u,q)+(u.guard?1500**2:0)+priority(u)*800**2
    for(const u of eligible.filter(u=>!u.group).sort((a,c)=>score(a)-score(c)).slice(0,needed)){
      u.guard=false
      u.rotation=undefined
      u.group=SLOT
      current.push(u)
    }
    q.center=center(current,q)
    r.count=q.left=current.length
    q.start=r.start=Math.max(r.start,r.count)
  }

  // Camp waves and frontier patrols may consist entirely of foot soldiers.
  // Refit a few at the assembly ground before an assault on a walled town.
  // Use existing bodies and preserve wounds, veterans and specialists.
  private engines(troops:Infantry[],base:Vec=this.column!){
    const b=this.b
    const crew=troops.filter(u=>dist2(u,base)<315**2&&u.slot!==this.column!.captain&&
      ['warrior','pike','shield','builder','archer'].includes(u.kind)&&!b.journey!.guilds.member(u))
    for(const kind of ['ram','catapult'] as const){
      const minimum=Math.ceil(troops.length/(kind==='ram'?18:40))
      const n=troops.filter(u=>TYPES[u.kind].attack===TYPES[kind].attack).length
      for(let i=n;i<minimum&&crew.length;i++)b.train(crew.pop()!,kind)
    }
  }

  private finish(stage:'captured'|'repelled'|'withdraw'){
    const now=this.b.game.tick,r=this.report!,q=this.column!
    if(stage==='repelled' && r.center){
      const defend=()=>this.b.deeds?.defend(r.town,r.center!,true)
      if(r.defender!==undefined)this.b.game.asCaptain(r.defender,defend)
      else defend()
    }
    r.stage=stage
    r.since=now
    delete r.center
    this.last=r.town
    const v=this.b.journey?.conquest?.rival,m=v?.marshal
    // Losing a muster point or a column still costs its provisions. If
    // the kingdom actually rebuilds, let it try again after two levy
    // cycles. A successful occupation keeps its full consolidation time.
    const delay=this.b.journey?.memory?DAY_SECONDS-90:stage==='captured'?85:65
    const regroup=this.b.deeds&&v&&!v.trial&&!r.counter&&stage!=='captured'
    this.next=now+(regroup?2*v.period:delay*SECOND)
    if(r.counter&&v){
      const tide=v.tide!
      tide.count=r.count
      finishTide(this.b,v,stage==='captured'?'retaken':stage==='repelled'?'held':'withdraw')
    }else if(m){
      finishMarshal(this.b,m,r,stage)
      if(m.rematch)this.next=m.rematch
    }
    if(this.b.teams[1].squads[SLOT-1]===q){
      if(stage==='captured'){
        // A real occupation force stays behind. Survivors march back to
        // their commander. The next muster can call that watch out again.
        const target=this.b.frontier!.towns[r.town]
        const occupy=this.b.units(1).filter(u=>u.hp&&u.group===SLOT)
          .sort((a,c)=>dist2(a,target)-dist2(c,target)).slice(0,Math.min(16,Math.ceil(q.left*.25)))
        if(occupy.length&&!this.b.teams[1].squads[0]){
          for(const u of occupy)u.group=1
          this.b.teams[1].squads[0]={...q,mission:'guard',left:occupy.length,start:occupy.length,center:center(occupy,target)}
        }
      }
      q.mission='return'
      q.site=-1
      Object.assign(q,point(this.b.game.heroes[1]))
      if(m?.trial)disband(this.b,1,SLOT)
    }
    this.column=undefined
    if(v)v.launching=false
  }

  advance(){
    const b=this.b,now=b.game.tick,team=b.teams[1]
    this.levy.advance()
    const v=b.journey?.conquest?.rival
    const attack=v&&advanceTide(b,v,this.report)
    if(attack){
      const {q,row,flag}=attack
      this.column=q
      this.source=v!.tide!.base
      if(flag.site>=0)this.engines(row,b.frontier!.towns[this.source])
      this.report={counter:true,town:flag.id,stage:'march',start:row.length,count:row.length,since:now,ready:now}
      if(b.realms)this.report.defender=b.realms.owner(flag)
      this.previousTick=now
    }
    const r=this.report,q=this.column,m=r?.counter?undefined:v?.marshal
    // While exploring the pass, towns keep working but field movement
    // pauses. Don't time out a column for time it could not move.
    if(r&&q&&this.previousTick!==undefined&&now-this.previousTick>6){
      const away=now-this.previousTick-6
      r.since+=away
      r.ready+=away
      if(m?.line){
        m.line.at+=away
        m.line.nextVolley+=away
      }
      if(m?.hits?.since!==undefined)m.hits.since+=away
    }
    this.previousTick=now
    if(m)advanceMarshal(b,m,r,q?.center)
    if(!r||!q){
      if(r&&now-r.since>=10*SECOND)this.report=undefined
      const old=team.squads[SLOT-1]
      if(old?.mission==='return'&&now>=this.next)disband(b,1,SLOT)
      if(now%SECOND===0){
        const blocked=this.mobilize()
        diagnostics.get(b.game)?.mobilization(blocked)
      }
      return this.report
    }
    const target=b.frontier!.towns[r.town]
    const owner=b.realms?.owner(target)
    if(owner!==undefined)r.defender=owner
    // Low strength calls a retreat, except while the survivors are
    // actually raising the flag. A retreat reported as a victory could
    // otherwise finish the capture while still leaving the square.
    const flag=target.site>=0?b.sites[target.site]:b.wilderness[target.wild]
    const taking=flag.owner===1||(('raising' in flag?flag.raising:flag.claim)===1&&flag.progress>0)
    const troops=b.units(1).filter(u=>u.group===SLOT&&u.hp)
    r.count=troops.length
    if(target.owner===1)this.finish('captured')
    else if(team.squads[SLOT-1]!==q||!r.count||!taking&&r.count<=(m?.trial ? .35 : .22)*r.start)this.finish('repelled')
    else if(target.owner!==0||q.mission==='return'||b.game.exposed[1]||owner!==undefined&&!b.realms!.founded(owner))this.finish('withdraw')
    else if(r.stage==='muster'){
      if((this.source>=0&&b.frontier!.towns[this.source].owner!==1)||now-r.since>65*SECOND)this.finish('withdraw')
      else {
        if(now%SECOND===0)this.reinforce()
        const gathered=troops.filter(u=>dist2(u,q)<315**2).length
        if(now>=r.ready&&gathered>=Math.ceil(r.count*.72)){
          if(target.site>=0&&b.buildings.some(p=>p.site===target.site&&p.owner===0&&p.span!==undefined&&p.hp))
            this.engines(troops)
          if(m)drillMarshal(b,m,troops)
          r.stage='march'
          r.since=now
          Object.assign(q,point(target),{site:target.site,mission:target.site>=0?'attack':'guard',
            ordered:now,changed:now,state:'march'})
        }
      }
    }else if(r.stage==='march'&&troops.some(u=>dist2(u,target)<565**2)){
      r.stage='battle'
      r.since=now
    }else if(now-r.since>(r.stage==='march'?135:95)*SECOND)this.finish('withdraw')
    if((r.stage==='march'||r.stage==='battle')&&(!r.center||now%120===0)){
      const round=(n:number)=>Math.round(n/120)*120
      r.center={x:round(q.center.x),y:round(q.center.y)}
    }
    return r
  }
}
