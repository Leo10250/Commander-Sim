import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { act, fixture, newPlayer, shot } from './players'

async function download(page:Page, tap=false) {
  const button=page.locator('#paths-export')
  const pending=page.waitForEvent('download')
  if (tap) await button.tap()
  else await button.click()
  const file=await pending
  const text=await readFile(await file.path(),'utf8')
  const log=JSON.parse(text)
  expect(file.suggestedFilename()).toBe('commander-sim-journal-'+log.tick+'.json')
  expect(text.length).toBeLessThan(100_000)
  expect(text).not.toMatch(/PRIVATE-MARKER|https?:|127\.0\.0\.1|token|session|roomCode|userAgent/i)
  await expect(page.locator('#paths')).toBeVisible()
  return log
}

test('Touch journal downloads a readable log offline and releases the file URL',async({browser,baseURL})=>{
  const page=await browser.newPage({baseURL,locale:'en-US',hasTouch:true,isMobile:true,viewport:{width:320,height:568}})
  page.on('pageerror',error=>{ throw error })
  try {
    await page.goto('./?note=PRIVATE-MARKER')
    await act(page,'solo').tap()
    await act(page,'start').tap()
    await page.locator('#road-goal .journal-key').tap()
    const button=page.getByRole('button',{name:'Export log'})
    await expect(button).toBeVisible()
    await page.evaluate(()=>{
      const revoke=URL.revokeObjectURL
      URL.revokeObjectURL=url=>{
        if(url.startsWith('blob:')) document.body.dataset.revoked='yes'
        revoke.call(URL,url)
      }
      sessionStorage.setItem('private','PRIVATE-MARKER')
    })
    await page.context().setOffline(true)
    for (const [width,height,t,r,b,l] of [[320,568,44,0,22,0],[568,320,0,32,17,32]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(insets=>{
        Object.entries(insets).forEach(([edge,px])=>document.documentElement.style.setProperty('--safe-'+edge,px+'px'))
      },{t,r,b,l})
      await expect(button).toBeInViewport({ratio:1})
      const box=(await button.boundingBox())!, resume=(await page.locator('#paths-close').boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.y).toBeGreaterThan(t)
      expect(box.x+box.width).toBeLessThan(resume.x)
      expect(resume.x+resume.width).toBeLessThan(width-r)
      await shot(page,'journal-'+width)
    }
    const log=await download(page,true)
    expect(log).toMatchObject({format:'commander-sim-journal-v1',mode:'solo',seat:1,
      worldSeed:expect.any(Number),hero:{hp:expect.any(Number)},company:{troops:expect.any(Number)}})
    expect(log.multiplayer).toBeUndefined()
    expect(log.diagnostics).toMatchObject({version:1,scope:'solo',startTick:0,
      current:{world:{army:expect.any(Number)},players:[{seat:1}]}})
    expect(Array.isArray(log.journal)).toBe(true)
    const release=await page.locator('meta[name=commander-release]').evaluateAll(nodes=>nodes[0]?.getAttribute('content'))
    if(release) expect(log.version+'/'+log.build).toBe(release)
    else expect(log.build).toBe('dev')
    await expect(page.locator('body')).toHaveAttribute('data-revoked','yes')
    await page.evaluate(()=>{ URL.createObjectURL=()=>{ throw new Error('PRIVATE-MARKER') } })
    await button.tap()
    await expect(page.locator('#toast')).toHaveText('Could not download log')
    await page.locator('#paths-close').tap()
    await expect(page.locator('#paths')).toBeHidden()
  } finally {
    await page.close()
  }
})

test('Guest log preserves player two and the rival caster without the invite or character names',async({browser,baseURL})=>{
  test.skip(!baseURL?.startsWith('http://127.0.0.1:'),'Local worker and signaling fixture')
  const host=await newPlayer(browser), guest=await newPlayer(browser,true)
  try {
    test.skip(!!await host.locator('meta[name=commander-release]').count(),'Local development worker only')
    await fixture(host,`
      battle.asCaptain(1,()=>{
        const guest=battle.heroes[0]
        if(!b.journey.join(guest,'shield')||!b.journey.join(guest,'archer'))throw new Error('Could not recruit guest escorts')
        b.journey.report({kind:'ally',name:'PRIVATE-MARKER'})
      })
      b.fight.warn('spell',0,h,battle.partner,72,4,1)
    `,351)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    await act(host,'friendlyFire').click()
    const code=await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await expect(guest.locator('#road-goal')).toBeVisible()
    await guest.keyboard.press('p')
    await expect(guest.locator('#paths-export')).toHaveText('导出日志')
    await shot(guest,'journal-guest')
    const log=await download(guest)
    expect(log).toMatchObject({seat:2,worldSeed:351,mode:'rival',company:{troops:2},multiplayer:{pingMs:expect.any(Number)}})
    expect(log.diagnostics).toMatchObject({scope:'guest',current:{players:[{seat:2,troops:2}]}})
    expect(log.diagnostics.current.world).toBeUndefined()
    expect(log.journal).toContainEqual(expect.objectContaining({kind:'ally'}))
    expect(log.nearby).toContainEqual(expect.objectContaining({source:'zone',kind:'spell',faction:'rival',seat:1}))
    expect(JSON.stringify(log)).not.toContain(code)
    await guest.keyboard.press('p')
    await expect(guest.locator('#paths')).toBeHidden()
    await host.keyboard.press('p')
    const own=await download(host)
    expect(own.diagnostics).toMatchObject({scope:'host',current:{players:[{seat:1}]}})
    expect(own.diagnostics.current.players).toHaveLength(1)
    expect(own.diagnostics.counts.ally).toBeUndefined()
  } finally {
    await guest.close()
    await host.close()
  }
})

test('A shared host can export both captains while the guest keeps playing',async({browser,baseURL})=>{
  test.skip(!baseURL?.startsWith('http://127.0.0.1:'),'Local signaling only')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await act(host,'expedition').click()
    const code=await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await expect(guest.locator('#road-goal')).toBeVisible()
    await host.keyboard.press('p')
    const log=await download(host)
    expect(log.diagnostics).toMatchObject({scope:'shared',startTick:0,current:{players:[{seat:1},{seat:2}]}})
    expect(log.diagnostics.samples[0].tick).toBe(0)
    await expect(guest.locator('#paths')).toBeHidden()
  }finally{
    await guest.close()
    await host.close()
  }
})
