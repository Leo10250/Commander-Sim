import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { advanceRule } from '../src/game/frontierRule'

// Advance just the town clock. No deliveries, population growth or home
// waves can change the number of people committed by a single town.
function townClock() {
  const g = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(),defaultPlan()],
  }, true)
  const b = g.basin!, j = b.journey!, banners = j.banners!
  const t = b.frontier!.towns.find(t => t.culture === 'forge')!
  b.sites[t.site].owner = t.owner = 0
  t.population = 22
  t.rank = 4
  const step = (seconds: number) => {
    for (let i = 0; i < seconds * 10; i++) {
      g.tick += 6
      advanceRule(b,[t])
      banners.advance()
    }
  }
  const post = () => banners.posts.find(p => p.town === t.id)!
  return {g,b,j,banners,t,step,post}
}

test('The pledge volunteer stays in the party while the rescued town trains its own watch', () => {
  const {b,j,banners,t,step,post} = townClock()
  step(2)
  assert.equal(post().paused,'defense')
  assert.equal(banners.party,1)
  assert.equal(post().stationed,0)
  j.opening!.result = 'saved'
  step(7)
  const half = post().drill
  assert.ok(half > 0 && half < 1)
  t.danger = true
  step(20)
  assert.equal(post().drill,half)
  assert.equal(post().paused,'danger')
  t.danger = false
  step(11)
  assert.equal(post().stationed,1)
  assert.equal(post().nextBatch,1)
  step(3*38)
  assert.equal(banners.party,1)
  assert.equal(post().stationed,4)
  assert.equal(post().paused,'full')
  assert.equal(t.population,18)
  assert.deepEqual(post().slots.map(i=>b.units(0)[i].kind),['knight','shield','pike','armored'])
  assert.equal(j.reports.filter(q=>q.kind==='volunteer').length,1)
})

test('Crowned town classes draw civilians once, use distinct roster slots and stop at the population floor', () => {
  const {b,j,banners,t,step,post} = townClock()
  j.founded = true
  t.population = 13
  step(1)
  assert.equal(post().nextBatch,3)
  assert.equal(post().stationed,0)
  step(37)
  assert.equal(post().stationed,3)
  assert.equal(post().nextBatch,2)
  step(38)
  assert.equal(post().paused,'population')
  step(30)
  assert.equal(banners.party,0)
  assert.equal(t.population,8)
  assert.equal(post().stationed,5)
  assert.equal(new Set(post().slots).size,5)
  assert.equal(b.teams[0].muster!.entered,5)
})
