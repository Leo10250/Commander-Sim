import { expect, test, type Page } from '@playwright/test'
import { act, newPlayer, observe, shot, stage, state } from './players'

// Move two existing traders together, so the second one witnesses the attack.
// Only the host worker gets a fixture. All decisions go through the actual UI.
async function tradingRoad(h:Page,buy=false) {
  await observe(h)
  await h.route('**/src/game/runner.ts*', async route => {
    const response=await route.fetch()
    const source=(await response.text()).replace('msg.scenario','{...msg.scenario,seed:351}')
    const marker='last.fill(0)'
    expect(source).toContain(marker)
    const setup=`
      const b=battle.basin, p=b.journey.nations.princes
      const [wagon,other]=p.view.merchants, hero=battle.partner??battle.heroes[0]
      if(${buy}){
        b.journey.nations.view.stores[wagon.from].stock.steel=4
        b.journey.wealth.crown.coins=6
        b.journey.opening.estate={pack:{steel:88},serial:0,farms:[],rocks:{}}
      }
      battle.tick=60
      p.advance()
      placeWagon(wagon,roadLength(wagon.from,wagon.to)*.35)
      // Keep the loaded wagon in range of the captain and witness through
      // both confirmations, even when the guest is several frames behind.
      trips.delete(wagon)
      Object.assign(wagon,{guards:[],tier:0,purse:10})
      Object.assign(other,{x:wagon.x+20,y:wagon.y+20,from:wagon.from,wait:6000,load:1,good:'fruit'})
      Object.assign(hero,{x:wagon.x+65*Math.cos(wagon.dir),y:wagon.y+65*Math.sin(wagon.dir),invuln:600})
      b.survey[0].refresh(b,0)
    `
    await route.fulfill({response,body:"import {placeWagon,roadLength,trips} from '/src/game/kingsRoad.ts';\n"+
      source.replace(marker,'{'+setup+'}\n'+marker)})
  })
}

async function raid(p:Page,host:Page,guest:boolean) {
  const use=p.locator('#road-use'),menu=p.locator('#road-modal'),confirm=menu.locator('[data-road=confirm]')
  const choice=(text:RegExp)=>menu.locator('[data-option]').filter({hasText:text})
  await stage(p,'game')
  await expect(use).toBeVisible()
  await p.keyboard.press('f')
  await choice(/Raid Darya|劫掠 Darya/).click()
  await confirm.click()
  await expect(confirm).toContainText(/Attack caravan|袭击商队/)
  await expect(menu).toContainText(/witness|报信人/)
  if(!guest){
    await p.keyboard.press('Escape')
    await expect(choice(/Raid Darya/)).toBeVisible()
    const v=(await state(host)).basin!.journey!.wealth!
    expect(v.princes.raids?.length??0).toBe(0)
    expect(v.crown.coins).toBe(0)
    await p.keyboard.press('f')
    await expect(confirm).toContainText('Attack caravan')
  }
  await shot(p,guest?'raid-guest':'raid-solo')
  await confirm.click()
  const wealth=async()=>(await state(host)).basin!.journey!.wealth!
  const dispute=async()=>(await wealth()).princes.disputes?.[0]
  await expect.poll(async()=>(await dispute())?.state).toBe('claim')
  expect((await dispute())?.captain).toBe(guest?1:0)
  expect((await wealth()).crown.coins).toBe(guest?0:12)
  await p.keyboard.press('f')
  await expect(menu).toBeVisible()
  const handle=choice(/Compensation|处理索赔/)
  if(await handle.count()){
    await handle.click()
    await confirm.click()
  }
  await expect(choice(/Pay 6|赔偿 6/)).toBeVisible()
  await choice(guest?/拒赔/:/Pay 6/).click()
  await shot(p,guest?'claim-guest':'claim-solo')
  await confirm.click()
  if(guest){
    await expect(confirm).toContainText('拒赔并开战')
    await confirm.click()
  }
  await expect.poll(async()=>(await dispute())?.state).toBe(guest?'war':'settled')
  expect((await wealth()).crown.coins).toBe(guest?0:6)
  if(guest)expect((await dispute())?.hunters).toHaveLength(2)
}

test('a passing merchant needs confirmation and a reported raid can be settled in gold',async({browser})=>{
  const h=await newPlayer(browser)
  await tradingRoad(h)
  await act(h,'solo').click()
  await act(h,'start').click()
  await raid(h,h,false)
  await h.close()
})

test('a visiting captain can raid and refuse compensation without charging the host',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await tradingRoad(h)
  await act(h,'expedition').click()
  await act(h,'kingdoms').click()
  const code=await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  await raid(g,h,true)
  await g.close()
  await h.close()
})

test('A real surplus can be purchased on the road even with a large stack. Trading locks this raid',async({browser})=>{
  const h=await newPlayer(browser)
  await tradingRoad(h,true)
  await act(h,'solo').click()
  await act(h,'start').click()
  await stage(h,'game')
  const menu=h.locator('#road-modal'),confirm=menu.locator('[data-road=confirm]')
  const quote=menu.locator('[data-option]').filter({hasText:'Buy Sunsteel'})
  const j=async()=>(await state(h)).basin!.journey!
  await expect(h.locator('#road-use')).toBeVisible()
  await h.keyboard.press('f')
  await expect(quote).toBeVisible()
  await expect(menu).toContainText('Raid Darya')
  await quote.click()
  await expect(menu).toContainText('88')
  await expect(menu).toContainText('Trading protects this wagon')
  await expect(confirm).toContainText('2 coins')
  await shot(h,'caravan-deal')
  await confirm.click()
  await expect.poll(async()=>(await j()).opening!.estate!.pack.steel).toBe(89)
  expect((await j()).wealth!.crown.coins).toBe(4)
  await h.keyboard.press('f')
  await expect(menu).not.toContainText('Raid Darya')
  await expect(quote).toHaveCount(0)
  await h.close()
})
