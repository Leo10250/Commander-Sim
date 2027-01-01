import test from 'node:test'
import assert from 'node:assert/strict'
import { buildingRadius } from '../src/game/map'
import { field } from './fixture'
import { patient } from '../src/game/specialists'
import { FIELD_HEAL_WINDOW, KINDS, TYPES, type Kind } from '../src/game/content'
import {
  Button,
  CAMPS,
  FIELD,
  RETURN_TIME,
  RELEASE_TICKS,
  neutral,
  type Input,
  type Release,
} from '../src/game/model'
import { PROTOCOL, legalPayload, type Packet } from '../src/game/delivery'
import { RANKS } from '../src/game/skillRules'
import { cleanInput, pack, packSeats, unpack } from '../src/game/wire'
import { bodyAction, controlledSpeed, ramPower } from '../src/game/weapons'

// Open ground on seed 377 keeps the movement checks free of trail and woodland modifiers.
const start = { x: 1100, y: 930 }
const place = (d: number, above = 0) => ({ x: start.x + d, y: start.y - above })

function takeover(kind: Kind, wait = 0, stun = 0) {
  const f = field(40, { weapon: 'hammer', armor: 'plate', specialty: 'guardian' }, undefined, 377)
  const { hero, rival, b, game, blue, left, right, input, tick } = f
  b.creatures = []
  game.army.command(hero, 'hold', 0)
  game.army.command(rival, 'hold', 0)
  const u = left[0]
  b.train(u, kind)
  // Takeover inherits the soldier's bearing. The test lane runs east regardless of the home bank.
  Object.assign(u, start, { dir: 0, wait, merit: 3, stun })
  b.train(left[2], 'scout')
  Object.assign(left[2], place(-6), { stun: 9 })
  Object.assign(hero, place(-6))
  Object.assign(rival, place(380))
  Object.assign(blue, { mastery: 3, renown: RANKS[2], horn: 100 })
  game.hitHero(hero, rival, 9000, 0, 'heavy')
  tick()
  assert.equal(hero.back, RETURN_TIME)
  assert.equal(hero.slot, 0)
  assert.equal(hero.hp, TYPES[kind].hp)
  assert.equal(hero.kind, kind)
  assert.equal(hero.weapon, undefined)
  assert.equal(u.hp, 0)
  const tap = (cmd: Partial<Input> = {}) => {
    input({ aim: 0, press: Button.attack, ...cmd })
    tick()
    input({ aim: 0 })
  }
  const release = (n = 36) => {
    const before = game.tick
    for (let i = 0; i < n; i++) {
      tick()
      const event = game.releases.find((e) => e.side === 0 && e.tick >= before)
      if (event) return event
    }
    return undefined
  }
  return { ...f, u, tap, release, ally: left[1], enemy: right[0] }
}

test('all ground soldiers use their real primary action with a live slot and no generic light, including Auto', () => {
  const ground = KINDS.filter((k) => !TYPES[k].air)
  assert.equal(ground.length, 53)
  for (const kind of ground)
    for (const auto of [false, true]) {
      const f = takeover(kind)
      const { b, game, hero, blue, u, ally, input, rival } = f
      const spec = bodyAction(kind)
      const role = spec.attack
      const expected = role === 'melee' ? (kind === 'pike' ? 'thrust' : 'slash') : role
      Object.assign(
        rival,
        place(role === 'ram' || role === 'heal' ? 300 : Math.max(26, Math.floor(spec.reach * 0.74))),
      )
      if (role === 'heal') Object.assign(ally, place(55), { hp: 14, struckAt: game.tick, stun: 5 })
      const post = role === 'ram' ? b.land.add(1, -1, 'gate', place(56), true) : undefined
      const initial = post?.hp
      input({ auto, aim: null, press: auto ? 0 : Button.attack })
      let e: Release | undefined
      for (let i = 0; i < 40; i++) {
        game.advance()
        assert(!game.fx.some((v) => v.kind === 'light' && v.side === 0), kind)
        e = game.releases[0]
        if (e) break
      }
      assert(e, kind + '/' + auto)
      assert.equal(e.variant, expected, kind)
      assert.equal(e.slot, u.slot)
      assert.equal(e.serial, u.serial)
      assert.equal(e.kind, kind)
      assert.equal(e.tick, game.tick)
      assert.equal(blue.renown, RANKS[2])
      assert.equal(e.x, hero.x)
      assert.equal(e.y, hero.y)
      assert.equal(hero.reload, u.wait)
      assert(hero.reload! > 0)
      assert.equal(hero.weapon, undefined)
      if (role === 'heal') {
        assert.equal(ally.hp, 14 + TYPES[kind].damage)
        assert.equal(e.amount, TYPES[kind].damage)
        assert.equal(e.outcome, 'heal')
        assert.equal(rival.hp, 600)
        assert.equal(u.merit, 4)
        if (kind === 'shaman') assert(ally.inspiredUntil! > game.tick)
        if (kind === 'regenerator') assert(ally.coveredUntil! > game.tick)
        if (kind === 'priest') assert.equal(ally.slowedUntil, 0)
      } else if (post) {
        assert.equal(e.outcome, 'wall')
        assert.equal(initial! - post.hp, ramPower(kind))
        assert.equal(rival.hp, 600)
      } else if (spec.delay) {
        assert.equal(e.outcome, 'launch')
        assert.equal(rival.hp, 600)
        const zone = b.zones.find((z) => z.player)
        assert(zone)
        assert.equal(zone.total, spec.delay)
        assert.equal(zone.radius, spec.radius)
        assert.equal(zone.source, 0)
      } else {
        assert.equal(e.outcome, 'hit')
        assert.equal(e.amount, 600 - rival.hp)
        assert.equal(e.amount, spec.power)
      }
      const [host, guest] = packSeats(game).map(unpack)
      assert.deepEqual(host.releases, guest.releases)
      assert.equal(host.releases[0].tick, game.tick)
      assert.equal(host.releases[0].kind, kind)
    }
})

