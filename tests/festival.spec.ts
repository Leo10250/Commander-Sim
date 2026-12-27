import { test, expect, type Page } from '@playwright/test'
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
  b.land.add(0, 0, 'barracks', { x: 811, y: 892 }, true)
  for (const s of [0, 1] as const) {
    const t = b.teams[s],
      h = game.heroes[s],
      dir = s ? -1 : 1
    Object.assign(t, {
      points: 228,
      primary: s ? 'arcane' : 'industry',
      path: s ? 'mythic' : 'modern',
      phase: 2,
      native: true,
      horn: 100,
    })
    b.land.add(s, -1, s ? 'sanctuary' : 'foundry', { x: s ? 3207 : 113, y: 602 }, true)
    b.land.add(s, -1, s ? 'roost' : 'factory', { x: s ? 3110 : 210, y: 602 }, true)
    const x = s ? 1170 : 1010
    Object.assign(h, { x, y: 819 })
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
          y: 810 + ((i % 20) - 9) * 18,
          wait: i ? 3.4 + 0.02 * (i % 19) : 3.3,
        })
        if (i === 0) Object.assign(u, { x: x + dir * 31, y: 807 })
      }
    game.army.command(h, 'hold', game.tick)
    for (const [i, point] of [
      { x: 1452, y: 285 },
      { x: s ? 2118 : 1201, y: 1150 },
      { x: s ? 2130 : 1332, y: 1545 },
    ].entries())
      b.command(h, { dispatch: { ...point, slot: i + 1, op: 'create', share: 10 } } as never, 0)
  }
  b.navigation.refresh()
  b.wild.schedule('blood', 3, 0)
}
declare global {
  interface Window {
    siegePerf: { times: number[]; frames: number[]; bytes: number[]; modes: string[] }
  }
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
  await observe(h)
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
  await fixture(h, `(${siege.toString()})(battle,${JSON.stringify(locations)})`)
  await fight(h, g)
  await Promise.all([record(h), record(g)])
  const images = async (id: string) =>
    Promise.all([shot(h, 'v1-siege-' + id + '-en'), shot(g, 'v1-siege-' + id + '-zh')])
  await expect
    .poll(async () => (await state(h)).basin!.teams.map((t) => t.squads.filter(Boolean).length))
    .toEqual([3, 3])
  await expect(g.locator('#groups button:visible')).toHaveCount(3)
  await expect(g.locator('.global')).toContainText('血月')
  await h.keyboard.press('o')
  await Promise.all([h.keyboard.press('3'), g.keyboard.press('3')])
  await images('full')
  await expect.poll(async () => (await state(h)).basin!.event?.active).toBe(true)
  await Promise.all([h.keyboard.press('t'), g.keyboard.press('t')])
  await h.keyboard.press('1')
  await g.keyboard.press('2')
  await h.keyboard.press('ArrowRight')
  await g.keyboard.press('ArrowLeft')
  await images('orders')
  for (const p of [h, g]) {
    await p.keyboard.press('Escape')
    await p.keyboard.press('r')
  }
  await Promise.all([h.keyboard.press('Space'), g.keyboard.press('j')])
  await expect
    .poll(async () =>
      (await state(h)).basin!.buildings.some((p) => p.site === 0 && p.span !== undefined && p.hp < p.max),
    )
    .toBe(true)
  await images('entry')
  await Promise.all([h.keyboard.press('q'), g.keyboard.press('q')])
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(36600 + 600)
  await images('rush')
  const result = await state(h)
  expect(result.basin!.buildings.length).toBeGreaterThan(90)
  expect(result.bytes).toBeLessThan(61440)
  expect(result.count[0] + result.count[1]).toBeLessThan(500)
  for (const p of [h, g]) {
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
    await stage(p, 'game')
  }
  await Promise.all([h.close(), g.close()])
})
