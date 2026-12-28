import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import {
  ARMORS,
  BASH_STYLES,
  CLASSES,
  TYPES,
  WEAPONS,
  type Loadout,
  type BashStyle,
} from '../src/game/content'
import { Button, CAMPS, CAMP_RADIUS, MOVES, PARRY, RETURN_TIME, neutral, type Input } from '../src/game/model'
import { clearContact, pushBack, rallyShape, rallyWindow, readyJ } from '../src/game/mastery'
import { legalPayload, mutation, type Packet } from '../src/game/delivery'
import { attackShape } from '../src/game/weapons'
import { cooldown, RANKS, SKILLS, strikePower, styleBlock } from '../src/game/skillRules'
import { cleanInput, pack, unpack } from '../src/game/wire'
import { promotionLine, rankDetails, rankProgress } from '../src/view/combatCard'

test('each exact threshold has a persistent cause independent of the stinger and civilization', () => {
  const { game, b, hero, blue, tick } = field()
  for (const [j, threshold] of RANKS.entries()) {
    tick()
    b.earn(hero, threshold - blue.renown - 1)
    assert.equal(blue.mastery, j)
    assert.match(rankProgress(blue), new RegExp(threshold - 1 + '/' + threshold))
    const horn = blue.horn
    b.earn(hero, 1, 'parry')
    assert.equal(blue.mastery, j + 1)
    assert.equal(blue.horn, Math.min(100, horn + 7))
    b.say(0, 'siteReward')
    assert.equal(blue.note, 'siteReward')
    assert.equal(blue.era, 0)
    assert.equal(blue.points, 0)
    assert.deepEqual(blue.promotions?.[j], [game.tick, 1, 'parry'])
    const team = unpack(pack(game)).basin!.teams[0]
    assert.deepEqual(team.promotions, blue.promotions)
    assert.match(promotionLine(j + 1, team), /Parry \+1|招架 \+1/)
    assert.match(rankDetails(team).join(' '), /Parry \+1|招架 \+1/)
  }
})

test('one large award can explain all promotions and invalid histories are rejected', () => {
  const { game, b, hero, blue } = field()
  b.earn(hero, RANKS[2], 'rescue')
  assert.equal(blue.renown, RANKS[2])
  assert.equal(blue.horn, 100)
  assert.equal(blue.mastery, 3)
  assert.deepEqual(unpack(pack(game)).basin!.teams[0].promotions, Array(3).fill([0, RANKS[2], 'rescue']))
  for (const bad of [
    [],
    [[0, RANKS[2], 'rescue']],
    ...[[1, 1, 'strike'], [0, 0, 'strike'], [0, 1, 'html'], [0, 1, 'beast', {}], null].map((entry) =>
      Array(3).fill(entry),
    ),
  ]) {
    blue.promotions = bad
    assert.throws(() => unpack(pack(game)), /Bad frame/)
  }
})

function arena(plan: Partial<Loadout> = {}) {
  const f = field(40, plan)
  f.b.creatures = []
  Object.assign(f.hero, { x: 920, y: 760, dir: 0, invuln: 0 })
  const near = f.right[0],
    far = f.right[1]
  for (const [j, u] of [near, far].entries())
    Object.assign(u, {
      x: f.hero.x + 40 + j * 22,
      y: f.hero.y,
      dir: Math.PI,
      kind: 'beast',
      hp: TYPES.beast.hp,
      wait: 2,
    })
  const prime = () => {
    if (!f.blue.mastery) f.b.earn(f.hero, RANKS[0])
    Object.assign(f.hero, { act: 'block', time: 0, parry: 0, invuln: 0 })
    assert.equal(f.game.hitHero(f.hero, { x: near.x, y: near.y }, 14, 2, 'projectile'), 'parry')
    f.hero.act = 'idle'
  }
  return { ...f, near, far, prime }
}

