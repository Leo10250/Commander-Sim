import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { FAMILIES, FINALS, LANDMARKS, PATHS, TYPES, family, majorFor, type Path } from '../src/game/content'
import { pair, observe, fixture, state, fight, shot, stage } from './players'

function asset(path: Path) {
  const primary = family(path),
    k = majorFor(path)
  return {
    path,
    primary,
    k,
    hp: TYPES[k].hp,
    family: LANDMARKS[FAMILIES.indexOf(primary)],
    branch: FINALS[PATHS.indexOf(path)],
  }
}
function setup(battle: Battle, sides: ReturnType<typeof asset>[], hospital: boolean) {
  const b = battle.basin!
  b.creatures = []
  b.wild.schedule('merchant', 90)
  battle.tick = 600
  for (const s of [0, 1] as const) {
    const { primary, path, k, hp, family, branch } = sides[s],
      t = b.teams[s]
    const h = battle.heroes[s],
      army = b.units(s),
      dir = s ? -1 : 1
    const v = b.sites[s]
    const center = hospital ? v.x : 1660 - dir * (k === 'wizard' || k === 'ufo' ? 89 : 56)
    const y = hospital ? v.y : 960
    Object.assign(v, { owner: s, contested: false })
    Object.assign(t, { era: 3, points: 228, primary, path, phase: 2, native: true, rally: s })
    Object.assign(h, { x: center, y })
    battle.army.command(h, 'hold', battle.tick)
    b.land.add(s, -1, family, { x: s ? 3207 : 113, y: 602 }, true)
    b.land.add(
      s,
      hospital ? s : -1,
      branch,
      { x: hospital ? center - dir * 93 : s ? 3110 : 210, y: hospital ? y - 36 : 602 },
      true,
    )
    for (let i = 0; i < army.length; i++) {
      const u = army[i]
      if (!hospital && i >= 4) u.hp = 0
      Object.assign(u, {
        x: center - dir * (24 + 27 * (i % 6)),
        y: y + Math.floor((i - 20) / 6) * 20,
        dir: s ? Math.PI : 0,
        wait: 5,
      })
    }
    const u = army[0]
    b.train(u, k)
    const close = k === 'troll' || k === 'titan'
    Object.assign(u, {
      x: hospital ? center - dir * 55 : 1660 - dir * (close ? 31 : k === 'ufo' || k === 'wizard' ? 106 : 46),
      y: y - (k === 'tank' || k === 'dragon' ? 48 : 23),
      wait: hospital ? 12 : 2.7,
      dir: s ? Math.PI : 0,
    })
    if (hospital) {
      u.hp = Math.round(hp * 0.17)
      u.struckAt = 600 - 300
      b.cohesion.critical(u)
    }
  }
}
test('healing at two physical landmarks is synchronized, interruptible and resumes after reconnect', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40, true)
  await observe(h)
  await fixture(h, `(${setup.toString()})(battle,${JSON.stringify([asset('modern'), asset('mythic')])},true)`)
  await fight(h, g)
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(603)
  await expect(h.locator('#news')).toContainText('Critical')
  await expect(g.locator('#news')).toContainText('濒危')
  await shot(h, 'v1-critical-en')
  await shot(g, 'v1-critical-zh')
  await expect(h.locator('#major')).toContainText('Resting at')
  await expect(g.locator('#major')).toContainText('休整于')
  await expect.poll(async () => (await state(h)).basin!.teams.every((t) => t.aid.restored > 0)).toBe(true)
  await shot(h, 'v1-repair-en')
  await shot(g, 'v1-repair-zh')
  const invite = g.url()
  await g.goto('about:blank')
  await expect(h.locator('#panel-heading')).toHaveText('Reconnecting…')
  await g.goto(invite)
  await stage(g, 'game')
  await expect(g.locator('#major')).toContainText('休整于')
  await g.keyboard.press('z')
  await expect(g.locator('#supply-info')).toContainText('主力 1/1')
  await shot(g, 'v1-beds-zh')
  await g.keyboard.press('z')
  await h.keyboard.press('3')
  await g.keyboard.press('3')
  await expect.poll(async () => (await state(h)).basin!.teams.map((t) => t.aid.post)).toEqual([-1, -1])
  await expect(h.locator('#news')).toContainText('Care interrupted')
  await expect(g.locator('#news')).toContainText('休整中断')
  await Promise.all([h.close(), g.close()])
})

for (const [west, east] of [
  ['modern', 'mythic'],
  ['magic', 'alien'],
  ['horde', 'monster'],
] as const)
  test('an announced attack and its recovery on both screens · ' + west + ' / ' + east, async ({ browser }) => {
    const { h, g } = await pair(browser, 40)
    await observe(h)
    await fixture(h, `(${setup.toString()})(battle,${JSON.stringify([asset(west), asset(east)])},false)`)
    await fight(h, g)
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(605)
    await Promise.all(
      [h, g].map(async (p) => {
        await p.keyboard.press('Equal')
        await p.keyboard.press('Equal')
      }),
    )
    await shot(h, 'v1-on-field-' + west)
    await shot(g, 'v1-on-field-' + east)
    await expect
      .poll(async () => (await state(h)).basin!.teams.map((t) => t.majorState.mode), {
        intervals: [50, 60, 70],
        timeout: 6400,
      })
      .toEqual(['windup', 'windup'])
    await Promise.all([shot(h, 'v1-warn-' + west), shot(g, 'v1-warn-' + east)])
    await expect
      .poll(async () => (await state(h)).basin!.teams.every((t) => t.majorState.impact > 600), {
        intervals: [50, 60, 70],
      })
      .toBe(true)
    await Promise.all([shot(h, 'v1-hit-' + west), shot(g, 'v1-hit-' + east)])
    await h.keyboard.press('Space')
    await g.keyboard.press('Space')
    await expect
      .poll(async () => (await state(h)).basin!.teams.map((t) => t.majorState.mode))
      .not.toContain('exposed')
    await shot(h, 'v1-leave-' + west)
    await shot(g, 'v1-leave-' + east)
    await Promise.all([h.close(), g.close()])
  })
