import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { weapons } from '../src/game/treasures'
import { wildPlaces } from '../src/game/wilderness'
import { withEscorts } from './fieldParty'

function expedition() {
  const g = new Battle(40, 1, {
    // Exercise the legacy fixed healing amounts in a staged encounter.
    staged:true, seed: 351, growth: true, adventure: true, opening: true, expedition: true,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!
  return { g, b, j, host:g.captain(0), guest:g.captain(1), kit:j.treasures }
}

test('closest hero gets a single chest, heal, horn charge, message and independent gear', () => {
  const {g,b,j,host,guest,kit} = expedition()
  const chest = wildPlaces().find(p=>p.kind==='cache')!
  const original = host.weapon
  Object.assign(host,{x:chest.x+42,y:chest.y,hp:300})
  Object.assign(guest,{x:chest.x,y:chest.y,hp:300})
  for(let i=0;i<6;i++)g.advance()
  assert.equal(guest.hp,390)
  assert.equal(host.hp,300)
  assert.equal(b.teams[0].horn,0)
  assert.equal(g.withPartner(()=>b.teams[0].horn),50)
  assert.equal(j.supplies,undefined)
  assert.equal(g.withPartner(()=>j.supplies?.hp),90)
  const blade=kit.forSeat(1).worn.weapon!
  assert.ok(blade)
  assert.equal(guest.weapon,weapons[blade])
  assert.equal(host.weapon,original)
  kit.open(chest,host)
  kit.equip('weapon',blade)
  assert.deepEqual(j.hoard.found,[])
  assert.equal(host.weapon,original)
  assert.ok(guestOrder({type:'equip',round:1,slot:'weapon',item:blade},g))
  assert.equal(kit.award(blade,host),false)
  assert.ok(kit.award('vortex',host))
  assert.equal(guestOrder({type:'equip',round:1,slot:'weapon',item:'vortex'},g),false)
  g.withPartner(()=>kit.equip('weapon',null))
  assert.equal(host.weapon,weapons.vortex)
  assert.equal(guest.weapon,original)
})

test('each companion and armor passive runs on its wearer, including a distant guest', () => {
  const {g,b,host,guest,kit}=expedition()
  guest.x+=480
  host.hp=guest.hp=300
  assert.ok(kit.award('grove',guest))
  assert.ok(kit.award('drumling',guest))
  assert.ok(kit.award('fox',host))
  assert.ok(kit.award('thorn',host))
  b.wild.roamer('invader',{x:guest.x+80,y:guest.y},450)
  b.wild.roamer('invader',{x:host.x+80,y:host.y},450)
  kit.advance()
  assert.equal(host.hp,300)
  assert.equal(guest.hp,330)
  assert.equal(b.teams[0].horn,0)
  assert.equal(g.withPartner(()=>b.teams[0].horn),12)
  assert.deepEqual(kit.view.casts.map(c=>c.id),['fox'])
  assert.deepEqual(kit.forSeat(1).casts.map(c=>c.id),['grove','drumling'])
  assert.equal(b.teams[0].plan.armor,'plate')
  assert.equal(g.withPartner(()=>b.teams[0].plan.armor),'mail')
})

test('a guest courier and a loaned relic stay with their captain even when both stand together', () => {
  const {g,b,j,host,guest,kit}=expedition()
  withEscorts(g)
  const soldier=b.units(0).find(u=>u.hp&&u.captain===1)!
  const chest=wildPlaces().find((_,i)=>kit.cache(i).includes('glacier'))!
  kit.open(chest,soldier)
  assert.equal(j.relic.bow.holder,'courier')
  assert.deepEqual(kit.view.found,[])
  Object.assign(soldier,{x:host.x,y:host.y})
  guest.x+=800
  j.relics.advance()
  assert.equal(j.relic.bow.holder,'courier')
  Object.assign(guest,{x:host.x,y:host.y})
  j.relics.advance()
  assert.equal(g.withPartner(()=>j.relic.bow.holder),'you')
  assert.notEqual(j.relic.bow.holder,'you')
  assert.ok(kit.forSeat(1).found.includes('glacier'))
  g.withPartner(()=>j.relics.entrust(soldier,'Rowan'))
  j.relics.exchange('glacier',soldier.serial)
  assert.equal(j.relic.bow.holder,'captain')
  assert.deepEqual(kit.view.found,[])
  g.withPartner(()=>j.relics.exchange('glacier',soldier.serial))
  assert.equal(guest.weapon,'bow')
  assert.equal(kit.award('glacier',host),false)
})

test('nest gold is personal and the second arrival cannot collect the same three prizes', () => {
  const {g,b,j,host,guest,kit}=expedition()
  Object.assign(guest,j.dragon.gold)
  host.hp=guest.hp=200
  j.roost.advance()
  assert.equal(kit.forSeat(1).found.length,3)
  assert.equal(guest.hp,600)
  assert.equal(g.withPartner(()=>b.teams[0].horn),100)
  Object.assign(host,j.dragon.gold)
  j.roost.advance()
  assert.deepEqual(kit.view.found,[])
  assert.equal(host.hp,200)
  assert.equal(b.teams[0].horn,0)
})

test('only the actual Winterglass owner can teach a shared town',()=>{
  const {g,b,j,host,guest,kit}=expedition()
  assert.ok(kit.award('glacier',guest))
  j.nations.riches.advance()
  const id=j.wealth.riches.fletcher!.town, town=b.frontier!.towns[id]
  for(const h of [host,guest])Object.assign(h,{x:town.x,y:town.y})
  j.nations.frost.teach()
  assert.equal(j.wealth.stores[id].teacher,undefined)
  g.withPartner(()=>j.nations.frost.teach())
  assert.equal(j.wealth.stores[id].teacher,g.tick)
  assert.equal(j.relics.bearer('glacier'),guest)
})
