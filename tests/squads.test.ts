import test from 'node:test'
import assert from 'node:assert/strict'
import { tactics } from '../src/tactics'
import { field } from './fixture'
import { cleanInput, pack, unpack } from '../src/game/wire'
import { CAMPS, neutral } from '../src/game/model'
import { destination, picks } from '../src/game/squads'
import { TYPES, type Assignment } from '../src/game/content'
import { layout } from '../src/game/rampart'
import { economicPoint } from '../src/game/map'

for (const n of [40, 100, 250] as const)
  for (const share of [10, 15, 30, 50] as const)
    test('dispatch rounds eligible share ' + share + ' of ' + n + ' and clears on elimination', () => {
      const { b, left, game, blue, tick, input } = field(n)
      b.creatures = []
      input({ dispatch: { ...b.sites[0], share, slot: 2 } })
      tick(2)
      const squad = blue.squads[1]!
      const fielded = n - Math.round(n * 0.25)
      assert.equal(squad.left, Math.round((fielded * share) / 100))
      assert(!left.some(u => u.guard && u.group))
      assert.equal(squad.mission, 'capture')
      assert.equal(unpack(pack(game)).armies[0].filter((u) => u.group === 2).length, squad.left)
      for (const u of left)
        if (u.group) {
          u.hp = 0
          game.fallen(u)
        }
      tick(2)
      assert.equal(blue.squads[1], null)
      assert.equal(blue.squadNews?.event, 'lostSquad')
    })
test('real building missions prefer riders, siege and support; guards do not abandon their posts', () => {
  const { b, game, left, blue, input, tick, hero } = field(100)
  b.creatures = []
  b.sites[0].owner = 0
  b.sites[1].owner = 1
  const pit = b.land.add(1, 1, 'training', economicPoint(b.sites[1], 3, false, 1), true)
  const gate = b.land.add(1, 1, 'gate', layout(1, 1)!.edges[0], true)
  for (const k of ['cavalry', 'ram', 'healer', 'archer', 'tank', 'rifle'] as const) {
    const u = left.find((u) => u.kind === 'warrior')!
    b.train(u, k)
    if (k === 'rifle') blue.assetSlot = u.slot
  }
  const order = (slot: number, at: { x: number; y: number }, op?: Assignment['op']) => {
    input({ dispatch: { x: at.x, y: at.y, slot, op } })
    tick(2)
  }
  order(1, pit)
  order(2, gate)
  order(3, b.sites[0])
  assert.deepEqual(
    blue.squads.map((q) => q?.mission),
    ['raid', 'siege', 'guard'],
  )
  for (const [kind, group] of [
    ['cavalry', 1],
    ['ram', 2],
    ['healer', 3],
    ['tank', 0],
    ['rifle', 0],
  ] as const) {
    assert.equal(left.find((u) => u.kind === kind)?.group, group, kind)
  }
  const old = blue.squads[2]!.left
  order(3, gate, 'reinforce')
  assert(blue.squads[2]!.left > old)
  assert.equal(blue.squads[2]!.site, 0)
  const rider = left.find((u) => u.kind === 'cavalry')!
  b.land.hit(pit, 1e5, 0, rider)
  tick(2)
  assert.equal(blue.squads[0]!.mission, 'return')
  assert.equal(blue.squadNews?.event, 'raided')
  assert.deepEqual([blue.squadNews?.from, blue.squadNews?.to], [1, 0])
  b.land.hit(gate, 1e5, 0)
  tick(2)
  assert.equal(blue.squads[1]?.mission, 'guard')
  order(3, hero, 'recall')
  assert(!blue.squads[2] || blue.squads[2].mission === 'return')
  input({ order: 'hold' })
  tick(400)
  assert(blue.squads[1])
  assert.equal(hero.order, 'hold')
  assert(unpack(pack(game)))
})
test('a preview excludes duties, assets, pending crews and locked units exactly like the host', () => {
  const { b, blue, game, left, input, tick } = field(100)
  b.creatures = []
  b.sites[0].owner = 0
  b.land.add(0, 0, 'barracks', economicPoint(b.sites[0], 0, false, 0))
  b.train(left[4], 'tank')
  tick(6)
  blue.assetSlot = 3
  blue.crew = 5
  left[12].stun = 2
  b.fight.warn('shell', 0, left[17], CAMPS[1], 40, 1.5, 32, left[17])
  const f = unpack(pack(game))
  const point = b.sites[2]
  const goal = destination(f.basin!, 0, f.heroes[0], f.armies[1], point)
  const preview = picks(f.armies[0], f.basin!.teams[0], goal, 50)
  input({ dispatch: { ...point, share: 50 } })
  tick(1)
  assert.equal(left.filter((u) => u.group).length, preview.length)
  for (const u of left)
    if (u.duty || u.stun > 0 || TYPES[u.kind].major || [3, 5, 17].includes(u.slot))
      assert(!u.group, `slot ${u.slot} kind ${u.kind} busy ${f.armies[0][u.slot].busy}`)
})
test('reject malformed, mixed and contradictory commands from a guest', () => {
  for (const cmd of [
    { recallAll: true },
    { dispatch: true, edit: 1 },
    { dispatch: true, interact: true },
    { dispatch: true, pin: true },
    { dispatch: { x: 0, y: 0, share: 99 } },
    { dispatch: { x: 0, y: 0, slot: 0 } },
    { dispatch: { x: 0, y: 0, op: 'steal' } },
  ]) {
    assert.equal(cleanInput({ ...neutral(), ...cmd } as never), null)
  }
  assert.deepEqual(
    cleanInput({ ...neutral(), dispatch: { x: 81, y: 54, slot: 2, op: 'reinforce', share: 15 } })?.dispatch,
    { x: 81, y: 54, slot: 2, op: 'reinforce', share: 15 },
  )
})