test('every eligible body travels at its own speed, with no hidden Follow benefit', () => {
  for (const kind of ['cavalry', 'archer', 'warrior', 'ram', 'catapult', 'tank', 'outrider'] as const) {
    const { hero, input, tick } = takeover(kind)
    const y = hero.y
    input({ dy: -1, order: 'follow' })
    tick(30)
    assert(Math.abs(y - hero.y - controlledSpeed(hero) * 0.5) < 0.001, kind)
    const mid = hero.y
    input({ dy: -1, order: 'hold' })
    tick(30)
    assert(Math.abs(mid - hero.y - (y - mid)) < 0.001)
  }
})

test('a disabled tank cannot move or erase its native reload. The same soldier is handed back', () => {
  const { hero, game, b, u, tick, input } = takeover('tank', 3.8, 0.5)
  const serial = u.serial
  input({ dx: 1, held: Button.attack, press: Button.dash | Button.attack })
  tick(18)
  assert.equal(hero.x, start.x)
  assert.equal(hero.stamina, 100)
  assert.equal(game.releases.length, 0)
  assert.equal(unpack(pack(game)).heroes[0].stun, 0.2)
  tick(25)
  assert(hero.x > start.x)
  assert(Math.abs(u.wait - (3.8 - 43 / 60)) < 1e-6)
  assert.equal(hero.reload, u.wait)
  hero.back = 0.001
  tick()
  assert(u.hp > 0)
  assert.equal(u.serial, serial)
  assert.equal(b.teams[0].majorState.mode, 'advance')
  assert.equal(hero.reload, undefined)
  assert(Math.abs(u.wait - (3.8 - 44 / 60)) < 1e-6)
})

test('a warrior, Hunter, archer, orc hunter and short-range outrider cannot be inferred from reach', () => {
  const ids = ['warrior', 'hunter', 'archer', 'orcHunter', 'outrider'] as const
  assert.deepEqual(
    ids.map((k) => bodyAction(k).attack),
    ['melee', 'melee', 'arrow', 'arrow', 'shot'],
  )
  assert.equal(bodyAction('outrider').reach, 115)
})

test('the field healer can still treat on the final tick of the advertised injury window', () => {
  const { game, b, u, hero, ally } = takeover('medic')
  Object.assign(ally, place(50), { hp: 15, stun: 8, struckAt: game.tick })
  game.army.refreshRoster(b)
  game.tick += FIELD_HEAL_WINDOW * 60
  assert.equal(patient(b, u, hero, 0), ally)
  game.tick++
  assert.equal(patient(b, u, hero, 0), undefined)
})

test('care rejects self, majors, full health, stale wounds and covered or distant patients without charging', () => {
  const { hero, ally, tap, tick, b, game, u, left, input } = takeover('medic')
  hero.hp = 20
  for (const [i, kind] of (
    ['tank', 'warrior', 'shield', 'archer', 'spitter', 'artillery'] as const
  ).entries()) {
    const v = left[4 + i]
    b.train(v, kind)
    Object.assign(v, place(kind === 'spitter' ? 250 : kind === 'archer' ? -35 : 40), {
      hp: kind === 'shield' ? TYPES[kind].hp : 4,
      stun: 6,
      struckAt: kind === 'warrior' ? -600 : game.tick,
    })
  }
  tap()
  tick(17)
  assert.equal(hero.failure, 'patient')
  assert.equal(hero.hp, 20)
  assert.equal(u.wait, 0)
  assert.equal(u.merit, 3)
  assert.equal(game.releases.length, 0)
  const wall = b.land.add(1, -1, 'gate', place(52), true)
  Object.assign(ally, place(95), { hp: 10, stun: 8, struckAt: game.tick })
  input({ aim: 0, auto: true })
  tick(60)
  assert.equal(ally.hp, 10)
  assert.equal(u.wait, 0)
  wall.hp = 0
  tick(30)
  assert.equal(ally.hp, 10 + TYPES.medic.damage)
  assert.equal(u.merit, 4)
})

test('tap and Auto never fire a siege volley unless the lane is valid or the player chooses a point', () => {
  const { hero, game, input, tick, b } = takeover('catapult')
  input({ auto: true })
  tick(90)
  assert.equal(game.releases.length, 0)
  assert.equal(b.zones.length, 0)
  assert.equal(hero.guide?.target, false)
  assert.equal(hero.guide?.x, start.x + TYPES.catapult.reach)
  input({ press: Button.attack })
  tick(18)
  const z = b.zones.find((z) => z.player)!
  assert(z)
  assert.equal(z.tx, start.x + TYPES.catapult.reach)
  assert.equal(z.ty, start.y)
  assert(Math.abs(z.left - z.total) < 0.04)
  assert.equal(z.trail, 'catapult')
})

