import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'

function adventure(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],rush=j.nations.rush.view
  const until=(ready:()=>boolean,limit=360)=>{
    for(let i=0;i<limit&&!ready();i++)g.advance()
    assert.ok(ready())
  }
  return {b,j,h,rush,until}
}

test('Great beasts must actually fall before the miners set out',()=>{
  const {b,h,rush}=adventure()
  const m=b.wild.roamer('colossus',h,100)
  b.wild.clash(m,99)
  assert.ok(!rush.sites.some(s=>s.kind==='giant'))
  b.wild.clash(m,1)
  const site=rush.sites.find(s=>s.kind==='giant')!
  assert.equal(site.stock,6)
  assert.equal(site.stage,0)
  const crews=rush.crews.filter(c=>c.site===site.id&&!c.hostile)
  assert.ok(new Set(crews.map(c=>c.home)).size>=2)
  for(const c of crews)assert.equal(c.x,b.frontier!.towns[c.home].x)
})

test('A claim, local recruitment and transporting scales are separate rewards',()=>{
  const {b,j,h,rush,until}=adventure()
  j.nations.trial('dragon')
  const m=b.creatures.find(m=>m.id===j.dragon.mother)!
  b.wild.damage(m,10000,0,true,true)
  const s=rush.sites.find(s=>s.kind==='dragon')!
  h.x=s.x
  h.y=s.y
  j.nations.act()
  assert.ok(j.treasures.view.found.includes('phoenix'))
  assert.equal(s.stock,6)
  until(()=>s.stage===2)
  j.nations.act()
  assert.ok(b.units(0).some(u=>u.hp&&u.kind==='fireDrake'))
  assert.equal(s.sold,0)
  const c=rush.crews.find(p=>!p.hostile&&p.load==='scale')!
  const home=b.frontier!.towns[c.home]
  c.x=home.x
  c.y=home.y
  until(()=>s.sold===1,12)
  assert.equal(j.nations.view.stores[c.home].last?.good,'scale')
  assert.equal(c.load,undefined)
  until(()=>!!s.taught,12)
  assert.ok(j.guilds.view.wagons.some(w=>w.to===c.home&&w.craft==='dragon'))
})

test('Losing the camp leaves scrap with the thief. Killing him restores it to the original cart',()=>{
  const {b,j,rush,until}=adventure()
  j.nations.trial('salvage')
  const raider=rush.crews.find(c=>c.hostile)!
  const cart=rush.crews.find(c=>c.load==='scrap')!
  until(()=>!!raider.load)
  assert.equal(cart.load,undefined)
  assert.notEqual(raider.home,cart.home)
  const m=b.creatures.find(m=>m.id===raider.hostile)!
  const home=b.frontier!.towns[raider.home],x=m.x,y=m.y
  for(const u of b.wild.militia(home.wild))b.wild.clash(u,u.hp)
  b.wilderness[home.wild].owner=home.owner=0
  until(()=>m.x!==x||m.y!==y,12)
  assert.ok(m.hp>0)
  assert.equal(raider.load,'scrap')
  assert.equal(cart.load,undefined)
  b.wild.damage(m,10000,0,true,true)
  until(()=>!!cart.load,8)
  assert.ok(!rush.crews.includes(raider))
  assert.equal(cart.x,m.x)
  assert.equal(cart.load,'scrap')
  const s=rush.sites.find(s=>s.id===cart.site)!
  assert.equal(s.sold+s.stock+rush.crews.filter(c=>c.site===s.id&&c.load).length,6)
})
