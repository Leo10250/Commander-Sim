import { test, expect, type Page } from '@playwright/test'
import { fixture, fight, observe, state, pair, shot, act, signalFixture, stage } from './players'
import type { Battle } from '../src/game/battle'
import { configureWorld, PIERS } from '../src/game/atlas'
import { FIELD, homeBank, type Vec } from '../src/game/model'

const office = (p: Page, act: string) => p.locator(`[data-office="${act}"]`).first()
const map = async (p: Page, { x, y }: Vec) => {
  const box = (await p.locator('.mini > canvas').boundingBox())!
  await p.mouse.click(box.x + (x * box.width) / FIELD.width, box.y + (y * box.height) / FIELD.height)
}
function setup(game: Battle, pier: Vec, possess: boolean) {
  const b = game.basin!
  const [h, g] = game.heroes
  b.creatures = []
  b.sites[3].owner = 1
  game.army.command(h, 'hold', game.tick)
  const post = (slot: number, point: Vec, share: 10 | 15) => {
    b.command(g, { ...game.inputs[1], dispatch: { ...point, share, slot } }, 0)
    const guards = b.units(1).filter((u) => u.group === slot)
    guards.forEach((u, i) => Object.assign(u, { x: point.x + i * 12, y: point.y }))
  }
  if (possess) {
    // Expedition duty leaves 38 mobile troops. Six form the pier guard.
    b.land.request(1, { action: 'expedition', site: -1, slot: -1, serial: 0, raised: 0 })
    post(1, pier, 15)
  } else {
    // The host reviews the upgrade manually. The guest keeps automatic upgrades.
    b.land.request(0, { action: 'upgradeOff', site: -1, slot: -1, serial: 0, raised: 0 })
    for (const s of [0, 1] as const) {
      b.sites[s].owner = s
      Object.assign(b.teams[s], { era: 1, points: 110 })
    }
    // Leave both armies on hold while their captains use field controls.
    h.x = b.sites[0].x
    h.y = b.sites[0].y
    Object.assign(g, pier)
    game.army.command(g, 'hold', game.tick)
    g.y -= 280
    for (const [i, u] of b.units(1).filter((u) => u.hp && !u.guard).entries()) {
      u.x = pier.x + (i % 9 - 4) * 16
      u.y = pier.y + (Math.floor(i / 9) - 4) * 16
    }
  }
  // The far bank needs a live lookout through departure to authorize a raid.
  const yard = b.buildings.find((p) => p.owner === 0 && p.kind === 'yard')!
  post(2, { x: yard.x + 180, y: yard.y + 180 }, 10)
  if (possess) {
    Object.assign(g, pier, { hp: 0 })
    game.advance()
    game.advance()
    // Keep the real boarding state available through a cold guest reload.
    // The host still sends snapshots and the game completes the trip on release.
    const advance = game.advance.bind(game)
    let released = false
    self.addEventListener('resume-ferry', () => { released = true }, { once: true })
    game.advance = (...args) => {
      const boarding = b.teams[1].ferry
      if (!released && boarding > 0 && boarding <= 3 && game.tick % 2 === 0) return
      advance(...args)
    }
  }
}

async function start(h: Page, g: Page, possess = false) {
  // Opposite home banks, with the guest embarking from the east.
  const seed = 351
  configureWorld(seed)
  const pier = PIERS[homeBank(1)]
  await observe(h)
  await fixture(h, `(${setup.toString()})(battle, ${JSON.stringify(pier)}, ${possess})`, seed)
  await fight(h, g)
  return (await state(h)).basin!.sites
}

async function boarding(h: Page, g: Page) {
  await expect(office(g, 'submit')).toContainText(/登船 [1-4]秒/)
  await expect(office(g, 'submit')).toBeDisabled()
  await expect(g.locator('.sail-route')).toContainText('集结场')
  const team = (await state(h)).basin!.teams[1]
  expect(team.sailing).toBe(1)
  expect(team.squads[0]?.mission).toBe('guard')
  expect(team.squads[0]?.landingTarget).toBeUndefined()
  expect(team.squads[0]?.landingSerial).toBeUndefined()
  // The host sees the lookout near camp, but the ferry is still in fog.
  await expect(h.locator('.rally-alarm')).toBeVisible()
  await expect(h.locator('.rally-alarm')).toContainText('Camp under attack')
  await expect(h.locator('#threatened')).not.toContainText('Enemy at the ferry')
}

async function landing(h: Page, g: Page, timeout: number) {
  const { buildings } = (await state(h)).basin!
  const post = buildings.findIndex((p) => p.owner === 0 && p.kind === 'yard')
  expect(post).toBeGreaterThanOrEqual(0)
  await expect
    .poll(async () => (await state(h)).basin!.teams[1].squads[0], { timeout })
    .toMatchObject({ mission: 'raid', post, postSerial: buildings[post].serial })
  await expect(g.locator('#groups [data-squad="1"]')).toContainText('集结场')
}

