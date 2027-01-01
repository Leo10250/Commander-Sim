import { expect, test, type Page } from '@playwright/test'
import { encodeLook, readLook, type LookKey } from '../src/game/appearance'
import { act, clearSkillHover, newPlayer, pair, stage } from './players'

const portrait = (page: Page, seat: 'blue' | 'red') => page.locator(`.two-seats .${seat} img`)
const choice = (page: Page, key: LookKey, value: number) =>
  page.locator(`#appearance input[name="${key}"][value="${value}"]`)

// Inspect each client's accepted world in the development build without adding
// test hooks to the shipped game. The guest sees themselves as captain zero.
async function watchHeroes(page: Page) {
  if (!await page.locator('script[src="/src/main.ts"]').count()) return false
  await page.evaluate(async () => {
    const module = '/src/view/world.ts'
    const { World } = await import(module)
    const accept = World.prototype.accept
    World.prototype.accept = function (f: import('../src/game/model').Frame) {
      document.body.dataset.heroes = String([f.heroes[0].look, (f.partner ?? f.heroes[1]).look])
      return accept.call(this, f)
    }
  })
  return true
}

test('Both captains can preview outfits before ready, rejoin and play with the same choices', async ({ browser }) => {
  const h = await newPlayer(browser), g = await newPlayer(browser, true)
  await g.setViewportSize({ width: 320, height: 568 })
  await act(h, 'expedition').click()
  const code = await h.locator('#room-code').innerText()
  await act(h, 'appearance').click()
  const before = await h.locator('.look-preview img').getAttribute('src')
  await choice(h, 'gender', 1).check()
  await choice(h, 'hair', 4).check()
  await choice(h, 'color', 5).check()
  const first = encodeLook({ ...readLook(), gender: 1, hair: 4, color: 5 })
  await expect(h.locator('.look-preview img')).toHaveAttribute('data-look', String(first))
  const hostArt = await h.locator('.look-preview img').getAttribute('src')
  expect(hostArt).not.toBe(before)
  await h.keyboard.press('Escape')
  await expect(act(h, 'appearance')).toBeFocused()
  await act(g, 'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await expect(portrait(g, 'blue')).toHaveAttribute('data-look', String(first))
  await expect(portrait(g, 'blue')).toHaveAttribute('src', hostArt!)
  await act(g, 'appearance').click()
  await expect(g.locator('#appearance')).toContainText('角色外观')
  const initial = readLook(Number(await g.locator('.look-preview img').getAttribute('data-look')))
  await choice(g, 'skin', 2).check()
  await choice(g, 'top', 3).check()
  await choice(g, 'legs', 4).check()
  await choice(g, 'boots', 1).check()
  const guest = String(encodeLook({ ...initial, skin: 2, top: 3, legs: 4, boots: 1 }))
  await expect(g.locator('.look-preview img')).toHaveAttribute('data-look', guest)
  await expect(portrait(h, 'red')).toHaveAttribute('data-look', guest)
  await expect(g.locator('#appearance button')).toBeInViewport()
  await expect(g.locator('.look-preview')).toBeInViewport()
  expect(await g.locator('#appearance').evaluate(el => el.scrollWidth <= el.clientWidth)).toBeTruthy()
  // Changing rules must leave an in-progress edit usable and the two seats distinct.
  await act(h, 'kingdoms').click()
  await expect(act(g, 'kingdoms')).toHaveAttribute('aria-checked', 'true')
  await expect(choice(g, 'boots', 1)).toBeChecked()
  await g.locator('#appearance button').click()
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await expect(act(g, 'appearance')).toHaveCount(0)
  // A stale preference from another tab cannot replace the rejoining guest.
  await g.evaluate(() => localStorage.setItem('commander-look', '0'))
  await g.reload()
  await expect(portrait(g, 'red')).toHaveAttribute('data-look', guest)
  await expect(portrait(g, 'blue')).toHaveAttribute('data-look', String(first))
  await expect(act(h, 'start')).toBeDisabled()
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await act(h, 'appearance').click()
  await choice(h, 'boots', 0).focus()
  await h.keyboard.press('ArrowRight')
  const host = encodeLook({ ...readLook(first), boots: 1 })
  await expect(portrait(g, 'blue')).toHaveAttribute('data-look', String(host))
  await h.locator('#appearance button').click()
  await expect(act(h, 'start')).toBeEnabled()
  const observed = await watchHeroes(h) && await watchHeroes(g)
  await act(h, 'start').click()
  for (const p of [h, g]) await stage(p, 'game')
  if (observed) {
    await expect(h.locator('body')).toHaveAttribute('data-heroes', [host, guest].join(','))
    await expect(g.locator('body')).toHaveAttribute('data-heroes', [guest, host].join(','))
  }
  await g.reload()
  await expect(g.locator('#road-goal')).toBeVisible()
  await clearSkillHover(h)
  await h.keyboard.press('Escape')
  await act(h, 'change').click()
  await act(h, 'endRound').click()
  for (const p of [h, g]) {
    await expect(portrait(p, 'blue')).toHaveAttribute('data-look', String(host))
    await expect(portrait(p, 'red')).toHaveAttribute('data-look', guest)
  }
  await g.close()
  await h.close()
})

test('PvP rejects invalid ready and look packets and keeps its loadout separate', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeDisabled()
  await g.selectOption('[data-pick=weapon]', 'bow')
  await act(g, 'appearance').click()
  await choice(g, 'hair', 3).check()
  const look = await g.locator('.look-preview img').getAttribute('data-look')
  await g.locator('#appearance button').click()
  await expect(g.locator('[data-pick=weapon]')).toHaveValue('bow')
  await expect(g.locator('.mannequin img')).toHaveAttribute('data-look', look!)
  await expect(portrait(h, 'red')).toHaveAttribute('data-look', look!)
  // Submit one bad vote followed by a valid new preview over the same ordered
  // channel. By the time that preview arrives the invalid vote was discarded.
  await g.evaluate(() => {
    const send = RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send = function (data: unknown) {
      if (typeof data === 'string') {
        const msg = JSON.parse(data)
        if (msg.type === 'ready' && msg.value) {
          RTCDataChannel.prototype.send = send
          for (const look of [-1, 1.5, 1000000, '23', null]) {
            Reflect.apply(send, this, [JSON.stringify({ ...msg, look })])
            Reflect.apply(send, this, [JSON.stringify({ ...msg, type: 'look', look })])
          }
          Reflect.apply(send, this, [JSON.stringify({ ...msg, type: 'look', look: 23 })])
          return
        }
      }
      Reflect.apply(send, this, [data])
    }
  })
  await act(g, 'ready').click()
  await expect(portrait(h, 'red')).toHaveAttribute('data-look', '23')
  await expect(act(h, 'start')).toBeDisabled()
  await act(g, 'ready').click()
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await expect(portrait(h, 'red')).toHaveAttribute('data-look', look!)
  const observed = await watchHeroes(h) && await watchHeroes(g)
  await act(h, 'start').click()
  for (const page of [h, g]) {
    await stage(page, 'game')
    if (observed) await expect(page.locator('body')).toHaveAttribute('data-heroes', '0,' + look)
  }
  await g.close()
  await h.close()
})
