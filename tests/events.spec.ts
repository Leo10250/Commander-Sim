import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { MILESTONES, type EventName } from '../src/game/content'
import { pair, fight, fixture, observe, state, shot, stage } from './players'

function incoming(game: Battle, name: EventName, milestones: number[]) {
  const b = game.basin!
  b.creatures = []
  game.tick = 610 * 60
  b.wild.schedule(name, 4, 0)
  for (const s of [0, 1] as const) {
    const v = b.sites[s],
      h = game.heroes[s],
      t = b.teams[s],
      dir = s ? -1 : 1
    v.owner = s
    // Approach each warning from the south, clear of the river on the
    // Blood Moon flanks and clear of the map edge for the UFO invasion.
    const point = b.event!.points[name === 'blood' ? 2 + s : s]
    h.x = point.x + (name === 'invasion' ? dir * 144 : 0)
    h.y = point.y + 280
    // During Blood Moon both start in III. Only blue is a survey away from IV.
    t.era = name === 'blood' ? 2 : 1
    t.points = name === 'blood' ? (s ? milestones[2] : milestones[3] - 1) : 127
    b.land.add(s, s, 'barracks', { x: v.x - 94 * dir, y: v.y + 112 }, true)
    game.army.command(h, 'hold', game.tick)
    for (const [i, u] of b.units(s).entries()) {
      u.x = h.x + dir * ((i % 10) - 4.5) * 21
      u.y = h.y + (Math.floor(i / 10) - 1) * 20
      if (i % 5 === 0) b.train(u, 'archer')
    }
  }
}
for (const [name, english, chinese] of [
  ['blood', 'Blood Moon', '血月'],
  ['orcs', 'Orc raid', '兽人劫掠'],
  ['migration', 'Dragon migration', '巨龙迁徙'],
  ['invasion', 'UFO invasion', '飞碟入侵'],
  ['eruption', 'Eruption', '火山喷发'],
] as const)
  test(
    'two banks receive matching atmospheric warnings and playable threats · ' + name,
    async ({ browser }) => {
      const { h, g } = await pair(browser, name === 'blood' ? 100 : 40)
      await observe(h)
      await fixture(h, `(${incoming.toString()})(battle,'${name}',${JSON.stringify(MILESTONES)})`)
      await fight(h, g)
      await expect(h.locator('.global')).toContainText(english)
      await expect(g.locator('.global')).toContainText(chinese)
      await expect(h.locator('.global')).toContainText('Incoming')
      await expect(g.locator('.global')).toContainText('预警')
      if (name === 'blood') {
        await expect(h.locator('.global b')).toContainText('River & flanks')
        await expect(g.locator('.global b')).toContainText('河道与两翼')
        await expect(h.locator('.global strong')).toContainText('Horde 100')
        await expect(g.locator('.global strong')).toContainText('尸群 100')
      }
      await expect.poll(async () => (await state(h)).basin!.event?.left).toBeLessThan(2.5)
      const both = async (id: string) =>
        Promise.all([shot(h, 'v1-' + name + '-' + id + '-en'), shot(g, 'v1-' + name + '-' + id + '-zh')])
      await both('warning')
      await expect(h.locator('.global b')).toContainText('M Map')
      await expect(g.locator('.global b')).toContainText('M 地图')
      await expect(g.locator('.global')).not.toContainText('预警')
      await expect.poll(async () => (await state(h)).basin?.event?.active).toBe(true)
      await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(36600 + 305)
      await both('arrive')
      if (name === 'blood') {
        await expect(h.locator('.global strong')).toContainText(/In sight [1-9]\d*/)
        await expect(g.locator('.global strong')).toContainText(/可见尸群 [1-9]\d*/)
        await expect(h.locator('#era-name')).toHaveText('IV · Great powers')
        await expect(g.locator('#era-name')).toHaveText('III · 要塞')
      }
      await Promise.all([h.locator('#hud [data-act=auto]').click(), g.keyboard.press('1'), h.keyboard.press('1')])
      for (const p of [h, g]) {
        await expect(p.locator('[data-order=follow]')).toHaveAttribute('aria-pressed', 'true')
        await p.keyboard.down('w')
        await p.keyboard.press('Space')
      }
      await h.waitForTimeout(430)
      for (const p of [h, g]) {
        await p.keyboard.up('w')
        await p.keyboard.press('q')
      }
      await both('fight')
      if (name === 'blood') {
        const invite = g.url()
        await g.goto('about:blank')
        await expect(h.locator('#panel-heading')).toHaveText('Reconnecting…')
        await g.goto(invite)
        await stage(g, 'game')
        await expect(g.locator('.global')).toContainText('血月')
        await expect(g.locator('.global b')).toContainText('M 地图')
        await expect(g.locator('#era-name')).toHaveText('III · 要塞')
        await shot(g, 'v1-blood-rejoin-zh')
      }
      await Promise.all([h.close(), g.close()])
    },
  )
