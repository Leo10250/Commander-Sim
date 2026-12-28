// Native Chrome zoom on a new disposable profile. No existing profile, public
// signaling, simulation setup, debug hook or generated outcome. See viewport-notes.md.
import { chromium } from '@playwright/test'
import { build, preview } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { release } from 'node:os'
import { inspectView, observeMarker } from './viewport-probe.mjs'

const [label, ...flags] = process.argv.slice(2)
assert(label && /^[a-z0-9-]+$/.test(label), 'Provide a new lowercase label')
const boolean = (name) => flags.includes('--' + name)
const list = (name, fallback) =>
  flags
    .find((f) => f.startsWith('--' + name + '='))
    ?.split('=')[1]
    .split(',') || fallback
const pilot = boolean('pilot'),
  fixed = boolean('fixed-window')
const dimensions = [
  [1152, 720],
  [1280, 800],
  [1440, 900],
  [1512, 982],
  [1920, 1080],
]
const widths = list('widths', pilot ? [1152] : dimensions.map((x) => x[0])).map(Number)
const scales = list('scales', pilot ? [125] : [90, 100, 125, 150]).map(Number)
const languages = list('locales', pilot ? ['en-US'] : ['en-US', 'zh-CN'])
const scenes = list('panels', ['works', 'skills', 'supply', 'mission', ...(boolean('map') ? ['map'] : [])])
const host = '127.0.0.1',
  port = Number(process.env.VIEW_PORT || 4430)
for (const f of flags)
  assert(
    /^--(pilot|fixed-window|inputs|map|growth|strict|all-shots|gray|normal-motion|no-shots|menus|scale-only|(?:locales|scales|widths|panels)=.+)$/.test(
      f,
    ),
    'Unknown ' + f,
  )
assert(Number.isInteger(port) && port > 1024 && port < 65535)
assert(widths.every((n) => dimensions.some((d) => d[0] === n)))
assert(scales.every((n) => [90, 100, 125, 150].includes(n)))
assert(languages.every((l) => ['en-US', 'zh-CN'].includes(l)))
assert(
  scenes.every((n) =>
    ['works', 'skills', 'supply', 'mission', 'map', 'finds', 'book', 'landmark'].includes(n),
  ),
)
const out = resolve('.local/ce', 'viewport-' + label)
await mkdir(resolve('.local/ce'), { recursive: true })
await mkdir(out)
const origin = 'http://' + host + ':' + port + '/'
process.env.VITE_SIGNAL_URL = 'http://' + host + ':' + (port + 1) + '/'
const config = {
  root: process.env.BENCH_ROOT || process.cwd(),
  configFile: false,
  base: './',
  worker: { format: 'es' },
  logLevel: 'error',
  build: { target: 'es2022', outDir: resolve(out, 'client'), emptyOutDir: false },
  preview: { host, port, strictPort: true },
}
const runs = [],
  errors = [],
  reviewed = new Set()
