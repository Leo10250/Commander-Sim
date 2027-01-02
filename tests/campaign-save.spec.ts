import { bankTalents } from './players'
import { expect, test } from '@playwright/test'

test('First paint respects a town desk opened as soon as the prompt appears',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign checkpoint')
  await page.goto('/?world=homecoming')
  // Deliver this click between the first worker reply and the next paint,
  // even on fast devices where an ordinary second click misses that window.
  await page.evaluate(()=>{
    const observer=new MutationObserver(()=>{
      const button=document.querySelector<HTMLButtonElement>('#road-use')
      if(!button?.textContent?.includes('Captain Aldric'))return
      observer.disconnect()
      button.click()
    })
    observer.observe(document.querySelector('#hud')!,{childList:true,subtree:true})
  })
  await page.locator('[data-act=start]').click()
  const confirm=page.locator('.town-desk [data-desk=confirm]')
  await expect(confirm).toContainText('Recall Aldric')
  await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  const timer=page.locator('.world-time .timer')
  const paused=await timer.innerText()
  await confirm.click()
  await expect(page.locator('#road-use')).toContainText('Visit')
  await expect(timer).not.toHaveText(paused)
})

test('Ashwick remembers a local handoff and a new captain across separate sessions',async({page})=>{
  const key=(k:string)=>page.keyboard.press(k)
  const act=(name:string)=>page.locator('[data-act="'+name+'"]:visible').first().click()
  const prompt=page.locator('#road-use'),desk=page.locator('.town-desk')
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.goto('/?world=homecoming')
  await act('start')
  await expect(prompt).toContainText('Captain Aldric')
  await key('f')
  await expect(desk.locator('[data-desk=confirm]')).toContainText('Recall Aldric')
  await key('f')
  await expect(prompt).toContainText('Visit')
  await key('Escape')
  await act('saveKingdom')
  await expect(page.locator('.campaign-status b')).toContainText('Saved')

  await page.goto('/')
  await expect(page.locator('[data-act=continueKingdom]')).toContainText('Ashwick')
  await bankTalents(page)
  await act('continueKingdom')
  await expect(prompt).toContainText('Visit')
  await page.locator('#build-launch [data-office=open]').click()
  await expect(desk).toBeVisible()
  await key('c')
  await expect(desk.locator('.town-record')).toContainText('took charge')
  await expect(desk.locator('[data-plan][aria-pressed=true]')).toContainText('Local physician')
  await desk.locator('[data-plan]').filter({hasText:'Mara'}).click()
  await key('f')
  await expect(prompt).toContainText('Captain Mara')
  await key('Escape')
  await act('saveLeave')
  await act('continueKingdom')
  await expect(prompt).toContainText('Captain Mara')
  expect(errors).toEqual([])
})
