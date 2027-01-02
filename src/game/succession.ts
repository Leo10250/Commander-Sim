import type { Basin } from './basin'
import { DAY_SECONDS } from './campaignTime'
import type { FrontierTown } from './frontier'
import { serveLegacy } from './settlementService'
import { callings, type Calling, type LocalMoment, type LocalWork, type Reason, type Resident, type SettlementReport, type Succession } from './settlementTypes'
import type { StewardView } from './stewards'

type Place=LocalWork|StewardView
const workOf=(site:Place):Calling=>'gift' in site?site.gift==='oath'?'refuge':'watch':site.kind
const interests:Record<Reason['why'],Calling[]>={
  defenses:['refuge','forge','watch'], wounded:['refuge','harvest'], refugees:['refuge','harvest','watch'],
  settlers:['harvest','market'], arms:['forge','watch'], trade:['market','forge'], peace:['harvest','market'],
  service:[], captain:[], supplies:[],
}
type Memory={at:number;reason:Reason}

// A town's founding evidence and its most recent experiences are different.
// A change of government never clears a pupil's lessons, or retells their past.
export class SuccessionSchool {
  private experiences=new Map<Reason['why'],Memory>()
  private arrivals=new Map<Resident,Memory>()
  private eligible=new Map<LocalWork,number>()
  private alumni=new Map<Place,Set<string>>()
  private serving=new Map<Place,Succession>()
  private tradeAt=0
  private nextLesson=0
  private get life(){return this.t.life!}
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}
  constructor(private b:Basin,private t:FrontierTown,
    private remember:(entry:Omit<LocalMoment,'at'>)=>void,private introduce:(craft:Calling)=>void){}

  witness(reason:Reason){
    this.experiences.set(reason.why,{at:this.now,reason})
  }

  arrived(person:Resident,reason:Reason){
    this.arrivals.set(person,{at:this.now,reason})
  }

  private places():Place[]{
    return [...this.life.projects,...this.j.stewards!.filter(v=>v.town===this.t.id)]
  }

  private report(site:Place,event:SettlementReport['event']){
    if(this.t.owner!==0 && event!=='home')return
    const line=site.line!,work=workOf(site)
    // The journal must still describe the original encounter after graduation.
    this.j.report({kind:'settlement',event,town:this.t.id,work,reason:line.reason,uses:line.uses,
      gift:'gift' in site?site.gift:undefined,line:{...line},
      lead:'lead' in site?site.lead:{name:line.mentor,craft:work}})
  }

  private record(site:Place,event:'lesson'|'inherited'|'legacy',count?:number){
    const {heir,mentor}=site.line!
    this.remember({event,name:heir.name,mentor,craft:heir.craft,count,reason:site.line!.reason,
      ...('gift' in site?{gift:site.gift}:{kind:site.kind})})
    this.report(site,event)
  }

  private match(site:Place){
    const line=site.line,work=workOf(site),hall='gift' in site
    const mentor=line?.heir.name??(hall?site.name:site.lead.name)
    const offLimits=this.alumni.get(site)??new Set<string>()
    offLimits.add(mentor)
    const busy=new Set(this.places().map(p=>p.line?.heir.name))
    for(const prior of this.serving.values())busy.add(prior.heir.name)
    const free=(r:Resident)=>!busy.has(r.name)&&!offLimits.has(r.name)
    // A later generation needs an actual new encounter since the last
    // handover. A road that has fallen silent cannot inspire trade lessons.
    const memories=[...this.experiences.values()].filter(e=>e.at>(line?.inherited??-1))
    if(line&&!memories.length)return
    if(!line&&!hall)memories.push({at:site.start,reason:site.reason})
    if(!memories.length)memories.push({at:this.now,reason:{why:'captain',count:1}})
    const rank=(r:Resident,{reason:q}:Memory)=>{
      const affinity=interests[q.why].indexOf(r.craft)
      const family=this.arrivals.get(r)?.reason===q
      return (family?12:0)+(affinity>=0?5-affinity:0)+(q.helped?3:0)+(r.craft!==work?2:0)
    }
    const choose=()=>this.life.residents.filter(free).flatMap(heir=>{
      const arrival=this.arrivals.get(heir)
      // Never report that a later settler escaped with an earlier refugee
      // wagon, or took part in a defense before arriving in this town.
      const events=arrival?memories.filter(e=>e.at>=arrival.at&&e.reason.why!=='refugees'&&e.reason.why!=='settlers'):memories
      if(arrival&&arrival.at>(line?.inherited??-1))events.push(arrival)
      return events.map(e=>({heir,...e,score:rank(heir,e)}))
    }).sort((a,b)=>b.score-a.score||b.at-a.at)[0]
    let choice=choose()
    if(!choice&&(!line||memories.some(e=>e.reason.why==='settlers'||e.reason.why==='refugees'))){
      // Name someone already in the population when all known residents
      // have posts. This does not grant population, soldiers or prosperity.
      const craft=callings.find(k=>!this.life.residents.some(r=>r.craft===k))
      if(craft){this.introduce(craft);choice=choose()}
    }
    if(!choice)return
    this.alumni.set(site,offLimits)
    const {heir,reason}=choice
    return {mentor,heir,reason,previous:line?.mentor,generation:(line?.generation??0)+1}
  }

  private begin(site:Place,total:number){
    const pair=this.match(site)
    if(!pair)return false
    site.line={...pair,start:this.now,seconds:0,total,uses:0}
    this.record(site,'lesson')
    this.nextLesson=this.now+90*60
    return true
  }

  private graduate(site:Place){
    const v=site.line!
    v.seconds=v.total
    v.inherited=this.now
    this.serving.set(site,v)
    if(v.heir.craft==='market')this.tradeAt=this.life.trade
    this.record(site,'inherited')
    this.nextLesson=this.now+90*60
    if(this.t.owner!==-1&&this.b.survey[0].live(this.t))
      this.j.stand.emit('pledge',this.t,site,site,this.t.owner,80,24,112,0)
  }

  // The hall clock only advances while its actual captain is working.
  // It already handles travel, injuries, summons, occupation and recall.
  captain(site:StewardView,total:number){
    if(site.stage===2&&!site.line)return this.begin(site,total)
    if(site.stage===3&&site.line&&site.line.inherited===undefined){
      this.graduate(site)
      return true
    }
    return false
  }

  private lesson(site:LocalWork){
    if(site.done===undefined||this.t.danger||this.t.population<5)return
    const line=site.line
    if(line&&line.inherited===undefined){
      if(++line.seconds>=line.total)this.graduate(site)
      return
    }
    if(line && this.now-line.inherited!<2*DAY_SECONDS*60)return
    const seconds=(this.eligible.get(site)??0)+1
    this.eligible.set(site,seconds)
    if(seconds<120||this.now<this.nextLesson)return
    if(this.life.projects.some(p=>p.line&&p.line.inherited===undefined))return
    if(this.begin(site,180))this.eligible.delete(site)
    else this.eligible.set(site,90)
  }

  advance(){
    for(const site of this.life.projects)this.lesson(site)
    for(const [site,line] of this.serving){
      if('gift' in site&&!this.j.opening!.construction.held(this.t))continue
      const delta=serveLegacy(this.b,this.t,site,line,this.life.trade-this.tradeAt)
      if(!delta)continue
      if(line.heir.craft==='market')this.tradeAt+=5
      line.uses+=delta
      if(line.last===undefined&&site.line===line)this.record(site,'legacy',delta)
      line.last=this.now
    }
  }

  home(since:number){
    const change=(p:Place)=>{
      const line=p.line
      if(!line||'gift' in p&&this.t.owner!==0)return -1
      const first=this.life.history.find(e=>e.event==='legacy'&&e.at>=line.start&&
        e.name===line.heir.name&&e.mentor===line.mentor)
      return first?.at??line.inherited??line.start
    }
    const latest=this.places().filter(p=>change(p)>since).sort((a,b)=>change(b)-change(a))[0]
    if(!latest)return false
    this.report(latest,'home')
    return true
  }

  preview(site:LocalWork,remaining:number){
    this.eligible.set(site,120)
    this.lesson(site)
    if(site.line)site.line.seconds=site.line.total-remaining
  }
}
