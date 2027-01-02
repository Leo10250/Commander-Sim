import { expect, test, type Page } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { fight, fixture, observe, pair, shot, stage, state, signalFixture } from './players'

const office = (p: Page, act: string) => p.locator(`#office [data-office="${act}"]`)
const info = (p: Page) => p.locator('#office .work-insight')
const tactical = (p: Page, code: string) => p.locator(`#tactical [data-tactic="${code}"]`)

// Both armies start on opposite banks, each with one wagon on its own side.
const seed = 44

function prepare(game: Battle) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const h = game.heroes[s]
    const village = b.sites[s]
    village.owner = s
    h.x = village.x
    h.y = village.y + 210
    // Each captain sees the nearby wagon. A rival outpost keeps both
    // rescue receipts visible to both seats, even after reconnect.
    Object.assign(b.sites[6 + s], { x: h.x, y: h.y + 300 })
    Object.assign(b.sites[4 + s], { owner: 1 - s, x: h.x + 300, y: h.y + 300 })
    game.army.command(h, 'hold', game.tick)
    for (const [i, u] of b.units(s).entries()) {
      if (!u.hp || u.guard) continue
      u.x = h.x + ((i % 10) - 5) * 14
      u.y = h.y + (Math.floor(i / 10) - 5) * 14
      u.merit = 4
    }
    b.expeditions.preview(s)
  }
}

function sendRaiders(game: Battle) {
  const b = game.basin!
  for (const s of [0, 1] as const) {
    const target = b.sites[7 - s]
    const raiders = b.units(s).filter((u) => u.hp && !u.guard).slice(0, 10)
    for (const [j, u] of raiders.entries()) {
      u.x = target.x + (j % 5) * 14
      u.y = target.y + Math.floor(j / 5) * 16
      u.stun = 30
    }
  }
}

