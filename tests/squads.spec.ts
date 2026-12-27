import { test, expect } from '@playwright/test'
import { fight, fixture, observe, pair, shot, stage, state } from './players'
import { FIELD } from '../src/game/model'

test('trackpad and keyboard command all three squads independently, including rejoin', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   b.sites[1].owner=1
   b.sites[0].owner=0
   b.land.add(0,0,'barracks',{x:811,y:892},true)
   for(const s of [0,1]){
     for(const u of b.units(s).slice(0,12))b.train(u,'archer')
     for(const u of b.units(s).slice(12,19))b.train(u,'cavalry')
   }
 `,
  )
  await fight(h, g)
  const plan = g.locator('#tactical')
  const squads = async () => (await state(h)).basin!.teams[1].squads
  await g.keyboard.press('t')
  await expect(plan).toBeVisible()
  await g.keyboard.press('ArrowRight')
  await g.keyboard.press('Minus')
  await expect(plan).toContainText('10 人')
  await g.keyboard.press('Escape')
  await expect(plan).toBeHidden()
  await g.keyboard.down('t')
  await g.mouse.move(855, 309)
  await g.waitForTimeout(320)
  await g.evaluate(() => window.dispatchEvent(new Event('blur')))
  await g.keyboard.up('t')
  await expect(plan).toBeHidden()
  expect((await squads()).some(Boolean)).toBe(false)
  const start = (await state(h)).heroes[1].x
  await g.keyboard.down('t')
  await g.mouse.move(828, 245)
  await g.mouse.wheel(0, -144)
  await expect(plan).toContainText('30 人')
  await g.keyboard.down('a')
  await g.keyboard.press('Space')
  await g.keyboard.press('j')
  await expect.poll(async () => (await state(h)).heroes[1].x).toBeLessThan(start - 75)
  await g.keyboard.up('a')
  await expect(g.locator('[data-act=auto]')).toHaveAttribute('aria-pressed', 'true')
  // Exercise a hold (>230 ms), even when the optional screenshot is disabled.
  await g.waitForTimeout(270)
  await shot(g, 'v1-party-aim-zh')
  await g.keyboard.up('t')
  await expect(plan).toBeHidden()
  await expect.poll(async () => (await squads())[0]?.start).toBe(30)
  await h.keyboard.press('t')
  await h.keyboard.press('ArrowRight')
  await expect(h.locator('#tactical')).toContainText('15 troops')
  await shot(h, 'v1-party-aim-en')
  await h.keyboard.press('t')
  const map = g.locator('.mini canvas')
  const box = (await map.boundingBox())!
  const click = (x: number, y: number) =>
    g.mouse.click(box.x + (box.width * x) / FIELD.width, box.y + (box.height * y) / FIELD.height)
  await click(811, 892)
  await expect.poll(async () => (await squads())[1]?.mission).toBe('raid')
  await click(1660, 1550)
  await g.locator('#office [data-office=squad]').click()
  await g.keyboard.press('Escape')
  await expect.poll(async () => (await squads())[2]?.site).toBe(3)
  await g.keyboard.press('2')
  await g.keyboard.press('1')
  await expect.poll(async () => (await state(h)).heroes[1].order).toBe('follow')
  await expect(g.locator('#groups button:visible')).toHaveCount(3)
  const q = (await squads())[2]!
  await g.keyboard.press('t')
  await g.keyboard.press('3')
  await g.keyboard.press('b')
  await expect(plan).toContainText('增援')
  await g.keyboard.press('t')
  await expect.poll(async () => (await squads())[2]!.left).toBeGreaterThan(q.left)
  await shot(g, 'v1-three-zh')
  await g.keyboard.press('t')
  await expect(plan).toBeVisible()
  await g.reload()
  await stage(g, 'game')
  await expect(plan).toBeHidden()
  await expect(g.locator('#groups button:visible')).toHaveCount(3)
  await g.keyboard.press('t')
  await g.keyboard.press('2')
  await g.keyboard.press('c')
  await expect(plan).toContainText('召回')
  await g.keyboard.press('t')
  await expect.poll(async () => (await squads())[1]?.mission ?? 'return').toBe('return')
  await g.keyboard.press('1', { delay: 620 })
  await expect(g.locator('#groups button:visible')).toHaveCount(0)
  expect((await squads()).every((q) => !q)).toBe(true)
  await Promise.all([h.close(), g.close()])
})

test('a short-handed capture warns, F never sends it and long 1 cancels on blur', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  for(const u of b.units(0).slice(0,80))b.train(u,'archer')
  Object.assign(h,{x:767,y:780})
 `,
  )
  await fight(h, g)
  await h.keyboard.press('4')
  await expect(h.locator('[data-act=pin]')).toHaveAttribute('aria-pressed', 'true')
  await h.mouse.move(714, 360)
  await h.keyboard.press('t')
  const card = h.locator('#tactical')
  await expect(card).toContainText('Need ground troops 3/6')
  await shot(h, 'v1-short-party')
  await h.keyboard.down('f')
  await expect(card).toBeHidden()
  await h.keyboard.press('Escape')
  await h.keyboard.up('f')
  expect((await state(h)).basin!.teams[0].squads.every((x) => !x)).toBe(true)
  await h.keyboard.press('t')
  await h.keyboard.press('t')
  await expect(h.locator('[data-squad="1"]')).toContainText('3/3')
  await h.keyboard.down('1')
  await h.evaluate(() => window.dispatchEvent(new Event('blur')))
  await h.waitForTimeout(600)
  await h.keyboard.up('1')
  await expect(h.locator('[data-squad="1"]')).toContainText('3/3')
  await expect(h.locator('[data-squad="1"]')).toContainText('Need troops', { timeout: 12500 })
  await Promise.all([h.close(), g.close()])
})
