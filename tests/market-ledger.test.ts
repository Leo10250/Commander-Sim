import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'
import { visibility } from '../src/game/vision'
import { wares } from '../src/game/estateRules'
import { household } from '../src/game/peopleRules'
import { STORE_LIMIT } from '../src/game/wealth'
import { language, zh } from '../src/i18n'
import { quote, supplyPlans } from '../src/view/estatePlans'
import { guideButton, materialGuide } from '../src/view/materialGuide'
import { materialNeed, outputLine, queuedMaterials, townTradeSummary, tradeAccess, shortage, tradeHeader, tradeTraffic, wareNotes } from '../src/view/marketLedger'
import { seller, supplyRoute, supplyTrail } from '../src/view/supplyRoutes'
import { townName } from '../src/view/frontierText'

function snapshot(){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  for(let i=0;i<6;i++)game.advance()
  const frame=unpackSolo(pack(game))
  const j=frame.basin!.journey!,o=j.opening!,w=j.wealth!,frontier=frame.basin!.frontier!
  const [town,other]=frontier.towns,store=w.stores[town.id]
  return {frame,frontier,town,other,j,o,w,store}
}

test('The field pack works before a pledge and respects reservations and proximity in quotes',t=>{
  const previous=zh
  const createElement=()=>({getContext:()=>({canvas:{toDataURL:()=>''},fillRect(){}})})
  Object.defineProperty(globalThis,'document',{value:{createElement,documentElement:{}},configurable:true})
  t.after(()=>{language(previous);Reflect.deleteProperty(globalThis,'document')})
  language(false)
  const {frame,town,o,w,store}=snapshot()
  o.estate={serial:0,farms:[],pack:{steel:1},rocks:{}}
  assert.match(tradeHeader(frame),/pledge/)
  const plans=supplyPlans(frame)
  assert.deepEqual(plans.map(p=>p.ware),wares)
  assert.equal(plans.find(p=>p.ware==='steel')?.description,'Pack 1')
  assert.ok(plans.every(p=>!p.action?.message))
  assert.match(supplyPlans(frame,undefined,'scrap').find(p=>p.ware==='scrap')!.info,/wrecks/)
  store.stock={steel:1}
  Object.assign(frame.heroes[0],{x:town.x,y:town.y})
  assert.deepEqual(quote(frame,town,{steel:2}).missing,[])
  w.crown.gate={town:town.id,ordered:0}
  assert.deepEqual(quote(frame,town,{steel:2}).missing,['steel'])
  assert.deepEqual(quote(frame,town,{steel:2}).deficit,{steel:1})
  assert.match(supplyPlans(frame,town,'steel',{steel:2}).find(p=>p.ware==='steel')!.status,/Need ×1/)
  Object.assign(frame.heroes[0],{x:0,y:0})
  assert.match(supplyPlans(frame,town,'steel',{steel:2}).find(p=>p.ware==='steel')!.status,/Need ×2/)
  delete w.crown.gate
  Object.assign(frame.heroes[0],{x:town.x,y:town.y})
  Object.assign(town,{owner:0,orcs:false,danger:false})
  o.estate.pack={}
  w.crown.coins=10
  const order=supplyPlans(frame,town,'steel',{steel:2}).find(p=>p.ware==='steel')!
  assert.match(order.status,/Need ×1/)
  assert.notEqual(order.action?.id,'estate/buy')
  assert.ok(order.links?.some(l=>l.id==='estate/buy'))
  assert.equal(supplyPlans(frame,town).find(p=>p.ware==='steel')?.action?.id,'estate/buy')
  language(true)
  assert.match(tradeHeader(frame),/接受城镇效忠/)
  assert.match(supplyPlans(frame).find(p=>p.ware==='steel')!.info,/采矿/)
})