test('both banks preview Defend, hold a village, recall and bring riders home using B or T', async ({
  browser,
}) => {
  test.setTimeout(85_000)
  const { h, g } = await pair(browser, 100)
  const both = (fn: (p: Page, s: number) => Promise<void>) => Promise.all([h, g].map(fn))
  const squads = async () => (await state(h)).basin!.teams.map((t, i) => t.squads[i ? 2 : 0])
  try {
    await observe(h)
    await fixture(h, `(${prepare.toString()})(battle)`, seed)
    await fight(h, g)
    // A held aim can still reach the field underneath the mission panel.
    await h.keyboard.down('t')
    await expect(tactical(h, 'confirm')).toContainText('Release T')
    await h.mouse.move(120, 120)
    expect(await h.evaluate(() => !!document.elementFromPoint(120, 120)?.closest('#field'))).toBe(true)
    await h.keyboard.press('Escape')
    await h.keyboard.up('t')
    await both(async (p, s) => {
      await expect(p.locator('.guard-count b')).toHaveText(s ? '驻守 25' : 'Home 25')
      await expect(p.locator('.guard-count span')).toHaveText(s ? '在外 75' : 'Field 75')
      await p.keyboard.press('b')
      await office(p, 'site/' + s).click()
      await office(p, 'protect/' + s).click()
      await expect(info(p)).toContainText(s ? '前线增援' : 'Forward waves')
      // A 15% order sends 11 of the 75 mobile soldiers.
      await expect(office(p, 'squad')).toHaveText(s ? '防守 · 11' : 'Defend · 11')
      await expect(info(p)).toContainText(s ? '64 人留下' : '64 stay')
      await shot(p, s ? 'defend-zh' : 'defend-en')
    })
    await office(g, 'moreSquads').click()
    await expect(g.locator('#tactical')).toContainText('驻守至召回')
    await expect(g.locator('#groups button:visible')).toHaveCount(3)
    await g.keyboard.press('Tab')
    await expect(g.locator('#groups button:visible')).toHaveCount(0)
    await g.keyboard.press('3')
    await expect(g.locator('#tactical')).toContainText('小队 3')
    expect((await state(h)).basin!.teams.every((t) => t.squads.every((q) => !q))).toBe(true)
    await Promise.all([office(h, 'squad').click(), g.keyboard.press('Enter')])
    await expect.poll(async () => (await squads()).map((q) => q?.mission)).toEqual(['guard', 'guard'])
    expect((await squads()).map((q) => q?.start)).toEqual([11, 11])
    await expect
      .poll(async () => (await squads()).map((q) => q?.state), { timeout: 16_000 })
      .toEqual(['garrison', 'garrison'])
    await both(async (p, s) => {
      if (!(await p.locator('#office').isVisible())) await p.keyboard.press('b')
      await expect(info(p)).toContainText(s ? '驻守' : 'Holding')
      await p.keyboard.press('Enter')
      await p.keyboard.press('Enter')
    })
    expect((await squads()).map((q) => q?.mission)).toEqual(['guard', 'guard'])
    await both(async (p) => p.locator('#office [data-office^="recall/"]').click())
    await expect.poll(async () => (await squads()).map((q) => q?.mission)).toEqual(['return', 'return'])
    await expect.poll(squads, { timeout: 16_000 }).toEqual([null, null])

    await both(async (p, s) => {
      await office(p, 'all').click()
      await office(p, 'explore').click()
      await expect(office(p, 'lead/' + (6 + s))).toHaveAttribute('aria-pressed', 'true')
      await expect(info(p)).toContainText(s ? '5 人符合条件' : '5 eligible')
      await expect(info(p)).toContainText(s ? '5 人在外' : '5 elsewhere')
      await expect(info(p)).toContainText('№')
      await shot(p, s ? 'rescue-lead-zh' : 'rescue-lead-en')
    })
    await office(g, 'moreSquads').click()
    await g.keyboard.press('3')
    await expect(g.locator('#tactical')).toContainText('小队 3 · 占领')
    await expect(g.locator('#tactical')).toContainText('11 人 · 15%')
    await shot(g, 'rescue-roster-zh')
    await Promise.all([office(h, 'squad').click(), tactical(g, 'confirm').click()])
    await expect.poll(async () => (await squads()).map((q) => q?.site)).toEqual([6, 7])
    expect((await squads()).map((q) => q?.start)).toEqual([11, 11])
    await expect
      .poll(async () => (await state(h)).basin!.sites.slice(6, 8).map((p) => p.rescue?.side), {
        timeout: 27_000,
      })
      .toEqual([0, 1])
    const earned = (await state(h)).basin!.sites.slice(6, 8).map((site) => site.rescue!)
    for (const r of earned) {
      expect(r.riders).toHaveLength(5)
      expect(r.riders).toContain(r.veteran)
      expect(r.nearby).toBe(0)
    }
    await expect(info(h)).toContainText('Family safe at home')
    await g.reload()
    await stage(g, 'game')
    await expect(g.locator('#tactical')).toBeHidden()
    await both(async (p, s) => {
      if (!(await p.locator('#office').isVisible())) await p.keyboard.press('b')
      if (!(await office(p, 'lead/' + (6 + s)).isVisible())) {
        if (!(await office(p, 'explore').isVisible())) await office(p, 'all').click()
        await office(p, 'explore').click()
      }
      await office(p, 'lead/' + (6 + s)).click()
      await expect(info(p)).toContainText(s ? '家人已在主营安顿' : 'Family safe at home')
      for (const n of earned[s].riders) await expect(info(p)).toContainText('№' + n)
      await shot(p, s ? 'rescue-receipt-zh' : 'rescue-receipt-en')
      await office(p, 'lead/' + (7 - s)).click()
      await expect(info(p)).toContainText(s ? '对方已救走' : 'Rival rescued')
      await office(p, 'site/-1').click()
      await expect(p.locator('#office .work-site')).toContainText(s ? '已获救' : 'Family safe')
      await office(p, 'protect/-1').click()
      await expect(info(p)).toContainText('№' + earned[s].veteran)
      await shot(p, s ? 'rescue-home-zh' : 'rescue-home-en')
    })
    expect((await state(h)).basin!.sites.slice(6, 8).map((site) => site.rescue)).toEqual(earned)
    expect((await state(h)).heroes.map((hero) => hero.order)).toEqual(['hold', 'hold'])
  } finally {
    await Promise.all([h.close(), g.close()])
  }
})

test('a lost race never confirms a different order from an open B or T preview', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    await fixture(h, `
      (${prepare.toString()})(battle)
      self.addEventListener('send-raiders', () => (${sendRaiders.toString()})(battle), { once: true })
    `, seed)
    await fight(h, g)
    for (const p of [h, g]) {
      await p.keyboard.press('b')
      await office(p, 'all').click()
      await office(p, 'explore').click()
    }
    await office(g, 'moreSquads').click()
    // Both previews must offer capture before rival troops enter the rings.
    // Let the simulation resolve each capture while those previews stay open.
    await expect(office(h, 'squad')).toContainText('Capture')
    await expect(tactical(g, 'confirm')).toContainText('占领')
    await signalFixture(h, 'send-raiders')
    await expect
      .poll(async () => (await state(h)).basin!.sites.slice(6, 8).map((site) => site.owner), {
        timeout: 12_000,
      })
      .toEqual([1, 0])
    await expect(info(h)).toContainText('Rival rescued')
    await expect(office(h, 'reviewSite')).toBeVisible()
    await expect(tactical(g, 'confirm')).toBeDisabled()
    await expect(g.locator('#tactical')).toContainText('情况有变')
    await Promise.all([h.keyboard.press('Enter'), g.keyboard.press('Enter')])
    await expect(office(h, 'squad')).toBeVisible()
    await expect(tactical(g, 'confirm')).toBeDisabled()
    expect((await state(h)).basin!.teams.every((t) => t.squads.every((q) => !q))).toBe(true)
  } finally {
    await Promise.all([h.close(), g.close()])
  }
})
