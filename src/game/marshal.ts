import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Kind } from './content'
import { dist2, facing, type Vec } from './model'
import { ground } from './raids'
import type { InvasionReport } from './rivalCampaign'
import type { RivalView } from './rivalEconomy'

export type MarshalPlan='advance'|'brace'|'volley'|'flank'
export type MarshalTactic='charge'|'hold'|'bows'
export type MarshalMemory={
  town:number;at:number;plan:MarshalPlan;tactic:MarshalTactic
  result:'repelled'|'captured'|'withdraw';broken:boolean;lost:number;start:number
}
export type MarshalReport=
  | {kind:'marshalMarch';town:number;plan:MarshalPlan;previous?:MarshalMemory}
  | {kind:'marshalBreak';town:number}
  | {kind:'marshalResult';memory:MarshalMemory}

type Rider=Vec&{left:boolean;moving:boolean;fleeing:boolean}
type Line={at:number;nextVolley:number;anchor:Vec;forward:Vec;wing:Vec;rear:Vec}
export type Marshal={
  trial?:boolean;home?:number;rematch?:number
  base:Vec;bouts:number;history:MarshalMemory[];plan:MarshalPlan;broken:boolean
  rider?:Rider;leaving?:number;deployed?:boolean;line?:Line
  hits?:Record<MarshalTactic,number>&{since?:number}
}
const second=60
export const OBSERVE_SECONDS=10, MANEUVER_SECONDS=12
const xy=({x,y}:Vec)=>({x,y})
const fresh=(base:Vec):Marshal=>({base:xy(base),bouts:0,history:[],plan:'advance',broken:false})

export function stageMarshal(b:Basin,town:number,base:Vec){
  const v=b.journey!.conquest!.rival!
  v.marshal={...fresh(base),trial:true,home:town}
}

export function marshalPlan(last?:MarshalMemory):MarshalPlan{
  if(!last)return 'advance'
  return last.tactic==='charge'?'brace':last.tactic==='bows'?'flank':'volley'
}

// A report from the field, never a look at the player's roster or hotkeys.
// Count real blows against this expedition during the opening exchange.
// Orders given to a subset matter only when those soldiers reach the fight.
export function observeStrike(b:Basin,victim:Infantry,from:Vec){
  const war=b.journey?.conquest,m=war?.rival?.marshal,hits=m?.hits
  if(!hits||!war?.invasion||!('side' in from)||from.side!==0)return
  const now=b.game.tick
  if(hits.since!==undefined&&now-hits.since>=OBSERVE_SECONDS*second)return
  const h=b.game.heroes[0]
  let tactic:MarshalTactic
  if('formation' in from){
    const u=from as Infantry,spec=TYPES[u.kind]
    const order=b.journey!.banners?.tactics.directive(u)??(!u.group&&!u.guard?h.order:undefined)
    const town=b.frontier!.towns[war.invasion.town]
    if(order==='hold'||order==='charge')tactic=order
    else if(spec.attack==='arrow'||spec.attack==='shot'||spec.attack==='shell')tactic='bows'
    else tactic=dist2(victim,town)>540**2?'charge':'hold'
  }else if(from===h)tactic=h.weapon==='bow'?'bows':'charge'
  else return
  hits.since??=now
  hits[tactic]++
}

export function musterMarshal(b:Basin,v:RivalView,town:number,base:Vec){
  if(v.trial&&!v.marshal?.trial)return
  const m=v.marshal??=fresh(base),previous=m.history.at(-1)
  m.bouts++
  m.plan=marshalPlan(previous)
  m.broken=false
  m.hits={charge:0,bows:0,hold:0}
  m.base=xy(base)
  m.rider={...xy(base),left:b.frontier!.towns[town].x<base.x,moving:false,fleeing:false}
  delete m.rematch
  delete m.leaving
  delete m.deployed
  b.journey!.report({kind:'marshalMarch',town,plan:m.plan,previous})
}

// Refitting happens only on the muster ground. The same soldiers keep
// wounds and identities. No fresh cavalry, iron or free knight upgrades.
export function drillMarshal(b:Basin,m:Marshal,troops:Infantry[]){
  if(m.plan==='advance'||m.broken)return
  const ranks=troops.filter(u=>dist2(u,m.base)<315**2)
  const crew=ranks.filter(u=>['warrior','pike','shield','builder','archer'].includes(u.kind)
    &&!b.journey!.guilds.member(u))
  const fit=(kind:Kind,share:number)=>{
    let needed=Math.ceil(ranks.length*share)-ranks.filter(u=>u.kind===kind).length
    for(const u of crew){
      if(needed<=0)break
      if(u.kind===kind)continue
      b.train(u,kind)
      needed--
    }
  }
  if(m.plan==='brace')fit('pike',.32)
  if(m.plan==='volley')fit('archer',.42)
  if(m.plan==='flank')fit('shield',.26)
}

const offset=(p:Vec,d:Vec,ahead:number,across:number)=>({
  x:p.x+d.x*ahead-d.y*across,y:p.y+d.y*ahead+d.x*across
})

