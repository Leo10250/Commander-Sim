import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { wildPlaces } from '../src/game/wilderness'
import type { WarCue } from '../src/game/war'

test('Pledged outriders lure a pursuer into the smoke and answer the snare with crossfire', () => {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!, place = b.frontier!.towns[0].wild
  const camp = wildPlaces()[place]
  Object.assign(g.heroes[0], { x: camp.x, y: camp.y })
  for (const m of b.wild.muster(place)) b.wild.damage(m, 5000, 0, true, true)
  assert.ok(j.found())
  for (let i = 0; i < 90; i++) g.advance()
  const riders = b.units(0).filter(u => u.hp && u.kind === 'outrider')
  assert.equal(riders.length, 4)

  const enemy = b.wild.roamer('invader', { x: camp.x + 110, y: camp.y + 36 }, 1400)
  assert.ok(enemy)
  const waitFor = (kind: WarCue['kind']) => {
    for (let i = 0; i < 60; i++) {
      g.advance()
      const cue = j.war.cues.find(c => c.ally && c.kind === kind)
      if (cue) return cue
    }
    assert.fail('Missing ' + kind)
  }
  const smoke = waitFor('raidSmoke')
  Object.assign(enemy, { x: smoke.x, y: smoke.y })
  const trigger = waitFor('raidTrigger')
  assert.equal(trigger.source, smoke.source)
  const hp = enemy.hp
  const flare = waitFor('raidFlare')
  assert.ok(enemy.hp < hp)
  const shooters = new Set<number>()
  for (let i = 0; i < 30; i++) {
    g.advance()
    for (const c of j.war.cues)
      if (c.ally && c.kind === 'raidBullet' && c.at > flare.at && c.source !== flare.source)
        shooters.add(c.source)
  }
  assert.ok(riders.filter(u => shooters.has(u.slot)).length >= 2)
})
