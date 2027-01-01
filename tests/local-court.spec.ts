import { expect, test, type Page } from '@playwright/test'
import { act, fixture, observe, shot, signalFixture } from './players'

// Ashwick's first resident is the orchard's own farmer. Supply one gift and
// one delivery, leaving the resident, conversation and household untouched.
async function start(page: Page) {
  await fixture(page, `
    b.journey.opening.estate = {farms:[], rocks:{}, pack:{timber:2}, serial:0}
    b.journey.wealth.stores[1].stock = {fruit:3, steel:3}
    self.addEventListener('first-harvest', event => {
      const spouse = b.journey.peopleBook.families[0].spouse
      const ticks = (30 - spouse.worked) * 60 - battle.tick % 60 - event.detail
      for (let i = 0; i < ticks; i++) battle.advance(true)
      send()
    })
  `)
  await page.goto('/?world=settlements')
  await observe(page)
  await act(page,'start').click()
  await expect(page.locator('#road-use')).toBeVisible()
  expect(await household(page)).toMatchObject({favor:0, timber:2})
  return page.evaluate(() => window.observedBattle.basin!.frontier!.towns[1].life!.residents[0].name)
}

function household(page: Page) {
  return page.evaluate(() => {
    const j = window.observedBattle.basin!.journey!, f = j.people!.family
    return {
      favor:f?.bonds[100]?.favor ?? 0, timber:j.opening!.estate?.pack.timber ?? 0,
      dating:f?.dating?.person, spouse:f?.spouse?.person, service:f?.spouse?.service,
      worked:f?.spouse?.worked, fruit:j.wealth!.stores[j.seat].stock.fruit ?? 0,
    }
  })
}

async function family(page: Page) {
  await page.keyboard.press('b')
  await page.locator('.town-desk [data-town]').filter({hasText:/Ashwick|灰木村/}).click()
  await page.keyboard.press('h')
  await expect(page.locator('.family-page')).toBeVisible()
}

for (const locale of ['en-US','zh-CN']) test.describe('Local marriage · '+locale, () => {
  test.use({locale})
  test('A farmer can be courted from Family and delivers the promised Moonfruit', async ({ page }) => {
    const name = await start(page), cn = locale === 'zh-CN'
    const yieldText = cn ? '每 30 秒入库 1 月果' : '1 Moonfruit every 30s'
    const action = (key: string) => page.locator('[data-person-action="'+key+'"]')
    const confirm = page.locator('[data-desk=decision]')
    const pane = page.locator('.resident-preview')
    const benefit = pane.locator('.marriage-benefit')
    const selected = page.locator('[data-plan][aria-pressed=true]')
    const talk = async (favor: number) => {
      await family(page)
      await page.keyboard.press('x')
      const farmer = page.locator('[data-plan][data-craft=harvest][data-person="100"]')
      await expect(farmer).toContainText(cn ? '农民' : 'Farmer')
      await farmer.click()
      await expect(pane.locator('.people-title')).toContainText(name)
      await expect(pane.locator('.people-title')).toContainText((cn ? '好感 ' : 'Affection ')+favor+'/100')
      await expect(pane.locator('.spouse-town')).toContainText(cn ? '赤帆营' : 'Redwake')
      await expect(pane).toContainText(cn ? '心木' : 'Heartwood')
      await expect(benefit).toBeVisible()
      await expect(benefit).toContainText(yieldText)
      await expect(pane.locator('.royal-gift')).toHaveCount(0)
      if (favor === 0) await shot(page,'local-'+locale+'-profile')
      await page.locator('[data-visit="100"]').click()
      await expect(page.locator('[data-desk=residents]')).toHaveAttribute('aria-pressed','true')
      await expect(selected).toContainText(name)
      await expect(benefit).toContainText(yieldText)
    }

    await talk(0)
    await expect(action('date')).toHaveCount(0)
    await shot(page,'local-'+locale+'-chat')
    await action('visit').click()
    await expect.poll(() => household(page)).toMatchObject({favor:20, timber:2})
    await talk(20)
    await expect(action('gift')).toContainText(cn ? '赠 心木' : 'Give Heartwood')
    await action('gift').click()
    await expect.poll(() => household(page)).toMatchObject({favor:55, timber:1})

    await talk(55)
    await action('date').click()
    await expect(pane.locator('.people-confirm .marriage-benefit')).toContainText(yieldText)
    await confirm.click()
    await expect.poll(() => household(page)).toMatchObject({dating:100})
    await family(page)
    await expect(selected).toContainText(name)
    await expect(action('propose')).toBeDisabled()
    await page.locator('[data-desk=residents]').click()
    await page.locator('[data-plan]').filter({hasText:name}).click()
    await action('accept').click()
    await action('submit').click()
    await expect(pane).toContainText(cn ? '好感 95/100' : 'Affection 95/100')
    await expect(selected).toContainText(name)
    await action('propose').click()
    await expect(pane.locator('.people-confirm .marriage-benefit')).toContainText(yieldText)
    const details = pane.locator('.marriage-details')
    await details.locator('summary').click()
    await expect(details).toHaveJSProperty('open',true)
    await expect(details).toContainText(cn ? '遇袭' : 'under attack')
    await expect(details).toContainText(cn ? '库存已达 9' : '9 Moonfruit')
    await shot(page,'local-'+locale+'-proposal')
    await confirm.click()
    await expect.poll(() => household(page)).toMatchObject({
      favor:95, timber:0, spouse:{id:100, name, role:'local', craft:'harvest'}, service:0,
    })

    // Pause on the town desk. Run the live simulation up to one tick before
    // the first harvest so unrelated trade cannot count as the spouse's work.
    await family(page)
    await expect(pane.locator('.spouse-service')).toContainText(cn ? '+0 月果' : '+0 Moonfruit')
    await signalFixture(page,'first-harvest',1)
    await expect.poll(() => household(page)).toMatchObject({worked:29, service:0})
    const {fruit} = await household(page)
    await signalFixture(page,'first-harvest',0)
    await expect.poll(() => household(page)).toMatchObject({worked:30, service:1, fruit:fruit+1})
    await page.keyboard.press('Escape')
    await family(page)
    await expect(selected).toContainText(name)
    await expect(selected).toContainText(cn ? '伴侣' : 'Spouse')
    await expect(benefit).toBeVisible()
    await expect(benefit).toContainText(yieldText)
    await expect(pane.locator('.spouse-town')).toContainText(cn ? '赤帆营' : 'Redwake')
    await expect(pane.locator('.spouse-service')).toBeVisible()
    await expect(pane.locator('.spouse-service')).toContainText(cn ? '+1 月果' : '+1 Moonfruit')
    await expect(action('adopt')).toBeEnabled()
    await shot(page,'local-'+locale+'-married')
  })
})

