import { test, expect, type Page } from '@playwright/test'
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
  await fixture(
    h,
    `
    battle.tick=58*60
    blue.points=red.points=98
    b.creatures=[]
    b.wild.schedule('blood',9)
 `,
  )
  await fight(h, g)
  await expect(h.locator('#advance')).toContainText('Settlement')
  await expect(g.locator('#advance')).toContainText('新时代')
  await expect(g.locator('#stage')).toContainText('世界 2')
  await expect(h.locator('.global')).toContainText('Incoming')
  await Promise.all([shot(h, 'signal-era-en'), shot(g, 'signal-era-zh')])
  for (const p of [h, g]) await validateHud(p, live)
  await expect(h.locator('#advance')).toContainText('World 2', { timeout: 6000 })
  await expect(g.locator('#advance')).toContainText('正午')
  await Promise.all([shot(h, 'signal-world-en'), shot(g, 'signal-world-zh')])
  await expect.poll(async () => (await state(h)).basin!.event?.active, { timeout: 6500 }).toBe(true)
  await expect(g.locator('#advance')).toContainText('血月')
  await shot(g, 'signal-active-zh')
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('#advance')).toBeHidden()
  await expect(g.locator('.global')).toContainText('血月')
  await expect(g.locator('#stage')).toContainText('世界 2')
  await Promise.all([h.close(), g.close()])
})