test('delayed splash is paid once, goes above the gate, and can be dodged. A second shot survives handback', () => {
  const { hero, b, input, game, tap, tick, rival, enemy, left, u, release } = takeover('catapult')
  const wall = b.land.add(1, -1, 'gate', place(80), true)
  const post = b.land.add(1, -1, 'bastion', place(185, 45), true)
  const initial = post.hp
  const ally = left[3]
  Object.assign(ally, place(190, 30), { stun: 10 })
  Object.assign(enemy, place(175, 26), { stun: 5 })
  Object.assign(rival, place(185))
  const hp = ally.hp
  tap({ ground: place(185) })
  const e = release()!
  assert.equal(e.variant, 'shell')
  assert.equal(e.outcome, 'launch')
  assert.equal(e.amount, 0)
  assert.equal(e.endX, start.x + 185)
  const t = game.tick
  assert.equal(post.hp, initial)
  assert.equal(wall.hp, wall.max)
  assert.equal(enemy.hp, 48)
  assert.equal(hero.reload, TYPES.catapult.period)
  const z = b.zones.find((z) => z.player)!
  assert(z)
  input({ dy: 1, held: Button.block })
  input({ dy: 1 }, 1)
  tick(41)
  assert.equal(hero.act, 'block')
  assert.equal(z.tx, e.endX)
  assert.equal(z.ty, e.endY)
  assert(!!z.left && z.left < 1)
  assert.equal(post.hp, initial)
  assert.equal(enemy.hp, 48)
  input({}, 1)
  input({ press: Button.dash, dy: -1 })
  tick()
  assert.equal(hero.act, 'dash')
  assert(u.wait > 4 && u.wait < 4.2)
  assert.equal(u.wait, hero.reload)
  input({})
  tick(40)
  assert.equal(post.hp, initial)
  tick(3)
  assert(!b.zones.includes(z))
  const hit = game.releases.find((r) => r.variant === 'impact')!
  assert.equal(hit.tick % 2, 0)
  assert(hit.tick - t >= 82 && hit.tick - t <= 84)
  assert.equal(hit.serial, e.serial)
  assert.equal(post.hp, initial - 119)
  assert(enemy.hp < 48)
  assert.equal(ally.hp, hp)
  assert.equal(rival.hp, 600)
  assert.equal(wall.hp, wall.max)
  tick(80)
  assert.equal(post.hp, initial - 119)
  tick(130)
  tap({ ground: place(185) })
  const shot = release()!
  assert.equal(shot.variant, 'shell')
  hero.back = 0.01
  tick()
  assert.equal(hero.kind, undefined)
  assert(u.hp > 0 && u.wait > 4)
  tick(84)
  assert.equal(post.hp, initial - 238)
  assert.equal(game.releases.filter((r) => r.variant === 'impact').length, 1)
  assert.equal(game.releases[0].serial, shot.serial)
})

test('aim validation and same-tick mouse up keep one clamped world click, with no forged host data', () => {
  const { game, hero, b, tick } = takeover('artillery')
  const request = { ...neutral(), press: 1, ground: place(167, 45), aim: -0.28 }
  for (const value of [NaN, Infinity, '30', undefined, null])
    assert.equal(cleanInput({ ...request, ground: { x: value as number, y: 0 } }), null)
  const invalid = { ...request, ground: { x: FIELD.width + 999, y: -10 } }
  assert.deepEqual(cleanInput(invalid)?.ground, { x: FIELD.width, y: 0 })
  assert(!legalPayload(invalid, cleanInput(invalid), 0))
  for (const extra of [
    { role: 'tank' },
    { rank: 3 },
    { variant: 'slam' },
    { cooldown: 0 },
    { ground: { ...request.ground, power: 100 } },
  ]) {
    const forged = { ...request, ...extra }
    assert(!legalPayload(forged, cleanInput(forged), 0))
  }
  const deliver = (cmd: Input, sample: number) => {
    const packet: Packet = { cmd, round: 1, life: hero.life, tick: game.tick, sample, id: 0 }
    return game.receive(0, packet, cleanInput(cmd))
  }
  assert(deliver(request, 1))
  assert(deliver(neutral(), 2))
  tick(20)
  const z = b.zones.find((z) => z.player)!
  assert(z)
  assert.equal(z.tx, request.ground.x)
  assert.equal(z.ty, request.ground.y)
  assert.equal(game.releases.length, 1)
  assert(!deliver(request, 1))
  const frames = packSeats(game).map(unpack)
  assert.deepEqual(frames.map((frame) => frame.protocol), [PROTOCOL, PROTOCOL])
  assert.deepEqual(frames[0].releases, frames[1].releases)
  assert.deepEqual(frames[1].basin!.zones, frames[0].basin!.zones)
  tick(RELEASE_TICKS)
  assert.equal(game.releases.length, 0)
  assert.equal(b.zones.filter((z) => z.player).length, 1)
})

test('camp is checked once on landing at the ordinary siege value even beside a wall', () => {
  for (const open of [false, true]) {
    const { game, hero, b, tick, tap, release, left } = takeover('catapult')
    const c = CAMPS[1]
    hero.x = c.x - 220
    hero.y = c.y
    for (const u of b.units(1)) if (u.hp) Object.assign(u, { x: c.x - 500, y: c.y + 200, stun: 6 })
    if (open) Object.assign(left[10], { x: c.x - 100, y: c.y, stun: 6 })
    const post = b.land.add(1, -1, 'gate', { x: c.x - 20, y: c.y }, true)
    const before = post.hp,
      hp = game.camps[1]
    game.army.updateCamps(game)
    assert.equal(game.exposed[1], open)
    const calls: number[] = []
    const hit = game.campHit.bind(game)
    game.campHit = (s, d, from) => {
      calls.push(d)
      hit(s, d, from)
    }
    tap({ ground: { ...c } })
    assert.equal(release()!.variant, 'shell')
    assert.equal(game.camps[1], hp)
    assert.equal(calls.length, 0)
    tick(86)
    assert.equal(post.hp, before - 119)
    assert.deepEqual(calls, [15])
    // Both home protections are still intact.
    assert.equal(game.camps[1], open ? hp - Math.round(15 * 0.21) : hp)
  }
})

