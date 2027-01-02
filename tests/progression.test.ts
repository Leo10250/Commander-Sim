import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { Button, HERO_HP, RETURN_TIME, SIDES, neutral } from '../src/game/model'
import {
  FAMILIES,
  FINALS,
  migratePlan,
  LANDMARKS,
  MILESTONES,
  PATHS,
  REWARDS,
  TECHNIQUES,
  TYPES,
  WEAPONS,
  defaultPlan,
  family,
  majorFor,
  readPlan,
  type Building,
} from '../src/game/content'
import { lineageOptions } from '../src/game/lineage'
import { generation } from '../src/game/doctrine'
import { activeTechnique, choices, online, structuresAt, worksOrder } from '../src/game/map'
import { RANKS } from '../src/game/skillRules'
import { attackShape } from '../src/game/weapons'
import { cleanInput, pack, unpack } from '../src/game/wire'

test('independent advances, no farming and no simultaneous global upgrade', () => {
  const { b, blue, red, tick, game } = field(40, {}, 'merchant')
  b.award(0, 'capture', 1)
  b.award(0, 'capture', 1)
  b.award(0, 'build', 4)
  b.award(0, 'commanderDown')
  b.award(1, 'defend', 2)
  b.award(1, 'defend', 2)
  assert.deepEqual([blue.points, red.points], [35, 10])
  const lead = blue.points - red.points
  const openingInterval = 3 * 60
  tick((MILESTONES[1] - blue.points) * openingInterval - 1)
  assert.equal(blue.points, MILESTONES[1] - 1)
  assert.equal(blue.era, 0)
  tick()
  assert.deepEqual([blue.points, red.points], [MILESTONES[1], MILESTONES[1] - lead])
  assert.deepEqual([blue.era, red.era], [1, 0])
  assert.equal(blue.firstBow, 0)
  tick(lead * openingInterval - 1)
  assert.equal(red.points, MILESTONES[1] - 1)
  assert.equal(red.era, 0)
  tick()
  assert.equal(red.era, 1)
  assert.equal(red.first - blue.first, lead * openingInterval)
  assert(blue.firstBow > blue.first && blue.firstBow < red.first)
  assert.equal(game.army.reserves[0], 20)
  assert.equal(game.army.reserves[1], 20)
})

test('Global choice resolves even with every worker busy, with no pad or construction order', () => {
  const { b, blue, hero, input, tick, left } = field(100)
  assert.deepEqual(lineageOptions(blue), [])
  input({lineage:'industry'})
  tick()
  assert.equal(blue.primary, null)
  blue.points = MILESTONES[1]
  tick(4)
  const village = b.sites[0]
  village.owner = 0
  Object.assign(hero, { x: village.x, y: village.y })
  const before = b.buildings.length
  for (const u of left) u.stun = 2
  assert.deepEqual(lineageOptions(blue), FAMILIES)
  input({lineage:'savage', press: Button.attack, dx: 1})
  tick(2)
  assert.equal(hero.act,'light')
  assert.equal(blue.phase,1)
  assert.equal(blue.primary,'savage')
  assert.equal(blue.commitAt,0)
  assert.equal(b.buildings.length,before)
  // Monsters can contest the village. The free camp slot is always available.
  assert(choices(b, 0).some(c => c.action === 'barracks' && c.target === -1))
  assert(!choices(b, 0).some(c => LANDMARKS.some(k => k === c.action)))
  input({lineage:'arcane'})
  input({lineage:'horde'})
  tick()
  assert.equal(blue.primary,'savage')
  assert.equal(blue.path,null)
  village.owner = 1
  blue.points = MILESTONES[2]
  tick(4)
  assert.deepEqual(lineageOptions(blue), ['horde', 'monster'])
  input({lineage:'magic'})
  tick()
  assert.equal(blue.path,null)
  tick(180)
  assert(left.some(u => generation(u.kind) === 1))
})

test('a branch reserves a crew in era III and deploys it when a build earns era IV', () => {
  const { b, blue, left, tick, input } = field(40, {}, 'merchant')
  // Keep the automatic fort upgrade from earning the last points first.
  input({ works: worksOrder(b, -1, 'upgradeOff') })
  blue.points = MILESTONES[3] - REWARDS.build
  tick(8)
  input({ lineage: 'industry' })
  tick(2)
  input({ lineage: 'modern' })
  tick(12)
  assert.equal(blue.era, 2)
  assert.equal(blue.path, 'modern')
  assert.deepEqual(lineageOptions(blue), [])
  assert.equal(blue.major, -1)
  const crew = left[blue.crew]
  assert(crew?.hp && !TYPES[crew.kind].major)

  input({ works: worksOrder(b, -1, 'barracks') })
  tick(2)
  const [barracks] = structuresAt(b, 0, -1)
  assert.equal(barracks.kind, 'barracks')
  assert(barracks.worker >= 0 && barracks.worker !== crew.slot)
  tick(12 * 60)
  assert(online(barracks))
  assert.equal(blue.gain, 'build')
  assert.equal(blue.points, MILESTONES[3])
  assert.equal(blue.era, 3)
  assert.equal(blue.major, crew.slot)
  assert.equal(crew.kind, 'tank')
  assert.deepEqual(lineageOptions(blue), ['enchant', 'ferocity'])
})

