import { expect, test, type Page } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { fight, fixture, observe, pair, shot, stage, state } from './players'

const office = (p: Page, act: string) => p.locator(`#office [data-office="${act}"]`)
const info = (p: Page) => p.locator('#office .work-insight')
const tactical = (p: Page, code: string) => p.locator(`#tactical [data-tactic="${code}"]`)

function prepare(game: Battle) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const h = game.heroes[s]
    b.sites[s].owner = s
    b.sites[6 + s].name = 'wagon'
    b.sites[8 + s].name = 'den'
    h.x = s ? 2500 : 820
    h.y = 1030
    game.army.command(h, 'hold', game.tick)
    for (const [i, u] of b.units(s).entries()) {
      u.x = h.x + ((i % 10) - 5) * 14
      u.y = h.y + (Math.floor(i / 10) - 5) * 14
      u.merit = 4
    }
    b.expeditions.preview(s)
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
    await fixture(h, `(${prepare.toString()})(battle)`)
    await fight(h, g)
    // A held aim can still reach the field underneath the mission panel.
    await h.keyboard.down('t')
    await expect(tactical(h, 'confirm')).toContainText('Release T')
    await h.mouse.move(120, 120)
    expect(await h.evaluate(() => !!document.elementFromPoint(120, 120)?.closest('#field'))).toBe(true)
    await h.keyboard.press('Escape')
    await h.keyboard.up('t')
    await both(async (p, s) => {
      await p.keyboard.press('b')
      await office(p, 'site/' + s).click()
      await office(p, 'protect/' + s).click()
      await expect(info(p)).toContainText(s ? '前线增援' : 'Forward waves')
      await expect(office(p, 'squad')).toContainText(s ? '防守' : 'Defend')
      await expect(info(p)).toContainText('85')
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
    await expect(g.locator('#tactical')).toContainText('小队 3')
    await expect(g.locator('#tactical')).toContainText('15 人')
    await shot(g, 'rescue-roster-zh')
    await Promise.all([office(h, 'squad').click(), tactical(g, 'confirm').click()])
    await expect.poll(async () => (await squads()).map((q) => q?.site)).toEqual([6, 7])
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
    await fixture(
      h,
      `(${prepare.toString()})(battle)
    for(const side of [0,1]){
      const target=b.sites[7-side]
      for(const [j,u] of b.units(side).slice(0,10).entries()){
        u.x=target.x+(j%5)*14
        u.y=target.y+Math.floor(j/5)*16
        u.stun=30
      }
    }`,
    )
    await fight(h, g)
    for (const p of [h, g]) {
      await p.keyboard.press('b')
      await office(p, 'explore').click()
    }
    await office(g, 'moreSquads').click()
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
