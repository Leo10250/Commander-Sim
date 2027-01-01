import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { guestOrder } from '../src/game/adventureOrders'
import { attemptFieldAction, explainOrder } from '../src/game/actionFeedback'
import { actionHint, freshFailure, interactionHint } from '../src/view/actionFeedback'
import { fieldActions } from '../src/view/fieldActions'
import { goodName } from '../src/view/wealthNames'
import { RoadFeed } from '../src/view/roadFeed'
import { pack, unpackSolo, unpackExpedition } from '../src/game/wire'
import { MID } from '../src/game/model'
import { rushHint } from '../src/view/goldrushArt'
import { CROSSINGS, crossingWidth } from '../src/game/atlas'

function scene(partner=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,
    ...(partner?{expedition:true,kingdoms:'peace' as const}:{}),plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  const frame=()=>partner?unpackExpedition(pack(g)):unpackSolo(pack(g))
  return {g,b,j,h,frame}
}

test('A change of guard at a shrine cannot redirect an approved awakening or a guide request',()=>{
  const {j,b,h,frame}=scene()
  const [first,next]=j.forgotten.shrines.filter(s=>s.kind!=='overlord')
  Object.assign(h,{x:first.x,y:first.y})
  const offer=fieldActions(frame()).find(a=>a.id==='gods:'+first.kind)?.message
  assert.ok(offer?.type==='gods')
  Object.assign(h,{x:next.x,y:next.y})
  assert.equal(attemptFieldAction(b,offer),'shrine')
  assert.equal(attemptFieldAction(b,{...offer,intent:'gods:seek'}),'shrine')
  assert.equal(next.woke,undefined)
  Object.assign(h,{x:first.x,y:first.y})
  assert.equal(attemptFieldAction(b,offer),undefined)
  assert.equal(first.woke,b.game.tick)
  assert.equal(attemptFieldAction(b,offer),'shrine')
})

test('F at a repaired bridge cannot turn the old repair order into demolition',()=>{
  const {b,j,h,g,frame}=scene()
  const y=CROSSINGS.find(n=>crossingWidth(n)===64)!
  Object.assign(h,{x:MID.x-46,y})
  j.walking.breaches.push({y,at:g.tick})
  j.road.timber=true
  const offer=fieldActions(frame()).find(a=>a.id==='crossing:'+y+':repair')?.message
  assert.ok(offer?.type==='crossing')
  j.road.timber=false
  assert.equal(attemptFieldAction(b,offer),'timber')
  j.road.timber=true
  j.walking.breaches.pop()
  assert.equal(attemptFieldAction(b,offer),'bridge')
  assert.equal(j.road.fuse,undefined)
  assert.equal(j.road.timber,true)
})

test('An expired gift never captures the nearby port, even if capture is now available',()=>{
  const {b,j,h,frame}=scene()
  j.wealth.princes.markets.unshift({x:h.x,y:h.y,rank:3,owner:-1,voyages:0,quarters:[],built:0,tribute:0})
  const market=j.wealth.princes.markets[0]
  Object.assign(h,{x:market.x,y:market.y})
  const offer=fieldActions(frame()).find(a=>a.id==='barter:gift')
  assert.match(offer?.detail??'',/Leviathan.*100%/)
  assert.equal(offer?.confirm,'Collect gift')
  const request=offer?.message
  assert.ok(request?.type==='barter')
  market.gift=true
  j.founded=true
  assert.equal(attemptFieldAction(b,request),'port')
  assert.equal(market.owner,-1)
})

test('Guest receives a private rejection once, including paused frames. Ambient news stays queued',()=>{
  const {g,b,j,frame}=scene(true)
  const host=frame()
  g.asCaptain(1,()=>{
    const before=frame()
    const order={type:'rite' as const,round:g.round,mercy:false,expect:'crown' as const,graves:[1]}
    assert.ok(guestOrder(order,g))
    assert.ok(!guestOrder({...order,graves:Array(17).fill(4)},g))
    assert.ok(!guestOrder({...order,graves:[0.5]},g))
    j.civilization.becomeUndying()
    Object.assign(j.unliving.crown.view,{stage:2,path:'undying',cooldown:g.tick+90})
    const issue=attemptFieldAction(b,order)
    assert.equal(issue,'cooldown')
    j.report({kind:'crown'})
    j.report({kind:'changed',issue})
    const after=frame()
    assert.equal(freshFailure(before,after),actionHint('cooldown'))
    assert.equal(freshFailure(after,after),undefined)
    assert.equal(freshFailure(undefined,after),undefined)
    const feed=new RoadFeed()
    assert.equal(feed.update(g.round,g.tick,after.basin!.journey!.reports!,false)?.kind,'crown')
    assert.equal(feed.entries.at(-1)?.kind,'changed')
  })
  assert.equal(freshFailure(host,frame()),undefined)
  assert.ok(!j.reports.some(e=>e.kind==='changed'))
})

