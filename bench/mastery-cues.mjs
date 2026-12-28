// Local field cue comparison. Renders the same two-seat receipts in the
// actual World with no HUD, DOM substitutes or release hooks in the client.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const [label, renderer = 'webgl', ...selection] = process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label) && ['webgl', 'canvas'].includes(renderer))
const dir = resolve('.local/ce/art-mastery-' + label)
await mkdir(resolve('.local/ce'), { recursive: true })
await mkdir(dir)
const host = '127.0.0.1'
const port = Number(process.env.MASTERY_PORT ?? 4482)
const vite = await createServer({
  configFile: false,
  root: resolve(import.meta.dirname, '..'),
  cacheDir: resolve('.local/ce/art-mastery-dependencies'),
  server: { host, port, strictPort: true, hmr: false, watch: null },
})
let browser
try {
  await vite.listen()
  browser = await chromium.launch({
    channel: process.env.PLAY_CHANNEL || undefined,
    args: ['--enable-unsafe-swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const errors = []
  if (renderer === 'canvas')
    await page.addInitScript(() => {
      const native = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (k, ...args) {
        return k === 'webgl2' || k === 'webgl' ? null : native.call(this, k, ...args)
      }
    })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/field.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{position:absolute;width:100%;height:100%;image-rendering:pixelated}</style><div id="field"></div>',
    }),
  )
  await page.goto('http://' + host + ':' + port + '/field.html')
  const backend = await page.evaluate(async () => {
    const [
      { field },
      { World },
      { packSeats, unpack },
      { Button, neutral },
      { language, combatText },
      { attackShape },
      { rallyShape },
      { RANKS },
    ] = await Promise.all([
      import('/tests/fixture.ts'),
      import('/src/view/world.ts'),
      import('/src/game/wire.ts'),
      import('/src/game/model.ts'),
      import('/src/i18n.ts'),
      import('/src/game/weapons.ts'),
      import('/src/game/mastery.ts'),
      import('/src/game/skillRules.ts'),
    ])
    const world = new World()
    await world.mount(document.querySelector('#field'))
    const cmd = neutral()
    window.show = ({
      side = 0,
      seat = side,
      zoom = 0.95,
      crowded = false,
      size = crowded ? 250 : 100,
      weapon = 'sword',
      style,
      phase = 'hit',
      charge = 3,
      armor = 'mail',
      specialty = 'guardian',
      quiet = false,
      facing = 0,
      auto = false,
      delay = 0,
    }) => {
      const { game, b, input } = field(size, { weapon, armor, specialty }, undefined, 127)
      const h = game.heroes[side],
        other = game.heroes[1 - side],
        t = b.teams[side]
      const direction = side ? -1 : 1
      const dir = side ? Math.atan2(Math.sin(Math.PI - facing), Math.cos(Math.PI - facing)) : facing
      Object.assign(h, { x: side ? 1820 : 1500, y: 930, dir, weapon })
      Object.assign(t.plan, { weapon, armor, specialty })
      Object.assign(other, { x: h.x + direction * (crowded ? 72 : 233), y: h.y + (crowded ? -36 : 89) })
      game.tick = 720
      b.earn(h, RANKS[style ? 1 : charge === 1 ? 0 : 2])
      for (const squad of game.army.troops)
        for (const u of squad) {
          const d = (side === u.side ? -1 : 1) * direction
          Object.assign(u, {
            x: h.x + d * (crowded ? 47 + (u.slot % 16) * 24 : 900 + (u.slot % 16) * 16),
            y: h.y + (Math.floor(u.slot / 16) - 7) * 25,
            wait: 2,
            stun: 0.75,
          })
        }
      const spec = attackShape(h, 'light')
      const bow = weapon === 'bow',
        spear = weapon === 'spear'
      const incoming = game.army.troops[1 - side].filter((u) => u.kind === 'warrior' && u.hp > 0)
      const point = (a, d) => ({ x: h.x + Math.cos(dir + a) * d, y: h.y + Math.sin(dir + a) * d })
      const place = (index, a, d) => Object.assign(incoming[index], point(a, d))

      // Stage a formation and the desired rank. Attack inputs after this
      // point use the real Battle, its shield rules and two-seat serializer.
      const miss = phase === 'miss'
      if (!miss) {
        place(0, 0, bow ? 84 : 42)
        b.train(incoming[0], 'knight')
        if (bow) place(1, 0, 210)
        else if (spear) {
          place(1, -0.19, 86)
          place(2, 0, 142)
        } else {
          place(1, -0.52, spec.reach - 10)
          if (weapon === 'greatsword') {
            place(2, 0.52, 58)
            place(3, -1.05, 68)
          }
          place(4, spec.arc * 0.6, spec.reach - 4)
        }
      }
      const advance = (n) => {
        for (let i = 0; i < n; i++) game.advance()
      }
      const expect = (yes, what) => {
        if (!yes) throw Error(what)
      }
      if (style) {
        input({ style: { life: h.life, style } }, side)
        advance(1)
        expect((t.bashStyle ?? 'standard') === style, 'Q style not selected')
      }
      if (charge & 1) {
        // Have the opponent fire a real bow light into a fresh guard.
        Object.assign(other, { x: h.x + direction * 225, y: h.y, weapon: 'bow' })
        b.teams[1 - side].plan.weapon = 'bow'
        input({ aim: direction === 1 ? Math.PI : 0, press: Button.attack }, 1 - side)
        input({ aim: dir, press: Button.block, held: Button.block }, side)
        advance(7)
        expect(
          game.releases.some((e) => e.side !== side && e.outcome === 'parry'),
          'a real bow parry is required',
        )
        expect(t.riposte > game.tick, 'parry failed to prime')
        input({}, side)
        input({ dy: 1 }, 1 - side)
        advance(21)
        input({}, 1 - side)
      }
      if (charge & 2) {
        input({ aim: dir, press: Button.horn }, side)
        advance(1)
        expect(t.rallyStrike > game.tick, 'horn failed to prime')
      }
      const before = unpack(packSeats(game)[seat])
      const waiting = phase === 'ready'
      input({ aim: dir, auto, press: waiting || auto ? 0 : style ? Button.bash : Button.attack }, side)
      advance(waiting || phase === 'warn' ? 1 : style ? 3 : 6)
      if (delay) advance(delay)
      const raw = packSeats(game)
      const f = unpack(raw[seat])
      const rival = unpack(raw[1 - seat])
      expect(JSON.stringify(f.releases) === JSON.stringify(rival.releases), 'private release on one side')
      expect(JSON.stringify(f.fx) === JSON.stringify(rival.fx), 'private effect on one side')
      const visible = f.basin.teams[side]
      for (const key of ['mastery', 'riposte', 'rallyStrike', 'bashStyle']) {
        expect(
          visible[key] === t[key] && visible[key] === rival.basin.teams[side][key],
          'disagreed on ' + key,
        )
      }
      if (waiting) {
        expect(!!(charge & 1) === (t.riposte ?? 0) > f.tick, 'wrong riposte marker')
        expect(!!(charge & 2) === (t.rallyStrike ?? 0) > f.tick, 'wrong rally marker')
      } else if (style) {
        const event = f.fx.find((e) => e.side === side && e.kind === 'bash')
        if (phase === 'warn') expect(h.act === 'bash' && !event, 'premature bash')
        else expect(event?.amount === ['standard', 'sweep', 'thrust'].indexOf(style), 'wrong Q receipt')
      } else {
        const [e, ...rest] = f.releases.filter((e) => e.side === side)
        expect(e?.technique === charge && !rest.length, 'wrong empowerment on release')
        expect(e.variant === (bow ? 'arrow' : 'slash'), 'wrong technique variant')
        if (!bow) {
          const shape = charge & 2 ? rallyShape(h) : spec
          const wire = (n) => Math.round(n * 1000) / 1000
          expect(
            e.arc === wire(shape.arc) && e.radius === wire(shape.reach),
            'wrong charged swing geometry ' + JSON.stringify(e),
          )
        }
        expect(!f.fx.some((v) => v.kind === 'light' && v.side === side), 'duplicate slash')
        expect(!!e.riposte === (!miss && !!(charge & 1)), 'wrong push result ' + JSON.stringify(e))
        expect(!!e.secondary === (!miss && !!(charge & 2)), 'wrong extra contact ' + JSON.stringify(e))
        expect(!visible.riposte && !visible.rallyStrike, 'spent charge retained on the commander')
        if (miss) expect(e.outcome === 'miss', 'expected a miss')
      }
      const beforePaint = JSON.stringify(f)
      language(!!seat)
      world.reset(seat, false)
      world.accept(before)
      world.locate(f.heroes[side])
      world.accept(f)
      world.zoom = world.targetZoom = zoom
      const now = performance.now() + 56
      world.paint(now, cmd, 0, quiet, combatText, false)
      if (beforePaint !== JSON.stringify(f)) throw Error('Painting changed the received state')
      return {
        tick: f.tick,
        size,
        mastery: visible.mastery,
        style: visible.bashStyle,
        side,
        seat,
        zoom,
        scale: world.scale,
        quiet,
        fx: f.fx,
        releases: f.releases,
        riposte: t.riposte,
        rallyStrike: t.rallyStrike,
        parries: t.parries,
        bytes: raw[seat].byteLength,
      }
    }
    return world.app.renderer.constructor.name
  })
  assert(backend.toLowerCase().includes(renderer), backend)
  const scenes = {
    riposte: { phase: 'ready', charge: 1 },
    rally: { phase: 'ready', charge: 2, side: 1 },
    both: { phase: 'ready' },
    close: { phase: 'ready', crowded: true },
    far: { phase: 'ready', zoom: 0.58, crowded: true, seat: 1 },
    sweepWarning: { style: 'sweep', phase: 'warn', charge: 0 },
    thrustWarning: { style: 'thrust', phase: 'warn', charge: 0, seat: 1 },
    standard: { style: 'standard', charge: 0 },
    sweep: { style: 'sweep', charge: 0 },
    thrust: { style: 'thrust', charge: 0 },
    sweepFar: { style: 'sweep', charge: 0, seat: 1, zoom: 0.58, crowded: true, quiet: true },
    thrustNear: { style: 'thrust', side: 1, charge: 0, zoom: 1.88, crowded: true },
    counter: { charge: 1, side: 1, seat: 0, zoom: 1.88 },
    rallyCut: { charge: 2 },
    sword: {},
    hammer: { weapon: 'hammer', side: 1, facing: -0.42 },
    axes: { weapon: 'axes', armor: 'lightArmor', specialty: 'assassin' },
    greatsword: { weapon: 'greatsword', armor: 'plate', specialty: 'berserker' },
    spear: { weapon: 'spear', specialty: 'warlord', zoom: 1.88 },
    bow: { weapon: 'bow', specialty: 'ranger' },
    bowFar: { weapon: 'bow', seat: 1, zoom: 0.58, quiet: true },
    bowRed: { weapon: 'bow', side: 1, zoom: 1.88, facing: 0.21 },
    missed: { phase: 'miss' },
    missedSpear: { phase: 'miss', weapon: 'spear', seat: 1 },
    missedBow: { phase: 'miss', weapon: 'bow', quiet: true },
    automatic: { auto: true, charge: 1, size: 40 },
    autoBoth: { auto: true },
    delayed: { delay: 6, seat: 1, quiet: true },
    sweepRed: { side: 1, style: 'sweep', charge: 0, zoom: 0.58, quiet: true },
    thrustGuest: { side: 0, seat: 1, style: 'thrust', charge: 0 },
    blueArrowGuest: { weapon: 'bow', seat: 1 },
    blueSwordGuest: { seat: 1 },
  }
  const result = { backend, scenes: {} }
  for (const name of selection) assert(Object.hasOwn(scenes, name), name)
  for (const [name, scene] of Object.entries(scenes)) {
    if (selection.length && !selection.includes(name)) continue
    const data = await page
      .evaluate((cfg) => window.show(cfg), scene)
      .catch((e) => {
        throw new Error(name + ' ' + e.message)
      })
    await page.screenshot({ path: resolve(dir, name + '.png') })
    result.scenes[name] = { scene, ...data }
  }
  assert.deepEqual(errors, [])
  await writeFile(resolve(dir, 'report.json'), JSON.stringify(result, null, 2))
  console.log(backend, Object.keys(result.scenes).length, 'fields')
} finally {
  await browser?.close()
  await vite.close()
}
