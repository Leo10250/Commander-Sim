import { test, expect, type Page } from '@playwright/test'
import { fixture, fight, observe, state, pair, shot } from './players'
import type { Battle } from '../src/game/battle'
import { AUTOMATION } from '../src/game/map'

const button = (p: Page, key: string) => p.locator('#office [data-office="' + key + '"]').first()

// Existing infrastructure at home, village and outpost on both banks.
// All later input comes from real controls with the simulation clock live.
function damaged(game: Battle, automatic: boolean) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const t = b.teams[s]
    if (t.maintenance.auto && (!automatic || !s))
      b.land.request(s, { site: -1, raised: 0, slot: -1, serial: 0, action: 'repairOff' })
    const e = s ? 0 : 1
    const h = game.heroes[s]
    const yard = b.buildings.find((p) => p.kind === 'yard' && p.owner === s)!
    const posts = [yard]
    for (const i of [s, s + 4]) {
      const site = b.sites[i]
      site.owner = s
      posts.push(
        b.land.add(
          s,
          i,
          i < 4 ? 'tower' : 'barracks',
          { x: site.x + (s ? -1 : 1) * (i < 4 ? 94 : -94), y: site.y + 112 },
          true,
        ),
      )
    }
    for (const p of posts) b.land.hit(p, p.kind === 'tower' ? 190 : 10000, e)
    h.x = yard.x + (s ? -56 : 56)
    h.y = yard.y
    game.army.command(h, 'hold', game.tick)
  }
}

for (const auto of AUTOMATION ? [false, true] : [false]) {
  test(
    'H · three damaged sites per side, local F, a single remote pass and ' +
      (auto ? 'hands-off repair' : 'manual service'),
    async ({ browser }) => {
      test.setTimeout(115000)
      const { h, g } = await pair(browser, 100, true)
      try {
        await observe(h)
        await fixture(h, '(' + damaged.toString() + ')(battle,' + auto + ')')
        await fight(h, g)
        const manual = auto ? g : h,
          sweep = auto ? h : g
        const first = await state(h)
        const team = first.basin!.teams[0]
        expect(team.maintenance.auto).toBe(false)
        const bounds = (await state(h)).heroes.map((p) => ({ x: p.x, y: p.y }))
        await sweep.keyboard.press('b')
        await expect(button(sweep, 'all')).toHaveAttribute('aria-pressed', 'true')
        await expect(button(sweep, 'sweep')).toContainText('3')
        await shot(sweep, auto ? 'pass-start-en' : 'pass-start-zh')
        await button(sweep, 'sweep').click()
        await expect(sweep.locator('.work-count')).toContainText('3')
        await shot(sweep, auto ? 'pass-one-en' : 'pass-one-zh')
        await sweep.keyboard.press('Escape')
        await expect(sweep.locator('#office')).toBeHidden()
        await expect(manual.locator('#office')).toBeHidden()
        await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(420)
        const interrupted = await state(h)
        expect(interrupted.basin!.buildings.filter((p) => p.worker >= 0)).toHaveLength(0)
        expect(interrupted.basin!.buildings.filter((p) => p.hp === 0)).toHaveLength(4)
        await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(740)
        if (!auto) {
          const focus = (await state(h)).basin!.teams[0].focus
          expect(focus?.action).toBe('mend')
          expect(focus?.blocked).toBeUndefined()
          await shot(h, 'yard-local-en')
          await h.keyboard.press('f')
          await expect.poll(async () => (await state(h)).basin!.buildings[0].worker).toBeGreaterThanOrEqual(0)
          await h.keyboard.press('b')
          for (const slot of [4, 5]) {
            await button(h, 'pick/p' + slot).click()
            await expect(button(h, 'submit')).toBeEnabled()
            await button(h, 'submit').click()
            await expect
              .poll(async () => (await state(h)).basin!.buildings[slot].worker)
              .toBeGreaterThanOrEqual(0)
          }
          await shot(h, 'pass-manual-en')
          await h.keyboard.press('Escape')
        }
        const active = await state(h)
        expect(active.basin!.buildings.filter((p) => p.owner === 1 && p.worker >= 0)).toHaveLength(1)
        if (!auto)
          expect(active.basin!.buildings.filter((p) => p.owner === 0 && p.worker >= 0)).toHaveLength(3)
        expect(active.basin!.buildings[2].hp).toBe(0)
        await shot(g, auto ? 'automatic-zh' : 'safe-zh')
        await expect
          .poll(
            async () => {
              const current = await state(h)
              for (const s of [0, 1]) {
                const t = current.basin!.buildings.filter((p) => p.owner === s)
                if (auto || s === 1) expect(t.filter((p) => p.worker >= 0).length).toBeLessThanOrEqual(1)
                expect(
                  Math.hypot(current.heroes[s].x - bounds[s].x, current.heroes[s].y - bounds[s].y),
                ).toBeLessThan(10)
              }
              return current.basin!.buildings.filter((p) => p.hp < p.max || p.worker >= 0).length
            },
            { timeout: 76000, intervals: [400] },
          )
          .toBe(0)
        const end = await state(h)
        expect(end.basin!.buildings.filter((p) => p.scar)).toHaveLength(6)
        expect(end.basin!.teams.map((t) => t.supply.active)).toEqual([1, 1])
        expect(end.basin!.buildings.map((p) => p.kind)).toEqual(first.basin!.buildings.map((p) => p.kind))
        console.log(
          'H complete',
          auto,
          end.tick,
          end.basin!.teams.map((t) => t.completion),
        )
        await Promise.all(
          [h, g].map(async (p, s) => {
            await p.keyboard.press('b')
            await expect(button(p, 'sweep')).toBeDisabled()
            await shot(p, 'pass-' + (auto ? 'auto' : 'manual') + '-done-' + (s ? 'zh' : 'en'))
          }),
        )
      } finally {
        await Promise.all([h.close(), g.close()])
      }
    },
  )
}
