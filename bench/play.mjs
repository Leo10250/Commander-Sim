// Production bundle, two independent browser processes and loopback PeerJS.
// No cheats. The probe fixes the map seed and reads the worker's published
// snapshots. Only DOM buttons and real keyboard events drive the match.
import { chartPlayer } from './front-play.mjs'
import { observeGame, fightKeys } from './play-timeline.mjs'
import { playObserver, marker } from './play-observer.mjs'
import assert from 'node:assert/strict'
import { expand } from '../src/game/dense.ts'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { PeerServer } from 'peer'
import { build, preview } from 'vite'
import { chromium } from '@playwright/test'

const [label = 'play', count = '100', seedText = '127', swap = 'normal', strategy = 'field'] =
  process.argv.slice(2)
assert(
  [
    'field',
    'counter',
    'flank',
    'keyboard',
    'practice',
    'journey',
    'rescue',
    'market',
    'contest',
    'mastery',
    'timing',
    'rally',
    'watch',
    'moon',
    'front',
    'sortie',
    'screen',
    'opening',
  ].includes(strategy),
)
const watch = strategy === 'watch'
const rally = strategy === 'rally' || strategy === 'moon'
const screen = strategy === 'screen'
const front = strategy === 'front' || strategy === 'sortie' || screen || strategy === 'opening'
const solo = watch || screen || strategy === 'sortie' || strategy === 'practice' || strategy === 'rescue'
const contested = strategy === 'contest'
const returning = contested || strategy === 'journey' || strategy === 'rescue' || strategy === 'market'
const timing = strategy === 'timing'
const learning = front || strategy === 'mastery' || timing || rally
const manual = (i) => (solo && !watch && !front) || ((learning || strategy === 'keyboard') && i === 1)
const timeline = observeGame()
assert(/^[a-z0-9-]+$/.test(label))
const growth = count === 'growth'
const n = growth ? 40 : Number(count),
  seed = Number(seedText)
assert([40, 100, 250].includes(n) && Number.isInteger(seed))
const out = resolve('.local/v1', label),
  host = '127.0.0.1'
const port = Number(process.env.PLAY_PORT || 4380)
const origin = 'http://' + host + ':' + port + '/'
process.env.VITE_SIGNAL_URL = 'http://' + host + ':' + (port + 1) + '/'
const languages = swap === 'swap' ? ['zh-CN', 'en-US'] : ['en-US', 'zh-CN']
if (solo) languages.length = 1
const browsers = [],
  pages = [],
  errors = [],
  inputs = [],
  report = []
