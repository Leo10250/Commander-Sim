import type { Basin } from './basin'
import { DAY_SECONDS } from './campaignTime'
import { machine, TYPES, type Owner } from './content'
import type { Culture, FrontierTown } from './frontier'
import { dist2, foe } from './model'
import { stream } from './atlas'
import { serveTown, supplyLocal } from './settlementService'
import { SuccessionSchool } from './succession'
import { callings, HIGHLAND_WORK_SECONDS, nearResidents, projectHelp, type Calling, type LocalMoment, type LocalWork, type Reason, type Resident,
  type SettlementLife, type SettlementReport } from './settlementTypes'
import { plot } from './townWorks'
import { MOUNTAIN_SOURCE, type Good } from './wealth'

const native:Record<Culture,Calling>={forge:'forge',raider:'watch',orc:'watch',orchard:'harvest'}
const names=[
  'Tamsin','Bran','Nessa','Elric','Perrin','Hilda','Dain','Anwen','Cormac','Flora',
  'Torin','Bess','Wren','Jory','Edda','Keir','Ines','Lars','Sabine','Emrys',
  'Borin','Lark','Oren','Esme','Tavi','Ronan','Ida','Rhea','Edwin','Kara',
  'Ellis','Robin','Pippa','Tobin','Mathis','Odette','Ludo','Iris','Bram','Oona',
  'Una','Bryn','Fenric','Anya','Tristan','Mabel','Gale','Hester','Finn','Karin',
  'Greta','Odo','Nesta','Adair','Ruth','Otis','Yvette','Anton','Hollis','Emil',
  'Alba','Leif','Audra','Sigrid','Doran','Lena','Aster','Elise','Simon','Otto',
  'Enid','Ada','Lyle','Leona','Jasper','Gwen','Merrin','Kai','Dell','Enzo',
]
const workSites=[[342,-95],[-342,-95],[325,110],[-325,110],[182,-279],[-182,-279],[395,73],[-395,73]]
const chapter=()=>({trade:0,defenses:0,refugees:0,settlers:0,arms:0,wounded:0,
  helped:new Set<Reason['why']>(),
  sources:{} as Partial<Record<Reason['why'],number>>})

// The people, evidence and completed works belong to the place, never to
// its current ruler. Only the short, player-readable account goes on the wire.
export class Settlement {
  readonly life:SettlementLife
  readonly school:SuccessionSchool
  private owner:Owner
  private local=chapter()
  private buildingAge=0
  private readonly first:number
  private threat?:number
  private defendedAt=-Infinity
  private lastRank:number
  private marketLoads=0
  private away?:number
  private read=0
  private get now(){return this.b.game.tick}
  private get j(){return this.b.journey!}

  constructor(private b:Basin,readonly town:FrontierTown){
    const t=town, dice=stream(b.worldSeed^Math.imul(t.id+1,0x437df5))
    this.owner=t.owner
    this.lastRank=t.rank
    this.first=270+Math.floor(dice()*151)
    t.life=this.life={residents:[],history:[],projects:[],trade:0,defenses:0,refugees:0,peaceful:0,settlers:0}
    this.school=new SuccessionSchool(b,t,e=>this.remember(e),craft=>this.add(craft))
    this.add(native[t.culture])
    const second=callings.filter(k=>k!==native[t.culture])
    this.add(second[Math.floor(dice()*second.length)])
  }

  welcomeSmith(){
    const name='Tova'
    if(this.life.residents.some(r=>r.name===name))return
    this.life.residents.push({name,craft:'forge',from:MOUNTAIN_SOURCE})
    this.town.population++
    this.remember({event:'mountainSmith',name,kind:'forge'})
  }

  welcomeHighlander(name:'Runa'|'Ivar'){
    if(this.b.frontier!.towns.some(t=>t.life?.residents.some(r=>r.name===name)))return false
    const resident:Resident={name,craft:name==='Runa'?'forge':'harvest',from:MOUNTAIN_SOURCE,
      highland:{arrived:this.now,seconds:0,made:0}}
    this.life.residents.push(resident)
    this.town.population++
    this.life.settlers++
    this.local.settlers++
    this.local.sources.settlers=MOUNTAIN_SOURCE
    const arrival:Reason={why:'settlers',count:1,from:MOUNTAIN_SOURCE}
    this.school.witness(arrival)
    this.school.arrived(resident,arrival)
    this.remember({event:'highlander',name,kind:resident.craft,from:MOUNTAIN_SOURCE})
    return true
  }

  mountainDelivery(){
    this.delivery(MOUNTAIN_SOURCE,'steel')
  }