// Commit to the ground and to the first visible bow line. Moving that
// line after Vaska commits can strand a whole wing on the wrong flank.
function deploy(b:Basin,m:Marshal,at:Vec,target:Vec){
  const h=b.game.heroes[0]
  const nearby=b.units(0).filter(u=>u.hp&&!u.captive&&dist2(at,u)<425**2)
  const hero=h.hp&&dist2(h,at)<425**2?h:undefined
  // A lone scout passing the muster point shouldn't draw a full line
  // away from the road. A personal sortie is always a challenge.
  if(!hero&&nearby.length<4&&dist2(at,target)>425**2)return
  const lead=nearby.sort((a,c)=>dist2(at,a)-dist2(at,c))[0]??hero
  if(!lead)return
  const angle=facing(at,dist2(lead,at)<80**2?target:lead)
  const forward={x:Math.cos(angle),y:Math.sin(angle)}
  const rear=nearby.find(u=>TYPES[u.kind].attack==='arrow'||TYPES[u.kind].attack==='shot')??lead
  const across=forward.x*(rear.y-lead.y)-forward.y*(rear.x-lead.x)
  const wing=ground(b,offset(lead,forward,-60,across<0?-215:215))
  const anchor=ground(b,offset(lead,forward,m.plan==='brace'?-158:-136,0))
  m.line={at:b.game.tick,nextVolley:b.game.tick,forward,anchor,wing,rear:xy(rear)}
  m.deployed=true
}

// Ordinary combat, targeting, navigation and siege AI still drive the
// fighters. Only their opening stations change. The order has a short
// lifetime so waiting out a pike wall is a real option.
export function marshalStation(m:Marshal,u:Infantry,now:number){
  if(!u.group&&m.trial&&!u.duty&&!u.guard){
    const a=u.slot*2.4,r=65+u.slot%5*19
    return {x:m.base.x+Math.cos(a)*r,y:m.base.y+Math.sin(a)*r}
  }
  const line=m.line
  if(u.group!==3||!line)return
  const {forward,anchor,wing,rear}=line
  const spec=TYPES[u.kind],file=((u.slot*7)%13-6)*19
  const ranged=spec.reach>=100||spec.attack==='heal'
  if(m.plan==='flank'){
    if(!ranged&&(spec.job==='raid'||u.slot%2===0))
      return now-line.at<3*second?wing:rear
    return
  }
  const ahead=m.plan==='brace'?(ranged?-49:u.kind==='pike'?36:8):(ranged?-15:28)
  return offset(anchor,forward,ahead-u.slot%3*13,file)
}

function dropLine(m:Marshal){
  delete m.line
  m.deployed=false
}

export function advanceMarshal(b:Basin,m:Marshal,r:InvasionReport|undefined,at?:Vec){
  const rider=m.rider
  if(!rider)return
  const now=b.game.tick,h=b.game.heroes[0]
  const retreat=m.leaving!==undefined
  if(m.leaving!==undefined&&now-m.leaving>8*second){delete m.rider;return}
  const target=r&&b.frontier!.towns[r.town]
  if(!retreat&&r&&target&&at&&!m.broken){
    if(h.hp&&dist2(h,rider)<100**2||b.game.army.closest(0,rider,80)){
      m.broken=true
      dropLine(m)
      b.journey!.report({kind:'marshalBreak',town:r.town})
    }else if(r.stage!=='muster'&&m.plan!=='advance'&&m.deployed===undefined)deploy(b,m,at,target)
    if(m.line&&now-m.line.at>=MANEUVER_SECONDS*second)dropLine(m)
  }
  const fleeing=m.broken||retreat
  const angle=target&&at?facing(at,target):0
  const dest=fleeing||!target||!at||r?.stage==='muster'?m.base:
    offset(at,{x:Math.cos(angle),y:Math.sin(angle)},-Math.min(153,Math.sqrt(dist2(at,m.base))),0)
  const p=b.navigation.roam(rider,dest),dx=p.x-rider.x,dy=p.y-rider.y
  const d=Math.hypot(dx,dy),moving=d>12,k=moving?Math.min(1,(fleeing?24:17)/d):0
  const next=ground(b,{x:rider.x+dx*k,y:rider.y+dy*k})
  m.rider={...next,left:Math.abs(dx)>8?dx<0:rider.left,moving,fleeing}
  if(fleeing&&dist2(next,m.base)<24**2)delete m.rider
}

export function finishMarshal(b:Basin,m:Marshal,r:InvasionReport,result:MarshalMemory['result']){
  const hits=m.hits,at=b.game.tick
  if(!hits)return
  delete m.hits
  dropLine(m)
  m.leaving=at
  if(m.trial&&m.bouts<2&&result==='repelled')m.rematch=at+12*second
  // Unopposed occupations and disasters on the road teach her nothing.
  if(hits.since===undefined)return
  const tactic=hits.charge>=Math.max(hits.hold,hits.bows)?'charge':hits.bows>hits.hold?'bows':'hold'
  const memory:MarshalMemory={town:r.town,at,plan:m.plan,tactic,result,broken:m.broken,
    lost:Math.max(0,r.start-r.count),start:r.start}
  m.history.push(memory)
  b.journey!.report({kind:'marshalResult',memory})
}
