import { test, expect, type Page } from '@playwright/test'
import { MILESTONES } from '../src/game/content'
import { act, fixture, newPlayer, observe, pair, setSize, shot, stage, state, signalFixture } from './players'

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
      const action = act(p, p === h ? 'start' : 'ready')
      if (view === 'room') await expect(action).toBeInViewport({ ratio: 1 })
      await p.setViewportSize({ width: 768, height: 480 })
      await shot(p, 'growth-compact-' + view + (p === h ? '-en' : '-zh'))
      if (view === 'room') {
        await expect(action).toBeInViewport({ ratio: 1 })
        await expect(p.locator('.growth-rule')).toBeInViewport({ ratio: 1 })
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

test('Expanding army defaults to campaign and offers a practice battle distinct from fixed 40', async ({
  browser,
}) => {
  const p = await newPlayer(browser)
  await act(p, 'solo').click()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('Expanding army')
  const event = p.locator('[data-pick=matchEvent]')
  await expect(event).toHaveValue('randomEvent')
  await expect(p.locator('.growth-rule')).toHaveText('Choose an event to start with an army.')
  await setSize(p, 40)
  await expect(p.locator('.supply-rule')).toHaveText('20 reserves to start · Up to 6 every 20s')
  await trial(p).focus()
  await p.keyboard.press('Enter')
  await expect(trial(p)).toBeFocused()
  await p.keyboard.press('Tab')
  await expect(event).toBeFocused()
  await p.keyboard.press('g')
  await expect(event).toHaveValue('giants')
  await expect(event).toBeFocused()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('Expanding army')
  await expect(p.locator('.supply-rule')).toContainText('16 at start → 250 base, up to 300 with training')
  await expect(p.locator('.supply-rule')).toContainText('12 march out · 4 guard home · 20 in reserve')
  await act(p, 'language').click()
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('扩军模式')
  await expect(p.locator('.supply-rule')).toContainText('开局 16 人 → 基础上限 250，有训练营可达 300 人')
  await expect(p.locator('.supply-rule')).toContainText('12 人出征 · 4 人留守 · 20 名预备兵')
  await setSize(p, 40)
  await expect(p.locator('.segments [aria-pressed=true]')).toHaveText('40')
  await expect(p.locator('.growth-rule')).toHaveCount(0)
  await trial(p).click()
  await expect(event).toHaveValue('giants')
  await act(p, 'start').press('Enter')
  await stage(p, 'game')
  await expect(p.locator('.timer')).toHaveText(/^0:0[1-9]$/)
  await expect(p.locator('.global')).toContainText('巨人封桥')
  await expect(p.locator('.team.blue .eta')).toHaveText(/^扩军 \d+秒$/)
  await expect(p.locator('.guard-count b')).toHaveText('驻守 4')
  await expect(p.locator('.guard-count span')).toHaveText('主力 12')
  await p.keyboard.press('g')
  await expect(p.locator('.guard-mode [data-guard=fortify]')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('.guard-count b')).toHaveText('驻守 8')
  await expect(p.locator('.guard-count span')).toHaveText('主力 8')
  await p.keyboard.press('z')
  await expect(card(p)).toBeFocused()
  await expect(card(p)).toContainText('现役 16 / 40')
  await expect(card(p).locator('.first-arrivals')).toContainText('开局 16 +0')
  await expect(card(p)).toContainText('尚未入伍 234')
  await expect(card(p)).toContainText('已解锁 24')
  await expect(card(p)).toContainText('主营扩军 ≤3 / 15秒')
  await expect(card(p).locator('.replacements')).toContainText('累计 +0')
  await expect(card(p)).toContainText('20 / 20')
  await expect(card(p)).toContainText('暂无补员空位')
  await p.keyboard.press('Escape')
  await expect(card(p)).toBeHidden()
  await p.close()
})

async function checkRoom(p: Page, width: number, height: number) {
  await p.setViewportSize({ width, height })
  await expect(p.locator('.room-side')).toBeInViewport({ ratio: 1 })
  await expect(p.locator('.go .btn')).toBeInViewport({ ratio: 1 })
  await expect(act(p, 'auto')).toBeInViewport({ ratio: 1 })
  if (width >= 740) await expect(p.locator('.loadout')).toBeInViewport({ ratio: 1 })
  expect(await p.locator('.lobby').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  const clipped = await p.locator('.room-side :is(button,summary)').evaluateAll((controls) =>
    controls
      .filter((el) => el.clientHeight < 40 || el.clientWidth < 40 || el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent),
  )
  expect(clipped, width + 'px').toEqual([])
  const labels = await p.locator('.armory-options .pick span').evaluateAll((spans) =>
    spans.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent),
  )
  expect(labels, width + 'px').toEqual([])
}

test.describe('Private camp rooms on small screens', () => {
  test.use({ hasTouch: true, isMobile: true })
  test('both seats can reach the launch controls and battle tips in either language', async ({ browser }) => {
    const { h, g } = await pair(browser, 40, true)
    await trial(h).tap()
    await expect(g.locator('.fixed-size strong')).toHaveText('扩军模式')
    for (const p of [h, g]) {
      const summary = p.locator('.battle-tips summary')
      const tips = p.locator('.relic-hint')
      for (const swap of [false, true]) {
        if (swap) await act(p, 'language').tap()
        const en = (p === h) !== swap
        await expect(summary).toContainText(en ? 'Scout the fog' : '迷雾')
        await checkRoom(p, 1152, 720)
        await checkRoom(p, 740, 480)
        await checkRoom(p, 768, 480)
        await act(p, 'appearance').press('Tab')
        await expect(summary).toBeFocused()
        await p.keyboard.press('Enter')
        await expect(tips).toBeVisible()
        await expect(tips).toContainText(en ? 'G sets the home guard' : 'G 分配守军')
        if (p === h && en) {
          await p.keyboard.press('End')
          await expect(act(p, 'start')).toBeInViewport({ ratio: 1 })
          await p.keyboard.press('Home')
          await expect(p.locator('.roomcode')).toBeInViewport({ ratio: 1 })
        }
        await p.keyboard.press('Space')
        await expect(tips).toBeHidden()
        await expect(p.locator('.go .btn')).toBeInViewport({ ratio: 1 })
        // On a phone the kit stacks below the first screen.
        await checkRoom(p, 320, 568)
        await shot(p, 'growth-phone-' + (p === h ? 'host-' : 'guest-') + (en ? 'en' : 'zh'))
        await summary.tap()
        await expect(tips).toBeVisible()
        await summary.tap()
        await expect(tips).toBeHidden()
        await act(p, 'auto').press('End')
        await expect(p.locator('[data-pick=specialty]')).toBeInViewport({ ratio: 1 })
      }
    }
    await Promise.all([h.close(), g.close()])
  })
})

test('both seats choose a civilization and track growth, losses and replacements through rejoin and rematch', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await trial(h).click()
  await expect(g.locator('.fixed-size strong')).toHaveText('扩军模式')
  await expect(h.locator('.growth-rule')).toContainText('16 at start → 250 base, up to 300 with training')
  await expect(g.locator('.growth-rule')).toContainText('开局 16 人 → 基础上限 250，有训练营可达 300 人')
  await expect(g.locator('.growth-rule')).toContainText('12 人出征 · 4 人留守 · 20 名预备兵')
  await expect(act(h, 'start')).toBeDisabled()
  await expect(g.locator('[data-pick=weapon]')).toBeEnabled()
  await both(h, g, 'room')
  await compact(h, g, 'room')
  await act(g, 'ready').press('Enter')
  await expect(g.locator('[data-pick=weapon]')).toBeDisabled()
  await observe(h)
  // Lose different numbers ten seconds into the first 15s batch. The 20s
  // replacement wave then coincides with the second free batch. Each side
  // stations a scout near the opposite camp to see its scoreboard through fog.
  await fixture(
    h,
    `
    battle.tick=1165*60
    b.creatures=[]
    battle.camps[1]=1760
    const lossTick = 1175*60
    while(battle.tick<lossTick) battle.advance()
    for(const i of [0,1]){
      b.teams[i].points=${MILESTONES[1]}
      for(const u of b.units(i).slice(0,2+i)){u.hp=0;battle.fallen(u)}
      Object.assign(b.units(i)[3],{merit:10,leaders:1,rescues:1,stands:1})
      const c=battle.heroes[i], enemy=battle.heroes[1-i]
      battle.army.command(c,'hold',battle.tick)
      const point={x:enemy.x,y:enemy.y+455}
      b.command(c,{dispatch:{...point,slot:1,op:'create',share:10}},0)
      const scout=b.units(i).find(u=>u.group===1)
      b.train(scout,'scout')
      Object.assign(scout,point)
    }
    b.wild.schedule('blood',30,0)
    battle.advance()

    // Stop at even ticks so both clients can inspect the same real snapshot.
    // Resizing or reloading may take longer than an arrival's 2.5s receipt.
    const advance = battle.advance.bind(battle)
    let until = lossTick + 60
    self.addEventListener('growth-through', e => { until = lossTick + e.detail*60 })
    battle.advance = (...args) => {
      if (battle.tick < until) advance(...args)
    }
  `,
    127,
  )
  await act(h, 'start').click()
  for (const p of [h, g]) await stage(p, 'game')
  const playThrough = (secondsAfterLoss: number) => signalFixture(h, 'growth-through', secondsAfterLoss)
  // Both players earn Era II in live play. Confirm different choices before
  // checking that the supply cards reflect each army's training.
  await Promise.all(
    [h, g].map(async (p) => {
      await expect(p.locator('#lineage')).toBeVisible()
      await expect(p.locator('#lineage-confirm')).toBeDisabled()
      await p.keyboard.press(p === h ? 'BracketRight' : 'BracketLeft')
      await expect(p.locator('[data-lineage][aria-pressed=true]')).toHaveAttribute(
        'data-lineage',
        p === h ? 'industry' : 'savage',
      )
      await p.keyboard.press('Enter')
    }),
  )
  await playThrough(4)
  await Promise.all(
    [h, g].map(async (p) => {
      await expect(p.locator('#lineage')).toBeHidden()
      await expect(p.locator('.global')).toContainText(p === h ? 'Horde 200' : '尸群 200')
    }),
  )
  await expect
    .poll(async () => (await state(h)).basin!.teams.map((t) => t.primary))
    .toEqual(['industry', 'savage'])
  await Promise.all([h.keyboard.press('z'), g.locator('.team.blue .supply').click()])
  for (const p of [h, g]) {
    await expect(card(p)).toBeVisible()
    await expect(card(p)).toBeFocused()
    await expect(card(p)).toContainText('14 / 80')
    await expect(card(p).locator('.first-arrivals')).toContainText('16 +0')
    await expect(card(p).locator('.replacements')).toContainText('+0')
    await expect(card(p)).toContainText(p === h ? 'Wave ≤6 / 20s' : '每波 ≤6 / 20秒')
    await expect(p.locator('.team .capacity')).toHaveText(['/80', '/80'])
    await expect(p.locator('.team .remaining')).toHaveText(['20', '20'])
    await expect(p.locator('.team .lost')).toHaveText(p === h ? ['Lost 2', 'Lost 3'] : ['阵亡 2', '阵亡 3'])
  }
  await expect(card(h)).toContainText('Next slot in')
  await expect(card(g)).toContainText('下个空位')
  await both(h, g, 'pending')
  await compact(h, g, 'pending')
  await h.keyboard.press('PageDown')
  await expect.poll(() => card(h).evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await h.keyboard.press('Escape')
  await expect(card(h)).toBeHidden()
  await g.keyboard.press('z')
  await expect(card(g)).toContainText('红方')
  await expect(card(g)).toContainText('阵亡 3')
  await g.keyboard.press('Escape')
  await expect(card(g)).toBeHidden()
  await playThrough(6)
  await Promise.all([
    expect(h.locator('.team.blue .eta')).toHaveText(/^New \+3 · Wave \d+s$/),
    expect(g.locator('.team.blue .eta')).toHaveText(/^扩军 \+3 · 补员 \d+秒$/),
  ])
  await both(h, g, 'home')
  // Rejoin during a pending warning, after base indices 16..18 have
  // arrived and before the first paid wave makes the binary tail grow.
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('.global')).toContainText('尸群 200')
  await expect(g.locator('.team .count')).toHaveText(['17', '16'])
  await expect(g.locator('.team .remaining')).toHaveText(['20', '20'])
  await expect(g.locator('.team .lost')).toHaveText(['阵亡 2', '阵亡 3'])
  const first = await state(h)
  expect(first.basin!.teams.map((t) => t.muster)).toMatchObject([
    { entered: 19, paid: 0, losses: 2 },
    { entered: 19, paid: 0, losses: 3 },
  ])
  await shot(g, 'growth-rejoin-zh')
  // Slots reopen after 18s. No reserves should be spent until the 20s wave.
  await playThrough(19)
  await expect
    .poll(async () => {
      const f = await state(h)
      return { eligible: f.basin!.teams.map((t) => t.muster!.eligible), reserves: f.reserves }
    })
    .toEqual({ eligible: [2, 3], reserves: [20, 20] })
  await playThrough(21)
  await Promise.all([
    expect(h.locator('.team .eta')).toHaveText(['New +3 · Wave +2', 'New +3 · Wave +3']),
    expect(g.locator('.team .eta')).toHaveText(['扩军 +3 · 补员 +2', '扩军 +3 · 补员 +3']),
  ])
  await both(h, g, 'combined')
  const combined = await state(h)
  expect(combined.count).toEqual([22, 22])
  expect(combined.reserves).toEqual([18, 17])
  for (const team of combined.basin!.teams) {
    expect(team.muster!.at).toBe(team.supply.at)
    expect(team.muster!.at - team.muster!.opened).toBe(30 * 60)
  }
  for (const p of [h, g]) {
    await p.keyboard.press('z')
    await expect(card(p)).toBeFocused()
    await expect(card(p)).toContainText('22 / 80')
    await expect(card(p).locator('.composition')).toContainText(p === h ? 'Knight' : '兽人')
    await expect(card(p)).toContainText(p === h ? '+0.8/min' : '+0.8/分')
    await expect(card(p)).toContainText(p === h ? 'Next recruit in' : '下名新兵')
    await expect(card(p)).toContainText(p === h ? '18 / 20' : '17 / 20')
    await expect(card(p).locator('.first-arrivals')).toContainText('16 +6')
    await expect(card(p).locator('.replacements')).toContainText(p === h ? '+2' : '+3')
  }
  await both(h, g, 'supply')
  await Promise.all(
    [h, g].map(async (p) => {
      await p.keyboard.press('End')
      await expect(card(p).locator('.composition')).toBeInViewport({ ratio: 1 })
    }),
  )
  const recap = async (p: Page) => {
    await stage(p, 'end')
    const rows = p.locator('.growth-recap tbody tr')
    await expect(rows).toHaveCount(2)
    await expect(rows.locator('th')).toHaveText(p === h ? ['You', 'Enemy'] : ['我方', '敌方'])
    const blue = ['16', '+6', '+2', '−2', '22']
    const red = ['16', '+6', '+3', '−3', '22']
    await expect(rows.locator('td')).toHaveText(p === h ? [...blue, ...red] : [...red, ...blue])
    await expect(act(p, 'again')).toBeInViewport()
  }
  await playThrough(25)
  await Promise.all([recap(h), recap(g)])
  await both(h, g, 'recap')
  await g.reload()
  await recap(g)
  await act(g, 'again').click()
  await act(h, 'again').click()
  for (const p of [h, g]) await stage(p, 'game')
  await expect.poll(async () => (await state(h)).round).toBe(2)
  const fresh = await state(h)
  expect(fresh.growth).toBe(true)
  expect(fresh.count).toEqual([16, 16])
  expect(fresh.reserves).toEqual([20, 20])
  expect(fresh.wave).toEqual([0, 0])
  expect(fresh.basin!.teams.map((t) => t.primary)).toEqual([null, null])
  for (const p of [h, g]) {
    const home = p.locator(p === h ? '.team.blue' : '.team.red')
    await expect(home.locator('.supply')).toBeVisible()
    await expect(p.locator('#field-intel')).toBeVisible()
    await expect(p.locator(p === h ? '.team.red .supply' : '.team.blue .supply')).toBeHidden()
    await expect(home.locator('.count')).toHaveText('16')
    await expect(home.locator('.remaining')).toHaveText('20')
    await expect(home.locator('.lost')).toHaveText(p === h ? 'Lost 0' : '阵亡 0')
    await expect(card(p)).toBeHidden()
  }
  await Promise.all([h.close(), g.close()])
})