for (const path of PATHS) for (const secondary of FAMILIES.filter(k=>k!==family(path))) {
  test(path + ' with ' + secondary + ' trains one major, one limited secondary, and retains technology through a raid', () => {
    const { game, b, blue, left, tick, input } = field(40, {}, 'merchant')
    blue.points = MILESTONES[3]
    tick(8)
    assert.equal(blue.era, 3)
    assert.equal(blue.primary,null)
    assert.equal(blue.major, -1)
    const primary = family(path)
    const borrowed = TECHNIQUES[FAMILIES.indexOf(secondary)]
    for(const [index,lineage] of ([primary, path, borrowed] as const).entries()) {
      assert(lineageOptions(blue).includes(lineage))
      const command = cleanInput({ ...neutral(), lineage })
      assert(command)
      input(command)
      tick(2)
      assert.equal(blue.phase,index+1)
      if(index < 2) assert(left.some(u => u.hp && generation(u.kind) === index + 1))
      if(index===1) assert(blue.major>=0)
    }
    assert.deepEqual(lineageOptions(blue),[])
    assert.equal(activeTechnique(b,0), secondary)
    const structures = b.buildings.filter((v) => v.owner === 0 && online(v))
    assert(structures.length > 0)
    const count = (keys: readonly string[]) => structures.filter((v) => keys.includes(v.kind)).length
    assert.equal(blue.era, 3)
    assert.equal(blue.phase, 3)
    assert.equal(count(LANDMARKS), 0)
    assert.equal(count(FINALS), 0)
    assert.equal(count(TECHNIQUES), 0)
    assert(blue.major >= 0)
    const major = left[blue.major]
    assert.equal(major.kind, majorFor(path))
    assert.equal(left.filter((u) => u.hp && TYPES[u.kind].major).length, 1)
    for (const building of structures) b.land.hit(building, 4000, 1)
    tick(12)
    assert(structures.every((building) => !online(building)))
    assert.equal(blue.phase, 3)
    assert.equal(blue.era, 3)
    assert.equal(b.tech[0], 3)
    assert.equal(activeTechnique(b,0), secondary)
    assert.equal(blue.major, major.slot)
    assert(major.hp > 0)
    assert.equal(major.kind, majorFor(path))
    assert(!choices(b, 0).some((c) => LANDMARKS.some((key) => c.action === key)))
    assert.equal(game.army.reserves[0], 20)
    const received = unpack(pack(game))
    assert.equal(received.armies[0][major.slot].kind, major.kind)
    assert.equal(received.basin!.teams[0].secondary, secondary)
  })
}

test('a captured tank needs a real crew and uses both slots without granting a blueprint or a new wreck', () => {
  const { b, hero, blue, game, input, tick, left } = field(100)
  const path = { ...blue.plan }
  const factory = b.land.add(1, -1, 'factory', hero, true)
  b.land.hit(factory, 4000, 0)
  assert.equal(b.loot[0].kind, 'salvage')
  input({ interact: true })
  tick(4)
  assert.equal(b.loot[0].owner, 0)
  assert(b.loot[0].worker >= 0)
  tick(60 * 10)
  assert.equal(blue.asset, 'salvage')
  assert.equal(blue.assetSlot, blue.major)
  const crew = left[blue.major]
  assert.equal(crew.kind, 'tank')
  assert.equal(game.army.count(hero), 100)
  assert.deepEqual(blue.plan, path)
  assert.equal(blue.primary,null)
  assert(!b.buildings.some((p) => p.owner === 0 && p.kind === 'factory'))
  b.land.drop('egg', hero)
  assert.equal(choices(b, 0).find((c) => c.action === 'egg')?.blocked, 'full')
  crew.hp = 0
  game.fallen(crew)
  tick(2)
  assert.equal(blue.asset, null)
  assert.equal(blue.major, -1)
  assert(!b.loot.some((c) => c.kind === 'salvage'))
  assert.equal(game.army.count(hero), 99)
  factory.hp = factory.max
  b.land.hit(factory, 9999, 0)
  assert(!b.loot.some((c) => c.kind === 'salvage'))
})