test('a burst of orders survives a single tick, and stale commands do not reassign a new group', () => {
  const { b, game, blue, left, input, tick } = field()
  b.creatures = []
  // These are flag orders. A blind click would instead request reconnaissance.
  for (const i of [0, 3, 4]) Object.assign(left[i], { x: b.sites[i].x + 200, y: b.sites[i].y })
  tactics.clear()
  tactics.refresh(unpack(pack(game)), 0)
  for (const i of [0, 3, 4]) input({ dispatch: tactics.click(b.sites[i]) })
  tick(2)
  assert.deepEqual(
    blue.squads.map((q) => q?.site),
    [0, 3, 4],
  )
  tactics.refresh(unpack(pack(game)), 0)
  const old = tactics.click(b.sites[0])
  assert.equal(old?.op, 'recall')
  input({ order: 'follow', recallAll: true })
  tick(2)
  input({ dispatch: b.sites[2] })
  tick(2)
  input({ dispatch: cleanInput({ ...neutral(), dispatch: old })!.dispatch })
  tick(2)
  assert.equal(blue.squads[0]?.site, 2)
})
test('the host does not snap a target twice, even near a flag or the commander', () => {
  for (const flag of [true, false]) {
    const { b, game, left, right, hero, blue, input, tick } = field()
    b.creatures = []
    if (!flag) {
      input({ dispatch: b.sites[3] })
      tick(2)
    }
    const at = flag ? b.sites[0] : hero
    if (flag) Object.assign(left[0], { x: at.x + 180, y: at.y })
    Object.assign(right[0], { x: at.x + (flag ? 75 : 0), y: at.y + (flag ? 0 : 25) })
    tactics.clear()
    tactics.refresh(unpack(pack(game)), 0)
    tactics.begin({ x: at.x + (flag ? 115 : 0), y: at.y + (flag ? 0 : 60) }, true, 1)
    assert.equal(tactics.preview!.goal.mission, 'attack')
    input(cleanInput({ ...neutral(), dispatch: tactics.commit() })!)
    tick(2)
    assert.equal(blue.squads[0]?.mission, 'attack')
    assert.equal(blue.squads[0]?.site, -1)
  }
})
test('a raid favors mounted soldiers and drops its target if it turns into a new gate', () => {
  const { b, left, blue, input, tick } = field()
  b.sites[1].owner = 1
  const target = b.land.add(1, 1, 'training', economicPoint(b.sites[1], 3, false, 1), true)
  for (const u of left.slice(0, 4)) {
    b.train(u, 'cavalry')
    u.x = 400
  }
  input({ dispatch: { ...target, share: 10 } })
  tick(2)
  const raiders = left.filter(u => u.group === 1)
  assert.equal(raiders.length, 3)
  assert(raiders.every(u => u.kind === 'cavalry'))
  const edge = layout(1, 1)!.edges[0]
  Object.assign(target, { kind: 'gate', x: edge.x, y: edge.y, span: 0 })
  tick(6)
  assert.equal(blue.squads[0]?.mission, 'return')
  assert.equal(blue.squads[0]?.post, -1)
})