test('no free major strikes on cancel, dodge, guard, handback or repeated death. Launched shot carries its own credit', () => {
  for (const mode of ['cancel', 'guard', 'dash', 'blur', 'dead', 'new', 'back', 'returnKill'] as const) {
    const { b, hero, game, blue, enemy, tap, release, tick, u, input, left } = takeover('catapult')
    const initial = u.serial
    Object.assign(enemy, place(150), { hp: 2, stun: 10 })
    Object.assign(left[1], place(-10), { stun: 1 })
    tap({ ground: place(150) })
    if (mode === 'cancel' || mode === 'blur') {
      if (mode === 'cancel') input({ press: Button.block, held: Button.block })
      else game.clearHeld(0)
      tick(110)
      assert.equal(enemy.hp, 2)
      assert.equal(hero.reload, 0)
      assert.equal(game.releases.length, 0)
      assert.equal(b.zones.length, 0)
      continue
    }
    const action = release()!
    if (mode === 'dead' || mode === 'new') {
      hero.hp = 0
      tick()
      assert.equal(hero.slot, 1)
      if (mode === 'new') {
        // A rapid generation change is otherwise unreachable within one shell flight.
        Object.assign(u, { serial: initial + 100, merit: 0, kind: 'warrior', hp: 48, stun: 9 })
      }
    } else if (mode === 'back' || mode === 'returnKill') {
      if (mode === 'returnKill') {
        Object.assign(game.heroes[1], place(150), { hp: 1 })
      }
      hero.back = 0.001
      tick()
    } else {
      input({
        press: mode === 'guard' ? Button.block : Button.dash,
        dy: 1,
        held: mode === 'guard' ? Button.block : 0,
      })
    }
    tick(action.tick + 84 - game.tick)
    assert.equal(enemy.hp, 0, mode)
    assert.equal(game.releases.length, 1)
    assert.equal(game.releases[0].variant, 'impact')
    assert.equal(game.releases[0].serial, initial)
    assert.equal(game.releases[0].slot, action.slot)
    assert.equal(blue.renown, RANKS[2])
    assert.equal(hero.kills, 0)
    if (mode === 'new') assert.equal(u.merit, 0)
    if (mode === 'dead' || mode === 'new') assert.equal(hero.reload, 0)
    else {
      assert(u.wait > 3.35 && u.wait < 3.5)
      assert(u.merit >= 4)
    }
    tick(30)
    assert.equal(game.releases.length, 0)
  }
})

test('warn budget rejects before charging reload. A successful launch cannot be retriggered by guard or Q', () => {
  const { b, hero, tap, tick, release, game, u, input } = takeover('catapult')
  for (let i = 0; i < 30; i++) assert(b.fight.warn('arrow', 0, place(0), place(110), 0, 1, 0))
  tap()
  tick(28)
  assert.equal(hero.failure, 'capacity')
  assert.equal(hero.reload, 0)
  assert.equal(game.releases.length, 0)
  assert(!b.zones.some((z) => z.kind === 'shell'))
  tick(42)
  tap()
  const shot = release()!
  assert.equal(shot.variant, 'shell')
  const left = u.wait
  input({ press: Button.block, held: Button.block })
  tick(6)
  assert.equal(hero.act, 'block')
  input({ press: Button.bash })
  tick(5)
  assert.equal(game.releases.at(-1)?.variant, 'shove')
  assert.equal(hero.act, 'bash')
  input({ press: Button.attack, held: Button.attack })
  tick(30)
  assert(Math.abs(u.wait - (left - 41 / 60)) < 1e-6)
  assert.equal(b.zones.filter((z) => z.player).length, 1)
})

test('pre-existing AI warnings transfer their remaining lock and cooldown to the nearest body', () => {
  for (const kind of ['tank', 'troll', 'wizard', 'catapult'] as const) {
    const { b, game, hero, left, tick, input } = field()
    b.creatures = []
    const u = left[0]
    b.train(u, kind)
    Object.assign(u, start, { wait: 3 })
    Object.assign(hero, start, { hp: 0 })
    const { attack, power, radius } = bodyAction(kind)
    assert(attack === 'charge' || attack === 'slam' || attack === 'spell' || attack === 'shell')
    assert(b.fight.warn(attack, 0, u, place(110), radius, 0.7, power, u))
    tick()
    assert.equal(hero.kind, kind)
    assert.equal(b.fight.locked(hero), kind !== 'catapult')
    assert.equal(b.fight.locked(u), false)
    assert.equal(b.zones.length, 1)
    assert.equal(unpack(pack(game)).basin!.zones[0].source, 0)
    input({ dx: -1, held: 1, press: Button.attack })
    tick(40)
    if (kind !== 'catapult') assert.equal(hero.x, start.x)
    tick(3)
    assert.equal(game.releases.at(-1)?.variant, 'impact')
    assert.equal(game.releases.at(-1)?.kind, kind)
    assert.equal(b.fight.locked(hero), false)
    assert(u.wait > 2.25 && u.wait < 2.3)
    if (kind === 'tank') assert(hero.x > start.x)
  }
})

