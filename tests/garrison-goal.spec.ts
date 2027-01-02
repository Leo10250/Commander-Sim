import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, state } from './players'

async function openWatch(page: Page, touch = false) {
  await expect(page.locator('#road-goal strong')).not.toBeEmpty()
  if (touch) await page.locator('#army-link').tap()
  else {
    await page.keyboard.press('Tab')
    await page.locator('[data-banner=army]').click()
  }
  const row = page.locator('[data-post="1"] .banner-watch')
  await expect(row).toBeVisible()
  return {
    row,
    target: row.locator('b'),
    caption: row.locator('small'),
    plus: row.getByRole('button', { name: /One more guard|增加守军/ }),
    minus: row.getByRole('button', { name: /One fewer guard|减少守军/ }),
    auto: row.getByRole('button', { name: /Restore automatic watch|恢复自动留守/ }),
  }
}

test('Rapid clicks set a future garrison, and minus still removes just one guard', async ({ page }) => {
  await page.goto('/?world=apprentices')
  await observe(page)
  await act(page, 'start').click()
  const { row, target, caption, plus, minus, auto } = await openWatch(page)
  const post = async () => (await state(page)).basin!.journey!.banners!.posts.find(p => p.town === 1)!
  const { minimum, capacity } = await post()
  const available = capacity!
  expect(available).toBeGreaterThan(minimum!)
  await expect(target).toHaveText(String(minimum))
  await expect(auto).toBeDisabled()

  // Send a burst of real mouse clicks without waiting for a worker reply between clicks.
  await plus.click({ clickCount: available - minimum! })
  await expect(target).toHaveText(String(available))
  await expect(plus).toBeEnabled()
  await plus.click({ clickCount: 7 })
  await expect(target).toHaveText(String(available + 7))
  await expect(row).toContainText('Garrison target')
  await expect(caption).toContainText('7 short')
  await expect.poll(post).toMatchObject({ minimum: available + 7, capacity: available, manual: true })
  await shot(page, 'garrison-short-en')
  await minus.click()
  await expect(target).toHaveText(String(available + 6))
  await expect(caption).toContainText('6 short')
  await expect.poll(post).toMatchObject({ minimum: available + 6 })
  await auto.click()
  await expect(target).toHaveText(String(minimum))
  await expect(caption).not.toContainText('short')
  await expect(auto).toBeDisabled()
  await expect.poll(post).toMatchObject({ minimum, manual: false })
})

test('A guest with no spare troops keeps an independent garrison target after rejoining', async ({ browser }) => {
  const host = await newPlayer(browser)
  const guest = await browser.newPage({
    locale: 'zh-CN', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
  })
  guest.on('pageerror', error => { throw error })
  try {
    await guest.goto('./')
    // Leave the guest's troops at the other town, with none available for Ashwick.
    await fixture(host, `
      deployTrial(battle, 'aldric')
      const army = b.journey.banners
      for (const u of b.units(0)) if (u.hp && u.captain === 1) army.post(u, 0)
      army.refresh()
    `, 351)
    await act(host, 'expedition').click()
    await act(guest, 'join').tap()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').tap()
    await act(guest, 'ready').tap()
    await act(host, 'start').click()
    const own = await openWatch(host)
    const before = await own.target.innerText()
    const { row, target, caption, plus, minus, auto } = await openWatch(guest, true)
    await expect(target).toHaveText('0')
    await expect(minus).toBeDisabled()
    await expect(plus).toBeEnabled()
    await plus.tap()
    await expect(target).toHaveText('1')
    await expect(caption).toHaveText('还缺 1 人')
    await plus.click({ clickCount: 10 })
    await expect(target).toHaveText('11')
    await expect(row).toContainText('驻守目标')
    await expect(caption).toContainText('还缺 11 人')
    await expect(plus).toBeEnabled()
    await expect(guest.locator('#banner-panel')).not.toHaveAttribute('aria-busy', 'true')
    const receipt = guest.locator('.command-receipt')
    await expect(receipt).toHaveText('目标已保存 · 新兵会自动补位')
    await expect(receipt).toBeInViewport({ ratio: 1 })
    expect(await receipt.evaluate(el => {
      const text = document.createRange()
      text.selectNodeContents(el)
      return new Set(Array.from(text.getClientRects(), rect => rect.top)).size
    })).toBeLessThanOrEqual(2)
    await expect(row).toBeInViewport({ ratio: 1 })
    expect(await row.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await shot(guest, 'garrison-short-zh')
    await expect(own.target).toHaveText(before)
    await expect(own.auto).toBeDisabled()

    await guest.reload()
    await openWatch(guest, true)
    await expect(target).toHaveText('11')
    await expect(caption).toContainText('还缺 11 人')
    await minus.tap()
    await expect(target).toHaveText('10')
    await expect(caption).toContainText('还缺 10 人')
    await auto.tap()
    await expect(target).toHaveText('0')
    await expect(auto).toBeDisabled()
    await expect(minus).toBeDisabled()
  } finally {
    await Promise.all([guest.close(), host.close()])
  }
})

test('A shared town unlocks watch planning on a phone even when neither captain has troops', async ({ browser }) => {
  test.skip(!!process.env.PLAY_URL, 'Local worker checkpoint')
  const host = await newPlayer(browser)
  const guest = await browser.newPage({
    locale: 'zh-CN', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
  })
  guest.on('pageerror', error => { throw error })
  try {
    await guest.goto('./')
    await fixture(host, `
      const town = b.frontier.towns[1]
      town.owner = b.sites[town.site].owner = 0
      town.orcs = false
      // A liberated town does not grant a second volunteer. Both rosters
      // are empty now and neither ruler has founded the kingdom yet.
      b.journey.opening.pledgedVolunteers.add(town.id)
      b.journey.banners.refresh()
    `, 351)
    await act(host, 'expedition').click()
    await act(guest, 'join').tap()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').tap()
    await act(guest, 'ready').tap()
    await act(host, 'start').click()
    await expect(guest.locator('#army-link')).toContainText('安排驻守')
    await expect(guest.locator('#force-live')).toBeHidden()
    await expect(guest.locator('button[data-order=charge]')).toBeHidden()
    await shot(guest, 'garrison-empty-zh')
    const mine = await openWatch(guest, true)
    await expect(guest.locator('#banner-panel .banner-actions')).toBeHidden()
    await expect(mine.target).toHaveText('0')
    await mine.plus.tap()
    await expect(mine.target).toHaveText('1')
    await expect(mine.caption).toHaveText('还缺 1 人')
    await expect(mine.row).toBeInViewport({ ratio: 1 })
    const send = '[data-banner^="reinforce/1/"]'
    await guest.locator(send).tap()
    await expect(guest.locator(send)).toHaveAttribute('aria-pressed','true')
    await expect(guest.locator(send)).toContainText('优先补足驻守目标')
    await shot(guest, 'garrison-first-order-zh')
    const other = await openWatch(host)
    await expect(other.target).toHaveText('0')
    await expect(other.auto).toBeDisabled()
    await expect(host.locator(send)).toHaveAttribute('aria-pressed','false')
  } finally {
    await Promise.all([guest.close(), host.close()])
  }
})
