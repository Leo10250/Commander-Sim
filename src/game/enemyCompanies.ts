import type { Infantry } from './army'
import type { Basin } from './basin'
import { machine, TYPES } from './content'
import { dist2, type Vec } from './model'
import type { RivalView } from './rivalEconomy'

const officers=['Rurik','Edda','Leif','Inga','Vidar','Sigrid']
export const watchName=(index:number)=>officers[index%officers.length]

type Life={slot:number;serial:number}
type Officer=Life&{name:string}
type Engagement={town:number;won:boolean;at:number;name:string}
type Feud={victim:string;life:number;town:number;at:number;color:number}
type Event='sighted'|'slain'|'inherited'|'returned'|'recognized'|'won'|'lost'
export type EnemyReport={
  kind:'enemyCompany';event:Event;color:number;town:number;name?:string;previous?:string;victim?:string
}
export type EnemySighting={
  color:number;home?:number;captain?:Officer;previous?:string;lieutenant?:Officer
  visible:(Life&{captain:boolean})[]
  feud?:Feud;returned?:number;recognized?:number[];veterans:number;losses:number;history:(EnemyReport&{at:number})[]
}

// This ledger stays on the simulation side of the save. Only observation
// below writes to the separate, player-facing file on RivalView.
export type EnemyCompany={
  color:number;home:number;members:(Life&{generation:number;served?:boolean})[]
  line:Officer[];captain?:Officer;lieutenant?:Officer;losses:number;joined:number
  battles:Engagement[];feud?:Feud;lastContact?:number
  assignment?:{id:number;town:number}
}
const id=({slot,serial}:Life)=>({slot,serial})
const same=(a:Life|undefined,b:Life)=>a?.serial===b.serial&&a.slot===b.slot
const onRoll=(c:EnemyCompany,u:Life)=>c.members.some(m=>same(m,u))
const names=[[],['Bryn','Gorm','Hilda','Kari'],['Torsten','Signe','Arne','Yrsa']]
const nextName=(c:EnemyCompany)=>c.color?names[c.color][c.line.length%4]:watchName(c.line.length)
const ready=(u:Infantry)=>u.hp>0&&!u.captive&&!u.recovering&&!u.duty&&!machine(u.kind)&&!TYPES[u.kind].major
const officer=(u:Infantry)=>ready(u)&&TYPES[u.kind].attack!=='heal'
const experience=(u:Infantry)=>u.merit+u.stands+u.rescues*2

// Prefer surviving comrades over new faces when filling a vacant post.
// The caller still decides who is free and how many troops can leave.
export function companyPriority(b:Basin,color:number){
  const order=new Map<number,number>()
  for(const c of b.journey?.enemyCompanies??[]){
    for(const m of c.members)order.set(m.serial,c.color===color?-1:1)
  }
  return (u:Infantry)=>order.get(u.serial)??0
}

function enlist(b:Basin,c:EnemyCompany,u:Infantry){
  if(!ready(u)||b.journey!.enemyCompanies!.some(other=>onRoll(other,u)))return
  c.members.push({...id(u),generation:Math.max(1,c.line.length)})
  c.joined++
}

function appoint(c:EnemyCompany,u:Infantry,name:string){
  if(same(c.captain,u))return
  c.captain={...id(u),name}
  c.line.push(c.captain)
  if(same(c.lieutenant,u))delete c.lieutenant
}

function dossier(v:RivalView,c:EnemyCompany){
  const files=v.companies??=[]
  let file=files.find(f=>f.color===c.color)
  if(!file){
    file={color:c.color,visible:[],veterans:0,losses:0,history:[]}
    files.push(file)
  }
  return file
}

function report(b:Basin,file:EnemySighting,event:Event,town:number){
  const e:EnemyReport={kind:'enemyCompany',event,town,color:file.color,name:file.captain?.name,
    previous:file.previous,victim:file.feud?.victim}
  file.history.push({...e,at:b.game.tick})
  if(file.history.length>14)file.history.splice(1,1)
  b.journey!.report(e)
}