test('a moving guest orders a remote build, two clients upgrade and an owned ferry sends a real raid', async ({
  browser,
}) => {
  test.setTimeout(65000)
  const { h, g } = await pair(browser, 100)
  const sites = await start(h, g)
  await expect(h.locator('.context')).toContainText('Forward rally')
  await h.keyboard.press('f')
  await expect.poll(async () => (await state(h)).basin!.teams[0].rally).toBe(0)
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'false')
  await h.locator('#hud [data-act=auto]').click()
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await expect(g.locator('.context')).toBeHidden()
  await g.keyboard.press('f')
  await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await expect(office(h, 'upgrade')).toContainText('1')
  await office(h, 'upgrade').click()
  await expect(h.locator('.work-details')).toContainText('1620 → 2120')
  await expect(h.locator('.work-details')).toContainText('193 → 245')
  await g.keyboard.press('b')
  await office(g, 'site/1').click()
  await expect(office(g, 'pick/training')).toHaveAttribute('aria-pressed', 'true')
  await expect(g.locator('.work-details')).toContainText('2 → 6/分')
  await expect(g.locator('.work-details')).toContainText('100 → 120')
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
          (p) => p.kind === 'training' && p.owner === 1 && p.site === 1 && p.worker >= 0,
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
  await map(g, sites[3])
  await expect(g.locator('.work-details')).toContainText('渡河突袭')
  await expect.poll(async () => (await state(h)).basin!.teams[1].sailing).toBe(0)
  await shot(g, 'work-ferry-zh')
  await office(g, 'submit').click()
  await boarding(h, g)
  await expect(g.locator('#squad-note')).toContainText('登船中')
  await Promise.all([shot(g, 'work-cross-zh'), shot(h, 'work-intercept-en')])
  await landing(h, g, 25000)
  await shot(g, 'work-landing-zh')
  await g.keyboard.press('b')
  await h.keyboard.press('b')
  // Keyboard navigation crosses the policy bar, the site strip, then tabs.
  for (const key of ['Tab', 'Tab', 'Tab']) await h.keyboard.press(key)
  const selected = h.locator('#office .selected-aux')
  await expect(selected).toHaveAttribute('data-office', /^tab\//)
  if ((await selected.getAttribute('data-office')) === 'tab/service') await h.keyboard.press('ArrowRight')
  await expect(selected).toHaveAttribute('data-office', 'tab/build')
  await h.keyboard.press('Enter')
  await expect(office(h, 'tab/build')).toHaveAttribute('aria-pressed', 'true')
  await expect(office(h, 'tab/tech')).toHaveCount(0)
  await expect(office(h, 'pick/sanctuary')).toHaveCount(0)
  await shot(h, 'work-build-en')
  await h.keyboard.press('c')
  await h.locator('[data-lineage="arcane"]').click()
  await h.locator('[data-civ="confirm"]').click()
  await expect.poll(async () => (await state(h)).basin!.teams[0].primary, { timeout: 6000 }).toBe('arcane')
  await expect
    .poll(async () =>
      (await state(h)).basin!.buildings.filter((p) => p.kind === 'fort' && p.site === -1).map((p) => p.owner).sort(),
      { timeout: 22000 },
    )
    .toEqual([0, 1])
  await map(g, sites[1])
  await expect(office(g, 'submit')).toContainText('改建', { timeout: 13000 })
  await office(g, 'submit').click()
  await office(g, 'pick/barracks').click()
  await expect(g.locator('.work-details')).toContainText('强化附近士兵的攻击与防御')
  await office(g, 'submit').click()
  await expect(office(g, 'submit')).toContainText('确认 · 替换为兵营')
  await expect(g.locator('.work-details')).toContainText('失去训练营')
  expect((await state(h)).basin!.teams[1]).toMatchObject({ cap: 120, supply: { active: 1 } })
  const confirm = office(g, 'submit'), timer = g.locator('.timer')
  await confirm.focus()
  await expect(timer).not.toHaveText(await timer.innerText())
  await expect(confirm).toBeFocused()
  await shot(g, 'work-confirm-zh')
  await confirm.click()
  await expect
    .poll(async () =>
      (await state(h)).basin!.buildings.some((p) => p.kind === 'barracks' && p.owner === 1 && p.site === 1),
    )
    .toBe(true)
  expect((await state(h)).basin!.teams[1]).toMatchObject({ cap: 100, supply: { active: 0 } })
  await Promise.all([h.close(), g.close()])
})
test('a guest can sail a pier squad while possessing one guard and reconnect in transit', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  const sites = await start(h, g, true)
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(12)
  const slot = (await state(h)).heroes[1].slot
  expect(slot).toBeGreaterThanOrEqual(0)
  await map(g, sites[3])
  // The preview counts eligible boarders. The live squad includes the possessed guard.
  await expect(g.locator('.work-details')).toContainText('预计小队 5')
  await office(g, 'submit').click()
  await boarding(h, g)
  await expect(g.locator('.work-details')).toContainText('小队 6')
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
  await signalFixture(h, 'resume-ferry')
  await landing(h, g, 9500)
  const frame = await state(h)
  await expect(g.locator('.context')).not.toContainText('登船中')
  expect(frame.heroes[1].slot).toBe(slot)
  expect(frame.heroes[1].x).toBeGreaterThan(sites[3].x)
  await expect(g.locator('.timer')).not.toHaveText('19:59')
  await g.keyboard.press('2')
  await expect.poll(async () => (await state(h)).heroes[1].order).toBe('hold')
  await shot(g, 'work-guard-return-zh')
  await Promise.all([g.close(), h.close()])
})
