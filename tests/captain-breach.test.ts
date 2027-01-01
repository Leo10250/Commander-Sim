import assert from 'node:assert/strict'
import test from 'node:test'
import { withEscorts } from './fieldParty'
import { Battle } from '../src/game/battle'
import { captainFocus, openBreach } from '../src/game/breach'
import { defaultPlan, type Kind } from '../src/game/content'
import { Button, facing, neutral, SIDES, type Vec } from '../src/game/model'
import { inside, layout, portal } from '../src/game/rampart'

function siege(expedition = false) {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: expedition || undefined,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  if(expedition)withEscorts(g)
  const b = g.basin!, h = g.heroes[0], ring = layout(1, 1)!
  b.buildings.length = 0
  b.creatures = []
  b.sites[1].owner = 1
  for (const u of b.units(1)) u.hp = 0
  Object.assign(g.heroes[1], { x: 3200, y: 3200 })
  const gate = b.land.add(1, 1, 'gate', ring.edges[0], true)
  const wall = b.buildings.find(p => p.span === 1)!
  const join = (kind: Kind, at: Vec) => {
    const slot = b.units(0).find(u => !u.hp)!
    assert.ok(b.journey!.join(at, kind))
    assert.ok(slot.hp)
    Object.assign(slot, at, { hp: 2000, wait: 0 })
    return slot
  }
  const prepare = () => {
    b.plots.refresh(b.buildings)
    b.targets.refresh(b.creatures)
    b.navigation.refresh()
    g.army.refreshRoster(b)
    b.survey[0].refresh(b, 0)
  }
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) g.advance()
  }
  return { g, b, h, ring, wall, gate, join, prepare, tick }
}

test('Follow carries the column around a surviving wall to the captain inside, even from point blank', () => {
  const { b, h, ring, wall, gate, join, prepare, tick } = siege()
  const face = ring.edges[1]
  Object.assign(h, portal(face, 1, 74))
  const column = (['warrior', 'ram', 'archer', 'giant', 'wolfRider'] as const).map((kind, i) => {
    const at = portal(face, -1, 23)
    return join(kind, { x: at.x + (i - 2) * 24 * face.dx, y: at.y + (i - 2) * 24 * face.dy })
  })
  gate.hp = 0
  prepare()
  assert.equal(h.order, 'follow')
  assert.equal(openBreach(b, h), gate)
  assert.ok(column.every(u => b.navigation.cuts(u, h, 0)))
  tick(280)
  assert.equal(wall.hp, wall.max)
  for (const u of column) assert.ok(inside(ring, u), u.kind)
})

test('Escorts cross a fresh breach when their captain pauses at its mouth', () => {
  const { b, h, ring, wall, gate, join, prepare, tick } = siege()
  Object.assign(h, portal(ring.edges[0], -1, 24), { weapon: 'sword' })
  h.dir = facing(h, gate)
  const soldier = join('warrior', portal(ring.edges[1], -1, 22))
  prepare()
  gate.hp = 1
  b.fight.strike(h, 'light', 30)
  assert.equal(gate.hp, 0)
  tick(145)
  assert.ok(inside(ring, soldier), 'the soldier must enter the opening')
  tick(80)
  assert.equal(h.order, 'follow')
  assert.ok(!inside(ring,h))
  assert.ok(inside(ring,soldier), 'spotting reinforcements beyond the pursuit radius must not pull the escort back out')
  assert.equal(wall.hp, wall.max)
})

test('A real hit redirects a nearby archer and a special recruit, while a posted soldier keeps its own target', () => {
  const { b, h, ring, wall, gate, join, prepare, tick } = siege()
  Object.assign(h, portal(ring.edges[0], -1, 30), { weapon: 'sword' })
  h.dir = facing(h, gate)
  const bow = join('archer', portal(ring.edges[1], -1, 44))
  const giant = join('giant', portal(ring.edges[0], -1, 39))
  const sentry = join('warrior', portal(ring.edges[1], -1, 19))
  const shields = [19, 23].map((depth, i) => {
    const at = portal(ring.edges[0], -1, depth)
    return join('shield', { x: at.x, y: at.y - 25 + i * 50 })
  })
  Object.assign(b.units(1)[0], portal(ring.edges[0], -1, 82), { hp: 150, stun: 5 })
  b.journey!.banners!.tactics.holdAt(sentry, sentry)
  prepare()
  b.fight.strike(h, 'light', 30)
  assert.equal(captainFocus(b, h), gate)
  const after = gate.hp
  tick(2)
  assert.ok(gate.hp < after)
  assert.ok(bow.swing > 0 && giant.swing > 0)
  assert.ok(shields.every(u => u.swing > 0))
  assert.ok(wall.hp < wall.max && sentry.swing > 0)
  assert.equal(b.journey!.banners!.tactics.directive(sentry), 'hold')
})

