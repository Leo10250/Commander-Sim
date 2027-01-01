import { expect, test } from '@playwright/test'
import { act, observe, shot } from './players'

test('An unknown training card hints at a field. Approaching its patrol reveals the portrait and enables a remote switch',async({page:p})=>{
  // The frontier checkpoint supplies the towns. Start within walking
  // distance of a seeded orchard patrol, outside the observation radius.
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),start='last.fill(0)'
    const source=(await response.text()).replace('msg.scenario','{...msg.scenario,seed:351}')
    expect(source).toContain(start)
    const setup=`{
      const b=battle.basin,j=b.journey
      const field=postsForTest(j.wealth.riches.fields,j.unliving.view.bells).find(q=>q.role==='garden')
      Object.assign(battle.heroes[0],{x:field.x-525,y:field.y,invuln:3000})
      j.guilds.view.observed=[]
      b.survey[0].refresh(b,0)
    }
    ${start}`
    await route.fulfill({response,body:"import {patrolPosts as postsForTest} from '/src/game/workshop.ts';\n"+source.replace(start,setup)})
  })
  await p.goto('/?world=frontier')
  await observe(p)
  await act(p,'start').click()
  await expect(p.locator('#road-goal')).toBeVisible()
  const desk=p.locator('.town-desk')
  const choice=desk.locator('[data-training=garden]')
  const open=async()=>{
    await p.keyboard.press('b')
    await p.keyboard.press('a')
    await expect(choice).toBeVisible()
    await choice.click()
  }
  await open()
  await expect(choice).toHaveAttribute('data-locked','true')
  await expect(desk.locator('.training-compare')).toContainText('Moonfruit')
  await expect(desk).not.toContainText('Grove Titan')
  await expect(desk.locator('[data-desk=confirm]')).toBeHidden()
  await shot(p,'recruit-unseen')
  await p.keyboard.press('Escape')
  await p.keyboard.down('d')
  try{
    await p.waitForFunction(()=>window.observedBattle.basin?.journey?.diaspora?.observed?.includes('garden'),undefined,{timeout:12000})
  }finally{await p.keyboard.up('d')}
  await expect(p.getByText('New specialty · Grove Titan')).toBeVisible()
  await p.waitForFunction(()=>{
    const m=window.observedBattle
    return m.basin?.journey?.reports?.some(e=>e.kind==='sighting'&&e.role==='garden'&&m.tick>=e.at+20)
  })
  await shot(p,'recruit-patrol')
  await open()
  await expect(choice).toHaveAttribute('data-locked','false')
  await expect(desk.locator('.training-compare')).toContainText('Grove Titan')
  await expect(desk.locator('[data-desk=confirm]')).toContainText('Switch to Grove Titan')
  await shot(p,'recruit-unlocked')
  await p.keyboard.press('f')
  await expect(desk.locator('[data-plan="0"]')).toContainText('Grove Titan')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await act(p,'language').click()
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:390,height:844})
  await open()
  await expect(choice).toContainText('林地泰坦')
  const unseen=desk.locator('[data-locked=true][data-plan]').first()
  await unseen.click()
  await expect(desk.locator('.training-note')).toContainText('亲眼见过')
  await expect(desk.locator('.training-compare')).toBeInViewport({ratio:1})
  expect(await desk.locator('article').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
  await shot(p,'recruit-clue-zh')
})
