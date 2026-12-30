import {test,expect} from '@playwright/test'

for(const [oath,order,result] of [
  ['Iron Clans','Pursuit','Target marked'],
  ['Orchard Crown','Recovery','Shields'],
] as const)test(oath+' · compare, reconsider, swear and use the new horn',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  const key=(code:string)=>page.keyboard.press(code)
  const dialog=page.locator('#road-modal .council')
  const action=page.locator('[data-council=confirm]')
  const prompt=page.locator('#road-use')
  const orchard=oath==='Orchard Crown'
  await page.goto('/?heart=council')
  await page.locator('[data-act=start]').first().click()
  await expect(prompt).toContainText('Convene the council')
  if(orchard)await page.setViewportSize({width:960,height:600})
  await key('f')
  await expect(dialog).toContainText('Which tradition will shape your kingdom?')
  await expect(dialog.locator('.oath-card')).toHaveCount(2)
  await expect(dialog).toContainText('Hunter Hall')
  await expect(dialog).toContainText('Medicine Garden')
  expect(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1)).toBeTruthy()
  await key('3')
  await expect(dialog).toContainText('Clear and claim a wolf den')
  await expect(action).toHaveCount(0)
  if(!orchard){
    await dialog.locator('[data-council=track]').click()
    await expect(page.locator('#road-goal')).toContainText('Wolf Kingdom')
    await key('p')
    await expect(page.locator('#road-modal')).toBeHidden()
    await key('p')
  }else await key('Escape')
  await expect(prompt).toContainText('Convene the council')
  await key('f')
  await key('ArrowRight')
  await key('Enter')
  await expect(action).toContainText('Swear the oath')
  await expect(dialog).toContainText('Found the Orchard Crown?')
  await key('Escape')
  await expect(action).toContainText('Review oath')
  if(orchard){
    await dialog.locator('.oath-card[data-kind=healer]').click()
    await action.click()
    await action.click()
  }else{
    await key('1')
    await key('f')
    await key('Enter')
  }
  await expect(dialog).toBeHidden()
  await expect(page.locator('#road-receipt')).toContainText(oath+' founded')
  await expect(page.locator('[data-skill=horn] .skill-name')).toHaveText(order)
  // Both sides of the comparison get the same opening three seconds.
  await page.waitForTimeout(3375)
  await key('r')
  await expect(page.locator('#road-receipt')).toContainText(result,{timeout:12000})
  await key('p')
  await key('y')
  const history=page.locator('.road-history')
  await expect(history).toContainText(oath+' founded')
  await expect(history).toContainText('joined your party')
  await expect(history).toContainText(result)
  expect(errors).toEqual([])
})
