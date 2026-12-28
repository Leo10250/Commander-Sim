import assert from 'node:assert/strict'
import test from 'node:test'
import { field } from './fixture'
import {
  PATHS,
  TYPES,
  family,
  machine,
  type Kind,
  type Path,
} from '../src/game/content'
import { census, doctrine, formations, generation, seniority } from '../src/game/doctrine'
import { attend, contactPower, followThrough, guardPulse, prey } from '../src/game/specialists'
import { pack, unpack } from '../src/game/wire'

function advanced(path: Path = 'modern') {
  const f = field(40, {}, 'merchant', 127)
  const { b, blue } = f
  b.creatures = []
  const fam = family(path)
  Object.assign(blue, { primary: fam, path, phase: 2, era: 3, points: 228 })
  return { ...f, count: () => census(unpack(pack(f.game)), 0) }
}

for (const path of PATHS)
  test('three generations, immediate retraining, no replacement major · ' + path, () => {
    const { game, blue, b, left, right, input, tick } = field(40, {}, 'merchant', 127)
    const count = () => census(unpack(pack(game)), 0)
    b.creatures = []
    blue.points = 228
    tick(120)
    assert(!count().armed)
    assert.equal(blue.major, -1)
    input({ lineage: family(path) })
    tick(600)
    assert.equal(count().armed, 14)
    assert.equal(count().branch, 0)
    assert.equal(blue.major, -1)
    input({ lineage: path })
    tick(2)
    assert(count().branch >= 1)
    tick(1020)
    const result = count()
    // The major leaves the census after the instant refit. Existing soldiers
    // keep earned equipment even if the new target is one lower.
    assert.deepEqual([result.total, result.branch], [39, 25])
    assert(result.armed === 33 || result.armed === 34)
    assert(result.counts.size >= 8)
    for (const [k] of formations[path]) assert(result.counts.has(k), k + ' is missing')
    const major = left[blue.major]
    assert(TYPES[major.kind].major)
    b.fight.hurt(major, 1e5, right[0])
    tick(60)
    assert.equal(blue.major, -1)
    assert(blue.native)
    assert.deepEqual([count().total, count().armed, count().branch], [39, result.armed, 25])
    b.land.disable(b.buildings.find(p => p.owner === 0 && p.kind === 'bastion')!, 90)
    tick(450)
    assert.equal(count().branch, 25)
    assert.equal(count().stage, 3)
    assert.equal(unpack(pack(game)).basin!.teams[0].major, -1)
  })

