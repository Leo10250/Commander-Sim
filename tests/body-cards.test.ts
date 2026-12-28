import test from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { FIELD_HEAL_WINDOW, KINDS, TYPES } from '../src/game/content'
import { bodyAction } from '../src/game/weapons'
import { RANKS } from '../src/game/skillRules'
import {
  bodyHint,
  bodyLock,
  primaryVerb,
  Promotions,
  rankDetails,
  rankProgress,
} from '../src/view/combatCard'
import { combatArt, combatIcon } from '../src/view/combatIcons'
import { describe, skillState } from '../src/view/skills'

test('the action row and inspection rebind to every eligible soldier and back to the commander', () => {
  const { game, hero, blue, left, right } = field(40, { weapon: 'bow' })
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  hero.back = 24
  hero.weapon = undefined
  for (const kind of KINDS) {
    if (TYPES[kind].air) continue
    hero.kind = kind
    const icon = combatIcon('attack', hero)
    const card = describe('attack', f, 0).join(' ')
    assert.ok(combatArt(icon).includes('<path'), kind)
    assert.ok(card.length > 0 && !/undefined|NaN/.test(card), kind)
    assert.ok(bodyHint(hero, false).includes(primaryVerb(kind)), kind)
    if (TYPES[kind].attack === 'heal') {
      const limit = FIELD_HEAL_WINDOW + 's'
      assert.ok(card.includes(limit), kind)
      for (const auto of [true, false]) assert.ok(bodyHint(hero, auto).includes(limit), kind)
    }
    if (TYPES[kind].attack !== 'melee') {
      assert.notEqual(icon, 'attack', kind)
      assert.equal(combatIcon('bash', hero), 'shove', kind)
      assert.ok(card.includes(String(bodyAction(kind, blue).reach)), kind)
    }
    assert.ok(skillState('rush', hero, 0, blue).locked)
    assert.ok(skillState('horn', hero, 0, blue).locked)
    assert.equal(skillState('block', hero, 0, blue).state, 'ready')
  }
  hero.back = 0
  hero.kind = undefined
  hero.weapon = 'bow'
  assert.equal(combatIcon('attack', hero), 'shot')
  assert.equal(combatIcon('bash', hero), 'bash')
  assert.equal(skillState('rush', hero, 0, blue).locked, false)
})

test('a reload persists under defense and ends with the new body', () => {
  const { hero, blue } = field()
  Object.assign(hero, { back: 9, kind: 'outrider', act: 'block', reload: 1.01 })
  assert.equal(combatIcon('attack', hero), 'fire')
  const state = skillState('attack', hero, 0, blue)
  assert.equal(state.state, 'cooling')
  assert.ok(state.badge.startsWith('1.1'))
  assert.ok(state.fill > 0 && state.fill <= 1)
  assert.ok(bodyHint(hero, false).includes(state.badge))
  assert.equal(skillState('block', hero, 0, blue).state, 'active')
  assert.equal(skillState('bash', hero, 0, blue).state, 'ready')
  Object.assign(hero, { kind: 'medic', reload: 0, failure: 'patient' })
  assert.equal(combatIcon('attack', hero), 'treat')
  assert.equal(skillState('attack', hero, 0, blue).state, 'ready')
  assert.ok(bodyHint(hero, false).includes(skillState('attack', hero, 0, blue).reason))
  hero.hp = 0
  assert.ok(skillState('attack', hero, 0, blue).locked)
})

test('a short cooldown stays within a tenth of the current ready time', () => {
  const { hero, blue } = field(40, { specialty: 'assassin' })
  hero.bash = 2.28
  assert.equal(skillState('bash', hero, 0, blue).badge, '2.3')
  hero.bash = 1.02
  assert.equal(skillState('bash', hero, 0, blue).badge, '1.1')
})

test('promotion acknowledgements survive overwritten notices, show each rank once and skip old joins', () => {
  const p = new Promotions()
  assert.equal(p.sample(1, 100, 1, true), 0)
  assert.equal(p.sample(1, 102, 3, true), 2)
  assert.equal(p.sample(1, 104, 3, true), 2)
  assert.equal(p.sample(1, 180, 3, true), 2)
  assert.equal(p.sample(1, 256, 3, true), 3)
  assert.equal(p.sample(1, 333, 3, true), 3)
  assert.equal(p.sample(1, 410, 3, true), 0)
  assert.equal(p.sample(2, 2, 0, true), 0)
  assert.equal(p.sample(2, 4, 1, false), 0)
  assert.equal(p.sample(2, 6, 1, true), 1)
  assert.equal(p.sample(2, 10, 1, false), 0)
  assert.equal(p.sample(2, 18, 1, true), 0)
  assert.equal(p.sample(2, 30, 2, false), 0)
  assert.equal(p.sample(2, 98, 2, false), 0)
  assert.equal(p.sample(2, 116, 2, true), 2)
  assert.equal(p.sample(2, 308, 2, true), 0)
  const { blue } = field()
  blue.mastery = 1
  blue.renown = RANKS[0]
  assert.ok(rankProgress(blue).includes(RANKS[0] + '/' + RANKS[1]))
  assert.ok(rankDetails(blue).join(' ').includes('J'))
})

test('a soldier card reflects an active siege landmark, its outage and its return', () => {
  const { game, b, hero, blue, left, right } = field()
  Object.assign(hero, { back: 18, slot: 8, kind: 'catapult', hp: 40 })
  Object.assign(blue, { phase: 3, era: 3, primary: 'industry', secondary: 'arcane', path: 'modern' })
  const landmark = b.land.add(0, -1, 'enchant', { x: 500, y: 700 }, true)
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  const card = () => describe('attack', f, 0).join(' ')
  const active = card()
  assert.ok(active.includes('84'))
  assert.ok(active.includes('1.37'))
  landmark.down = 5
  assert.ok(card().includes('55'))
  assert.ok(card().includes('119'))
  landmark.down = 0
  assert.equal(card(), active)
})

test('actor-bound windups disable defense, a shell from an old body does not', () => {
  const { game, b, hero, blue, left, right } = field()
  Object.assign(hero, { back: 14, slot: 8, kind: 'wizard', reload: 3.42 })
  b.zones.push({
    x: 300,
    y: 300,
    tx: 400,
    ty: 400,
    owner: 0,
    kind: 'spell',
    radius: 64,
    source: 8,
    player: true,
    left: 0.6,
    total: 1.11,
  })
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  const lock = bodyLock(f, 0)
  assert.ok(lock.includes('0.6'))
  assert.ok(skillState('dash', hero, 0, blue, lock).locked)
  assert.ok(skillState('attack', hero, 0, blue, lock).badge.startsWith('3.5'))
  b.zones[0].source = 9
  assert.equal(bodyLock(f, 0), '')
  b.zones[0].source = 8
  b.zones[0].kind = 'shell'
  assert.equal(bodyLock(f, 0), '')
  assert.equal(skillState('block', hero, 0, blue, bodyLock(f, 0)).locked, false)
  b.zones[0].kind = 'volley'
  b.zones[0].player = undefined
  hero.kind = 'archer'
  assert.ok(bodyLock(f, 0).includes('0.6'))
  hero.stun = 0.31
  assert.ok(bodyLock(f, 0).includes('0.4'))
})