// A tower, wild creature or unrelated soldier cannot give a rival credit.
// The death callback has already made the memorial entry at this point.
export function witnessKill(b:Basin,victim:Infantry,from:Vec){
  const j=b.journey!,v=j.conquest!.rival,source=from as Infantry
  if(!v||source.side!==1||b.units(1)[source.slot]!==source||!b.survey[0].live(source))return
  const c=j.enemyCompanies?.find(c=>onRoll(c,source))
  if(!c)return
  const m=j.legionFor(victim).view?.memorials?.findLast(m=>m.last===b.game.tick&&m.fallen.some(f=>f.captain&&same(f,victim)))
  const dead=m?.fallen.find(f=>same(f,victim))
  if(!m||!dead)return
  const f=dossier(v,c)
  c.feud=f.feud={victim:dead.name,life:victim.serial,town:m.town,color:m.color,at:b.game.tick}
  delete f.returned
  delete f.recognized
  f.veterans=0
  for(const member of c.members){
    const u=b.units(1)[member.slot]
    member.served=same(member,u)&&!!u.hp&&dist2(u,victim)<510**2
  }
  report(b,f,'slain',m.town)
}

export function battleRecord(b:Basin,c:EnemyCompany,town:number,won:boolean,seen:boolean){
  const name=c.line.at(-1)?.name
  if(!name)return
  c.battles.push({town,won,at:b.game.tick,name})
  if(c.battles.length>16)c.battles.shift()
  const f=b.journey!.conquest!.rival!.companies?.find(f=>f.color===c.color)
  if(seen&&f&&(f.visible.length||b.game.tick-(c.lastContact??-Infinity)<8*60))report(b,f,won?'won':'lost',town)
}

// The same soldiers can change jobs. A temporary patrol never changes
// their colours, and a later life in the same slot never inherits them.
function muster(b:Basin,v:RivalView,color:number,home:number,row:Infantry[],leader?:Infantry){
  const ledger=b.journey!.enemyCompanies??=[]
  let c=ledger.find(c=>c.color===color)
  if(!c){
    const available=row.filter(u=>ready(u)&&!ledger.some(t=>onRoll(t,u)))
    const head=leader??available.find(officer)
    if(!head||available.length<4||!available.includes(head))return
    c={color,home,members:[],line:[],losses:0,joined:0,battles:[]}
    ledger.push(c)
    appoint(c,head,color?nextName(c):watchName(v.initiative!.officer!.index))
    enlist(b,c,head)
  }
  for(const u of row)if(c.members.length<24)enlist(b,c,u)
  return row.some(u=>onRoll(c,u))?c:undefined
}

// The field company can march with an invasion or reinforce an alarm,
// but its same standard cannot lead two columns at once.
export function fieldCompany(b:Basin,v:RivalView,home:number,row:Infantry[]){
  const old=b.journey!.enemyCompanies?.find(c=>c.color===1)
  if(old?.assignment||home<0&&!old)return
  return muster(b,v,1,home,row)
}

function nominate(b:Basin,c:EnemyCompany){
  const roster=b.units(1)
  if(c.lieutenant&&same(c.lieutenant,roster[c.lieutenant.slot])&&officer(roster[c.lieutenant.slot]))return
  const choice=c.members.map(m=>roster[m.slot]).filter(u=>!same(c.captain,u)&&officer(u))
    .sort((a,z)=>experience(z)-experience(a)||a.slot-z.slot)[0]
  c.lieutenant=choice?{...id(choice),name:nextName(c)}:undefined
}

