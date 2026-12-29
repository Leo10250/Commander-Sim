import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, neutral } from '../src/game/model'
import { armors, familiars, slotOf, weapons } from '../src/game/treasures'
import { wildPlaces } from '../src/game/wilderness'
import { choices, roadFind } from '../src/game/map'
import { pack, unpackSolo } from '../src/game/wire'

function explore(seed: number) {
  const g = new Battle(40, 1, { seed, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()] }, true)
  const b = g.basin!, h = g.heroes[0], { treasures, hoard } = b.journey!
  const chests = wildPlaces().filter(p => p.kind === 'cache')
  const visit = (i: number) => {
    const { x, y } = chests[i]
    Object.assign(h, { x, y })
    for (let n = 0; n < 6; n++) g.advance()
  }
  const all = () => chests.forEach((_, i) => visit(i))
  return { g, b, h, treasures, hoard, visit, all }
}

test('An adventurer can wake a relic in person without exposing construction or taking a follower', () => {
  const { g, b, h } = explore(351)
  const drop={ x:h.x-310, y:h.y+120 }
  Object.assign(h,drop)
  b.land.drop('relic',h)
  const l=roadFind(b,h)!
  const take=()=>g.input(0,{...neutral(),interact:true,expect:{action:l.kind,target:l.id,raised:0,serial:0}})
  take()
  for(let i=0;i<21;i++)g.advance()
  assert.ok(unpackSolo(pack(g)).basin!.loot.some(p=>p.personal && p.progress>0))
  assert.deepEqual(choices(b,0),[])
  h.x+=150
  for(let i=0;i<4;i++)g.advance()
  assert.equal(l.owner,-1)
  assert.equal(l.progress,0)
  Object.assign(h,drop)
  take()
  for(let i=0;i<129;i++)g.advance()
  assert.equal(b.teams[0].asset,'relic')
  assert.equal(b.teams[0].assetSlot,-1)
  assert.equal(b.journey!.founded,false)
  assert.equal(b.loot.includes(l),false)
})

test('Plundering the nest first outfits all three slots and leaves a find in every road chest',()=>{
  const { b, treasures, hoard, visit }=explore(351)
  treasures.plunder(b.journey!.dragon.gold)
  assert.deepEqual(hoard.latest!.items.map(slotOf),['weapon','armor','familiar'])
  wildPlaces().filter(p=>p.kind==='cache').forEach((_,index)=>{
    const count=hoard.found.length
    visit(index)
    assert.ok(hoard.found.length>count)
  })
  assert.equal(new Set(hoard.found).size,hoard.found.length)
})

test('Road chests deal a seeded set of unique finds, equip each one and never pay twice', () => {
  const { g, h, treasures, hoard, visit, all } = explore(351)
  treasures.equip('weapon', 'glacier')
  assert.deepEqual(hoard.worn, {})
  visit(0)
  const first = hoard.worn.weapon!
  assert.equal(h.weapon, weapons[first])
  visit(0)
  assert.deepEqual(hoard.found, [first])
  all()
  const pool = [...Object.keys(weapons), ...Object.keys(armors), ...familiars]
  assert.deepEqual([...hoard.found].sort(), pool.sort())
  const frame = unpackSolo(pack(g)).basin!.journey!.hoard
  assert.deepEqual(frame.found, hoard.found)
  for (const item of frame.latest!.items) assert.equal(frame.worn[slotOf(item)], item)
  const repeat = explore(351)
  repeat.all()
  assert.deepEqual(hoard.found, repeat.hoard.found)
  const other = explore(358)
  other.all()
  assert.notDeepEqual(hoard.found, other.hoard.found)
})

test('Swapping finds changes a real swing, familiar support and protection on a lethal hit', () => {
  const { g, b, h, treasures, hoard, all } = explore(351)
  all()
  treasures.equip('weapon', 'sunfall')
  treasures.equip('armor', 'phoenix')
  treasures.equip('familiar', 'drumling')
  treasures.equip('weapon', 'thorn')
  assert.equal(h.weapon, weapons.sunfall)
  assert.equal(b.teams[0].plan.armor, armors.phoenix)
  b.teams[0].horn = h.invuln = 0
  const foe = b.wild.roamer('invader', { x: h.x + 194, y: h.y }, 850)
  for (let i = 0; i < 28; i++) {
    g.input(0, { ...neutral(), aim: 0, press: i === 0 ? Button.attack : 0 })
    g.advance()
  }
  assert.ok(foe.hp < foe.max && b.teams[0].horn > 0)
  const health = foe.hp
  g.hitHero(h, foe, 9000, 0, 'special')
  assert.ok(h.hp > 0 && h.invuln > 0 && hoard.rebirth > g.tick && foe.hp < health)
  assert.deepEqual(hoard.casts.map(c => c.id).sort(), ['drumling', 'phoenix', 'sunfall'])
  treasures.equip('weapon', null)
  treasures.equip('armor', null)
  treasures.equip('familiar', null)
  assert.deepEqual(hoard.worn, {})
  assert.equal(h.weapon, hoard.original.weapon)
  assert.equal(b.teams[0].plan.armor, hoard.original.armor)
})
