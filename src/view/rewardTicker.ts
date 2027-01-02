import type { Frame, Side } from '../game/model'
import { discontinuity, rewardChanges, type RewardChange } from './rewardChanges'
import './rewardTicker.css'

type Row={source:string; entries:RewardChange[]; since:number}

// Merge a burst of losses, but never cancel a gain against a cost. A row has
// a fixed reading window even during a long battle so new events get a turn.
export class RewardTicker {
  private region=document.createElement('div')
  private rows:Row[]=[]
  private previous?:Frame
  private timer?:number
  private deferred=false
  constructor(root:HTMLElement) {
    this.region.id='reward-ticker'
    this.region.setAttribute('role','status')
    this.region.setAttribute('aria-live','polite')
    this.region.setAttribute('aria-atomic','true')
    // The pass hides the field HUD. This layer belongs to both playfields.
    root.after(this.region)
  }
  reset() {
    this.previous=undefined
    this.rows=[]
    this.deferred=false
    clearTimeout(this.timer)
    this.region.replaceChildren()
  }
  update(f:Frame,me:Side,defer=false) {
    const prev=this.previous
    if(prev===f)return
    if(!prev||discontinuity(prev,f)){
      this.reset()
      this.previous=f
      return
    }
    this.previous=f
    const changes=rewardChanges(prev,f,me)
    if(!changes.length&&this.deferred===defer)return
    this.deferred=defer
    const now=performance.now()
    for(const change of changes){
      const match=this.rows.findLast(r=>r.source===change.source&&(!r.since||now-r.since<1650))
      const same=match?.entries.find(e=>e.label===change.label&&e.amount*change.amount>0)
      if(same)same.amount+=change.amount
      else if(match&&match.entries.length<3)match.entries.push(change)
      else this.rows.push({source:change.source,entries:[change],since:0})
    }
    this.paint()
  }
  private paint() {
    clearTimeout(this.timer)
    // A receipt can cover the celebration or a skill choice on compact screens.
    // Count new awards now and give them their own reading time afterwards.
    if(this.deferred){
      this.region.replaceChildren()
      return
    }
    const now=performance.now()
    this.rows=this.rows.filter(row=>!row.since||now-row.since<3100)
    // A harvest or a purchase gets a place immediately, even while several
    // distant towns are trading. Never let passive updates fill both lines.
    const active=this.rows.filter(r=>r.entries.some(e=>!e.ambient)).slice(0,2)
    const passive=this.rows.find(r=>r.entries.every(e=>e.ambient))
    const visible=active.length<2&&passive?[...active,passive]:active
    const nodes=visible.map(row=>{
      const bar=document.createElement('div')
      if(!row.since){
        row.since=now
        bar.className='incoming'
      }
      bar.toggleAttribute('data-ambient',row.entries.every(e=>e.ambient))
      const loss=row.entries.some(e=>e.amount<0)
      bar.dataset.tone=!loss?'gain':row.entries.every(e=>e.amount<0)?'loss':'trade'
      const source=document.createElement('strong')
      source.textContent=row.source
      const items=document.createElement('span')
      for(const entry of row.entries){
        const item=document.createElement('span')
        item.textContent=entry.label
        if(entry.amount){
          const n=document.createElement('b')
          n.className=entry.amount>0?'gain':'loss'
          n.textContent=(entry.amount>0?'+':'−')+Math.abs(entry.amount)
          item.append(' ',n)
        }
        items.append(item)
      }
      bar.append(source,items)
      return bar
    })
    this.region.replaceChildren(...nodes)
    if(visible.length){
      const next=Math.min(...visible.map(r=>r.since))+3100
      this.timer=window.setTimeout(()=>this.paint(),Math.ceil(next-now))
    }
  }
}
