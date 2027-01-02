import test from 'node:test'
import assert from 'node:assert/strict'
import { RELEASE_TICKS, TILT, type Release } from '../src/game/model'
import { ReleaseCursor, shotStyle } from '../src/view/releaseFeed'
import { ReleaseLayer, shotLine, coveredEndpoint } from '../src/view/releaseArt'
import { weaponFocus } from '../src/view/feedback'
import { commitment, boundPose } from '../src/view/releaseAim'
import { escapeCue } from '../src/view/attackCue'
import type { Brush } from '../src/view/art'
import { field } from './fixture'

function shot(patch: Partial<Release> = {}): Release {
  return {
    round: 1,
    side: 0,
    seq: 1,
    tick: 101,
    slot: 8,
    serial: 17,
    x: 100,
    y: 100,
    dir: 0,
    endX: 230,
    endY: 100,
    variant: 'arrow',
    kind: 'archer',
    outcome: 'hit',
    amount: 12,
    ...patch,
  }
}

test('skipping a snapshot retains each controlled cue exactly once, independently on both seats', () => {
  const feed = new ReleaseCursor()
  const events: Release[] = []
  function see(tick: number, ...releases: Release[]) {
    feed.accept({ tick, round: 1, releases }, (e) => events.push(e))
  }
  const launch = shot({ variant: 'shell', kind: 'catapult', outcome: 'launch', amount: 0 })
  const rival = shot({ side: 1 })
  const next = shot({ seq: 2, slot: 14, serial: 59, kind: 'thrower', tick: 109 })
  see(100)
  see(110, launch, rival, next)
  see(112, launch, rival, next)
  const impact = shot({ ...launch, seq: 3, variant: 'impact', tick: 183, outcome: 'hit', amount: 73 })
  see(184, impact)
  see(186, impact)
  assert.deepEqual(events, [launch, rival, next, impact])
  assert.equal(shotStyle(events[2]), 'javelin')
  assert.equal(events[3].serial, launch.serial)
})

test('a new connection or rematch cannot play old history, including a shot from the first frame', () => {
  const feed = new ReleaseCursor(),
    events: Release[] = []
  const see = (round: number, tick: number, ...releases: Release[]) =>
    feed.accept({ round, tick, releases }, (e) => events.push(e))
  see(1, 100)
  see(1, 101 + RELEASE_TICKS, shot())
  feed.clear()
  const recent = shot({ seq: 4, tick: 519 })
  see(1, 519, recent)
  see(1, 521, recent)
  const fresh = shot({ seq: 5, tick: 522 })
  see(1, 522, recent, fresh)
  see(2, 0)
  const rematch = shot({ round: 2, tick: 9 })
  see(2, 11, fresh, rematch)
  assert.deepEqual(events, [fresh, rematch])
})

test('a direct trail uses the resolved endpoint and the tilted field projection at both zoom limits', () => {
  for (const zoom of [0.58, 1.88]) {
    const e = shot({ endX: 46, endY: 380 })
    const { distance, angle } = shotLine(e, zoom)
    assert(Math.abs(Math.cos(angle) * distance - (e.endX - e.x) * zoom) < 1e-8)
    assert(Math.abs(Math.sin(angle) * distance - (e.endY - e.y) * zoom * TILT) < 1e-8)
    const melee = shotLine(shot({ endX: 100, endY: 100, dir: -Math.PI / 2 }), zoom)
    assert.equal(melee.distance, 0)
    assert.equal(melee.angle, -Math.PI / 2)
  }
})

test('short firearm and caster impacts are distinct from the bow and javelin cues', () => {
  assert.equal(shotStyle({ variant: 'arrow' }), 'bow')
  assert.equal(shotStyle({ variant: 'pierce' }), 'bow')
  assert.equal(shotStyle({ variant: 'arrow', kind: 'fireBow' }), 'flame')
  assert.equal(shotStyle({ variant: 'arrow', kind: 'thrower' }), 'javelin')
  assert.equal(shotStyle({ variant: 'shot', kind: 'outrider' }), 'gun')
  assert.equal(shotStyle({ variant: 'shot', kind: 'laser' }), 'laser')
  assert.equal(shotStyle({ variant: 'shot', kind: 'tempest' }), 'magic')
  assert.equal(shotStyle({ variant: 'shot', kind: 'spitter' }), 'acid')
})

test('a delayed shot paints its origin and final contact immediately and expires even on a stalled display', () => {
  const layer = new ReleaseLayer()
  const e = shot({ outcome: 'miss', amount: 0 })
  const positions: number[][] = []
  const g = new Proxy(
    {
      translate: (x: number, y: number) => positions.push([x, y]),
    },
    {
      get: (obj, key) => Reflect.get(obj, key) ?? (() => {}),
    },
  ) as unknown as Brush
  assert.equal(layer.accept({ round: 1, tick: 98, releases: [] }, 1000), false)
  layer.accept({ round: 1, tick: 109, releases: [e] }, 1180)
  layer.accept({ round: 1, tick: 110, releases: [e] }, 1197)
  layer.draw(g, 0, 0.58, 1200, true)
  assert.deepEqual(positions[0], [e.x, e.y * TILT - 8])
  assert.deepEqual(positions.at(-1), [(e.endX - e.x) * 0.58, 0])
  assert.equal(positions.filter(([x]) => x === e.x).length, 1)
  positions.length = 0
  layer.draw(g, 0, 0.58, 1380, true)
  assert.equal(positions.length, 0)
  layer.clear()
  layer.accept({ round: 1, tick: 111, releases: [e] }, 1397)
  layer.draw(g, 0, 0.58, 1398, true)
  assert.equal(positions.length, 0)
})