function succession(b:Basin,v:RivalView,c:EnemyCompany){
  const roster=b.units(1),a=v.initiative!,current=c.captain
  if(current&&onRoll(c,current))return
  if(current)delete c.captain
  if(!c.color){
    // An active rescue owns its field succession. Mirror its real choice.
    const serving=a.officer&&roster[a.officer.slot]
    if(serving&&same(a.officer,serving)&&officer(serving)&&a.watch?.[serving.slot]?.serial===serving.serial){
      if(!onRoll(c,serving)&&c.members.length<24)enlist(b,c,serving)
      if(onRoll(c,serving))appoint(c,serving,watchName(a.officer!.index))
    }
    if(!c.captain&&a.active.some(r=>r.side===1&&r.phase!=='return'))return
  }
  if(!c.captain){
    nominate(b,c)
    const heir=c.lieutenant
    if(!heir)return
    const u=roster[heir.slot]
    if(!c.color){
      if(a.watch?.[u.slot]?.serial!==u.serial)return
      a.officer={...id(u),index:(a.officer?.index??-1)+1}
    }
    appoint(c,u,heir.name)
  }
  if(!c.color&&v.siege?.stags&&v.siege.active){
    const origin=b.frontier!.towns[v.siege.active.town]
    const base=b.frontier!.towns.filter(t=>t.owner===1&&t!==origin&&!t.orcs&&!t.danger)
      .sort((p,q)=>dist2(origin,p)-dist2(origin,q))[0]
    if(!base)return
    for(const m of c.members){
      const post=a.watch?.[m.slot]
      if(post?.serial!==m.serial)continue
      post.town=base.id
      post.target={x:base.x,y:base.y}
      delete post.rear
      delete post.defend
    }
  }
}

function observe(b:Basin,v:RivalView,c:EnemyCompany){
  const roster=b.units(1),survey=b.survey[0],now=b.game.tick
  const seen=c.members.filter(m=>survey.live(roster[m.slot])&&ready(roster[m.slot]))
  let file=v.companies?.find(s=>s.color===c.color)
  if(!seen.length){
    if(file)file.visible=[]
    return
  }
  file??=dossier(v,c)
  file.visible=seen.map(m=>({...id(m),captain:same(c.captain,m)}))
  if(survey.known(b.frontier!.towns[c.home]))file.home=c.home
  if(c.lieutenant&&seen.some(m=>same(c.lieutenant,m)))file.lieutenant={...c.lieutenant}
  const known=c.captain&&same(file.captain,c.captain)
  if(c.captain&&seen.some(m=>same(c.captain,m))&&!known){
    file.previous=file.captain?.name
    file.captain={...c.captain}
    if(same(file.lieutenant,c.captain))delete file.lieutenant
    report(b,file,file.previous?'inherited':'sighted',file.home??-1)
  }
  // A return requires losing contact first. Watching a continuous
  // handoff must not count as a second encounter.
  const counter=v.siege?.occupation?.counter
  // Players can recognize a returning officer without first losing a
  // captain. Only a witnessed killing creates an actual feud.
  if(!v.trial&&known&&!file.feud&&file.visible.some(m=>m.captain)&&now-(c.lastContact??now)>30*60&&
    !file.history.some(e=>e.event==='recognized'&&e.name===file!.captain?.name)){
    report(b,file,'recognized',file.home??-1)
  }
  if(file.feud&&!file.returned&&now-(c.lastContact??now)>6*60&&file.visible.some(m=>m.captain)&&
    counter?.phase!=='muster'){
    file.returned=now
    report(b,file,'returned',file.feud.town)
  }
  if(file.returned){
    const known=file.recognized??=[]
    for(const m of seen)if(m.served&&!known.includes(m.serial))known.push(m.serial)
    file.veterans=known.length
  }
  if(file.visible.some(m=>m.captain))c.lastContact=now
}

