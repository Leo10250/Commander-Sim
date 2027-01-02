import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, MILESTONES } from '../src/game/content'
import { CAMPS, dist2 } from '../src/game/model'
import { RivalLevy } from '../src/game/rivalLevy'
import { deployTrial } from '../src/game/warTrial'

function levyClock(crowned = true) {
  const g = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, staged:crowned || undefined, plans:[defaultPlan(),defaultPlan()],
  }, true)
  if (crowned) deployTrial(g, 'banners')
  const b = g.basin!, levy = new RivalLevy(b), t = b.teams[1]
  // Isolate fresh classes from normal camp waves, combat and movements.
  const beat = () => {
    g.tick += 6 * 60
    levy.advance()
    if (t.era < 3 && t.points >= MILESTONES[t.era + 1]) t.era++
    t.cap = b.fieldLimit(1)
  }
  const count = () => g.army.count(g.heroes[1])
  return {b,g,t,levy,beat,count,units:b.units(1)}
}

test('The additional levy waits for coronation', () => {
  const {count,beat} = levyClock(false), start = count()
  for (let i = 0; i < 30; i++) beat()
  assert.equal(count(),start)
})

test('Real classes grow to a matching kingdom, stop under siege and leave dead slots to the ordinary muster', () => {
  const {g,t,levy,beat,count,units} = levyClock()
  const initial = count()
  assert.equal(levy.target,150)
  assert.equal(levy.reserve,23)
  t.alarmUntil = g.tick + 18 * 60
  beat()
  beat()
  assert.equal(count(),initial)
  for (let i = 0; i < 28; i++) {
    const before = count()
    beat()
    assert.ok(count() <= before + 9 && count() <= t.cap)
  }
  assert.equal(count(),150)
  assert.equal(new Set(units.filter(u=>u.hp).map(u=>u.serial)).size,150)
  const fallen = units[49], serial = fallen.serial
  g.army.hitTroop(g,fallen,5000)
  for (let i = 0; i < 6; i++) beat()
  assert.equal(count(),149)
  assert.equal(fallen.hp,0)
  assert.equal(fallen.serial,serial)
  assert.equal(t.muster!.losses,1)
  assert.equal(t.muster!.paid,0)
})

test('The checkpoint raises real soldiers in the rival capital and includes its home guard', () => {
  const {b,t,levy,count,units} = levyClock()
  const first = count(), total = 146
  levy.seed(total)
  assert.equal(count(),total)
  assert.equal(b.strengths[1],total)
  assert.equal(t.ground,total)
  assert.equal(t.muster!.entered,total)
  assert.ok(units.some(u=>u.hp && u.guard))
  assert.ok(units.slice(first,total).every(u=>u.hp && dist2(u,CAMPS[1]) < 550 ** 2))
})
