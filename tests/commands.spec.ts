import { test, expect } from '@playwright/test'
import { MID } from '../src/game/model'
import { fieldClash, fieldClashSeed } from './practiceStart'
import { newPlayer, act, setSize, pair, observe, state, fight, fixture, shot } from './players'

test('live orders and personal casualty and production signals on both clients', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   for (const s of [0,1]){
    b.teams[s].horn=100
    const yard=b.buildings.find(p=>p.owner===s&&p.kind==='yard')
    b.land.hit(yard,105,1-s)
    for (const u of b.units(s).slice(0,21+s))b.fight.hurt(u,999,battle.heroes[1-s])
   }
 `,
  )
  await fight(h, g)
  await expect(h.locator('#news')).toContainText('21 in 15s')
  await expect(g.locator('#news')).toContainText('15 秒损失 22 人')
  await expect(h.locator('#threatened')).toContainText('Defend')
  await expect(g.locator('#threatened')).toContainText('速援')
  await shot(h, 'v1-casualties-en')
  await shot(g, 'v1-casualties-zh')
  await h.keyboard.press('2')
  await g.keyboard.press('3')
  await expect.poll(async () => (await state(h)).heroes.map((x) => x.order)).toEqual(['hold', 'charge'])
  await shot(g, 'v1-charge')
  await h.keyboard.press('r')
  await expect(h.locator('#advantage')).toContainText('Attack interval')
  await shot(h, 'v1-flag-horn')
  await g.keyboard.press('1')
  await h.keyboard.down('d')
  await h.waitForTimeout(930)
  await h.keyboard.up('d')
  const f = await state(h)
  expect(f.heroes[0].x - f.heroes[0].post!.x).toBeGreaterThan(87)
  expect(f.heroes[1].order).toBe('follow')
  await expect(h.locator('#news')).not.toContainText('21 in 15s', { timeout: 6000 })
  await Promise.all([h.close(), g.close()])
})

test('practice commander returns from a real withdrawal, heals and hits the line again', async ({
  browser,
}) => {
  test.setTimeout(85000)
  const p = await newPlayer(browser, true)
  await observe(p)
  await fixture(p, `(${fieldClash.toString()})(battle)`, fieldClashSeed)
  await act(p, 'solo').click()
  await setSize(p, 40)
  await act(p, 'start').click()
  await expect(p.locator('.timer')).toHaveText(/^19:/)
  const opponent = async () => (await state(p)).heroes[1]
  await expect.poll(async () => (await opponent()).order, { timeout: 4900 }).toBe('follow')
  await shot(p, 'v1-retreat-zh')
  await expect.poll(async () => (await opponent()).order, { timeout: 18000 }).toBe('hold')
  const rest = await opponent()
  expect(rest.x).toBeGreaterThan(1700)
  expect(rest.back).toBe(0)
  await expect.poll(async () => (await opponent()).hp, { timeout: 12500 }).toBeGreaterThan(rest.hp + 75)
  await shot(p, 'v1-recover-zh')
  await expect.poll(async () => (await opponent()).order, { timeout: 23000 }).toBe('charge')
  await expect.poll(async () => (await opponent()).x, { timeout: 20000 }).toBeLessThan(1290)
  const unit = await opponent()
  expect(unit.back).toBe(0)
  await p.keyboard.press('r')
  await p.locator('#hud [data-act=auto]').click()
  await expect.poll(async () => (await state(p)).count[0], { timeout: 7500 }).toBeLessThan(29)
  await shot(p, 'v1-counter-zh')
  await p.close()
})

test('50% support at the riverbank stays in the Hold ring and advances on an explicit crossing order', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  // This seed has opposite camps and a clear approach to the central bridge.
  // Leave home guards at camp so their return march cannot trigger a wild encounter.
  await fixture(
    h,
    `
   b.creatures=[]
   for (const s of [0,1]){
     const u=battle.heroes[s],toward=s?-1:1
     Object.assign(u,{x:b.sites[2].x-toward*75,y:${MID.y}-toward*330})
     for (const x of b.units(s))if(x.hp){
       if(!x.guard)Object.assign(x,{x:u.x-toward*(20+x.slot%13*17),y:u.y-95+Math.floor(x.slot/13)*16})
       if(x.slot<50)b.train(x,'archer')
     }
   }
 `,
    66,
  )
  await fight(h, g)
  await Promise.all([h.keyboard.press('2'), g.keyboard.press('2')])
  await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['hold', 'hold'])
  await h.waitForTimeout(5300)
  await shot(h, 'v1-west-bank')
  await shot(g, 'v1-east-bank')
  await expect(h.locator('.order-status')).toContainText('20%')
  await expect(g.locator('.order-status')).toContainText('20%')
  await expect(g.locator('#news')).toBeHidden()
  const both = await state(h)
  expect(both.count).toEqual([100, 100])
  await Promise.all([h.keyboard.press('3'), g.keyboard.press('3')])
  await expect.poll(async () => (await state(h)).heroes.map((v) => v.order)).toEqual(['charge', 'charge'])
  await expect.poll(async () => (await state(h)).count[0], { timeout: 18000 }).toBeLessThan(100)
  await shot(h, 'v1-bridge-push')
  await Promise.all([h.close(), g.close()])
})
