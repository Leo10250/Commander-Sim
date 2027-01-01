import { test, expect } from '@playwright/test'
import { fight, fixture, observe, pair, shot, stage, state } from './players'
import { FIELD, type Vec } from '../src/game/model'

// Ashwick is west of the river, on the road to the ferry.
const seed = 44

test('trackpad and keyboard command all three squads independently, including rejoin', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   b.sites[1].owner=1
   const [village,,,ferry] = b.sites
   village.owner=0
   b.land.add(0,0,'barracks',{x:village.x-94,y:village.y+112},true)
   for(const s of [0,1]){
     const field=b.units(s).filter(u=>u.hp&&!u.guard)
     for(const u of field.slice(0,12))b.train(u,'archer')
     for(const u of field.slice(12,19))b.train(u,'cavalry')
   }
   // The column watches the ferry while its captain scouts the enemy barracks.
   Object.assign(g,{x:ferry.x-270,y:ferry.y})
   for(const [i,u] of b.units(1).filter(u=>u.hp&&!u.guard).entries()){
     u.x=g.x+(i%9-4)*15
     u.y=g.y+(Math.floor(i/9)-4)*15
   }
   battle.army.command(g,'hold',battle.tick)
   Object.assign(g,{x:village.x+180,y:village.y+275})
 `,
    seed,
  )
  await fight(h, g)
  const plan = g.locator('#tactical')
  const squads = async () => (await state(h)).basin!.teams[1].squads
  await g.keyboard.press('t')
  await expect(plan).toBeVisible()
  await g.keyboard.press('ArrowRight')
  await g.keyboard.press('Minus')
  // The default home guard leaves 75 mobile soldiers for each captain.
  await expect(g.locator('.guard-count span')).toHaveText('在外 75')
  await expect(plan.locator('.tactic-size b')).toHaveText('8 人 · 10%')
  await g.keyboard.press('Escape')
  await expect(plan).toBeHidden()
  await g.keyboard.down('t')
  await expect(plan).toBeVisible()
  await g.mouse.move(120, 120)
  await expect(plan.locator('header')).toContainText('侦察')
  await expect(plan.locator('[data-tactic=confirm]')).toContainText('松开 T')
  await g.evaluate(() => window.dispatchEvent(new Event('blur')))
  await g.keyboard.up('t')
  await expect(plan).toBeHidden()
  expect((await squads()).some(Boolean)).toBe(false)
  const start = (await state(h)).heroes[1].x
  await g.keyboard.down('t')
  await g.mouse.move(575, 250)
  await g.mouse.wheel(0, -144)
  await expect(plan.locator('.tactic-size b')).toHaveText('23 人 · 30%')
  await g.keyboard.down('a')
  await g.keyboard.press('Space')
  await g.keyboard.press('j')
  await expect.poll(async () => (await state(h)).heroes[1].x).toBeLessThan(start - 75)
  await g.keyboard.up('a')
  await expect(g.locator('[data-act=auto]')).toHaveAttribute('aria-pressed', 'true')
  await expect(plan.locator('[data-tactic=confirm]')).toContainText('松开 T')
  await shot(g, 'v1-party-aim-zh')
  await g.keyboard.up('t')
  await expect(plan).toBeHidden()
  await expect.poll(async () => (await squads())[0]?.start).toBe(23)
  await h.keyboard.press('t')
  await h.keyboard.press('ArrowRight')
  await expect(h.locator('#tactical .tactic-size b')).toHaveText('11 troops · 15%')
  await shot(h, 'v1-party-aim-en')
  await h.keyboard.press('t')
  await expect.poll(async () => (await state(h)).basin!.teams[0].squads[0]?.start).toBe(11)
  const map = g.locator('.mini canvas')
  const click = async ({ x, y }: Vec) => {
    const box = (await map.boundingBox())!
    await g.mouse.click(
      Math.round(box.x + (box.width * x) / FIELD.width),
      Math.round(box.y + (box.height * y) / FIELD.height),
    )
  }
  const { buildings, sites } = (await state(h)).basin!
  await click(buildings.find((p) => p.site === 0 && p.kind === 'barracks')!)
  await expect.poll(async () => (await squads())[1]?.mission).toBe('raid')
  await click(sites[3])
  await g.locator('#office [data-office=squad]').click()
  await g.keyboard.press('Escape')
  await expect.poll(async () => (await squads())[2]).toMatchObject({ site: 3, mission: 'capture' })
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
  await expect.poll(async () => (await squads())[1]?.mission).toBe('return')
  // Simulate a blocked renderer. Both edges arrive in one task, so no
  // long-press timer can run between them. Keep the real event timestamps.
  await g.evaluate(async () => {
    const down = new KeyboardEvent('keydown', { code: 'Digit1' })
    await new Promise((resolve) => setTimeout(resolve, 620))
    window.dispatchEvent(down)
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit1' }))
  })
  await expect(g.locator('#groups button:visible')).toHaveCount(0)
  expect((await squads()).every((q) => !q)).toBe(true)
  expect((await state(h)).basin!.teams[0].squads[0]?.start).toBe(11)
  await Promise.all([h.close(), g.close()])
})

test('a short-handed capture warns, F never sends it and long 1 cancels on blur', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  const village=b.sites[0]
  Object.assign(h,{x:village.x-250,y:village.y})
  // Pin 55 of 75 field troops. The 15% detachment then has three ground troops.
  const field=b.units(0).filter(u=>u.hp&&!u.guard)
  for(const [i,u] of field.entries()){
    if(i<55)b.train(u,'archer')
    u.x=h.x-140+(i%5)*15
    u.y=h.y-105+Math.floor(i/5)*15
  }
 `,
    seed,
  )
  await fight(h, g)
  await h.keyboard.press('4')
  await expect(h.locator('[data-act=pin]')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await state(h)).basin!.teams[0].pinned).toBe(55)
  await h.mouse.move(800, 360)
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
  // Blur immediately after keydown, even when Playwright round trips are slow.
  await h.evaluate(() => {
    window.addEventListener('keydown', () => window.dispatchEvent(new Event('blur')), { once: true })
  })
  await h.keyboard.down('1')
  await h.waitForTimeout(600)
  await h.keyboard.up('1')
  await expect(h.locator('[data-squad="1"]')).toContainText('3/3')
  await expect(h.locator('[data-squad="1"]')).toContainText('Need troops', { timeout: 12500 })
  expect((await state(h)).basin!.teams[0].squads[0]).toMatchObject({ site: 0, mission: 'capture', state: 'short' })
  await Promise.all([h.close(), g.close()])
})
