import type { CaptainRaid } from '../game/captainRaid'
import type { Response } from '../game/initiativeTypes'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { postName } from './reinforcementText'
import { danger } from './guidance'
import { say } from './insight'

type Captain = Response | CaptainRaid
type Cutaway = { at:number; until?:number; witnessed?:boolean; status?:{at:number; text:string} }
type Shot = { captain:Captain; window:Cutaway; priority:number; rival?:ReturnType<typeof sighting> }
const duration=5*60

// The camera always follows one of our own real squads. A rival's orders,
// actual position and current headcount aren't part of the scout report.
function sighting(f:Frame,c:Captain,active:Response[]){
  const rival=active.find(r=>r.side===1 && r.seen!==undefined && r.lastSeen &&
    dist2(c.point,r.lastSeen)<520**2 &&
    (c.wagon===undefined || c.wagon===r.wagon))
  if(rival)return rivalSighting(f,rival)
}

export function rivalSighting(f:Frame,rival:Response){
  if(!rival.side||!rival.lastSeen||rival.seen===undefined)return
  const age=Math.max(0,f.tick-rival.seen)
  const body=f.armies[1][rival.slot]
  if(!rival.missing && age<60 && body?.hp && visibility(f,0,body)===2)
    return {label:say(rival.name+' sighted','发现敌将'+rival.name),slot:rival.slot,point:body}
  const seconds=Math.max(1,Math.floor(age/60))
  return {label:say(rival.name+' · seen '+seconds+'s ago',rival.name+' · '+seconds+'秒前目击'),point:rival.lastSeen}
}

function status(f:Frame,c:Captain) {
  const raid=!('crisis' in c)
  const action=raid?say('Raiding','劫车中'):
    c.crisis==='town'?say('Defend ','守卫')+postName(f,c.town):
    c.crisis==='convoy'?say('Escort','护送车队'):say('Clear road','肃清道路')
  // The convoy's full escort count can include unseen reinforcements.
  // Town reports already count only the opposition seen by our scouts.
  const foes=raid?f.armies[1].filter(u=>u.hp && dist2(u,c.point)<420**2 && visibility(f,0,u)===2).length:c.foes
  return foes?action+' · '+say(foes+(foes===1?' enemy':' enemies'),foes+' 名敌军'):action
}

// One short window per contact. Delay ordinary reports during personal
// combat, but never replay a stale encounter or oscillate between captains.
export class InitiativeFront {
  private round=-1
  private tick=-1
  private windows=new Map<string,Cutaway>()
  private current?:Cutaway

  dismiss(){
    if(this.current)this.current.until=0
  }

  update(f:Frame,raid:CaptainRaid|undefined,blocked:boolean){
    const {tick,round}=f
    const state=f.basin?.journey?.conquest?.rival?.initiative
    if(round!==this.round||tick<this.tick||!state){
      this.windows.clear()
      this.current=undefined
    }
    this.round=round
    this.tick=tick
    if(!state||f.outcome!==null)return
    const candidates:Shot[]=[]
    const active=new Set<string>()
    for(const c of raid?[...state.active,raid]:state.active){
      if(('side' in c && c.side!==0)||c.phase!=='battle')continue
      const q=f.basin!.teams[0].squads[c.group-1]
      if(q?.captain!==c.slot || q.ordered!==c.ordered || !f.armies[0][c.slot]?.hp)continue
      const key=[c.group,c.ordered,c.serial,c.wagon].join('/')
      active.add(key)
      let window=this.windows.get(key)
      if(!window){
        window={at:'contact' in c ? c.contact??tick : tick}
        this.windows.set(key,window)
      }
      // Relief can reach a convoy long after the original ambush. Its
      // first witnessed arrival is a new contact, unless explicitly closed.
      const rival=sighting(f,c,state.active)
      if(!window.witnessed && rival?.slot!==undefined){
        window.witnessed=true
        if(window.until!==0 && (window.until===undefined || tick>=window.until)){
          window.at=tick
          window.until=undefined
        }
      }
      if(blocked || dist2(f.heroes[0],c.point)<470**2)continue
      if(window.until===undefined ? tick-window.at>2*duration : tick>=window.until)continue
      const priority=('crisis' in c && c.crisis==='town'?2:0)+(c.warned?1:0)
      candidates.push({captain:c,window,priority,rival})
    }
    for(const key of this.windows.keys())if(!active.has(key))this.windows.delete(key)
    if(!candidates.length)return
    const busy=danger(f,0)||f.armies[1].some(u=>u.hp && dist2(f.heroes[0],u)<128**2)
    const shot=candidates.filter(s=>!busy||s.priority||s.window===this.current)
      .sort((a,b)=>b.priority-a.priority||Number(b.window===this.current)-Number(a.window===this.current)||
        a.window.at-b.window.at)[0]
    if(!shot)return
    const {captain,window}=shot
    if(this.current?.until && this.current!==window)this.current.until=tick
    this.current=window
    window.until??=tick+duration
    // Keep the caption readable as soldiers cross the edge of sight.
    if(!window.status||tick-window.status.at>=30)window.status={at:tick,text:status(f,captain)}
    return {captain,action:window.status.text,sighting:shot.rival?.label??'',rivalSlot:shot.rival?.slot}
  }
}