test('Construction refusals use the current crew, stock, threat and flag',()=>{
  const {b,g,j,h}=scene()
  const town=b.frontier!.towns[0],o=j.opening!
  for(let i=0;i<6;i++)g.advance()
  Object.assign(h,{x:town.x,y:town.y})
  for(const m of b.wild.militia(town.wild))b.wild.damage(m,3000,0,true,true)
  j.win(town)
  assert.ok(j.found())
  for(let i=0;i<18;i++)g.advance()
  town.orcs=false
  const order={type:'commission' as const,kind:'barracks' as const,round:g.round,town:town.id,site:{x:0,y:0}}
  const result=()=>explainOrder(b,order)
  assert.equal(result().issue,'quote')
  assert.ok(o.build('tower',town.id))
  assert.equal(result().issue,'busy')
  o.project!.done=g.tick
  j.wealth.stores[town.id].stock.steel=0
  assert.equal(result().issue,'stock')
  assert.ok(actionHint('stock',result().good).includes(goodName('steel')))
  town.danger=true
  assert.equal(result().issue,'danger')
  town.owner=1
  assert.equal(result().issue,'control')
})

test('An empty reach stays the same with a large pack, but a wounded hero needs a different step',()=>{
  const {b,h,frame,j}=scene()
  assert.match(interactionHint(frame(),0),/F/)
  const result=explainOrder(b,{type:'estate',round:1,order:{action:'extract',kind:'rock',serial:0,id:0}})
  assert.equal(result.issue,'source')
  j.opening!.estate={serial:0,farms:[],rocks:{},pack:{timber:80}}
  assert.equal(explainOrder(b,{type:'estate',round:1,order:{action:'extract',kind:'rock',serial:0,id:0}}).issue,'source')
  h.hp=0
  assert.equal(interactionHint(frame(),0),actionHint('wounded'))
})

test('Trade refusals distinguish a missing kingdom, coin shortage and an embargo without charging',()=>{
  const {j,b}=scene()
  const town=b.frontier!.towns[0],n=j.nations
  const send=()=>n.decree('sponsor',town.id)
  assert.equal(send(),'kingdom')
  j.founded=true
  town.owner=0
  town.orcs=false
  n.crown.view.coins=2
  assert.equal(send(),'fare')
  n.crown.view.coins=3
  assert.equal(n.decree('embargo',town.id),undefined)
  assert.equal(send(),'embargo')
  assert.equal(n.crown.view.coins,3)
})

test('an alliance always previews the one-time recruit and the cost of signing with a full roster',()=>{
  const {j,h,frame,b}=scene()
  const traveler=j.travelers.view.parties[0]
  Object.assign(traveler,{x:h.x,y:h.y})
  Object.assign(traveler.escort[0],{x:h.x,y:h.y})
  const offer=()=>fieldActions(frame()).find(a=>a.id==='travelers:'+traveler.name)!
  assert.equal(offer().confirm,'Form alliance')
  assert.match(offer().context!,/escort can join/)
  b.teams[0].muster!.entered=300
  assert.match(offer().context!,/recruit is lost/)
  for(const rider of traveler.escort)rider.hp=0
  assert.match(offer().context!,/No escort/)
  assert.equal(traveler.pact,undefined)
})

test('collecting a mine prize does not hide the remaining three digs to build a city',()=>{
  const {j,h,frame}=scene()
  const rush=j.nations.rush.view
  const spot={x:h.x,y:h.y}
  rush.sites.push({...spot,id:1,at:0,kind:'dragon',stock:6,stage:0,claimed:true,known:true,cut:0,sold:0,changed:0})
  const mine=rush.sites.at(-1)!
  rush.last={...spot,kind:'claim',at:0,site:mine.id}
  assert.match(rushHint(frame())![1],/Reward collected/)
  delete rush.last
  for(const n of [0,1,2]){
    Object.assign(mine,{cut:n,stock:6-n,stage:n?1:0})
    assert.match(rushHint(frame())![1],new RegExp(n+'/3.*Guard'))
  }
  Object.assign(mine,{cut:3,stock:3,stage:2})
  assert.equal(rushHint(frame())![0],'Rib City')
  assert.doesNotMatch(rushHint(frame())![1],/Build city/)
})
