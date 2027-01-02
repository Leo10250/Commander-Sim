import { expect, test, type Locator, type Page } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

async function fits(panel:Locator){
  expect(await panel.evaluate(n=>n.scrollWidth<=n.clientWidth+1)).toBe(true)
}

test.describe('Chinese command screens',()=>{
  test.use({locale:'zh-CN',viewport:{width:390,height:844},hasTouch:true})

  test('Company selection, siege shortcut and pinned camera share the compact command view',async({page})=>{
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('/?world=eyes')
    await act(page,'start').click()
    await expect(page.locator('#paths')).toBeVisible()
    await page.keyboard.press('p')
    await expect(page.locator('#paths')).toBeHidden()
    await page.keyboard.press('Tab')
    const roster=page.locator('#command-roster')
    const companies=page.locator('#force-picker [data-force^="company/"]')
    await expect(companies.first()).toBeVisible()
    await shot(page,'command-eyes-selection-zh')
    await fits(roster)
    const first=page.locator('#force-picker [data-force^="company/"]:enabled').first()
    await first.tap()
    await expect(first).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.force-heading strong')).toHaveText(/已选 [1-9]\d* 人/)
    await page.keyboard.press('0')
    await expect(page.locator('#force-picker [data-force=all]')).toHaveAttribute('aria-pressed','true')
    await page.locator('[data-banner=army]').tap()
    const army=page.locator('#banner-panel')
    await expect(army.locator('[data-siege=now]')).toHaveAttribute('aria-keyshortcuts','2')
    await shot(page,'command-eyes-army-zh')
    await fits(army.locator('.banner-list'))
    expect((await page.locator('.command-receipt').boundingBox())!.width).toBeGreaterThan(220)
    await page.keyboard.press('2')
    await expect(army.locator('[data-siege=recall]')).toBeVisible()
    await page.keyboard.press('Tab')
    await page.keyboard.press('n')
    await page.locator('[data-realm=observe]').tap()
    const watch=page.locator('.eyes-view')
    await expect(watch).toBeVisible()
    await shot(page,'command-eyes-watch-zh')
    await fits(watch)
    await watch.locator('[data-lens=pin]').tap()
    await expect(page.locator('#initiative-front.pinned')).toBeVisible()
    await expect(page.locator('#front')).toContainText('已固定')
    await expect(page.locator('#front')).toBeInViewport({ratio:1})
    await expect(page.locator('#lineage')).toBeHidden()
    await expect(page.locator('#weapon-offer')).toBeHidden()
    await shot(page,'command-eyes-pinned-zh')
    await page.locator('#front').tap()
    await expect(watch).toBeVisible()
    expect(errors).toEqual([])
  })

  test('A captain can be given a standing order and the rally flag can be cancelled by touch',async({page})=>{
    await page.setViewportSize({width:812,height:375})
    const errors:string[]=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('/?world=initiative')
    await act(page,'start').click()
    await expect(page.locator('#army-link')).toBeVisible()
    await page.locator('#army-link').tap()
    const army=page.locator('#banner-panel')
    const order=army.locator('[data-banner^="stance/"][data-banner$="/initiative"]').first()
    await expect(order).toBeVisible()
    await order.tap()
    await expect(order).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('.command-receipt')).toContainText('主动出击')
    await fits(army)
    await shot(page,'command-initiative-landscape-zh')
    const flag=army.locator('[data-banner=rally]')
    await flag.tap()
    await expect(page.locator('.command-receipt')).toContainText('取消')
    await flag.tap()
    await expect(page.locator('#field-orders')).not.toHaveClass(/aiming/)
    expect(errors).toEqual([])
  })
})

async function startRulers(h:Page,g:Page){
  await act(h,'expedition').click()
  const code=await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g]){
    await stage(p,'game')
    await expect(p.locator('#road-goal')).toBeVisible()
  }
}

