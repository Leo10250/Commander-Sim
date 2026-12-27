// Home, occupation and local-only activity probes. No plugin, override
// or synthetic population is bundled into the released game.
// node bench/settlements.mjs LABEL [art|load|both] [webgl|canvas|bare]
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const [label, mode = 'both', render = 'webgl'] = process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label) && ['art', 'load', 'both'].includes(mode))
assert(['webgl', 'canvas', 'bare'].includes(render))
if (render === 'bare') assert.equal(mode, 'art')
const dir = resolve('.local/ce/art-city-' + label)
await mkdir(resolve('.local/ce'), { recursive: true })
await mkdir(dir)
const host = '127.0.0.1',
  port = Number(process.env.CITY_PORT ?? 4442)
const vite = await createServer({
  configFile: false,
  cacheDir: resolve('.local/ce/art-city-dependencies'),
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
  if (render === 'canvas')
    await page.addInitScript(() => {
      const native = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (k, ...args) {
        return k === 'webgl2' || k === 'webgl' ? null : native.call(this, k, ...args)
      }
    })
  page.on('pageerror', (e) => errors.push(String(e)))
  await page.route('**/art.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{position:absolute;width:100%;height:100%;image-rendering:pixelated}canvas+canvas{display:none}</style><div id="field"></div>',
    }),
  )
  await page.goto('http://' + host + ':' + port + '/art.html')
  assert.equal(await page.locator('body > #field').count(), 1)
  await page.evaluate(async (bare) => {
    const [
      { field },
      { World },
      { pack, unpack },
      content,
      { economicPoint, landmarkPoint, structureHealth },
      { CAMPS, neutral, FIELD },
      { language, combatText },
    ] = await Promise.all([
      import('/tests/fixture.ts'),
      import('/src/view/world.ts'),
      import('/src/game/wire.ts'),
      import('/src/game/content.ts'),
      import('/src/game/map.ts'),
      import('/src/game/model.ts'),
      import('/src/i18n.ts'),
    ])
    const meter = { draw: 0, upload: 0, live: 0 }
    for (const k of [
      'drawElements',
      'drawArrays',
      'texImage2D',
      'texSubImage2D',
      'createTexture',
      'deleteTexture',
    ]) {
      const native = WebGL2RenderingContext.prototype[k]
      WebGL2RenderingContext.prototype[k] = function (...args) {
        if (k === 'createTexture') meter.live++
        else if (k === 'deleteTexture') meter.live--
        else meter[k.startsWith('draw') ? 'draw' : 'upload']++
        return native.apply(this, args)
      }
    }
    const world = new World()
    await world.mount(document.querySelector('#field'))
    if (bare) world.districts.update = () => {}
    const { LANDMARKS, FINALS, PATHS, FAMILIES, MILESTONES, ECONOMY } = content
    const cmd = neutral()
    const paint = (quiet) => world.paint(performance.now(), cmd, 0, quiet, combatText, false)
    // Staged legal silhouettes. An optional home marker lets the relief be
    // inspected independently from the M2 first-expedition gameplay gate.
    window.renderer = world.app.renderer.constructor.name
    window.stage = ({
      era = 3,
      path = 'modern',
      family,
      damage,
      recipient,
      site = -1,
      side = 0,
      fort = false,
      gate = false,
      quiet = false,
      labels = false,
      zoom = 1.14,
      size = 40,
      stage = 0,
      returning = false,
    }) => {
      language(side === 1)
      document.querySelector('canvas+canvas').style.display = labels ? 'block' : 'none'
      const { game, b } = field(size, {}, undefined, 351)
      const p = site < 0 ? CAMPS[side] : b.sites[site]
      const hero = game.heroes[side],
        t = b.teams[side]
      game.tick = [48, 80, 300, 540][stage] * 60
      b.stage = stage
      if (site >= 0) b.creatures = []
      const dir = side ? -1 : 1
      Object.assign(hero, { x: p.x + dir * (site >= 0 ? 43 : 76), y: p.y + (site >= 0 ? -48 : 52) })
      for (const s of [0, 1])
        for (const u of game.army.troops[s]) {
          u.x = s ? FIELD.width - 1430 + (u.slot % 13) * 10 : 1430 - (u.slot % 13) * 10
        }
      t.points = MILESTONES[era]
      t.era = era
      const idx = PATHS.indexOf(path)
      if (era > 0 && path) {
        t.primary = family ?? FAMILIES[Math.floor(idx / 2)]
        t.phase = 1
        b.land.add(
          side,
          -1,
          LANDMARKS[FAMILIES.indexOf(t.primary)],
          landmarkPoint(CAMPS[side], side, true, 0),
          true,
        )
        if (era >= 2) {
          t.path = path
          t.phase = 2
          b.land.add(side, -1, FINALS[idx], landmarkPoint(CAMPS[side], side, true, 2), true)
        }
      }
      if (site >= 0) Object.assign(p, { owner: side, raisedAt: 2400, guarded: false })
      if (site >= 4)
        b.land.add(side, site, 'bastion', { x: p.x + (p.x < 1660 ? 148 : -148), y: p.y - 12 }, true)
      const lot = (k) => b.land.add(side, site, k, economicPoint(p, ECONOMY.indexOf(k), site < 0, side), true)
      if (era || damage) {
        const post = lot('barracks')
        if (damage) {
          post.scar = true
          if (damage !== 'repaired') {
            post.hp = 0
            if (damage === 'raid') {
              post.down = 7
              post.clear = 10
              if (site >= 0) p.contested = true
            }
          }
        }
      }
      if (gate) {
        const root = lot('gate')
        if (gate === 'repaired') root.scar = true
      }
      if (fort) {
        const post = b.buildings.find((x) => x.kind === 'bastion' && x.owner === side && x.site === site)
        post.kind = 'fort'
        post.hp = post.max = structureHealth(post.kind)
        for (const dy of [-63, 63]) b.land.add(side, site, 'wall', { x: post.x, y: post.y + dy }, true)
      }
      const bytes = pack(game, side)
      const f = unpack(bytes)
      if (recipient) f.basin.teams[side].household = recipient
      const before = JSON.stringify(f)
      world.reset(side, false)
      if (returning) {
        const away = structuredClone(f)
        away.tick -= 150
        away.heroes[side].x = p.x + dir * 460
        delete away.basin.teams[side].household
        world.accept(away)
        paint(quiet)
      }
      world.accept(f)
      if (returning) world.locate(f.heroes[side])
      if (gate === 'repaired') world.locate(f.basin.buildings.find((x) => x.kind === 'gate'))
      world.zoom = world.targetZoom = zoom
      meter.upload = 0
      meter.draw = 0
      const start = performance.now()
      paint(quiet)
      const firstMs = performance.now() - start
      if (JSON.stringify(f) !== before) throw Error('Painting changed the decoded game')
      const residents = world.districts.children.filter(
        (c) => c.visible && world.districts.atlas.slice(0, 4).includes(c.texture),
      ).length
      return {
        bytes: bytes.byteLength,
        buildings: b.buildings.length,
        firstMs,
        meter: { ...meter },
        residents,
      }
    }
    window.checkQuiet = () => {
      const d = world.districts,
        f = world.current,
        tick = f.tick,
        before = JSON.stringify(f)
      const scan = () =>
        d.children
          .filter((c) => c.visible)
          .map((c) => [c.x, c.y, c.scale.x, c.scale.y, c.alpha, d.atlas.indexOf(c.texture)])
      const start = scan()
      f.tick += 95
      paint(true)
      const still = scan()
      paint(false)
      const moving = scan()
      f.tick = tick
      if (JSON.stringify(f) !== before) throw Error('Reduced motion changed the decoded game')
      return {
        still: JSON.stringify(start) === JSON.stringify(still),
        animated: JSON.stringify(still) !== JSON.stringify(moving),
        sprites: start.length,
      }
    }
    const stats = (a) => {
      a.sort((a, b) => a - b)
      return [0.5, 0.95, 0.99, 1].map((q) =>
        Number(a[Math.min(a.length - 1, Math.floor(a.length * q))].toFixed(3)),
      )
    }
    window.refresh = async () => {
      const d = world.districts,
        f = world.current,
        tick = f.tick,
        before = JSON.stringify(f)
      const signals = f.basin.teams[0].signals,
        start = { ...signals }
      const time = [],
        live = []
      const slot = f.basin.buildings.findIndex((x) => x.kind === 'barracks')
      for (let i = 0; i < 36; i++) {
        await new Promise(requestAnimationFrame)
        f.tick++
        signals.attack = f.tick
        signals.risk = i % 2 ? -1 : slot
        const begin = performance.now()
        paint(false)
        time.push(performance.now() - begin)
        live.push(meter.live)
        if (d.cache.get(-1).closed !== !(i % 2)) throw Error('Settlement did not react to danger')
      }
      Object.assign(signals, start)
      f.tick = tick
      if (JSON.stringify(f) !== before) throw Error('Refreshing changed the decoded game')
      return { frames: time.length, paint: stats(time), textures: live, parcels: d.cache.size }
    }
    window.load = async (n) => {
      const districts = world.districts
      const { people } = districts.cache.get(-1)
      people.length = 0
      for (let i = 0; i < n; i++) {
        const x = 86 + (i % 20) * 31,
          y = 627 + Math.floor(i / 20) * 40
        people.push({ from: { x, y }, to: { x: x + 25, y: y + 14 }, basket: !!(i % 2), offset: i * 53 })
      }
      // Generate no game-side actors or authority writes. Clock is the only
      // changed snapshot field. Compare the full decoded payload afterwards.
      const f = world.current,
        tick = f.tick,
        before = JSON.stringify(f)
      const samples = [],
        intervals = [],
        draws = []
      let last = 0
      for (let j = 0; j < 420; j++) {
        const now = await new Promise(requestAnimationFrame)
        if (j === 60) meter.upload = 0
        f.tick++
        meter.draw = 0
        const start = performance.now()
        paint(false)
        if (j >= 60) {
          samples.push(performance.now() - start)
          intervals.push(now - last)
          draws.push(meter.draw)
        }
        last = now
      }
      f.tick = tick
      if (JSON.stringify(f) !== before) throw Error('Residents changed the decoded game')
      const count = districts.children.filter(
        (c) => c.visible && districts.atlas.slice(0, 4).includes(c.texture),
      ).length
      const rgba = Array.from(districts.cache.values(), (p) => p.texture.width * p.texture.height * 4).reduce(
        (a, b) => a + b,
        24 * 24 * 6 * 4,
      )
      return {
        n,
        count,
        rgba,
        frames: samples.length,
        paint: stats(samples),
        rAF: stats(intervals),
        draw: stats(draws),
        uploads: meter.upload,
        digestUnchanged: true,
      }
    }
  }, render === 'bare')
  const result = {
    renderer: await page.evaluate(() => window.renderer),
    districts: render !== 'bare',
    art: {},
    load: [],
  }
  console.log(result.renderer)
  assert(result.renderer.toLowerCase().includes(render === 'bare' ? 'webgl' : render))
  const shot = async (name) => page.screenshot({ path: resolve(dir, name + '.png') })
  if (mode !== 'load') {
    const scenes = {
      beginning: { era: 0 },
      first: { era: 1, path: null },
      family: { era: 1, path: 'alien' },
      branch: { era: 2, path: 'magic' },
      modern: {},
      alien: { path: 'alien' },
      magic: { path: 'magic' },
      mythic: { path: 'mythic' },
      horde: { path: 'horde' },
      monster: { path: 'monster' },
      fort: { fort: true, gate: true, labels: true },
      healedGate: { gate: 'repaired', zoom: 1.88 },
      raid: { damage: 'raid' },
      ruins: { damage: 'ruins' },
      repaired: { damage: 'repaired' },
      rescue: { recipient: 'wagon' },
      returning: { recipient: 'wagon', returning: true },
      dusk: { recipient: 'wagon', path: 'mythic', side: 1, stage: 3 },
      market: { recipient: 'market' },
      quiet: { path: 'monster', quiet: true, zoom: 1.88 },
      far: { side: 1, zoom: 0.58, path: 'magic', gate: true },
      village: { site: 0, side: 0, path: 'mythic' },
      recapture: { site: 0, side: 1, path: 'horde', damage: 'ruins', gate: true },
      villageFixed: { site: 0, side: 1, path: 'horde', damage: 'repaired', gate: true },
      forward: { site: 4, side: 0, path: 'alien', gate: true, fort: true },
      chinese: { site: 1, side: 1, path: 'monster', labels: true },
    }
    for (const [name, cfg] of Object.entries(scenes)) {
      const facts = await page.evaluate((cfg) => window.stage(cfg), cfg)
      await shot(name)
      result.art[name] = { cfg, ...facts }
      if (name === 'quiet' && result.districts) {
        result.quiet = await page.evaluate(() => window.checkQuiet())
        assert(result.quiet.still && result.quiet.animated)
      }
    }
    const initial = Object.values(result.art).map((x) => x.firstMs)
    if (result.districts) {
      assert(result.art.beginning.residents > 0)
      assert.equal(result.art.raid.residents, 0)
      assert.equal(result.art.far.residents, 0)
      assert(result.art.repaired.residents > 0)
    }
    console.log(
      Object.keys(result.art).length,
      'scenes. First paint (ms)',
      initial.map((x) => x.toFixed(1)).join(' '),
    )
  }
  if (mode !== 'art') {
    await page.evaluate(() =>
      window.stage({ size: 250, path: 'modern', gate: true, fort: true, zoom: 1.1, labels: true }),
    )
    result.refresh = await page.evaluate(() => window.refresh())
    console.log('Repeated transitions', JSON.stringify(result.refresh))
    assert.equal(result.refresh.textures.at(-1), result.refresh.textures.at(1))
    assert(result.refresh.parcels <= 6)
    for (const n of [0, 100, 200, 300]) {
      const r = await page.evaluate((n) => window.load(n), n)
      console.log(JSON.stringify(r))
      assert.equal(r.count, n)
      result.load.push(r)
      await shot('load-' + n)
    }
  }
  assert.deepEqual(errors, [])
  await writeFile(resolve(dir, 'report.json'), JSON.stringify(result, null, 2))
} finally {
  await browser?.close()
  await vite.close()
}
