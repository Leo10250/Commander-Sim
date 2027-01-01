import type { Basin } from './basin'
import type { Kind } from './content'
import type { Initiative, Response } from './initiativeTypes'
import type { IronConvoy } from './ironConvoy'
import { roadPoint } from './kingsRoad'
import { dist2, type Vec } from './model'
import type { RivalView } from './rivalEconomy'

export type Lesson='picket'|'escort'
export type Encounter={
  name:string; role:Kind; slot:number; serial:number
  raider:string; raiderSlot:number; raiderSerial:number
  town:number; to:number; crossing:Vec; wagon:number; at:number
  lesson?:Lesson; result:'seized'|'repelled'|'fell'; prior?:'first'|'second'; unseen?:boolean
}
export type Meeting=Omit<Encounter,'result'|'at'>&{seen:boolean}
const xy=({x,y}:Vec)=>({x,y})
const same=(a:{slot:number;serial:number},b:{slot:number;serial:number})=>a.slot===b.slot&&a.serial===b.serial
const sameRaider=(e:Meeting|Encounter,u:{slot:number;serial:number})=>e.raiderSlot===u.slot&&e.raiderSerial===u.serial

// Project the scene of a previous attack onto this shipment's actual road.
// A new route to the same town may no longer pass the familiar bend.
function locate(c:IronConvoy,p:Vec){
  const road=c.campLeg===undefined?c.path:c.path.slice(0,c.campLeg)
  let length=0,at=0,best=Infinity
  for(let i=1;i<road.length;i++){
    const a=road[i-1],b=road[i],x=b.x-a.x,y=b.y-a.y,d=Math.hypot(x,y)
    if(!d)continue
    const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(d*d)))
    const score=dist2(p,{x:a.x+x*t,y:a.y+y*t})
    if(score<best){best=score;at=length+d*t}
    length+=d
  }
  if(best>220**2)return
  const crossing=xy(roadPoint(road,at))
  const end=Math.min(length-320,at+970)
  const far=end>at+680?xy(roadPoint(road,end)):undefined
  const downstream=far&&dist2(far,crossing)>620**2?far:undefined
  let tail=0
  for(let i=road.length;i<c.path.length;i++)tail+=Math.sqrt(dist2(c.path[i-1],c.path[i]))
  return {crossing,downstream,remaining:length+tail-at,downstreamRemaining:length+tail-end}
}

function forecast(log:Encounter[]|undefined,c:IronConvoy,officer?:{slot:number;serial:number}){
  const last=log?.findLast(e=>e.town===c.from&&e.to===c.to&&e.wagon!==c.id&&(!officer||same(e,officer)))
  if(!log||!last||last.result==='fell')return
  const records=log.filter(e=>e.town===c.from&&e.to===c.to&&same(e,last)&&
    e.raiderSlot===last.raiderSlot&&e.raiderSerial===last.raiderSerial&&e.wagon!==c.id)
  const losses=records.filter(e=>e.result==='seized')
  const point=locate(c,last.crossing)
  if(!point)return
  const repeated=losses.filter(e=>dist2(e.crossing,last.crossing)<360**2).length>=2
  // A successful ambush elsewhere punishes a fixed picket. An escort stays
  // mobile, but gives up the opportunity to hit the raiders in advance.
  const lesson:Lesson=repeated?'picket':'escort'
  return {...point,name:last.name,raider:last.raider,losses:losses.length,lesson,last}
}

// The player predicts from sightings and confirmed outcomes, never from the
// rival's current roster, hidden destination or availability.
export function rematch(v:RivalView,c:IronConvoy){
  if(!c.known)return
  const raid=v.raid??v.raider??v.raidHistory,log=v.initiative?.rivalries
  // The other ruler's latest encounter cannot erase this officer's history.
  return forecast(raid?log?.filter(e=>sameRaider(e,raid)):log,c)
}

// No access to Noll's current choice. A watch that expects trouble can
// leave before the alarm if a squad and a viable garrison are available.
export function watchPlan(a:Initiative,c:IronConvoy){
  if(!a.officer||c.state!=='moving')return
  const plan=forecast(a.experience,c,a.officer)
  if(!plan||c.remaining<plan.remaining-120)return
  return plan
}

function remember(a:Initiative,entry:Encounter,known:boolean,unseen=false){
  const archive=(list:Encounter[],record:Encounter)=>{
    list.push(record)
    if(list.length>48)list.shift()
  }
  archive(a.experience??=[],entry)
  if(known)archive(a.rivalries??=[],unseen?{...entry,lesson:undefined,unseen:true}:entry)
}

