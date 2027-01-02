import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, shot, signalFixture, stage } from './players'

async function join(host:Page,guest:Page){
  const code=await host.locator('#room-code').innerText()
  await act(guest,'join').click()
  await guest.locator('#code').fill(code)
  await guest.locator('#codeform button').click()
  await expect(guest.locator('.coop-lobby #room-code')).toHaveText(code)
  return code
}

async function enter(host:Page,guest:Page){
  await act(guest,'ready').click()
  await act(host,'start').click()
  for(const p of [host,guest]){
    await stage(p,'game')
    await expect(p.locator('#road-goal')).toBeVisible()
  }
}

// Observe the same seat-filtered frames as the two clients.
async function watch(p:Page){
  await p.evaluate(async()=>{
    const source='/src/view/world.ts'
    const {World}:typeof import('../src/view/world')=await import(source)
    const accept=World.prototype.accept
    World.prototype.accept=function(f){
      if(f.partner){
        const b=f.basin!,j=b.journey!
        document.body.dataset.adventure=JSON.stringify({tick:f.tick,seed:b.worldSeed,borderlands:b.borderlands,
          look:f.heroes[0].look,other:f.partner.look,order:f.heroes[0].order,
          mode:j.realms?.mode??'shared',seat:j.realms?.captain,soldiers:j.company?.length??0})
      }
      return accept.call(this,f)
    }
  })
}
const frame=(p:Page)=>p.evaluate(()=>JSON.parse(document.body.dataset.adventure!))
const stored=(p:Page)=>p.evaluate(async()=>{
  const source='/src/campaignStore.ts'
  const {CampaignStore}:typeof import('../src/campaignStore')=await import(source)
  return {solo:await new CampaignStore().latest(),coop:await new CampaignStore('expedition').latest()}
})

test('a broken co-op header still identifies which adventure needs attention on the title',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign storage')
  const page=await newPlayer(browser,true)
  await stored(page)
  await page.evaluate(()=>new Promise<void>((resolve,reject)=>{
    const request=indexedDB.open('commander-sim:expedition')
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('campaign','readwrite')
      tx.objectStore('campaign').put({revision:1,slot:0,info:null},'head')
      tx.oncomplete=()=>{db.close();resolve()}
      tx.onabort=()=>reject(tx.error)
    }
    request.onerror=()=>reject(request.error)
  }))
  await page.reload()
  await expect(page.locator('.campaign-problem')).toContainText('双人存档')
  await expect(act(page,'continueExpedition')).toHaveCount(0)
  await expect(act(page,'solo')).toBeEnabled()
  await page.close()
})

test('host opens the saved two-kingdom world in a fresh room only after both players agree',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign storage and loopback signalling')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await h.goto('/?world=homecoming')
  await act(h,'start').click()
  await expect(h.locator('#road-use')).toContainText('Captain Aldric')
  await h.keyboard.press('Escape')
  await act(h,'saveLeave').click()
  await stage(h,'home')
  const solo=(await stored(h)).solo
  expect(solo?.home).toBe('Ashwick')
  // Both sovereigns begin alone. Recruit a guard in the live world only
  // after the save graph has recorded the untouched opening roster.
  await fixture(h,`
    self.addEventListener('guestRecruit',()=>battle.asCaptain(1,()=>{
      if(!b.journey.join(battle.heroes[0],'shield'))throw Error('Guest recruit failed')
    }),{once:true})
  `)
  for(const p of [h,g])await watch(p)
  await act(h,'expedition').click()
  await act(h,'kingdoms').click()
  const original=await join(h,g)
  await enter(h,g)
  await expect.poll(()=>frame(g)).toMatchObject({soldiers:0})
  await signalFixture(h,'guestRecruit')
  await expect.poll(()=>frame(g)).toMatchObject({soldiers:1})
  await g.keyboard.press('2')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  const host=await frame(h),guest=await frame(g)
  expect(host).toMatchObject({seat:0,mode:'peace',order:'follow',soldiers:0,borderlands:true})
  expect(guest).toMatchObject({seat:1,mode:'peace',order:'hold',soldiers:1,borderlands:true})
  await g.keyboard.press('Escape')
  await expect(act(g,'saveExpedition')).toHaveCount(0)
  await expect(g.locator('#veil')).toContainText('房主保存')
  await h.keyboard.press('Escape')
  await act(h,'saveExpeditionLeave').click()
  await stage(h,'home')
  const saved=await stored(h)
  expect(saved.solo).toEqual(solo)
  expect(saved.coop?.tick).toBeGreaterThanOrEqual(guest.tick)
  expect((await stored(g)).coop).toBeUndefined()
  await g.goto('/')
  await h.reload()
  await expect(act(h,'continueKingdom')).toContainText('Ashwick')
  await expect(act(h,'continueExpedition')).toContainText('Allied kingdoms')
  await shot(h,'resume-title')
  for(const p of [h,g])await watch(p)
  await act(h,'continueExpedition').click()
  expect(await join(h,g)).not.toBe(original)
  for(const p of [h,g]){
    await expect(act(p,'appearance')).toHaveCount(0)
    await expect(act(p,'friendlyFire')).toHaveCount(0)
    await expect(p.locator('.resume-expedition')).toBeVisible()
  }
  await expect(g.locator('.resume-expedition')).toContainText('两国结盟')
  await shot(g,'resume-guest')
  await expect(act(h,'start')).toBeDisabled()
  await act(g,'ready').click()
  await expect(act(h,'start')).toBeEnabled()
  await act(g,'ready').click()
  await expect(act(h,'start')).toBeDisabled()
  await enter(h,g)
  for(const [p,prior] of [[h,host],[g,guest]] as const){
    const {tick,...same}=prior
    expect(await frame(p)).toMatchObject(same)
    expect((await frame(p)).tick).toBeGreaterThanOrEqual(saved.coop!.tick)
  }
  await g.reload()
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await g.keyboard.press('1')
  await expect(g.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await g.keyboard.press('Escape')
  await act(g,'leave').click()
  await act(g,'home').click()
  await expect(h.locator('#veil')).toContainText('world is paused')
  await act(h,'saveExpeditionLeave').click()
  await stage(h,'home')
  const latest=await stored(h)
  expect(latest.solo).toEqual(solo)
  expect(latest.coop?.id).toBe(saved.coop?.id)
  expect(latest.coop?.tick).toBeGreaterThan(saved.coop!.tick)
  await h.close()
  await g.close()
})

