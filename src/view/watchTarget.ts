import type { MilitaryCompany } from '../game/companies'
import { machine } from '../game/content'
import { rankName } from '../game/memorial'
import { type Frame, type Vec } from '../game/model'
import { say,t } from '../i18n'
import { battleResult,siegeView,type BattleResult } from './initiativeFront'
import { postName } from './reinforcementText'
import { occupationView } from './occupationText'
import { wingStatus,reliefStatus } from './offensiveText'
import { supportOrder } from './tideBook'

type Life={slot:number;serial:number;name:string}
const point=({x,y}:Vec)=>({x,y})
const companies=(f:Frame)=>f.basin?.journey?.standard?.companies??[]

// In separate kingdoms a shared blue army array must not reveal another
// ruler's people through the spectator camera, even during a truce.
export function watchable(f:Frame,slot:number){
  const j=f.basin?.journey
  if(j?.realms&&!j.company?.includes(slot))return false
  const u=f.armies[0][slot]
  return !!(u?.hp&&u.kind&&!machine(u.kind)&&f.friendlyLives?.[slot])
}

function deployments(f:Frame){
  const rival=f.basin?.journey?.conquest?.rival
  const officers=[...(rival?.initiative?.active??[]).filter(a=>a.side===0)]
  return [...officers,...(rival?.raid?[rival.raid]:[]),...(rival?.siege?.active?[rival.siege.active]:[])]
}

function soldier(f:Frame,slot:number){
  const serial=f.friendlyLives?.[slot]
  if(!serial||!watchable(f,slot))return
  const j=f.basin!.journey!,v=j.standard
  const member=companies(f).find(c=>c.members.some(r=>r.slot===slot&&r.serial===serial))
  const name=[member?.captain,v?.lieutenant,...deployments(f)].find(a=>a?.slot===slot&&a.serial===serial)?.name??
    (v?.captain===slot?v.name:undefined)??f.basin!.frontier?.fellowship?.find(c=>c.index===slot)?.name??
    member?.members.find(r=>r.slot===slot)?.name??rankName(serial)
  return {slot,serial,name}
}

// One subject can move between the small camera and the main view. Only a
// company follows a new leader. A person's slot can belong to someone else.
export class WatchTarget {
  private assignment?:ReturnType<typeof deployments>[number]
  private lastLeader?:Life
  private changed=-Infinity
  readonly round:number
  point:Vec
  leader?:Life
  company?:MilitaryCompany
  person?:Life
  result?:BattleResult
  heir?:Life
  slot?:number
  group=0
  partner=false
  action=''
  detail=''
  transfer=''
  dispatch=''
  canFollowRelief=false
  followRelief=false
  private recruit?:Life
  left=0
  sent=0
  previous?:string
  progress?:number

