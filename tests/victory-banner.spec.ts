import { expect, test, type Page } from '@playwright/test'
import { configureWorld } from '../src/game/atlas'
import { CAMPS } from '../src/game/model'
import { act, fixture, newPlayer, observe, shot, signalFixture, stage, state } from './players'

// Deliver the final hit only once the player is on the field. The real
// worker still settles the war, projects each seat and saves the result.
async function siege(page:Page) {
  const seed=351
  configureWorld(seed,true,true)
  await fixture(page,`
    // fixture seeds the battle. The campaign slot must use the same world.
    msg.scenario.seed=b.worldSeed
    const camp=${JSON.stringify(CAMPS[1])}
    self.addEventListener('last-hit',event=>{
      const attacker=battle.partner??h
      Object.assign(attacker,{x:camp.x-110,y:camp.y+68,invuln:90})
      b.survey[0].refresh(b,0)
      battle.exposed[1]=true
      battle.campHit(1,90000,attacker)
      for(let i=0;i<event.detail;i++)b.deeds.achieve('quest',i)
    },{once:true})
  `,seed)
}

async function screen(page:Page,width:number,height:number) {
  const safe=width<height?[47,0,34,0]:[0,44,21,44]
  await page.setViewportSize({width,height})
  await page.evaluate(insets=>{
    for(const [i,side] of ['t','r','b','l'].entries())
      document.documentElement.style.setProperty('--safe-'+side,insets[i]+'px')
  },safe)
  return safe
}

for(const mobile of [false,true])test.describe('Campaign victory · '+(mobile?'zh-CN touch':'en-US desktop'),()=>{
  test.use({locale:mobile?'zh-CN':'en-US',isMobile:mobile,hasTouch:mobile,
    reducedMotion:mobile?'reduce':'no-preference'})
  test('the keep is playable and the live celebration never replays from a save',async({page})=>{
    page.on('pageerror',error=>{throw error})
    await siege(page)
    await page.goto('./')
    await observe(page)
    if(mobile)await screen(page,390,844)
    await act(page,'solo').click()
    await act(page,'start').click()
    await expect(page.locator('#road-goal')).toBeVisible()
    const banner=page.locator('#victory-banner')
    await expect(banner).toBeHidden()
    await signalFixture(page,'last-hit')
    const title=mobile?'大获全胜！':'Victory!'
    const keep=mobile?'王城':"King's Keep"
    await expect(banner.locator('strong')).toHaveText(title)
    await expect(banner).toContainText(mobile?'王城已归我方':"King's Keep is yours")
    await expect(banner).toHaveCSS('pointer-events','none')
    await expect(page.locator('#warning')).toBeHidden()
    await expect(page.locator('#reward-ticker')).not.toContainText(mobile?'独立城镇':'Independent towns')
    await expect(page.locator('#road-receipt')).toBeHidden()
    const won=await state(page)
    expect(won.outcome).toBeNull()
    expect(won.basin!.frontier!.towns.find(t=>t.royalCamp)).toMatchObject({...CAMPS[1],owner:0})
    if(mobile)expect(await banner.evaluate(el=>el.getAnimations({subtree:true}).length)).toBe(0)
    await expect.poll(async()=>(await state(page)).tick).toBeGreaterThan(won.tick+25)
    for(const [width,height] of mobile?[[390,844],[844,390],[320,568],[568,320]]:[[1280,760]]){
      const [top,right,bottom,left]=mobile?await screen(page,width,height):[0,0,0,0]
      const box=(await banner.boundingBox())!
      expect(box.x).toBeGreaterThan(left)
      expect(box.y).toBeGreaterThan(top)
      expect(box.x+box.width).toBeLessThan(width-right)
      expect(box.y+box.height).toBeLessThan((height-bottom+top)/2)
      await shot(page,'victory-'+width)
    }
    await expect(banner).toBeHidden()
    await expect(page.locator('#road-receipt')).not.toContainText(title)
    await expect(page.locator('#reward-ticker')).toContainText(mobile?'文明点':'Civilization points')
    if(mobile)await screen(page,390,844)
    await page.keyboard.press('m')
    await expect(page.locator('#overview .chart-camps')).toContainText(mobile?'敌国已败':'Rival defeated')
    await page.keyboard.press('Escape')
    await page.keyboard.press('b')
    const town=page.locator('.town-desk [data-town]').filter({hasText:keep})
    await town.click()
    await expect(town).toHaveAttribute('aria-pressed','true')
    await shot(page,mobile?'victory-desk-zh':'victory-desk-en')
    await page.keyboard.press('Escape')
    await act(page,'pause').click()
    await act(page,'saveLeave').click()
    await act(page,'continueKingdom').click()
    await expect(page.locator('#road-goal')).toBeVisible()
    await expect(banner).toBeHidden()
    await expect(page.locator('#road-receipt')).not.toContainText(title)
    await page.keyboard.press('b')
    await expect(town).toBeVisible()
  })
})

test('A promotion earned with the last hit waits for the victory banner',async({page})=>{
  await siege(page)
  await page.goto('./')
  await act(page,'solo').click()
  await act(page,'start').click()
  await expect(page.locator('#road-goal')).toBeVisible()
  await signalFixture(page,'last-hit',2)
  const skills=page.locator('#armory.quick-skills')
  await expect(page.locator('#victory-banner')).toBeVisible()
  await expect(skills).toBeHidden()
  await expect(skills).toBeVisible()
  await expect(page.locator('#victory-banner')).toBeHidden()
})

test('Only the conquering ruler claims the keep, with no repeat on reconnect',async({browser})=>{
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try {
    await siege(host)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    const code=await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    for(const page of [host,guest]){
      await stage(page,'game')
      await expect(page.locator('#road-goal')).toBeVisible()
    }
    await signalFixture(host,'last-hit')
    const banner=guest.locator('#victory-banner')
    await expect(banner).toContainText('王城已归我方')
    await expect(host.locator('#victory-banner')).toContainText("2P took King's Keep")
    await shot(guest,'victory-guest')
    await shot(host,'victory-host')
    await guest.reload()
    await stage(guest,'game')
    await expect(guest.locator('#road-goal')).toBeVisible()
    await expect(banner).toBeHidden()
    await guest.keyboard.press('b')
    await expect(guest.locator('.town-desk [data-town]')).toContainText('王城')
  }finally{
    await guest.close()
    await host.close()
  }
})
