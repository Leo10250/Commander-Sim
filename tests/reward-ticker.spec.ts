import { expect, test } from '@playwright/test'

// Change authoritative balances after the first snapshot so the real worker,
// projection and HUD all participate. This route only exists in Vite tests.
for(const locale of ['en-US','zh-CN'])test('The field shows signed market changes once · '+locale,async({browser})=>{
  const cn=locale==='zh-CN'
  const page=await browser.newPage({locale,viewport:cn?{width:844,height:390}:{width:1280,height:760}})
  const errors:string[]=[]
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    const hook=/battle\.advance\(solo\);?/
    expect(source).toMatch(hook)
    await route.fulfill({response,body:source.replace(hook,`$&;
      if(!self.tickerFixture){
        self.tickerFixture=battle.tick
      } else if(battle.tick===self.tickerFixture+60){
        const j=battle.basin.journey
        j.wealth.crown.coins-=2
        j.opening.estate??={pack:{},farms:[],rocks:{},serial:0}
        j.opening.estate.pack.steel=1
        j.report({kind:'market',town:0,good:'steel',count:1,paid:2})
      }`)})
  })
  await page.goto('/?world=connected')
  await page.locator('[data-act=start]').first().click()
  const ticker=page.locator('#reward-ticker')
  await expect(ticker).toContainText(cn?'日钢 +1':'Sunsteel +1')
  await expect(ticker).toContainText(cn?'金币 −2':'Coins −2')
  await expect(ticker.locator('[data-tone=trade]')).toHaveCount(1)
  await expect(ticker).toHaveCSS('pointer-events','none')
  const box=await ticker.boundingBox()
  expect(box&&box.y>0&&box.y+box.height<page.viewportSize()!.height).toBeTruthy()
  expect(box!.height).toBeLessThan(page.viewportSize()!.height*.27)
  if(process.env.PLAY_SHOTS)await page.screenshot({path:'.local/ticker-'+locale+'.png'})
  await expect(ticker).not.toContainText(cn?'日钢 +1':'Sunsteel +1',{timeout:10000})
  expect(errors).toEqual([])
  await page.close()
})
