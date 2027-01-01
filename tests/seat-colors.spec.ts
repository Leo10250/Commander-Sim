import { expect, test, type Locator, type Page } from '@playwright/test'
import { act, clearSkillHover, newPlayer, stage } from './players'

const colors = ['rgb(40, 116, 255)', 'rgb(255, 228, 43)']
async function badge(root: Locator, seat: number) {
  const number = root.locator('.seat-number')
  await expect(number).toHaveText(`${seat + 1}P`)
  await expect(number).toHaveCSS('background-color', colors[seat])
}

async function seats(page: Page, own: number) {
  const rows = page.locator('.coop-lobby .seat')
  await badge(rows.nth(0), 0)
  await badge(rows.nth(1), 1)
  await badge(page.locator('.seat[aria-current=true]'), own)
  await expect(page.locator('.coop-lobby')).not.toContainText(/红方|蓝方|\bRed\b/)
}

// Inspect the portrait pixels too. Matching outfits used to share one cached image.
async function portraitColors(image: Locator, seat: number) {
  const swatches = await image.evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0)
    const { data } = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight)
    const pixels = new Set<number>()
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 255) pixels.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
    }
    return [pixels.has(0x2874ff), pixels.has(0xffe42b)]
  })
  expect(swatches).toEqual([seat === 0, seat === 1])
}

test('expedition seats keep their numbers and colors across outfits, rules, readiness and reconnect', async ({ browser }) => {
  const h = await newPlayer(browser), g = await newPlayer(browser, true)
  await g.setViewportSize({ width: 375, height: 667 })
  await g.evaluate(() => localStorage.setItem('commander-look', '0'))
  await act(h, 'expedition').click()
  const code = await h.locator('#room-code').innerText()
  await seats(h, 0)
  await act(g, 'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  for (const [own, p] of [h, g].entries()) {
    await seats(p, own)
    const portraits = p.locator('.coop-lobby .seat-portrait img')
    for (const n of [0, 1]) {
      await expect(portraits.nth(n)).toHaveAttribute('data-look', '0')
      await portraitColors(portraits.nth(n), n)
    }
    await act(p, 'appearance').click()
    await badge(p.locator('#appearance-title'), own)
    await portraitColors(p.locator('.look-preview img'), own)
    if (own === 1) {
      await p.locator('#appearance input[name=top][value="3"]').check()
      await portraitColors(p.locator('.look-preview img'), own)
      const updated = await p.locator('.look-preview img').getAttribute('src')
      await expect(h.locator('.coop-lobby .seat-portrait img').nth(1)).toHaveAttribute('src', updated!)
    }
    await p.locator('#appearance button').click()
  }
  for (const rule of ['kingdoms', 'friendlyFire']) {
    await act(h, rule).click()
    await expect(act(g, rule)).toHaveAttribute('aria-checked', 'true')
    await seats(h, 0)
    await seats(g, 1)
  }
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await seats(g, 1)
  await expect(g.locator('.seat[aria-current=true] b')).toHaveText('你')
  await act(h, 'start').click()
  for (const p of [h, g]) {
    await stage(p, 'game')
    await expect(p.locator('#road-goal')).toBeVisible()
  }
  const url = g.url()
  await g.goto('about:blank')
  await expect(h.locator('#panel-heading')).toHaveText('Reconnecting…')
  await badge(h.locator('#room-role'), 0)
  await g.goto(url)
  for (const [own, p] of [h, g].entries()) {
    await stage(p, 'game')
    await expect(p.locator('#road-goal')).toBeVisible()
    await expect(p.locator('#veil')).toBeHidden()
    await clearSkillHover(p)
    await p.keyboard.press('Escape')
    await badge(p.locator('#room-role'), own)
    await expect(p.locator('#room-role')).toContainText(own ? '访客' : 'Host')
    await act(p, 'resume').click()
  }
  await Promise.all([h.close(), g.close()])
})
