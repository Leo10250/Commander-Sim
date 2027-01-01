import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Mob } from './content'
import type { FrontierTown } from './frontier'
import { cityEmbargo } from './cityStates'
import type { Dispute, DisputeOrder, DisputeRecord, RaidView } from './highwayRules'
import { airborne, contain, station } from './map'
import { dist2, facing, type Fighter } from './model'
import { ground } from './raids'

const claimTime=60*60, warTime=90*60, memoryTime=120*60

function report(b:Basin,d:Dispute,state:DisputeRecord['state']){
  const j=b.journey!,name=j.nations.princes.view.merchants[d.merchant].name
  b.game.asCaptain(d.captain,()=>j.report({kind:'reprisal',state,town:d.town,name,price:d.price,
    until:d.until,count:d.hunters?.length}))
}

export function isEmbargoed(b:Basin,town:number,captain=b.game.seatId):boolean{
  return cityEmbargo(b,town,captain)||!!b.journey?.nations.princes.view.disputes?.some(d=>
    (!b.realms||d.captain===captain)&&d.town===town&&d.state==='war'&&b.game.tick<d.until)
}

// Autonomous traders need the buyer's or supplier's actual banner. The
// ruler whose journal happens to be active cannot close another market.
export function routeEmbargoed(b:Basin,from:FrontierTown,to:FrontierTown){
  return from.owner===0&&isEmbargoed(b,to.id,b.realms?.owner(from)??0)||
    to.owner===0&&isEmbargoed(b,from.id,b.realms?.owner(to)??0)
}

// These are hired road guards, not the town's garrison. They leave the
// campaign's original defenders, flags and seasonal objectives in place.
function declareWar(b:Basin,d:Dispute){
  const h=b.game.captain(d.captain),home=b.frontier!.towns[d.town]
  const tier=b.journey!.nations.princes.view.merchants[d.merchant].tier
  const count=2+Number(d.offenses>1)+Number(tier>=2)
  d.state='war'
  d.until=b.game.tick+warTime
  // A fresh accusation can reinforce an existing party, never duplicate it.
  const hunters=d.hunters??=[]
  for(let i=hunters.length;i<count;i++){
    const angle=facing(h,home)+(i%2?1:-1)*(.10+.17*Math.floor(i/2))
    const approach=(a:number)=>ground(b,station(h,{x:h.x+390*Math.cos(a),y:h.y+390*Math.sin(a)},b.freeze))
    let at=approach(angle)
    if(dist2(h,at)<240**2)at=approach(angle+Math.PI)
    const m=b.wild.roamer('guard',at,i?126:182)
    m.dir=facing(m,h)
    hunters.push(m.id)
  }
  report(b,d,'war')
}

// Called only when the ambush is seen or a living messenger gets away.
// The same house can trade on behalf of different towns on later voyages.
export function reportCrime(b:Basin,raid:RaidView):void{
  const view=b.journey!.nations.princes.view,now=b.game.tick
  const {captain,id,merchant,from:town}=raid
  const disputes=view.disputes??=[]
  const prior=disputes.find(d=>(!b.realms||d.captain===captain)&&d.town===town)
  if(prior&&id<=(prior.captain===captain?prior.id:prior.otherRaid??0))return
  const price=raid.looted?6+view.merchants[merchant].tier*2:2
  if(prior&&(prior.state!=='settled'||now<prior.until)){
    if(prior.captain!==captain)prior.otherRaid=prior.id
    prior.id=id
    prior.captain=captain
    prior.merchant=merchant
    prior.price=price
    prior.offenses++
    declareWar(b,prior)
    return
  }
  const claim:Dispute={captain,id,merchant,town,state:'claim',price,until:now+claimTime,offenses:1}
  if(prior)disputes[disputes.indexOf(prior)]=claim
  else disputes.push(claim)
  report(b,claim,'claim')
}

function settle(b:Basin,d:Dispute,state:'paid'|'peace'){
  d.state='settled'
  d.until=b.game.tick+memoryTime
  delete d.hunters
  report(b,d,state)
}

// The host checks the exact accusation and quoted amount even on refusal.
// A valid but unaffordable order supplies its own feedback and stays open.
export function settleDispute(b:Basin,order:DisputeOrder):boolean{
  const n=b.journey!.nations
  const d=n.princes.view.disputes?.find(q=>(!b.realms||q.captain===b.game.seatId)&&q.id===order.id)
  if(!d||d.state!=='claim'||order.price!==d.price||b.game.tick>=d.until)return false
  if(order.action==='refuse')declareWar(b,d)
  else if(order.action==='pay'){
    const treasury=n.crown.view
    if(treasury.coins<d.price)report(b,d,'poor')
    else {
      treasury.coins-=d.price
      settle(b,d,'paid')
    }
  }else return false
  return true
}

// The other captain can intervene, but even a closer ally is never a target.
function quarry(b:Basin,d:Dispute,m:Mob,h:Fighter):Fighter|Infantry{
  let target:Fighter|Infantry=h,nearest=dist2(m,h)
  b.game.army.nearby(m,104,(u,r)=>{
    if((u.captain??0)!==d.captain||u.captive||u.recovering||airborne(u)||r>=nearest)return
    target=u
    nearest=r
  },0)
  return target
}

function pursue(b:Basin,d:Dispute,m:Mob){
  const j=b.journey!,h=b.game.captain(d.captain)
  if(!h.hp||h.back||h.away||!b.wild.free(m)||j.war.held(m)||j.sky.held(m))return
  const target=quarry(b,d,m,h)
  if(dist2(m,target)>46**2||b.wild.sheltered(m,target)){
    const p=b.navigation.roam(m,target),step=Math.min(18,Math.sqrt(dist2(m,p)))
    m.dir=facing(m,p)
    m.x+=Math.cos(m.dir)*step
    m.y+=Math.sin(m.dir)*step
    contain(m,b,-1)
    return
  }
  m.dir=facing(m,target)
  if((b.game.tick/6+m.id*3)%12||airborne(target))return
  m.hit=.22
  if('formation' in target)b.fight.hurt(target,14,m)
  else if(b.game.hitHero(target,m,23,3)==='parry')b.wild.stagger(m)
}

export function advanceDisputes(b:Basin):void{
  const view=b.journey!.nations.princes.view,now=b.game.tick
  const disputes=view.disputes
  if(!disputes)return
  for(let i=disputes.length-1;i>=0;i--){
    const d=disputes[i]
    if(d.state==='settled'){
      if(now>=d.until)disputes.splice(i,1)
    }else if(d.state==='claim'){
      if(now>=d.until)declareWar(b,d)
    }else {
      const hunters=d.hunters!
      for(let k=hunters.length-1;k>=0;k--){
        const m=b.creatures.find(body=>body.id===hunters[k]&&body.hp)
        if(!m)hunters.splice(k,1)
        else if(now>=d.until)b.wild.retireRoamer(m)
        else if(now%6===0)pursue(b,d,m)
      }
      if(now>=d.until||!hunters.length)settle(b,d,'peace')
    }
  }
  if(!disputes.length)delete view.disputes
}
