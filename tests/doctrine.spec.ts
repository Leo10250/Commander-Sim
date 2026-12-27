import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { FAMILIES, FINALS, LANDMARKS, PATHS, family, type Path } from '../src/game/content'
import { pair, observe, fixture, state, fight, shot } from './players'

type PathSpec = { parent: string; first: string; path: string; second: string }
function route(path: Path): PathSpec {
  const parent = family(path)
  return { parent, first: LANDMARKS[FAMILIES.indexOf(parent)], path, second: FINALS[PATHS.indexOf(path)] }
}
// Let the host conduct real training. Only ownership and elapsed pre-round
// time are staged. All pictures and controls come from the normal renderers.
function muster(battle: Battle, choices: PathSpec[]) {
  const b = battle.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const { parent, first, path, second } = choices[s]
    Object.assign(b.teams[s], { primary: parent, path, phase: 2, era: 3, points: 228 })
    const west = (x: number) => (s ? 3320 - x : x)
    b.land.add(s, -1, first as 'foundry', { x: west(113), y: 602 }, true)
    b.land.add(s, -1, second as 'factory', { x: west(210), y: 602 }, true)
    Object.assign(battle.heroes[s], { x: west(472), y: 930 })
    b.units(s)[3].merit = 12
    b.units(s)[4].merit = 4
  }
  const steps = battle.size === 40 ? 905 : battle.size === 100 ? 1130 : 1460
  for (let i = 0; i < steps; i++) {
    battle.advance(false)
    battle.fx.length = 0
  }
  for (const s of [0, 1] as const)
    b.teams[s].completion = { at: battle.tick - 30, kind: choices[s].second as 'factory', repair: true }
}
for (const [blue, red, n, expectCount] of [
  ['modern', 'alien', 40, '33 / 39'],
  ['magic', 'mythic', 100, '84 / 99'],
  ['horde', 'monster', 250, '212 / 249'],
] as const)
  test('modernization across both banks · ' + blue + ' / ' + red, async ({ browser }) => {
    const { h, g } = await pair(browser, n)
    await observe(h)
    await fixture(h, `(${muster.toString()})(battle,${JSON.stringify([route(blue), route(red)])})`)
    await fight(h, g)
    // This fixture starts on a non-zero tick. Wait for both clients' normal
    // countdown to release input before sending the first shortcut.
    const opening = (await state(h)).tick
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(opening + 10)
    const supply = (p: typeof h) => p.locator('#supply-info')
    for (const p of [h, g]) {
      await expect(p.locator('#modernizing')).toContainText(p === h ? 'Equipp' : '换装')
      await p.keyboard.press('z')
    }
    await expect(supply(h)).toContainText('Branch')
    await expect(supply(g)).toContainText('分支')
    for (const [p, id] of [
      [h, blue],
      [g, red],
    ] as const) {
      await expect(supply(p)).toContainText(expectCount, { timeout: 9200 })
      await expect(supply(p)).toContainText(p === h ? 'Veterans 2' : '老兵 2')
      await expect(p.locator('#survey')).toBeHidden()
      await shot(p, 'v1-muster-' + id)
      await p.keyboard.press('z')
      await expect(supply(p)).toBeHidden()
    }
    await Promise.all(
      [h, g].map(async (p) => {
        await p.keyboard.press('2')
        await p.keyboard.press('Equal')
        await p.keyboard.press('Equal')
      }),
    )
    await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['hold', 'hold'])
    const screens = await Promise.all(
      [h, g].map((p) => p.addStyleTag({ content: '.basin-hud{visibility:hidden!important}' })),
    )
    await h.waitForTimeout(500)
    await shot(h, 'v1-district-' + blue)
    await shot(g, 'v1-district-' + red)
    await Promise.all(screens.map((el) => el.evaluate((e) => e.parentNode?.removeChild(e))))
    await h.keyboard.press('3')
    await g.keyboard.press('3')
    await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['charge', 'charge'])
    await h.keyboard.down('d')
    await g.keyboard.down('a')
    await h.waitForTimeout(1450)
    await g.keyboard.up('a')
    await h.keyboard.up('d')
    await shot(h, 'v1-march-' + blue)
    await shot(g, 'v1-march-' + red)
    await Promise.all([h.close(), g.close()])
  })
