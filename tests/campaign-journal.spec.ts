import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

async function embark(host:Page,guest:Page){
  await act(host,'expedition').click()
  await act(guest,'join').tap()
  await guest.locator('#code').fill(await host.locator('#room-code').innerText())
  await guest.locator('#codeform button').tap()
  await act(guest,'ready').tap()
  await act(host,'start').click()
}

test('two new adventurers see how to find their first companions before they can command troops',async({browser})=>{
  const host=await newPlayer(browser)
  const guest=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  try{
    await guest.goto('./')
    await embark(host,guest)
    for(const p of [host,guest]){
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
      if(p===host)await p.keyboard.press('Tab')
      else await p.locator('#command-key').tap()
      const nav=p.locator('#road-nav')
      await expect(nav.locator('.first-party')).toContainText(p===host?'Find your first companion':'寻找第一位同伴')
      await expect(p.locator('#force-picker')).toBeHidden()
      if(p===host){
        await expect(nav.locator('[data-road=journal] kbd')).toHaveText('P')
        await p.keyboard.press('p')
      }else await nav.locator('[data-road=journal]').tap()
      await expect(p.locator('#paths')).toBeVisible()
      await expect(p.locator('#command-view')).toBeHidden()
    }
  }finally{
    await Promise.all([guest.close(),host.close()])
  }
})

test('a co-ruler settling a city claim invalidates the other open reply without charging twice',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const host=await newPlayer(browser)
  const guest=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  try{
    await guest.goto('./')
    await fixture(host,`
      const harbor=b.frontier.towns.find(t=>t.city?.kind==='harbor')
      const fort=b.frontier.towns.find(t=>t.city?.kind==='citadel')
      Object.assign(harbor.city.relations[0],{known:true,state:'claim',revision:1,price:8,until:battle.tick+3600})
      Object.assign(fort.city.relations[0],{known:true,state:'war',revision:2,price:20})
      b.journey.nations.crown.view.coins=24
    `,351)
    await embark(host,guest)
    for(const p of [host,guest]){
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
      await p.keyboard.press('p')
      await expect(p.locator('#trails-key')).toHaveAttribute('aria-pressed','true')
      await expect(p.locator('#wealth-key')).toContainText(p===host?'Claim':'索赔')
      if(p===host)await p.keyboard.press('w')
      else await p.locator('#wealth-key').tap()
      await expect(p.locator('.city-talk.claim')).toContainText(p===host?'Whitesail':'白帆城')
    }
    await shot(guest,'city-claim-phone')
    await guest.locator('[data-city-choice*="/refuse/"]').tap()
    await expect(guest.locator('.city-review')).toContainText('两位共治者')
    await shot(guest,'city-refuse-phone')
    await host.keyboard.press('1')
    await expect(host.locator('.city-review')).toContainText('24 → 16 coins')
    await host.keyboard.press('Escape')
    await expect(host.locator('.city-review')).toHaveCount(0)
    await host.locator('[data-city-choice*="/pay/"]').click()
    await shot(host,'city-settle')
    await host.keyboard.press('f')
    await expect(host.locator('#paths')).toBeHidden()
    await expect(guest.locator('.city-review')).toHaveCount(0)
    await expect(guest.locator('.city-talk.neutral')).toContainText('白帆城')
    await expect(guest.locator('.city-heading')).toContainText('16 金币')
    await expect(guest.locator('[data-city-choice*="/truce/"]')).toBeDisabled()
    await expect(guest.locator('.city-short')).toContainText('还差 4 金币')
    await guest.keyboard.press('f')
    await expect(guest.locator('#paths')).toBeVisible()
    await guest.locator('.city-talk.neutral [data-city-track]').tap()
    await expect(guest.locator('#road-goal')).toContainText('白帆城')
    await host.keyboard.press('p')
    await host.keyboard.press('w')
    await expect(host.locator('.city-heading')).toContainText('16 coins')
    await expect(host.locator('.city-talk.neutral')).toContainText('Whitesail')
  }finally{
    await Promise.all([guest.close(),host.close()])
  }
})