test('troll slam and wizard spell break on bash, and no interrupted action transfers to a new soldier', () => {
  for (const kind of ['troll', 'wizard', 'titan', 'tank'] as const) {
    const { b, hero, tap, release, tick, game, u, rival, left } = takeover(kind)
    Object.assign(rival, place(50))
    Object.assign(left[1], place(-25), { stun: 3 })
    tap()
    const shot = release()!
    assert.equal(shot.outcome, 'launch')
    assert(b.fight.locked(hero))
    hero.invuln = 0
    game.hitHero(hero, rival, 5, 0, 'bash')
    assert.equal(b.fight.locked(hero), kind === 'tank')
    assert(u.wait > 0)
    hero.hp = 0
    tick()
    assert.equal(hero.kind, 'warrior')
    assert.equal(hero.slot, 1)
    assert.equal(b.fight.locked(hero), false)
    tick(70)
    assert.equal(rival.hp, 600)
    assert(!b.zones.some((z) => z.player))
    assert.equal(game.releases.length, 0)
  }
})

test('a direct arrow hits the nearer soldier first. Physical shields and a tank have front and rear defenses under control', () => {
  const { hero, u, enemy, rival, tap, release } = takeover('archer')
  Object.assign(enemy, place(85), { stun: 5 })
  Object.assign(rival, place(138))
  tap()
  const e = release()!
  assert.equal(e.variant, 'arrow')
  assert.equal(e.outcome, 'hit')
  assert.equal(e.endX, start.x + 85)
  assert.equal(e.endY, start.y)
  assert.equal(enemy.hp, TYPES.warrior.hp - e.amount)
  assert.equal(rival.hp, 600)
  assert.equal(hero.reload, u.wait)
  for (const k of ['shield', 'tank', 'armored'] as const) {
    const damage = (dir: number) => {
      const { game, hero, rival } = takeover(k)
      Object.assign(hero, { dir, invuln: 0 })
      Object.assign(rival, place(60))
      const hp = hero.hp
      assert.equal(game.hitHero(hero, rival, 20, 0, 'projectile'), 'hit')
      return hp - hero.hp
    }
    assert(damage(0) < damage(Math.PI), k)
  }
})

test('body shots cannot be parried as melee. Remote block and evade preserve reload and their own outcome', () => {
  for (const outcome of ['parry', 'block', 'evade'] as const) {
    const { hero, rival, tap, release, game } = takeover('outrider')
    Object.assign(rival, place(95), {
      act: outcome === 'evade' ? 'dash' : 'block',
      time: outcome === 'block' ? 0.3 : 0,
      dir: Math.PI,
    })
    game.input(1, { ...neutral(), held: Button.block, aim: Math.PI })
    if (outcome === 'evade') Object.assign(rival, { act: 'idle', invuln: 0.3 })
    tap()
    const e = release()!
    assert.equal(e.variant, 'shot')
    assert.equal(e.outcome, outcome)
    assert.equal(e.amount, 0)
    assert.equal(rival.hp, 600)
    assert.equal(hero.act, 'light')
    assert(hero.reload! > 1)
    assert.equal(hero.parry, 0)
  }
})

test('a commander piercing arrow reaches the last obstacle, never fires generic light or heavy, and cannot pierce a closed gate', () => {
  const { game, b, hero, rival, right } = field(40, { weapon: 'bow' })
  Object.assign(hero, start, { dir: 0 })
  Object.assign(rival, place(327))
  for (let i = 0; i < 3; i++) Object.assign(right[i], place([64, 136, 275][i]), { stun: 10 })
  const wall = b.land.add(1, -1, 'gate', place(215), true)
  b.creatures = []
  b.fight.strike(hero, 'heavy', 0)
  const e = game.releases[0]
  assert.equal(e.variant, 'pierce')
  assert.deepEqual(e.through, [place(64), place(136)])
  assert.equal(e.outcome, 'wall')
  assert(e.endX >= start.x + 165 && e.endX <= wall.x)
  assert.equal(e.endY, hero.y)
  assert(wall.hp < wall.max)
  assert.equal(right[2].hp, 48)
  assert.equal(rival.hp, 600)
  assert.equal(right[0].hp, 0)
  assert.equal(right[1].hp, 0)
  assert(!game.fx.some((e) => e.kind === 'light' || e.kind === 'heavy'))
})

test('empty manual action ends at range and a friendly fort stops a shot without taking damage', () => {
  const { b, tap, release } = takeover('rifle')
  tap()
  const e = release()!
  assert.equal(e.outcome, 'miss')
  assert.equal(e.endX, start.x + TYPES.rifle.reach)
  assert.equal(e.endY, start.y)
  const ally = b.land.add(0, -1, 'bastion', place(125), true)
  const { hero, rival } = { hero: b.game.heroes[0], rival: b.game.heroes[1] }
  Object.assign(rival, place(185))
  b.fight.strike(hero, 'light', 0)
  const blocked = b.game.releases[1]
  assert.equal(blocked.outcome, 'wall')
  assert(blocked.endX > start.x + 65 && blocked.endX < ally.x)
  assert.equal(ally.hp, ally.max)
  assert.equal(rival.hp, 600)
})

test('a blocked tank lane stops at the gate both at release and if it is rebuilt during a warning', () => {
  for (const rebuilt of [false, true]) {
    const { hero, b, tap, release, rival, tick } = takeover('tank')
    Object.assign(rival, place(139))
    const wall = b.land.add(1, -1, 'gate', place(79), true)
    if (rebuilt) wall.hp = 0
    tap()
    const e = release()!
    assert.equal(e.variant, 'charge')
    assert.equal(e.endX > wall.x, rebuilt)
    wall.hp = wall.max
    tick(69)
    assert(hero.x < wall.x)
    assert.equal(wall.hp, wall.max - TYPES.tank.damage * 5)
    assert.equal(rival.hp, 600)
    assert(b.teams[0].majorState.openUntil > b.game.tick)
  }
})

