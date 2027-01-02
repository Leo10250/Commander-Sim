import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { harvest } from '../src/game/riches'
import { region } from '../src/game/regions'
import { terrainBlocked } from '../src/game/landscape'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackSolo } from '../src/game/wire'

function field(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,n=j.nations
  return {g,b,j,n,h:g.heroes[0],treasure:j.treasures,riches:n.riches.view}
}

test('The worker brings actual local goods through clear terrain. An alarm delays the delivery',()=>{
  const {b,riches,n}=field()
  assert.deepEqual(new Set(riches.fields.map(s=>s.good)),new Set(Object.values(harvest)))
  for(const s of riches.fields){
    assert.equal(s.good,harvest[region(s.x,s.y)])
    assert.equal(terrainBlocked(s,s.via??s.gate,12),false)
    if(s.via)assert.equal(terrainBlocked(s.via,s.gate,12),false)
  }
  const s=riches.fields.find(s=>s.good==='glass')!
  const town=b.frontier!.towns[s.town],store=n.view.stores[s.town],stock=store.stock.glass??0
  Object.assign(s,{worker:{x:s.x,y:s.y},load:false,returning:false,wait:0})
  n.riches.advance()
  assert.ok(s.wait)
  for(let i=0;i<250&&!s.load;i++)n.riches.advance()
  assert.equal(s.load,true)
  assert.equal(store.stock.glass??0,stock)
  town.danger=true
  for(let i=0;i<500;i++)n.riches.advance()
  assert.ok(dist2(s.worker,s.gate)<6)
  assert.equal(store.stock.glass??0,stock)
  town.danger=false
  for(let i=0;i<3;i++)n.riches.advance()
  assert.deepEqual(store.last,{at:0,good:'glass',from:-1})
  assert.equal(store.stock.glass,stock+1)
  assert.equal(s.load,false)
})

test('The Winterglass trial leads to a physical Frostfell chest and the nearest living fletcher',()=>{
  const {g,b,j,n,h,riches,treasure}=field()
  n.trial('treasure')
  const chest=riches.caches.find(c=>treasure.cache(c.wild).includes('glacier'))!
  const p=wildPlaces()[chest.wild]
  assert.ok(chest.rare&&dist2(h,p)<270**2&&!terrainBlocked(h,p,12))
  assert.equal(region(p.x,p.y),'taiga')
  const mine=riches.fields.find(s=>s.sealed===chest.wild)!
  assert.equal(mine.good,'glass')
  assert.deepEqual(j.hoard.found,[])
  Object.assign(h,{x:p.x,y:p.y})
  for(let i=0;i<12;i++)g.advance()
  const frame=unpackSolo(pack(g)).basin!.journey!
  assert.ok(mine.sealed===undefined&&mine.freed!==undefined)
  assert.equal(frame.hoard.origins?.glacier,'taiga')
  assert.equal(frame.hoard.worn.weapon,'glacier')
  assert.ok(!frame.wealth!.riches.caches.some(c=>c.wild===chest.wild))
  const packWolves=b.creatures.filter(m=>m.kind==='wolf'&&dist2(h,m)<350**2)
  assert.equal(packWolves.length,3)
  h.dir=0
  treasure.strike('heavy')
  assert.ok(packWolves.every(m=>!m.hp))
  const t=b.frontier!.towns[frame.wealth!.riches.fletcher!.town]
  assert.equal(t.culture,'orchard')
  Object.assign(h,{x:t.x,y:t.y})
  n.act()
  n.riches.advance()
  assert.ok(n.view.stores[t.id].teacher!==undefined)
  assert.equal(riches.fletcher,undefined)
})

test('A commission removes one original from the world. The other relics stay put across different opening orders',()=>{
  const {h,treasure,j,riches}=field()
  const dig=riches.caches.map(q=>[wildPlaces()[q.wild],treasure.cache(q.wild)] as const)
  for(const [p,items] of dig.reverse()){
    treasure.open(p)
    assert.deepEqual(j.hoard.latest!.items,items)
  }
  const second=field()
  assert.equal(second.treasure.award('vein',h),true)
  assert.equal(second.treasure.award('vein',h),false)
  for(const [p] of dig)second.treasure.open(p)
  assert.deepEqual([...j.hoard.found].sort(),[...second.j.hoard.found].sort())
  assert.equal(second.j.hoard.found.filter(id=>id==='vein').length,1)
})

test('Goldwake throws enemies along a seam and the Mooncap bloom heals at the dodge origin',()=>{
  const {b,g,h,j,treasure}=field()
  treasure.award('vein',h)
  h.dir=0
  const foe=b.wild.roamer('invader',{x:h.x+100,y:h.y},850)
  treasure.strike('heavy')
  assert.ok(foe.hp<850&&foe.x>h.x+130)
  assert.equal(j.hoard.casts.at(-1)?.id,'vein')
  assert.equal(j.hoard.casts.at(-1)?.to.length,6)
  treasure.award('mooncap',h)
  h.hp=355
  treasure.dodge()
  for(let i=0;i<47;i++)g.advance()
  assert.equal(h.hp,355)
  g.advance()
  assert.ok(h.hp>355)
  assert.equal(j.hoard.spores,undefined)
})