test('the opponent can deny a recovery, and a salvaged relic only fires on one rush', () => {
  const { b, blue, hero, tick, input } = field()
  b.land.drop('relic', hero)
  input({ interact: true })
  tick(10)
  const prize = b.loot[0]
  assert.equal(prize.owner, 0)
  const disrupt = choices(b, 1).find((p) => p.action === 'cancelClaim')!
  b.land.act(1, disrupt)
  assert.equal(prize.owner, -1)
  assert.equal(prize.worker, -1)
  assert.equal(prize.progress, 0)
  input({ interact: true })
  tick(510)
  assert.equal(blue.asset, 'relic')
  input({ press: Button.rush })
  tick(43)
  assert.equal(blue.asset, null)
  assert(b.zones.some((z) => z.kind === 'spell'))
  tick(60 * 7)
  input({ press: Button.rush })
  tick(43)
  assert(!b.zones.some((z) => z.kind === 'spell'))
})

test('combat experience and horn are personal, no experience on a temporary soldier, rematch resets', () => {
  const { b, game, blue, red, hero, rival, input, tick } = field()
  input({ held: Button.block })
  tick()
  assert.equal(game.hitHero(hero, rival, 10, 0, 'projectile'), 'parry')
  assert.equal(blue.renown, 3)
  assert.equal(blue.mastery, 0)
  assert.equal(blue.parries, 1)
  assert.equal(blue.horn, 21)
  input({ press: Button.horn })
  tick()
  assert.equal(hero.buff, 0)
  assert.equal(blue.horn, 21)
  b.earn(hero, RANKS[0] - 3)
  assert.equal(blue.mastery, 1)
  assert.equal(blue.horn, 100)
  b.earn(hero, RANKS[2] - RANKS[0])
  input({ press: Button.horn })
  tick()
  assert.equal(hero.buff, 6)
  assert.equal(blue.horn, 0)
  assert.equal(blue.mastery, 3)
  assert.equal(red.mastery, 0)
  assert.equal(red.horn, 0)
  assert.equal(blue.points, 0)
  hero.hp = 0
  tick(2)
  assert(hero.slot >= 0)
  b.earn(hero, 20)
  assert.equal(blue.renown, RANKS[2])
  assert.equal(blue.horn, 0)
  tick(60 * RETURN_TIME)
  assert.equal(hero.slot, -1)
  assert.equal(hero.hp, HERO_HP)
  assert.equal(blue.mastery, 3)
  assert.equal(blue.era, 0)
  assert.equal(game.army.count(hero), 40)
  assert.equal(field().blue.mastery, 0)
})

test('loadout options affect reach, tempo, armor, and specialized abilities', () => {
  const shapes = WEAPONS.map((weapon) => attackShape(field(40, { weapon }).hero, 'light'))
  assert.equal(new Set(shapes.map((v) => v.reach)).size >= 5, true)
  assert(shapes[1].arc > shapes[0].arc)
  assert(shapes[2].recovery < shapes[0].recovery)
  assert(shapes[3].push > shapes[0].push)
  const armor = ['lightArmor', 'mail', 'plate'] as const
  const hp = armor.map((armor) => {
    const { game, hero, rival } = field(40, { armor })
    game.hitHero(hero, rival, 100, 0)
    return hero.hp
  })
  assert(hp[2] > hp[1] && hp[1] > hp[0])
  const { input, b, tick } = field(40, { specialty: 'ranger' })
  input({ press: Button.rush })
  tick(46)
  assert(b.zones.some((z) => z.kind === 'trap'))
})

test('invalid plans and out-of-bounds requests cannot set resources or positions', () => {
  const old = { ...defaultPlan(),path:'alien',secondary:'savage',weapon:'bow' as const }
  assert(!readPlan(old))
  assert(!readPlan({...old, path:'stellar'} as typeof old))
  assert.deepEqual(migratePlan(old),{...defaultPlan(),weapon:'bow'})
  assert.deepEqual(readPlan({ ...defaultPlan(), era: 3 } as ReturnType<typeof defaultPlan>), defaultPlan())
  assert.equal(cleanInput({ ...neutral(), dispatch: { x: Infinity, y: 90 } })?.dispatch, undefined)
  assert.deepEqual(cleanInput({ ...neutral(), dispatch: { x: -80, y: -200 } })?.dispatch, { x: 34, y: 34 })
  const { game, b } = field(250)
  for (const s of SIDES) {
    b.teams[s].era = 3
    b.teams[s].cap = 300
    game.army.reserves[s] = 125
  }
  const valid = unpack(pack(game))
  assert.equal(valid.armies[1].length, 300)
  assert.equal(valid.reserves[0], 125)
  b.buildings[0].kind = '<text>' as Building
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('20-minute tie resolves by camp health, even with no soldiers left', () => {
  const { game, left, right, hero, rival, tick } = field()
  for (const u of [...left, ...right]) u.hp = 0
  hero.hp = rival.hp = 0
  game.army.reserves = [0, 0]
  game.camps[1]--
  game.tick = 60 * 1200 - 2
  tick()
  assert.equal(game.outcome, null)
  tick()
  assert.equal(game.outcome, 0)
  assert.equal(unpack(pack(game)).outcome, 0)
})
