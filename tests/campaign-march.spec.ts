import { test, expect } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage } from './players'

test.skip(!!process.env.PLAY_URL,'Requires a local entourage checkpoint')

test('Shift keeps raised infantry close and releasing it lets the captain run ahead',async({browser})=>{
  const p=await newPlayer(browser,true)
  await fixture(p,`
    const home=b.journey.home,dead=b.journey.unliving
    h.invuln=999
    h.x=home.x+145
    h.y=home.y+220
    for(let i=0;i<20;i++)dead.spawn('ghoul',h,0,true)
  `,351)
  await observe(p)
  await act(p,'solo').click()
  await act(p,'start').click()
  await stage(p,'game')
  const sample=()=>p.evaluate(()=>{
    const f=window.observedBattle,h=f.heroes[0],ranks=f.basin!.journey!.afterlife!.allies
    return {
      tick:f.tick,x:h.x,
      closest:Math.min(...ranks.map(u=>Math.hypot(u.x-h.x,u.y-h.y))),
      back:ranks.filter(u=>u.x<h.x).length,
      count:ranks.length,
    }
  })
  const reach=(target:number)=>p.waitForFunction(t=>window.observedBattle?.tick>=t,target)
  await reach(180)
  const settled=await sample()
  expect(settled.count).toBe(20)
  expect(settled.closest).toBeGreaterThan(45)
  await p.keyboard.down('Shift')
  await p.keyboard.down('d')
  await reach(settled.tick+125)
  const march=await sample()
  const walking=(march.x-settled.x)*60/(march.tick-settled.tick)
  expect(walking).toBeGreaterThan(35)
  expect(walking).toBeLessThan(80)
  expect(march.back).toBeGreaterThanOrEqual(18)
  expect(march.closest).toBeLessThan(155)
  await shot(p,'march-with-summons')
  await p.keyboard.up('Shift')
  await reach((await sample()).tick+110)
  await p.keyboard.up('d')
  const ahead=await sample()
  expect(ahead.count).toBe(march.count)
  expect(ahead.closest).toBeGreaterThan(190)
  await shot(p,'outrun-summons')
  await p.close()
})
