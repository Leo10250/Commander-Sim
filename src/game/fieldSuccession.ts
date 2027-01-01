import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Dispatch } from './content'
import type { FieldDecision, Lieutenant } from './legion'
import { dist2, type Vec } from './model'

export type FieldLeadership={
  lieutenant?:Lieutenant
  handoff?:number
  predecessor?:string
  decision?:FieldDecision
  regroupUntil?:number
}

type Command=FieldLeadership & {
  slot:number;serial:number;name:string;point:Vec;sent:number;group:number
}

// The flag stays in the world. A squad has a short chance to recover it
// before the ordinary Legion rules allow other survivors to claim it.
export function takeCommand(b:Basin,d:Command,q:Dispatch,troops:Infantry[],town?:number,retiring=false){
  const legion=b.journey!.legion,v=legion.view,flag=v?.fallen,now=b.game.tick
  if(!v||!flag||v.carried||v.name!==d.name||d.predecessor||now-flag.at>=216)return 'lost'
  const officer=d.lieutenant
  const heir=troops.find(u=>u.slot===officer?.slot&&u.serial===officer.serial)
  if(!heir||!officer||heir.captive||heir.recovering||heir.duty||dist2(heir,flag)>400**2)return 'lost'
  if(d.handoff===undefined){
    d.handoff=now
    d.point={x:flag.x,y:flag.y}
    Object.assign(q,d.point,{mission:'guard',site:-1,post:-1,state:'march',changed:now})
    return 'rally'
  }
  if(now-d.handoff<138||dist2(heir,flag)>155**2)return 'waiting'
  const foes=b.units(1).filter(u=>u.hp&&dist2(heir,u)<370**2&&b.survey[0].live(u)).length
  const site=town===undefined?undefined:b.sites[b.frontier!.towns[town].site]
  const winning=site?.owner===0||site?.raising===0&&site.progress>.5
  const weak=troops.length<=Math.max(3,d.sent*.4)||foes>troops.length||heir.hp<TYPES[heir.kind].hp*.3
  const decision=retiring||weak&&!winning?'withdraw':!winning&&(heir.kind==='shield'||heir.kind==='armored')?'regroup':'press'
  if(!legion.inherit(heir,officer,decision,town))return 'lost'
  d.predecessor=d.name
  d.name=officer.name
  d.slot=q.captain=heir.slot
  d.serial=heir.serial
  d.point={x:heir.x,y:heir.y}
  d.decision=decision
  if(decision==='regroup')d.regroupUntil=now+120
  delete d.lieutenant
  delete d.handoff
  return heir
}