test('Auto does not issue orders, and manual input can call a target on the very next attack', () => {
  const { g, b, h, gate, ring, prepare, tick } = siege()
  Object.assign(h, portal(ring.edges[0], -1, 25), { weapon: 'sword' })
  h.dir = facing(h, gate)
  prepare()
  g.input(0, { ...neutral(), auto: true })
  tick(12)
  assert.ok(gate.hp < gate.max)
  assert.equal(captainFocus(b,h), undefined)
  g.input(0, neutral())
  tick(35)
  g.input(0, { ...neutral(), press: Button.attack, aim: h.dir })
  tick(12)
  assert.equal(captainFocus(b,h), gate)
})

test('A called defender takes priority over a nearer soldier, but only with a clear line of fire', () => {
  const { b, h, ring, wall, gate, join, prepare, tick } = siege()
  gate.hp = 0
  const face = ring.edges[1]
  Object.assign(h, portal(face, 1, 118), { weapon: 'sword' })
  const [defender, other] = b.units(1)
  Object.assign(defender, portal(face, 1, 80), { hp: 500, stun: 10 })
  Object.assign(other, portal(face, 1, 187), { hp: 500, stun: 10 })
  const bow = join('archer', portal(face, 1, 158))
  const blocked = join('archer', portal(face, -1, 23))
  h.dir = facing(h, defender)
  prepare()
  b.fight.strike(h, 'light', 30)
  assert.equal(captainFocus(b,h), defender)
  const hp = defender.hp
  assert.ok(b.fight.blocked(blocked,defender,0))
  tick(2)
  assert.ok(bow.swing > 0 && defender.hp < hp)
  assert.equal(blocked.swing, 0)
  assert.equal(wall.hp, wall.max)
  assert.equal(other.hp, 500)
  h.x += 500
  assert.equal(captainFocus(b,h), undefined)
})

test('An automatic swing never calls a second wall, and a broken target immediately releases the column', () => {
  const { b, h, ring, wall, gate, join, prepare, tick } = siege()
  Object.assign(h, portal(ring.edges[0], -1, 24), { weapon: 'sword' })
  h.dir = facing(h, gate)
  const ram = join('ram', portal(ring.edges[1], -1, 25))
  prepare()
  b.fight.strike(h, 'light', 30)
  assert.equal(captainFocus(b, h), gate)
  b.land.hit(gate, gate.hp, 0, h)
  assert.equal(captainFocus(b, h), undefined)
  Object.assign(h, portal(ring.edges[1], -1, 26))
  h.dir = facing(h, wall)
  b.fight.strike(h, 'light', 30, true)
  assert.equal(captainFocus(b, h), undefined)
  assert.ok(wall.hp < wall.max)
  const remaining = wall.hp
  tick(8)
  assert.equal(ram.swing, 0)
  assert.equal(wall.hp, remaining)
  gate.hp = gate.max
  assert.equal(openBreach(b, h), undefined)
})

test('Co-op archers follow their own captain, and a stale call cannot transfer to a replacement', () => {
  const { g, b, ring, gate, wall, prepare, tick } = siege(true)
  const posts = [gate, wall]
  for (const id of SIDES) {
    const hero = g.captain(id)
    Object.assign(hero, portal(ring.edges[id], -1, 30), { weapon: 'sword' })
    hero.dir = facing(hero, posts[id])
    for (const u of b.units(0).filter(u => u.hp && u.captain === id)) {
      Object.assign(u, portal(ring.edges[0], -1, 44), { wait: 0 })
      if (u.kind !== 'archer') u.stun = 3
    }
  }
  prepare()
  for (const id of SIDES) g.asCaptain(id, () => b.fight.strike(g.captain(id), 'light', 30))
  const remaining = posts.map(p => p.hp)
  tick(2)
  for (const id of SIDES) {
    assert.equal(captainFocus(b, g.captain(id)), posts[id])
    assert.ok(posts[id].hp < remaining[id], 'captain ' + id)
  }
  gate.serial = (gate.serial ?? 0) + 1
  assert.equal(captainFocus(b, g.captain(0)), undefined)
  g.tick += 120
  assert.equal(captainFocus(b, g.captain(1)), undefined)
})
