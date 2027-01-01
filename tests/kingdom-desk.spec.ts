import { expect, test, type Locator, type Page } from '@playwright/test'
import { configureWorld } from '../src/game/atlas'
import { layout } from '../src/game/rampart'
import { act, fixture, shot } from './players'

test.use({ locale: 'zh-CN', viewport: { width: 1080, height: 756 } })

const visible = { ratio: 0.98 }

async function repairs(page: Page) {
  test.skip(!!process.env.PLAY_URL, 'Local campaign checkpoint')
  page.on('pageerror', error => { throw error })
  // Westforge has a forge, a castle and a complete circuit of gates and walls.
  const seed = 351
  // The fixture starts a new campaign. Match its expanded survey so the
  // gate actually sits on the first wall segment and spawns a full circuit.
  configureWorld(seed, true, true)
  const gate = layout(4, 0)!.edges[0]
  await fixture(page, `
    deployTrial(battle, 'aldric')
    blue.surveyed = 63
    blue.era = 2
    b.land.request(0, { site: -1, raised: 0, slot: -1, serial: 0, action: 'repairOff' })
    const site = b.sites[4]
    b.land.add(0, 4, 'castle', { x: site.x, y: site.y - 118 }, true)
    b.land.occupy(4, 0)
    b.frontier.towns.find(t => t.site === 4).owner = 0
    b.land.add(0, 4, 'smith', { x: site.x + 120, y: site.y }, true)
    b.land.add(0, 4, 'gate', ${JSON.stringify(gate)}, true)
    for (const p of b.buildings) if (p.site === 4) p.hp -= 80
  `, seed)
  await page.goto('./')
  await act(page, 'solo').click()
  await act(page, 'start').click()
  await expect(page.locator('#road-goal')).toBeVisible()
  await page.keyboard.press('b')
  await page.locator('[data-desk=office]').click()
  const desk = page.locator('#road-modal .kingdom-desk')
  const office = desk.locator('#office')
  const choose = (key: string) => office.locator(`[data-office="${key}"]`).click()
  await choose('tab/service')
  await choose('site/4')
  await choose('tab/service')
  const rows = office.locator('.work-rows button')
  await rows.filter({ hasText: '锻造坊' }).click()
  return { desk, office, rows }
}

test('the whole kingdom desk scrolls the repair list', async ({ page }) => {
  const { desk, office, rows } = await repairs(page)
  const first = rows.first(), last = rows.last()
  await shot(page, 'kingdom-repairs')
  await expect(rows).toHaveCount(13)
  await expect(office.locator('.work-banner')).toContainText('13 处待修')
  await expect(rows.filter({ hasText: '锻造坊' })).toContainText('耐久 920/1000')
  // At least eight repair choices (four full rows in the two-column layout).
  for (let i = 0; i < 8; i++) await expect(rows.nth(i)).toBeInViewport(visible)

  // Use a window shorter than the list so each direction must move the sheet.
  await page.setViewportSize({ width: 1080, height: 350 })
  await shot(page, 'kingdom-short')
  const wheel = async (target: Locator, delta: number) => {
    const destination = delta > 0 ? last : first
    await expect(target).toBeInViewport(visible)
    await target.hover()
    await expect(destination).not.toBeInViewport(visible)
    await page.mouse.wheel(0, delta)
    await expect(destination).toBeInViewport(visible)
  }
  await wheel(office.locator('.work-site'), 1000)
  await wheel(office.locator('.work-insight'), -1000)
  await wheel(office.locator('[data-office="site/4"]'), 1000)
  await wheel(last, -1000)
  await wheel(desk.locator('.construction-header'), 1000)

  const name = await last.locator('span').innerText()
  await last.click()
  await expect(office.locator('.work-insight')).toContainText(name)
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowDown')
  await expect(first).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toBeInViewport(visible)
  await expect(last).not.toBeInViewport(visible)
  await page.keyboard.press('ArrowUp')
  await expect(last).toHaveAttribute('aria-pressed', 'true')
  await expect(last).toBeInViewport(visible)
  await expect(office.locator('.work-insight')).toContainText(name)
  await shot(page, 'kingdom-last')
})

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('swiping the site summary reaches the last wall', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Touch gestures use the Chromium input protocol')
    const { office, rows } = await repairs(page)
    await shot(page, 'kingdom-touch')
    const last = rows.last()
    await expect(last).not.toBeInViewport(visible)
    const site = office.locator('.work-site')
    await expect(site).toBeInViewport(visible)
    const box = (await site.boundingBox())!
    const screen = await page.context().newCDPSession(page)
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await screen.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    for (let y = point.y - 20; y > 10; y -= 20)
      await screen.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y }] })
    await screen.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(last).toBeInViewport(visible)
    await last.tap()
    await expect(last).toHaveAttribute('aria-pressed', 'true')
    await shot(page, 'kingdom-touch-end')

    await page.setViewportSize({ width: 568, height: 320 })
    await expect(office.locator('.work-bottom')).toBeVisible()
    await expect.poll(() => last.evaluate(el => {
      const actions = el.closest('#office')!.querySelector('.work-bottom')!
      return actions.getBoundingClientRect().top - el.getBoundingClientRect().bottom
    })).toBeGreaterThanOrEqual(-1)
  })
})