  // Work continues even if the route closes. If storage fills, keep just
  // one batch ready until the workshop or a merchant frees a space.
  private highlandWork(){
    for(const r of this.life.residents){
      const work=r.highland
      if(!work||this.now-work.arrived<60)continue
      if(work.seconds<HIGHLAND_WORK_SECONDS)work.seconds++
      if(work.seconds<HIGHLAND_WORK_SECONDS)continue
      if(!supplyLocal(this.b,this.town,r.craft==='forge'?'steel':'fruit'))continue
      work.seconds=0
      work.made++
      if(work.made===1)this.remember({event:'firstBatch',name:r.name,kind:r.craft})
    }
  }

  private add(craft:Calling,from?:number){
    const people=this.life.residents
    if(people.some(r=>r.craft===craft))return
    const name=names[((this.b.worldSeed>>>0)+this.town.id*5+people.length)%names.length]
    people.push(from===undefined?{name,craft}:{name,craft,from})
    if(people.length>2)this.remember({event:'taught',kind:craft,name,from})
  }

  private remember(entry:Omit<LocalMoment,'at'>){
    const history=this.life.history
    history.push({...entry,at:this.now})
    // Never let a long succession of caravans or sieges erase a founding.
    if(history.length>32){
      const i=history.findIndex((e,i)=>i>0&&['trade','defended','changed','hosted','settled'].includes(e.event))
      const expendable=i===-1?history.findIndex((e,i)=>i>0&&e.event!=='inherited'&&e.event!=='opened'):i
      history.splice(expendable===-1?1:expendable,1)
    }
  }
  private report(event:SettlementReport['event'],p:LocalWork){
    if(this.town.owner!==0 && event!=='return')return
    const {kind:work,reason,lead,uses}=p
    this.j.report({kind:'settlement',town:this.town.id,event,work,reason,lead,uses})
  }

  // Count arrivals, not departures, orders, items produced locally or a
  // returned shipment. A visiting teacher can outlive the trade route.
  delivery(from:number,good:Good){
    if(from===this.town.id)return
    const l=this.life,q=this.local
    l.trade++
    q.trade++
    q.sources.trade=from
    if(l.trade%5===0)this.school.witness({why:'trade',count:l.trade,from})
    if(good==='steel'||good==='scrap'){
      q.arms++
      q.sources.arms=from
      if(q.arms%3===0)this.school.witness({why:'arms',count:q.arms,from})
    }
    if(l.projects.some(p=>p.kind==='market'&&p.done!==undefined))this.marketLoads++
    if(l.trade===1||l.trade===5||l.trade%25===0)this.remember({event:'trade',from,count:l.trade})
  }
  arrival(from:FrontierTown,count:number,refugees:boolean,helped=false){
    if(!count)return
    const k=refugees?'refugees':'settlers'
    this.life[k]+=count
    this.local[k]+=count
    this.local.sources[k]=from.id
    if(refugees&&helped)this.local.helped.add('refugees')
    const arrival:Reason={why:k,count,from:from.id,helped:helped||undefined}
    this.school.witness(arrival)
    if(this.life[k]===count||this.life[k]%12<count)
      this.remember({event:refugees?'hosted':'settled',from:from.id,count})
    // A caravan can carry a second familiar trade from its actual home.
    // Never invent an outsider, a new skill or a population bonus.
    if(count>=2){
      const local=this.life.residents
      const skills=[native[from.culture],...(from.life?.residents.slice(0,2).map(r=>r.craft)??[])]
      const craft=skills.find(kind=>!local.some(r=>r.craft===kind))
      if(craft){
        this.add(craft,from.id)
        this.school.arrived(local.at(-1)!,arrival)
      }
    }
  }
  passIncident(scene:'watch'|'refuge',name:string,count:number,win:boolean){
    if(scene==='watch'){
      if(win)this.defended(false,true)
      this.remember({event:win?'passHeld':'passBreach',name,count})
      return
    }
    // These are new households from the mountains. There is no source
    // settlement on the home map to lose population or teach a craft.
    this.town.population+=count
    this.life.refugees+=count
    this.local.refugees+=count
    delete this.local.sources.refugees
    this.school.witness({why:'refugees',count})
    this.remember({event:'passShelter',name,count})
  }
  defended(helped=false,pass=false){
    if(helped)this.local.helped.add('defenses')
    if(!pass&&this.now-this.defendedAt<60*60)return
    this.defendedAt=this.now
    this.local.defenses++
    this.life.defenses++
    if(!pass)this.remember({event:'defended',count:this.life.defenses})
    this.school.witness({why:'defenses',count:this.life.defenses,helped:helped||undefined})
  }

