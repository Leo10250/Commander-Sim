import { test, expect } from '@playwright/test'
import { pair, fight, shot, fixture, observe, state } from './players'

test('both players preview and raise a full village enclosure and cross their gates', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   for(const s of [0,1]){
     const pos=b.sites[s]
     pos.owner=s
     Object.assign(battle.heroes[s],{x:s?2225:1095,y:809})
     for(const u of b.units(s).slice(0,6))Object.assign(u,{x:pos.x,y:pos.y+u.slot*18})
   }
 `,
  )
  await fight(h, g)
  for (const p of [h, g]) await expect(p.locator('#defense-map')).toBeVisible()
  await shot(h, 'v1-gate-plan-en')
  await shot(g, 'v1-gate-plan-zh')
  for (const p of [h, g]) await p.keyboard.press('g')
  const segments = async () => (await state(h)).basin!.buildings.filter((q) => q.span !== undefined)
  await expect.poll(async () => (await segments()).length).toBe(2)
  await shot(g, 'v1-gate-site-zh')
  await expect
    .poll(async () => (await segments()).filter((v) => v.progress === 1).length, { timeout: 28000 })
    .toBe(22)
  await shot(h, 'v1-gate-ring-en')
  await shot(g, 'v1-gate-ring-zh')
  await h.keyboard.down('a')
  await g.keyboard.down('d')
  await expect
    .poll(async () => (await state(h)).heroes.every((v, s) => (s ? v.x > 2265 : v.x < 1055)))
    .toBe(true)
  await Promise.all([h.close(), g.close()])
})
test('hostile guest dash stops, a direct weapon opens a gap and the owner rebuilds', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  for(const s of [0,1]){
    battle.army.reserves[s]=0
    for(const u of b.units(s))u.hp=0
  }
  b.sites[0].owner=0
  const door=b.land.add(0,0,'gate',{x:1095,y:809},true)
  door.hp=68
  Object.assign(b.units(0)[0],{hp:42,x:905,y:780})
  Object.assign(h,{x:948,y:809})
  Object.assign(g,{x:1195,y:809})
 `,
  )
  await fight(h, g)
  const gate = async () => (await state(h)).basin!.buildings.find((q) => q.span === 0)!
  await g.keyboard.press('f')
  expect((await gate()).hp).toBe(68)
  await g.keyboard.down('a')
  await g.keyboard.press('Space')
  await g.waitForTimeout(450)
  await g.keyboard.up('a')
  const actor = (await state(h)).heroes[1]
  expect(actor.x).toBeGreaterThan(1095)
  expect(actor.x).toBeLessThan(1130)
  await shot(g, 'v1-gate-blocked-zh')
  await g.mouse.move(449, 400)
  for (let i = 0; i < 4 && (await gate()).hp > 0; i++) {
    await g.mouse.click(449, 400)
    await g.waitForTimeout(560)
  }
  expect((await gate()).hp).toBe(0)
  await g.keyboard.down('a')
  await expect.poll(async () => (await state(h)).heroes[1].x).toBeLessThan(1080)
  await g.keyboard.up('a')
  await shot(g, 'v1-breach-zh')
  await g.keyboard.down('d')
  await g.waitForTimeout(1700)
  await g.keyboard.up('d')
  await h.keyboard.down('d')
  await h.waitForFunction(() => window.observedBattle.heroes[0].x >= 1076)
  await h.keyboard.up('d')
  await expect.poll(async () => (await state(h)).basin!.teams[0].focus?.action).toBe('mend')
  await shot(h, 'v1-mend-en')
  await h.keyboard.press('g')
  await expect.poll(async () => (await gate()).hp, { timeout: 24000 }).toBe((await gate()).max)
  await shot(h, 'v1-gate-repaired-en')
  await Promise.all([h.close(), g.close()])
})

test('both human orders route siege columns into visible breaches', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  for(const s of [0,1]){
    b.teams[s].era=2
    b.teams[s].points=165
    Object.assign(battle.heroes[s],{x:s?675:2645,y:970})
    b.land.add(s,-1,'gate',{x:s?2724:596,y:832},true)
    const flank=b.buildings.find(v=>v.span===1&&v.owner===s)
    b.land.hit(flank,9999,1-s)
    for(const u of b.units(1-s)){
       if(!u.hp)continue
       Object.assign(u,{x:flank.x+(s?-1:1)*(135+Math.floor(u.slot/9)*22),y:flank.y+(u.slot%9-4)*20,row:u.slot%9-4})
       if(u.slot%23===0)b.train(u,'ram')
    }
  }
 `,
  )
  await fight(h, g)
  for (const p of [h, g]) await p.keyboard.press('3')
  const initial = (await state(h)).camps[0]
  await h.waitForTimeout(3700)
  await shot(g, 'v1-flank-zh')
  await shot(h, 'v1-flank-en')
  await expect.poll(async () => (await state(h)).camps.every((v) => v < initial), { timeout: 21000 }).toBe(true)
  await Promise.all([h.close(), g.close()])
})
