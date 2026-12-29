import assert from 'node:assert/strict'
import test from 'node:test'
import { CROSSINGS, crossingWidth } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { landmarks, obstaclesNear } from '../src/game/landscape'
import { waypoint } from '../src/game/map'
import { Button, FIELD, MID, dist2, neutral } from '../src/game/model'

function field() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!
  return { g, b, j: b.journey!, h: g.heroes[0] }
}

test('a trunk stops a dash and screens ground troops until the hero cuts it down', () => {
  const { g, b, h, j } = field()
  const tree = landmarks().find(p => p.kind === 'tree' && obstaclesNear(p, 100).length === 1)!
  const from = { x: tree.x - 40, y: tree.y }, to = { x: tree.x + 40, y: tree.y }
  Object.assign(h, from, { dir: 0 })
  assert(b.fight.blocked(h, to, 0))
  const drake = { ...to, kind: 'drake' }
  assert(!b.fight.blocked(h, drake, 0))
  assert.notEqual(b.navigation.walk(from, to, 0), to)
  g.input(0, { ...neutral(), dx: 1, press: Button.dash })
  g.advance()
  assert.equal(h.act, 'dash')
  for (let i = 0; i < 19; i++) g.advance()
  assert(h.x <= tree.x - tree.r)
  j.crossing.chop(h, 0)
  b.navigation.refresh()
  assert(j.road.timber)
  assert(!b.fight.blocked(h, to, 0))
  assert.equal(b.navigation.walk(from, to, 0), to)
})

test('a field order brings a company around a ridge without crossing the rock faces', () => {
  const { g, b, j } = field()
  const rock = landmarks().find(p => p.kind === 'rock' &&
    p.x > 180 && p.x < FIELD.width - 180 && p.y > 200 && p.y < FIELD.height - 200 &&
    Math.abs(p.x - MID.x) > 450 && obstaclesNear(p, 80).length >= 3 &&
    !obstaclesNear({ x: p.x, y: p.y - 121 }, 41).length &&
    !obstaclesNear({ x: p.x, y: p.y + 121 }, 41).length)!
  const to = { x: rock.x, y: rock.y + 169 }
  for (let i = 0; i < 8; i++)
    assert(j.join({ x: rock.x + (i % 4 - 1.5) * 22, y: rock.y - 121 - Math.floor(i / 4) * 24 }, 'pike'))
  const troops = b.units(0).slice(0, 8)
  sendFieldOrder(b, 0, troops.map(u => u.slot), { ...to, mission: 'guard', post: -1, site: -1 })
  for (let i = 0; i < 430; i++) {
    g.advance()
    assert(troops.every(u => !obstaclesNear(u, 0).length))
  }
  assert(troops.every(u => dist2(u, to) < 100 ** 2))
})

test('a broken deck sends a marching soldier and a pursuer back to the bank and across another bridge', () => {
  const { b, j } = field()
  const y = CROSSINGS.find(a => crossingWidth(a) === 64)!
  const to = { x: MID.x + 290, y }, gaps = j.walking.breaches
  const start = { x: MID.x - 35, y }
  assert(waypoint(start, to, b.freeze, gaps).x > MID.x)
  gaps.push({ y, at: 0 })
  b.navigation.refresh()
  for (const wild of [true, false]) {
    const p = { ...start }
    for (let i = 0; i < 1900 && dist2(p, to) > 100; i++) {
      const via = waypoint(p, to, b.freeze, gaps)
      const next = wild ? b.navigation.roam(p, to) : b.navigation.walk(p, via, 0, to)
      const fraction = 4 / Math.max(4, Math.sqrt(dist2(p, next)))
      p.x += fraction * (next.x - p.x)
      p.y += fraction * (next.y - p.y)
      b.constrain(p, 0)
      if (Math.abs(p.x - MID.x) < 4) assert(Math.abs(p.y - y) > 64)
    }
    assert(dist2(p, to) <= 100)
  }
  gaps.pop()
  b.navigation.refresh()
  assert(waypoint(start, to, b.freeze, gaps).x > MID.x)
})
