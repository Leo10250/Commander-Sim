import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage, state } from './players'

test('A visiting co-ruler sees the city warning before a real ambush. The other ruler can settle it exactly once',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Requires the local campaign worker and loopback signalling')
  test.setTimeout(125000)
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await fixture(host,`
      const j=b.journey,merchants=j.nations.princes.view.merchants
      for(let i=0;i<160;i++)battle.advance(true)
      const wagon=merchants.find(w=>w.city!==undefined&&b.frontier.towns[w.city].city.kind==='harbor')
      // Use a genuine storm closure to keep this moving caravan within
      // reach through both confirmations, not a replacement trade button.
      const others=[...b.frontier.wagons,...merchants].filter(w=>w!==wagon&&!w.stopped)
      for(const w of others)w.stopped=true
      b.wild.schedule('storm',.1)
      for(const w of others)w.stopped=false
      for(let i=0;i<20;i++)battle.advance(true)
      if(!wagon.storm)throw Error('Expected a storm on the city road')
      j.nations.crown.view.coins=20
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        Object.assign(battle.heroes[0],{x:wagon.x-22,y:wagon.y+seat*42,invuln:999})
        b.survey[0].refresh(b,0)
      })
    `,351)
    await observe(host)
    await act(host,'expedition').click()
    const code=await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await expect(guest.locator('.coop-lobby #room-code')).toHaveText(code)
    await act(guest,'ready').click()
    await act(host,'start').click()
    for(const page of [host,guest])await stage(page,'game')
    const data=async()=>{
      const view=(await state(host)).basin!,wealth=view.journey!.wealth!,v=wealth.princes
      const town=view.frontier!.towns.find(t=>t.city?.kind==='harbor')!
      return {state:town.city!.relations[0].state,coins:wealth.crown.coins,raids:v.raids?.length??0,claims:v.disputes?.length??0}
    }
    const menu=guest.locator('#road-modal'),confirm=menu.locator('[data-road=confirm]')
    await expect(guest.locator('#road-use')).toBeVisible()
    await shot(guest,'city-caravan-field')
    await guest.keyboard.press('f')
    const choice=(text:RegExp)=>menu.locator('[data-option]').filter({hasText:text})
    await expect(choice(/护送.*Nerina/)).toBeVisible()
    await expect(choice(/买.*×1/)).toBeVisible()
    await choice(/劫掠 Nerina/).click()
    await confirm.click()
    await expect(confirm).toContainText('袭击商队')
    await expect(menu).toContainText('白帆城')
    await expect(menu).toContainText('共治的王国')
    await expect(menu).toContainText('8 金币')
    await expect(menu).toContainText('60 秒')
    await expect(menu).toContainText('120 秒')
    await expect(menu).toContainText('开战并禁商')
    await shot(guest,'city-caravan-raid')
    await guest.setViewportSize({width:390,height:844})
    await expect(confirm).toBeInViewport()
    await shot(guest,'city-caravan-mobile')
    expect(await data()).toEqual({state:'neutral',coins:20,raids:0,claims:0})
    await confirm.click()
    await expect.poll(data).toEqual({state:'claim',coins:20,raids:1,claims:0})
    await host.keyboard.press('p')
    await host.keyboard.press('w')
    const pay=host.locator('[data-city-choice*="/pay/"]')
    await expect(pay).toContainText('Pay 8')
    await pay.click()
    await expect(host.locator('.city-review')).toContainText('both co-rulers')
    await shot(host,'city-caravan-compensation')
    await host.locator('[data-city-confirm*="/pay/"]').click()
    await expect.poll(data).toMatchObject({state:'neutral',coins:12,claims:0})
    await expect(pay).toHaveCount(0)
  }finally{
    await guest.close()
    await host.close()
  }
})