test('a warned body stays raised while committed, never for independent shell flight', () => {
  const { game, hero, left, right } = field()
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  const v = f.basin!
  hero.back = 26
  hero.slot = 3
  hero.kind = 'catapult'
  v.zones = [
    {
      x: 100,
      y: 100,
      tx: 100,
      ty: 280,
      left: 1.2,
      total: 1.37,
      radius: 55,
      source: 3,
      trail: 'catapult',
      kind: 'shell',
      owner: 0,
      player: true,
    },
  ]
  assert.equal(commitment(f, 0), undefined)
  assert.equal(boundPose(f, 0), undefined)
  const z = v.zones[0]
  hero.kind = 'tank'
  v.teams[0].major = 3
  z.kind = 'charge'
  z.trail = 'tank'
  assert.equal(commitment(f, 0), z)
  assert.deepEqual(boundPose(f, 0), { state: 'preparing', dir: Math.PI / 2 })
  z.source = 1
  assert.equal(boundPose(f, 0), undefined)
  v.teams[0].majorState.openUntil = f.tick + 20
  hero.stun = 0.31
  assert.equal(boundPose(f, 0)?.state, 'exposed')
  v.teams[0].major = -1
  hero.kind = 'archer'
  assert.equal(boundPose(f, 0)?.state, 'disabled')
  hero.stun = undefined
  z.source = 3
  z.kind = 'volley'
  z.trail = 'archer'
  z.player = undefined
  assert.equal(commitment(f, 0), z)
  hero.slot = -1
  assert.equal(commitment(f, 0), undefined)
})

test('a hostile player shell warns through commitment and only suggests a legal dodge', () => {
  const { game, hero, left, right } = field()
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  const v = f.basin!
  hero.back = 24
  hero.slot = 0
  hero.kind = 'wizard'
  const { x, y } = hero
  v.zones = [
    {
      x: x - 136,
      y,
      tx: x,
      ty: y,
      left: 0.8,
      total: 1.37,
      radius: 55,
      source: 0,
      trail: 'catapult',
      kind: 'shell',
      owner: 1,
      player: true,
    },
  ]
  assert.equal(escapeCue(f, 0)?.ready, true)
  v.zones.push({
    x,
    y,
    tx: x - 125,
    ty: y,
    left: 0.74,
    total: 1.11,
    radius: 64,
    source: 0,
    trail: 'wizard',
    kind: 'spell',
    owner: 0,
    player: true,
  })
  assert.match(escapeCue(f, 0)!.name, /locked|暂无法闪避/)
  assert.equal(escapeCue(f, 0)?.ready, false)
  v.zones.pop()
  hero.stun = 0.24
  assert.equal(escapeCue(f, 0)?.ready, false)
  hero.stun = undefined
  hero.act = 'light'
  hero.time = 0.15
  hero.wind = 0.28
  assert.equal(escapeCue(f, 0)?.ready, true)
  hero.x += 74
  assert.equal(escapeCue(f, 0), undefined)
})

test('the navigation arrow yields to weapons but distant enemy shots leave it alone', () => {
  const { game, hero, left, right } = field()
  const f = { ...game.summary(), armies: [left, right] as [typeof left, typeof right] }
  assert.equal(weaponFocus(f, 0), false)
  hero.act = 'windup'
  assert.equal(weaponFocus(f, 0), true)
  hero.act = 'idle'
  f.releases = [shot({ side: 1, x: hero.x + 720, endX: hero.x + 549 })]
  assert.equal(weaponFocus(f, 0), false)
  f.releases[0].endX = hero.x
  f.releases[0].endY = hero.y
  assert.equal(weaponFocus(f, 0), true)
  f.releases = [shot()]
  assert.equal(weaponFocus(f, 0), true)
})

test('minimum and maximum zoom preserve world geometry even when a second result cue is needed', () => {
  const camera = { width: 1280, height: 800, ox: 0, oy: 0, scale: 1, sidebar: false }
  const endpoint = (x: number, y: number) =>
    shot({ endX: x / camera.scale, endY: (y / camera.scale + 8) / TILT })
  for (const scale of [0.58, 1.88]) {
    camera.scale = scale
    assert(!coveredEndpoint(endpoint(460, 330), camera))
    assert(coveredEndpoint(endpoint(399, -1), camera))
    assert(coveredEndpoint(endpoint(421, 61), camera))
    assert(coveredEndpoint(endpoint(1160, 724), camera))
    assert(coveredEndpoint(endpoint(122, 390), { ...camera, sidebar: true }))
    assert(!coveredEndpoint(endpoint(122, 390), camera))
    const edge = endpoint(399, -1)
    const original = { ...edge }
    const layer = new ReleaseLayer()
    layer.accept({ round: 1, tick: 100, releases: [] }, 1000)
    layer.accept({ round: 1, tick: 102, releases: [edge] }, 1030)
    const { hero } = field()
    hero.slot = edge.slot
    let plaques = 0
    const g = new Proxy(
      {
        fillRect: (x: number, y: number, w: number, h: number) => {
          if (w === 44 && h === 26 && x === -22 && y === -13) plaques++
        },
      },
      { get: (o, k) => Reflect.get(o, k) ?? (() => {}) },
    ) as unknown as Brush
    layer.badge(g, hero, camera, 1040)
    assert.equal(plaques, 1)
    assert.deepEqual(edge, original)
    hero.slot++
    layer.badge(g, hero, camera, 1050)
    hero.slot--
    layer.badge(g, hero, camera, 1350)
    assert.equal(plaques, 1)
  }
})