test('Production, full stores, danger and special reservations come from the selected town',()=>{
  const {frame,town,w,store,o}=snapshot()
  Object.assign(town,{owner:0,orcs:false,danger:false})
  store.specialty='steel'
  store.stock={}
  o.offers=[{town:town.id,kind:'barracks',site:town,seconds:9,stock:0,cost:'steel',reason:'stock'}]
  assert.ok(shortage(frame,town,'steel'))
  assert.match(outputLine(frame,town),/\+1 \/ 15/)
  w.crown.charter=town.id
  assert.match(outputLine(frame,town),/\+2 \/ 5/)
  w.crown.gate={town:town.id,ordered:0}
  assert.match(shortage(frame,town,'steel')!,/Sun Gate|太阳/)
  store.stock.steel=STORE_LIMIT
  assert.equal(shortage(frame,town,'steel'),undefined)
  assert.match(outputLine(frame,town),/Full|已满/)
  town.danger=true
  assert.match(outputLine(frame,town),/Paused|暂停/)
})

test('Hidden stores and the other sovereign’s town never become shops or suppliers',()=>{
  const {frame,frontier,town,other,w,j}=snapshot()
  for(const q of w.stores)q.stock={}
  const hidden=frontier.towns.find(t=>!visibility(frame,0,t))!
  Object.assign(hidden,{owner:-1,orcs:false})
  w.stores[hidden.id].stock.scrap=8
  assert.equal(tradeAccess(frame,hidden),'unknown')
  assert.ok(!wareNotes(frame,'scrap').includes(townName(hidden)))
  Object.assign(town,{owner:0,danger:false,orcs:false})
  Object.assign(other,{owner:0,danger:false,orcs:false})
  frontier.roads=[[town.id,other.id]]
  w.stores[other.id].stock.scrap=4
  assert.equal(tradeAccess(frame,other),'owned')
  assert.equal(seller(frame,'scrap',town.id)?.id,other.id)
  assert.equal(supplyRoute(frame,town.id,'scrap').source?.id,other.id)
  j.realms={mode:'war',captain:0,otherTowns:[other.id],otherWild:[],otherPosts:[],otherFounded:true,
    otherSeat:other.id,limit:40,population:0,entered:0,paid:0,canRecruit:true}
  assert.notEqual(tradeAccess(frame,other),'owned')
  assert.notEqual(tradeAccess(frame,other),'visible')
  assert.equal(seller(frame,'scrap',town.id),undefined)
  assert.equal(supplyRoute(frame,town.id,'scrap').source,undefined)
  assert.ok(!wareNotes(frame,'scrap').includes(townName(other)))
})

test('Merchant pins require a visible, available, matching journey and expire on signing or a changed buyer',()=>{
  const {frame,town,w,frontier}=snapshot()
  const [m]=w.princes.merchants
  const h=frame.heroes[0]
  Object.assign(m,{x:h.x,y:h.y,good:'timber',to:town.id,wait:0,quote:{price:7}})
  const target='supply/merchant/'+m.id+'/'+town.id+'/timber'
  assert.equal(supplyTrail(frame,target)?.place,m)
  assert.ok(tradeTraffic(frame).includes(target))
  assert.match(tradeTraffic(frame),/\+7/)
  assert.match(tradeTraffic(frame),/<kbd>E<\/kbd>/)
  m.contract=0
  assert.equal(supplyTrail(frame,target),undefined)
  delete m.contract
  m.to++
  assert.equal(supplyTrail(frame,target),undefined)
  m.to--
  const hidden=frontier.towns.find(t=>!visibility(frame,0,t))!
  Object.assign(m,{x:hidden.x,y:hidden.y,known:true})
  assert.equal(supplyTrail(frame,target),undefined)
  assert.ok(!tradeTraffic(frame).includes(target))
})


