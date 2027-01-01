import { test, expect, type Page } from '@playwright/test'
import { atlas } from '../src/game/atlas'
import { layout } from '../src/game/rampart'
import type { Kind } from '../src/game/content'
import type { Battle } from '../src/game/battle'
import type { Vec } from '../src/game/model'
import { pair, observe, fight, state, shot, fixture, stage } from './players'

function siege(game: Battle, gates: [number, 0 | 1, Vec][]) {
  const b = game.basin!
  game.tick = 36600
  b.creatures = []
  for (const [i, side, g] of gates) {
    b.teams[side].era = 3
    if (i >= 0) b.sites[i].owner = side
    b.land.add(side, i, 'gate', g, true)
  }
  const village = b.sites[0]
  const gate = b.buildings.find((p) => p.site === 0 && p.span === 0)!
  const outward = Math.sign(gate.x - village.x)
  b.land.add(0, 0, 'barracks', { x: village.x - outward * 94, y: village.y + 112 }, true)
  for (const s of [0, 1] as const) {
    const t = b.teams[s],
      h = game.heroes[s],
      dir = s ? -outward : outward
    Object.assign(t, {
      points: 228,
      primary: s ? 'arcane' : 'industry',
      path: s ? 'mythic' : 'modern',
      phase: 3,
      secondary: 'savage',
      native: true,
      horn: 100,
    })
    const x = gate.x - dir * (s ? 75 : 85)
    Object.assign(h, { x, y: gate.y + 10, dir: dir > 0 ? 0 : Math.PI })
    const roles = (
      s
        ? [
            'fireBow',
            'drakeKnight',
            'priest',
            'archer',
            'mage',
            'drakeGuard',
            'warrior',
            'drakeGuard',
            'fireDrake',
            'shield',
          ]
        : [
            'gunner',
            'rifle',
            'medic',
            'artillery',
            'archer',
            'armored',
            'knight',
            'armored',
            'warrior',
            'outrider',
          ]
    ) as Kind[]
    for (const [i, u] of b.units(s).entries())
      if (u.hp) {
        b.train(u, i ? roles[i % roles.length] : s ? 'dragon' : 'tank')
        Object.assign(u, {
          x: x - dir * (20 + 18 * Math.floor(i / 20)),
          y: gate.y + 1 + ((i % 20) - 9) * 18,
          wait: i ? 3.4 + 0.02 * (i % 19) : 3.3,
        })
        if (i === 0) Object.assign(u, { x: x + dir * 31, y: gate.y - 2 })
      }
    game.army.command(h, 'hold', game.tick)
    for (const [i, { x, y }] of [
      b.sites[2],
      b.sites[4 + s],
      { x: b.sites[3].x - dir * 360, y: b.sites[3].y },
    ].entries())
      b.command(h, { ...game.inputs[s], dispatch: { x, y, slot: i + 1, op: 'create', share: 10 } }, 0)
  }
  b.navigation.refresh()
  b.wild.schedule('blood', 3, 0)
}
declare global {
  interface Window {
    siegePerf: { times: number[]; frames: number[]; bytes: number[]; modes: string[] }
  }
}

// The guest has no battle worker. Sample the frames it actually accepted,
// after it has sent the normal receipt back to the host.
async function observeGuest(g: Page) {
  await g.evaluate(async () => {
    const room = '/src/room.ts'
    const dense = '/src/game/dense.ts'
    const { Room }: typeof import('../src/room') = await import(/* @vite-ignore */ room)
    const { expand }: typeof import('../src/game/dense') = await import(/* @vite-ignore */ dense)
    const seen = Room.prototype.seen
    const decoder = new TextDecoder()
    Room.prototype.seen = function (round, tick, data) {
      seen.call(this, round, tick, data)
      const size = new DataView(data).getUint16(0)
      const header = JSON.parse(decoder.decode(new Uint8Array(data, 2, size)))
      window.observedBattle = { ...expand(header), bytes: data.byteLength }
    }
  })
}