// The rehearsal starts after two earlier raids. These are memories only.
// The third load, its guards and both captains still have to travel and fight.
export function seedRivalry(b:Basin,crossing:Vec){
  const v=b.journey!.conquest!.rival!,a=v.initiative!,officer=a.officer!
  const c=v.convoys![0],noll=v.raider!
  a.rematchTrial=true
  for(const wagon of [-2,-1]){
    remember(a,{slot:officer.slot,serial:officer.serial,name:'Rurik',role:b.units(1)[officer.slot].kind,
      raider:noll.name,raiderSlot:noll.slot,raiderSerial:noll.serial,town:c.from,to:c.to,
      crossing:xy(crossing),wagon,at:0,result:'seized',prior:wagon===-2?'first':'second'},true)
  }
  v.raidHistory={name:noll.name,kind:noll.kind,slot:noll.slot,serial:noll.serial,
    victories:2,assists:0,iron:c.iron*2,denied:0,losses:0}
}

function witnessed(b:Basin,r:Response){
  const u=b.units(1)[r.slot]
  return u.serial===r.serial&&b.survey[0].live(u)
}

// Only a confirmed seizure or contact with the actual raid counts. A
// passing scout, a cancelled order or an uneventful delivery teaches nothing.
export function rememberRoad(b:Basin,v:RivalView){
  const a=v.initiative
  if(!a||!v.convoys)return
  // Contacts belong to a detachment, but the opposing officer and their
  // lessons exist only once. Solo saves keep their original meeting field.
  const paired=!!b.game.partner
  let meeting=paired?v.raidMeeting:a.meeting
  function forget(){
    if(paired)delete v.raidMeeting
    else delete a!.meeting
  }
  const raid=v.raid
  const c=v.convoys.find(c=>c.id===(meeting?.wagon??raid?.wagon))
  if(!c){forget();return}
  const r=a.active.find(r=>r.side&&r.crisis==='convoy'&&r.wagon===c.id)
  const raider=c.raider&&(!paired||c.raider.owner===b.game.seatId)?c.raider:undefined
  // A repulse can buy time without saving the iron. If the same captain
  // regroups and takes this load, keep both encounters but only one loss.
  if(!meeting&&raider&&c.at===b.game.tick){
    const first=a.experience?.findLast(e=>e.wagon===c.id&&sameRaider(e,raider))
    if(first?.result==='repelled'){
      const known=a.rivalries?.some(e=>e.wagon===c.id&&same(e,first))
      remember(a,{...first,at:c.at,result:'seized',crossing:xy(c)},!!known,true)
      return
    }
  }
  if(!meeting&&r&&r.phase!=='return'&&raid?.wagon===c.id&&
     !a.experience?.some(e=>e.wagon===c.id&&sameRaider(e,raid))){
    const head=b.units(0)[raid.slot]
    const atWagon=dist2(head,c)<410**2,atWatch=dist2(head,r.point)<410**2
    if(head.hp&&head.serial===raid.serial&&head.group===raid.group&&
        (raider&&same(raider,raid)||(atWagon||atWatch)&&b.survey[1].live(head))){
      meeting={slot:r.slot,serial:r.serial,role:r.role,name:r.name,raider:raid.name,raiderSlot:raid.slot,
        raiderSerial:raid.serial,wagon:c.id,town:c.from,to:c.to,lesson:r.lesson,
        crossing:xy(atWagon?c:r.target),seen:r.seen!==undefined||witnessed(b,r)}
      if(paired)v.raidMeeting=meeting
      else a.meeting=meeting
    }
  }
  const m=meeting
  if(!m)return
  const leader=b.units(1)[m.slot]
  const here=r&&same(r,m)&&r.wagon===m.wagon
  const seen=here&&witnessed(b,r)
  if(seen)m.seen=true
  const fell=here&&r.phase!=='return'&&(leader.serial!==m.serial||!leader.hp)
  const taken=raider&&sameRaider(m,raider)
  const gone=!raid||raid.wagon!==m.wagon||!sameRaider(m,raid)
  if(!fell&&!taken&&!gone&&c.state!=='delivered'&&c.state!=='lost'&&c.state!=='captured')return
  forget()
  if(fell&&a.experience?.some(e=>e.wagon===c.id&&e.result==='fell'&&same(e,m)))return
  if(!fell&&!taken&&(c.state==='lost'||c.state==='captured'||!here&&c.state!=='delivered'))return
  const {seen:identified,...event}=m
  const known=identified||a.rivalries?.some(e=>same(m,e))
  remember(a,{...event,at:b.game.tick,crossing:taken?xy(c):m.crossing,
    result:fell?'fell':taken?'seized':'repelled'},!!(fell?seen:known),!identified)
}
