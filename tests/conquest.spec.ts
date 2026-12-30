import { expect,test,type Page } from '@playwright/test'

async function play(page:Page,trial:string) {
  await page.goto('/?world='+trial)
  await page.locator('[data-act=start]').first().click()
  await expect(page.locator('#road-goal')).toBeVisible()
}

test('Send a squad to protect Ashwick, then track the same front in the journal',async({page})=>{
  await play(page,'fronts')
  const goal=page.locator('#road-goal')
  await expect(goal).toContainText('Find the rival camp')
  await expect(goal).toContainText('Defend Ashwick')
  await expect(page.locator('#road-receipt')).toContainText('Redwake ↔ Ashwick')
  await page.keyboard.press('Tab')
  const orders=page.locator('#war-orders')
  await expect(orders.locator('button').first()).toContainText('Defend Ashwick')
  await expect(orders.locator('button').last()).toContainText('Scout the road')
  await page.keyboard.press('f')
  await expect(page.locator('.command-receipt')).toContainText(/Osprey.*Ashwick/)
  await page.keyboard.press('Tab')
  await expect(orders).toBeHidden()
  await expect(goal).toContainText('Osprey')
  await page.keyboard.press('p')
  const trail=page.locator('#paths [data-story=front]').filter({hasText:'Defend Ashwick'})
  await expect(trail).toContainText('Osprey')
  await trail.click()
  await expect(goal.locator('strong')).toHaveText('Defend Ashwick')
})

test('A Blood Moon warning offers a real defense order on a small screen',async({page})=>{
  await page.setViewportSize({width:960,height:600})
  await play(page,'bloodMoon')
  await expect(page.locator('#road-receipt')).toContainText(/blood moon/i)
  await page.keyboard.press('Tab')
  await page.locator('#war-orders button').filter({hasText:'Defend Ashwick'}).click()
  await expect(page.locator('.command-receipt')).toContainText(/Osprey.*Ashwick/)
})

test('Reaching the camp changes scouting into an explicit siege order',async({page})=>{
  await play(page,'breach')
  const goal=page.locator('#road-goal strong')
  await expect(goal).toHaveText('Find the rival camp')
  await page.keyboard.down('d')
  await expect(goal).toHaveText('Break the camp shield')
  await page.keyboard.up('d')
  await page.keyboard.press('Tab')
  await page.locator('#war-orders button').filter({hasText:'Attack rival camp'}).click()
  await expect(page.locator('.command-receipt')).toContainText('Osprey')
})
