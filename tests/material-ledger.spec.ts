import { expect, test } from '@playwright/test'
import { act, shot } from './players'

test('All eight balances fit on a laptop, with direct routes independent of the selected ware',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Local campaign checkpoint')
  await page.setViewportSize({width:1024,height:720})
  await page.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),raw=await response.text(),start='last.fill(0)'
    expect(raw).toContain(start)
    await route.fulfill({response,body:raw.replace(start,`{
      const b=battle.basin,j=b.journey,o=j.opening,t=b.frontier.towns[o.project.town],h=battle.heroes[0]
      h.x=t.x;h.y=t.y
      j.wealth.stores[t.id].stock={steel:6,fruit:3}
      o.estate={farms:[],rocks:{},pack:{fruit:1},serial:0}
      b.survey[0].refresh(b,0)
    }
    ${start}`)})
  })
  await page.goto('/?world=frontier')
  await act(page,'start').click()
  await expect(page.locator('#road-goal')).toBeVisible()
  await page.keyboard.press('b')
  await page.locator('[data-desk=supplies]').click()
  const pane=page.locator('.supplies-page'),rows=pane.locator('[data-ware]')
  const timber=pane.locator('[data-ware=timber]'),guide=pane.locator('[data-guide=timber]')
  await expect(rows).toHaveCount(8)
  await expect(pane.locator('[data-ware=fruit]')).toContainText('Pack 1')
  await expect(timber).toHaveAttribute('data-missing','true')
  await expect(timber).toContainText('Need ×1')
  await expect(guide).toHaveAccessibleName(/Guide.*Heartwood/)
  await expect(pane.locator('[data-ware] button')).toHaveCount(0)
  await shot(page,'ledger-laptop')
  await expect(rows.last()).toBeInViewport({ratio:1})
  await pane.locator('[data-ware=steel]').click()
  await expect(page.locator('[data-desk=confirm]')).toContainText('Buy 1')
  for(const [width,height] of [[390,844],[320,568],[844,390]]){
    await page.setViewportSize({width,height})
    expect(await pane.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(3)
    await rows.last().scrollIntoViewIfNeeded()
    await expect(rows.last()).toBeInViewport()
    await shot(page,'ledger-'+width)
  }
  await page.setViewportSize({width:390,height:844})
  await guide.scrollIntoViewIfNeeded()
  await shot(page,'ledger-mobile')
  await guide.click()
  await expect(pane).toBeHidden()
  await expect(page.locator('#road-goal')).toContainText(/Heartwood|tree/)
  await shot(page,'ledger-guided')
})
