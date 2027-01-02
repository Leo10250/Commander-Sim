import { test, expect } from '@playwright/test'
import { act, fixture, newPlayer, shot, signalFixture, stage } from './players'

test('Captains spend separate skill points from the portrait and U. Guest reconnect retains the build.',async({browser})=>{
  const h=await newPlayer(browser)
  const g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      self.addEventListener('earn-points',()=>{
        for(const seat of [0,1])battle.asCaptain(seat,()=>{
          for(let i=0;i<(seat?10:4);i++)b.deeds.achieve('quest',i)
          battle.heroes[0].invuln=900
        })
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
    for(const p of [h,g]){
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
    }
    await signalFixture(h,'earn-points')
    for (const p of [h,g]) await expect(p.locator('#armory.quick-skills .learnable')).toHaveCount(4)
    await expect(h.locator('.pick-status b')).toHaveText('2 points')
    await expect(g.locator('.pick-status b')).toHaveText('技能点 4')
    await shot(g,'co-op-skill-choices')
    await h.keyboard.press('Escape')
    await expect(h.locator('.talent-key')).toHaveText('+2')
    await expect(g.locator('#armory.quick-skills')).toBeVisible()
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

test('A co-op level waits for danger to pass. A hit dismisses the automatic offer without spending the point',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local combat checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      self.addEventListener('level-in-combat',()=>battle.asCaptain(1,()=>{
        b.deeds.achieve('quest',1)
        b.deeds.achieve('quest',2)
        battle.heroes[0].hurt=1.5
      }))
      self.addEventListener('hit-again',()=>{battle.partner.hurt=.5})
    `,351)
    await act(h,'expedition').click()
    await act(g,'join').click()
    await g.locator('#code').fill(await h.locator('#room-code').innerText())
    await g.locator('#codeform button').click()
    await act(g,'ready').click()
    await act(h,'start').click()
    await expect(g.locator('#road-goal')).toBeVisible()
    await signalFixture(h,'level-in-combat')
    const panel=g.locator('#armory.quick-skills')
    await expect(g.locator('.talent-key')).toHaveText('+1')
    await expect(panel).toBeHidden()
    await expect(panel).toBeVisible()
    await signalFixture(h,'hit-again')
    await expect(panel).toBeHidden()
    await expect(g.locator('.talent-key')).toHaveText('+1')
    await g.keyboard.press('u')
    await expect(g.locator('.tree-paths button:enabled')).toHaveCount(4)
    await expect(h.locator('#armory')).toBeHidden()
  }finally{await Promise.all([g.close(),h.close()])}
})

test.describe('skill choices on promotion', () => {
  test.use({ locale:'zh-CN', isMobile:true, hasTouch:true, viewport:{width:390,height:844} })

  test('a saved point is offered once after reopening a kingdom', async ({page}) => {
    test.skip(!!process.env.PLAY_URL,'Local campaign checkpoint')
    await fixture(page,`
      self.addEventListener('earn-points',()=>{
        b.deeds.achieve('quest',1)
        b.deeds.achieve('quest',2)
      })
    `)
    await page.goto('./')
    await act(page,'solo').tap()
    await act(page,'start').tap()
    await expect(page.locator('#road-goal')).toBeVisible()
    await signalFixture(page,'earn-points')
    const panel=page.locator('#armory.quick-skills')
    await expect(panel).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await page.keyboard.press('Escape')
    await act(page,'saveKingdom').click()
    await expect(page.locator('.campaign-status b')).toContainText('已保存')
    await page.unrouteAll()
    await page.goto('./')
    await act(page,'continueKingdom').click()
    await expect(panel.locator('.pick-status b')).toHaveText('技能点 1')
    await panel.locator('[data-kit^=learn-guard]').tap()
    await expect(panel).toBeHidden()
    await page.locator('.talent-key').tap()
    await expect(page.locator('.tree-paths .learned')).toHaveCount(1)
  })

  test('bank a point, see the next choice once, and spend both from the centered panel', async ({page}) => {
    test.skip(!!process.env.PLAY_URL,'Local campaign checkpoint')
    await fixture(page,`
      let deed=0
      self.addEventListener('earn-points',()=>{
        b.deeds.achieve('quest',deed++)
        b.deeds.achieve('quest',deed++)
      })
    `,351)
    await page.goto('./')
    await act(page,'solo').tap()
    await act(page,'start').tap()
    await expect(page.locator('#road-goal')).toBeVisible()
    const panel=page.locator('#armory.quick-skills')
    const points=panel.locator('.pick-status b')
    const learn=panel.locator('.pick-paths button[data-kit^=learn-blade]')
    await expect(panel).toBeHidden()
    await signalFixture(page,'earn-points')
    await expect(points).toHaveText('技能点 1')
    await expect(panel).toHaveAccessibleName('选择技能')
    await expect(panel.locator('header')).toContainText('已暂停')
    await expect(learn).toContainText('普攻威力 +25%')
    const rewards=page.locator('#reward-ticker')
    await expect(rewards.locator('> div')).toHaveCount(0)
    await shot(page,'skills-quick-phone')
    await panel.locator('[data-kit=close]').tap()
    await expect(page.locator('.talent-key')).toHaveText('+1')
    await expect(rewards).toContainText('功绩')
    await page.locator('.talent-key').tap()
    await expect(page.locator('#armory.talent-tree')).toBeVisible()
    await page.locator('#armory [data-kit=close]').tap()
    await expect(page.locator('#armory')).toBeHidden()

    await signalFixture(page,'earn-points')
    await expect(points).toHaveText('技能点 2')
    for(const [width,height] of [[320,568],[568,320],[844,390]]){
      await page.setViewportSize({width,height})
      await page.evaluate(()=>{
        const safe=innerWidth>innerHeight?[0,44,21,44]:[47,0,34,0]
        for(const [i,edge] of ['t','r','b','l'].entries())document.documentElement.style.setProperty('--safe-'+edge,safe[i]+'px')
      })
      await expect(learn).toBeInViewport({ratio:.99})
      await expect(panel.locator('[data-kit=close]')).toBeInViewport({ratio:.99})
      await expect(panel.locator('.view-tree')).toBeInViewport({ratio:.99})
      await expect(rewards.locator('> div')).toHaveCount(0)
      await shot(page,'skills-quick-'+width)
    }
    await learn.tap()
    await expect(points).toHaveText('技能点 1')
    await expect(learn).toContainText('连斩')
    await panel.locator('[data-kit^=learn-guard]').tap()
    await expect(page.locator('#armory')).toBeHidden()
    await page.locator('.talent-key').tap()
    await expect(page.locator('.tree-paths .learned')).toHaveCount(2)
    await expect(page.locator('.tree-paths .learnable')).toHaveCount(0)
  })
})