test('branch equipment requires a compatible civilization and branch, regardless of era', () => {
  const { b, blue, left, tick, input } = field()
  b.creatures = []
  blue.points = 228
  tick(800)
  assert.equal(blue.era, 3)
  assert(!left.some((u) => generation(u.kind)))
  input({ lineage: 'modern' })
  tick(2)
  assert.equal(blue.phase, 0)
  assert(!left.some((u) => generation(u.kind)))
  input({ lineage: 'industry' })
  tick(2)
  input({ lineage: 'magic' })
  tick(2)
  assert.equal(blue.phase, 1)
  assert(!left.some(u => generation(u.kind) === 2))
})
test('mixes apportion exactly, a range shifts training without changing branch mass', () => {
  for (const path of PATHS) {
    const { blue } = advanced(path)
    for (const n of [39, 99, 249]) {
      const normal = doctrine(blue, 2, n, false),
        range = doctrine(blue, 2, n, true)
      const sum = (plan: Map<Kind, number>, accept: (k: Kind) => boolean) =>
        [...plan].reduce((sum, [k, v]) => sum + (accept(k) ? v : 0), 0)
      for (const plan of [normal, range]) {
        assert(sum(plan, () => true) <= n)
        assert.equal(
          sum(plan, (k) => generation(k) > 0),
          Math.round(n * 0.85),
        )
        assert.equal(
          sum(plan, (k) => generation(k) === 2),
          Math.round(n * 0.63),
        )
      }
      const ranged = (k: Kind) => TYPES[k].job === 'support'
      assert.equal(sum(range, ranged) - sum(normal, ranged), Math.round(n * 0.07), path + ' ' + n)
    }
  }
})
test('repeated exposure to a disabled range cannot erode wounds, merit, duty or identity', () => {
  const { b, left } = advanced()
  const u = left[0],
    serial = u.serial
  const order = { x: 123, y: 456 }
  Object.assign(u, { hp: 28, merit: 14, rescues: 2, leaders: 2, stands: 1, group: 2, duty: order })
  for (let i = 0; i < 40; i++) {
    for (const k of ['laser', 'alienGuard', 'spitter', 'warrior'] as const) b.train(u, k)
    assert.equal(u.hp, 28)
  }
  assert.deepEqual(
    [u.serial, u.duty, u.group, u.rescues, u.leaders, u.stands, u.merit, seniority(u)],
    [serial, order, 2, 2, 2, 1, 14, 2],
  )
  u.hp -= 4
  b.train(u, 'armored')
  assert.equal(u.hp, TYPES.armored.hp / 2)
  b.train(u, 'warrior')
  assert.equal(u.hp, 24)
})
test('a veteran can command, change equipment and die without transferring history to its replacement', () => {
  const { game, left, right, b, blue, tick } = field(40, {}, 'merchant')
  const u = left[0]
  Object.assign(u, { merit: 4, rescues: 1 })
  b.captain(0)
  assert.equal(unpack(pack(game)).armies[0][0].veteran, 1)
  b.gain(0, u)
  b.train(u, 'knight')
  u.merit++
  tick(30)
  const frame = unpack(pack(game))
  assert.equal(frame.basin!.teams[0].captainSerial, u.serial)
  assert.equal(frame.armies[0][0].veteran, 2)
  const serial = u.serial
  b.fight.hurt(u, 1e5, right[0])
  assert.equal(blue.captain, -1)
  tick(1800)
  assert(u.hp && u.serial > serial)
  assert.deepEqual([u.rescues, u.leaders, u.stands, u.merit, seniority(u)], [0, 0, 0, 0, 0])
})
test('field medicine is for a recent injury, with target cooldown and mechanical limits', () => {
  const { b, game, left, tick } = field()
  b.creatures = []
  const [medic, tank, ram, wounded, drone] = left
  const now = (game.tick = 200)
  b.train(medic, 'medic')
  b.train(drone, 'repairDrone')
  b.train(tank, 'tank')
  b.train(ram, 'ram')
  for (const u of [tank, ram, wounded]) {
    u.hp = 5
    u.struckAt = now
  }
  // The untouched formation is already in the proximity index.
  for (const u of [medic, tank, ram, wounded, drone]) u.wait = 3
  tick(2)
  attend(b, medic)
  assert(wounded.hp > 5)
  const once = wounded.hp
  attend(b, medic)
  assert.equal(wounded.hp, once)
  assert.deepEqual([tank.hp, ram.hp], [5, 5])
  attend(b, drone)
  assert.equal(tank.hp, 5)
  assert(ram.hp > 5)
  game.tick += 265
  attend(b, medic)
  assert.equal(wounded.hp, once)
})
test('guards and specialist attacks have constrained targets and distinct counters', () => {
  const { b, game, left, right } = field()
  const [u, v] = left
  const mark = right[0]
  const role = (k: Kind) => b.train(u, k)
  role('warder')
  game.tick = 174
  v.struckAt = 150
  guardPulse(b, u)
  assert(v.coveredUntil! > game.tick)
  const original = v.coveredUntil
  guardPulse(b, u)
  assert.equal(v.coveredUntil, original)
  assert(b.fight.defend(v, 100, u) < 100)
  role('laser')
  b.train(mark, 'interceptor')
  assert(prey(u, mark) < 1 && contactPower(u, mark) > 1)
  role('veilKnife')
  b.train(mark, 'archer')
  assert(contactPower(u, mark) > 1)
  role('wolfRider')
  mark.duty = { x: 110, y: 90 }
  assert(contactPower(u, mark) > 1)
  role('spitter')
  followThrough(b, u, mark, 18)
  assert.equal(mark.slowedUntil, game.tick + 56)
})
test('machines cannot become zombies, splash and possessed kills earn rescue credit', () => {
  for (const way of ['possession', 'splash']) {
    const { b, game, left, hero, blue, tick } = field()
    b.creatures = []
    b.wild.schedule('blood', 0)
    tick(2)
    const zombie = b.creatures.find((m) => m.kind === 'zombie')!
    for (const [i, k] of (
      ['plasma', 'outrider', 'aegisDrone', 'ram', 'catapult', 'artillery'] as const
    ).entries()) {
      assert(machine(k))
      b.train(left[i + 12], k)
      b.wild.bite(left[i + 12], zombie)
    }
    assert.equal(b.bites.length, 0)
    b.wild.bite(left[30], zombie)
    assert.equal(b.bites.length, 1)
    Object.assign(zombie, { hp: 3, x: 1144, y: 1102 })
    let actor = left[2]
    if (way === 'possession') {
      hero.hp = 0
      tick(1)
      actor = left[hero.slot]
      Object.assign(hero, { x: 1102, y: 1102, dir: 0 })
      b.fight.strike(hero, 'light', 20)
    } else {
      b.train(actor, 'artillery')
      b.fight.warn('shell', 0, actor, zombie, 80, 0.1, 33, actor)
      tick(10)
    }
    assert(!zombie.hp)
    assert.equal(blue.rescues, 1)
    assert.equal(actor.rescues, 1)
    b.captain(0)
    assert.equal(unpack(pack(game)).basin!.teams[0].captainRescues, 1)
  }
})
test('last defense credits an actual attack even while the last soldier is possessed', () => {
  const { b, hero, rival, game, input, tick, left, right } = field(40, {}, 'merchant', 127)
  b.creatures = []
  game.army.reserves = [0, 0]
  for (const u of [...left.slice(1), ...right.slice(1)]) u.hp = 0
  Object.assign(left[0], { x: 900, y: 400, wait: 0 })
  Object.assign(right[0], { x: 930, y: 400, hp: 109, stun: 14, kind: 'giant' })
  Object.assign(hero, { hp: 0, x: 845, y: 400, dir: 0 })
  Object.assign(rival, { x: 970, y: 420, dir: 3.14 })
  game.tick = 260
  tick(1)
  input({ auto: true, aim: 0 })
  tick(39)
  assert.equal(hero.slot, 0)
  assert(right[0].hp < 109)
  assert.equal(left[0].stands, 1)
  assert.equal(right[0].stands, 0)
})

