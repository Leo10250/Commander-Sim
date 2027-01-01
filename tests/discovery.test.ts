import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { SIDES, foe, neutral, type Side } from '../src/game/model'
import { type Unearthed, type FindOrder, TYPES } from '../src/game/content'
import { found, offers, recruits, tokens, spent, FIND_WINDOW, techniques } from '../src/game/discoveries'
import { cleanInput, pack, unpack } from '../src/game/wire'
import { choices } from '../src/game/map'
import { validBasin } from '../src/game/validate'

const encounters = [
  ['migration', 'drake', 'taming'],
  ['invasion', 'saucer', 'arsenal'],
  ['orcs', 'chief', 'warband'],
  ['boss', 'overlord', 'earthbreak'],
  ['ruins', 'ruins', 'lostArts'],
] as const
function trigger(k: Unearthed, s: Side, shared = false) {
  const [event, unit] = encounters.find((a) => a[2] === k)!
  // Seed 2 puts ruins at both homelands' first exploration slots.
  const f = field(40, {}, undefined, 2),
    { b, game, tick } = f
  b.creatures = []
  const hero = game.heroes[s]
  if (event === 'ruins') {
    const point = b.sites[6 + s]
    assert.equal(point.name, 'ruins')
    hero.x = point.x
    hero.y = point.y
    // Keep the full column at the test site. Troops marching in from
    // home could earn unrelated points on a cache along the route.
    for (const [i, u] of b.units(s).entries()) {
      u.x = hero.x + (i % 8 - 4) * 16
      u.y = hero.y + (Math.floor(i / 8) - 2) * 16
    }
    game.army.command(hero, 'hold', 0)
    tick(370)
    assert.equal(point.owner, s)
    assert(point.spent)
  } else {
    b.wild.schedule(event, 0)
    tick(2)
    const m = b.creatures.find((v) => v.kind === unit)!
    m.x = hero.x
    m.y = hero.y
    b.wild.damage(m, shared ? m.hp * 0.4 : 1, foe(s))
    b.wild.damage(m, 99999, s)
    b.creatures = []
  }
  const item = b.loot.find((l) => l.offer?.kind === k)!
  assert(item)
  const find = { kind: k, id: item.id }
  assert.equal(offers(b, s, game.tick).length, 1)
  assert.equal(offers(b, foe(s), game.tick).length, shared ? 1 : 0)
  return { ...f, hero, item, find, team: b.teams[s] }
}
for (const s of SIDES) {
  for (const [, , k] of encounters)
    test('one real worker uses ' + k + ' once, bound to the same loot, side ' + s, () => {
      const { b, find, game, input, tick, item, team, hero } = trigger(k, s)
      const targets = b.units(s)
      const before = targets.map((u) => u.serial)
      const enemy = foe(s)
      const use = () => input({ discover: find }, s)
      input({ discover: find }, enemy)
      tick(2)
      assert.equal(item.owner, -1)
      assert.equal(b.teams[enemy].research.loaded, null)
      const points = b.teams.map((t) => t.points)
      use()
      use()
      tick(3)
      assert.equal(item.owner, s)
      assert.equal(item.offer?.studying, true)
      assert(item.worker >= 0)
      const underway = unpack(pack(game)).basin!.loot.find((l) => l.id === item.id)
      assert(underway?.offer?.studying)
      assert.equal(
        choices(b, s).some((p) => p.action === item.kind && p.target === item.id),
        false,
      )
      assert.equal(offers(b, s, game.tick).length, 0)
      const index = item.worker
      assert.equal(targets[index].duty, item)
      assert.equal(targets.filter(u => u.duty === item).length, 1)
      tick(60 * 10)
      const r = unpack(pack(game)).basin!.teams[s].research
      assert(!b.loot.includes(item))
      assert(!targets[index].duty)
      assert.equal(targets.filter(u => u.duty === item).length, 0)
      assert.equal(r.loaded, k)
      assert.equal(r.last, k)
      assert.equal(team.asset, tokens[k])
      assert.equal(team.major, -1)
      // Both sides earn only the opening era's passive point every 3s.
      // The encounter and ruins cases each cross three such boundaries.
      assert.deepEqual(b.teams.map((t, i) => t.points - points[i]), [3, 3])
      assert.equal(team.era, 0)
      assert(!b.teams[enemy].research.used)
      assert(!team.primary && !team.path && !team.secondary && !team.phase)
      assert(!team.native)
      assert.equal(game.army.count(hero), 40)
      assert.deepEqual(
        before,
        targets.map((u) => u.serial),
      )
      const type = recruits[k]
      if (type) {
        assert.equal(team.assetSlot, index)
        assert.equal(targets[index].kind, type)
        assert(!TYPES[type].major)
        targets[index].hp = 0
        game.fallen(targets[index])
        assert(!b.loot.length)
      } else {
        assert.equal(team.assetSlot, -1)
        const wave = k === 'arsenal' ? 'beam' : 'slam'
        hero.dir = s ? Math.PI : 0
        b.interactStrike(hero, 'rush', 10)
        b.interactStrike(hero, 'rush', 10)
        const hits = b.zones.filter((z) => z.owner === s && z.kind === wave)
        assert.equal(hits.length, 1)
        assert.equal(hits[0].radius, techniques[k as 'arsenal' | 'earthbreak'].radius)
        assert(hits[0].left >= 0.8)
      }
      assert.equal(team.asset, null)
      assert.equal(team.research.loaded, null)
      assert(spent(team, k))
      b.land.drop(item.kind, hero, found(k, 3, game.tick))
      const more = b.loot.at(-1)!
      input({ discover: { kind: k, id: more.id } }, s)
      tick(2)
      assert.equal(more.owner, -1)
      assert.equal(offers(b, s, game.tick).length, 0)
      assert.equal(offers(b, enemy, game.tick).length, 1)
      const pickup = choices(b, s).find((p) => p.target === more.id && p.action === item.kind)
      assert(pickup && !pickup.blocked, 'A spent discovery must still allow ordinary salvage')
    })
}
test('a shared kill gives both a fair opportunity and F can interrupt, then recover the item normally', () => {
  const wins = new Set<number>()
  for (const offset of [0, 1]) {
    const { b, find, item, input, tick, hero, rival, game } = trigger('earthbreak', 0, true)
    tick(offset)
    for (const s of SIDES) input({ discover: find }, s)
    tick(3)
    assert(item.owner !== -1)
    wins.add(item.owner)
    const owner = item.owner,
      deny = foe(owner),
      guest = game.heroes[deny]
    guest.x = item.x
    guest.y = item.y
    input({ interact: true, expect: { action: 'cancelClaim', target: item.id } }, deny)
    tick(2)
    assert.equal(item.owner, -1)
    assert.equal(item.offer!.studying, undefined)
    assert(!item.progress)
    assert(!b.units(owner).some((u) => u.duty === item))
    input({ interact: true }, deny)
    tick(2)
    assert.equal(item.owner, deny)
    assert(!item.offer?.studying)
    assert(!b.teams[deny].research.used && !b.teams[owner].research.used)
    assert(hero.hp && rival.hp)
  }
  assert.equal(wins.size, 2)
})
test('only a credited native kill grants a discovery, never a recovered unit or a wild kill', () => {
  const { b, left, rival, game } = field()
  for (const [i, kind] of (['dragon', 'ufo', 'ufo'] as const).entries()) {
    const target = left[i]
    b.train(target, kind)
    b.fight.hurt(target, 9999, i === 2 ? { x: 500, y: 550 } : rival)
  }
  assert.deepEqual(
    offers(b, 1, game.tick).map((o) => o.kind),
    ['taming', 'arsenal'],
  )
  assert.equal(b.loot.length, 3)
  b.train(left[3], 'dragon')
  b.teams[0].asset = 'egg'
  b.teams[0].assetSlot = 3
  b.fight.hurt(left[3], 9999, rival)
  assert.equal(b.loot.length, 3)
})
test('expiry, wrong tokens, full slots and stale or malformed requests cannot grant research', () => {
  const { b, game, find, input, tick, item, blue } = trigger('arsenal', 0)
  for (const bad of [
    undefined,
    null,
    17,
    {},
    false,
    { ...find, id: 0 },
    { ...find, id: -2 },
    { ...find, id: NaN },
    { ...find, kind: 'bloodRite' },
    { id: 1, kind: 'ufo' },
  ]) {
    if (bad !== undefined) assert.equal(cleanInput({ ...neutral(), discover: bad as FindOrder }), null)
  }
  assert.equal(cleanInput({ ...neutral(), discover: find, order: 'follow' }), null)
  assert.deepEqual(cleanInput({ ...neutral(), discover: find })!.discover, find)
  const view = unpack(pack(game)).basin!
  view.loot[0].offer!.eligible = 7
  assert.equal(validBasin(view, 40), false)
  input({ discover: { ...find, kind: 'taming' } })
  tick(2)
  assert.equal(item.owner, -1)
  blue.asset = 'device'
  input({ discover: find })
  tick(2)
  assert.equal(item.owner, -1)
  blue.asset = null
  game.tick = FIND_WINDOW * 60 + 2
  input({ discover: find })
  tick(2)
  assert.equal(item.owner, -1)
  assert(!blue.research.used)
  assert(!offers(b, 0, game.tick).length)
  input({ interact: true })
  tick(3)
  assert.equal(item.owner, 0)
  assert(!item.offer?.studying)
  tick(60 * 9)
  assert.equal(blue.asset, 'emitter')
  assert(!blue.research.loaded)
})
test('only participants can trade a Blood Moon aura, once, regardless of era', () => {
  for (const s of SIDES) {
    const { b, tick, input, game, blue, red } = field()
    b.creatures = []
    blue.era = 0
    red.era = 3
    b.wild.schedule('blood', 0)
    tick(2)
    const mob = b.creatures.find((m) => m.kind === 'zombie')!
    for (const side of SIDES) b.wild.damage(mob, 1, side)
    for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
    tick(120)
    const list = SIDES.map((side) => offers(b, side, game.tick))
    assert(list.every((l) => l[0]?.kind === 'bloodRite'))
    const t = b.teams[s],
      other = b.teams[foe(s)]
    const discover = list[s][0]
    assert(t.ward && other.ward)
    input({ discover }, s)
    input({ discover }, s)
    tick(1)
    assert.equal(t.ward, 0)
    assert(other.ward)
    assert.equal(b.zones.filter((z) => z.kind === 'spell' && z.owner === s).length, 1)
    assert.equal(t.research.last, 'bloodRite')
    assert(!t.asset && !t.research.loaded)
    tick(601)
    input({ discover }, foe(s))
    tick(2)
    assert(!other.research.used)
    assert(other.ward > 0)
    assert(!offers(b, foe(s), game.tick).length)
    assert.equal(unpack(pack(game)).basin!.teams[s].research.used, t.research.used)
    assert(!field().b.teams[s].research.used)
  }
})
test('a native major keeps its slot during taming and the request requires a real crew member', () => {
  const { b, left, blue, item, find, input, tick } = trigger('taming', 0)
  b.train(left[0], 'tank')
  for (const u of left.slice(1)) b.train(u, 'fireDrake')
  input({ discover: find })
  tick()
  assert.equal(item.owner, -1)
  assert(!blue.research.used)
  b.train(left[1], 'warrior')
  left[1].x = item.x
  left[1].y = item.y
  assert(choices(b, 0).some((a) => a.action === 'egg' && a.blocked === 'full'))
  input({ discover: find })
  tick(2)
  assert.equal(item.worker, 1)
  tick(400)
  assert.equal(blue.assetSlot, 1)
  assert.equal(left[1].kind, 'fireDrake')
  assert.equal(blue.major, 0)
  assert.equal(left[0].kind, 'tank')
})
test('simultaneous field salvage and remote study share initiative and only one may start', () => {
  for (const s of SIDES) {
    const owners = new Set()
    for (const offset of [0, 1]) {
      const { game, item, find, input, tick } = trigger('earthbreak', s, true)
      tick(offset)
      const other = foe(s)
      game.heroes[other].x = item.x
      game.heroes[other].y = item.y
      input({ interact: true, expect: { action: 'device', target: item.id } }, other)
      input({ discover: find }, s)
      tick()
      assert.notEqual(item.owner, -1)
      owners.add(item.owner)
      assert.equal(!!item.offer?.studying, item.owner === s)
    }
    assert.equal(owners.size, 2)
  }
})
