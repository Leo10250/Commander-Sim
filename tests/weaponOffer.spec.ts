import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

async function newBow(p:Page){
  await fixture(p,`
    h.invuln=900
    const kit=b.journey.treasures
    kit.award('sunfall',h)
    const chest=b.wild.frontier.places.find((p,i)=>p.kind==='cache'&&kit.cache(i).includes('glacier'))
    kit.open(chest,h)
  `,351)
  await act(p,'solo').click()
  await act(p,'start').click()
  await stage(p,'game')
  await expect(p.locator('#weapon-offer')).toBeVisible()
  await expect(p.locator('#armory')).toBeHidden()
}

test('Keep current clears the offer without losing the new weapon or swapping the old one',async({browser})=>{
  const p=await newPlayer(browser)
  try{
    await newBow(p)
    const card=p.locator('#weapon-offer')
    await expect(card).toContainText('Sunfall')
    await expect(card).toContainText('Winterglass')
    await shot(p,'weapon-comparison')
    await card.locator('[data-kit^=pick-keep-]').click()
    await expect(card).toBeHidden()
    await p.keyboard.press('u')
    await p.keyboard.press('1')
    await expect(p.locator('[data-kit=sunfall]')).toHaveAttribute('aria-pressed','true')
    await expect(p.locator('[data-kit=glacier]')).toHaveAttribute('aria-pressed','false')
    await expect(p.locator('[data-kit=glacier]')).not.toContainText('To review')
  }finally{await p.close()}
})

test('A compact comparison fits both orientations and a deferred bow is marked in U',async({browser})=>{
  const p=await newPlayer(browser,true)
  try{
    await newBow(p)
    const card=p.locator('#weapon-offer')
    await expect(card).toContainText('冰川长弓')
    for(const [width,height] of [[844,390],[390,785]]){
      await p.setViewportSize({width,height})
      await expect(card).toBeVisible()
      await expect(card.locator('footer button')).toHaveCount(3)
      for(const button of await card.locator('footer button').all()){
        await expect(button).toBeInViewport({ratio:1})
      }
      await shot(p,'weapon-'+width)
    }
    await card.locator('[data-kit^=pick-later-]').click()
    await expect(card).toBeHidden()
    await p.keyboard.press('u')
    await p.keyboard.press('1')
    const bow=p.locator('[data-kit=glacier]')
    await expect(bow).toContainText('待比较')
    await expect(bow).toContainText('传奇')
    await expect(bow).toContainText('轻击攻速')
    await expect(bow).toContainText('法伤')
    await expect(p.locator('[data-kit=sunfall]')).toHaveAttribute('aria-pressed','true')
    await bow.click()
    await expect(bow).toHaveAttribute('aria-pressed','true')
    await expect(bow).not.toContainText('待比较')
  }finally{await p.close()}
})
