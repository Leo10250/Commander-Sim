import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { MILESTONES, TYPES, family, majorFor, type Path } from '../src/game/content'
import { act, pair, observe, fixture, state, fight, shot, stage, signalFixture } from './players'

function asset(path: Path) {
  const k = majorFor(path)
  return { path, primary: family(path), k, hp: TYPES[k].hp }
}
function setup(battle: Battle, sides: ReturnType<typeof asset>[], hospital: boolean, points: number) {
  const b = battle.basin!
  b.creatures = []
  b.wild.schedule('merchant', 90)
  // Let the normal Era IV promotion select a free crew. The care scenario
  // starts after the advance, with the optional technique already deferred.
  battle.tick = 599
  for (const s of [0, 1] as const) {
    const { primary, path } = sides[s]
    Object.assign(b.teams[s], { era: hospital ? 3 : 2, points, primary, path, phase: 2, rally: s })
  }
  battle.advance()
  for (const s of [0, 1] as const) {
    const { k, hp } = sides[s],
      h = battle.heroes[s],
      army = b.units(s),
      u = army[b.teams[s].major],
      dir = s ? -1 : 1
    if (!u || u.kind !== k) throw new Error('Expected native ' + k)
    if (hospital) {
      const v = b.sites[s]
      Object.assign(v, { owner: s, contested: false })
      Object.assign(h, { x: v.x, y: v.y })
      b.land.add(s, s, 'training', { x: v.x - dir * 93, y: v.y - 36 }, true)
      for (const [i, soldier] of army.entries()) {
        Object.assign(soldier, {
          x: v.x - dir * (24 + 27 * (i % 6)),
          y: v.y + Math.floor((i - 20) / 6) * 20,
          dir: s ? Math.PI : 0,
          wait: 5,
        })
      }
      Object.assign(u, { x: v.x - dir * 55, y: v.y - 48, wait: 12 })
      u.hp = Math.round(hp * 0.17)
      u.struckAt = battle.tick - 300
      b.cohesion.critical(u)
    } else {
      // Meet ahead of the main armies at an open outpost. Keep both captains
      // in reach without pushing the ranged units into a defensive retreat.
      const { x, y } = b.sites[4]
      const ranged = k === 'wizard' || k === 'ufo',
        close = k === 'troll' || k === 'titan'
      Object.assign(h, { x: x - dir * (ranged ? 70 : close ? 34 : 42), y, dir: s ? Math.PI : 0 })
      Object.assign(u, {
        x: x - dir * (ranged ? 112 : close ? 38 : 65),
        y: y - (close ? 20 : 0),
        wait: 2.7,
        dir: h.dir,
      })
    }
    battle.army.command(h, 'hold', battle.tick)
  }
}
function start(west: Path, east: Path, hospital = false) {
  return `(${setup.toString()})(battle,${JSON.stringify([asset(west), asset(east)])},${hospital},${MILESTONES[3]})`
}
test('healing at two training grounds is synchronized, interruptible and resumes after reconnect', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40, true)
  await observe(h)
  await fixture(h, start('modern', 'mythic', true))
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

// Don't let a slow client spend the first windup dismissing the lineage
// picker. Keep publishing the same even tick until both HUDs are ready.
const attackClock = `
  const advance = battle.advance.bind(battle)
  let ready = false, impact = false
  self.addEventListener('start-attack', () => { ready = true }, { once: true })
  self.addEventListener('release-attack', () => { impact = true }, { once: true })
  battle.advance = (...args) => {
    if (!ready || battle.inputs[1].auto) return
    if (!impact && battle.tick % 2 === 0 && b.teams.every(t => t.majorState.mode === 'windup')) return
    advance(...args)
  }
`

// Replay maps where a retreat used to separate the two windups.
for (const [west, east, seed] of [
  ['modern', 'mythic', 7],
  ['magic', 'alien', 7],
  ['horde', 'monster', 11],
] as const)
  test('an announced attack and its recovery on both screens · ' + west + ' / ' + east, async ({ browser }) => {
    const { h, g } = await pair(browser, 40)
    await observe(h)
    await fixture(h, start(west, east) + attackClock, seed)
    await fight(h, g)
    await Promise.all(
      [h, g].map(async (p) => {
        await expect(p.locator('#lineage')).toBeVisible()
        await p.keyboard.press('Escape')
        await p.keyboard.press('Equal')
        await p.keyboard.press('Equal')
      }),
    )
    // Leave the first hits to the majors. Automatic sword strikes can
    // kill a tank while it is exposed after the charge.
    await act(g, 'auto').click()
    await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'false')
    const before = await state(h)
    await Promise.all([shot(h, 'v1-on-field-' + west), shot(g, 'v1-on-field-' + east)])
    await signalFixture(h, 'start-attack')
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(605)
    await expect
      .poll(async () => (await state(h)).basin!.teams.map((t) => t.majorState.mode), {
        intervals: [50, 60, 70],
        timeout: 6400,
      })
      .toEqual(['windup', 'windup'])
    await Promise.all([
      expect(h.locator('#major')).toContainText('Winding up'),
      expect(g.locator('#major')).toContainText('蓄力中'),
    ])
    await Promise.all([shot(h, 'v1-warn-' + west), shot(g, 'v1-warn-' + east)])
    await signalFixture(h, 'release-attack')
    await expect
      .poll(async () => (await state(h)).basin!.teams.every((t) => t.majorState.impact > before.tick), {
        intervals: [50, 60, 70],
      })
      .toBe(true)
    const hit = await state(h)
    await Promise.all(
      [h, g].map(async (p, side) => {
        const { impact, openUntil } = hit.basin!.teams[side].majorState
        expect(openUntil).toBeGreaterThan(impact)
        expect(hit.heroes[side].hp).toBeLessThan(before.heroes[side].hp)
        await expect
          .poll(async () => parseInt(await p.locator('.health b').innerText(), 10))
          .toBeLessThan(before.heroes[side].hp)
      }),
    )
    await Promise.all([shot(h, 'v1-hit-' + west), shot(g, 'v1-hit-' + east)])
    await h.keyboard.press('Space')
    await g.keyboard.press('Space')
    await expect
      .poll(async () => {
        const f = await state(h)
        return f.basin!.teams.every(
          (t) => t.major >= 0 && t.majorState.mode !== 'exposed' && f.tick >= t.majorState.openUntil,
        )
      })
      .toBe(true)
    await shot(h, 'v1-leave-' + west)
    await shot(g, 'v1-leave-' + east)
    await Promise.all([h.close(), g.close()])
  })