test('Guest can switch to a co-ruler and open their own troops for support',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      deployTrial(battle,'banners')
      const army=b.journey.banners,town=b.frontier.towns[1]
      for(const u of b.units(0).filter(u=>u.hp&&u.captain===1&&army.stationed(u)).slice(0,6)){
        Object.assign(u,{x:town.x,y:town.y})
        army.post(u,town.id)
      }
      // Everyone in the checkpoint is posted. The guest recruits an
      // escort for the field before opening their co-ruler's camera.
      battle.asCaptain(1,()=>{
        if(!b.journey.join(battle.heroes[0],'shield'))throw new Error('Missing field escort')
      })
      army.refresh()
    `,351)
    await startRulers(h,g)
    const hostCount=h.locator('[data-force-menu] b')
    const before=await hostCount.innerText()
    await g.keyboard.press('n')
    await g.locator('[data-realm=observe]').click()
    const name=g.locator('[data-eyes=name]')
    await expect(name).toBeVisible()
    for(let i=0;i<12&&!(await name.innerText()).startsWith('1P');i++)await g.keyboard.press('ArrowRight')
    await expect(name).toContainText('1P')
    await expect(g.locator('[data-lens=command]')).toContainText('支援')
    await g.keyboard.press('Tab')
    await expect(g.locator('.command-receipt')).toContainText('支援队友')
    await expect(g.locator('#force-picker [data-force=all]')).toHaveAttribute('aria-pressed','true')
    await expect(hostCount).toHaveText(before)
    await g.locator('[data-banner=army]').click()
    const toggle=(page:typeof g)=>page.locator('[data-banner^="reinforce/1/"]')
    await expect(toggle(g)).toHaveAttribute('aria-pressed','false')
    const target=g.locator('[data-post="1"] .banner-watch b')
    await expect(target).toHaveText('2')
    await g.locator('[data-banner="garrison/1/more"]').click()
    await expect(target).toHaveText('3')
    await toggle(g).click()
    await expect(toggle(g)).toHaveAttribute('aria-pressed','true')
    await expect(g.locator('.command-receipt')).toContainText('持续派出援军')
    const post=g.locator('[data-post="1"]')
    await expect.poll(async()=>(
      await toggle(g).innerText()+' '+await post.locator('.banner-distribution').innerText()
    )).toMatch(/3 人将|3 人行军|3 人会合/)
    await h.keyboard.press('Tab')
    await h.locator('[data-banner=army]').click()
    await expect(toggle(h)).toHaveAttribute('aria-pressed','false')
    await expect(h.locator('[data-post="1"] .banner-watch b')).toHaveText('8')
    await shot(g,'command-guest-auto-zh')
    await toggle(g).click()
    await expect(toggle(g)).toHaveAttribute('aria-pressed','false')
    await expect(g.locator('.command-receipt')).toContainText('持续增援已关闭')
  }finally{
    await g.close()
    await h.close()
  }
})

test('Each co-ruler can select and recall their own first squad while all six banners are in use',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      deployTrial(battle,'banners')
      const army=b.journey.banners,town=b.frontier.towns[1]
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        const squad=b.units(0).filter(u=>u.hp&&u.captain===seat&&army.stationed(u)&&!army.captainHome(u))
        for(let i=0;i<3;i++){
          const members=squad.slice(i*(seat+1),(i+1)*(seat+1))
          const point={x:town.x+(seat?-1:1)*(110+i*60),y:town.y,mission:'guard',site:-1,post:-1}
          if(sendFieldOrder(b,0,members.map(u=>u.slot),point)!==i+1)throw new Error('Missing squad '+seat+'/'+i)
        }
      })
      army.refresh()
    `,351)
    await startRulers(h,g)
    const banners=(p:Page)=>p.locator('#companies button:visible')
    for(const p of [h,g]){
      await p.keyboard.press('Tab')
      await expect(banners(p)).toHaveCount(3)
      const first=p.locator('#companies [data-direct="1"]')
      await expect(first.locator('b')).toContainText(p===h?'Osprey · 1':'鱼鹰 · 2')
      await expect(p.locator('[data-direct=muster]')).toContainText(p===h?'Call my guards':'召回我的驻军')
      await first.click()
      await expect(p.locator('.force-heading strong')).toContainText(p===h?'1':'2')
    }
    await shot(g,'command-guest-squads-zh')
    await g.locator('[data-direct=recall]').click()
    await expect(banners(g)).toHaveCount(2)
    await expect(banners(h)).toHaveCount(3)
    await h.locator('[data-direct=recall]').click()
    await expect(banners(h)).toHaveCount(2)
    for(const p of [h,g])await expect(p.locator('#companies [data-direct="1"]')).toBeHidden()
  }finally{
    await g.close()
    await h.close()
  }
})
