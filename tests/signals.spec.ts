import { test, expect, type Page } from '@playwright/test'
import { MILESTONES } from '../src/game/content'
import { pair, fixture, fight, shot, stage, observe, state } from './players'
async function validateHud(p: Page, ids: string[]) {
  const issues = await p.evaluate((ids) => {
    const issue: string[] = []
    const el = ids
      .map((s) => ({ s, v: document.querySelector<HTMLElement>(s) }))
      .filter(
        ({ v }) => !!v && v.getBoundingClientRect().height > 0 && getComputedStyle(v).visibility !== 'hidden',
      )
      .map(({ s, v }) => ({ s, r: v!.getBoundingClientRect(), ow: v!.scrollWidth - v!.clientWidth }))
    for (const [i, { s, r, ow }] of el.entries()) {
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || ow > 3)
        issue.push(s + ' overflow ' + ow)
      if (
        r.top < innerHeight * 0.55 &&
        r.bottom > innerHeight * 0.46 &&
        r.left < innerWidth * 0.54 &&
        r.right > innerWidth * 0.46
      )
        issue.push(s + ' covers fighter')
      for (const { s: n, r: a } of el.slice(i + 1)) {
        if (
          Math.min(a.right, r.right) > Math.max(r.left, a.left) + 3 &&
          Math.min(a.bottom, r.bottom) > Math.max(a.top, r.top) + 3
        )
          issue.push(s + ' overlaps ' + n)
      }
    }
    return issue
  }, ids)
  expect(issues).toEqual([])
}
const live = [
  '.era-panel',
  '#build-launch',
  '#lineage-toggle',
  '#office',
  '.world-time',
  '.scoreboard',
  '.global',
  '#advance',
  '#warning',
  '#news',
  '.fighter',
  '.orders',
  '.mini',
  '#tactical',
  '#choices',
  '.context',
  '.lesson',
  '#groups',
  '#survey',
]
test('two clocks turn together at sixty seconds, no cue covers the hero or repeats after reconnect', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  // The next passive point lands at the same tick as midday.
  await fixture(
    h,
    `
    battle.tick=58*60
    blue.points=red.points=${MILESTONES[1] - 1}
    b.creatures=[]
    b.wild.schedule('blood',9)
 `,
  )
  await fight(h, g)
  const both = (check: (p: Page) => Promise<void>) => Promise.all([check(h), check(g)])
  await both(async (p) => {
    await p.locator('#lineage [data-civ=later]').click()
    await expect(p.locator('#lineage')).toBeHidden()
    await expect(p.locator('#advance[data-kind=era]:visible b')).toHaveText(
      p === h ? 'New era · II · Settlement' : '进入新时代 · II · 聚落',
    )
    await expect(p.locator('#stage:visible')).toHaveText(p === h ? 'World 2 · Midday' : '世界 2 · 正午')
    await expect(p.locator('.global:visible')).toContainText(p === h ? 'Incoming' : '预警')
    await validateHud(p, live)
  })
  expect((await state(h)).basin!.teams.map((t) => t.advanceAt)).toEqual([60 * 60, 60 * 60])
  await Promise.all([shot(h, 'signal-era-en'), shot(g, 'signal-era-zh')])

  await both(async (p) => {
    await expect(p.locator('#advance[data-kind=world]:visible b')).toHaveText(
      p === h ? 'World 2 · Midday' : '世界阶段 2 · 正午',
      { timeout: 6000 },
    )
    await validateHud(p, live)
  })
  await Promise.all([shot(h, 'signal-world-en'), shot(g, 'signal-world-zh')])

  await expect.poll(async () => (await state(h)).basin!.event?.active, { timeout: 6500 }).toBe(true)
  expect((await state(h)).basin!.event?.startedAt).toBe((58 + 9) * 60)
  await both(async (p) => {
    await expect(p.locator('#advance[data-kind=event]:visible b')).toHaveText(
      p === h ? 'Underway · Blood Moon' : '事件爆发 · 血月',
    )
    await validateHud(p, live)
  })
  await shot(g, 'signal-active-zh')
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('.global:visible')).toContainText('血月')
  await expect(g.locator('#stage:visible')).toHaveText('世界 2 · 正午')
  // A replayed cue keeps its title even after it fades out.
  expect(await g.locator('#advance b').textContent()).toBe('')
  await expect(g.locator('#advance')).toBeHidden()
  await Promise.all([h.close(), g.close()])
})