  private observe(){
    const t=this.town,l=this.life,s=t.owner,g=this.b.game
    if(s!==this.owner){
      this.remember({event:'changed',owner:s})
      this.owner=s
      this.threat=undefined
      l.peaceful=0
    }
    if(t.rank!==this.lastRank){
      this.lastRank=t.rank
      this.remember({event:'grew',count:t.rank})
    }
    if(t.danger){
      l.peaceful=0
      // A passing hero, a claim or a single warning is not a defense.
      if(this.threat===undefined&&(this.b.frontier!.horde?.attacking(t.id) ||
        s!==-1 && (g.army.closest(foe(s),t,235) || this.j.unliving.threat(t))))this.threat=this.now
    }else{
      l.peaceful++
      if(this.threat!==undefined&&this.now-this.threat>=5*60)this.defended()
      this.threat=undefined
    }
    if(s!==-1 && this.now%300===0){
      let hurt=0
      g.army.nearby(t,300,u=>{
        if(u.hp && !machine(u.kind) && !u.captive && !u.recovering && u.hp<TYPES[u.kind].hp*.75)hurt++
      },s)
      if(hurt>=3&&hurt>this.local.wounded)this.school.witness({why:'wounded',count:hurt})
      this.local.wounded=Math.max(this.local.wounded,hurt)
    }
  }

  // Pack deliveries are not caravan arrivals. Do not count them towards
  // trade, markets or shipments. Construction still uses normal site,
  // population, peace, second-project and crew checks.
  supplies(name:string,good:Good,craft?:Calling){
    const l=this.life,help=projectHelp(this.town,craft)
    if(help){
      if(help.seconds)l.projects.find(p=>p.done===undefined)!.seconds+=help.seconds
      else{
        l.backing=help.kind
        this.buildingAge=Math.max(this.buildingAge,(l.projects.length?65:this.first)-15)
      }
    }
    this.remember({event:'supplied',name,good,kind:help?.kind,count:help?.seconds})
    return help
  }

  private choose(){
    const q=this.local,l=this.life,t=this.town
    if(l.backing){
      const reason:Reason={why:'supplies',count:1,helped:true}
      return {kind:l.backing,reason}
    }
    const choices:{kind:Calling;reason:Reason;score:number}[]=[]
    const consider=(kind:Calling,why:Reason['why'],count:number,pressure:number)=>{
      if(l.projects.some(p=>p.kind===kind))return
      // Familiar work is easier to organize. Acute needs can persuade a
      // household to take up a new craft instead. Never award a random title.
      const experience=l.residents.some(r=>r.craft===kind)?5:0
      const heritage=native[t.culture]===kind?2:0
      const teacher=this.j.stewards?.some(v=>v.town===t.id && v.stage>=2 &&
        (v.gift==='oath'?'refuge':'watch')===kind)?2:0
      choices.push({kind,reason:{why,count,from:q.sources[why],helped:q.helped.has(why)||undefined},
        score:pressure+experience+heritage+teacher+(q.helped.has(why)?6:0)})
    }
    if(q.defenses)consider('watch','defenses',q.defenses,6+Math.min(8,q.defenses*2))
    // The same refugee wave has different answers. A healer looks for
    // beds, a grower for food. Repeated arrivals alone should not turn
    // every settlement on a busy road into an identical hospital.
    if(q.refugees>=2){
      consider('refuge','refugees',q.refugees,4+Math.min(4,Math.floor(q.refugees/3)))
      if(!q.helped.has('refugees') && l.residents.some(r=>r.craft==='harvest'))
        consider('harvest','refugees',q.refugees,4+Math.min(3,Math.floor(q.refugees/4)))
    }
    if(q.wounded>=3)consider('refuge','wounded',q.wounded,6+Math.min(8,q.wounded))
    if(q.arms>=2)consider('forge','arms',q.arms,5+Math.min(5,q.arms))
    if(q.trade>=3)consider('market','trade',q.trade,4+Math.min(5,Math.floor(q.trade/3)))
    if(q.settlers>=3)consider('harvest','settlers',q.settlers,4+Math.min(5,Math.floor(q.settlers/3)))
    if(l.peaceful>=210){
      consider('harvest','peace',l.peaceful,3)
      if(t.culture==='forge')consider('forge','peace',l.peaceful,4)
    }
    return choices.sort((a,b)=>b.score-a.score)[0]
  }

