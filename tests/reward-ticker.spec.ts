import { expect, test } from '@playwright/test'
import { MID } from '../src/game/model'
import { act, fixture, setSize, shot } from './players'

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
  await page.keyboard.press('p')
  await expect(page.locator('#paths')).toBeVisible()
  await expect(ticker).toBeHidden()
  await page.keyboard.press('p')
  await expect(page.locator('#paths')).toBeHidden()
  await page.keyboard.press('m')
  await expect(page.locator('#overview')).toBeVisible()
  await expect(ticker).toBeHidden()
  await page.keyboard.press('Escape')
  await expect(page.locator('#overview')).toBeHidden()
  await expect(ticker).not.toContainText(cn?'日钢 +1':'Sunsteel +1',{timeout:10000})
  expect(errors).toEqual([])
  await page.close()
})

for (const touch of [false, true]) for (const locale of ['en-US', 'zh-CN'])
test(`Rewards leave the building controls clear on ${touch ? 'touch' : 'desktop'} · ${locale}`, async ({ browser }) => {
  const page = await browser.newPage({
    locale, hasTouch: touch, isMobile: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 },
  })
  try {
    await page.goto('./')
    await act(page, 'solo').click()
    await setSize(page, 100)
    await fixture(page, `
      b.creatures = []
      const site = b.sites[0]
      site.owner = 0
      blue.rally = 0
      const plot = { x: site.x + (site.x > ${MID.x} ? 94 : -94), y: site.y + 112 }
      b.land.add(0, 0, 'barracks', plot, true)
      Object.assign(h, plot)
    `, 351)
    await act(page, 'start').click()
    await expect(page.locator('.timer')).toHaveText(/^19:/)
    if (touch) await act(page, 'edit').tap()
    else {
      await page.mouse.move(0, 0)
      await page.keyboard.press('x')
    }
    await expect(act(page, 'interact')).toContainText(locale === 'zh-CN' ? '拆除' : 'Demolish')
    const sizes = touch ? [[390, 844], [320, 568], [844, 390], [568, 320]] : [[1280, 800], [1512, 982], [1024, 640], [768, 480]]
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      const safe = !touch ? [0, 0, 0, 0] : width < height ? [47, 0, 34, 0] : [0, 44, 21, 44]
      await page.evaluate(async (safe) => {
        for (const [i, key] of ['t', 'r', 'b', 'l'].entries())
          document.documentElement.style.setProperty('--safe-' + key, safe[i] + 'px')
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      }, safe)
      const ticker = page.locator('#reward-ticker:has(div:visible)')
      const issues = await ticker.evaluate((region, [top, right, bottom, left]) => {
        const errors: string[] = []
        const prompts = document.querySelectorAll('#survey, .context, [data-act=edit]')
        if (prompts.length !== 3) errors.push('missing building control')
        const anchors = document.querySelectorAll('.score-stack > *, .world-panel, .orders, .fighter, .mini, .stick, #build-launch, .hudtools')
        const boxes = [...prompts, ...region.children]
        for (const [i, item] of boxes.entries()) {
          const r = item.getBoundingClientRect()
          const name = item.id || item.getAttribute('data-act') || 'reward'
          if (item.matches('button') && !item.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
            errors.push(name + ' unreachable')
          if (r.left <= left || r.top <= top || r.right >= innerWidth - right || r.bottom >= innerHeight - bottom)
            errors.push(name + ' outside safe area')
          for (const control of [...boxes.slice(i + 1), ...anchors]) {
            const box = control.getBoundingClientRect()
            if (Math.min(r.right, box.right) > Math.max(r.left, box.left) &&
                Math.min(r.bottom, box.bottom) > Math.max(r.top, box.top))
              errors.push(name + ' overlaps ' + (control.id || control.className || 'reward'))
          }
        }
        return errors
      }, safe)
      await shot(page, `ticker-edit-${locale}-${width}`)
      expect.soft(issues, `${width}×${height}`).toEqual([])
    }
    if (touch) await page.locator('#survey').tap()
    else await page.keyboard.press('b')
    const office = page.locator('#office')
    await expect(office).toBeVisible()
    await expect(page.locator('.interactions')).toBeHidden()
    const rewards = page.locator('#reward-ticker > div:visible')
    await expect(rewards.first()).toBeInViewport({ ratio: 1 })
    const panel = (await office.boundingBox())!
    // Income can replace the entire row between reads. Measure all live rows together.
    await expect.poll(() => rewards.evaluateAll(rows =>
      rows.length ? Math.min(...rows.map(row => row.getBoundingClientRect().left)) : -1,
    )).toBeGreaterThan(panel.x + panel.width)
    await shot(page, `ticker-office-${locale}-${touch ? 'touch' : 'desktop'}`)
    if (touch) {
      expect(panel.x).toBeGreaterThan(44)
      expect(panel.y).toBeGreaterThan(0)
      expect(panel.y + panel.height).toBeLessThan(320 - 21)
      const last = office.locator('button:visible:enabled').last()
      await last.scrollIntoViewIfNeeded()
      await last.tap({ trial: true })
      await shot(page, `ticker-office-end-${locale}`)
    }
  } finally {
    await page.close()
  }
})
