import type { Infantry } from './army'
import type { Basin } from './basin'
import { sendFieldOrder } from './fieldCommand'
import { dist2, type Order, type Vec } from './model'

// Orders to a subset don't need a squad banner. Keep the order on that
// soldier (never the replacement who inherits the slot). The rest of the
// formation keeps following the commander's current order.
type Instruction={serial:number; order:Order; anchor:Vec; offset:Vec}
export type TacticalOrder={tactic:Order; slots:number[]; whole:boolean}
export class FieldTactics{
  private orders=new Map<Infantry,Instruction>()
  constructor(private b:Basin){}
  get charging(){
    for(const u of this.orders.keys())if(this.charges(u))return true
    return false
  }
  private instruction(u:Infantry){
    const p=this.orders.get(u)
    if(p&&p.serial===u.serial&&u.hp&&!u.group)return p
  }
  directive(u:Infantry){return this.instruction(u)?.order}
  charges(u:Infantry){return this.directive(u)==='charge'}
  holdAt(u:Infantry,p:Vec){
    this.orders.set(u,{serial:u.serial,order:'hold',anchor:{x:p.x,y:p.y},offset:{x:0,y:0}})
  }
  forget(u:Infantry){this.orders.delete(u)}
  clear(){this.orders.clear()}
  get view(){
    if(!this.orders.size)return
    const active:Record<number,Order>={}
    for(const u of this.orders.keys()){
      const p=this.instruction(u)
      if(p)active[u.slot]=p.order
    }
    return active
  }
  target(u:Infantry){
    const p=this.instruction(u)
    if(!p||p.order==='charge')return
    if(p.order==='hold')return p.anchor
    const h=this.b.game.heroes[0]
    if(h.order==='follow'&&dist2(h,u)<165**2)return
    return {x:h.x+p.offset.x,y:h.y+p.offset.y}
  }

  issue({tactic,slots,whole}:TacticalOrder){
    const b=this.b, g=b.game, h=g.heroes[0], army=b.journey!.banners!
    const picked=new Set(slots)
    const rival=b.journey!.conquest?.rival,raid=rival?.raid??rival?.stagedRaid
    if(whole)for(const order of [raid,...rival?.initiative?.active.filter(r=>!r.side)??[]])
      if(order&&b.teams[0].squads[order.group-1]?.ordered===order.ordered)
        for(const u of order.ranks)if(b.units(0)[u.slot].group===order.group)picked.delete(u.slot)
    const home=new Set(army.homeSlots)
    const troops=b.units(0).filter(u=>picked.has(u.slot)&&!home.has(u.slot)&&u.hp&&!u.duty&&!u.captive&&!u.recovering)
    const result=sendFieldOrder(b,0,troops.map(u=>u.slot),
      {mission:'return',x:h.x,y:h.y,site:-1,post:-1})
    if(result!==0)return result
    if(whole){
      b.teams[0].pin=null
      g.army.command(h,tactic,g.tick)
      army.lead()
      return 'tactic' as const
    }else{
      // Place a short line around the point where Hold was called. Give
      // each rank a distinct station so archers don't pile up on the hero.
      const width=Math.ceil(Math.sqrt(troops.length*1.6))
      for(const [i,u] of troops.entries()){
        const row=Math.floor(i/width),cols=Math.min(width,troops.length-row*width)
        const offset={x:(i%width-(cols-1)/2)*26,y:(row-(Math.ceil(troops.length/width)-1)/2)*25}
        const anchor={x:h.x+offset.x,y:h.y+offset.y}
        b.constrain(anchor,0)
        this.orders.set(u,{serial:u.serial,order:tactic,anchor,offset})
      }
    }
    army.refresh()
    return 'tactic' as const
  }
}
