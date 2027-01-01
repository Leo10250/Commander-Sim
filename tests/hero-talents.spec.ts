import { test, expect } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

test('Captains spend separate skill points from the portrait and U. Guest reconnect retains the build.',async({browser})=>{
  const h=await newPlayer(browser)
  const g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        for(let i=0;i<(seat?10:4);i++)b.deeds.achieve('quest',i)
        battle.heroes[0].invuln=900
      })
    `,351)
    await act(h,'expedition').click()
    const code=await h.locator('#room-code').innerText()
    await act(g,'join').click()
    await g.locator('#code').fill(code)
    await g.locator('#codeform button').click()
    await expect(g.locator('#room-code')).toHaveText(code)
    await act(g,'ready').click()
    await act(h,'start').click()
    for(const p of [h,g])await stage(p,'game')
    await expect(h.locator('.talent-key')).toHaveText('+2')
    await expect(g.locator('.talent-key')).toHaveText('+4')
    await h.locator('.talent-key').click()
    await g.keyboard.press('u')
    for(const p of [h,g]){
      await expect(p.locator('.tree-paths button')).toHaveCount(16)
      await expect(p.locator('.tree-paths button:enabled')).toHaveCount(4)
    }
    await h.locator('.learnable[data-kit^=learn-wind]').click()
    await g.locator('.learnable[data-kit^=learn-blade]').click()
    await expect(h.locator('.tree-paths .learned[data-kit^=learn-wind]')).toHaveCount(1)
    await expect(g.locator('.tree-paths .learned[data-kit^=learn-blade]')).toHaveCount(1)
    await shot(g,'hero-tree-zh')
    await shot(h,'hero-tree-en')
    await h.locator('#armory [data-kit=weapon]').click()
    await expect(h.locator('.kit-inventory img[data-level="3"]').first()).toBeVisible()
    await g.reload()
    await expect(g.locator('.talent-key')).toHaveText('+3')
    await g.keyboard.press('u')
    await expect(g.locator('.tree-paths .learned[data-kit^=learn-blade]')).toHaveCount(1)
  }finally{await g.close();await h.close()}
})

test('A solo captain spends all eleven points, keeps the build through a campaign save and can reach all paths on compact screens',async({browser})=>{
  const p=await newPlayer(browser,true)
  try{
    await p.route('**/src/game/runner.ts*',async route=>{
      const response=await route.fetch(),source=await response.text(),start='last.fill(0)'
      expect(source).toContain(start)
      await route.fulfill({response,body:source.replace(start,`
        for(let i=0;i<40;i++)battle.basin.deeds.achieve('quest',i)
        battle.heroes[0].invuln=900
        ${start}`)})
    })
    await act(p,'solo').click()
    await act(p,'start').click()
    await expect(p.locator('.talent-key')).toHaveText('+11')
    await p.keyboard.press('u')
    await expect(p.locator('#armory h3')).toContainText('12 / 12')
    await shot(p,'hero-max')
    await p.setViewportSize({width:768,height:480})
    await shot(p,'hero-compact')
    await p.setViewportSize({width:390,height:785})
    await shot(p,'hero-mobile')
    let spent=0
    for(const path of ['banner','guard','wind']){
      for(let i=0;i<(path==='wind'?3:4);i++){
        await p.locator('.learnable[data-kit^=learn-'+path+']').click()
        await expect(p.locator('.tree-paths .learned')).toHaveCount(++spent)
      }
    }
    await expect(p.locator('.tree-paths button:enabled')).toHaveCount(0)
    await p.setViewportSize({width:1280,height:800})
    await p.keyboard.press('Escape')
    await expect(p.locator('#armory')).toBeHidden()
    await p.keyboard.press('Escape')
    await act(p,'saveKingdom').click()
    await expect(p.locator('.campaign-status b')).toContainText('已保存')
    await p.unrouteAll()
    await p.goto('/')
    await act(p,'continueKingdom').click()
    await expect(p.locator('.talent-key')).toBeVisible()
    await p.locator('.talent-key').click()
    await expect(p.locator('.tree-paths .learned')).toHaveCount(11)
  }finally{await p.close()}
})