test('a production raid names the exact non-recruitment target in both seats', () => {
  const { b, game, input, tick, left, blue } = field(100)
  b.creatures = []
  const mark = b.land.add(1, -1, 'smith', { x: 2880, y: 780 }, true)
  input({ dispatch: { x: mark.x, y: mark.y, slot: 1 } })
  tick(2)
  assert.equal(blue.squads[0]?.mission, 'raid')
  b.land.hit(mark, 1e5, 0, left.find((u) => u.hp && u.group === 1)!)
  tick(2)
  for (const i of [0, 1] as const) {
    const t = unpack(pack(game, i)).basin!.teams[0]
    assert.equal(t.squadNews?.event, 'sacked')
    assert.equal(t.squadNews?.building, 'smith')
    assert.equal(t.squads[0]!.mission, 'return')
  }
})
test('the host records casualties, setbacks, empty stores and first damage only for the debrief', () => {
  const { b, game, left, tick } = field(100)
  const post = b.land.add(0, -1, 'training', { x: 350, y: 1000 }, true)
  tick(6)
  game.army.reserves[0] = 0
  left[3].hp = 0
  b.lost(left[3])
  game.exposed[0] = true
  game.campHit(0, 100, CAMPS[0])
  b.land.hit(post, 1e5, 1)
  tick(3)
  game.exposed[0] = true
  game.campHit(0, 100, CAMPS[0])
  assert.equal(unpack(pack(game)).basin!.record, undefined)
  game.outcome = 1
  const rec = unpack(pack(game, 1)).basin!.record!
  assert.deepEqual(rec[0].breach, { at: 6, posts: 2, ground: 99, attackers: 100 })
  assert.equal(rec[0].losses, 1)
  assert.equal(rec[0].empty, 7)
  assert.equal(rec[0].setback?.to, 0)
  assert.equal(rec[1].losses, 0)
  b.record[0].empty = game.tick + 100
  assert.throws(() => unpack(pack(game)))
  b.record[0].empty = 7
  b.record[0].losses = -3
  assert.throws(() => unpack(pack(game)))
})

for (const side of [0, 1] as const)
  for (const possessed of [true, false])
    test('raid result survives immediate recall and possession ' + side + ' / ' + possessed, () => {
      const { b, game, tick, input } = field(40)
      b.creatures = []
      const hero = game.heroes[side]
      const mark = b.land.add(side ? 0 : 1, -1, 'training', { x: 1200, y: 450 }, true)
      input({ dispatch: { x: mark.x, y: mark.y, slot: 1 } }, side)
      tick(2)
      const group = b.units(side).filter((u) => u.group === 1)
      for (const u of [...group, hero]) Object.assign(u, { x: mark.x - 30, y: mark.y })
      mark.hp = 1
      if (possessed) {
        hero.hp = 0
        tick()
        hero.dir = 0
        b.fight.strike(hero, 'light', 10)
      } else b.land.hit(mark, 32, side, group[0])
      tick(10)
      const team = unpack(pack(game, side)).basin!.teams[side]
      assert.equal(team.squadNews?.event, 'raided')
      assert.equal(team.squadNews?.to, 0)
    })

for (const side of [0, 1] as const)
  test('training camp falls on last tick ' + side, () => {
    const { game, b, input, tick } = field(40)
    b.creatures = []
    const e = side === 1 ? 0 : 1
    const mark = b.land.add(e, -1, 'training', economicPoint(CAMPS[e], 3, true, e), true)
    input({ dispatch: { x: mark.x, y: mark.y, slot: 1 } }, side)
    tick(4)
    for (const u of b.units(side).filter((u) => u.group === 1))
      Object.assign(u, { x: mark.x - 30, y: mark.y, wait: 0 })
    game.tick = 71999
    mark.hp = 1
    tick()
    const v = unpack(pack(game, side)).basin!
    assert.equal(mark.hp, 0)
    assert.equal(v.teams[e].supply.active, 0)
    assert.deepEqual(v.record![e].setback, { at: 72000, site: -1, from: 1, to: 0 })
  })