test('Riposte requires a perfect K and rank II, including a parry that crosses the threshold', () => {
  for (const before of [0, RANKS[0] - 3, RANKS[0], RANKS[2]]) {
    const { b, game, hero, near, blue } = arena()
    if (before) b.earn(hero, before)
    Object.assign(hero, { act: 'block', time: PARRY })
    assert.equal(game.hitHero(hero, near, 20, 0, 'projectile'), 'block')
    assert.equal(blue.riposte, undefined)
    hero.time = 0
    assert.equal(game.hitHero(hero, near, 20, 0, 'projectile'), 'parry')
    assert.equal(blue.riposte, before + 3 >= RANKS[0] ? 90 : undefined)
    assert.equal(blue.parries, 1)
  }
})

test('Space needs incoming damage, an actual dash and no passive grace, immunity or friendly fire', () => {
  for (const mode of ['evade', 'empty', 'spawn', 'after', 'zero', 'friendly', 'grace', 'end', 'troop']) {
    const { b, game, hero, blue, input, tick, near, left } = arena()
    b.earn(hero, RANKS[0])
    if (mode === 'spawn') hero.invuln = 1.2
    if (mode === 'grace') game.hitHero(hero, near, 2, 0)
    input({ dx: 1, press: Button.dash })
    tick()
    if (mode === 'end') hero.time = SKILLS.dodgeTime
    if (mode === 'after') tick(11)
    if (mode !== 'empty') {
      const source = mode === 'friendly' ? left[0] : near
      assert.equal(
        game.hitHero(
          hero,
          source,
          mode === 'zero' ? 0 : 8,
          0,
          mode === 'grace' || mode === 'troop' ? undefined : 'chop',
        ),
        'evade',
      )
    }
    const grant = mode === 'evade' || mode === 'troop'
    assert.equal(blue.riposte, grant ? 91 : undefined, mode)
    if (grant) {
      game.tick++
      game.hitHero(hero, near, 8, 0, 'chop')
      assert.equal(blue.riposte, 91, 'multiple hits during one roll grant a single window')
      assert.equal(blue.renown, RANKS[0])
    }
  }
})

test('a canceled windup, guard, Q, E and heavy never consume the charge, but a missed J does', () => {
  const { b, game, hero, blue, input, tick, prime } = arena()
  prime()
  input({ aim: 0, press: Button.attack })
  tick(2)
  assert.equal(hero.act, 'light')
  input({ aim: 0, press: Button.block, held: Button.block })
  tick(10)
  assert.equal(hero.act, 'block')
  assert.equal(game.releases.length, 0)
  for (const move of ['bash', 'rush', 'heavy'] as const) {
    hero.dir = Math.PI
    b.fight.strike(hero, move, 0)
    assert.equal(readyJ(hero, blue, game.tick), 1)
  }
  b.fight.strike(hero, 'light', 0)
  assert.equal(readyJ(hero, blue, game.tick), 0)
  assert.equal(game.releases.at(-1)?.technique, 1)
  assert.equal(game.releases.at(-1)?.outcome, 'miss')
  assert.equal(game.releases.at(-1)?.riposte, undefined)
  assert.equal(unpack(pack(game)).releases.at(-1)?.technique, 1)
})

test('the exclusive 90 tick deadline is checked at release, including while winding', () => {
  for (const release of [89, 90, 91]) {
    const { hero, game, tick, input, blue, prime } = arena()
    prime()
    hero.invuln = 0
    game.tick = release - MOVES.light.wind * 60
    input({ aim: Math.PI, press: Button.attack })
    tick(MOVES.light.wind * 60)
    assert.equal(game.tick, release)
    assert.equal(blue.riposte, undefined)
    assert.equal(game.releases.at(-1)?.technique, release < 90 ? 1 : undefined)
  }
})

