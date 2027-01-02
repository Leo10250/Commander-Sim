import type { Infantry } from './army'
import type { Basin } from './basin'
import { sendFieldOrder } from './fieldCommand'
import { independentCompanies } from './fieldRoles'
import { dist2, type Fighter, type Order, type Vec } from './model'

// Orders to a subset don't need a squad banner. Keep the order on that
// soldier (never the replacement who inherits the slot). The rest of the
// formation keeps following the commander's current order.
type Instruction={serial:number; order:Order; anchor:Vec; offset:Vec; leader:Fighter}
export type TacticalOrder={tactic:Order; slots:number[]; summons?:number[]; whole:boolean}
export class FieldTactics{
  private orders=new Map<Infantry,Instruction>()
  constructor(private b:Basin){}
  private mine(u:Infantry){return !this.b.game.partner || u.captain===this.b.game.seatId}
  get charging(){
    for(const u of this.orders.keys())if(this.mine(u)&&this.charges(u))return true
    return false
  }
  private instruction(u:Infantry){
    const p=this.orders.get(u)
    if(p&&p.serial===u.serial&&u.hp&&!u.group)return p
  }
  directive(u:Infantry){return this.instruction(u)?.order}
  charges(u:Infantry){return this.directive(u)==='charge'}
  holdAt(u:Infantry,p:Vec){
    this.orders.set(u,{serial:u.serial,order:'hold',leader:this.b.game.armyLeader(0,u),anchor:{x:p.x,y:p.y},offset:{x:0,y:0}})
  }
  forget(u:Infantry){this.orders.delete(u)}
  clear(){
    if(!this.b.game.partner)this.orders.clear()
    else for(const u of this.orders.keys())if(this.mine(u))this.orders.delete(u)
  }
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
    const armyLeader=this.b.game.armyLeader(0,u)
    const h=p.leader?.hp ? p.leader : armyLeader
    if(h===armyLeader && h.order==='follow'&&dist2(h,u)<165**2)return
    return {x:h.x+p.offset.x,y:h.y+p.offset.y}
  }

  issue({tactic,slots,summons,whole}:TacticalOrder){
    const b=this.b, g=b.game, h=g.heroes[0], army=b.journey!.banners!
    const picked=new Set(slots)
    if(whole)for(const order of independentCompanies(b.journey!.conquest?.rival))
      if(order&&b.teams[0].squads[order.group-1]?.ordered===order.ordered)
        for(const {slot,serial} of order.ranks){
          const u=b.units(0)[slot]
          if(u?.group===order.group&&u.serial===serial)picked.delete(slot)
        }
    const home=new Set(army.homeSlots)
    const dead=b.journey!.unliving
    const raised=dead.selected(summons)
    const troops=b.units(0).filter(u=>this.mine(u)&&picked.has(u.slot)&&(!home.has(u.slot)||g.partner&&!whole)&&u.hp&&!u.duty&&!u.captive&&!u.recovering)
    const result=sendFieldOrder(b,0,troops.map(u=>u.slot),
      {mission:'return',x:h.x,y:h.y,site:-1,post:-1})
    // Summons have no soldier slot. An empty whole-army selection may
    // still represent them, but a rejected selection of foreign slots cannot.
    if(result!==0&&!(result==='empty'&&(raised.length||
        whole&&!slots.length&&!summons&&!army.summonPost()&&dead.hasMobile)))return result
    if(whole){
      b.teams[0].pin=null
      g.commandArmy(h,tactic)
      army.lead()
      return 'tactic' as const
    }else{
      for(const m of raised)m.undead.command={order:tactic,post:tactic==='hold'?{x:h.x,y:h.y}:undefined}
      // Place a short line around the point where Hold was called. Give
      // each rank a distinct station so archers don't pile up on the hero.
      const width=Math.ceil(Math.sqrt(troops.length*1.6))
      for(const [i,u] of troops.entries()){
        army.callSelected(u)
        const row=Math.floor(i/width),cols=Math.min(width,troops.length-row*width)
        const offset={x:(i%width-(cols-1)/2)*26,y:(row-(Math.ceil(troops.length/width)-1)/2)*25}
        const anchor={x:h.x+offset.x,y:h.y+offset.y}
        b.constrain(anchor,0)
        this.orders.set(u,{serial:u.serial,order:tactic,anchor,offset,leader:h})
      }
    }
    army.refresh()
    return 'tactic' as const
  }
}
