import { test, expect, type Page } from '@playwright/test'
import { fixture, fight, observe, state, pair, shot, act, stage } from './players'
import type { Battle } from '../src/game/battle'
import { FIELD } from '../src/game/model'
const office = (p: Page, act: string) => p.locator(`[data-office="${act}"]`).first()
const map = async (p: Page, x: number, y: number) => {
  const box = (await p.locator('.mini canvas').boundingBox())!
  await p.mouse.click(box.x + (x * box.width) / FIELD.width, box.y + (y * box.height) / FIELD.height)
}
function setup(game: Battle) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const hero = game.heroes[s],
      t = b.teams[s]
    b.sites[s].owner = s
    Object.assign(t, { era: 1, points: 110 })
    Object.assign(hero, { x: s ? 2130 : 1190, y: 490 })
    game.army.command(hero, 'hold', game.tick)
    for (const [i, u] of b.units(s).entries()) {
      if (s === 1 && i < 22) {
        u.x = 2080 + (i % 6) * 8
        u.y = 1550 + Math.floor(i / 6) * 9
      }
    }
  }
  b.sites[3].owner = 1
}
test('a moving guest orders a remote build, two clients upgrade and an owned ferry sends a real raid', async ({
  browser,
}) => {
  test.setTimeout(65000)
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(h, `(${setup.toString()})(battle)`)
  await fight(h, g)
  await h.keyboard.press('f')
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'false')
  await h.locator('#hud [data-act=auto]').click()
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await g.keyboard.press('f')
  await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await expect(office(h, 'upgrade')).toContainText('1')
  await office(h, 'upgrade').click()
  await expect(h.locator('.work-details')).toContainText('1620 → 2120')
  await expect(h.locator('.work-details')).toContainText('193 → 245')
  await g.keyboard.press('b')
  await office(g, 'site/1').click()
  await expect(g.locator('.work-details')).toContainText('2 → 6')
  await expect(g.locator('.work-site')).toContainText('0/1')
  await Promise.all([shot(h, 'work-upgrade-en'), shot(g, 'work-build-zh')])
  const y = (await state(h)).heroes[1].y
  await g.keyboard.down('w')
  try {
    await g.keyboard.press('Space')
    await g.keyboard.press('Enter')
    await expect
      .poll(async () =>
        (await state(h)).basin!.buildings.some(
          (p) => p.kind === 'barracks' && p.owner === 1 && p.site === 1 && p.worker >= 0,
        ),
      )
      .toBe(true)
    await expect.poll(async () => (await state(h)).heroes[1].y).toBeLessThan(y - 40)
  } finally {
    await g.keyboard.up('w')
  }
  await h.keyboard.press('Enter')
  await expect
    .poll(async () => (await state(h)).basin!.buildings.some((p) => p.owner === 0 && p.upgrade === 'fort'))
    .toBe(true)
  await expect(g.locator('.work-site')).toContainText('1/1')
  await expect(g.locator('.work-banner')).toContainText('III')
  await shot(g, 'work-filled-zh')
  await h.keyboard.press('Escape')
  await stage(h, 'game')
  await g.keyboard.press('Escape')
  await map(g, 1660, 1550)
  await expect(g.locator('.work-details')).toContainText('渡河突袭')
  await expect.poll(async () => (await state(h)).basin!.teams[1].sailing).toBe(0)
  await shot(g, 'work-ferry-zh')
  await office(g, 'submit').click()
  await expect.poll(async () => (await state(h)).basin!.teams[1].sailing).toBe(1)
  await expect(g.locator('#squad-note')).not.toContainText('防守')
  await expect(h.locator('#threatened')).toContainText('Enemy at the ferry')
  await expect(g.locator('.sail-route')).toContainText('集结场')
  await expect(office(g, 'submit')).toContainText('登船')
  await expect(h.locator('#threatened')).toContainText(/[1-4]s/)
  await Promise.all([shot(g, 'work-cross-zh'), shot(h, 'work-intercept-en')])
  await expect
    .poll(async () => (await state(h)).basin!.teams[1].squads[0]?.mission, { timeout: 25000 })
    .toBe('raid')
  await shot(g, 'work-landing-zh')
  await g.keyboard.press('b')
  await h.keyboard.press('b')
  // Keyboard navigation crosses the policy bar, the site strip, then tabs.
  for (const key of ['Tab','Tab','Tab']) await h.keyboard.press(key)
  const selected = h.locator('#office .selected-aux')
  await expect(selected).toHaveAttribute('data-office', /^tab\//)
  for (let step=0; step<2 && await selected.getAttribute('data-office')!=='tab/build';step++)
    await h.keyboard.press('ArrowRight')
  await expect(selected).toHaveAttribute('data-office','tab/build')
  await h.keyboard.press('Enter')
  await expect(office(h, 'tab/tech')).toHaveCount(0)
  await expect(office(h, 'pick/sanctuary')).toHaveCount(0)
  await shot(h, 'work-build-en')
  await h.keyboard.press('c')
  await h.locator('[data-lineage="arcane"]').click()
  await h.locator('[data-civ="confirm"]').click()
  await expect.poll(async () => (await state(h)).basin!.teams[0].primary, { timeout: 6000 }).toBe('arcane')
  await expect
    .poll(async () => (await state(h)).basin!.buildings.some((p) => p.kind === 'fort' && p.owner === 0), {
      timeout: 22000,
    })
    .toBe(true)
  await map(g, 2415, 780)
  await expect(office(g, 'submit')).toContainText('改建', { timeout: 13000 })
  await office(g, 'submit').click()
  await office(g, 'pick/range').click()
  await office(g, 'submit').click()
  await expect(office(g, 'submit')).toContainText('确认')
  await shot(g, 'work-confirm-zh')
  await office(g, 'submit').click()
  await expect
    .poll(async () =>
      (await state(h)).basin!.buildings.some((p) => p.kind === 'range' && p.owner === 1 && p.site === 1),
    )
    .toBe(true)
  await Promise.all([h.close(), g.close()])
})
test('a guest can sail a pier squad while possessing one guard and reconnect in transit', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
    b.creatures=[]
    b.sites[3].owner=1
    const pier={x:2080,y:1550}
    b.command(g,{dispatch:{...pier,share:15,slot:1}},0)
    const guards=b.units(1).filter(v=>v.group===1)
    guards.forEach((v,i)=>Object.assign(v,{x:pier.x+15*i,y:pier.y}))
    Object.assign(g,pier,{hp:0})
    battle.advance()
    battle.advance()
 `,
  )
  await fight(h, g)
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(12)
  const slot = (await state(h)).heroes[1].slot
  expect(slot).toBeGreaterThanOrEqual(0)
  await map(g, 1660, 1550)
  await expect(g.locator('.work-details')).toContainText('小队 5')
  await office(g, 'submit').click()
  await expect(h.locator('#threatened')).toContainText('Enemy at the ferry')
  await expect(g.locator('.work-details')).toContainText('小队 5')
  await expect(office(g, 'submit')).toContainText('登船')
  await shot(g, 'work-guard-zh')
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('.timer')).toHaveText(/^19:/)
  expect(await g.locator('#count').isVisible()).toBe(false)
  await expect(g.locator('.context')).toContainText(/登船中 [1-4]秒/)
  await expect(g.locator('.context')).toBeDisabled()
  await expect(g.locator('.context')).toContainText('出发前守住渡口')
  const snap = await state(h)
  expect(snap.basin!.teams[1].squads[0]?.left).toBe(6)
  await expect
    .poll(async () => (await state(h)).basin!.teams[1].squads[0]?.mission, { timeout: 9500 })
    .toBe('raid')
  const frame = await state(h)
  await expect(g.locator('.context')).not.toContainText('登船中')
  expect(frame.heroes[1].slot).toBe(slot)
  expect(frame.heroes[1].x).toBeGreaterThan(1660)
  await expect(g.locator('.timer')).not.toHaveText('19:59')
  await g.keyboard.press('2')
  await expect.poll(async () => (await state(h)).heroes[1].order).toBe('hold')
  await shot(g, 'work-guard-return-zh')
  await Promise.all([g.close(), h.close()])
})
