import test from 'node:test'
import assert from 'node:assert/strict'
import { BASH_STYLES } from '../src/game/content'
import { SKILLS } from '../src/game/skillRules'
import { attackShape } from '../src/game/weapons'
import { footprints, styleAction } from '../src/view/bashStyle'
import { describe, skillState } from '../src/view/skills'
import { field } from './fixture'

test('all Q diagrams and cards use the actual combat reach and full arc on one scale', () => {
  const { game, blue, hero, left, right } = field(100)
  blue.mastery = 2
  const preview = footprints(hero)
  assert.deepEqual(
    preview.map((p) => p.style),
    BASH_STYLES,
  )
  let scale = 0
  for (const { style, path, reach, arc } of preview) {
    blue.bashStyle = style
    const actual = attackShape(hero, 'bash', style)
    const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
    const text = describe('bash', f, 0).join(' ')
    assert.equal(reach, +actual.reach.toFixed(1))
    assert.equal(arc, Math.round((actual.arc * 180) / Math.PI) + '°')
    assert.ok(text.includes('Reach ' + reach) && text.includes(arc), text)
    const [originX, originY, leftX, leftY, radius] = path.match(/[\d.]+/g)!.map(Number)
    scale ||= radius / actual.reach
    assert.ok(Math.abs(radius - actual.reach * scale) < 0.02)
    assert.ok(Math.abs(2 * Math.atan2(originX - leftX, originY - leftY) - actual.arc) < 0.001)
  }
})

test('the picker reviews only a new, currently legal style for this commander life', () => {
  const { hero, blue } = field(100)
  const apply = () => styleAction(hero, blue, 350, 'thrust')
  blue.mastery = 1
  assert.equal(apply(), undefined)
  blue.mastery = 2
  blue.styleAt = 351
  assert.equal(apply(), undefined)
  blue.styleAt = 350
  hero.act = 'windup'
  assert.equal(apply(), undefined)
  hero.act = 'idle'
  hero.bash = 1
  assert.deepEqual(apply(), { life: hero.life, style: 'thrust' })
  assert.equal(hero.bash, 1)
  blue.bashStyle = 'thrust'
  assert.equal(apply(), undefined)
  assert.deepEqual(styleAction(hero, blue, 350, 'standard'), { life: hero.life, style: 'standard' })
  blue.bashStyle = 'sweep'
  hero.back = 30
  assert.equal(apply(), undefined)
  hero.back = 0
  hero.hp = 0
  assert.equal(apply(), undefined)
})

test('J distinguishes both expiring openings from cooldowns and the loaded E slot', () => {
  const { hero, blue } = field()
  blue.mastery = 3
  blue.riposte = 190
  blue.rallyStrike = 460
  blue.asset = 'device'
  blue.assetSlot = -1
  const card = (tick: number) => skillState('attack', hero, tick, blue)
  assert.match(card(100).reason, /Riposte 1\.5s.*Rally strike 6s/)
  assert.equal(card(189).corner, '↪+1')
  assert.equal(card(190).corner, '+1')
  assert.equal(card(459).state, 'boost')
  assert.equal(card(460).state, 'ready')
  assert.equal(skillState('rush', hero, 100, blue).state, 'loaded')
  blue.rallyStrike = undefined
  assert.equal(card(100).corner, '↪')
  hero.back = 20
  assert.equal(card(100).corner, '')
  assert.notEqual(card(100).state, 'boost')
})

test('earned actions explain the actual tap, guard, dodge and weapon-specific horn benefits', () => {
  const { game, blue, hero, left, right } = field()
  blue.mastery = 3
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  for (const skill of ['attack', 'block', 'dash'] as const) {
    const text = describe(skill, f, 0).join(' ')
    assert.ok(
      text.includes('Riposte') &&
        text.includes(SKILLS.riposteTime + 's') &&
        text.includes('+' + SKILLS.ripostePush),
      text,
    )
  }
  for (const [weapon, benefit] of [
    ['sword', 'Arc +25%'],
    ['greatsword', 'Arc +25%'],
    ['axes', 'Arc +25%'],
    ['hammer', 'Arc +25%'],
    ['spear', 'Reach +25%'],
    ['bow', 'Pierce within range'],
  ] as const) {
    hero.weapon = weapon
    for (const skill of ['attack', 'horn'] as const) {
      const text = describe(skill, f, 0).join(' ')
      assert.ok(text.includes('Rally strike') && text.includes('50%') && text.includes(benefit), text)
    }
  }
})