test('a reply made remotely also invalidates a co-ruler’s open decision beside the city',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const host=await newPlayer(browser)
  const guest=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  try{
    await guest.goto('./')
    await fixture(host,`
      const harbor=b.frontier.towns.find(t=>t.city?.kind==='harbor')
      Object.assign(harbor.city.relations[0],{known:true,state:'claim',revision:1,price:8,until:battle.tick+3600})
      Object.assign(battle.partner,{x:harbor.x+110,y:harbor.y+40})
      b.journey.founded=true
      b.journey.nations.crown.view.coins=8
    `,351)
    await embark(host,guest)
    await expect(guest.locator('#road-use')).toBeVisible()
    await guest.keyboard.press('f')
    const panel=guest.locator('#road-modal')
    const refuse=panel.locator('[data-option]').filter({hasText:'拒赔开战'})
    await expect(refuse).toBeVisible()
    await shot(guest,'city-nearby-mixed')
    await refuse.tap()
    const confirm=panel.locator('[data-road=confirm]')
    await confirm.tap()
    await expect(confirm).toContainText('拒赔开战')
    await expect(panel).toContainText('两位共治者')
    await shot(guest,'city-refuse-nearby')
    await panel.locator('[data-road=close]').tap()
    await expect(refuse).toHaveAttribute('aria-pressed','true')
    const supplies=panel.locator('[data-option]').filter({hasText:'购买物资'})
    await supplies.tap()
    await expect(supplies).toHaveAttribute('aria-pressed','true')
    await expect(confirm).not.toContainText('拒赔开战')
    await refuse.tap()
    await confirm.tap()
    await expect(confirm).toContainText('拒赔开战')
    await host.keyboard.press('p')
    await host.keyboard.press('w')
    await host.locator('[data-city-choice*="/pay/"]').click()
    await host.locator('[data-city-confirm]').click()
    await expect(confirm).toBeDisabled()
    await expect(panel).toContainText('交涉条件已变')
    await guest.keyboard.press('f')
    await expect(panel).toBeVisible()
    await guest.keyboard.press('Escape')
    await guest.keyboard.press('Escape')
    await expect(panel).not.toBeVisible()
    await guest.keyboard.press('f')
    const declare=panel.locator('[data-option]').filter({hasText:'宣战'})
    await expect(declare).toHaveAttribute('aria-pressed','false')
    await shot(guest,'city-neutral-nearby')
    await guest.keyboard.press('Escape')
    await guest.keyboard.press('p')
    await guest.keyboard.press('w')
    await guest.locator('.city-talk.neutral [data-city-track]').tap()
    await expect(guest.locator('#paths')).not.toBeVisible()
    await guest.keyboard.press('f')
    await expect(declare).toHaveAttribute('aria-pressed','true')
    await confirm.tap()
    await expect(panel).toContainText('商路中断')
    await panel.locator('[data-road=close]').tap()
    await expect(declare).toHaveAttribute('aria-pressed','true')
  }finally{
    await Promise.all([guest.close(),host.close()])
  }
})

