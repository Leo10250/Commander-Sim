import { expect, test } from '@playwright/test'

test('Frosthaven lets a field captain escort one steel shipment back to the kingdom',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('/?world=frontier')
  await page.locator('[data-act=start]').first().click()
  await expect(page.locator('#road-use')).toContainText('Visit Frosthaven')
  await page.keyboard.press('f')
  // A nearby villager can share the forge's interaction key.
  const nearby=page.locator('#road-modal [data-option][aria-pressed=true]:visible')
  const field=page.locator('[data-pass=field]:visible')
  await expect(nearby.or(field).first()).toBeVisible()
  if(await nearby.isVisible()){
    await expect(nearby).toContainText('Visit Frosthaven')
    await page.keyboard.press('f')
  }
  await field.click()
  await expect(page.locator('.pass-use')).toContainText('Liv')
  await page.keyboard.press('f')
  const choices=page.locator('.convoy-choice')
  await expect(choices.getByRole('button',{name:/None/})).toHaveAttribute('aria-pressed','true')
  await page.keyboard.press('r')
  await expect(choices.getByRole('button',{name:/Myself/})).toHaveAttribute('aria-pressed','true')
  const captain=choices.getByRole('button',{name:/Mara/})
  await captain.click()
  await expect(captain).toHaveAttribute('aria-pressed','true')
  await page.locator('[data-pass=runa]').click()
  await expect(page.locator('#pass-screen')).toBeHidden()
  await expect(page.locator('#road-use')).toBeVisible()
  expect(errors).toEqual([])
})