let website, signaling, encounters
const both = (callback) => Promise.all(pages.map(callback))
const act = (p, what) => p.locator('[data-act="' + what + '"]').first()
const shot = async (name) => {
  await both((p, i) => p.screenshot({ path: resolve(out, name + '-' + languages[i] + '.png') }))
  console.log('screenshot', name)
}
const timestamps = new Set()
const once = async (key, fn) => {
  if (timestamps.has(key)) return
  timestamps.add(key)
  await fn()
}
function install({ seed, hosting }) {
  const frames = (window.framesSeen = [])
  const management = (window.management = { ms: 0, changes: 0, open: false })
  let last = 0
  const timer = (t) => {
    if (document.querySelector('#app')?.dataset.stage === 'game') {
      frames.push(t)
      if (t - last >= 100) {
        const open = !!document.querySelector(
          '#office:not([hidden]) button, #choices:not([hidden]) button, #overview:not([hidden]) button, .squad-panel button, #skill-info[data-pinned]:not([hidden])',
        )
        if (management.open) management.ms += t - last
        if (!management.open && open) management.changes++
        management.open = open
        last = t
      }
    }
    requestAnimationFrame(timer)
  }
  requestAnimationFrame(timer)
  if (!hosting) return
  const post = Worker.prototype.postMessage
  Worker.prototype.postMessage = function (m, ...args) {
    if (m.type === 'start') {
      this.addEventListener('message', ({ data }) => {
        const peer = Array.isArray(data) ? data[1] : null
        if (peer) data = data[0]
        if (!(data instanceof ArrayBuffer)) return
        const length = new DataView(data).getUint16(0)
        const f = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 2, length)))
        if (peer && f.basin) {
          const bytes = new DataView(peer).getUint16(0)
          f.basin.teams[1] = JSON.parse(
            new TextDecoder().decode(new Uint8Array(peer, 2, bytes)),
          ).basin.teams[1]
        }
        f.bytes = Math.max(data.byteLength, peer?.byteLength || 0)
        window.matchState = f
      })
      m = { ...m, scenario: { ...m.scenario, seed } }
    }
    return post.call(this, m, ...args)
  }
}
const keys = [new Set(), new Set()]
async function drive(i, held, presses = [], tick = 0) {
  const input = pages[i].keyboard
  if (held.join() !== [...keys[i]].join() || presses.length)
    inputs.push([tick, i, held.join(), presses.join()])
  for (const k of keys[i]) if (!held.includes(k)) await input.up(k)
  for (const k of held) if (!keys[i].has(k)) await input.down(k)
  keys[i] = new Set(held)
  for (const k of presses) await input.press(k)
}
const walk = (i, h, x, y, march = false, range = 18) => {
  const dx = (i ? 3320 - x : x) - h.x,
    dy = y - h.y
  const arr = []
  if (Math.abs(dx) > range) arr.push(dx > 0 ? 'd' : 'a')
  if (Math.abs(dy) > range) arr.push(dy > 0 ? 's' : 'w')
  if (march && arr.length) arr.unshift('Shift')
  return arr
}
async function open(i, key, f) {
  const p = pages[i],
    k = p.keyboard,
    s = f.basin.teams[i]
  await k.down('f')
  try {
    try {
      await p.locator('#choices').waitFor({ state: 'visible', timeout: 1300 })
    } catch (error) {
      // Holding F can span a real death, a takeover or the end of the match.
      // Only forgive a canceled hold when we actually observe that transition.
      const now = await pages[0].evaluate(() => window.matchState)
      const current = now.heroes[i]
      if (current.hp && current.life === f.heroes[i].life && now.outcome === null) throw error
      inputs.push([f.tick, i, 'F interrupted', now.tick, f.heroes[i].life, current.life, current.hp])
      console.log('decision interrupted', inputs.at(-1))
      return
    }
    const choice = p.locator('#choices .options button').nth(key - 1)
    if ((await choice.count()) && (await choice.isEnabled())) {
      await p.screenshot({ path: resolve(out, 'decision-' + s.phase + '-' + languages[i] + '.png') })
      inputs.push([f.tick, i, 'F', key])
      await k.press(String(key))
    }
  } finally {
    await k.up('f')
  }
}
const previous = [-1, -1],
  lastDecision = [-1, -1]
const order =
  strategy === 'moon'
    ? [
        [3, 2, 1],
        [1, 2, 1],
      ]
    : [
        [1, 1, 1],
        [2, 2, 1],
      ]
const built = [false, false],
  pins = [false, false],
  lastDash = [0, 0]
let retryStyleAt = 0
async function tryStyle(p, i, frame) {
  const t = frame.basin.teams[i],
    h = frame.heroes[i]
  if (
    !learning ||
    !manual(i) ||
    t.mastery < 2 ||
    t.bashStyle ||
    frame.tick < Math.max(retryStyleAt, t.styleAt || 0) ||
    h.back ||
    h.act !== 'idle' ||
    t.commitAt ||
    t.editing >= 0
  )
    return false
  retryStyleAt = frame.tick + 360
  await drive(i, [], [], frame.tick)
  const k = p.keyboard
  await k.press('i')
  const info = p.locator('#skill-info')
  try {
    for (let n = 0; n < 7 && !(await info.locator('[data-bash=thrust]').isVisible()); n++)
      await k.press('ArrowRight')
    if (!(await info.locator('[data-bash=thrust]').isVisible())) return false
    await k.press('ArrowUp')
    await once('compare', () => shot('compare'))
    if (await info.locator('[data-bash=apply]').isEnabled()) {
      inputs.push([frame.tick, i, 'I', 'thrust'])
      await k.press('Enter')
    }
  } finally {
    if (await info.isVisible()) await k.press('i')
  }
  return true
}