  private build(){
    const t=this.town,l=this.life,now=this.now
    const previous=l.projects.at(-1)
    if(previous?.done!==undefined&&(l.projects.length>=2||now-previous.done<2*DAY_SECONDS*60))return
    if(t.population<5){l.pause='people';return}
    const memory=this.j.memory!
    // Let the town finish a physical building before breaking ground on
    // another, including a captain's lodge or Mira's existing districts.
    if(this.j.stewards?.some(v=>v.town===t.id && !v.stage && v.state==='working') ||
      t.id===memory.town && memory.districts.some(p=>p.done===undefined)){
      l.pause='lodge'
      return
    }
    if(previous && previous.done===undefined){
      if(++previous.seconds<previous.total)return
      previous.done=now
      l.active=previous.kind
      this.local=chapter()
      this.buildingAge=0
      this.remember({event:'opened',kind:previous.kind,name:previous.lead.name})
      this.report('opened',previous)
      if(t.owner!==-1 && this.b.survey[0].live(t))
        this.j.stand.emit('pledge',t,previous,previous,t.owner,80,24,112,0)
      return
    }
    if(++this.buildingAge<(previous?65:this.first))return
    if(t.built&&now-t.built<60*60)return
    const plan=this.choose()
    if(!plan)return
    const {kind,reason}=plan
    const lead=l.residents.find(r=>r.craft===kind)
    if(!lead){
      this.add(kind)
      this.buildingAge-=60
      return
    }
    const site=plot(this.b,t,[...this.j.opening!.works,...this.j.stewards!,...memory.districts],false,workSites)
    if(!site)return
    const project={...site,kind,lead,reason,start:now,seconds:0,total:150+this.first%61,uses:0}
    l.projects.push(project)
    delete l.backing
    this.remember({event:'started',kind,name:lead.name})
    this.report('started',project)
  }

  private visit(){
    const h=this.b.game.heroes[0],t=this.town,l=this.life
    if(!h.hp || h.back || h.slot!==-1)return
    if(!nearResidents(h,t,this.j.stewards)){
      if(l.visited!==undefined && this.away===undefined && dist2(h,t)>750**2)this.away=this.now
      return
    }
    if(l.visited===undefined || this.away!==undefined){
      const fresh=l.projects.filter(p=>p.done!==undefined&&p.done>this.read).at(-1)
      if(this.away!==undefined && this.school.home(this.read)){
        l.returned=this.now
      }else if(this.away!==undefined && fresh){
        l.returned=this.now
        this.report('return',fresh)
      }
      l.visited=this.now
      this.away=undefined
    }
    // Seeing the opening in person also completes the checkpoint visit.
    // Otherwise the guide would call the player back on every departure.
    const seen=l.successionTrial?l.projects[0]?.line?.inherited:l.trial?l.projects[0]?.done:undefined
    if(seen!==undefined && (l.returned??-1)<seen && this.b.frontier!.towns[0].life?.visited!==undefined)
      l.returned=this.now
    this.read=this.now
  }

  advance(){
    this.visit()
    if(this.now%60)return
    this.observe()
    const l=this.life,t=this.town
    delete l.pause
    if(this.j.unliving.occupied(t) || t.orcs&&t.culture!=='orc'){
      l.pause='occupied'
      this.threat=undefined
      return
    }
    for(const p of l.projects){
      const delta=serveTown(this.b,t,p,this.marketLoads,l.peaceful)
      if(!delta)continue
      if(p.kind==='market')this.marketLoads-=3
      p.uses+=delta
      if(p.last===undefined){
        this.remember({event:'served',kind:p.kind,name:p.lead.name,count:delta})
        this.report('served',p)
        this.school.witness({why:'service',count:delta})
      }
      p.last=this.now
    }
    if(t.danger)l.pause='danger'
    else{
      this.highlandWork()
      this.build()
    }
    this.school.advance()
  }

  // The two-town checkpoint skips the wait for a proposal only. It uses
  // the actual intercepted raid and refugee wagon from the opening.
  preview(remaining:number){
    const l=this.life
    l.trial=true
    delete l.visited
    this.away=undefined
    this.buildingAge=this.first
    this.build()
    if(!l.projects.length){
      this.buildingAge=this.first
      this.build()
    }
    const p=l.projects[0]
    if(p)p.seconds=Math.max(0,p.total-remaining)
  }

  previewApprentice(remaining:number){
    this.preview(1)
    this.build()
    delete this.life.trial
    this.life.successionTrial=true
    this.school.preview(this.life.projects[0],remaining)
  }
}