test('saving on a dropped connection preserves the ten-minute timer and the returning seat',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign storage and loopback signalling')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await act(h,'expedition').click()
    await join(h,g)
    await enter(h,g)
    const url=g.url()
    await g.goto('about:blank')
    const timer=h.locator('#reconnect-time')
    await expect(timer).toHaveText(/^(10:00|09:[0-5][0-9])$/)
    const remaining=async()=>{
      const [m,s]=(await timer.innerText()).split(':').map(Number)
      return m*60+s
    }
    const first=await remaining()
    await expect.poll(remaining).toBeLessThan(first)
    const before=await remaining()
    await act(h,'saveExpedition').click()
    await expect(h.locator('.campaign-status b')).toContainText('Saved')
    expect(await remaining()).toBeLessThanOrEqual(before)
    await expect.poll(remaining).toBeLessThan(before)
    const saved=await stored(h)
    expect(saved.coop?.expedition).toBe('shared')
    await g.goto(url)
    await stage(g,'game')
    await expect(timer).toHaveCount(0)
    await expect(g.locator('#road-goal')).toBeVisible()
    expect(await stored(h)).toEqual(saved)
  }finally{
    await g.close()
    await h.close()
  }
})

test('a new shared run cannot silently overwrite the previous room, even after returning to the lobby',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign storage and loopback signalling')
  const h=await newPlayer(browser,true),g=await newPlayer(browser)
  await act(h,'expedition').click()
  await join(h,g)
  await enter(h,g)
  await h.keyboard.press('Escape')
  await act(h,'saveExpedition').click()
  await expect(h.locator('.campaign-status b')).toContainText('已保存')
  const first=await stored(h)
  expect(first.coop?.expedition).toBe('shared')
  await shot(h,'resume-host-menu')
  await act(h,'change').click()
  await act(h,'saveExpeditionLeave').click()
  for(const p of [h,g])await stage(p,'lobby')
  const kept=await stored(h)
  expect(kept.coop?.id).toBe(first.coop?.id)
  await expect(h.locator('.coop-lobby')).toContainText('暂停自动保存')
  await enter(h,g)
  await h.keyboard.press('Escape')
  await expect(h.locator('.campaign-save.is-protected')).toBeVisible()
  const [previousTitle]=await Promise.all([
    h.waitForEvent('popup'),
    h.evaluate(()=>{window.open('/','_blank')}),
  ])
  await expect(act(previousTitle,'continueExpedition')).toBeVisible()
  await h.bringToFront()
  h.once('dialog',d=>d.dismiss())
  await act(h,'saveExpedition').click()
  expect(await stored(h)).toEqual(kept)
  h.once('dialog',d=>d.accept())
  await act(h,'saveExpedition').click()
  await expect(h.locator('.campaign-status b')).toContainText('已保存')
  const replaced=await stored(h)
  expect(replaced.coop?.id).not.toBe(first.coop?.id)
  expect(replaced.solo).toBeUndefined()
  // The old title page must re-present the new slot before opening it.
  await act(previousTitle,'continueExpedition').click()
  await expect(previousTitle.locator('.campaign-problem')).toContainText(/Another tab|另一标签页/)
  await stage(previousTitle,'home')
  await act(previousTitle,'continueExpedition').click()
  await stage(previousTitle,'lobby')
  await expect(previousTitle.locator('.resume-expedition')).toBeVisible()
  await previousTitle.close()
  await h.close()
  await g.close()
})
