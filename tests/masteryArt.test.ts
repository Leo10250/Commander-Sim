import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { Button, TILT, type Release } from '../src/game/model'
import { RANKS } from '../src/game/skillRules'
import { primeRiposte, rallyShape } from '../src/game/mastery'
import { attackShape } from '../src/game/weapons'
import { strikeTiming } from '../src/view/attackCue'
import type { Brush } from '../src/view/art'
import { bashFootprint, readyMarks, techniqueContacts } from '../src/view/masteryArt'
import { ReleaseLayer } from '../src/view/releaseArt'
import { field } from './fixture'
import { Effects } from '../src/view/effects'
import { Feedback } from '../src/view/feedback'
import { pack, unpack } from '../src/game/wire'

function canvasProbe() {
  const ops: { method: string; args: number[] }[] = []
  const g = new Proxy({} as Brush, {
    get(_,method){
      if(method==='createRadialGradient'||method==='createLinearGradient')return ()=>({addColorStop(){}})
      return (...args: number[])=>ops.push({method:String(method),args})
    },
  })
  const calls = (method: string) => ops.filter((v) => v.method === method).map((v) => v.args)
  return { g, calls, ops }
}

// Effects also bakes offscreen pixel sheets for the scenery and enemy
// sectors. Keep those drawing commands out of the main canvas probe.
function spriteSheets(t:TestContext){
  const createElement=()=>({
    getContext(){return Object.assign(canvasProbe().g,{canvas:this})},
  })
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{value:{createElement},configurable:true})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
}

test('personal buff timers accompany the two attack charges only on the player’s side',()=>{
  const {blue,hero,rival}=field()
  Object.assign(blue,{mastery:3,riposte:60,rallyStrike:180,rageUntil:120})
  Object.assign(hero,{echoUntil:30,buff:3})
  const timers=(own:boolean,tick:number)=>{
    const {g,calls}=canvasProbe()
    readyMarks(g,blue,tick,hero,rival,own,100,120)
    return calls('translate').length
  }
  assert.equal(timers(true,15),5)
  assert.equal(timers(false,15),2)
  assert.equal(timers(true,65),3)
  assert.equal(timers(true,180),1)
  hero.buff=0
  assert.equal(timers(true,180),0)
})

test('the ready marks belong to the living commander until the exact exclusive charge deadline', () => {
  const { blue, hero, rival } = field()
  blue.mastery = 3
  const count = (tick: number) => {
    const { g, calls } = canvasProbe()
    readyMarks(g, blue, tick, hero, rival, true, 100, 120)
    return calls('fillRect').length
  }
  assert.equal(count(0), 0)
  blue.riposte = 90
  blue.rallyStrike = 360
  assert(count(89) > count(90))
  assert.equal(count(90), count(359))
  assert(count(359) > 0)
  assert.equal(count(360), 0)
  hero.slot = 0
  hero.back = 12
  assert.equal(count(80), 0)
  hero.slot = -1
  hero.back = 0
  hero.hp = 0
  assert.equal(count(80), 0)
})

test('Q warn and release share the authoritative sector for both seats and every style', () => {
  for (const style of ['standard', 'sweep', 'thrust'] as const) {
    const spec = attackShape({ back: 0 }, 'bash', style)
    for (const own of [false, true])
      for (const zoom of [0.58, 1.88])
        for (const winding of [true, false]) {
          const { g, calls } = canvasProbe()
          bashFootprint(g, style, own, zoom, winding)
          const [x, y, r, left, right] = calls('arc')[0]
          assert.deepEqual([x, y, left, right], [0, 0, -spec.arc / 2, spec.arc / 2])
          assert(Math.abs(r / zoom - spec.reach) < 1e-9)
        }
  }
})

function cut(): Release {
  return {
    x: 500,
    y: 600,
    dir: 0,
    slot: -1,
    serial: 1,
    round: 1,
    tick: 102,
    seq: 1,
    side: 0,
    variant: 'slash',
    outcome: 'hit',
    technique: 3,
    endX: 541,
    endY: 615,
    amount: 45,
    riposte: { x: 541, y: 615 },
  }
}