for (const weapon of WEAPONS)
  test(weapon + ' pushes only the first survivor along the aim, no extra damage or stagger', () => {
    const swings = [false, true].map((charged) => {
      const { b, game, hero, near, far, blue, prime } = arena({ weapon })
      if (charged) prime()
      near.y += 5
      const power = strikePower(hero, 'light', blue, game.tick)
      b.fight.strike(hero, 'light', 0)
      const mark = game.releases.at(-1)
      if (charged) {
        assert.deepEqual(mark?.riposte, { x: 960, y: 765 })
        assert.equal(mark?.technique, 1)
        assert.equal(blue.riposte, undefined)
        assert.equal(mark?.variant, weapon === 'bow' ? 'arrow' : 'slash')
        assert.deepEqual(unpack(pack(game)).releases.at(-1)?.riposte, mark?.riposte)
      }
      return { x: near.x, y: near.y, hp: near.hp, power, stun: near.stun, other: [far.x, far.hp, far.stun] }
    })
    const [first, second] = swings
    assert.ok(Math.abs(second.x - first.x - SKILLS.ripostePush) < 1e-6)
    assert.deepEqual({ ...first, x: 0 }, { ...second, x: 0 })
  })

test('Auto uses the same release as J without opening a panel', () => {
  const { game, input, blue, prime } = arena()
  prime()
  input({ auto: true })
  for (let i = 0; i < 8; i++) game.advance()
  assert.equal(blue.riposte, undefined)
  assert.equal(game.releases.length, 1)
  assert.ok(game.releases[0].riposte)
  assert.equal(
    game.fx.some((e) => e.kind === 'light' && e.side === 0),
    false,
  )
})

test('death cancels the window, keeps renown and never grants it to another body', () => {
  const { game, b, hero, blue, tick, prime } = arena()
  prime()
  const before = blue.renown
  for (let i = 0; i < 2; i++) {
    hero.hp = 0
    tick()
    assert.ok(hero.back > 0)
    assert.ok(hero.slot >= 0)
    assert.equal(blue.riposte, undefined)
    b.earn(hero, 10, 'parry')
    assert.equal(blue.renown, before)
    assert.equal(readyJ(hero, blue, game.tick), 0)
  }
  tick(60 * RETURN_TIME)
  assert.equal(hero.back, 0)
  assert.equal(blue.renown, before)
  assert.equal(blue.mastery, 1)
  assert.equal(blue.riposte, undefined)
  assert.equal(field().blue.promotions, undefined)
})

test('Riposte cannot pass a front shield, commander, major or wall, or seek a second target on a kill', () => {
  for (const first of ['shield', 'hero', 'major', 'kill', 'wall']) {
    const { b, game, hero, near, far, rival, prime } = arena()
    prime()
    if (first === 'shield') near.kind = 'shield'
    if (first === 'major') near.kind = 'tank'
    if (first === 'hero') Object.assign(rival, { x: hero.x + 28, y: hero.y })
    if (first === 'kill') near.hp = 1
    if (first === 'wall') b.land.add(1, -1, 'tower', { x: hero.x + 18, y: hero.y }, true)
    b.fight.strike(hero, 'light', 0)
    assert.equal(game.releases.at(-1)?.riposte, undefined, first)
    assert.ok(far.x < 990, first)
  }
})
test('an opening cannot cross either camp or push a soldier into the rim between army ticks', () => {
  const { b, hero, near } = arena()
  for (const camp of CAMPS) {
    Object.assign(hero, { x: camp.x - 130, y: camp.y })
    Object.assign(near, { x: camp.x + 90, y: camp.y })
    assert.equal(clearContact(b, hero, near), false)
    near.x = camp.x - CAMP_RADIUS + 3
    assert.equal(clearContact(b, hero, near), false)
    near.x = camp.x - CAMP_RADIUS - 14
    assert.equal(clearContact(b, hero, near), true)
    assert.ok(pushBack(b, near, 0))
    assert.ok(camp.x - near.x >= CAMP_RADIUS + 4)
    assert.equal(pushBack(b, near, 0), false)
    assert.equal(pushBack(b, near, Math.PI), true)
  }
})

test('public snapshots reject forged riposte charges, role changes and invalid contact marks', () => {
  const { game, b, hero, blue, prime } = arena()
  blue.riposte = 90
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  prime()
  assert.equal(unpack(pack(game, 1)).basin!.teams[0].riposte, 90)
  blue.riposte = 91
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  blue.riposte = 90
  b.fight.strike(hero, 'light', 0)
  const r = game.releases.at(-1)!
  const valid = { ...r }
  for (const invalid of [
    { technique: 0 },
    { technique: 4 },
    { technique: undefined },
    { technique: 2 },
    { riposte: { x: -900, y: 10 } },
    { kind: 'warrior', slot: 1 },
    { variant: 'pierce' },
  ]) {
    Object.assign(r, valid, invalid)
    assert.throws(() => unpack(pack(game)), /Bad frame/)
  }
})