test('a paid wave and its veterans retain their branch during a building outage', () => {
  const { tick, left, right, b, blue, count } = advanced('monster')
  tick(1200)
  const vet = left.find((u) => generation(u.kind) === 2)!
  const career = vet.serial
  vet.merit = 6
  const losses = left.filter((u) => u !== vet && generation(u.kind) === 2).slice(0, 5)
  for (const v of [...losses, left[blue.major]]) b.fight.hurt(v, 1000, right[0])
  b.land.disable(b.buildings.find(p => p.owner === 0 && p.kind === 'bastion')!, 39)
  tick(34 * 60)
  assert.equal(count().branch, 25)
  assert(losses.some((u) => u.hp))
  assert(losses.some(v => v.hp && generation(v.kind) === 2))
  assert.equal(generation(vet.kind), 2)
  assert(formations.monster.some(([kind]) => kind === vet.kind))
  assert.equal(vet.serial, career)
  assert.equal(seniority(vet), 1)
  tick(27 * 60)
  assert.equal(count().armed, 34)
  assert.equal(count().branch, 25)
  assert.equal(blue.major, -1)
})
test('a pinned archer keeps firing as an archer through deployment and the entire squad keeps its jobs', () => {
  const { tick, left, b, blue, input, game } = field(40, {}, 'merchant', 127)
  b.creatures = []
  blue.points = 100
  tick(1200)
  input({ pin: true })
  tick(12)
  input({ dispatch: { x: 210, y: 930, op: 'create', slot: 1, share: 30 } })
  tick(12)
  const roles = left.filter((u) => u.group || u.kind === 'archer').map((u) => [u, u.kind] as const)
  assert(roles.length > 12)
  Object.assign(blue, { era: 3, points: 228 })
  input({ lineage: 'industry' })
  tick(2)
  input({ lineage: 'modern' })
  tick(1500)
  for (const [u, k] of roles) assert.equal(u.kind, k)
  const snapshot = () => census(unpack(pack(game)), 0)
  assert(snapshot().armed < 33)
  input({ order: 'follow', recallAll: true })
  tick(1500)
  assert.equal(snapshot().armed, 33)
})