test('one combined J preserves the ordinary arc on a miss and extends only to a confirmed extra contact', () => {
  for (const weapon of ['sword', 'greatsword', 'axes', 'hammer', 'spear'] as const) {
    for (const hit of [false, true]) {
      const { b, game, hero, right, input, tick } = field(40, { weapon })
      Object.assign(hero, { x: 920, y: 760, dir: 0 })
      b.creatures = []
      b.earn(hero, RANKS[2])
      input({ press: Button.horn })
      tick()
      primeRiposte(hero, b.teams[0], game.tick)
      const spec = attackShape(hero, 'light')
      const rally = rallyShape(hero)
      const spear = weapon === 'spear'
      const heading = spear ? 0 : (rally.arc + spec.arc) / 4
      const distance = rally.reach - 5
      if (hit) {
        Object.assign(right[0], { x: hero.x + 42, y: hero.y })
        Object.assign(right[1], {
          x: hero.x + Math.cos(heading) * distance,
          y: hero.y + Math.sin(heading) * distance,
        })
        for (const target of right.slice(0, 2)) b.train(target, 'knight')
      }
      b.fight.strike(hero, 'light', 0)
      const e = unpack(pack(game)).releases.at(-1)!
      assert.equal(e.technique, 3)
      assert.equal(!!e.riposte, hit)
      assert.equal(!!e.secondary, hit)
      assert.equal(e.arc, Math.round(rally.arc * 1000) / 1000)
      assert.equal(e.radius, rally.reach)
      for (const zoom of [0.58, 1.88]) {
        const before = structuredClone(e)
        const layer = new ReleaseLayer(),
          { g, calls } = canvasProbe()
        layer.accept({ round: 1, tick: e.tick - 1, releases: [] }, 0)
        layer.accept({ round: 1, tick: e.tick + 4, releases: [e] }, 100)
        layer.accept({ round: 1, tick: e.tick + 6, releases: [e] }, 133)
        layer.draw(g, 1, zoom, 135, true)
        assert.equal(calls('translate').filter(([x]) => x === e.x).length, 1)
        const [, , r, left, right] = calls('arc')[0]
        assert(Math.abs(r / zoom - spec.reach) < 1e-8)
        assert(Math.abs(left + spec.arc / 2) < 1e-8)
        assert(Math.abs(right - spec.arc / 2) < 1e-8)
        if (!hit) {
          assert.equal(calls('arc').length, 1)
          assert.equal(calls('setLineDash').length, 0)
          assert.equal(calls('fillRect').length, 0)
        } else if (spear) assert(Math.abs(calls('lineTo').at(-1)![0] / zoom - distance) < 1e-8)
        else assert(Math.abs(calls('arc')[1][4] - heading) < 0.00002)
        assert.deepEqual(e, before)
      }
    }
  }
})

test('a missed charge paints no extra marks and a bow continuation starts on its first resolved contact', () => {
  for (const zoom of [0.58, 1.88]) {
    const { g, calls } = canvasProbe()
    const e = cut()
    e.variant = 'arrow'
    e.riposte = undefined
    e.outcome = 'miss'
    e.amount = 0
    techniqueContacts(g, e, zoom)
    assert.equal(calls('fillRect').length, 0)
    assert.equal(calls('lineTo').length, 0)
    e.outcome = 'hit'
    e.secondary = { x: 744, y: 609 }
    techniqueContacts(g, e, zoom)
    assert.deepEqual(calls('moveTo'), [[41 * zoom, 15 * TILT * zoom]])
    assert.deepEqual(calls('lineTo'), [[244 * zoom, 9 * TILT * zoom]])
  }
})

test('a repeated snapshot draws one Q at the released style and a fresh round drops old effects', () => {
  const { g, calls } = canvasProbe()
  const fx = new Effects(g, new Feedback())
  const { game } = field()
  const spec = attackShape({ back: 0 }, 'bash', 'sweep')
  const f = unpack(pack(game))
  f.fx.push({ kind: 'bash', side: 0, x: 1240, y: 880, dir: 0, amount: 1 })
  const sample = (round: number, tick: number, now: number) => {
    f.round = round
    f.tick = tick
    // The selected style on this later snapshot cannot change the release.
    f.basin!.teams[0].bashStyle = 'thrust'
    fx.add(f, 0, now)
    fx.add(f, 0, now + 1)
    const count = () => calls('arc').filter(([, , r, a, b]) => r === spec.reach && b - a === spec.arc).length
    const before = count()
    fx.draw(now + 20, f, 0, f.heroes, 1, 0, 0, 1, 1280, 800, true, String, [undefined, undefined], false)
    return count() - before
  }
  assert.equal(sample(1, 113, 100), 0)
  assert.equal(sample(1, 123, 160), 1)
  assert.equal(sample(2, 123, 190), 0)
  assert.equal(sample(2, 125, 212), 1)
  fx.clear()
  assert.equal(sample(2, 125, 223), 0)
})