const recap = () =>
  writeFile(
    resolve(out, 'play.json'),
    JSON.stringify(
      {
        label,
        n,
        growth,
        seed,
        languages,
        strategy,
        errors,
        report,
        inputs,
        events: timeline.events,
        encounters,
      },
      null,
      2,
    ),
  )
let together = 0,
  highest = 0,
  checkpoint = -1
const issued = new Set()
const navigate = chartPlayer(inputs, out, issued, strategy)
async function work(i, site, item, f, id) {
  if (issued.has(id)) return
  const p = pages[i],
    click = (key) =>
      p
        .locator('[data-office="' + key + '"]:visible')
        .first()
        .click({ timeout: 2000 })
  await p.keyboard.press('b')
  try {
    await click('site/' + site)
    if (item) await click('pick/' + item)
    const submit = p.locator('.work-details button')
    if (await submit.isEnabled({ timeout: 1600 })) {
      inputs.push([f.tick, i, 'order', id, await submit.innerText()])
      await p.screenshot({ path: resolve(out, id + '-' + languages[i] + '.png') })
      await submit.click({ timeout: 1400 })
      issued.add(id)
    }
  } finally {
    if (await p.locator('#office').isVisible()) await p.keyboard.press('b')
  }
}
async function play() {
  const [h, g] = pages
  if (solo) {
    await act(h, 'solo').click()
    await h.locator('[data-n="' + count + '"]').click()
    if (watch) await h.selectOption('[data-pick=matchEvent]', 'randomEvent')
  } else {
    await act(h, 'create').click()
    const code = await h.locator('#room-code').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/)
    await h.locator('[data-n="' + count + '"]').click()
    await act(g, 'join').click()
    await g.locator('#code').fill(code)
    await g.locator('#codeform button').click()
    await g.locator('#room-code').waitFor()
  }
  await both(async (p, i) => {
    assert.equal(await p.locator('[data-path]').count(), 0)
    if (((await act(p, 'auto').getAttribute('aria-checked')) === 'true') === manual(i))
      await act(p, 'auto').click()
    await p.selectOption(
      '[data-pick=weapon]',
      watch
        ? 'sword'
        : timing
          ? i
            ? 'sword'
            : 'spear'
          : solo || (learning && !i)
            ? 'bow'
            : i
              ? 'greatsword'
              : 'sword',
    )
  })
  if (!solo) await act(g, 'ready').click()
  await h.locator('[data-act=start]:enabled').waitFor()
  await shot('lobby')
  await act(h, 'start').click()
  await both((p) => p.waitForFunction(() => /^19:/.test(document.querySelector('.timer')?.textContent)))
  await shot('opening')
  const deadline = Date.now() + 1250000
  let f,
    at = 0
  while (Date.now() < deadline) {
    f = expand(await h.evaluate(() => window.matchState))
    assert.equal(!!f.growth, growth)
    timeline.observe(f)
    const tm = f.tick / 60,
      v = f.basin
    if (f.outcome !== null) break
    if (f.tick <= at) {
      await wait(25)
      continue
    }
    at = f.tick
    if (errors.length) throw Error(JSON.stringify(errors))
    if (checkpoint < Math.floor(tm / 5)) {
      checkpoint = Math.floor(tm / 5)
      const sample = {
        sec: Math.round(tm),
        count: f.count,
        camps: f.camps,
        reserves: f.reserves,
        bytes: f.bytes,
        world: v.stage,
        event: v.event?.name,
        active: v.event?.active,
        history: front ? v.teams.map((t) => [t.aftermath, t.raids]) : undefined,
        sites: v.sites.map((p) => p.owner),
        production: v.teams.map((t) => t.supply.active),
        muster: growth ? v.teams.map((t) => t.muster) : undefined,
        buildings: v.buildings
          .filter((p) => !p.vacant && p.hp)
          .map((p) => [p.owner, p.site, p.kind, Math.round(p.progress * 100)]),
        squads: v.teams.map((t) => t.squads.map((q) => q && [q.mission, q.state, q.left, q.post])),
        players: f.heroes.map((hero, i) => {
          const team = v.teams[i]
          return [
            Math.round(hero.x),
            Math.round(hero.y),
            Math.round(hero.hp),
            hero.slot,
            hero.order,
            team.era,
            team.phase,
            team.primary,
            team.path,
            team.secondary,
            team.major,
            team.note,
            team.captures,
            team.renown,
            team.mastery,
            hero.kind,
            team.supply.active,
          ]
        }),
      }
      report.push(sample)
      console.log(JSON.stringify(sample))
      if (checkpoint % 3 === 0) await recap()
    }
    if (learning) {
      for (const [i, t] of v.teams.entries()) {
        if (t.mastery) await once('level-' + i + '-' + t.mastery, () => shot('level-' + i + '-' + t.mastery))
        if (t.riposte > f.tick) await once('riposte-' + i, () => shot('riposte-' + i))
        if (t.rallyStrike > f.tick) await once('rally-' + i, () => shot('rally-' + i))
      }
      for (const a of f.releases) {
        if (a.riposte) await once('push-' + a.side, () => shot('push-' + a.side))
        if (a.technique && a.secondary) await once('extra-' + a.side, () => shot('extra-' + a.side))
      }
    }
    if (v.teams.every((team) => team.era === 3 && team.phase >= 2) && !together) together = tm
    if (!together && tm > 249) together = tm
    const elapsed = together ? tm - together : 0
    if (returning) {
      if (
        contested &&
        tm < 60 &&
        v.sites.some((p) => p.name === 'wagon' && p.contested && !p.guarded && p.owner === -1)
      )
        await once('rivals', () => shot('rivals'))
      if (tm < 44 && v.zones.some((z) => z.kind === 'slam' && z.owner === -1))
        await once('sentry', () => shot('sentry'))
      if (v.sites.some((p) => p.progress > 0 && p.name === 'wagon'))
        await once('rescuing', () => shot('rescuing'))
      if (v.teams.some((t) => t.household)) await once('new-home', () => shot('new-home'))
      if (v.teams.some((t) => t.supply.detour)) await once('diversion', () => shot('diversion'))
      if (v.sites.some((v) => v.evacuation)) await once('evacuating', () => shot('evacuating'))
      for (const i of pages.keys()) {
        const me = f.heroes[i]
        if (v.teams[i].household && Math.hypot(me.x - (i ? 3073 : 247), me.y - 1095) < 100)
          await once('return-' + i, () => shot('return-' + i))
      }
    }
    if (v.teams.some((t) => t.sailing)) await once('gathering', () => shot('gathering'))
    if (v.teams.some((t) => t.ferry > 0)) await once('boarding', () => shot('boarding'))
    if (front) {
      for (const t of v.teams) {
        if (t.note === 'ferryStopped' || t.note === 'ferryLanded')
          await once(t.note, () => shot(t.note))
      }
    }
    if (v.teams.some((t) => t.squads.some((q) => q?.mission === 'raid')))
      await once('raiding', () => shot('raiding'))
    if (v.event?.active) await once('active-' + v.event.name, () => shot('active-' + v.event.name))
    if (v.event) await once('event-' + v.event.name, () => shot('event-' + v.event.name))
    if (growth) {
      if (Math.min(...f.count) >= 100) await once('hundreds', () => shot('hundreds'))
      if (v.teams.some((t) => t.muster.entered === 250)) await once('all-arrived', () => shot('all-arrived'))
      if (v.event?.name === 'blood') {
        const n = v.creatures.filter((c) => c.kind === 'caller' && c.hp).length
        const k = 'outbreak-' + v.event.stage + '-' + (v.event.active ? n : 'warning')
        await once(k, () => shot(k))
      }
    }
    if (tm > 8 && tm < 14) await once('investment', () => shot('investment'))
    if (tm > 16 && tm < 21) await once('finished', () => shot('finished'))
    if (v.teams[0].era > highest) {
      highest = v.teams[0].era
      await shot('era-' + (highest + 1))
    }
    if (together && elapsed > 6) await once('majors', () => shot('majors'))
    if (together && [18, 31, 47, 72, 108].some((t) => Math.abs(t - elapsed) < 0.6))
      await once('front-' + Math.round(elapsed / 5), () => shot('front-' + Math.round(elapsed / 5)))
    if (f.camps.some((c) => c < 2850)) await once('siege', () => shot('siege'))
    if (f.heroes.some((p) => p.back)) await once('takeover', () => shot('takeover'))
    await both(async (p, i) => {
      const hero = f.heroes[i],
        team = v.teams[i]
      if (!hero.hp) return drive(i, [], [], f.tick)
      const keys = []
      if (team.era > previous[i]) {
        previous[i] = team.era
        lastDecision[i] = tm + 1.5
      }
      if (
        team.era > team.phase &&
        team.available &&
        !team.commitAt &&
        ![team.primary, team.path, team.secondary][team.phase] &&
        tm >= lastDecision[i]
      ) {
        lastDecision[i] = tm + 3
        await open(i, order[i][team.phase], f)
      }
      let goal = [905, 780, false],
        want = 'follow'
      if (v.sites[i].owner === i) {
        if (!built[i] && tm < 32) {
          goal = [811, 892, false]
          if (team.focus?.action === 'barracks' && team.focus.target === i) {
            await p.screenshot({ path: resolve(out, 'barracks-' + languages[i] + '.png') })
            await p.keyboard.press('f')
            built[i] = true
          }
        } else if (tm < 27) goal = [810, 892, false]
        else if (tm < 57) goal = [1200, 1150, true]
        else if (!together) goal = [905, 780, true]
      }
      if (!together && tm > 33 && tm < 43) want = 'hold'
      if (!together && team.firstBow && !pins[i]) {
        await p.keyboard.press('4')
        pins[i] = true
      }
      if (!together && tm > 110 && team.pin) keys.push('4')
      if (together) {
        if (elapsed < 5) goal = [905, 780, false]
        else if (elapsed < 29) {
          goal = [1650, 930, true]
          want = 'charge'
        } else if (elapsed < 54) goal = [840, 780, false]
        else {
          goal = elapsed < 64 ? [1470, 930, true] : elapsed < 70 ? [1800, 930, true] : [3110, 930, false, 76]
          want = 'charge'
        }
        const rival = f.heroes[1 - i]
        const d = Math.hypot(hero.x - rival.x, hero.y - rival.y)
        if (d < 195 && tm - lastDash[i] > 5) {
          keys.push(d < 80 ? 'q' : 'e')
          lastDash[i] = tm
        }
        if (team.horn >= 100 && hero.back === 0 && !hero.horn && d < 450) keys.push('r')
        if (d < 90 && hero.stamina > 50 && !hero.dash && hero.hp < 225) keys.push('Space')
        if (elapsed > 78 && f.exposed[1 - i] && (i ? hero.x < 402 : hero.x > 2918)) keys.push('j')
      }
      if (front) {
        if (tm > 5) await work(i, -1, 'barracks', f, 'home-' + i)
        if (tm > 32 && v.sites[i].owner === i && !built[i]) {
          await work(i, i, 'barracks', f, 'village-' + i)
          built[i] = issued.has('village-' + i)
        }
        const task = await navigate(p, i, f, keys, solo)
        goal = task.goal
        want = task.want
      } else if (watch || rally) {
        if ((watch || strategy === 'moon') && tm > 1) await work(i, -1, 'gate', f, 'wall-' + i)
        if (tm > 5) await work(i, -1, 'barracks', f, 'home-' + i)
        if (tm > 33 && v.sites[i].owner === i && !built[i]) {
          await work(i, i, 'barracks', f, 'village-' + i)
          built[i] = issued.has('village-' + i)
        }
        const invadeAt = strategy === 'moon' || watch ? 635 : 245
        const localX = (p) => (i ? 3320 - p.x : p.x)
        const rival = f.heroes[1 - i]
        const moon = v.event?.name === 'blood'
        if (tm < invadeAt && tm >= 26) {
          want = 'follow'
          goal = tm < 58 ? [1210, 1150, true] : [896, 786, true]
          if (watch && rival.hp && localX(rival) < 1220) {
            goal = [Math.max(328, localX(rival) - 20), rival.y, true, 25]
          } else if (watch && f.exposed[i]) goal = [462, 930, true]
          else if (tm > 78 && tm % 117 < 35) goal = [1150, 1080, true]
          if (strategy === 'moon') {
            // A low-casualty control. Patrol our own bank, explore the
            // north and south landmarks, protect home and hunt callers.
            const route = [4 + i, 6 + i, i, 8 + i, i, 4 + i, 6 + i, i, 8 + i, i]
            const visit = v.sites[route[Math.floor((tm - 26) / 48) % route.length]]
            goal = [localX(visit), visit.y, true, 32]
            if ((tm >= 220 && tm < 247) || (tm >= 463 && tm < 490)) goal = [380, 1000, true]
            if (tm > 98 && tm < 350 && v.sites[i + 4].owner === i && !issued.has('outpost-' + i))
              await work(i, i + 4, 'barracks', f, 'outpost-' + i)
          }
          if (moon) {
            const distance = (c) => Math.hypot(hero.x - c.x, hero.y - c.y)
            const callers = v.creatures
              .filter((c) => c.kind === 'caller' && c.hp && localX(c) < 1660)
              .sort((a, b) => distance(a) - distance(b))
            const mark = callers[0] ?? (!v.event.active && v.event.points[i])
            if (mark) {
              goal = [localX(mark), mark.y, true, 22]
              if (!hero.back && team.horn === 100 && distance(mark) < 235 && !keys.includes('r'))
                keys.push('r')
              if (distance(mark) < 110 && !hero.bash && !keys.includes('q')) keys.push('q')
            }
          }
        } else if (tm >= invadeAt) {
          const t = tm - invadeAt
          const fallBack = t >= 19 && t < 67
          want = fallBack ? 'follow' : 'charge'
          goal = fallBack
            ? [745, 800, true]
            : t < 19 || (t >= 67 && t < 82)
              ? [1640, 930, true]
              : t < 90
                ? [1900, 930, true]
                : [3080, 930, true, 67]
          for (const mark of [3, 13, 26, 49, 72, 82, 103]) {
            if (Math.abs(mark - t) < 0.4) await once('assault-' + mark, () => shot('assault-' + mark))
          }
        }
      } else if (returning && tm < (contested ? 89 : 53)) {
        const wagon = v.sites.find(
          (p) => p.name === 'wagon' && p.x > 1660 === (contested ? swap === 'swap' : !!i),
        )
        want = 'follow'
        const local = i === Number(swap === 'swap')
        if (contested && local && tm < 12) {
          goal = [905, 780, false]
          if (v.sites[i].owner === i && !built[i]) {
            await work(i, i, 'barracks', f, 'village-' + i)
            built[i] = issued.has('village-' + i)
          }
        } else if (contested && wagon?.spent && !team.household) goal = [905, 780, true]
        else if (!team.household && wagon && tm < (contested ? (local ? 68 : 47) : 38)) {
          goal = [i ? 3320 - wagon.x : wagon.x, wagon.y, !contested || local]
          if (
            v.zones.some(
              (z) => z.kind === 'slam' && z.owner === -1 && Math.hypot(hero.x - z.tx, hero.y - z.ty) < 40,
            ) &&
            !hero.bash
          )
            keys.push('q')
        } else if (team.household && (tm < 33 || !timestamps.has('return-' + i))) goal = [272, 1085, true]
        else goal = [905, 780, true]
        if (tm > 36 && v.sites[i].owner === i && !built[i]) {
          await work(i, i, 'barracks', f, 'village-' + i)
          built[i] = issued.has('village-' + i)
        }
      } else if (strategy === 'counter' && tm < 126) {
        if (i === 0) {
          want = 'charge'
          goal = tm < 10 ? [1545, 930, true] : tm < 16 ? [1895, 930, true] : [3030, 930, true, 64]
        } else {
          if (tm > 1) await work(i, -1, 'gate', f, 'perimeter')
          if (tm > 3) await work(i, -1, 'barracks', f, 'muster')
          const advance = tm >= 54
          goal = advance
            ? tm < 69
              ? [1600, 930, true]
              : [3070, 930, true]
            : tm < 6
              ? [555, 930, false]
              : [615, 930, false]
          want = advance ? 'charge' : tm < 5 ? 'follow' : 'hold'
          if (tm > 54) await once('counter', () => shot('counter'))
        }
      } else if (strategy === 'flank' && tm < 126) {
        if (tm > 1) await work(i, -1, 'barracks', f, 'home-' + i)
        if (i === 0) {
          const crossed = timestamps.has('raiding')
          if (tm > 3 && !crossed) await work(i, 3, '', f, 'ferry-claim')
          if (v.sites[3].owner === i && !team.sailing && !crossed) await work(i, 3, '', f, 'ferry-raid')
          goal =
            tm < 8
              ? [1210, 1540, true]
              : !crossed
                ? [1640, 1550, false]
                : tm < 73
                  ? [2080, 1550, true]
                  : [3090, 930, true]
          want = crossed && tm > 70 ? 'charge' : 'follow'
        } else {
          goal =
            tm < 14
              ? [905, 780, false]
              : tm < 65
                ? [1000, 1050, true]
                : tm < 90
                  ? [1100, 1480, true]
                  : [2980, 930, true]
          want = tm < 23 ? 'follow' : tm < 62 ? 'hold' : tm < 90 ? 'follow' : 'charge'
        }
      }
      if (await tryStyle(p, i, f)) return
      if (want !== hero.order) keys.push(want === 'hold' ? '2' : want === 'charge' ? '3' : '1')
      let combat = manual(i) ? fightKeys(f, i) : []
      if (learning && !hero.back) {
        const rival = f.heroes[1 - i],
          d = Math.hypot(hero.x - rival.x, hero.y - rival.y)
        const threatened =
          d < 200 ||
          hero.hurt ||
          v.zones.some((z) => z.owner !== i && Math.hypot(z.tx - hero.x, z.ty - hero.y) < z.radius + 12)
        if (threatened && !team.riposte && hero.stamina > 28) {
          if (!hero.parry && f.tick % 99 < 15) combat = ['k']
          else if (!hero.dash && f.tick % 198 > 185) keys.push('Space')
        }
        if (team.riposte && manual(i) && hero.act === 'idle') {
          combat = []
          keys.push('j')
        }
        if (team.horn === 100 && !hero.horn && threatened && !keys.includes('r')) keys.push('r')
        if (timing && team.mastery === 3 && team.horn === 100 && !hero.horn) {
          const signal = await p.locator('.fighter[data-rally-aim]').count()
          if (signal) {
            if (!keys.includes('r')) keys.push('r')
            if (manual(i) && hero.act === 'idle') {
              combat = []
              keys.push('j')
            }
            inputs.push([f.tick, i, 'signal'])
          } else if (keys.includes('r') && f.tick % 600 < 570) keys.splice(keys.indexOf('r'), 1)
        }
      }
      await drive(i, [...walk(i, hero, ...goal), ...combat], keys, f.tick)
    })
    await wait(55)
  }
  assert.notEqual(f.outcome, null, 'match did not finish')
  await both((p, i) => drive(i, []))
  await both((p) => p.locator('#app[data-stage=end]').waitFor())
  await shot('result')
  const perf = await both((p) =>
    p.evaluate(() => {
      const a = window.framesSeen,
        d = a
          .slice(1)
          .map((t, i) => t - a[i])
          .sort((a, b) => a - b)
      return {
        management: window.management,
        fps: Math.round((1000 * d.length) / (a.at(-1) - a[0])),
        p95: d[Math.floor(d.length * 0.95)],
        over25: d.filter((n) => n > 25).length,
      }
    }),
  )
  const end = {
    seconds: f.tick / 60,
    result: f.outcome,
    camps: f.camps,
    perf,
    record: f.basin.record,
    places: f.basin.sites,
    teams: f.basin.teams,
  }
  console.log('END', JSON.stringify(end))
  report.push(end)
  await recap()
  assert.deepEqual(errors, [])
  assert(f.basin.record, 'missing debrief')
  if (!solo) await act(g, 'again').click()
  await h.waitForTimeout(200)
  await act(h, 'again').click()
  await both((p) => p.locator('#app[data-stage=game]').waitFor())
  await h.waitForFunction(
    (round) => window.matchState.round > round && window.matchState.outcome === null,
    f.round,
  )
  await shot('rematch')
  assert.deepEqual(errors, [])
  if (growth) {
    const reset = expand(await h.evaluate(() => window.matchState))
    assert.equal(reset.growth, true)
    assert(reset.basin.teams.every((t) => t.muster.entered === 40 && !t.muster.paid && !t.muster.losses))
    assert.equal(encounters?.length, 2, 'missing terminal observer')
  }
  if (returning) {
    if (contested) {
      assert(timestamps.has('rivals'), 'no disputed wagon')
      const w = f.basin.sites.find((p) => p.name === 'wagon' && p.x > 1660 === (swap === 'swap'))
      assert(w.rescue && w.spent && f.basin.teams[w.rescue.side].household === 'wagon')
    }
    for (const i of pages.keys()) {
      if (contested && !f.basin.teams[i].household) continue
      assert.equal(f.basin.teams[i].household, strategy === 'market' ? 'market' : 'wagon')
      assert(timestamps.has('return-' + i), 'did not return home ' + i)
    }
    const reset = expand(await h.evaluate(() => window.matchState)).basin
    assert(reset.teams.every((t) => !t.household) && reset.sites.every((p) => !p.rescue))
  }
  if (learning) {
    const reset = expand(await h.evaluate(() => window.matchState)).basin
    assert(reset.teams.every((t) => !t.renown && !t.mastery && !t.riposte && !t.rallyStrike && !t.bashStyle))
    assert(!inputs.some(([, i, k]) => !i && k === 'I'))
  }
  if (strategy === 'field')
    assert(
      f.basin.teams.every((t) => t.era === 3 && t.native),
      'one side missed deployment',
    )
  if (strategy === 'counter')
    assert(issued.has('perimeter') && timestamps.has('counter'), 'no counteroffensive')
  if (front) {
    assert(
      inputs.some((row) => row[2] === 'M' && row[3].result === 'closed'),
      'no map acceptance',
    )
    const carry = expand(await h.evaluate(() => window.matchState)).basin
    assert(carry.teams.every((t) => !t.raids?.length && !t.aftermath && !t.squads.some(Boolean)))
  }
  if (strategy === 'flank') assert(timestamps.has('raiding') && timestamps.has('boarding'), 'no crossing')
}