test('Queued upgrades aggregate only committed inputs, ignore the private pack and account for reserved stock',()=>{
  const {frame,town,o,w,store}=snapshot()
  Object.assign(town,{owner:0,orcs:false,danger:false})
  store.stock={steel:1,timber:1}
  o.estate={serial:0,farms:[],pack:{steel:4,timber:2},rocks:{}}
  o.queue={towns:{[town.id]:{revision:2,items:[
    {kind:'tower',target:'marksman'},{kind:'barracks',target:'bastion'},{kind:'farm'},
  ]}}}
  assert.deepEqual(queuedMaterials(frame,town,'steel'),{total:4,missing:3})
  assert.deepEqual(queuedMaterials(frame,town,'timber'),{total:3,missing:2})
  assert.equal(queuedMaterials(frame,town,'fruit'),undefined)
  assert.match(townTradeSummary(frame,town),/×3/)
  w.crown.gate={town:town.id,ordered:0}
  assert.deepEqual(queuedMaterials(frame,town,'steel'),{total:4,missing:4})
  assert.deepEqual(store.stock,{steel:1,timber:1})
})

test('Resident deliveries share one pack, independent of a workshop or a queued project',()=>{
  const {frame,town,other,j,o,store}=snapshot()
  Object.assign(town,{owner:0,orcs:false,danger:false})
  store.stock={steel:6}
  const family=household()
  j.people={seat:0,specialists:[],family}
  const q={person:0,town:town.id,good:'steel',count:1,stage:0,field:0,coins:0,points:0,baseline:0} as const
  family.requests=[q,{...q,person:100,town:other.id},{...q,person:1,stage:1}]
  o.estate={serial:0,farms:[],rocks:{},pack:{steel:1}}
  const request=materialNeed(frame,'steel',town)
  assert.equal(request.local,0)
  assert.match(request.status,/Requests · Need ×1|委托 · 缺 1/)
  assert.match(request.note,/1\/2/)
  o.estate.pack.steel=2
  assert.equal(materialNeed(frame,'steel',town).status,'')
  store.stock={}
  j.diaspora!.houses=[{town:town.id,unit:'ironwolf',crafts:[],arrived:1,established:1,known:true,
    owner:0,made:2,lessons:0,next:0}]
  assert.match(materialNeed(frame,'steel',town).status,/Workshop|工坊/)
  j.diaspora!.houses=[]
  o.queue={towns:{[town.id]:{revision:1,items:[{kind:'tower',target:'marksman'}]}}}
  const queued=materialNeed(frame,'steel',town,2)
  assert.equal(queued.local,2)
  assert.match(queued.status,/Queue · Need ×2|队列 · 缺 2/)
  assert.doesNotMatch(queued.status,/Project|项目/)
  const smaller=materialNeed(frame,'steel',town,1)
  assert.equal(smaller.status,queued.status)
  assert.match(smaller.note,/Selected project alone|仅所选项目/)
})

test('Guide chooses an affordable shop, avoids selling a town its own supplies and guides carried goods back',()=>{
  const {frame,town,j,o,w,store}=snapshot()
  Object.assign(town,{owner:0,orcs:false,danger:false})
  Object.assign(frame.heroes[0],{x:town.x+900,y:town.y})
  o.offers=[{town:town.id,kind:'barracks',site:town,seconds:9,stock:0,cost:'steel',reason:'stock'}]
  o.estate={serial:0,farms:[],rocks:{},pack:{}}
  for(const q of w.stores)q.stock={}
  assert.match(guideButton(frame,'scrap'),/wrecks|残骸/)
  store.stock.scrap=3
  w.crown.coins=0
  assert.equal(materialGuide(frame,'scrap').action,undefined)
  w.crown.coins=10
  const shop=materialGuide(frame,'scrap').action
  assert.equal(shop?.id,'findSupply')
  assert.equal(shop?.track,'supply/shop/'+town.id+'/scrap')
  assert.equal(materialGuide(frame,'scrap',town.id).action,undefined)
  o.estate.pack={scrap:88}
  assert.equal(materialGuide(frame,'scrap').action?.track,'supply/shop/'+town.id+'/scrap')
  const home=materialGuide(frame,'scrap',town.id).action
  assert.equal(home?.track,'supply/return/'+town.id+'/scrap')
  assert.equal(supplyTrail(frame,home?.track)?.place,town)
  j.opening!.estate!.pack={}
  assert.equal(supplyTrail(frame,home?.track),undefined)
})
