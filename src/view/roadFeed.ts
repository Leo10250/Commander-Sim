import type { RoadRecord } from '../game/roadRecord'
import type { InvasionReport } from '../game/rivalCampaign'

const routine=(e:RoadRecord)=>e.kind==='contract'||e.kind==='volunteer'||e.kind==='build'||e.kind==='horn'||
  e.kind==='muster'&&(e.state==='trained'||e.state==='arrived')||
  e.kind==='territory'&&!e.home ||
  e.kind==='levy'||(e.kind==='hire'&&e.auto)||(e.kind==='shipment'&&e.state==='delivered'&&!e.role)||
  (e.kind==='works'&&['started','supplied','resumed'].includes(e.state))||
  (e.kind==='shipment'&&e.state==='sent')||(e.kind==='envoy'&&e.state==='sent')

// Time is charged only while the announcement is readable. Replacing an
// order, losing a flag or seeing the next phase starts a fresh window.
export class Spotlight {
  private key=''
  private until=0
  private round=-1
  private tick=0
  private wasCovered=false
  update(round:number,tick:number,key:string,covered:boolean){
    if(this.round!==round||tick<this.tick||this.key!==key){
      this.round=round
      this.key=key
      this.until=tick+360
    }else if((covered||this.wasCovered)&&this.until>this.tick)this.until+=tick-this.tick
    this.wasCovered=covered
    this.tick=tick
    return !!key&&this.until>tick
  }
}
export const isLevy=(e:RoadRecord):e is Extract<RoadRecord,{kind:'levy'|'hire'}> =>
  e.kind==='levy'||(e.kind==='hire'&&!!e.auto)

// A worker frame is a sliding window, not the history. Keep notices for the
// whole adventure, including when a menu, a warning or a later event intervenes.
export class RoadFeed {
  readonly entries:RoadRecord[]=[]
  private pending:RoadRecord[]=[]
  private round=-1
  private tick=0
  private remaining=0
  private last=0
  private interrupted=false
  private teachers=new Set<number>()
  routine?:RoadRecord
  // Preserve individual destinations in history while grouping nearby
  // enlistments from one town into a single line in the field.
  get levies(){
    const last=this.routine
    if(!last || !isLevy(last))return []
    return this.entries.filter(isLevy).filter(e=>e.town===last.town&&last.at-e.at<600)
  }
  update(round:number,tick:number,records:readonly RoadRecord[],blocked:boolean,campExposed?:boolean,invasion?:InvasionReport) {
    if(this.round!==round || tick<this.tick) {
      this.entries.length=0
      this.teachers.clear()
      this.pending=[]
      this.remaining=this.last=0
      this.routine=undefined
      this.round=round
    }
    const elapsed=tick-this.tick
    this.tick=tick
    if(!blocked && !this.interrupted && this.pending.length){
      this.remaining-=elapsed
      if(this.remaining<=0)this.pending.shift()
    }
    // Even a warning on the last frame should leave time to reread the reward.
    if(this.interrupted && !blocked && this.remaining>0)this.remaining=Math.max(135,this.remaining)
    this.interrupted=blocked
    for(const event of records){
      if(event.id<=this.last)continue
      this.last=event.id
      this.entries.push(event)
      // The warning is live in the HUD and expires when the siege starts.
      if(event.kind==='moon'&&event.state==='warning')continue
      if(event.kind==='front'&&event.state==='incoming')continue
      // The live battle banner announces the outcome. Preserve the
      // detailed report in the journal without playing a second toast.
      if(invasion&&'town' in event&&event.town===invasion.town&&
        ((event.kind==='front'&&event.foe==='rival'&&invasion.stage==='repelled')||
         (event.kind==='territory'&&event.flag==='rival'&&invasion.stage==='captured')))continue
      if(event.kind==='siege'||event.kind==='front'||event.kind==='territory'||event.kind==='moon'){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>event.kind==='siege'?e.kind!=='siege':
          !((e.kind==='front'||e.kind==='territory'||e.kind==='moon')&&e.town===event.town))
        if(active!==this.pending[0])this.remaining=0
      }
      if(event.kind==='citadel'&&['boarded','left','patrol','recalled','fallen'].includes(event.state)){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>e.kind!=='citadel'||!['boarded','left','patrol','recalled'].includes(e.state))
        if(this.pending[0]!==active)this.remaining=0
      }
      // When a mark is struck immediately, show the result while it is
      // still on screen. All stages remain in the journal.
      if(event.kind==='pursuit'||event.kind==='founded'||event.kind==='recovery'||event.kind==='envoy'){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>{
          if(event.kind==='envoy')return e.kind!=='envoy'||e.state==='recalled'
          if(event.kind==='founded')return !(e.kind==='envoy'||e.kind==='deed'||e.kind==='pledge'||e.kind==='lesson'&&e.step==='offered')
          if(e.kind==='founded'&&active===e&&this.remaining>0&&event.at-e.at>=150)return false
          return e.kind!==event.kind
        })
        if(this.routine?.kind==='envoy')this.routine=undefined
        if(this.pending[0]!==active)this.remaining=0
      }
      if(event.kind==='teacher' && event.wagon!==undefined)this.teachers.add(event.wagon)
      // Keep every step in history. The field only needs the current
      // order when a wagon is sent on immediately after agreeing to guide.
      if((event.kind==='teacher'||event.kind==='lesson') && event.wagon!==undefined){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>!((e.kind==='teacher'||e.kind==='lesson'&&
          ['offered','ambushed','held','diverted'].includes(e.step)) && e.wagon===event.wagon))
        if(this.pending[0]!==active)this.remaining=0
      }
      const ambient=event.kind==='lesson'&&event.step!=='offered'&&
        (event.wagon===undefined||!this.teachers.has(event.wagon))
      if(routine(event)||ambient)this.routine=event
      else if(this.pending[0]?.kind==='founded'&&(event.kind==='pursuit'||event.kind==='recovery')){
        // A reflexive horn press shouldn't cover the first recruit.
        this.pending.splice(1,0,event)
        if(this.remaining)this.remaining=Math.min(this.remaining,135)
      }
      else if(event.kind==='founded'||event.kind==='pursuit'||event.kind==='recovery'||
        event.kind==='territory'||event.kind==='moon'||event.kind==='front'||event.kind==='siege'){
        // Start the receipt with the ceremony. Resume any interrupted
        // reward afterwards, including gear earned on this very tick.
        this.pending.unshift(event)
        this.remaining=0
      }else this.pending.push(event)
    }
    // Siege tactics expire on loss of sight or a change in the shield.
    // Keep the observation in history and let the next reward through.
    const head=this.pending[0]
    if(head?.kind==='siege' && head.state!=='sighted' && campExposed!==(head.state==='breached')){
      this.pending.shift()
      this.remaining=0
    }
    const event=this.pending[0]
    if(!event || blocked)return
    if(this.remaining<=0)this.remaining=['escort','gear','founded','guards','duel','pledge','defense','failed','crown'].includes(event.kind)?360:235
    return event
  }
}