async function record(p: Page) {
  await p.evaluate(() => {
    const o = (window.siegePerf = { times: [], frames: [], bytes: [], modes: [] } as Window['siegePerf'])
    let last = 0
    const f = (t: number) => {
      const data = window.observedBattle
      if (last && document.visibilityState === 'visible') o.times.push(t - last)
      if (data && data.tick !== o.frames.at(-1)) {
        o.frames.push(data.tick)
        o.bytes.push(data.bytes)
        for (const side of data.basin!.teams) {
          const k = side.majorState.mode
          if (!o.modes.includes(k)) o.modes.push(k)
        }
      }
      last = t
      requestAnimationFrame(f)
    }
    requestAnimationFrame(f)
  })
}
test('500 troops, two eras of specialists, six squads and Blood Moon while breaking the wall', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 250)
  const both = (check: (p: Page) => Promise<void>) => Promise.all([h, g].map(check))
  await Promise.all([observe(h), observeGuest(g)])
  // Construction only creates the full wall when its gate matches the worker's map.
  const locations = [
    [-1, 0],
    [-1, 1],
    [0, 0],
    [1, 1],
    [4, 0],
    [5, 1],
    [2, 1],
  ].map(([i, s]) => {
    const { x, y } = layout(i, s as 0 | 1)!.edges[0]
    return [i, s, { x, y }]
  })
  await fixture(h, `(${siege.toString()})(battle,${JSON.stringify(locations)})`, atlas.seed)
  await fight(h, g)
  await both(record)
  const images = async (id: string) =>
    Promise.all([shot(h, 'v1-siege-' + id + '-en'), shot(g, 'v1-siege-' + id + '-zh')])
  await expect
    .poll(async () => (await state(h)).basin!.teams.map((t) => t.squads.filter(Boolean).length))
    .toEqual([3, 3])
  const opening = await state(h)
  expect(opening.count).toEqual([250, 250])
  expect(opening.basin!.buildings.filter((p) => p.span !== undefined).length).toBeGreaterThan(90)
  await both((p) => expect(p.locator('#groups button:visible')).toHaveCount(3))
  await expect(h.locator('.global')).toContainText('Blood Moon')
  await expect(g.locator('.global')).toContainText('血月')
  const auto = h.locator('#hud [data-act=auto]')
  await auto.click()
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
  await Promise.all([h.keyboard.press('3'), g.keyboard.press('3')])
  await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['charge', 'charge'])
  await images('full')
  await expect.poll(async () => (await state(h)).basin!.event?.active).toBe(true)
  await Promise.all([h.keyboard.press('t'), g.keyboard.press('t')])
  await h.keyboard.press('1')
  await g.keyboard.press('2')
  await h.keyboard.press('ArrowRight')
  await g.keyboard.press('ArrowLeft')
  await expect(h.locator('#tactical header')).toContainText('Squad 1')
  await expect(g.locator('#tactical header')).toContainText('小队 2')
  await images('orders')
  await both(async (p) => {
    await p.keyboard.press('Escape')
    await expect(p.locator('#tactical')).toBeHidden()
    await expect(p.locator('[data-skill=horn]')).toHaveAttribute('data-state', 'ready')
  })
  // Combat taps expire after 45 ticks. Leave room for input delivery while
  // both renderers are busy with the siege and send each tap only once.
  await expect.poll(async () => {
    const [host, guest] = await Promise.all([h, g].map((p) => p.evaluate(() => window.observedBattle.tick)))
    return Math.abs(host - guest)
  }).toBeLessThan(15)
  await both((p) => p.keyboard.press('r'))
  await expect.poll(async () => (await state(h)).heroes.every((v) => v.horn > 0)).toBe(true)
  await Promise.all([h.keyboard.press('Space'), g.keyboard.press('j')])
  await both(async (p) => {
    await expect
      .poll(async () =>
        (await state(p)).basin!.buildings.some((b) => b.site === 0 && b.span !== undefined && b.hp < b.max),
      )
      .toBe(true)
  })
  await images('entry')
  await Promise.all([h.keyboard.press('q'), g.keyboard.press('q')])
  await both((p) => expect.poll(() => p.evaluate(() => window.observedBattle.tick)).toBeGreaterThan(36600 + 600))
  await images('rush')
  for (const p of [h, g]) {
    const result = await state(p)
    expect(result.basin!.buildings.length).toBeGreaterThan(90)
    expect(result.bytes).toBeLessThan(61440)
    expect(result.count[0] + result.count[1]).toBeLessThan(500)
    const { times, frames, bytes, modes } = await p.evaluate(() => window.siegePerf)
    times.sort((a, b) => a - b)
    console.log(
      JSON.stringify({
        view: p === h ? 'en' : 'zh',
        rAF: times.length,
        median: times[Math.floor(times.length * 0.5)],
        p95: times[Math.floor(times.length * 0.95)],
        peak: Math.max(0, ...bytes),
        ticks: frames.length,
        modes,
        survivors: result.count,
      }),
    )
    expect(times.length).toBeGreaterThan(60)
    expect(frames.length).toBeGreaterThan(60)
    expect(Math.max(...bytes)).toBeLessThan(61440)
    await stage(p, 'game')
  }
  await Promise.all([h.close(), g.close()])
})