try {
  await mkdir(out)
  const options = {
    configFile: false,
    base: './',
    worker: { format: 'es', plugins: () => (growth ? [playObserver()] : []) },
    logLevel: 'error',
    build: { target: 'es2022', outDir: resolve(out, 'bundle'), emptyOutDir: false },
    preview: { host, port, strictPort: true },
  }
  await build(options)
  if (!solo) signaling = await new Promise((ok) => PeerServer({ host, port: port + 1, path: '/' }, ok))
  website = await preview(options)
  for (const [i, locale] of languages.entries()) {
    const browser = await chromium.launch({
      channel: process.env.PLAY_CHANNEL || 'chrome',
      headless: true,
      args: ['--enable-unsafe-swiftshader'],
    })
    browsers.push(browser)
    const viewport = i ? { width: 1280, height: 800 } : { width: 1440, height: 900 }
    const p = await browser.newPage({ locale, viewport })
    p.on('pageerror', (err) => errors.push([locale, err.message]))
    if (!i && growth)
      p.on('console', (message) => {
        const line = message.text()
        if (line.startsWith(marker)) encounters = JSON.parse(line.slice(marker.length))
      })
    await p.addInitScript(install, { seed, hosting: i === 0 })
    await p.goto(origin)
    pages.push(p)
  }
  await play()
} catch (e) {
  console.error(e)
  await shot('failure').catch(() => {})
  await recap().catch(() => {})
  process.exitCode = 1
} finally {
  await Promise.all(browsers.map((b) => b.close()))
  await website?.close()
  signaling?.close()
  process.exit(process.exitCode || 0)
}
