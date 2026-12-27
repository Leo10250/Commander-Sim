import { test, expect } from '@playwright/test'
import { pair, observe, fixture, fight, state, stage, shot } from './players'
test('a real shared boss drops one item, the guest studies it across reconnect and casts only one quake', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
    b.creatures=[]
    b.wild.schedule('boss',0)
    battle.advance()
    battle.advance()
    const mob=b.creatures.find(m=>m.kind==='overlord')
    mob.x=g.x+75;mob.y=g.y
    b.wild.damage(mob,mob.hp*.37,0)
    b.wild.damage(mob,10000,1)
    battle.army.command(h,'hold',battle.tick)
    battle.army.command(g,'hold',battle.tick)
 `,
  )
  await fight(h, g)
  const a = h.locator('#find-card'),
    b = g.locator('#find-card')
  await expect(h.locator('#find-button')).toContainText('quake')
  await h.keyboard.press('v')
  await g.locator('#find-button').click()
  await expect(a).toContainText('Next E')
  await expect(b).toContainText('霸主震地')
  await expect(b).toContainText('到场按 F')
  const x = (await state(h)).heroes[1].x
  await g.keyboard.down('a')
  try {
    await g.keyboard.press('Space')
    await expect.poll(async () => (await state(h)).heroes[1].x).toBeLessThan(x - 60)
  } finally {
    await g.keyboard.up('a')
  }
  await Promise.all([shot(h, 'discovery-en'), shot(g, 'discovery-zh')])
  await g.keyboard.press('Enter')
  await expect(a).toBeHidden()
  await expect(b).toBeHidden()
  await expect.poll(async () => (await state(h)).basin!.loot[0]?.worker).toBeGreaterThanOrEqual(0)
  const loot = (await state(h)).basin!.loot[0]
  expect(loot.owner).toBe(1)
  expect(loot.offer?.studying).toBe(true)
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('#project')).toContainText('霸主震地')
  const now = (await state(h)).basin!.loot[0]
  expect(now.id).toBe(loot.id)
  expect(now.worker).toBe(loot.worker)
  await shot(g, 'discovery-worker-zh')
  await expect(g.locator('#advantage')).toContainText('霸主震地')
  await expect.poll(async () => (await state(h)).basin!.teams[1].research.loaded).toBe('earthbreak')
  await expect(h.locator('#opponent')).toContainText('quake')
  await expect(h.locator('#opponent')).toBeVisible()
  expect((await state(h)).basin!.loot.length).toBe(0)
  await g.locator('[data-skill=rush]').hover()
  await expect(g.locator('#skill-info')).toContainText('霸主震地')
  await shot(g, 'discovery-ready-zh')
  await g.keyboard.press('e')
  await expect
    .poll(async () => (await state(h)).basin!.zones.filter((v) => v.kind === 'slam' && v.owner === 1).length)
    .toBe(1)
  await shot(g, 'discovery-impact-zh')
  const result = (await state(h)).basin!.teams
  expect(result[1].research.loaded).toBeNull()
  expect(result[1].asset).toBeNull()
  expect(result[1].primary).toBeNull()
  expect(result[0].research.last).toBeNull()
  await Promise.all([h.close(), g.close()])
})