  private constructor(f:Frame,p:Vec,company?:MilitaryCompany,person?:Life){
    this.round=f.round
    this.point=point(p)
    this.company=company
    this.person=person
    this.update(f)
  }
  static unit(f:Frame,slot:number){
    const life=soldier(f,slot)
    if(!life)return
    const c=companies(f).find(c=>c.members.some(m=>m.slot===slot&&m.serial===life.serial))
    return new WatchTarget(f,f.armies[0][slot],c,life)
  }
  static standard(f:Frame,color:number){
    const c=companies(f).find(c=>c.color===color)
    if(!c)return
    if(c.captain&&f.basin?.journey?.realms&&!f.basin.journey.company?.includes(c.captain.slot))return
    const p=c.fallen??(c.captain&&f.armies[0][c.captain.slot])
    if(p)return new WatchTarget(f,p,c)
  }
  static squad(f:Frame,group:number){
    const q=f.basin?.teams[0].squads[group-1]
    if(!q)return
    const officer=deployments(f).find(d=>d.group===group&&d.ordered===q.ordered)
    const c=companies(f).find(c=>(c.captain&&c.captain.slot===q.captain)||
      (c.primary&&officer&&'handoff' in officer&&officer.handoff!==undefined))
    if(c)return this.standard(f,c.color)
    const mine=f.basin?.journey?.company
    const slot=q.captain??f.armies[0].findIndex((u,i)=>u.group===group&&(!mine||mine.includes(i))&&watchable(f,i))
    return this.unit(f,slot)
  }
  static aftermath(f:Frame,r:BattleResult){
    const life={slot:r.slot,serial:r.serial,name:r.name}
    const w=(r.color!==undefined?this.standard(f,r.color):undefined)??new WatchTarget(f,r.point,undefined,life)
    w.result=r
    return w
  }
  static options(f:Frame){
    const list:WatchTarget[]=[]
    const add=(x?:WatchTarget)=>{
      if(x&&!list.some(a=>a.slot!==undefined&&a.slot===x.slot||a.company&&a.company===x.company))list.push(x)
    }
    f.basin?.teams[0].squads.forEach((q,i)=>{if(q)add(this.squad(f,i+1))})
    for(const c of companies(f))if(c.members.length)add(this.standard(f,c.color))
    for(const u of f.basin?.frontier?.fellowship??[])add(this.unit(f,u.index))
    const bearer=f.basin?.journey?.standard?.captain
    if(bearer!==undefined&&bearer>=0)add(this.unit(f,bearer))
    const j=f.basin?.journey
    if(!list.length)add(this.unit(f,f.armies[0].findIndex((_,i)=>i!==f.heroes[0].slot&&
      (!j?.company||j.company.includes(i))&&watchable(f,i))))
    if(j?.partnerCompany&&!j.realms&&!list.some(w=>w.partner)){
      const ally=j.partnerCompany.find(i=>watchable(f,i))
      if(ally!==undefined)add(this.unit(f,ally))
    }
    return list
  }
  get name(){return this.recruit?.name??this.person?.name??this.leader?.name??this.lastLeader?.name??this.company?.lineage.at(-1)?.name??''}
  get fallen(){return this.slot===undefined}
  get color(){return this.company?.color}
  update(f:Frame){
    const color=this.color
    const c=this.company=companies(f).find(c=>c.color===color)
    const leader=this.leader=c?.captain
    const who=this.person??leader
    const body=who&&f.friendlyLives?.[who.slot]===who.serial&&watchable(f,who.slot)?f.armies[0][who.slot]:undefined
    if(body?.hp)this.partner=!!f.basin?.journey?.partnerCompany?.includes(who!.slot)
    this.slot=body?.hp?who!.slot:undefined
    if(body?.hp)this.point=point(body)
    else if(!this.person&&c?.fallen)this.point=point(c.fallen)
    this.group=body?.hp&&!this.partner?body.group??0:0
    if(leader){
      if(this.lastLeader&&leader.serial!==this.lastLeader.serial){
        this.previous=this.lastLeader.name
        this.changed=f.tick
      }
      this.lastLeader=leader
    }
    const task=deployments(f).find(d=>this.person?d.serial===this.person.serial&&d.slot===this.person.slot:
      (d.slot===leader?.slot&&d.serial===leader.serial)||(c?.primary&&'handoff' in d&&d.handoff!==undefined))
    // A viewer can enter while the standard is already on the ground.
    if(!this.lastLeader&&!leader&&task&&'handoff' in task&&task.handoff!==undefined)
      this.lastLeader={slot:task.slot,serial:task.serial,name:task.name}
    const last=this.assignment
    if(last&&(!task||task.ordered!==last.ordered||
      ('from' in last&&last.wagon!==undefined&&'from' in task&&last.wagon!==task.wagon))){
      this.result=battleResult(f,last)
    }
    this.assignment=task
    if((task&&task.phase!=='return'&&task.phase!=='watch')||(this.result&&f.tick-this.result.at>=8*60))this.result=undefined
    this.transfer=!this.person&&this.previous&&leader&&f.tick-this.changed<8*60?
      say(this.previous+' fell · '+leader.name+' took command',this.previous+' 阵亡 · '+leader.name+' 接掌军旗'):''
    this.progress=undefined
    this.dispatch=''
    this.recruit=undefined
    this.canFollowRelief=false
    this.heir=task&&'lieutenant' in task&&task.handoff!==undefined?task.lieutenant:undefined
    this.detail=''
    this.left=c?.members.length??0
    this.sent=c?.joined??0
    if(this.person&&this.fallen){
      this.action=say('Last position · '+this.name,this.name+' · 最后位置')
      this.detail=leader?say(leader.name+' leads the company',leader.name+' 正在率领战团'):
        this.heir?say(this.heir.name+' is rallying the line',this.heir.name+' 正在集结部队'):say('No longer in the field','已离开战场')
      return
    }
    const v=f.basin?.journey?.conquest?.rival,defense=v?.siege?.occupation,o=v?.offensive
    const tide=v?.tide
    if(!task&&tide&&tide.ended===undefined&&tide.supportColor===color&&tide.supportCount){
      this.action=supportOrder(f,tide)
      this.detail=tide.target===undefined?say('Enemy rally · ','敌军集结 · ')+postName(f,tide.base):
        say('Counterattack · ','反攻 · ')+postName(f,tide.target)
      this.left=tide.supportCount
      this.result=undefined
    }else if(!task&&o?.phase==='active'&&o.supportColor===color&&o.wing!=='overridden'&&o.wing!=='return'){
      this.action=wingStatus(f,o)
      this.detail=reliefStatus(f,o)
      this.left=o.supportCount
      this.result=undefined
    }else if(!task&&!this.result&&defense&&defense.color===color&&!defense.recalled&&
      (defense.ended===undefined||f.tick-defense.ended<12*60)&&
      (!this.person||defense.ranks.some(m=>m.slot===this.person!.slot&&m.serial===this.person!.serial))){
      const view=occupationView(f,defense)
      this.action=view.action
      this.detail=view.detail
      this.dispatch=view.news
      this.progress=view.progress
      this.sent=0
      // Follow a real volunteer on the road. Rejoin the flag when the
      // supplies arrive, without changing a personal or pinned order.
      const column=defense.relief
      const walker=!this.person&&!defense.delivered&&column?.ranks.find(m=>
        f.friendlyLives?.[m.slot]===m.serial&&f.armies[0][m.slot].hp&&f.armies[0][m.slot].group===column.group)
      this.canFollowRelief=!!walker
      if(!walker)this.followRelief=false
      else if(this.followRelief){
        this.recruit=soldier(f,walker.slot)
        this.slot=walker.slot
        this.group=column!.group
        this.point=point(f.armies[0][walker.slot])
        this.dispatch=say('Following supplies · Return to flag on arrival','跟随补给队 · 抵达后返回军旗')
      }
    }else if(task&&!this.result){
      this.group=task.group
      this.left=task.left
      this.sent=task.sent
      if('wait' in task){
        const view=siegeView(f,task)
        this.action=task.phase==='waiting'?say('Waiting for the signal','等待信号'):view.action
        this.detail=view.detail
        if(task.phase==='capture'&&view.focus)this.progress=task.progress
      }else if('crisis' in task){
        this.action=task.phase==='return'?say('Returning home','正在回城'):task.crisis==='town'?
          say('Defend ','守卫')+postName(f,task.town):task.crisis==='road'?say('Clear the road','肃清道路'):say('Escort','护送车队')
      }else this.action=task.phase==='return'?say('Returning','归队'):task.phase==='battle'?say('Ambush','伏击中'):say('On patrol','巡逻中')
    }else if(this.result){
      this.action=this.result.action
      this.detail=this.result.detail
      this.left=this.result.left
      this.sent=this.result.sent
    }else this.action=body?.hp&&body.kind?t(body.kind):say('Standard down','军旗倒下')
    if(!this.person&&this.fallen){
      this.action=say(this.name+' fell',this.name+' 阵亡')
      this.detail=this.heir?say(this.heir.name+' is rallying the line',this.heir.name+' 正在集结部队'):
        c?.members.length?say('The standard is down','军旗倒下'):say('No survivors','无人生还')
    }
  }
  strength(f:Frame){
    if(!this.sent)return ''
    const members=this.company?.members
    if(members?.length===this.left){
      const engines=members.filter(m=>{
        const role=f.armies[0][m.slot].kind
        return role&&machine(role)
      }).length
      if(engines){
        const n=this.left-engines
        return say(n+(n===1?' soldier':' soldiers')+' · '+engines+(engines===1?' engine':' engines'),
          n+' 名战士 · '+engines+' 台器械')
      }
    }
    return say(this.left+' / '+this.sent+' units','剩余 '+this.left+' / '+this.sent)
  }
}
