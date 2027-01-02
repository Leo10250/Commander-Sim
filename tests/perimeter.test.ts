import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { Navigation } from '../src/game/navigation'
import { Nearby } from '../src/game/nearby'
import { buildingRadius, contain, fortification, isWater, BANK } from '../src/game/map'
import { edgeOf, flatDistance, intersects, layout, pushFrom, solid } from '../src/game/rampart'
import { FIELD, MID, SIDES, type Vec } from '../src/game/model'
import { segment } from '../src/game/weapons'

for (const s of SIDES) {
  test('bounded wall checks match full geometry on both sides of every corner, side ' + s, () => {
    const { b } = field(250)
    for (const owner of SIDES)
      for (const site of [-1, owner, 4 + owner, ...(owner ? [] : [2])])
        b.land.add(owner, site, 'gate', layout(site, owner)!.edges[0], true)
    b.navigation.refresh()
    b.plots.refresh(b.buildings)
    const check = (a: Vec, end: Vec) => {
      const raw = { ...a }
      if (isWater(raw, b.freeze)) raw.x = MID.x + (raw.x < MID.x ? -BANK : BANK)
      let cut = false,
        near = false,
        blocked = false
      for (const p of b.buildings) {
        if (!solid(p) || !fortification(p.kind) || (p.owner === s && p.kind === 'gate')) continue
        const e = edgeOf(p)
        if (e) {
          pushFrom(e, raw)
          if (intersects(e, a, end, 13)) {
            cut = true
            if (flatDistance(e, a) <= 18 ** 2) near = true
          }
          blocked ||= intersects(e, a, end, 3)
        } else {
          const dx = raw.x - p.x,
            dy = raw.y - p.y,
            r = buildingRadius(p.kind) + 6,
            d = Math.hypot(dx, dy)
          if (d < r) {
            raw.x = p.x + (d ? dx / d : 1) * r
            raw.y = p.y + (d ? dy / d : 0) * r
          }
          blocked ||= segment(p, a, end, buildingRadius(p.kind) - 3)
        }
      }
      const constrained = { ...a }
      contain(constrained, b, s)
      assert.deepEqual(constrained, raw)
      assert.equal(b.navigation.cuts(a, end, s), cut)
      assert.equal(b.navigation.cuts(a, end, s, 18), near)
      assert.equal(b.fight.blocked(a, end, s), blocked)
    }
    for (const p of b.buildings) {
      const e = edgeOf(p)
      if (!e) continue
      for (const along of [-13, -3, 0, 3, 13, e.len / 2, e.len, e.len + 14]) {
        for (const d of [0, 2.9, 12.9, 14.9, 18, 34]) {
          const x = e.a.x + along * e.dx,
            y = e.a.y + along * e.dy
          const a = { x: x + d * e.nx, y: y + d * e.ny }
          check(a, { x: x - d * e.nx, y: y - d * e.ny })
        }
      }
    }
    for (let i = 0; i < 500; i++)
      check(
        { x: (503 * i) % FIELD.width, y: (701 * i) % FIELD.height },
        { x: (947 * i) % FIELD.width, y: (683 * i) % FIELD.height },
      )
  })

  test('same tile and owner, new structure identity invalidates the old route reference ' + s, () => {
    const { b } = field()
    const e = layout(s, s)!.edges[0]
    const old = b.land.add(s, s, 'gate', e, true)
    b.navigation.refresh()
    const newGate = b.land.add(s, s, 'gate', e, true, b.buildings.indexOf(old))
    assert.notEqual(old.serial, newGate.serial)
    old.hp = 0
    b.navigation.refresh()
    const cross = () => b.navigation.cuts({ x: e.x - 26, y: e.y }, { x: e.x + 26, y: e.y }, s ? 0 : 1)
    assert.equal(cross(), true)
    newGate.hp = 0
    assert.equal(cross(), false)
  })
}

test('indexed queries preserve source order, fall back for long shots and discard replaced entries', () => {
  const bank = Array.from({ length: 250 }, (_, i) => ({
    x: (1427 * i) % FIELD.width,
    y: (3253 * i) % FIELD.height,
  }))
  const index = new Nearby<Vec>(320)
  index.refresh(bank)
  const contains = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y) <= 320
  for (const a of bank) {
    const local = index.at(a, 320, bank)
    assert(local.length < bank.length)
    assert.deepEqual(
      local.filter((b) => contains(a, b)),
      bank.filter((b) => contains(a, b)),
    )
    assert.equal(index.at(a, 321, bank), bank)
  }
  const first = bank[7]
  bank[7] = { x: 900, y: 300 }
  index.invalidate()
  assert.equal(index.at(first, 50, bank), bank)
  index.refresh(bank)
  assert(!index.at(first, 320, bank).includes(first))
  assert(index.at(bank[7], 0, bank).includes(bank[7]))
  bank.push({ x: 950, y: 310 })
  assert.equal(index.at(bank[7], 20, bank), bank)
})

test('lazy directions after remote breaches, repairs and freeze match fresh route fields', () => {
  const { b } = field()
  for (const s of SIDES)
    for (const site of [-1, s, 4 + s, ...(s ? [] : [2])])
      b.land.add(s, site, 'gate', layout(site, s)!.edges[0], true)
  const destinations = [{ x: 2940, y: 920 }, { x: 400, y: 1120 }, b.sites[2], b.sites[0], b.sites[5]]
  const warm = b.navigation
  for (const [i, health] of [1, 0.3, 0, 0.9, 0, 1, 0.25, 1].entries()) {
    b.freeze = i === 4 || i === 5
    for (const p of b.buildings)
      if (p.span !== undefined && (p.span + (i % 2)) % 3 === 0) p.hp = Math.round(p.max * health)
    warm.refresh()
    const cold = new Navigation(b)
    cold.refresh()
    for (const s of SIDES)
      for (const goal of destinations) {
        for (let j = 0; j < 22; j++) {
          const from = { x: 40 + ((i * 877 + j * 579) % 3200), y: 45 + ((i * 293 + j * 233) % 1710) }
          assert.deepEqual(warm.walk(from, goal, s), cold.walk(from, goal, s))
        }
      }
  }
})
