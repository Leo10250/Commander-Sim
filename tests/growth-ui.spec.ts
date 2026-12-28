import { test, expect, type Page } from '@playwright/test'
import { act, fixture, newPlayer, observe, pair, setSize, shot, stage, state } from './players'

const trial = (p: Page) => p.locator('[data-act=size][data-n=growth]')
const card = (p: Page) => p.locator('#supply-info')
const both = async (h: Page, g: Page, name: string) =>
  Promise.all([shot(h, 'growth-' + name + '-en'), shot(g, 'growth-' + name + '-zh')])

// Effective laptop viewport at 150% browser zoom. The guest sees a
// read-only room rule, but can open the same team breakdown in battle.
async function compact(h: Page, g: Page, view: 'room' | 'pending') {
  await Promise.all(
    [h, g].map(async (p) => {
      const normal = p.viewportSize()!
      await p.setViewportSize({ width: 768, height: 480 })
      await shot(p, 'growth-compact-' + view + (p === h ? '-en' : '-zh'))
      if (view === 'room') {
        await expect(p.locator('.growth-rule')).toBeInViewport({ ratio: 1 })
        await expect(act(p, p === h ? 'start' : 'ready')).toBeInViewport({ ratio: 1 })
      } else {
        await expect(card(p)).toBeInViewport({ ratio: 1 })
        await expect(p.locator('.team.blue .eta')).toBeInViewport({ ratio: 1 })
        await expect(p.locator('.team.red .capacity')).toBeVisible()
        const meters = await p
          .locator('.scoreboard .meter')
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().y))
        expect(meters).toHaveLength(2)
        expect(Math.abs(meters[0] - meters[1])).toBeLessThan(1)
        for (const team of ['blue', 'red']) {
          const row = p.locator('.team.' + team + ' .era-row')
          const era = await row.locator('strong').boundingBox()
          const camp = await row.locator('small').boundingBox()
          expect(camp!.y).toBeGreaterThanOrEqual(era!.y + era!.height)
        }
      }
      await p.setViewportSize(normal)
    }),
  )
}

test('Awakening is selected by default and remains distinct from fixed 40 in practice', async ({
  browser,
}) => {
  const p = await newPlayer(browser)
  await act(p, 'solo').click()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('Awakening')
  await setSize(p, 40)
  await trial(p).focus()
  await p.keyboard.press('Enter')
  await expect(trial(p)).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(p.locator('[data-pick=matchEvent]')).toBeFocused()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('Awakening')
  await expect(p.locator('.supply-rule')).toContainText('40 at start → 250 base, up to 300 with training')
  await expect(p.locator('.supply-rule')).toContainText('20 reserves')
  await act(p, 'language').click()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('文明觉醒')
  await expect(p.locator('.supply-rule')).toContainText('20 名预备兵')
  await setSize(p, 40)
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('40')
  await expect(p.locator('.growth-rule')).toHaveCount(0)
  await trial(p).click()
  await act(p, 'start').click()
  await stage(p, 'game')
  await expect(p.locator('.timer')).toHaveText(/^0:0[1-9]$/)
  await expect(p.locator('.team.blue .eta')).toContainText('II')
  await p.keyboard.press('z')
  await expect(card(p)).toContainText('尚未入伍 210')
  await expect(card(p)).toContainText('暂无补员空位')
  await p.keyboard.press('Escape')
  await expect(card(p)).toBeHidden()
  await p.close()
})