test('rank III replaces the passive defense, standard is the default, previews match live Q', () => {
  const { hero, b, game, blue, near } = arena({ armor: 'mail' })
  assert.equal(blue.bashStyle, undefined)
  b.earn(hero, RANKS[1])
  const before = hero.hp
  game.hitHero(hero, near, 100, 0, 'light')
  assert.equal(before - hero.hp, 100)
  const standard = attackShape(hero, 'bash')
  for (const style of BASH_STYLES) {
    const q = attackShape(hero, 'bash', style)
    const [reach, arc] = style === 'sweep' ? [0.8, 1.3] : style === 'thrust' ? [1.4, 0.55] : [1, 1]
    assert.deepEqual(q, { ...standard, reach: standard.reach * reach, arc: standard.arc * arc })
    assert.deepEqual(attackShape({ ...hero, back: 1, kind: 'warrior' }, 'bash', style), standard)
    assert.deepEqual(attackShape(hero, 'heavy', style), attackShape(hero, 'heavy'))
  }
})

test('styles change real contacts, with the same push, cap, interrupt and damage rules', () => {
  const sample = (style: BashStyle, d: number, angle: number) => {
    const { hero, b, near, far, blue } = arena({ specialty: 'ranger' })
    b.earn(hero, RANKS[1])
    blue.bashStyle = style
    near.x = hero.x + d * Math.cos(angle)
    near.y = hero.y + d * Math.sin(angle)
    far.x += 300
    const before = near.hp
    b.fight.strike(hero, 'bash', 0)
    const hit = before > near.hp
    if (hit) {
      assert.equal(before - near.hp, MOVES.bash.damage)
      assert.equal(near.stun, SKILLS.bashStun)
    }
    return hit
  }
  assert.deepEqual(
    BASH_STYLES.map((s) => sample(s, 44, 1.43)),
    [false, true, false],
  )
  assert.deepEqual(
    BASH_STYLES.map((s) => sample(s, 60, 0)),
    [true, false, true],
  )
  assert.deepEqual(
    BASH_STYLES.map((s) => sample(s, 84, 0)),
    [false, false, true],
  )
  for (const style of BASH_STYLES) {
    const { hero, b, right, blue } = arena()
    b.earn(hero, RANKS[1])
    blue.bashStyle = style
    const group = right.slice(0, 10)
    for (const [i, u] of group.entries())
      Object.assign(u, { x: hero.x + 30 + i, y: hero.y, kind: 'beast', hp: 86 })
    b.fight.strike(hero, 'bash', 0)
    assert.equal(group.filter((u) => u.hp < 86).length, 6)
  }
})

test('Q cannot hit a longer, wider or shorter structure sector or extend camp damage', () => {
  const post = (style: BashStyle, d: number, angle: number) => {
    const { hero, b, blue } = arena()
    b.earn(hero, RANKS[1])
    blue.bashStyle = style
    const tower = b.land.add(
      1,
      -1,
      'barracks',
      { x: hero.x + d * Math.cos(angle), y: hero.y + d * Math.sin(angle) },
      true,
    )
    const before = tower.hp
    b.fight.strike(hero, 'bash', 0)
    return before - tower.hp
  }
  const camp = (style: BashStyle, d: number) => {
    const { hero, b, game, blue } = arena()
    b.earn(hero, RANKS[1])
    blue.bashStyle = style
    Object.assign(hero, { x: CAMPS[1].x - CAMP_RADIUS - d, y: CAMPS[1].y })
    game.exposed[1] = true
    const before = game.camps[1]
    b.fight.strike(hero, 'bash', 0)
    return before - game.camps[1]
  }
  for (const d of [40, 60, 70, 80, 90, 100]) {
    for (const a of [0, 1.1, 1.55]) assert.equal(new Set(BASH_STYLES.map((s) => post(s, d, a))).size, 1)
    assert.equal(new Set(BASH_STYLES.map((s) => camp(s, d))).size, 1)
  }
  assert.ok(post('sweep', 60, 0) > 0)
  assert.ok(camp('sweep', 60) > 0)
  assert.equal(camp('thrust', 70), 0)
})