test.describe('Family on a phone', () => {
  test.use({locale:'zh-CN', hasTouch:true, isMobile:true, viewport:{width:390,height:844}})
  test('Browsing a distant town offers travel only and the farmer remains reachable after rotation', async ({ page }) => {
    await page.goto('/?world=settlements')
    await act(page,'start').tap()
    await page.locator('[data-office=open]:visible').tap()
    await page.locator('.town-desk [data-town]').filter({hasText:'灰木村'}).tap()
    await page.locator('[data-desk=family]').tap()
    const pane = page.locator('.family-page')
    await pane.locator('[data-family=locals]').tap()
    await pane.locator('[data-family-town=prev]').tap()
    await expect(page.locator('[data-town][aria-pressed=true]')).toContainText('灰木村')
    await expect(pane.locator('[data-person="0"]')).toContainText('斥候')
    await expect(pane.locator('.marriage-benefit')).toContainText('每 30 秒获得 3 文明点')
    await expect(pane.locator('[data-person-action=track]')).toContainText('前往赤帆营')
    await expect(pane.locator('[data-visit],[data-person-action]:not([data-person-action=track])')).toHaveCount(0)
    await pane.locator('[data-family-town=next]').tap()
    await pane.locator('[data-person="100"]').tap()
    await pane.locator('.marriage-details summary').tap()
    await expect(pane.locator('.marriage-details')).toHaveJSProperty('open',true)
    const visit = pane.locator('[data-visit="100"]')
    for (const [width,height,top,right,bottom,left] of [[390,844,59,0,34,0],[844,390,0,44,21,44],[320,568,0,0,0,0]]) {
      await page.setViewportSize({width,height})
      await page.evaluate(insets => {
        for (const [edge,px] of Object.entries(insets)) document.documentElement.style.setProperty('--safe-'+edge,px+'px')
      },{t:top,r:right,b:bottom,l:left})
      await visit.scrollIntoViewIfNeeded()
      await expect(visit).toBeInViewport({ratio:1})
      const box = (await visit.boundingBox())!
      expect(box.x > left && box.y > top && box.x+box.width < width-right && box.y+box.height < height-bottom).toBe(true)
      const clipped = await pane.evaluate(root => [root,...root.querySelectorAll('button,.people-card,.marriage-details')]
        .filter(node => node.scrollWidth > node.clientWidth+1).map(node => node.textContent))
      expect(clipped).toEqual([])
      await shot(page,'local-phone-'+width)
    }
    await visit.tap()
    await expect(page.locator('[data-desk=residents]')).toHaveAttribute('aria-pressed','true')
    await expect(page.locator('[data-person-action=visit]')).toBeEnabled()
  })
})