function assignments(b:Basin,v:RivalView){
  const roster=b.units(1),a=v.initiative!,watch=a.watch??{},leader=a.officer&&roster[a.officer.slot]
  if(leader&&same(a.officer,leader)&&leader.hp){
    const row=Object.keys(watch).map(i=>roster[+i]).filter(u=>watch[u.slot].serial===u.serial)
    if(row.includes(leader))muster(b,v,0,watch[leader.slot].town,row,leader)
  }
  if(v.trial)return
  const invasion=b.journey!.conquest!.invasion
  // The first frontier patrol usually leaves well before the paid royal
  // muster. Let its actual survivors carry the same colours into that war.
  const patrol=b.teams[1].squads[0]
  const royal=invasion?.stage==='muster'
  if(royal||(invasion?.stage!=='march'&&invasion?.stage!=='battle'&&patrol&&!patrol.scout&&patrol.mission!=='return'&&patrol.captain===undefined&&
    patrol.ironConvoy===undefined&&patrol.convoy===undefined)){
    const ranks=roster.filter(u=>u.group===(royal?3:1)&&ready(u))
    const rally=(royal?b.teams[1].squads[2]:patrol)??ranks[0]
    const home=rally&&b.frontier!.towns.filter(t=>t.owner===1&&!t.orcs&&!b.journey!.unliving.occupied(t))
      .sort((p,q)=>dist2(p,rally)-dist2(q,rally))[0]
    if(home){
      const c=muster(b,v,1,home.id,ranks)
      if(c&&royal)c.assignment={town:invasion.town,id:invasion.since}
    }
  }
  for(const cart of v.convoys??[])if((cart.state==='moving'||cart.state==='contested')&&cart.group){
    const escort=b.journey!.enemyCompanies?.find(c=>c.color===2)
    if(escort?.assignment&&escort.assignment.id!==cart.id)continue
    const row=roster.filter(u=>u.group===cart.group&&ready(u))
    const c=muster(b,v,2,cart.from,row)
    if(c)c.assignment={town:cart.from,id:cart.id}
  }
}

export function advanceEnemyCompanies(b:Basin,v:RivalView){
  const j=b.journey!,now=b.game.tick
  if(!v.initiative||v.trial&&!v.siege?.stags&&!v.offensive?.trial&&!v.tide?.trial)return
  if(!j.enemyCompanies||now%60===0)assignments(b,v)
  for(const c of j.enemyCompanies??[]){
    const file=v.companies?.find(f=>f.color===c.color)
    c.members=c.members.filter(m=>{
      const u=b.units(1)[m.slot]
      if(same(m,u)&&(u.hp||b.game.heroes[1].slot===m.slot))return true
      if(file&&file.visible.some(r=>same(r,m))&&same(m,u)&&b.survey[0].live(u))file.losses++
      c.losses++
      return false
    })
    succession(b,v,c)
    nominate(b,c)
    if(c.feud&&![j.legion.view,j.sharedLegion()].some(l=>l?.memorials?.some(m=>m.fallen.some(f=>f.serial===c.feud!.life)))){
      delete c.feud
      if(file){delete file.feud;delete file.returned;delete file.recognized;file.veterans=0}
    }
    observe(b,v,c)
    const task=c.assignment
    if(!task)continue
    const invasion=j.conquest!.invasion,cart=v.convoys?.find(p=>p.id===task.id)
    if(c.color===1?invasion?.town!==task.town:!cart){delete c.assignment;continue}
    const result=c.color===1?invasion?.stage:cart?.state
    if(result==='repelled'||result==='captured'||result==='delivered'||result==='lost'||result==='withdraw'){
      const seen=b.survey[0].live(c.color===1?b.frontier!.towns[task.town]:cart!)
      battleRecord(b,c,task.town,c.color===1?result==='captured':result==='delivered',seen)
      delete c.assignment
    }
  }
}

// Replacements must reach their captain at the rally point. The rest
// of the counterattack march as support without joining the company.
export function musterAtFlag(b:Basin,group:number,head:Infantry,row:Infantry[]){
  const c=b.journey!.enemyCompanies?.find(c=>same(c.captain,head))
  if(!c||head.group!==group)return
  const companySize=12
  for(const u of row){
    if(c.members.length>=companySize)break
    if(u.group===group&&dist2(u,head)<230**2)enlist(b,c,u)
  }
}