test('recent release history survives a skipped snapshot and generic FX saturation. Forged frame geometry is rejected', () => {
  const { game, tap, hero } = takeover('archer')
  tap()
  for (let i = 0; i < 60; i++) game.emit('guard', 1, hero)
  for (let i = 0; i < 9; i++) game.advance()
  assert.equal(game.fx.length, 60)
  assert.equal(game.releases.length, 1)
  const event = game.releases[0]
  assert.equal(event.tick, game.tick)
  assert(!game.fx.some((x) => x.kind === 'light' || x.kind === 'heavy'))
  for (const forged of [
    { round: 88 },
    { tick: game.tick + 1 },
    { seq: 0 },
    { slot: 995 },
    { serial: -1 },
    { kind: 'dragon' },
    { kind: 'medic' },
    { variant: 'shot' },
    { variant: 'pierce' },
    { outcome: 'launch' },
    { outcome: 'heal' },
    { dir: 10 },
    { endY: 1780 },
    { outcome: 'bogus' },
    { variant: 'jab' },
    { amount: 1e20 },
    { endX: -9999 },
  ]) {
    game.releases[0] = Object.assign({ ...event }, forged)
    assert.throws(() => unpack(pack(game)), /Bad frame/)
  }
  game.releases[0] = event
  for (let i = 0; i < RELEASE_TICKS - 1; i++) game.advance()
  assert.equal(unpack(pack(game)).releases.length, 1)
  game.advance()
  assert.equal(unpack(pack(game)).releases.length, 0)
})

test('opponent receives committed warnings and releases but no private reticle or rejection', () => {
  const { hero, game, input, tick, tap, release } = takeover('catapult')
  const point = place(142, 47)
  input({ aim: -0.317, ground: point })
  tick()
  assert.equal(hero.guide?.x, point.x)
  hero.failure = 'capacity'
  const both = packSeats(game)
  for (const seat of [0, 1] as const) {
    const pair = unpack(both[seat]).heroes[0],
      single = unpack(pack(game, seat)).heroes[0]
    assert.deepEqual(single.guide, pair.guide)
    assert.equal(single.guide?.x, seat ? undefined : point.x)
    assert.equal(single.failure, seat ? undefined : 'capacity')
  }
  tap({ aim: -0.317, ground: point })
  const e = release()!
  assert.equal(e.endX, point.x)
  const [a, b] = packSeats(game).map(unpack)
  assert.deepEqual(a.releases, b.releases)
  assert.deepEqual(a.basin!.zones, b.basin!.zones)
  const z = game.basin!.zones.find((z) => z.player)!
  z.trail = 'medic'
  assert.throws(() => unpack(pack(game)), /Bad frame/)
  z.trail = 'catapult'
  z.source = -1
  assert.throws(() => unpack(pack(game)), /Bad frame/)
})

test('spell ground aim needs line of sight just like AI. Only the shell can target behind a closed gate', () => {
  for (const kind of ['wizard', 'catapult'] as const) {
    const { hero, b, tap, rival, tick } = takeover(kind)
    Object.assign(rival, place(195))
    b.land.add(1, -1, 'gate', place(80), true)
    b.plots.refresh(b.buildings)
    assert(b.fight.blocked(hero, rival, 0))
    tap({ ground: place(195) })
    tick(18)
    assert.equal(hero.failure, kind === 'wizard' ? 'blocked' : undefined)
    assert.equal(hero.reload, kind === 'wizard' ? 0 : TYPES.catapult.period - 2 / 60)
    tick(84)
    assert.equal(rival.hp, kind === 'wizard' ? 600 : 559)
  }
})

test('while winding or waiting for a reload the held ground mark follows the cursor. A brief click keeps its own mark', () => {
  for (const wait of [0, 1]) {
    const { tick, release, input } = takeover('catapult', wait)
    input({ press: Button.attack, held: Button.attack, ground: place(140, 5), aim: 0 })
    tick(2)
    input({ held: Button.attack, ground: place(0, -180), aim: Math.PI / 2 })
    const e = release(100)!
    assert.equal(e.endX, start.x)
    assert.equal(e.endY, start.y + 180)
  }
  const { tap, release } = takeover('catapult')
  tap({ ground: place(130, 15) })
  const e = release()!
  assert.equal(e.endX, start.x + 130)
  assert.equal(e.endY, start.y - 15)
})

test('the real tank turns before charging, transfers its bearing back and clears a pending pivot on guard or blur', () => {
  for (const mode of ['guard', 'blur', 'go'] as const) {
    const { game, hero, u, tap, tick, input, release } = takeover('tank')
    hero.dir = 0
    tap({ aim: Math.PI })
    tick(25)
    assert(hero.turning && hero.dir > 0.9 && hero.dir < 1.02)
    assert(!game.releases.length && !hero.reload)
    if (mode === 'go') {
      const e = release(90)!
      assert(e.tick >= 89 && e.endX < start.x - 100)
      assert.equal(e.variant, 'charge')
      assert(!hero.turning)
      hero.back = 0.001
      tick()
      assert(Math.abs(u.dir) > 3)
    } else {
      if (mode === 'blur') game.clearHeld(0)
      else input({ press: Button.block, held: Button.block, aim: 0 })
      tick(120)
      assert(!game.releases.length && !hero.reload)
      assert(!hero.turning)
    }
  }
})

