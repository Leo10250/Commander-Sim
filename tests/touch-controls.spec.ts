import { expect, test, type Locator } from '@playwright/test'
import { act, fixture, observe } from './players'

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

async function finger(control: Locator, id: number, offset = 0) {
  const box = (await control.boundingBox())!
  return { id, x: Math.round(box.x + box.width / 2) + offset, y: Math.round(box.y + box.height / 2) }
}

test('a rider can steer and breathe fire together, release both and land by touch', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium' || !!process.env.PLAY_URL, 'Multi-touch input uses Chromium and a local checkpoint')
  // Keep Ember over open ground so a stockade cannot knock the rider off.
  await fixture(page, `
    deployTrial(battle,'rider')
    h.x=b.journey.home.x+240; h.y=b.journey.home.y; h.invuln=999
    Object.assign(b.journey.dragon.ally,{x:h.x,y:h.y})
    blue.horn=100
    b.survey[0].refresh(b,0)
  `, 351)
  await page.goto('./')
  await observe(page)
  await act(page, 'solo').tap()
  await act(page, 'start').tap()
  const fire = page.locator('.dragon-controls [data-deck=attack]')
  await expect(fire).toBeVisible()
  const stick = await finger(page.locator('.stick'), 1, 28)
  const attack = await finger(fire, 2)
  const screen = await page.context().newCDPSession(page)
  const x = await page.evaluate(() => window.observedBattle.heroes[0].x)
  await screen.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [stick, attack] })
  await page.waitForFunction(start => {
    const { heroes, basin } = window.observedBattle
    return heroes[0].x > start + 24 && (basin?.journey?.dragon.jet?.x ?? 0) > heroes[0].x
  }, x)
  await screen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => !window.observedBattle.heroes[0].moving && !window.observedBattle.basin?.journey?.dragon.jet)
  await page.locator('#wing-gust').tap()
  await page.waitForFunction(() => window.observedBattle.heroes[0].bash > 0)
  await page.locator('#wing-dash').tap()
  await page.waitForFunction(() => window.observedBattle.heroes[0].dash > 0)
  await page.locator('#wing-call').tap()
  await page.waitForFunction(() => window.observedBattle.heroes[0].horn > 0)
  await page.locator('#road-use').tap()
  const sword = page.locator('[data-skill=attack]')
  await expect(sword).toBeVisible()
  await expect(fire).toBeHidden()
  await screen.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await finger(sword, 3)] })
  await page.waitForFunction(() => ['windup', 'heavy'].includes(window.observedBattle.heroes[0].act))
  await screen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await page.waitForFunction(() => window.observedBattle.heroes[0].act === 'idle')
})

test('a second finger cannot steal movement and interrupted touches stop independently', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Local battle observation')
  await page.goto('./?dragon=rider')
  await observe(page)
  await act(page, 'start').tap()
  const stick = page.locator('.stick'), fire = page.locator('.dragon-controls [data-deck=attack]')
  await expect(fire).toBeVisible()
  // Fly west, away from the stockade.
  const left = await finger(stick, 1, -28)
  const touch = (pointerId: number, clientX = left.x) => ({
    pointerType: 'touch', pointerId, clientX, clientY: left.y, bubbles: true,
  })
  await stick.dispatchEvent('pointerdown', touch(1))
  await stick.dispatchEvent('pointerdown', touch(2, left.x + 56))
  await stick.dispatchEvent('pointerup', touch(2))
  await fire.dispatchEvent('pointerdown', touch(3))
  await page.waitForFunction(() => {
    const { heroes, basin } = window.observedBattle
    return heroes[0].moving && (basin?.journey?.dragon.jet?.x ?? Infinity) < heroes[0].x
  })
  await fire.dispatchEvent('lostpointercapture', touch(3))
  await page.waitForFunction(() => window.observedBattle.heroes[0].moving && !window.observedBattle.basin?.journey?.dragon.jet)
  await stick.dispatchEvent('pointercancel', touch(1))
  await page.waitForFunction(() => !window.observedBattle.heroes[0].moving)
  await stick.dispatchEvent('pointerdown', touch(4))
  await fire.dispatchEvent('pointerdown', touch(5))
  await page.waitForFunction(() => window.observedBattle.basin?.journey?.dragon.jet)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.locator('.head [data-act=resume]').tap()
  await page.waitForFunction(() => !window.observedBattle.heroes[0].moving && !window.observedBattle.basin?.journey?.dragon.jet)
  for (const [width, height] of [[320, 568], [568, 320], [844, 390], [768, 1024]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => {
      const insets = innerWidth < innerHeight ? [47, 0, 34, 0] : [0, 44, 21, 44]
      for (const [i, key] of ['t','r','b','l'].entries())
        document.documentElement.style.setProperty('--safe-' + key, insets[i] + 'px')
    })
    const controls = page.locator('.stick,.dragon-controls button,#road-use,[data-order=follow]')
    await expect(controls).toHaveCount(7)
    await expect.poll(() => controls.evaluateAll(nodes => nodes.every(node => {
      const r = node.getBoundingClientRect()
      return r.width >= 44 && r.height >= 40 && node.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))
    }))).toBe(true)
  }
  await page.locator('#wing-gust').tap()
  await expect(page.locator('#wing-gust')).toHaveClass(/resting/)
})

test('the town desk, kingdom projects and close button work without a keyboard', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Local campaign checkpoint')
  await page.goto('./?world=aldric')
  await act(page, 'start').tap()
  await page.locator('[data-office=open]:visible').tap()
  const desk = page.locator('#road-modal .town-desk')
  await desk.locator('.construction-header [data-desk=office]').tap()
  await expect(desk.locator('#office')).toBeVisible()
  await desk.locator('.construction-header [data-desk=town]').tap()
  await desk.locator('[data-road=close]').tap()
  await expect(desk).toBeHidden()
  await expect(page.locator('.stick')).toBeVisible()
})

test('the Kingsford charge order stays clear of the attack button in landscape', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Local battle checkpoint')
  await page.setViewportSize({ width: 844, height: 390 })
  await page.goto('./?world=ford')
  await act(page, 'start').tap()
  const charge = page.locator('[data-order=charge]')
  await charge.tap()
  await expect(charge).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-act=inspect]').tap()
  await page.locator('[data-browse=Escape]').tap()
  await expect(page.locator('#skill-info')).toBeHidden()
})
