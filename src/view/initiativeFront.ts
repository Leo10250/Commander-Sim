import type { CaptainRaid } from '../game/captainRaid'
import type { SiegeSortie } from '../game/captainSiege'
import type { Response } from '../game/initiativeTypes'
import { t } from '../i18n'
import { dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { postName } from './reinforcementText'
import { danger } from './guidance'
import { say } from './insight'

type Captain = Response | CaptainRaid
type Mission = Captain | SiegeSortie
type Cutaway = { at:number; contact:number; last:Mission; until?:number; witnessed?:boolean; status?:{at:number; text:string} }
type Shot = { captain:Mission; window:Cutaway; priority:number; rival?:ReturnType<typeof sighting> }
const contactTime=18*60, turnTime=8*60, resultTime=5*60

export type BattleResult = {
  at:number; point:Vec; group:number; slot:number; serial:number; name:string
  left:number; sent:number; action:string; detail:string; color?:number
}

function assigned(f:Frame,c:Mission){
  const q=f.basin!.teams[0].squads[c.group-1]
  if(q?.captain!==c.slot||q.ordered!==c.ordered)return false
  if(!('crisis' in c)&&c.handoff!==undefined)return true
  return !!f.armies[0][c.slot]?.hp&&(!f.friendlyLives||f.friendlyLives[c.slot]===c.serial)
}

export function siegeCaptain(f:Frame,group?:number){
  const c=f.basin?.journey?.conquest?.rival?.siege?.active
  if(!c || f.outcome!==null || (group!==undefined && c.group!==group))return
  if(assigned(f,c))return c
}

// The town center keeps the framing steady when a bastion repeatedly
// leaves sight. Only report the fort's condition with a live witness.
export function siegeView(f:Frame,c:SiegeSortie){
  const v=f.basin!,town=v.frontier?.towns[c.town],name=postName(f,c.town)
  if(c.handoff!==undefined)return {action:say('Banner down','军旗倒下'),
    detail:say(c.lieutenant?.name+' is rallying the line',c.lieutenant?.name+' 正在集结部队')}
  if(c.regroupUntil!==undefined&&c.decision==='regroup')return {action:say('Shields together','举盾集结'),
    detail:say('Regrouping at the banner','正在军旗下重新集结')}
  if(c.phase==='retreat')return {action:say('Leaving ','撤离')+name,
    detail:c.defender?say(c.defender+' held the line',c.defender+' 守住了防线'):say('Falling back','撤退中')}
  const action=c.phase==='capture'?say('Taking ','占领')+name:
    c.phase==='breach'?say('Siege of ','围攻')+name:say('March to ','进军')+name
  const focus=c.phase!=='march' && town && visibility(f,0,town)?town:undefined
  const threat=c.foes?say(c.foes+(c.foes===1?' enemy':' enemies')+' in sight','发现 '+c.foes+' 名敌军'):''
  if(c.defender&&c.phase==='breach')
    return {action,focus,detail:say(c.defender+' spotted defending '+name,c.defender+' 现身守卫'+name)}
  if(c.phase==='capture' && focus && visibility(f,0,focus)===2){
    const progress=Math.min(99,Math.floor((c.progress??0)*100))
    return {action,focus,detail:say('Square · '+progress+'% held','广场 · 占领 '+progress+'%')}
  }
  if(c.phase==='breach' && town && town.site>=0){
    const post=v.buildings.filter(p=>p.site===town.site && p.owner===1 && !p.vacant && p.hp && p.hp<p.max && !p.down &&
      dist2(p,c.point)<380**2 && visibility(f,0,p)===2)
      .sort((a,b)=>dist2(a,c.point)-dist2(b,c.point))[0]
    if(post)return {action,focus,post,detail:t(post.kind)+' · '+Math.ceil(100*post.hp/post.max)+'%'}
  }
  return {action,focus,detail:threat}
}

// The camera always follows one of our own real squads. A rival's orders,
// actual position and current headcount aren't part of the scout report.
function sighting(f:Frame,c:Captain|SiegeSortie,active:Response[]){
  const rival=active.find(r=>r.side===1 && r.seen!==undefined && r.lastSeen &&
    dist2(c.point,r.lastSeen)<520**2 &&
    (!('wagon' in c) || c.wagon===undefined || c.wagon===r.wagon))
  if(rival)return rivalSighting(f,rival)
}

export function rivalSighting(f:Frame,rival:Response){
  if(!rival.side||!rival.lastSeen||rival.seen===undefined)return
  const age=Math.max(0,f.tick-rival.seen)
  const body=f.armies[1][rival.slot]
  if(!rival.missing && age<60 && body?.hp && visibility(f,0,body)===2){
    const lesson=rival.phase==='return'?undefined:rival.lesson
    const label=lesson==='picket'?rival.name+say(' · Bend patrol',' · 巡守旧弯道'):
      lesson==='escort'?rival.name+say(' · Wagon escort',' · 押运车队'):
      say(rival.name+' sighted','发现敌将'+rival.name)
    return {label,slot:rival.slot,point:body,lesson}
  }
  const seconds=Math.max(1,Math.floor(age/60))
  return {label:say(rival.name+' · seen '+seconds+'s ago',rival.name+' · '+seconds+'秒前目击'),point:rival.lastSeen}
}

function status(f:Frame,c:Captain) {
  const raid=!('crisis' in c)
  const action=raid?(c.bend==='downstream'?say('Downstream','下游'):c.bend==='crossing'?say('Old bend','旧弯道'):say('Raiding','劫车中')):
    c.crisis==='town'?say('Defend ','守卫')+postName(f,c.town):
    c.crisis==='convoy'?say('Escort','护送车队'):say('Clear road','肃清道路')
  // The convoy's full escort count can include unseen reinforcements.
  // Town reports already count only the opposition seen by our scouts.
  const foes=raid?f.armies[1].filter(u=>u.hp && dist2(u,c.point)<420**2 && visibility(f,0,u)===2).length:c.foes
  return foes?action+' · '+say(foes+(foes===1?' enemy':' enemies'),foes+' 名敌军'):action
}

// The squad disbands immediately when orders end. Resolve the *last*
// detachment against its own dispatch, never the next occupant of its slot.
// Sometimes a handoff and a capture arrive in the same simulation update.
export function battleResult(f:Frame,c:Mission):BattleResult|undefined{
  const j=f.basin?.journey,war=j?.conquest?.rival
  if(!war||'side' in c&&c.side)return
  const result=(at:number,action:string,left:number,name=c.name,previous?:string,color?:number):BattleResult|undefined=>{
    const officer=c.name===name?c:'lieutenant' in c&&c.lieutenant?.name===name?c.lieutenant:undefined
    if(!officer)return
    const remaining=left+'/'+c.sent
    const detail=(previous?previous+' → '+name+' · ':'')+say(remaining+' units','剩余 '+remaining)
    return {at,point:c.point,group:c.group,slot:officer.slot,serial:officer.serial,
      name,left,sent:c.sent,action,detail,color}
  }
  if('wait' in c){
    const e=war.siege?.last
    if(!e||e.at<c.ordered||e.town!==c.town||e.name!==c.name&&e.predecessor!==c.name)return
    const town=postName(f,c.town)
    const action=e.event==='taken'?say('Victory · ','攻占 · ')+town:
      e.event==='withdraw'?say('Withdrew from ','撤出')+town:
      e.event==='fallen'?say('Captain fell · ','队长阵亡 · ')+town:undefined
    if(action)return result(e.at,action,e.left,e.name,e.predecessor,e.company)
    return
  }
  if('crisis' in c){
    const e=war.initiative?.history.findLast(e=>!e.side&&e.at>=c.ordered&&e.name===c.name&&
      e.town===c.town&&e.crisis===c.crisis&&e.home===c.home)
    if(!e)return
    const town=postName(f,c.town)
    const action=e.event==='held'?(e.crisis==='road'?say('Road cleared · ','商道畅通 · '):say('Held · ','守住 · '))+town:
      e.event==='lost'?say('Lost · ','失守 · ')+town:
      e.event==='fallen'?say('Captain fell','队长阵亡'):
      e.event==='wounded'?say('Captain wounded','队长负伤'):
      e.event==='withdraw'?say('Withdrew','撤退'):undefined
    if(action)return result(e.at,action,e.left)
    return
  }
  // A standing raid can face many wagons with the same captain and order.
  const wagon=war.convoys?.find(w=>w.id===c.wagon)
  if(wagon?.state==='captured'&&wagon.raider){
    const r=wagon.raider
    if(r.serial===c.serial&&r.slot===c.slot||r.serial===c.lieutenant?.serial&&r.slot===c.lieutenant.slot){
      const color=j?.standard?.companies?.find(company=>company.primary)?.color
      return result(wagon.at,say('Wagon captured','夺取铁矿车'),r.left,r.name,r.name===c.name?c.predecessor:c.name,color)
    }
  }
  const e=j?.reports?.findLast(e=>e.kind==='captainRaid'&&e.at>=c.ordered&&e.town===c.from&&
    (e.name===c.name||e.predecessor===c.name))
  if(e?.kind!=='captainRaid')return
  const action=e.event==='withdraw'?say('Raiders withdrew','伏兵撤退'):
    e.event==='fallen'?say('Captain fell','队长阵亡'):
    e.event==='claimed'?say('Other kingdom took the wagon','另一王国已劫车'):
    e.event==='missed'?say('Wagon escaped','车队逃脱'):undefined
  if(action)return result(e.at,action,e.left,e.name,e.predecessor,e.company)
}

// One window per order and wagon. Let the first engagement play out,
// reopening only for a change in the battle, never another routine hit.
export class InitiativeFront {
  private round=-1
  private tick=-1
  private windows=new Map<string,Cutaway>()
  private current?:Cutaway
  private ending?:BattleResult
  get aftermath(){return this.ending}

  dismiss(){
    if(this.current)this.current.until=0
    this.ending=undefined
  }

  update(f:Frame,raid:CaptainRaid|undefined,blocked:boolean){
    const {tick,round}=f
    const war=f.basin?.journey?.conquest?.rival
    const state=war?.initiative,siege=war?.siege?.active
    if(round!==this.round||tick<this.tick||f.outcome!==null){
      this.windows.clear()
      this.current=undefined
      this.ending=undefined
    }
    this.round=round
    this.tick=tick
    if(f.outcome!==null||(!state&&!siege&&!raid&&!this.windows.size&&!this.ending))return
    const candidates:Shot[]=[]
    const active=new Set<string>()
    const responses=state?.active??[]
    const missions:Mission[]=[...responses]
    if(raid)missions.push(raid)
    if(siege)missions.push(siege)
    for(const c of missions){
      if('side' in c&&c.side||c.phase==='watch'||c.phase==='return'||c.phase==='waiting')continue
      const key=[c.group,c.ordered,'wagon' in c?c.wagon:undefined].join('/')
      active.add(key)
      // A casualty can be visible before the next command update. Keep the
      // order's window (including dismissal) until an heir or result arrives.
      if(!assigned(f,c))continue
      const rally=!('crisis' in c)&&c.handoff!==undefined
      const rival=sighting(f,c,responses)
      // A fight at the bend may precede the wagon itself. The patrol
      // must actually be spotted before it can start coverage.
      const intercepted=rival?.lesson&&dist2(c.point,rival.point)<320**2
      const contact='wait' in c ? c.phase==='capture'||c.phase==='breach'&&dist2(c.point,c.target)<350**2 :
        'crisis' in c ? c.phase==='battle'&&tick-(c.lastContact??tick)<3*60 :
        c.phase==='battle'||intercepted
      let window=this.windows.get(key)
      if(!window){
        if(!contact&&!rally)continue
        window={at:'contact' in c?c.contact??tick:tick,contact:tick,last:c}
        this.windows.set(key,window)
      }
      const last=window.last
      const turn=last.serial!==c.serial||rally&&!('handoff' in last&&last.handoff!==undefined)||
        c.phase==='capture'&&last.phase!=='capture'||c.phase==='retreat'&&last.phase!=='retreat'||
        c.warned&&!last.warned||rival?.slot!==undefined&&!window.witnessed||
        'remainingAtBend' in last&&last.remainingAtBend!==undefined&&!('remainingAtBend' in c&&c.remainingAtBend!==undefined)
      window.last=c
      if(rival?.slot!==undefined)window.witnessed=true
      if(turn&&window.until!==0){
        window.at=tick
        if(window.until!==undefined)window.until=Math.max(window.until,tick+turnTime)
        window.status=undefined
      }
      // Bridge brief gaps between the fighting and the decision. A patrol
      // that goes back to waiting at a bend should fade quietly.
      if(contact||rally||c.phase==='retreat')window.contact=tick
      else if(!window.until||tick-window.contact>90)continue
      if(blocked||dist2(f.heroes[0],c.point)<470**2)continue
      if(window.until===undefined?tick-window.at>10*60:tick>=window.until)continue
      const priority=rally||'predecessor' in c&&c.predecessor?4:
        ('crisis' in c&&c.crisis==='town'?2:'wait' in c?1:0)+(c.warned?1:0)
      candidates.push({captain:c,window,priority,rival})
    }
    if(blocked||this.ending&&(tick-this.ending.at>=resultTime||dist2(f.heroes[0],this.ending.point)<470**2))
      this.ending=undefined
    for(const [key,w] of this.windows){
      if(active.has(key))continue
      this.windows.delete(key)
      if(blocked||this.current!==w||!w.until||dist2(f.heroes[0],w.last.point)<470**2)continue
      const report=battleResult(f,w.last)
      if(report&&tick-report.at<resultTime)this.ending=report
    }
    if(!candidates.length)return
    const busy=danger(f,0)||f.armies[1].some(u=>u.hp&&dist2(f.heroes[0],u)<128**2)
    const shot=candidates.filter(s=>!busy||s.priority||s.window===this.current)
      .sort((a,b)=>b.priority-a.priority||Number(b.window===this.current)-Number(a.window===this.current)||
        a.window.at-b.window.at)[0]
    if(!shot)return
    this.ending=undefined
    const {captain,window}=shot
    if(this.current?.until&&this.current!==window)this.current.until=tick
    this.current=window
    window.until??=tick+contactTime
    if('wait' in captain){
      const view=siegeView(f,captain)
      return {captain,action:view.action,siege:view,sighting:captain.handoff!==undefined?view.detail:shot.rival?.label??view.detail,rivalSlot:shot.rival?.slot}
    }
    if(!('crisis' in captain)&&captain.handoff!==undefined)
      return {captain,action:say('Banner down','军旗倒下'),sighting:say('Rally to ','向副队长集结 · ')+captain.lieutenant?.name}
    // Keep the caption readable as soldiers cross the edge of sight.
    if(!window.status||tick-window.status.at>=30)window.status={at:tick,text:status(f,captain)}
    return {captain,action:window.status.text,sighting:shot.rival?.label??'',rivalSlot:shot.rival?.slot,lesson:shot.rival?.lesson}
  }
}