test('heavy melee and piercing arrows break a committed spell or slam but not an advancing charge', () => {
  for (const kind of ['troll', 'wizard', 'tank'] as const)
    for (const bow of [true, false]) {
      const { b, hero, u, tap, release, rival } = takeover(kind)
      Object.assign(rival, place(40), { dir: Math.PI, weapon: bow ? 'bow' : 'sword' })
      tap()
      assert.equal(release()!.outcome, 'launch')
      assert(b.fight.locked(hero))
      hero.invuln = 0
      b.fight.strike(rival, 'heavy', 0)
      assert(hero.hp < TYPES[kind].hp)
      if (kind !== 'wizard' || bow) assert(hero.hp > 0, kind)
      assert.equal(b.fight.locked(hero), kind === 'tank')
      assert(u.wait > 0)
      if (kind !== 'tank') assert.equal(hero.stun, 0.6)
    }
})

test('a blast retains its shooter after a refit without starting a different major attack', () => {
  for (const kind of ['fireDrake', 'tank'] as const) {
    const { game, b, hero, u, enemy, tap, release, tick, blue } = takeover('catapult')
    Object.assign(enemy, place(155), { hp: 1, stun: 10 })
    tap({ ground: place(155) })
    const e = release()!
    hero.back = 0.001
    tick()
    b.train(u, kind)
    const impact = blue.majorState.impact
    u.wait = 3
    tick(e.tick + 84 - game.tick)
    assert.equal(enemy.hp, 0)
    assert.equal(blue.majorState.impact, impact)
    assert(!b.zones.some((z) => z.kind === 'fire'))
    assert.equal(game.releases.at(-1)?.kind, 'catapult')
    assert.equal(u.serial, e.serial)
    assert(u.merit >= 4)
  }
})

test('the two primary targets take one hit each, and at most one nearby secondary takes a smaller hit', () => {
  for (const kind of ['giant', 'furyAxe', 'spellblade', 'mutant'] as const) {
    const { b, tap, release, right, u } = takeover(kind)
    const near = right.slice(0, 4)
    for (const [i, v] of near.entries()) {
      b.train(v, 'giant')
      Object.assign(v, place(i < 2 ? 34 : 49, i % 2 ? 12 : -12), { stun: 9 })
    }
    tap()
    const e = release()!
    const loss = near.map((v) => TYPES.giant.hp - v.hp)
    assert.equal(loss[0], loss[1])
    assert(loss[0] > 0)
    assert.equal(
      e.amount,
      loss.reduce((sum, n) => sum + n, 0),
    )
    if (kind === 'mutant') {
      assert.equal(loss[2] + loss[3], 0)
      assert(!u.coveredUntil)
    } else {
      assert(loss[2] + loss[3] > 0 && loss[2] + loss[3] < loss[0])
      assert(!loss[2] || !loss[3])
      assert(e.secondary)
    }
  }
})

test('a neutral beam disables a controlled machine and a ranger trap stops an unguarded soldier. No free cast on recovery', () => {
  for (const kind of ['tank', 'catapult', 'troll'] as const) {
    const { hero, rival, game, b, tap, release, tick, u, input } = takeover(kind)
    const machine = kind !== 'troll'
    hero.invuln = 0
    if (kind === 'tank' || kind === 'troll') {
      tap()
      assert.equal(release()!.outcome, 'launch')
      assert(b.fight.locked(hero))
    } else tap({ ground: place(160) })
    if (machine) assert(b.fight.warn('beam', -1, rival, place(-80), 30, 0.03, 15))
    else assert(b.fight.warn('trap', 1, rival, start, 50, 2, 5))
    tick(2)
    assert(!b.fight.locked(hero))
    assert.equal(u.stun, hero.stun)
    assert(u.stun >= (machine ? 5.97 : 1.57))
    if (machine) assert.equal(hero.hp, TYPES[kind].hp)
    else assert(hero.hp < TYPES[kind].hp)
    assert(unpack(pack(game)).heroes[0].stun)
    input({ press: Button.attack, dx: 1, held: Button.attack })
    tick(50)
    assert.equal(game.releases.length, 0)
    assert.equal(hero.x, start.x)
    hero.back = 0.001
    tick()
    assert(u.stun > 0)
  }
})

test('a coordinated volley cannot erase a returned shooter’s cooldown or replay a stale swing', () => {
  const { hero, u, b, game, tick, tap, release, ally, rival } = takeover('archer')
  Object.assign(u, { swing: 0.24, hurt: 0.13 })
  tick(321)
  assert(!u.swing && !u.hurt)
  tap()
  const e = release()!
  assert(e.tick < 339)
  b.train(ally, 'archer')
  Object.assign(ally, place(-50), { stun: 0, wait: 0 })
  Object.assign(rival, place(130))
  hero.back = 0.001
  tick()
  tick(340 - game.tick)
  assert(u.wait > 1.6)
  assert(!u.swing && !u.hurt)
  assert(!b.zones.some((z) => z.kind === 'volley' && z.source === u.slot))
})

test('the original caller earns exactly one volley kill through a transfer without gaining a siege action', () => {
  const { hero, b, game, left, right, tick } = field()
  const u = left[0]
  b.creatures = []
  b.train(u, 'archer')
  Object.assign(u, start, { wait: 1.4, merit: 7 })
  Object.assign(hero, start, { hp: 0 })
  Object.assign(right[0], place(150), { hp: 1, stun: 4 })
  assert(b.fight.warn('volley', 0, u, right[0], 73, 0.1, 24, u))
  tick()
  assert(b.fight.locked(hero))
  tick(7)
  assert.equal(right[0].hp, 0)
  assert.equal(u.merit, 8)
  assert(!game.releases.length)
})