test('style commands are reliable, validated, life-bound and cannot bundle another order', () => {
  const { hero, b, game, tick, blue } = arena()
  const cmd: Input = { ...neutral(), style: { life: hero.life, style: 'sweep' } }
  assert.ok(mutation(cmd))
  assert.ok(legalPayload(cmd, cleanInput(cmd), 1))
  assert.ok(!legalPayload(cmd, cleanInput(cmd), 0))
  for (const choice of [
    null,
    {},
    { style: 'bad', life: 0 },
    { style: 'sweep', life: -1 },
    { style: 'sweep', life: 0.1 },
    { style: 'thrust', life: 1, targets: [7] },
  ]) {
    const bad = { ...cmd, style: choice } as Input
    assert.ok(!legalPayload(bad, cleanInput(bad), 1))
  }
  for (const extra of [
    { order: 'follow' },
    { interact: true },
    { pin: true },
    { edit: -1 },
    { dispatch: true },
  ]) {
    assert.equal(cleanInput({ ...cmd, ...extra } as Input), null)
  }
  const packet: Packet = { round: game.round, sample: 1, tick: game.tick, id: 1, life: hero.life, cmd }
  const receive = (p: Packet) => game.receive(0, p, cleanInput(p.cmd))
  receive(packet)
  tick()
  assert.equal(game.seats[0].ack.recent[0][2], 'styleLocked')
  b.earn(hero, RANKS[1])
  const valid = { ...packet, sample: 2, id: 2 }
  receive(valid)
  receive({ ...valid, retry: true })
  tick()
  assert.equal(blue.bashStyle, 'sweep')
  assert.equal(game.seats[0].ack.last, 2)
  assert.equal(game.seats[0].ack.recent[1][2], 'styleSet')
  const replay = unpack(pack(game))
  assert.equal(replay.basin!.teams[0].bashStyle, 'sweep')
  receive({ ...packet, id: 3, sample: 3, cmd: { ...cmd, style: { life: hero.life + 1, style: 'thrust' } } })
  tick()
  assert.equal(game.seats[0].ack.recent[2][2], 'styleLife')
  assert.equal(blue.bashStyle, 'sweep')
})

test('direct hits and misses lock Q selection until the exact deadline, toggling cannot reset anything', () => {
  const { hero, b, game, near, input, tick, blue } = arena()
  b.earn(hero, RANKS[1])
  const choose = (style: BashStyle) => {
    input({ style: { life: hero.life, style } })
    tick()
  }
  choose('sweep')
  assert.equal(blue.bashStyle, 'sweep')
  game.hitHero(hero, near, 5, 0, 'chop')
  assert.equal(blue.styleAt, game.tick + 300)
  game.tick += 298
  choose('thrust')
  assert.equal(blue.bashStyle, 'sweep')
  assert.equal(blue.note, 'styleCombat')
  hero.bash = 1.4
  hero.rush = 2.5
  choose('thrust')
  assert.equal(blue.bashStyle, 'thrust')
  assert.ok(hero.bash > 1.3 && hero.rush > 2.4)
  choose('standard')
  assert.equal(blue.bashStyle, 'standard')
  hero.dir = Math.PI
  b.fight.strike(hero, 'heavy', 0)
  assert.equal(blue.styleAt, game.tick + 300)
  assert.equal(styleBlock(hero, blue, game.tick), 'combat')
})

