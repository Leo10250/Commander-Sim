import { expect, test } from '@playwright/test'
import { act, fixture, observe, shot, stage, state } from './players'

test('A full army must name a soldier and confirm. Opening, pressing F and cancelling costs nothing',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Requires a camp at the starting point')
  await page.setViewportSize({width:1024,height:722})
  await page.goto('./')
  await observe(page)
  await fixture(page,`
    const j=b.journey
    const site={id:91,x:h.x,y:h.y,at:0,kind:'giant',stage:2,claimed:true,known:true,stock:3,cut:3,sold:0,changed:0}
    j.nations.rush.view.sites.push(site)
    for(let i=0;i<40;i++)if(!j.join(site,'archer'))break
    b.survey[0].refresh(b,0)
  `,351)
  await act(page,'solo').click()
  await act(page,'start').click()
  await stage(page,'game')
  const press=(key:string)=>page.keyboard.press(key)
  const use=page.locator('#road-use'),menu=page.locator('#road-modal'),confirm=menu.locator('[data-road=confirm]')
  const roster=async()=>(await state(page)).basin!.journey!
  const hired=async()=>(await roster()).wealth!.rush.sites.find(x=>x.id===91)!.hired
  await expect(use).toContainText('Giant')
  await press('f')
  await expect(menu).toContainText('Choose one regular')
  await expect(confirm).toBeDisabled()
  await press('f')
  expect(await hired()).toBeUndefined()
  await expect(menu.locator('[data-option]')).toHaveCount(3)
  const list=(await roster()).replacements!
  await expect(menu.locator('[data-option]').first()).toContainText('№'+list[0].serial)
  await menu.locator('[data-option]').nth(1).click()
  await expect(confirm).toContainText('Replace №'+list[1].serial)
  await expect(menu.locator('.road-context')).toContainText('leaves permanently')
  await shot(page,'replace-giant')
  await press('Escape')
  await expect(menu).toBeHidden()
  expect(await hired()).toBeUndefined()
  await press('f')
  await expect(confirm).toBeDisabled()
  await press('1')
  await expect(confirm).toBeEnabled()
  await press('f')
  await expect.poll(hired).toBeDefined()
  await expect(menu).toBeHidden()
  await expect(page.locator('#road-receipt')).toContainText('Giant')
  await expect(page.locator('#road-receipt')).toContainText('left the army')
})
