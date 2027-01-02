import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { choices, worksOrder } from '../src/game/map'
import { CAMPS, dist2, neutral } from '../src/game/model'
import { cleanInput, pack, unpackSolo } from '../src/game/wire'
import { wildPlaces } from '../src/game/wilderness'

const adventure = () => new Battle(40, 1, {
  seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
}, true)

test('The escort joins on the road. Redwake and Ashwick must both pledge before the coronation.', () => {
  const g = adventure(), b = g.basin!, h = g.heroes[0], world = b.frontier!
  const frame = () => unpackSolo(pack(g))
  assert.equal(frame().count[0], 0)
  assert.equal(b.buildings.some(p => p.owner === 0), false)

  // Walk into the roadside fight with auto attack, then follow the wagon home.
  const town = world.towns[world.view.escape!.wagon.to]
  for (let i = 0; i < 600 && dist2(h, town) > 50 ** 2; i++) {
    const band = world.view.escape?.foes
    const target = b.creatures.filter(m => m.hp && band?.includes(m.id))
      .sort((a, c) => dist2(a, h) - dist2(c, h))[0] ?? town
    const d = Math.sqrt(dist2(h, target))
    const move = d > 46 ? { dx: (target.x - h.x) / d, dy: (target.y - h.y) / d } : {}
    g.input(0, { ...neutral(), ...move, auto: true })
    g.advance()
  }
  assert.equal(frame().basin!.journey!.ready,false)
  g.input(0, neutral())
  for (let i = 0; i < 390; i++) g.advance()
  assert.equal(town.owner, -1)
  assert.equal(b.sites[town.site].progress, 0)
  assert.equal(b.teams[0].muster!.opened, 0)
  assert.equal(frame().count[0], 2)
  assert.ok(!b.units(0).some(u => u.guard))

  g.input(0, cleanInput({ ...neutral(), interact: true,
    expect: { action: 'rally', target: -1, serial: 0, raised: 0 } }, true)!)
  for (let i = 0; i < 8; i++) g.advance()
  assert.equal(town.owner, -1)
  const claim=(target=-1)=>{
    assert.ok(frame().basin!.journey!.ready)
    g.input(0, cleanInput({ ...neutral(), interact: true,
      expect: {action:'rally',target,serial:0,raised:0} },true)!)
    for(let i=0;i<12;i++)g.advance()
  }
  const home=world.towns[0]
  Object.assign(h,{x:home.x,y:home.y})
  for (const m of b.wild.militia(home.wild)) b.wild.damage(m,3000,0,true,true)
  claim()
  assert.equal(home.owner,0)
  assert.equal(b.journey!.seat,home.id)
  assert.equal(b.journey!.founded,false)
  assert.equal(b.teams[0].muster!.opened,0)
  Object.assign(h,{x:town.x,y:town.y})
  claim()
  assert.equal(town.owner, 0)
  assert.equal(frame().basin!.journey!.envoy,undefined)
  // Owning the town must not unlock building previews or crew orders.
  const tower = worksOrder(b, town.site, 'tower')
  const towerAvailable = () => choices(frame().basin!, 0).some(p => p.action==='tower' && p.target===town.site)
  assert.equal(towerAvailable(), false)
  assert.ok(choices(b, 1).some(p => p.action==='tower'))
  b.command(h, { ...neutral(), works: tower }, 0)
  assert.equal(b.reply[0], 'choiceLocked')
  const den=wildPlaces().findIndex(p=>p.kind==='lair')
  const {x,y}=wildPlaces()[den]
  Object.assign(h,{x,y})
  for (const m of b.wild.muster(den)) b.wild.damage(m,3000,0,true,true)
  for(let i=0;i<132;i++)g.advance()
  assert.deepEqual(frame().basin!.journey!.schools,['wolfRider'])
  assert.equal(frame().basin!.journey!.envoy?.from,town.id)
  Object.assign(h,{x:home.x,y:home.y})
  assert.equal(b.journey!.ready,false)
  for(let i=0;i<900 && !b.journey!.envoy?.arrived;i++)g.advance()
  assert.equal(b.journey!.ready,false)
  for(let i=0;i<6;i++)g.advance()
  const banner=b.journey!.heart.delegates.find(d=>d.kind==='wolfRider')!
  Object.assign(h,{x:banner.x,y:banner.y})
  claim(kindIndex.wolfRider)
  assert.equal(frame().basin!.journey!.founded, true)
  assert.equal(towerAvailable(), true)
  assert.ok(b.units(0).some(u=>u.hp && u.kind==='wolfRider'))
  assert.ok(b.teams[0].muster!.opened)
  assert.ok(b.has(0, 'yard') && b.has(0, 'bastion'))
  assert.ok(b.units(0).some(u => u.guard))
})

test('An adventurer revives quickly without taking over a follower', () => {
  const g = adventure(), b = g.basin!, h = g.heroes[0]
  Object.assign(h, CAMPS[0])
  b.journey!.join({ x: h.x, y: h.y + 95 }, 'shield')
  h.hp = 0
  g.advance()
  assert.equal(h.slot, -1)
  assert.equal(h.act, 'dead')
  for (let i = 0; i < 155; i++) g.advance()
  assert.ok(h.hp && h.invuln)
  assert.equal(h.back, 0)
  assert.equal(b.journey!.followers, 1)
  assert.equal(b.journey!.founded, false)
})