test('pending or simultaneous attacks, death and controlled bodies cannot swap Q. Return restores selection', () => {
  const { hero, b, game, input, tick, blue } = arena()
  b.earn(hero, RANKS[1])
  const style = { life: hero.life, style: 'sweep' } as const
  input({ style })
  input({ press: Button.attack })
  tick()
  assert.equal(blue.note, 'styleBusy')
  assert.equal(blue.bashStyle, undefined)
  input({ style })
  tick()
  assert.equal(blue.bashStyle, undefined)
  hero.act = 'idle'
  input({ style })
  tick()
  assert.equal(blue.bashStyle, undefined)
  assert.equal(blue.note, 'styleCombat')
  game.tick += 300
  input({ style })
  tick()
  assert.equal(blue.bashStyle, 'sweep')
  hero.hp = 0
  tick()
  assert.equal(styleBlock(hero, blue, game.tick), 'commander')
  input({ style: { life: hero.life, style: 'standard' } })
  tick()
  assert.equal(blue.bashStyle, 'sweep')
  tick(60 * RETURN_TIME)
  assert.equal(hero.back, 0)
  assert.equal(blue.bashStyle, 'sweep')
  input({ style: { ...style, style: 'standard' } })
  tick()
  assert.equal(blue.bashStyle, 'sweep')
  assert.equal(field().blue.bashStyle, undefined)
})

test('Q sends the used footprint even when ambient effects fill the frame', () => {
  for (const [id, style] of BASH_STYLES.entries()) {
    const { hero, game, b, blue, input } = arena()
    b.earn(hero, RANKS[1])
    blue.bashStyle = style
    hero.chain = 2
    for (let i = 0; i < 60; i++) game.emit('siege', 1, hero)
    input({ press: Button.bash })
    for (let i = 0; i < 3; i++) game.advance()
    const frame = unpack(pack(game, 1))
    assert.equal(frame.fx.length, 60)
    assert.equal(frame.fx.find((f) => f.kind === 'bash')?.amount, id)
    assert.equal(frame.basin!.teams[0].bashStyle, style)
  }
})

test('all 90 starting kits keep their original timings and specialty damage through rank IV', () => {
  for (const weapon of WEAPONS)
    for (const armor of ARMORS)
      for (const specialty of CLASSES) {
        const { b, hero, blue } = arena({ weapon, armor, specialty })
        const kit = () => [
          ...(['light', 'heavy', 'bash', 'rush'] as const).map((move) => strikePower(hero, move, blue, 1)),
          ...(['bash', 'rush', 'dash', 'horn'] as const).map((key) => cooldown(key, hero, blue)),
        ]
        const first = kit()
        b.earn(hero, RANKS[2])
        assert.deepEqual(kit(), first, JSON.stringify(blue.plan))
      }
})

test('R is still earned. Its timed strike needs rank IV, no soldier and the actual horn', () => {
  for (const rank of [0, ...RANKS]) {
    const { game, b, hero, blue, input, tick } = arena()
    if (rank) b.earn(hero, rank)
    blue.horn = 99
    input({ press: Button.horn })
    tick()
    assert.equal(blue.rallyStrike, undefined)
    assert.equal(hero.buff, 0)
    blue.horn = 100
    input({ press: Button.horn })
    tick()
    const end = rank === RANKS[2] ? game.tick + 360 : undefined
    assert.equal(blue.rallyStrike, end)
    assert.equal(blue.horn, 0)
    assert.equal(hero.buff, SKILLS.hornDuration)
    assert.equal(unpack(pack(game, 1)).basin!.teams[0].rallyStrike, end)
    blue.horn = 100
    input({ press: Button.horn })
    tick(2)
    assert.equal(blue.rallyStrike, end)
    assert.equal(blue.horn, 100)
    hero.hp = 0
    tick()
    assert.ok(hero.back > 0)
    assert.equal(blue.rallyStrike, undefined)
    hero.horn = 0
    assert.equal(b.horn(hero), false)
    assert.equal(blue.horn, 100)
  }
})

