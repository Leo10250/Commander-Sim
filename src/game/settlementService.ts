import type { Basin } from './basin'
import { machine, TYPES } from './content'
import type { FrontierTown } from './frontier'
import { dist2, foe, type Fighter, type Side, type Vec } from './model'
import type { Calling, LocalWork, Succession } from './settlementTypes'
import { healHero } from './vitals'
import { stock, type Good } from './wealth'

// Town clocks run once in the shared world. Use the current ruler's
// treasury, construction records and journal even when the host is idle.
export function asTownOwner(b:Basin,t:FrontierTown,work:()=>void){
  const owner=b.realms?.owner(t)
  if(owner===undefined)work()
  else b.game.asCaptain(owner,work)
}

export function healTownHeroes(b:Basin,amount:number,near:(h:Fighter)=>boolean,side:Side=0){
  const {heroes,partner}=b.game
  const aid=(h:Fighter)=>h.slot===-1&&near(h)?healHero(h,amount):0
  return aid(heroes[side])+(side===0&&partner&&!b.realms?aid(partner):0)
}

export function supplyLocal(b:Basin,t:FrontierTown,good:Good){
  const j=b.journey!,store=j.wealth.stores[t.id]
  if(stock(store,good)>=9)return 0
  store.stock[good]=stock(store,good)+1
  if(t.owner===0)j.opening!.construction.supplied(t.id,good,t.id)
  return 1
}

// A service belongs to the people living here. A new banner changes who
// receives aid, never who founded the institution or its past results.
export function serveTown(b:Basin,t:FrontierTown,p:LocalWork,deliveries:number,peace:number){
  if(p.done===undefined)return 0
  const now=b.game.tick,elapsed=now-(p.last??p.done)
  return provide(b,t,p,p.kind,elapsed,deliveries,peace,false)
}

// A pupil brings a second skill to the same site. Keep the two clocks
// separate, including the shipment count at the time of the handover.
export function serveLegacy(b:Basin,t:FrontierTown,site:Vec,line:Succession,deliveries:number){
  if(line.inherited===undefined)return 0
  return provide(b,t,site,line.heir.craft,b.game.tick-(line.last??line.inherited),deliveries,0,true)
}

function provide(b:Basin,t:FrontierTown,p:Vec,kind:Calling,elapsed:number,deliveries:number,peace:number,legacy:boolean){
  const g=b.game,j=b.journey!,s=t.owner
  if(kind==='watch'){
    if(s===-1 || !t.danger || elapsed<(legacy?12:6)*60)return 0
    const other=foe(s),enemy=g.heroes[other]
    const target=enemy.hp&&!enemy.back&&dist2(t,enemy)<355**2?enemy:
      g.army.closest(other,t,355)??b.creatures.find(m=>m.hp && dist2(m,t)<355**2 &&
        b.frontier!.horde?.destination(m)===t.id)
    return target&&b.fight.warn('volley',s,p,target,74,.8,32)?1:0
  }
  if(kind==='refuge'){
    if(s===-1 || elapsed<(legacy?12:6)*60)return 0
    let restored=healTownHeroes(b,18,h=>dist2(t,h)<320**2,s)
    g.army.nearby(t,320,u=>{
      if(!u.hp || u.captive || u.recovering || machine(u.kind) || s===0&&b.realms&&!b.realms.mine(u))return
      const amount=Math.min(12,Math.max(0,TYPES[u.kind].hp-u.hp))
      restored+=amount
      u.hp+=amount
    },s)
    if(restored)j.stand.emit('mend',t,p,p,s,46,18,265,0)
    return Math.round(restored)
  }
  if(t.danger)return 0
  if(kind==='harvest'&&!legacy){
    if(peace<60 || elapsed<120*60 || t.population>=18+t.rank*12)return 0
    t.population++
    return 1
  }
  const store=j.wealth.stores[t.id]
  if(kind==='market'){
    if(deliveries<(legacy?5:3))return 0
  }else{
    const seconds=kind==='harvest'?180:legacy?240:150
    if(elapsed<seconds*60)return 0
  }
  const good=kind==='market'?store.specialty:kind==='harvest'?'fruit':'steel'
  return supplyLocal(b,t,good)
}
