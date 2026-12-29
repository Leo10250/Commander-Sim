import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { MID } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { trunk } from '../src/game/kingsRoad'

function start(trial:'wolf'|'hunt'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  const home=j.heart.homes.find(a=>a.owner===0&&a.kind==='wolfRider')!
  for(let i=0;i<30;i++)g.advance()
  const lodge=j.heart.wolves.lodges.find(a=>a.town===home.town)!
  return {g,b,j,h,lodge,home}
}

test('the lodge outfits an escort and the fallen pine carries the pack but never its wagon',()=>{
  const {g,b,j,lodge,home}=start('wolf')
  const road=trunk()!
  const cart=b.frontier!.wagons.find(w=>w.from===road.from&&w.to===road.to)!
  assert.equal(lodge.duty,'escort')
  assert.equal(j.wealth.stores[home.town].craft,'steel')
  assert(lodge.pack.some(w=>w.mail))
  const raid=b.creatures.filter(m=>j.road.watch?.men.includes(m.id))
  assert(raid.length)
  j.crossing.act()
  let onPine=false
  for(let i=0;i<550;i++){
    g.advance()
    if(lodge.pack.some(w=>w.pine&&w.y===j.road.log))onPine=true
    assert(!lodge.pack[0].pine)
    if(Math.abs(cart.x-MID.x)<64)assert.notEqual(cart.y,j.road.log)
  }
  assert(onPine)
  assert(lodge.pack.some(w=>w.bite>=0))
  assert(raid.some(m=>m.hp<m.max))
  assert(home.deeds>0)
})

test('the Great Hunt must carry its trophy home before the survivors answer a horn',()=>{
  const {g,b,j,h,lodge}=start('hunt')
  const beast=b.creatures.find(m=>lodge.giant===m.id)!
  assert(beast.hp)
  let returning=false
  for(let i=0;i<560&&!lodge.trophies;i++){
    g.advance()
    if(lodge.duty==='return'&&!lodge.trophies)returning=true
  }
  assert(returning)
  assert.equal(beast.hp,0)
  assert.equal(lodge.trophies,1)
  assert.equal(lodge.rider,lodge.homecoming)
  const survivors=lodge.pack.filter(w=>w.hp)
  assert(survivors.length)
  assert(b.horn(h))
  for(let i=0;i<20;i++)g.advance()
  assert.equal(lodge.duty,'rally')
  assert(survivors.every(w=>lodge.pack.includes(w)))
  assert(j.founded)
})