test('Rally ends at six seconds and spends on a miss. Q, heavy, E and guard leave the boost intact', () => {
  for (const until of [359, 360]) {
    const { b, game, hero, input, blue, tick } = arena()
    b.earn(hero, RANKS[2])
    input({ press: Button.horn })
    tick()
    const end = blue.rallyStrike
    hero.dir = Math.PI
    for (const move of ['heavy', 'bash', 'rush'] as const) b.fight.strike(hero, move, 0)
    assert.equal(blue.rallyStrike, end)
    input({ press: Button.attack })
    tick(2)
    input({ press: Button.block })
    tick()
    assert.equal(blue.rallyStrike, end)
    assert.ok(hero.buff > 5)
    game.tick = until - 6 + 1
    hero.act = 'idle'
    input({ aim: Math.PI, press: Button.attack })
    tick(6)
    assert.equal(game.releases.at(-1)?.technique, until === 359 ? 2 : undefined)
    assert.equal(blue.rallyStrike, undefined)
  }
})

for (const weapon of WEAPONS)
  test('Rally extends ' + weapon + ' once. Extra contact neither displaces nor fuels either meter', () => {
    const { b, game, hero, blue, near, far, right, prime } = arena({ weapon })
    b.earn(hero, RANKS[2])
    prime()
    assert.ok(b.horn(hero))
    const basic = attackShape(hero, 'light')
    const shape = rallyShape(hero)
    const arrow = weapon === 'bow'
    const spear = weapon === 'spear'
    assert.equal(shape.reach, basic.reach * (spear ? 1.25 : 1))
    assert.equal(shape.arc, basic.arc * (!spear && !arrow ? 1.25 : 1))
    const angle = arrow || spear ? 0 : basic.arc * 0.5 * 1.19
    const reach = arrow ? 200 : spear ? 142 : basic.reach
    const target = { x: hero.x + Math.cos(angle) * reach, y: hero.y + Math.sin(angle) * reach }
    Object.assign(far, target)
    Object.assign(right[2], { ...target, x: target.x + 1, y: target.y + 1, kind: 'beast', hp: 86 })
    const before = blue.renown
    const expected = strikePower(hero, 'light', blue, game.tick)
    b.fight.strike(hero, 'light', 0)
    const mark = game.releases.at(-1)!
    assert.equal(mark.technique, 3)
    assert.deepEqual(mark.riposte, { x: 960, y: 760 })
    assert.deepEqual(mark.secondary, target)
    assert.equal(near.hp, 86 - expected)
    assert.equal(far.hp, 86 - Math.round(expected * 0.5))
    assert.equal(right[2].hp, 86)
    assert.equal(far.stun, 0)
    assert.deepEqual({ x: far.x, y: far.y }, target)
    assert.equal(blue.renown, before + 1)
    assert.equal(blue.horn, 7)
    assert.equal(readyJ(hero, blue, game.tick), 0)
    if (arrow) assert.equal(mark.endX, 960)
    else assert.deepEqual([mark.arc, mark.radius], [shape.arc, shape.reach])
    const r = unpack(pack(game, 1)).releases.at(-1)!
    assert.equal(r.technique, 3)
    assert.ok(r.riposte && r.secondary)
    const remaining = far.hp
    b.fight.strike(hero, 'light', 0)
    assert.equal(far.hp, remaining)
  })

test('a lethal additional hit counts exactly once, without renown, horn charge or attack chaining', () => {
  const { b, game, hero, near, far, blue, right } = arena({ weapon: 'bow' })
  b.earn(hero, RANKS[2])
  assert.ok(b.horn(hero))
  Object.assign(right[2], { x: hero.x + 100, y: hero.y })
  const untouched = right[2].hp
  far.hp = 1
  b.fight.strike(hero, 'light', 0)
  assert.ok(near.hp > 0)
  assert.equal(far.hp, 0)
  assert.ok(far.rest > 0)
  assert.equal(hero.kills, 1)
  assert.equal(blue.renown, RANKS[2] + 1)
  assert.equal(blue.horn, 7)
  assert.equal(right[2].hp, untouched)
  assert.ok(game.releases[0].secondary)
})

