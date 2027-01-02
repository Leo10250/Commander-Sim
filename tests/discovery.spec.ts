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
    battle.army.command(h,'hold',battle.tick)
    battle.army.command(g,'hold',battle.tick)
    // Blue has scouted the red camp and withdrawn beyond its home guard.
    // Both commanders still see the kill. Keep their armies at their posts.
    h.x=g.x;h.y=g.y-340
    b.survey[0].refresh(b,0)
    h.y=g.y-540
    b.wild.schedule('boss',0)
    battle.advance()
    battle.advance()
    const mob=b.creatures.find(m=>m.kind==='overlord')
    mob.x=g.x;mob.y=g.y-170
    b.wild.damage(mob,mob.hp*.37,0)
    b.wild.damage(mob,10000,1)
 `,
    2, // The boss drops the device without an unrelated relic choice.
  )
  await fight(h, g)
  // The lobby's Start button can leave the pointer over a skill tooltip.
  await h.mouse.move(500, 350)
  const hostCard = h.locator('#find-card')
  const guestCard = g.locator('#find-card')
  const drops = (await state(h)).basin!.loot
  expect(drops).toHaveLength(1)
  expect(drops[0]).toMatchObject({ owner: -1, offer: { kind: 'earthbreak', eligible: 3 } })
  await expect(h.locator('#find-button')).toBeVisible()
  await expect(h.locator('#find-button')).toContainText('quake')
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(12)
  await h.keyboard.press('v')
  await g.locator('#find-button').click()
  await expect(hostCard).toBeVisible()
  await expect(hostCard).toContainText('Next E')
  await expect(guestCard).toBeVisible()
  await expect(guestCard).toContainText('霸主震地')
  await expect(guestCard).toContainText('到场按 F')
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
  await expect(hostCard).toBeHidden()
  await expect(guestCard).toBeHidden()
  await expect.poll(async () => (await state(h)).basin!.loot[0]?.worker).toBeGreaterThanOrEqual(0)
  const loot = (await state(h)).basin!.loot[0]
  expect(loot.id).toBe(drops[0].id)
  expect(loot.owner).toBe(1)
  expect(loot.offer?.studying).toBe(true)
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('#project')).toBeVisible()
  await expect(g.locator('#project')).toContainText('霸主震地')
  const now = (await state(h)).basin!.loot[0]
  expect(now.id).toBe(loot.id)
  expect(now.worker).toBe(loot.worker)
  expect(now.offer?.studying).toBe(true)
  await shot(g, 'discovery-worker-zh')
  await expect(g.locator('#advantage')).toBeVisible()
  await expect(g.locator('#advantage')).toContainText('霸主震地')
  await expect.poll(async () => (await state(h)).basin!.teams[1].research.loaded).toBe('earthbreak')
  await expect(h.locator('#opponent')).toContainText('quake')
  await expect(h.locator('#opponent')).toBeVisible()
  expect((await state(h)).basin!.loot.length).toBe(0)
  const rush = g.locator('[data-skill=rush]')
  await expect(rush).toHaveAttribute('data-state', 'loaded')
  await rush.hover()
  await expect(g.locator('#skill-info')).toContainText('霸主震地')
  await shot(g, 'discovery-ready-zh')
  // Rush moves the guest on impact. Count quakes on that frame so a
  // rejected command cannot pass the second, unenhanced cast.
  const cast = async () => {
    const { x, y } = (await state(h)).heroes[1]
    await g.keyboard.press('e')
    const impact = await h.waitForFunction(({ x, y }) => {
      const f = window.observedBattle
      const guest = f.heroes[1]
      if (guest.rush && Math.hypot(guest.x - x, guest.y - y) > 60)
        return f.basin!.zones.filter((v) => v.kind === 'slam' && v.owner === 1)
    }, { x, y })
    return impact.jsonValue()
  }
  expect(await cast()).toHaveLength(1)
  await shot(g, 'discovery-impact-zh')
  const result = (await state(h)).basin!.teams
  expect(result[1].research.loaded).toBeNull()
  expect(result[1].asset).toBeNull()
  expect(result[1].primary).toBeNull()
  expect(result[0].research.last).toBeNull()
  await expect(rush).toHaveAttribute('data-state', 'ready')
  await expect(rush).toHaveAccessibleName(/突进/)
  expect(await cast()).toHaveLength(0)
  await Promise.all([h.close(), g.close()])
})
