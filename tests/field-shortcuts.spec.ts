import { test, expect, type Page } from '@playwright/test'
import { act, observe } from './players'

async function checkpoint(page:Page,setup:string){
  await page.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),source=await response.text()
    expect(source).toContain('last.fill(0)')
    const place=`{
      const b=battle.basin,h=battle.heroes[0]
      h.invuln=999
      ${setup}
      b.survey[0].refresh(b,0)
    }`
    await route.fulfill({response,body:'import { landmarks as trees } from "/src/game/landscape.ts";'+
      source.replace('last.fill(0)',place+';last.fill(0)')})
  })
}

test('F and the field button use the same nearby list without spending a combat skill',async({page})=>{
  await checkpoint(page,`
    const tree=trees().find(p=>p.kind==='tree')
    h.x=tree.x-tree.r-22;h.y=tree.y
    const field=b.journey.wealth.riches.fields.find(q=>q.sealed===undefined)
    field.x=h.x;field.y=h.y
  `)
  await page.goto('/?world=frontier')
  await observe(page)
  await act(page,'start').click()
  const prompt=page.locator('#road-use'),tree=page.locator('#road-modal [data-option]').filter({hasText:'Chop heartwood'})
  await expect(prompt.locator('b')).toBeVisible()
  await page.keyboard.press('f')
  await expect(tree).toBeVisible()
  await page.keyboard.press('Escape')
  await prompt.click()
  await tree.click()
  await page.keyboard.press('f')
  await page.waitForFunction(()=>window.observedBattle?.basin?.journey?.opening?.estate?.pack.timber===1)
  await expect(page.locator('[data-skill=bash]')).not.toHaveAttribute('data-state','cooling')
  expect(await page.evaluate(()=>window.observedBattle.basin!.journey!.opening!.estate!.serial)).toBe(1)
})

test('A dragon checkpoint supports F to land and the original Y shortcut to ride',async({page})=>{
  // The stockade can knock the rider airborne, when remounting is correctly
  // locked. Exercise both controls on clear ground away from that battle.
  await checkpoint(page,`
    h.x=b.journey.home.x+240;h.y=b.journey.home.y
    Object.assign(b.journey.dragon.ally,{x:h.x,y:h.y})
  `)
  await page.goto('/?dragon=rider')
  await observe(page)
  await act(page,'start').click()
  const prompt=page.locator('#road-use')
  await expect(prompt).toContainText('Land Ember')
  await page.keyboard.press('f')
  await page.waitForFunction(()=>window.observedBattle?.basin?.journey && !window.observedBattle.basin.journey.dragon.mounted)
  await page.keyboard.press('y')
  await page.waitForFunction(()=>window.observedBattle?.basin?.journey?.dragon.mounted)
  await expect(prompt).toContainText('Land Ember')
})