test('only an ordinary lead hit opens Rally, never a shield, commander, major, air unit or structure', () => {
  for (const first of [
    'shield',
    'commander',
    'tank',
    'interceptor',
    'wall',
    'alone',
    'beyond',
    'airTarget',
    'blocked',
    'camp',
  ]) {
    const { b, game, hero, near, far, rival } = arena({ weapon: 'bow' })
    b.earn(hero, RANKS[2])
    assert.ok(b.horn(hero))
    near.x = hero.x + 55
    far.x = hero.x + 170
    if (first === 'shield' || first === 'tank' || first === 'interceptor') near.kind = first
    if (first === 'commander') Object.assign(rival, { x: hero.x + 78, y: hero.y })
    if (first === 'alone') near.y += 150
    if (first === 'wall') b.land.add(1, -1, 'tower', { x: hero.x + 100, y: hero.y }, true)
    if (first === 'airTarget') far.kind = 'scout'
    if (first === 'beyond') far.x = hero.x + 280
    if (first === 'blocked') far.kind = 'shield'
    if (first === 'camp') {
      Object.assign(hero, { x: CAMPS[1].x - 180, y: CAMPS[1].y })
      Object.assign(near, { x: hero.x + 50, y: hero.y })
      Object.assign(far, { x: hero.x + 263, y: hero.y })
      game.exposed[1] = true
    }
    const camp = game.camps[1]
    b.fight.strike(hero, 'light', 0)
    assert.equal(game.releases.at(-1)?.technique, 2)
    assert.equal(game.releases.at(-1)?.secondary, undefined, first)
    assert.equal(game.camps[1], camp, first)
    if (first !== 'alone') assert.equal(far.hp, 86, first)
  }
})

test('the horn suggestion reads the current direction and ground formation without changing either', () => {
  const { hero, right, near, far, b, blue } = arena({ weapon: 'bow' })
  b.earn(hero, RANKS[2])
  const before = JSON.stringify({ hero, right, blue })
  assert.equal(rallyWindow(hero, right), true)
  assert.equal(before, JSON.stringify({ hero, right, blue }))
  hero.dir = Math.PI
  assert.equal(rallyWindow(hero, right), false)
  hero.dir = 0
  for (const kind of ['shield', 'tank', 'scout'] as const) {
    far.kind = kind
    assert.equal(rallyWindow(hero, right), false)
  }
  far.kind = 'beast'
  hero.weapon = 'spear'
  assert.equal(rallyWindow(hero, right), false, 'two ordinary contacts already fit')
  far.x = hero.x + 135
  assert.equal(rallyWindow(hero, right), true, 'one more in extended range')
  near.hp = 0
  assert.equal(rallyWindow(hero, right), false)
  hero.back = 5
  near.hp = 25
  assert.equal(rallyWindow(hero, right), false)
})

test('a simultaneous Berserker heavy can trade but cannot heal a defeated commander back to life', () => {
  const { hero, rival, b, red, blue, tick } = field()
  b.creatures = []
  red.plan.specialty = 'berserker'
  Object.assign(hero, { invuln: 0, x: 945, y: 550, act: 'heavy', time: 0.46, dir: 0 })
  Object.assign(rival, { hp: 1, invuln: 0, x: 987, y: 550, act: 'heavy', time: 0.46, dir: Math.PI })
  const before = hero.hp
  tick()
  assert.ok(hero.hp < before)
  assert.equal(blue.gain, 'commanderDown')
  assert.equal(rival.downs, 1)
  assert.ok(rival.back > 0)
  assert.equal(red.rageUntil, 0)
})

test('Practice can release its equipped Q between Auto attacks, at the real reach and cooldown', () => {
  for (const style of ['sweep', 'thrust'] as const) {
    const { b, hero, rival, game, red } = field()
    b.creatures = []
    b.earn(rival, RANKS[1])
    red.bashStyle = style
    const d = attackShape(rival, 'bash', style).reach - 2
    Object.assign(hero, { x: 1400, y: 915, invuln: 0 })
    Object.assign(rival, { x: 1400 + d, y: 915, act: 'light', time: 0.35, dir: Math.PI, invuln: 0 })
    for (let i = 0; i < 3; i++) game.advance(true)
    assert.equal(game.fx.find((e) => e.kind === 'bash' && e.side === 1)?.amount, style === 'sweep' ? 1 : 2)
    assert.ok(hero.hp < 600)
    assert.ok(rival.bash > 2.9)
    assert.ok(red.styleAt! >= 300)
    assert.equal(red.bashStyle, style)
  }
})