test('both seats anchor a winding Q to the host position even when local movement prediction differs', (t) => {
  spriteSheets(t)
  const { game } = field()
  const f = unpack(pack(game))
  const h = f.heroes[0]
  Object.assign(h, { x: 1240, y: 913, dir: 1.25, act: 'bash', time: 0.016 })
  f.basin!.teams[0].bashStyle = 'thrust'
  const spec = attackShape(h, 'bash', 'thrust')
  assert.deepEqual(strikeTiming(h, 'thrust')?.spec, spec)
  for (const seat of [0, 1] as const) {
    const { g, ops } = canvasProbe()
    const fx = new Effects(g, new Feedback())
    const heroes = structuredClone(f.heroes)
    heroes[seat].x += 9
    heroes[seat].dir += 0.12
    fx.draw(30, f, seat, heroes, 1, 0, 0, 1, 1280, 800, true, String, [undefined, undefined], false)
    const sector = ops.findIndex(({ method, args }) => {
      if (seat === 0) return method === 'arc' && args[2] === spec.reach && args[4] === spec.arc / 2
      return method === 'drawImage' && args[1] === -args[3]/2 && args[2] === -args[4]/2 &&
        args[3] === args[4] && args[3] >= 2*spec.reach && args[3] < 2.2*spec.reach
    })
    assert(sector >= 0)
    const before = ops.slice(0, sector).reverse()
    assert.deepEqual(before.find((v) => v.method === 'translate')?.args, [h.x, h.y * TILT])
    assert.deepEqual(before.find((v) => v.method === 'rotate')?.args, [h.dir])
  }
})

test('an Auto reticle clears only for a spent technique in this commander life', () => {
  const { game } = field()
  const f = unpack(pack(game))
  const h = f.heroes[0]
  h.guide = { x: h.x + 43, y: h.y + 2, target: true, radius: 0 }
  const markers = (event?: Release) => {
    const { g, calls } = canvasProbe()
    const fx = new Effects(g, new Feedback())
    f.releases = event ? [event] : []
    fx.draw(100, f, 0, f.heroes, 1, 0, 0, 1, 1280, 800, true, String, [undefined, undefined], false)
    return calls('translate').filter(([x, y]) => x === 43 && y === 2).length
  }
  const same = { ...cut(), serial: h.life }
  assert.equal(markers(), 1)
  assert.equal(markers(same), 0)
  assert.equal(markers({ ...same, side: 1 }), 1)
  assert.equal(markers({ ...same, technique: undefined, riposte: undefined, variant: 'arrow' }), 1)
  h.life++
  assert.equal(markers(same), 1)
})

test('a timed parry and immediate horn remain separate in either language with or without motion', (t) => {
  spriteSheets(t)
  for (const reduced of [false, true])
    for (const names of [
      ['Parry', 'Battle horn'],
      ['招架', '战斗号角'],
    ]) {
      const { g, calls } = canvasProbe()
      const fx = new Effects(g, new Feedback())
      const { game } = field()
      const f = unpack(pack(game))
      fx.add(f, 0, 0)
      for (const [tick, kind] of ['parry', 'horn'].entries()) {
        f.tick += 2
        f.fx = [{ kind: kind as 'parry' | 'horn', side: 0, x: 1300 + tick * 5, y: 880, dir: 0, amount: 0 }]
        fx.add(f, 0, 101 + tick * 24)
      }
      fx.draw(
        154,
        f,
        0,
        f.heroes,
        0.65,
        0,
        0,
        1,
        1280,
        800,
        reduced,
        (k) => (k === 'parry' ? names[0] : k === 'horn' ? names[1] : k),
        [undefined, undefined],
        false,
      )
      const stamps = calls('fillText').filter(([a]) => names.includes(String(a)))
      assert.equal(stamps.length, 2)
      assert.ok(Math.abs(stamps[0][2] - stamps[1][2]) >= 23)
    }
})

test('only the local respawn drops its caption, keeping the ring, recalls and other captains', (ctx) => {
  spriteSheets(ctx)
  const { g, calls } = canvasProbe(), fx = new Effects(g, new Feedback())
  const f = unpack(pack(field().game)), h = f.heroes[0]
  const x = Math.round(h.x), y = Math.round(h.y)
  f.partner = { ...h, x:x + 96 }
  const arrival = (x: number, side: 0 | 1 = 0) => ({kind:'return' as const, side, x, y, dir:0, amount:0})
  fx.add(f, 0, 0)
  h.life++
  f.tick += 2
  f.fx = [arrival(x + 30), arrival(x), arrival(x + 96), arrival(x + 210, 1)]
  fx.add(f, 0, 100)
  const captions = (now: number) => {
    fx.draw(now, f, 0, f.heroes, 1, 0, 0, 1, 1280, 800, true, String, [undefined, undefined], false)
    return calls('fillText').filter(([label]) => String(label) === 'return').map(([, at]) => at)
  }
  assert.deepEqual(captions(190), [x + 210, x + 96, x + 30])
  assert.equal(calls('arc').filter(([, , r]) => r === 30).length, 4)
  f.tick += 60
  f.fx = [arrival(x)]
  fx.add(f, 0, 1100)
  assert.deepEqual(captions(1190), [x + 210, x + 96, x + 30, x])
})
