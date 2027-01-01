import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { MILESTONES, family, type Path } from '../src/game/content'
import { pair, observe, fixture, state, fight, shot } from './players'

function route(path: Path) {
  const parent = family(path)
  return [parent, path, parent === 'industry' ? 'enchant' : 'plating'] as const
}

// Let the simulation assign the major and retrain the standing troops at
// their generated camps. A march across the map would change merit and losses.
function muster(battle: Battle, choices: ReturnType<typeof route>[], milestones: number[]) {
  const b = battle.basin!
  const sides = [0, 1] as const
  const advance = (steps: number) => {
    for (let i = 0; i < steps; i++) {
      battle.advance(false)
      battle.fx.length = 0
    }
  }
  const reach = (era: number) => {
    for (const s of sides) b.teams[s].points = milestones[era]
    advance(8)
  }
  const choose = (index: number) => {
    for (const s of sides) battle.input(s, { ...battle.inputs[s], lineage: choices[s][index] })
    advance(2)
  }
  b.creatures = []
  for (const s of sides) {
    b.units(s)[3].merit = 12
    b.units(s)[4].merit = 4
  }
  reach(2)
  choose(0)
  choose(1)
  reach(3)
  choose(2)
  advance(3 * 60)
}
for (const [blue, red, n, expectCount, branch] of [
  ['modern', 'alien', 40, '33 / 39', 25],
  ['magic', 'mythic', 100, '84 / 99', 62],
  ['horde', 'monster', 250, '212 / 249', 157],
] as const)
  test('modernization across both banks · ' + blue + ' / ' + red, async ({ browser }) => {
    const { h, g } = await pair(browser, n)
    await observe(h)
    const choices = [route(blue), route(red)]
    // This world has blue in the west and red in the east.
    await fixture(h, `(${muster.toString()})(battle,${JSON.stringify(choices)},${JSON.stringify(MILESTONES)})`, 351)
    await fight(h, g)
    // This fixture starts on a non-zero tick. Wait for both clients' normal
    // countdown to release input before sending the first shortcut.
    const opening = await state(h)
    expect(opening.basin!.teams.map((t) => [t.path, t.phase])).toEqual([[blue, 3], [red, 3]])
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(opening.tick + 10)
    const supply = (p: typeof h) => p.locator('#supply-info')
    for (const p of [h, g]) {
      await p.mouse.move(500, 350)
      await expect(p.locator('#modernizing')).toBeVisible()
      await expect(p.locator('#modernizing')).toContainText(p === h ? 'Specialists' : '已转训的专属兵种')
      await p.keyboard.press('z')
    }
    for (const [p, id] of [
      [h, blue],
      [g, red],
    ] as const) {
      await expect(supply(p)).toBeVisible()
      await expect(supply(p)).toContainText(`${expectCount} · ${p === h ? 'Branch' : '分支'} ${branch}`, { timeout: 9200 })
      await expect(supply(p)).toContainText(p === h ? 'Training target met' : '已达转训目标')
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
    const held = await state(h)
    expect(held.count).toEqual([n, n])
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(held.tick + 24)
    await shot(h, 'v1-district-' + blue)
    await shot(g, 'v1-district-' + red)
    await Promise.all(screens.map((el) => el.evaluate((e) => e.parentNode?.removeChild(e))))
    await h.keyboard.press('3')
    await g.keyboard.press('3')
    await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['charge', 'charge'])
    await h.keyboard.down('d')
    await g.keyboard.down('a')
    try {
      await expect.poll(async () => {
        const [west, east] = (await state(h)).heroes
        return Math.min(west.x - held.heroes[0].x, held.heroes[1].x - east.x)
      }).toBeGreaterThan(220)
    } finally {
      await g.keyboard.up('a')
      await h.keyboard.up('d')
    }
    await shot(h, 'v1-march-' + blue)
    await shot(g, 'v1-march-' + red)
    await Promise.all([h.close(), g.close()])
  })
