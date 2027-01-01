import { expect, test } from '@playwright/test'
import { act, newPlayer, stage } from './players'

test('two new adventurers see how to find their first companions before they can command troops',async({browser})=>{
  const host=await newPlayer(browser)
  const guest=await browser.newPage({locale:'zh-CN',hasTouch:true,isMobile:true,viewport:{width:390,height:844}})
  try{
    await guest.goto('./')
    await act(host,'expedition').click()
    await act(guest,'join').tap()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').tap()
    await act(guest,'ready').tap()
    await act(host,'start').click()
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