const metadata = {
  label,
  flags,
  started: new Date().toISOString(),
  node: process.version,
  os: release(),
  widths,
  scales,
  languages,
  fixed,
  scenes,
}
const record = (name, data) => writeFile(resolve(out, name + '.json'), JSON.stringify(data, null, 2))
const press = (p, key) => p.keyboard.press(key)
const act = (p, key) => p.locator('[data-act="' + key + '"]:visible').first()
const stage = (p, name) => p.locator('#app[data-stage="' + name + '"]').waitFor()
const round = (x) => Math.round(x * 10) / 10
const shown = async (p, target) => p.locator(target).first().isVisible()
async function challenge(p, log) {
  // Verify the status HUD in the same panel the player sees. Do not mutate
  // fighter or queue state to manufacture a successful dodge.
  const keys = p.keyboard
  log.commands.push('K down')
  await keys.down('k')
  const block = await p
    .locator('[data-skill=block][data-state=active]')
    .waitFor({ timeout: 1100 })
    .then(
      () => true,
      () => false,
    )
  await keys.up('k')
  log.commands.push('K up', 'W down', 'Space')
  await keys.down('w')
  await keys.press('Space')
  const dash = await p
    .locator('[data-skill=dash][data-state=cooling]')
    .waitFor({ timeout: 1100 })
    .then(
      () => true,
      () => false,
    )
  await keys.up('w')
  log.commands.push('W up')
  const panel = await shown(p, '#office')
  log.combat = { block, dash, panel }
  if (!block || !dash || !panel) errors.push([log.id, 'defense or panel lost', log.combat])
}
async function resize(p, w, h, ratio) {
  const width = fixed ? w : Math.round(w * ratio),
    height = fixed ? h : Math.round(h * ratio)
  const expected = fixed ? [Math.round(w / ratio), Math.round(h / ratio)] : [w, h]
  const old = p.viewportSize()
  if (old.width !== width || old.height !== height) await p.setViewportSize({ width, height })
  await p.evaluate(async () => {
    await document.fonts.ready
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
  })
  return { width: expected[0], height: expected[1], surface: [width, height] }
}
async function nativeZoom(settings, p, z) {
  const ratio = z / 100
  await settings.bringToFront()
  const select = settings.locator('#zoomLevel')
  await select.selectOption(String(ratio))
  assert.equal(await select.inputValue(), String(ratio))
  await p.bringToFront()
  await p.waitForFunction((d) => Math.abs(devicePixelRatio - d) < 0.002 && visualViewport.scale === 1, ratio)
}
async function camera(p, dir) {
  const target = dir === 'far' ? 0.58 : 1.88
  for (let i = 0; i < 11; i++) await press(p, dir === 'far' ? '-' : '=')
  await p.waitForFunction((n) => window.fieldMarker && Math.abs(window.fieldMarker.zoom - n) < 0.0005, target)
  return target
}
const summarize = () => {
  const views = runs.flatMap((run) => run.views)
  const gather = (pick) => {
    const data = {}
    for (const v of views)
      for (const id of new Set(pick(v))) {
        const item = (data[id] ??= { count: 0, first: v.id })
        item.count++
      }
    return data
  }
  const targets = views.flatMap((v) => v.targets)
  const zoom = views.map((v) => v.zoom).filter(Boolean)
  const contrast = views.reduce((n, v) => n + v.contrast.tested, 0)
  const unresolved = views.reduce((n, v) => n + v.contrast.unresolved, 0)
  const minimum = (key) => {
    const xs = views.map((v) => v[key]).filter((n) => typeof n === 'number')
    return xs.length ? Math.min(...xs) : null
  }
  return {
    ...metadata,
    finished: new Date().toISOString(),
    profiles: runs.length,
    views: views.length,
    issues: gather((v) => v.issues),
    review: gather((v) => v.review),
    targets: targets.length,
    smallTargetCount: targets.filter((t) => t.tooSmall).length,
    smallPrimary: gather((v) => v.targets.filter((t) => t.tooSmall && t.main).map((t) => t.name)),
    smallTarget: gather((v) => v.targets.filter((t) => t.tooSmall).map((t) => t.name)),
    textBelow14: gather((v) => v.small.map((t) => t[0])),
    textWarnings: gather((v) => v.textWarnings.map((t) => t[0] + ' by ' + t[1])),
    contrastTested: contrast,
    contrastUnresolved: unresolved,
    defense: runs.filter((r) => r.combat).map((r) => [r.id, r.combat]),
    lowContrast: gather((v) => v.contrast.check.map((t) => t[0] + ' ' + t[2])),
    captures: views.filter((v) => v.image).length,
    zoomRange: zoom.length ? [Math.min(...zoom), Math.max(...zoom)] : [],
    centerClear: minimum('clearance'),
    markerClear: minimum('heroClearance'),
    errors,
  }
}
async function profile(locale) {
  // An empty directory argument creates a temporary user-data directory that
  // Playwright discards on close. Change only this test instance's native zoom.
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chrome',
    args: ['--mute-audio', '--enable-unsafe-swiftshader'],
    locale,
    viewport: { width: 1152, height: 720 },
    deviceScaleFactor: 1,
    reducedMotion: boolean('normal-motion') ? 'no-preference' : 'reduce',
  })
  const p = ctx.pages()[0],
    settings = await ctx.newPage()
  ctx.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errors.push([locale, e.message]))
  const cdp = await ctx.newCDPSession(p)
  metadata.chrome = (await cdp.send('Browser.getVersion')).product
  let current
  try {
    await p.addInitScript(observeMarker)
    await settings.goto('chrome://settings/appearance')
    await settings.locator('#zoomLevel').waitFor()
    for (const z of scales) {
      const ratio = z / 100
      const id = locale + '-' + z
      const log = (current = { id, locale, z, views: [], commands: [] })
      runs.push(log)
      console.log('Checking', id)
      const gray = async (value) => {
        await cdp.send('Emulation.setEmulatedVisionDeficiency', { type: value ? 'achromatopsia' : 'none' })
        log.gray = value
      }
      await gray(boolean('gray'))
      await p.goto(origin)
      await stage(p, 'home')
      await nativeZoom(settings, p, z)
      const htmlLang = locale === 'en-US' ? 'en' : locale
      assert.equal(await p.locator('html').getAttribute('lang'), htmlLang)
      if (!/Turn sound on|开启音效/.test(await act(p, 'sound').getAttribute('aria-label')))
        await act(p, 'sound').click()
      assert.match(await act(p, 'sound').getAttribute('aria-label'), /Turn sound on|开启音效/)
      log.muted = true
      await p.mouse.move(4, 4)
      const key = async (k) => {
        log.commands.push(k)
        await press(p, k)
      }
      const snapshot = async (scene, zoom = 0) => {
        for (const w of widths) {
          const h = dimensions.find((d) => d[0] === w)[1]
          const dims = await resize(p, w, h, ratio)
          const shotId = id + '-' + w + '-' + scene
          const view = await p.evaluate(inspectView, { scene, ratio, zoom, ...dims })
          view.id = shotId
          view.surface = dims.surface
          view.gray = log.gray
          if (!boolean('normal-motion') && !view.reduced) view.issues.push('missing reduced motion')
          if (view.locale !== htmlLang) view.issues.push('wrong locale')
          if ((scene === 'home' || scene === 'lobby') && !view.focus.length)
            view.review.push('no visible focus after Tab')
          const novel = view.issues.some((k) => !reviewed.has(locale + k))
          for (const k of view.issues) reviewed.add(locale + k)
          const representative =
            w === widths[0] && (z === scales[0] || scene === 'far' || scene === 'close' || scene === 'works')
          if (!boolean('no-shots') && (boolean('all-shots') || novel || representative)) {
            view.image = shotId + '.png'
            await p.screenshot({ path: resolve(out, view.image) })
          }
          log.views.push(view)
          if (view.issues.length) console.log('View', shotId, view.issues.join(', '))
        }
      }
      await key('Tab')
      if (!boolean('scale-only')) await snapshot('home')
      if (boolean('menus')) {
        await act(p, 'help').click()
        await key('Tab')
        await snapshot('help')
        await key('Escape')
      }
      await act(p, 'solo').click()
      await stage(p, 'lobby')
      await p.locator(boolean('growth') ? '[data-n=growth]' : '[data-n="250"]').click()
      await p.selectOption('[data-pick=matchEvent]', 'blood')
      await p.selectOption('[data-pick=weapon]', 'bow')
      const auto = locale === 'zh-CN'
      if (((await act(p, 'auto').getAttribute('aria-checked')) === 'true') !== auto)
        await act(p, 'auto').click()
      log.auto = auto
      await key('Tab')
      if (!boolean('scale-only')) await snapshot('lobby')
      await act(p, 'start').click()
      await stage(p, 'game')
      await p.waitForFunction(() => /^19:/.test(document.querySelector('.timer')?.textContent))
      if (boolean('growth')) assert.equal(await p.locator('.team .supply.growth').count(), 2)
      await p.mouse.move(4, 4)
      await key('2')
      await p.locator('[data-order=hold][aria-pressed=true]').waitFor()
      log.commands.push('11× -')
      const far = await camera(p, 'far')
      await snapshot('far', far)
      if (scenes.includes('map') && !boolean('scale-only')) {
        await key('m')
        await p.locator('#overview').waitFor()
        await snapshot('map-far')
        await key('Escape')
        await p.waitForFunction(
          (n) => window.fieldMarker && Math.abs(window.fieldMarker.zoom - n) < 0.0005,
          far,
        )
      }
      await gray(true)
      log.commands.push('11× =')
      const close = await camera(p, 'close')
      await snapshot('close', close)
      await gray(boolean('gray'))
      if (!boolean('scale-only')) {
        const panels = {
          works: ['b', '#office', ['ArrowDown', 'ArrowDown']],
          skills: ['i', '#skill-info', ['ArrowRight']],
          supply: ['z', '#supply-info', []],
          mission: ['t', '#tactical', ['ArrowRight']],
          map: ['m', '#overview', ['ArrowRight']],
          finds: ['v', '#find-card', []],
          book: ['l', '#field-book', []],
          landmark: ['f', '#choices', []],
        }
        for (const name of scenes) {
          const [open, selector, nav] = panels[name]
          const held = name === 'mission' || name === 'landmark'
          if (held) {
            log.commands.push(open + ' down')
            await p.keyboard.down(open)
          } else await key(open)
          const selectorToUse = name === 'map' ? process.env.VIEW_MAP || selector : selector
          if (
            !(await p
              .locator(selectorToUse)
              .first()
              .waitFor({ timeout: 1300 })
              .then(
                () => true,
                () => false,
              ))
          ) {
            if (held) await p.keyboard.up(open)
            if (name === 'finds' && !(await shown(p, '[data-find=open]'))) {
              log.commands.push('no discovery in reach')
              continue
            }
            errors.push([id, name, 'panel unavailable', selectorToUse])
            await p.screenshot({ path: resolve(out, id + '-' + name + '-absent.png') })
            continue
          }
          for (const direction of nav) await key(direction)
          await snapshot(name, name === 'map' ? 0 : close)
          if (name === 'map') {
            await key('1')
            await p.locator('.chart-squads').waitFor()
            await snapshot('map-advanced')
          }
          if (name === 'works') {
            if (boolean('inputs')) await challenge(p, log)
            await key('Tab')
            await snapshot('group', close)
          }
          const start = performance.now()
          if (name !== 'landmark') await key('Escape')
          if (held) {
            log.commands.push(open + ' up')
            await p.keyboard.up(open)
          }
          await p.locator(selectorToUse).first().waitFor({ state: 'hidden', timeout: 1200 })
          const elapsed = round(performance.now() - start)
          if (name === 'mission') {
            // Inspect the pinned clickable card as well as the transparent
            // aim gesture. Cancel without sending either preview.
            await key('t')
            await p
              .locator('#tactical:not(.aiming) [data-tactic="cancel"]:enabled')
              .waitFor({ timeout: 1600 })
            await snapshot('mission-pinned', close)
            await p.locator('#tactical [data-tactic="cancel"]').click({ timeout: 1400 })
            await p.locator(selector).waitFor({ state: 'hidden', timeout: 1300 })
          }
          log.commands.push('closed ' + name + ' ' + elapsed + ' ms')
          if (elapsed > 1000 || (await shown(p, '#veil')) || (await shown(p, '#groups button')))
            errors.push([id, name, 'slow, paused or unintended dispatch'])
        }
      }
      await record(id, log)
      console.log('Observed', id, log.views.length, 'views')
    }
  } catch (error) {
    if (current) {
      await record(current.id, current)
      await p.screenshot({ path: resolve(out, current.id + '-failure.png') }).catch(() => {})
    }
    errors.push([locale, String(error)])
    console.error(error)
  } finally {
    await ctx.close()
  }
}

let server
try {
  await build(config)
  server = await preview(config)
  for (const locale of languages) await profile(locale)
} finally {
  const summary = summarize()
  await record('summary', summary)
  if (server) await server.close()
  const { views, captures, zoomRange, issues, lowContrast, centerClear, markerClear } = summary
  console.log(
    JSON.stringify({ views, captures, zoomRange, issues, lowContrast, centerClear, markerClear, errors }),
  )
  if (errors.length || !views || (boolean('strict') && Object.keys(issues).length)) process.exitCode = 1
}
