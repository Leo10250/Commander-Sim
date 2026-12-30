import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { trunk } from '../src/game/kingsRoad'
import { dist2 } from '../src/game/model'

function world(mode?:'city'|'prince'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,n=j.nations,p=n.princes,v=p.view
  if(mode)n.trial(mode)
  const until=(done:()=>boolean,limit:number)=>{
    for(let i=0;i<limit&&!done();i++)g.advance()
    assert.ok(done())
  }
  return {b,g,j,n,p,v,w:v.merchants[0],h:g.heroes[0],until}
}

test('Ordinary traffic founds a jetty on the actual bridge. Every merchant spends real stock',()=>{
  const {n,v,until}=world()
  assert.equal(v.markets.length,0)
  until(()=>!!v.city,390)
  assert.equal(v.city?.y,trunk()!.bridge)
  assert.equal(v.city?.rank,1)
  assert.equal(new Set(v.merchants.map(w=>w.name)).size,5)
  for(const w of v.merchants){
    assert.ok(w.good)
    assert.ok(n.view.stores[w.from].exports>0)
    assert.notEqual(w.from,w.to)
  }
})

test('Rescue the stolen load, escort it to the gate and watch the same merchant hire a guard',()=>{
  const {b,g,h,j,n,p,v,w,until}=world('prince')
  assert.ok(p.act())
  assert.equal(p.act(),false)
  until(()=>w.thief!==undefined,320)
  assert.equal(w.load,0)
  assert.equal(w.good,undefined)
  assert.ok(b.creatures.some(m=>m.id===w.thief&&m.hp))
  for(const m of b.creatures)
    if(m.kind==='raider'&&dist2(w,m)<285**2)b.wild.damage(m,m.hp+5,0,true,true)
  until(()=>w.good==='spores',12)
  assert.equal(v.news?.kind,'rescued')
  assert.equal(w.load,1)
  for(let i=0;i<680&&!w.sales;i++){
    h.x=w.x-35
    h.y=w.y+27
    g.advance()
  }
  assert.equal(w.sales,1)
  assert.equal(w.guards.length,1)
  assert.equal(w.good,undefined)
  assert.equal(w.contract,undefined)
  assert.equal(n.view.stores[w.to].stock.spores,1)
  assert.ok(j.hoard.found.includes('fox'))
  until(()=>!w.wait,180)
  assert.equal(w.guards.length,1)
})

test('At the river capital the ruler receives a gift, raises a banner and earns tribute on actual traffic',()=>{
  const {v,p,j,until}=world('city')
  const city=v.city!
  assert.equal(city.rank,3)
  assert.equal(city.owner,-1)
  assert.ok(p.act())
  assert.ok(j.hoard.found.includes('tide'))
  assert.ok(p.act())
  assert.equal(city.owner,0)
  assert.equal(city.tribute,0)
  until(()=>city.voyages===7,360)
  assert.equal(city.rank,4)
  assert.equal(city.tribute,6)
  assert.ok(j.nations.crown.view.coins>6)
  assert.equal(j.hoard.found.filter(id=>id==='tide').length,1)
})

test('A merchant gets the goods back only when the displaced thief actually falls',()=>{
  const {b,g,w,v,until}=world('prince')
  until(()=>w.thief!==undefined,320)
  const m=b.creatures.find(q=>q.id===w.thief)!,place=b.wild.post(m)!
  for(const guard of b.wild.militia(place))b.wild.clash(guard,guard.hp)
  b.wilderness[place].owner=0
  for(let i=0;i<12;i++)g.advance()
  assert.ok(m.hp&&w.stopped&&w.thief===m.id)
  assert.equal(w.good,undefined)
  assert.notEqual(v.news?.kind,'rescued')
  b.wild.clash(m,m.hp)
  until(()=>w.good==='spores',12)
  assert.equal(v.news?.kind,'rescued')
})
