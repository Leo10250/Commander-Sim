import { expect, test } from '@playwright/test'

for(const [width,height] of [[1120,720],[390,844]]){
  test('Adjust and recall a real watch · '+width,async({page})=>{
    await page.setViewportSize({width,height})
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('/?world=banners')
    await page.locator('[data-act=start]').first().click()
    await expect(page.locator('#road-goal strong')).not.toBeEmpty()
    await page.keyboard.press('Tab')
    await page.locator('[data-banner=army]').click()
    const post=page.locator('[data-post="1"]')
    const plus=post.getByRole('button',{name:/One more guard/})
    const auto=post.getByRole('button',{name:/Restore automatic watch/})
    const watch=post.locator('.banner-watch b')
    const before=Number(await watch.innerText())
    await plus.click()
    await expect(watch).toHaveText(String(before+1))
    await expect(auto).toBeEnabled()
    await page.locator('[data-banner="call/1"]').click()
    await expect(post.locator('.banner-distribution')).toContainText(/on duty.*returning.*at flag/)
    await auto.click()
    await expect(watch).toHaveText(String(before))
    await expect(auto).toBeDisabled()
    expect(await post.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true)
    expect(errors).toEqual([])
  })
}