test('the near faces of friendly forts and open camps stop arrows within their true range', () => {
  for (const move of ['light', 'heavy'] as const) {
    const { game, b, hero, rival, left, right } = field(40, { weapon: 'bow' })
    const range = move === 'light' ? 271 : 337
    Object.assign(hero, start, { dir: 0 })
    b.creatures = []
    b.buildings.length = 0
    const fort = b.land.add(0, -1, 'bastion', place(range + 13), true)
    b.fight.strike(hero, move, 0)
    const e = game.releases[0]
    assert.equal(e.outcome, 'wall')
    assert(e.endX <= hero.x + range && e.endX < fort.x)
    for (const v of [...left, ...right]) v.hp = 0
    Object.assign(rival, place(510))
    b.buildings.length = 0
    game.exposed[1] = true
    Object.assign(hero, { x: CAMPS[1].x - range - 65, y: CAMPS[1].y })
    b.fight.strike(hero, move, 0)
    const hit = game.releases[1]
    assert.equal(hit.outcome, 'hit')
    assert.equal(hit.endX, CAMPS[1].x - 66)
    assert(hit.endX - hero.x <= range)
  }
})

test('AI archers in continuous range can still call their three coordinated volleys', () => {
  const { b, hero, rival, game, left, right, tick } = field()
  b.creatures = []
  Object.assign(hero, { x: 1170, y: 930 })
  Object.assign(rival, { x: 1340, y: 930, invuln: 60 })
  for (const v of [...left.slice(2), ...right]) Object.assign(v, { hp: 0, rest: 100 })
  game.army.reserves = [0, 0]
  for (let i = 0; i < 2; i++) {
    const u = left[i]
    b.train(u, 'archer')
    assert.equal(u.kind, 'archer')
    Object.assign(u, { x: 1200, y: 910 + 40 * i, wait: 0.3, hp: TYPES.archer.hp })
  }
  game.army.command(hero, 'hold', 0)
  const calls: number[] = []
  let calling = false
  for (let i = 0; i < 1350; i++) {
    tick()
    const volley = b.zones.some((z) => z.kind === 'volley' && z.owner === 0)
    if (volley && !calling) calls.push(game.tick)
    calling = volley
  }
  assert.deepEqual(calls, [340, 792, 1244])
})

test('a grazing arrow inside the lane ends on the actual round surface, outside it misses', () => {
  for (const move of ['heavy', 'light'] as const)
    for (const atCamp of [true, false])
      for (const misses of [true, false]) {
        const { b, game, hero, rival, left, right } = field(40, { weapon: 'bow' })
        const reach = move === 'heavy' ? 337 : 271
        const lane = move === 'heavy' ? 23 : 14
        b.creatures = []
        b.buildings.length = 0
        for (const u of [...left, ...right]) u.hp = 0
        Object.assign(rival, place(-200))
        const r = atCamp ? 66 : buildingRadius('bastion')
        const goal = atCamp ? CAMPS[1] : b.land.add(1, -1, 'bastion', place(350), true)
        game.exposed[1] = true
        Object.assign(hero, {
          x: goal.x - (atCamp ? 150 : reach + 13),
          y: goal.y + r + (misses ? lane + 1 : lane - 6),
          dir: 0,
        })
        b.fight.strike(hero, move, 0)
        const e = game.releases[0]
        assert.equal(e.outcome, misses ? 'miss' : atCamp ? 'hit' : 'wall')
        assert(Math.hypot(e.endX - hero.x, e.endY - hero.y) <= reach + 0.001)
        if (!misses) assert(Math.abs(Math.hypot(e.endX - goal.x, e.endY - goal.y) - r) < 0.01)
        assert.equal(e.amount === 0, misses)
      }
})

test('a controlled machine can guard or evade a disable. An immobilized pike cannot brace a charge', () => {
  for (const mode of ['takeover', 'dash', 'block', 'parry']) {
    const { b, hero, game, rival, input, tick } = takeover('catapult')
    if (mode !== 'takeover') hero.invuln = 0
    if (mode === 'dash') {
      input({ press: Button.dash, dx: 1 })
      tick(11)
    }
    if (mode === 'block' || mode === 'parry') {
      input({ press: Button.block, held: Button.block, aim: 0 })
      tick(mode === 'block' ? 20 : 2)
    }
    assert(b.fight.warn('beam', -1, rival, place(-80), 30, 0.03, 15))
    tick(game.tick % 2 ? 1 : 2)
    assert(!hero.stun, mode)
    assert.equal(hero.hp, TYPES.catapult.hp)
    if (mode === 'block') assert(hero.stamina < 100)
    if (mode === 'parry') assert(hero.parry > 0)
  }
  const f = takeover('pike', 0, 2)
  const lane = () => f.b.fight.stopLine(place(100), place(-60), 1)
  assert(Math.abs(lane().x - place(-60).x) < 0.01)
  f.tick(121)
  assert(lane().x > start.x, 'A recovered pike should stop a frontal charge')
  f.hero.dir = Math.PI
  assert(Math.abs(lane().x - place(-60).x) < 0.01, 'A pike cannot brace against a charge from behind')
})

test('no extra snapshot of a cancelled area on the exact publication tick of the handback', () => {
  for (const kind of ['wizard', 'tank', 'troll', 'catapult'] as const) {
    const { hero, tap, release, game, tick, b } = takeover(kind)
    tap({ ground: place(128) })
    const e = release()!
    assert.equal(e.outcome, 'launch')
    if (!(game.tick % 2)) tick()
    assert(b.zones.some((z) => z.player))
    hero.back = 0.001
    tick()
    assert.equal(game.tick % 2, 0)
    assert.equal(hero.back, 0)
    for (const seat of packSeats(game).map(unpack)) {
      assert.equal(
        seat.basin!.zones.some((z) => z.player),
        kind === 'catapult',
      )
    }
  }
})
