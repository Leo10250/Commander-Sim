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
  port = Number(process.env.CITY_PORT ?? 4482)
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
      { economicPoint, landmarkPoint, structureHealth, makeSites },
      { CAMPS, neutral, FIELD },
      { language, combatText },
      { tile },
      { activity, QUIET },
    ] = await Promise.all([
      import('/tests/fixture.ts'),
      import('/src/view/world.ts'),
      import('/src/game/wire.ts'),
      import('/src/game/content.ts'),
      import('/src/game/map.ts'),
      import('/src/game/model.ts'),
      import('/src/i18n.ts'),
      import('/src/view/roadArt.ts'),
      import('/src/game/activity.ts'),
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
    // Purely staged illustrations below. Construct each household on the
    // authority before taking a validated wire snapshot. Actual uninterrupted
    // two-sided capture runs are recorded separately by window.expedition.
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
      seed = recipient === 'market' ? 0 : 351,
      crossing = false,
      danger,
      source = -1,
      elapsed = 720,
      holder = side,
      seat = side,
      look,
      onPorch = false,
    }) => {
      language(seat === 1)
      document.querySelector('canvas+canvas').style.display = labels ? 'block' : 'none'
      const { game, b } = field(size, {}, undefined, seed)
      if (crossing)
        for (const [i, trial] of makeSites(seed, false, true).entries()) {
          const prev = b.sites[i]
          if (prev.name !== 'wagon') continue
          for (const m of b.creatures)
            if (Math.hypot(m.x - prev.x, m.y - prev.y) < 65) {
              m.x += trial.x - prev.x
              m.y += trial.y - prev.y
            }
          Object.assign(prev, { x: trial.x, y: trial.y })
        }
      const p = site < 0 ? CAMPS[side] : b.sites[site]
      const hero = game.heroes[side],
        t = b.teams[side]
      game.tick = [48, 80, 300, 540][stage] * 60
      b.stage = stage
      if (site >= 0 && site < 6)
        b.creatures = crossing ? b.creatures.filter((m) => Math.hypot(m.x - p.x, m.y - p.y) > 65) : []
      const dir = side ? -1 : 1
      Object.assign(hero, { x: p.x + dir * (site >= 0 ? 43 : 76), y: p.y + (site >= 0 ? -48 : 52) })
      if (onPorch) Object.assign(hero, { x: side ? FIELD.width - 247 : 247, y: 1115 })
      for (const s of [0, 1])
        for (const u of game.army.troops[s]) {
          const center = site === 2 || site >= 6 || look ? 180 : 1430
          u.x = s ? FIELD.width - center + (u.slot % 13) * 10 : center - (u.slot % 13) * 10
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
      if (site >= 0 && site < 6) Object.assign(p, { owner: side, raisedAt: 2400, guarded: false })
      if (site === 4 || site === 5)
        b.land.add(side, site, 'bastion', { x: p.x + (p.x < 1660 ? 148 : -148), y: p.y - 12 }, true)
      const lot = (k) => b.land.add(side, site, k, economicPoint(p, ECONOMY.indexOf(k), site < 0, side), true)
      if ((era || damage) && site !== 2 && site < 6) {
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
      const authority = site < 0 ? t : p
      if (danger === 'evacuating') authority.evacuation = { start: game.tick - 42 }
      if (damage === 'raid' || danger === 'disrupted') authority.evacuation = { start: game.tick - 182 }
      if (danger === 'returning')
        authority.evacuation = { start: game.tick - 1150, clear: game.tick - QUIET - 76 }
      world.reset(seat, false)
      if (returning) {
        const now = game.tick,
          x = hero.x
        game.tick -= elapsed + 1
        hero.x = p.x + dir * 460
        world.accept(unpack(pack(game, seat)))
        paint(quiet)
        game.tick = now
        hero.x = x
      }
      if (recipient) {
        game.tick -= elapsed
        if (recipient === 'wagon') {
          const i = source >= 0 ? source : b.sites.findIndex((v, i) => v.name === 'wagon' && i % 2 === side)
          const wagon = b.sites[i]
          Object.assign(wagon, { owner: side, spent: true, guarded: false, raisedAt: game.tick })
          b.creatures = b.creatures.filter((m) => Math.hypot(m.x - wagon.x, m.y - wagon.y) > 65)
          b.expeditions.convert(i, side)
          wagon.owner = holder
        } else {
          const village = b.sites[side]
          Object.assign(village, { owner: side, guarded: false, raisedAt: game.tick })
          b.expeditions.village(village, side)
        }
        game.tick += elapsed
      }
      const bytes = pack(game, seat)
      const f = unpack(bytes)
      if (f.basin.teams[side].household !== recipient) throw Error('Incorrect recipient after packing')
      const before = JSON.stringify(f)
      world.accept(f)
      if (returning) world.locate(f.heroes[side])
      if (look) world.locate({ x: look[0], y: look[1] })
      if (gate === 'repaired') world.locate(f.basin.buildings.find((x) => x.kind === 'gate'))
      world.zoom = world.targetZoom = zoom
      meter.upload = 0
      meter.draw = 0
      const start = performance.now()
      paint(quiet)
      const firstMs = performance.now() - start
      if (JSON.stringify(f) !== before) throw Error('Painting changed the decoded game')
      const count = (first, n) =>
        world.districts.children.filter(
          (c) => c.visible && world.districts.atlas.slice(first, first + n).includes(c.texture),
        ).length
      const residents = count(0, 4)
      return {
        bytes: bytes.byteLength,
        buildings: b.buildings.length,
        firstMs,
        meter: { ...meter },
        residents,
        activity: activity(authority.evacuation, f.tick),
        retreat: count(tile.retreat, 2),
        returning: count(tile.return, 2),
        carts: count(tile.cart, 2),
        clues: count(tile.sign, 1),
        glints: count(tile.glint, 1),
        posts: count(tile.neutral, 3),
      }
    }
    // No alterations to fighters, production, claiming or ownership.
    // Send the real 15% expedition from each bank at the opening. Keep
    // the capture history independent from the staged art comparisons.
    window.expedition = (seed) => {
      const { game, b, input, tick } = field(100, {}, undefined, seed)
      const pair = seed === 351 ? 6 : seed === 1 ? 8 : 0
      for (const s of [0, 1]) input({ dispatch: b.sites[pair + s] }, s)
      tick(260)
      const before = [pack(game, 0), pack(game, 1)]
      const received = [0, 0]
      while (game.tick < 1800 && (!received[0] || !received[1])) {
        tick()
        for (const s of [0, 1]) if (!received[s] && b.teams[s].household) received[s] = game.tick
      }
      if (!received[0] || !received[1]) throw Error('Matched opening missed an expedition')
      tick(48)
      const captured = [pack(game, 0), pack(game, 1)]
      const crossed = []
      // Walk both commanders home with ordinary movement input. Sample
      // the real crossing of the home threshold to time the two glints.
      for (let i = 0; i < 215; i++) {
        for (const s of [0, 1])
          input({ dx: Math.abs(CAMPS[s].x - game.heroes[s].x) > 95 ? (s ? 1 : -1) : 0 }, s)
        tick()
        for (const s of [0, 1]) {
          const h = game.heroes[s]
          if (!crossed[s] && Math.hypot(h.x - CAMPS[s].x, h.y - CAMPS[s].y) <= 360) crossed[s] = pack(game, s)
        }
        if (game.heroes.every((h, s) => Math.abs(CAMPS[s].x - h.x) <= 95)) break
      }
      if (!crossed[0] || !crossed[1]) throw Error('A commander did not make it home')
      window.observe = (s, location) => {
        const home = location !== 'site' && location !== 'hero'
        const authority = pack(game, s),
          original = home ? authority : captured[s]
        const f = unpack(original),
          saved = JSON.stringify(f)
        const v = f.basin,
          source = v.sites[pair + s]
        const type = v.teams[s].household
        if (type !== (pair ? 'wagon' : 'market')) throw Error('Wrong seat receipt')
        const district = world.districts
        world.reset(s, false)
        language(!!s)
        document.querySelector('canvas+canvas').style.display = location === 'porch' ? 'block' : 'none'
        world.accept(unpack(before[s]))
        paint(false)
        if (home) {
          world.accept(unpack(captured[s]))
          paint(false)
          world.accept(unpack(crossed[s]))
          paint(false)
        }
        world.accept(f)
        world.locate(location === 'site' ? source : f.heroes[s])
        world.zoom = world.targetZoom = location === 'far' ? 0.58 : location === 'site' ? 1.14 : 0.95
        paint(false)
        const glints = district.children.filter(
          (c) => c.visible && c.texture === district.atlas[tile.glint],
        ).length
        if (home && !bare && glints < 4) throw Error('Earned change missed on homecoming')
        const count = () =>
          district.children.filter((c) => c.visible && district.atlas.slice(0, 4).includes(c.texture)).length
        const originalCount = count()
        if (location === 'hidden') {
          const all = []
          for (const p of district.cache.values()) {
            all.push([p, p.people])
            p.people = []
          }
          paint(false)
          for (const [p, people] of all) p.people = people
          if (!bare && (!originalCount || count())) throw Error('Resident visibility failed')
        }
        const again = new Uint8Array(pack(game, s))
        if (
          JSON.stringify(f) !== saved ||
          authority.byteLength !== again.byteLength ||
          new Uint8Array(authority).some((b, i) => again[i] !== b)
        )
          throw Error('Authority or decoded frame changed during illustration')
        return {
          s,
          location,
          tick: f.tick,
          at: received[s],
          type,
          riders: source.rescue?.riders,
          nearby: source.rescue?.nearby,
          fought: source.rescue?.fought,
          owner: source.owner,
          primary: originalCount,
          residents: count(),
          bytes: original.byteLength,
          glints,
          identical: true,
        }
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
      const team = f.basin.teams[0]
      const time = [],
        live = []
      for (let i = 0; i < 36; i++) {
        await new Promise(requestAnimationFrame)
        f.tick++
        if (i % 2) delete team.evacuation
        else team.evacuation = { start: f.tick - 121 }
        const begin = performance.now()
        paint(false)
        time.push(performance.now() - begin)
        live.push(meter.live)
        if (d.cache.get(-1).closed !== !(i % 2)) throw Error('Settlement did not react to danger')
      }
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
        24 * 24 * tile.count * 4,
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
      firstWagon: { era: 0, recipient: 'wagon', returning: true },
      firstMarket: { era: 0, recipient: 'market', returning: true, side: 1 },
      porch: { recipient: 'wagon', labels: true },
      porchFar: { recipient: 'wagon', labels: true, zoom: 0.58 },
      porchFarRed: { recipient: 'wagon', labels: true, zoom: 0.58, side: 1 },
      porchFarMarket: { recipient: 'market', labels: true, zoom: 0.58 },
      porchFarMarketRed: { recipient: 'market', labels: true, zoom: 0.58, side: 1 },
      porchFarStanding: { recipient: 'wagon', labels: true, zoom: 0.58, onPorch: true },
      porchNear: { recipient: 'wagon', labels: true, zoom: 1.88 },
      porchStanding: { recipient: 'wagon', labels: true, onPorch: true },
      porchRed: { recipient: 'wagon', labels: true, side: 1, path: 'alien' },
      firstFarm: { era: 0, site: 0 },
      movingOut: { danger: 'evacuating', recipient: 'wagon' },
      comingBack: { danger: 'returning', recipient: 'wagon' },
      villageRetreat: { site: 0, danger: 'evacuating', side: 1 },
      villageSilent: { site: 0, danger: 'disrupted', side: 1 },
      villageReturn: { site: 0, danger: 'returning', side: 1 },
      quietReturn: { site: 0, danger: 'returning', side: 1, quiet: true },
      gateMarket: { site: 2, gate: true, zoom: 1.35 },
      gateQuiet: { site: 2, gate: true, danger: 'disrupted', zoom: 1.35 },
      southFork: { era: 0, site: 6, look: [495, 1175] },
      northFork: { era: 0, site: 9, seed: 1, side: 1, look: [2412, 526] },
      crossingNorth: { era: 0, site: 8, seed: 1, crossing: true, look: [1479, 900] },
      crossingSouth: { era: 0, site: 7, side: 1, crossing: true, look: [1810, 950] },
      fortifiedNorth: {
        site: 5,
        side: 1,
        seed: 1,
        crossing: true,
        look: [1812, 896],
        gate: true,
        fort: true,
        labels: true,
      },
      fortifiedSouth: {
        site: 4,
        crossing: true,
        look: [1508, 1037],
        gate: true,
        fort: true,
        labels: true,
      },
      opening: { era: 0, site: 6, recipient: 'wagon', elapsed: 42 },
      afterLoss: { era: 0, site: 6, recipient: 'wagon', elapsed: 84, holder: 1, seat: 1, look: [820, 1460] },
      crossingHome: { era: 0, site: 7, recipient: 'wagon', source: 7, elapsed: 317, look: [1660, 1548] },
      passingNorth: {
        era: 0,
        site: 9,
        recipient: 'wagon',
        source: 9,
        seed: 1,
        elapsed: 433,
        look: [1070, 340],
      },
      passingSouth: { era: 0, site: 7, recipient: 'wagon', source: 7, elapsed: 627, look: [820, 1430] },
      passingGate: {
        site: 4,
        crossing: true,
        gate: true,
        fort: true,
        recipient: 'wagon',
        source: 7,
        elapsed: 149,
        look: [1508, 950],
      },
      homeAfterLoss: { era: 0, holder: 1, recipient: 'wagon', side: 0 },
      publicLead: { era: 0, site: 6, labels: true },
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
      if (cfg.quiet && result.districts) {
        const check = await page.evaluate(() => window.checkQuiet())
        result.art[name].motion = check
        assert(check.still && check.animated)
      }
    }
    const initial = Object.values(result.art).map((x) => x.firstMs)
    if (result.districts) {
      assert(result.art.beginning.residents > 0)
      assert.equal(result.art.raid.residents, 0)
      assert.equal(result.art.far.residents, 0)
      assert(result.art.repaired.residents > 0)
      assert(result.art.firstWagon.glints >= 4 && result.art.firstMarket.glints >= 4)
      assert(result.art.movingOut.retreat > 0 && result.art.comingBack.returning > 0)
      assert(result.art.villageRetreat.retreat > 0 && result.art.villageReturn.returning > 0)
      assert.equal(result.art.villageSilent.residents, 0)
      assert.equal(result.art.gateQuiet.residents, 0)
      assert(result.art.gateMarket.residents >= 2)
      for (const name of ['southFork', 'northFork', 'crossingNorth', 'crossingSouth'])
        assert(result.art[name].clues > 0, name)
      for (const name of [
        'opening',
        'afterLoss',
        'crossingHome',
        'passingNorth',
        'passingSouth',
        'passingGate',
      ])
        assert.equal(result.art[name].carts, 1, name)
    }
    console.log(
      Object.keys(result.art).length,
      'scenes. First paint (ms)',
      initial.map((x) => x.toFixed(1)).join(' '),
    )
    if (result.districts) {
      result.natural = {}
      for (const seed of [351, 1, 0]) {
        await page.evaluate((seed) => window.expedition(seed), seed)
        for (const side of [0, 1]) {
          for (const location of ['site', 'hero', 'home', 'porch', 'hidden', 'far']) {
            const name = ['claim', seed, side, location].join('-')
            result.natural[name] = await page.evaluate(([s, k]) => window.observe(s, k), [side, location])
            if (location !== 'far') await shot(name)
          }
        }
      }
      console.log(Object.keys(result.natural).length, 'unmodified opening views')
    }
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