test('only unfinished discoveries appear by default and a dropped Crown becomes trackable again',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?world=frosthaven')
  // Feed two controlled co-op snapshots to the same UI. The game can
  // change underneath the journal, including while reading old entries.
  await page.evaluate(async()=>{
    const battle='/src/game/battle.ts',content='/src/game/content.ts',wire='/src/game/wire.ts',paths='/src/view/paths.ts',model='/src/game/model.ts'
    const {Battle}:typeof import('../src/game/battle')=await import(battle)
    const {defaultPlan}:typeof import('../src/game/content')=await import(content)
    const {pack,unpackExpedition}:typeof import('../src/game/wire')=await import(wire)
    const {Paths}:typeof import('../src/view/paths')=await import(paths)
    const {FIELD}:typeof import('../src/game/model')=await import(model)
    const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
      plans:[defaultPlan(),defaultPlan()]},true)
    const f=unpackExpedition(pack(game)),j=f.basin!.journey!
    j.seat=0
    j.founded=true
    delete j.people
    j.discoveries=['dragon','blades','harvest']
    j.dragon.stage='carried'
    j.regalia.holder='you'
    delete j.harvest!.trail
    delete j.harvest!.flight
    const host=document.createElement('div')
    host.id='field-orders'
    document.body.replaceChildren(host)
    const fail=()=>{throw new Error('A route change must not issue orders')}
    const book=new Paths(host,host,()=>true,()=>{},fail,fail)
    book.update(f)
    book.show()
    window.addEventListener('keydown',e=>book.key(e.code),true)
    window.addEventListener('grown',()=>{
      j.dragon.stage='grown'
      j.dragon.ally={x:10,y:20,dir:0}
      f.tick+=40
      book.update(f)
    })
    window.addEventListener('drop',()=>{
      j.regalia.holder='ground'
      j.regalia.x=FIELD.width/2
      j.regalia.y=FIELD.height/2
      f.tick+=40
      book.update(f)
    })
    window.addEventListener('reopen',()=>{
      const save=structuredClone(book.bookmark())
      book.restore(save)
      book.update(f)
      document.body.dataset.tracked=book.tracked?.kind
      book.show()
      book.map(f,document.createElement('canvas'))
    })
  })
  const list=page.locator('#paths section')
  await expect(list.locator('[data-story=dragon]')).toHaveCount(1)
  await expect(list.locator('[data-story=blades],[data-story=kingdom],[data-story=harvest]')).toHaveCount(0)
  await page.evaluate(()=>{window.dispatchEvent(new Event('grown'))})
  await expect(list.locator('.trails-clear')).toBeVisible()
  await page.keyboard.press('g')
  await expect(list.locator('[data-story=blades]')).toBeDisabled()
  await expect(list.locator('[data-story=kingdom]')).toBeVisible()
  await page.setViewportSize({width:320,height:568})
  expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await page.evaluate(()=>{window.dispatchEvent(new Event('drop'))})
  await expect(list.locator('[data-story=blades]')).toHaveCount(0)
  await list.locator('[data-trails=active]').click()
  expect(await list.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true)
  await expect(list.locator('[data-story=blades] kbd')).toHaveText('1')
  await page.keyboard.press('1')
  await expect(page.locator('#paths')).toBeHidden()
  await page.evaluate(()=>{window.dispatchEvent(new Event('reopen'))})
  await expect(page.locator('body')).toHaveAttribute('data-tracked','blades')
  await expect(list.locator('[data-story=blades]')).toHaveAttribute('aria-pressed','true')
  await page.locator('#paths .paths-map canvas').click()
  await expect(page.locator('#paths')).toBeHidden()
  await page.evaluate(()=>{window.dispatchEvent(new Event('reopen'))})
  await expect(list.locator('[data-story=blades]')).toHaveAttribute('aria-pressed','false')
})

test('the narrow campaign journal can launch, redirect and recall an offensive',async({page})=>{
  const errors:string[]=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.setViewportSize({width:390,height:844})
  await page.goto('/?world=offensive')
  await page.locator('[data-act=start]').first().click()
  const book=page.locator('#paths .legion-record')
  await expect(book.locator('[data-offensive=screen]')).toBeVisible()
  expect(await book.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true)
  await book.locator('[data-offensive=screen]').click()
  await expect(page.locator('#offensive-lines')).toBeVisible()
  await page.keyboard.press('p')
  await expect(book.locator('[data-offensive=reinforce]')).toBeVisible()
  await page.setViewportSize({width:844,height:390})
  await book.locator('[data-offensive=reinforce]').click()
  await expect(page.locator('#paths')).toBeHidden()
  await page.keyboard.press('p')
  await expect(book.locator('[data-offensive=screen]')).toBeVisible()
  await book.locator('[data-offensive=cancel]').click()
  await expect(page.locator('#paths')).toBeHidden()
  expect(errors).toEqual([])
})

test('the smallest journal still exposes company rosters and the tactical choice',async({page})=>{
  await page.setViewportSize({width:320,height:568})
  await page.goto('/?world=brothers')
  await page.locator('[data-act=start]').first().click()
  const book=page.locator('#paths .legion-record')
  await expect(book.locator('[data-company-choice="1"]')).toBeVisible()
  const roster=book.locator('.company-roll details').first()
  await roster.locator('summary').click()
  await expect(roster).toHaveAttribute('open','')
  expect(await book.evaluate(node=>node.scrollWidth<=node.clientWidth+1)).toBe(true)
  await book.locator('[data-company-choice="1"]').click()
  await expect(page.locator('#paths')).toBeHidden()
})
