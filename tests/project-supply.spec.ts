import { test, expect } from '@playwright/test'
import { act, observe, shot } from './players'

test.use({hasTouch:true})

test('One batch fills Briar Gate’s two queued Heartwood without teleporting a remote pack',async({page:p})=>{
  await p.setViewportSize({width:1368,height:1016})
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),raw=await response.text(),start='last.fill(0)'
    const source=raw.replace('msg.scenario','{...msg.scenario,seed:351}')
    expect(source).toContain(start)
    await route.fulfill({response,body:source.replace(start,`{
      const b=battle.basin,j=b.journey,o=j.opening,h=battle.heroes[0],t=b.frontier.towns[10],shop=b.frontier.towns[3]
      for(const a of [t,shop]){
        const flag=a.site>=0?b.sites[a.site]:b.wilderness[a.wild]
        flag.owner=a.owner=0
        flag.progress=flag.guards=b.frontier.peace[a.id]=0
        flag.claim=-1
        for(const c of b.creatures)if(Math.hypot(c.x-a.x,c.y-a.y)<450)c.hp=0
        a.danger=a.orcs=false
        Object.assign(h,{x:a.x,y:a.y})
        b.survey[0].refresh(b,0)
      }
      o.estate={serial:0,pack:{timber:21,fruit:1},rocks:{},farms:[]}
      o.queue={towns:{[t.id]:{revision:2,items:[{kind:'tower'},{kind:'farm'}]}}}
      // A busy builder leaves the two returned units in view before construction starts.
      o.construction.projects.push({town:t.id,kind:'barracks',x:t.x+160,y:t.y+60,start:battle.tick,done:battle.tick+3600})
      j.wealth.stores[t.id].stock={fruit:1,steel:2}
      j.wealth.stores[t.id].specialty='steel'
      j.wealth.stores[shop.id].stock={timber:5}
      j.wealth.crown.coins=114
      b.frontier.wagons.splice(0)
    }
    ${start}`)})
  })
  await p.goto('/?world=frontier')
  await observe(p)
  await act(p,'start').click()
  await expect(p.locator('#road-goal')).toBeVisible()
  await p.keyboard.press('Escape')
  await act(p,'language').click()
  await p.keyboard.press('Escape')
  const desk=p.locator('.town-desk'),wood=desk.locator('[data-ware=timber]')
  const open=async()=>{
    await p.keyboard.press('b')
    await desk.locator('[data-town]').filter({hasText:'荆门'}).tap()
    await desk.locator('[data-desk=supplies]').tap()
    await wood.tap()
  }
  await open()
  await expect(wood).toContainText('队列 · 缺 2')
  const send=desk.locator('.ledger-crew [data-dispatch=timber]')
  await expect(send).toContainText(/派人取 ×2 · \d+ 秒/)
  await expect(send).toHaveAccessibleName(/心木 ×2.*免费/)
  await shot(p,'supply-batch-zh')
  await p.setViewportSize({width:390,height:844})
  await expect(send).toBeInViewport({ratio:1})
  expect(await desk.locator('footer').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
  await shot(p,'supply-batch-390')
  await send.tap()
  await expect(desk.locator('.ledger-trip')).toContainText('心木 ×2')
  await expect(wood).toContainText('在途 ×2')
  await expect(send).toBeHidden()
  await p.setViewportSize({width:1368,height:1016})
  await shot(p,'supply-batch-travel')
  await desk.locator('[data-desk=build]').tap()
  await p.keyboard.press('t')
  await expect(desk.locator('.queue-row')).toHaveCount(2)
  for(const row of await desk.locator('.queue-row').all()){
    await expect(row).toContainText('在途 · 心木 ×1')
    await expect(row).not.toContainText('还缺')
  }
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>window.observedBattle.basin?.journey?.reports?.some(e=>
    e.kind==='supplyCrew'&&e.phase==='delivered'&&e.town===10&&e.good==='timber'&&e.count===2))
  await open()
  const supply=await p.evaluate(()=>{
    const j=window.observedBattle.basin!.journey!
    return [j.opening!.estate!.pack.timber,j.wealth!.stores[10].stock.timber,j.opening!.estate!.serial]
  })
  expect(supply).toEqual([21,2,1])
  await expect(wood).not.toContainText('队列 · 缺')
  await shot(p,'supply-batch-return')
})

test('The B queue accepts free orders by key and an explicit spending cap by touch in either language',async({page:p})=>{
  // Only seed the first checkpoint. All queue edits, pickups and deliveries
  // still travel through the actual menu, worker and simulation clock.
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),start='last.fill(0)'
    expect(source).toContain(start)
    await route.fulfill({response,body:source.replace(start,`{
      const b=battle.basin,j=b.journey,o=j.opening,t=b.frontier.towns[o.project.town]
      Object.assign(battle.heroes[0],{x:t.x,y:t.y})
      o.project.level='tower'
      b.frontier.wagons.splice(0)
      j.wealth.stores[t.id].stock={}
      j.wealth.crown.coins=8
      b.survey[0].refresh(b,0)
    }
    ${start}`)})
  })
  await p.goto('/?world=frontier')
  await observe(p)
  await act(p,'start').click()
  await expect(p.locator('#road-goal')).toBeVisible()
  const desk=p.locator('.town-desk')
  const open=()=>desk.locator('[data-queue=toggle]').tap()
  const budget=desk.locator('[data-budget="2"]')
  const stop=desk.locator('[data-queue=stop]')
  const supply=desk.locator('.queue-supply')
  await p.keyboard.press('b')
  await desk.locator('[data-branch=marksman]').tap()
  await desk.locator('[data-desk=confirm]').tap()
  await expect(desk.locator('[data-queue=toggle]')).toContainText('Queue 1')
  await p.keyboard.press('t')
  await expect(supply).toContainText('Free only')
  await expect(budget).toHaveAccessibleName('Allow purchases up to 2 coins')
  await shot(p,'queue-supply-en')
  await p.keyboard.press('q')
  await expect(stop).toBeVisible()
  await expect(budget).toBeHidden()
  await p.keyboard.press('q')
  await expect(budget).toBeVisible()
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await expect(desk).toBeHidden()
  await p.keyboard.press('Escape')
  await act(p,'language').click()
  await p.keyboard.press('Escape')
  await p.keyboard.press('b')
  await open()
  await expect(supply).toContainText('备齐材料')
  for(const [width,height] of [[844,390],[390,844],[320,568]]){
    await p.setViewportSize({width,height})
    await budget.scrollIntoViewIfNeeded()
    await expect(budget).toBeInViewport({ratio:1})
    expect(await desk.locator('article').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
    for(const button of await supply.locator('button').all()){
      const rect=await button.boundingBox()
      expect(rect!.width).toBeGreaterThanOrEqual(42)
      expect(rect!.height).toBeGreaterThanOrEqual(42)
    }
    await shot(p,'queue-supply-zh-'+width)
  }
  await budget.tap()
  await expect(stop).toBeVisible()
  await expect(supply).toContainText('已花金币 0 / 2')
  await shot(p,'queue-supply-active')
  await open()
  await p.keyboard.press('Escape')
  await expect(desk).toBeHidden()
  await p.waitForFunction(()=>window.observedBattle.basin?.journey?.reports?.some(e=>
    e.kind==='supplyCrew'&&e.phase==='delivered'&&e.good==='timber'))
})