test('both seats see two separate arrivals, losses, a round recap and a clean growth rematch', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await trial(h).click()
  await expect(g.locator('.fixed-size strong')).toHaveText('文明觉醒')
  await expect(g.locator('.growth-rule')).toContainText('开局 40 人')
  await expect(act(h, 'start')).toBeDisabled()
  await expect(g.locator('[data-pick=weapon]')).toBeEnabled()
  await both(h, g, 'room')
  await compact(h, g, 'room')
  await act(g, 'ready').click()
  await observe(h)
  // Begin immediately before both teams earn II. Two deaths per side start
  // a 20s wave, coincident with the second 10s batch. No post-start writes.
  await fixture(
    h,
    `
    battle.tick=1175*60+1
    b.creatures=[]
    battle.camps[1]=1760
    for(const i of [0,1]){
      b.teams[i].points=101
      for(const u of b.units(i).slice(0,2)){u.hp=0;battle.fallen(u)}
      Object.assign(b.units(i)[3],{merit:10,leaders:1,rescues:1,stands:1})
      const c=battle.heroes[i]
      c.x=i?2970:350
      c.y=930
      battle.army.command(c,'hold',battle.tick)
    }
    b.wild.schedule('blood',30,0)
  `,
  )
  await act(h, 'start').click()
  for (const p of [h, g]) await stage(p, 'game')
  await expect.poll(async () => (await state(h))?.tick ?? 0).toBeGreaterThan(1175 * 60 + 2)
  await expect(h.locator('.global')).toContainText('Horde 200')
  await expect(g.locator('.global')).toContainText('尸群 200')
  await h.keyboard.press('z')
  await g.locator('.team.blue .supply').click()
  for (const p of [h, g]) {
    await expect(card(p)).toBeVisible()
    await expect(card(p)).toContainText('38 / 80')
    await expect(p.locator('.team.blue .capacity')).toHaveText('/80')
    await expect(p.locator('.team.blue .remaining')).toHaveText('20')
    await expect(p.locator('.team.blue .lost')).toHaveText(p === h ? 'Lost 2' : '阵亡 2')
  }
  await expect(card(h)).toContainText('Next slot in')
  await expect(card(g)).toContainText('下个空位')
  await both(h, g, 'pending')
  await compact(h, g, 'pending')
  await h.keyboard.press('PageDown')
  await expect.poll(() => card(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await h.keyboard.press('Escape')
  await g.keyboard.press('z')
  await expect(card(g)).toContainText('红方')
  await g.keyboard.press('Escape')
  await expect(h.locator('.team.blue .eta')).toContainText('New +5')
  await expect(g.locator('.team.blue .eta')).toContainText('扩军 +5')
  await both(h, g, 'home')
  // Rejoin during a pending warning, after base indices 40..44 have
  // arrived and before the first paid wave makes the binary tail grow.
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('.global')).toContainText('尸群 200')
  await expect(g.locator('.team.blue .count')).toHaveText('43')
  await expect(g.locator('.team.blue .remaining')).toHaveText('20')
  await expect(g.locator('.team.blue .lost')).toHaveText('阵亡 2')
  await shot(g, 'growth-rejoin-zh')
  await expect(h.locator('.team.blue .eta')).toContainText('New +5 · Wave +2')
  await expect(g.locator('.team.red .eta')).toContainText('扩军 +5 · 补员 +2')
  await both(h, g, 'combined')
  for (const p of [h, g]) {
    await p.keyboard.press('z')
    await expect(card(p)).toContainText('50 / 80')
    await expect(card(p)).toContainText('18 / 20')
    await expect(card(p).locator('.first-arrivals')).toContainText('40 +10')
    await expect(card(p).locator('.replacements')).toContainText('+2')
  }
  await both(h, g, 'supply')
  for (const p of [h, g]) {
    await stage(p, 'end')
    await expect(p.locator('.growth-recap tbody tr')).toHaveCount(2)
    await expect(p.locator('.growth-recap tbody tr').first().locator('td')).toHaveText([
      '40',
      '+10',
      '+2',
      '−2',
      '50',
    ])
    await expect(act(p, 'again')).toBeInViewport()
  }
  await both(h, g, 'recap')
  await g.reload()
  await stage(g, 'end')
  await expect(g.locator('.growth-recap tbody tr').first().locator('td')).toHaveText([
    '40',
    '+10',
    '+2',
    '−2',
    '50',
  ])
  await act(g, 'again').click()
  await act(h, 'again').click()
  for (const p of [h, g]) await stage(p, 'game')
  await expect.poll(async () => (await state(h)).round).toBe(2)
  const fresh = await state(h)
  expect(fresh.growth).toBe(true)
  expect(fresh.count).toEqual([40, 40])
  for (const p of [h, g]) {
    await expect(p.locator('.team.blue .remaining')).toHaveText('20')
    await expect(p.locator('.team.blue .lost')).toHaveText(p === h ? 'Lost 0' : '阵亡 0')
    await expect(card(p)).toBeHidden()
  }
  await Promise.all([h.close(), g.close()])
})
