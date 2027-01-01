import { expect, test, type Page } from '@playwright/test'
import { act, fixture, observe, shot, stage, state } from './players'

async function workshop(page:Page,missing=false){
  test.skip(!!process.env.PLAY_URL,'Requires the local recruitment checkpoint')
  await page.goto('./')
  await observe(page)
  await fixture(page,`
    const t=b.frontier.towns.find(t=>t.site===4),j=b.journey
    b.land.occupy(t.site,0)
    t.owner=0
    Object.assign(h,{x:t.x,y:t.y,invuln:3000})
    const q=j.guilds.open(t)
    j.guilds.view.observed=['warden','thunder']
    delete q.idle
    Object.assign(q,{unit:'warden',lessons:1,mastery:{thunder:3},next:99999,made:2})
    Object.assign(j.nations.view.stores[t.id].stock,{timber:2,storm:1})
    if(${missing}){
      delete j.nations.view.stores[t.id].stock.storm
      Object.assign(j.nations.view.riches.fields[0],{town:t.id,x:t.x+185,y:t.y,good:'storm',sealed:undefined,pickedUntil:0})
      b.survey[0].refresh(b,0)
    }
  `,351)
  await act(page,'solo').click()
  await act(page,'start').click()
  await stage(page,'game')
  await expect(page.locator('#road-use')).toBeVisible()
  return async()=>{
    const b=(await state(page)).basin!,town=b.frontier!.towns.find(t=>t.site===4)!.id
    const q=b.journey!.diaspora!.houses.find(q=>q.town===town)!
    return {unit:q.unit,made:q.made,stock:b.journey!.wealth!.stores[town].stock.storm??0}
  }
}

async function openRoster(page:Page,mouse=false){
  if(mouse)await page.locator('#road-use').click()
  else await page.keyboard.press('f')
  const menu=page.locator('#road-modal')
  await expect(menu).toBeVisible()
  const options=menu.locator('[data-option]')
  if(await options.count()){
    const entry=options.filter({hasText:'Recruit · Rampart Guard'})
    await expect(entry).toHaveCount(1)
    if(mouse)await entry.click()
    else{
      const key=(await entry.locator('kbd').innerText()).trim()
      await page.keyboard.press(key)
      await page.keyboard.press('f')
    }
  }
  await expect(menu.locator('[data-training]')).toHaveCount(12)
  await expect(menu.locator('[data-desk=confirm]')).toContainText('Recruit Rampart Guard')
  await expect(menu).not.toContainText(/Guide wagon|Send teacher|After lesson/)
  return menu
}

test('F opens a compact roster. A free switch keeps the desk open for a separate hire',async({page})=>{
  const active=await workshop(page)
  const menu=await openRoster(page)
  const choice=menu.locator('[data-training=thunder]'),comparison=menu.locator('.training-compare')
  const before=await choice.boundingBox()
  await choice.hover()
  expect(await choice.boundingBox()).toEqual(before)
  await expect(choice).toHaveAttribute('aria-pressed','false')
  await page.keyboard.press('ArrowUp')
  await expect(menu.locator('[data-training]').last()).toHaveAttribute('aria-pressed','true')
  await choice.click()
  await expect(choice).toHaveAttribute('aria-pressed','true')
  await expect(comparison.locator('.training-unit')).toHaveCount(2)
  for(const text of ['Rampart Guard','Stormfang','chain of lightning','Thunderstone','Heartwood'])
    await expect(comparison).toContainText(text)
  const action=menu.locator('[data-desk=confirm]')
  await expect(action).toContainText('Switch to Stormfang')
  expect(await active()).toEqual({unit:'warden',made:2,stock:1})
  await shot(page,'troop-nearby')
  await page.keyboard.press('Enter')
  await expect(action).toContainText('Recruit Stormfang')
  await expect.poll(active).toEqual({unit:'thunder',made:2,stock:1})
  await expect(comparison.locator('.training-unit')).toHaveCount(1)
  await page.keyboard.press('f')
  await expect(menu).toBeHidden()
  await expect.poll(active).toEqual({unit:'thunder',made:3,stock:0})
})

test('A mouse can track a missing material without changing training or paying for it',async({page})=>{
  const active=await workshop(page,true)
  const menu=await openRoster(page,true)
  await menu.locator('[data-training=thunder]').click()
  await expect(menu.locator('[data-need=storm]')).toContainText('Thunderstone')
  await expect(menu.locator('[data-guide=storm]')).toBeVisible()
  await expect(menu.locator('[data-dispatch=storm]')).toBeVisible()
  await expect(menu.locator('[data-desk=confirm]')).toContainText('Switch to Stormfang')
  await menu.locator('[data-guide=storm]').click()
  await expect(menu).toBeHidden()
  await expect(page.locator('#road-goal')).toContainText('Thunderstone')
  expect(await active()).toEqual({unit:'warden',made:2,stock:0})
  await shot(page,'troop-material-route')
})

test.describe('Touch controls',()=>{
  test.use({locale:'zh-CN',hasTouch:true,viewport:{width:390,height:785}})
  test('The selected comparison stays visible with supply controls in both orientations',async({page})=>{
    const active=await workshop(page,true)
    await page.keyboard.press('b')
    await page.locator('[data-desk=workshop]').tap()
    const choice=page.locator('[data-training=thunder]'),preview=page.locator('.training-compare')
    await choice.tap()
    await expect(preview).toContainText('壁垒卫士')
    await expect(preview).toContainText('老兵训练 1/3')
    await expect(preview).toContainText('化为闪电')
    await expect(preview).toContainText('缺料')
    const action=page.locator('[data-desk=confirm]')
    await expect(action).toContainText('改训雷牙狼骑')
    for(const [width,height] of [[390,785],[844,390],[1280,760],[320,620]]){
      await page.setViewportSize({width,height})
      await choice.scrollIntoViewIfNeeded()
      await expect(action).toBeInViewport({ratio:1})
      await expect(page.locator('[data-guide=storm]')).toBeInViewport({ratio:1})
      await expect(preview.locator('.training-unit')).toHaveCount(2)
      await expect(preview).toBeInViewport({ratio:.99})
      expect(await page.locator('.training-grid,.town-preview,.town-desk footer').evaluateAll(items=>
        items.every(el=>el.scrollWidth<=el.clientWidth+1))).toBeTruthy()
      await shot(page,'troop-workshop-'+width)
    }
    expect(await active()).toEqual({unit:'warden',made:2,stock:0})
    await action.tap()
    await expect.poll(active).toEqual({unit:'thunder',made:2,stock:0})
    await expect(page.locator('[data-training=thunder]')).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('[data-guide=storm]')).toBeVisible()
  })
})
