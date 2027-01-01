import type { RoadRecord } from '../game/roadRecord'
import type { InvasionReport } from '../game/rivalCampaign'
import type { ArmySupport } from '../game/bannerRules'

const routine=(e:RoadRecord)=>e.kind==='forage'||e.kind==='contract'||e.kind==='volunteer'||e.kind==='build'||e.kind==='horn'||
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

// Older saves include route notices in both the diary and the HUD queue.
// Keep training switches, resident apprenticeships and trade deliveries.
function currentNotice(e:{kind:string;step?:string;hireIssue?:string}){
  return e.kind!=='teacher'&&(e.kind!=='lesson'||e.step==='switched')&&e.hireIssue!=='teacher'
}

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
  private trips=new Set<string>()
  routine?:RoadRecord
  reset() {
    this.entries.length=0
    this.trips.clear()
    this.pending=[]
    this.round=-1
    this.remaining=this.last=this.tick=0
    this.interrupted=false
    this.routine=undefined
  }
  restore(snapshot:object){
    const {teachers:_,entries=[],...state}=snapshot as {teachers?:unknown;entries?:RoadRecord[]}
    Object.assign(this,state,{entries:entries.filter(currentNotice)})
    const active=this.pending[0]
    const peace=entries.some(e=>e.kind==='victory')
    this.pending=this.pending.filter(e=>currentNotice(e)&&e.kind!=='victory'&&!(peace&&e.kind==='siege'))
    if(active!==this.pending[0]){
      this.remaining=0
      this.interrupted=true
    }
    if(this.routine&&!currentNotice(this.routine))this.routine=undefined
  }
  // Preserve individual destinations in history while grouping nearby
  // enlistments from one town into a single line in the field.
  get levies(){
    const last=this.routine
    if(!last || !isLevy(last))return []
    return this.entries.filter(isLevy).filter(e=>e.town===last.town&&last.at-e.at<600)
  }
  update(round:number,tick:number,records:readonly RoadRecord[],blocked:boolean,campExposed?:boolean,invasion?:InvasionReport,support?:ArmySupport) {
    if(this.round!==round || tick<this.tick) {
      this.reset()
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
      // The victory banner takes the siege's place. Retain both records in
      // the journal, never replaying the siege orders after the war ends.
      if(event.kind==='victory'){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>e.kind!=='siege')
        if(active!==this.pending[0])this.remaining=0
        continue
      }
      // Direct refusals use the live status toast, including during a siege.
      // Preserve their journal entries without interrupting story notices.
      if(event.kind==='changed'&&event.issue)continue
      // A demand for compensation has a deadline. Keep the journal complete
      // but never ask for payment again after a settlement or declaration.
      if(event.kind==='reprisal'||event.kind==='robbery'){
        this.pending=this.pending.filter(e=>!((e.kind==='reprisal'||e.kind==='robbery')&&
          e.name===event.name&&e.town===event.town&&(e.kind==='robbery'||event.kind==='reprisal')))
        this.pending.unshift(event)
        this.remaining=0
        continue
      }
      if(event.kind==='request'&&event.state!=='accepted'){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>e.kind!=='request'||e.person!==event.person)
        if(active!==this.pending[0])this.remaining=0
        if(event.state==='paid')continue
      }
      if(event.kind==='lesson'){
        this.pending=this.pending.filter(e=>!(e.kind==='lesson'&&e.town===event.town))
        this.pending.unshift(event)
        this.remaining=0
        continue
      }
      if(event.kind==='specialist'||event.kind==='hire'&&!event.auto||event.kind==='changed'&&event.hireIssue){
        // Keep the receipt next to the action, even during a burst of town news.
        this.pending=this.pending.filter(e=>!(e.kind==='changed'&&e.hireIssue))
        this.pending.unshift(event)
        this.remaining=0
        continue
      }
      if(event.kind==='convoy'){
        if(event.state==='released'||event.state==='guard'||event.state==='ride')this.routine=event
        else{
          this.pending=this.pending.filter(e=>e.kind!=='convoy'||e.town!==event.town||e.cargo!==event.cargo)
          this.pending.unshift(event)
          this.remaining=0
        }
        continue
      }
      // A first defense can earn a flag award and resolve a raid in one
      // update. Keep both in history and show only the more specific result.
      if(event.kind==='defenseReward'){
        if(invasion?.town===event.town||records.some(e=>'town' in e&&e.town===event.town&&
          Math.abs(e.at-event.at)<360&&(e.kind==='defense'||e.kind==='front'&&e.state==='held')))continue
      }
      if(event.kind==='defense'||event.kind==='front'&&event.state==='held'){
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>!((e.kind==='defenseReward'||event.kind==='defense'&&
          (e.kind==='defense'||e.kind==='pledge'))&&e.town===event.town))
        if(active!==this.pending[0])this.remaining=0
        if(this.routine?.kind==='build'&&this.routine.town===event.town)this.routine=undefined
      }
      // Settled transactions have an itemized ticker. Keep the full receipt
      // in history, and reserve this channel for prompts and story details.
      if(event.kind==='gear'&&event.offered||event.kind==='forage'&&!event.full||event.kind==='market'||event.kind==='caravanTrade'||
          event.kind==='supplyCrew'&&(event.phase==='delivered'||event.phase==='loaded'&&event.paid>0)||
          event.kind==='farm'&&['pick','raise','feed','eggs','sell','meal'].includes(event.task))continue
      if(event.kind==='mountainRoad'){
        // A long visit can cover several legs. Keep every leg in history
        // and skip stale departure notices when the rider comes home.
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>e.kind!=='mountainRoad'||
          e.event==='arrived'&&!!e.name||e.event==='market'||e.event==='houses')
        if(active!==this.pending[0])this.remaining=0
      }
      if(event.kind==='reinforce'){
        const road=event.state==='blocked'||event.state==='patrol'||event.state==='clear'||event.patrol
        // Keep all the turns of a journey in the journal. A rider who
        // already reached you shouldn't still be announced as en route.
        const older=(e:RoadRecord)=>e.kind==='reinforce'&&e.town===event.town&&
          (road?e.state==='blocked'||e.state==='patrol':e.state==='march')
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>!older(e))
        if(active!==this.pending[0])this.remaining=0
        if(this.routine&&older(this.routine))this.routine=undefined
        if(event.state==='blocked'){
          this.pending.unshift(event)
          this.remaining=0
        }else if(road||event.state==='lost'){
          if(active&&older(active))this.pending.unshift(event)
          else this.pending.push(event)
        }else{
          // Show what each settlement contributes on its first arrival.
          // A camp replacement or mass call shouldn't bury every reward.
          const milestone=event.state==='march'?'army/march':'army/arrival/'+event.town
          const treatment=event.healed&&!this.trips.has('army/healed')
          const queued=this.pending.some(e=>e.kind==='reinforce'&&e.state===event.state)
          if(event.town<0||!treatment&&(queued||this.trips.has(milestone)))this.routine=event
          else{
            this.trips.add(milestone)
            if(treatment)this.trips.add('army/healed')
            this.pending.push(event)
          }
        }
        continue
      }
      if(event.kind==='settlement'){
        // The resident's account at the gate supersedes the same project's
        // construction news. It mustn't interrupt a warning or another reward.
        // An Archery Yard, a Storm Study and a Gate Watch all defend the
        // same town. Only collapse accounts from the same building.
        const same=(e:RoadRecord)=>e.kind==='settlement'&&e.town===event.town&&
          e.work===event.work&&e.gift===event.gift
        if(event.event==='home'&&event.gift){
          const active=this.pending[0]
          this.pending=this.pending.filter(e=>!(e.kind==='steward'&&e.event==='return'&&
            e.town===event.town&&e.gift===event.gift))
          if(active!==this.pending[0])this.remaining=0
        }
        const index=this.pending.findIndex(same)
        if(event.event!=='served'&&this.routine&&same(this.routine))this.routine=undefined
        if(event.event==='served'){
          if(index<0)this.routine=event
        }else if(index>=0){
          this.pending[index]=event
          if(index===0)this.remaining=0
        }else if(!event.gift&&(event.event==='started'||event.event==='lesson')&&
            this.pending.some(e=>e.kind==='settlement'&&(e.event==='started'||e.event==='lesson'))){
          // During a busy spell only one local proposal needs the central slot.
          this.routine=event
        }else this.pending.push(event)
        continue
      }
      if(event.kind==='territory'&&event.flag!=='ours'||event.kind==='moon'&&event.state==='fallen'){
        // Don't announce the benefits of a town after it fell during an alert.
        const active=this.pending[0]
        this.pending=this.pending.filter(e=>!(e.kind==='settlement'||e.kind==='defenseReward'||e.kind==='pledge')||e.town!==event.town)
        if(active!==this.pending[0])this.remaining=0
        if(this.routine?.kind==='settlement'&&this.routine.town===event.town)this.routine=undefined
      }
      if(event.kind==='memory'){
        if(['sent','delivered','lost'].includes(event.event)){
          // The first run tells the player what this town now does. Later
          // deliveries still reach the journal without taking over the HUD.
          if(event.event!=='sent'){
            const first=this.pending[0]
            this.pending=this.pending.filter(e=>e.kind!=='memory'||e.event!=='sent'||e.to!==event.to)
            if(first!==this.pending[0])this.remaining=0
          }
          if(this.trips.has(event.event))this.routine=event
          else {this.trips.add(event.event);this.pending.push(event)}
          continue
        }
        if(event.event==='return'||event.event==='independent'||event.event==='successor'){
          // The successor's words replace the recall receipt. A homecoming
          // folds progress from the trip into one story after any warnings.
          this.pending=this.pending.filter(e=>{
            if(e.kind==='memory'&&e.town===event.town)
              return event.event!=='return'&&!['successor','apprentice'].includes(e.event)
            return !(e.kind==='steward'&&e.town===event.town&&e.gift==='oath')
          })
          if(this.routine?.kind==='steward'&&this.routine.town===event.town)this.routine=undefined
        }
        this.pending.unshift(event)
        this.remaining=0
        continue
      }
      if(event.kind==='steward'){
        // Both clocks notice the rider coming home. Let the pupil speak
        // once, whichever message the worker sends first.
        if(event.event==='return'&&this.pending.some(e=>e.kind==='settlement'&&
          e.event==='home'&&e.town===event.town&&e.gift===event.gift))continue
        // A homecoming includes all work since departure. Don't play back
        // stale construction messages after it, even during a long siege.
        const priority=event.event==='return'||event.event==='appointed'||event.event==='recalled'
        if(priority){
          this.pending=this.pending.filter(e=>{
            if(e.kind==='settlement'&&event.event==='recalled'&&e.town===event.town&&e.gift===event.gift)
              return e.event!=='lesson'&&e.event!=='inherited'&&e.event!=='home'
            if(e.kind==='memory' && e.town===event.town && event.event==='recalled' && event.gift==='oath')
              return e.event!=='apprentice' && e.event!=='successor'
            return e.kind!=='steward'||e.town!==event.town
          })
          this.pending.unshift(event)
          this.remaining=0
        }else if(event.event==='built'&&event.stage===1){
          this.pending.unshift(event)
          this.remaining=0
        }else this.routine=event
        continue
      }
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
          if(event.kind==='founded')return !(e.kind==='envoy'||e.kind==='deed'||e.kind==='pledge')
          if(e.kind==='founded'&&active===e&&this.remaining>0&&event.at-e.at>=150)return false
          return e.kind!==event.kind
        })
        if(this.routine?.kind==='envoy')this.routine=undefined
        if(this.pending[0]!==active)this.remaining=0
      }
      if(event.kind==='defense'||event.kind==='defenseReward'||event.kind==='pledge'){
        // Resolve the flag as soon as the danger banner clears. Preserve
        // other receipts, especially an oath just sworn by the co-ruler.
        if(this.pending[0]?.kind==='founded')this.pending.splice(1,0,event)
        else {
          this.pending.unshift(event)
          this.remaining=0
        }
      }
      else if(event.kind==='firstRite'){
        // Explain the unlock before its first use even if both occur in one frame.
        const index=this.pending.findIndex(e=>e.kind==='crown')
        this.pending.splice(index+1,0,event)
        if(index<0)this.remaining=0
      }
      else if(event.kind==='crown'||event.kind==='promotion' && event.deeds){
        // Give an earned ability its own readable window, even during a burst of loot.
        this.pending.unshift(event)
        this.remaining=0
      }
      else if(routine(event))this.routine=event
      else if(this.pending[0]?.kind==='founded'&&(event.kind==='pursuit'||event.kind==='recovery')){
        // A reflexive horn press shouldn't cover the first recruit.
        this.pending.splice(1,0,event)
        if(this.remaining)this.remaining=Math.min(this.remaining,135)
      }
      else if(event.kind==='founded'||event.kind==='pursuit'||event.kind==='recovery'||event.kind==='pass'||
        event.kind==='territory'||event.kind==='moon'||event.kind==='front'||event.kind==='siege'){
        // Start the receipt with the ceremony. Resume any interrupted
        // reward afterwards, including gear earned on this very tick.
        this.pending.unshift(event)
        this.remaining=0
      }else this.pending.push(event)
    }
    // Standing orders can change while another alert covers the road.
    // Retire obsolete instructions even if a column simply went home.
    if(support){
      const stale=(e:RoadRecord)=>e.kind==='reinforce'&&(
        e.state==='march'&&!support.columns.some(c=>c.town===e.town)||
        (e.state==='blocked'||e.state==='patrol')&&!support.blocks.some(b=>b.town===e.town&&!!b.patrol===(e.state==='patrol')))
      while(this.pending[0]&&stale(this.pending[0])){
        this.pending.shift()
        this.remaining=0
      }
      if(this.routine&&stale(this.routine))this.routine=undefined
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
    const long=event.kind==='steward'||(event.kind==='reinforce'&&event.state==='blocked')||(event.kind==='promotion' && event.deeds) || ['escort','gear','founded','guards','duel','pledge','defense','failed','crown'].includes(event.kind)
    if(this.remaining<=0)this.remaining=(event.kind==='memory'||event.kind==='settlement')?480:(long||event.kind==='townGrowth'||event.kind==='mountainRoad')?360:235
    return event
  }
}
