import { expect, test } from '@playwright/test'
import { act } from './players'

test('auto-attack updates the focused control without rewriting unchanged HUD attributes', async ({ page }) => {
  await page.goto('./')
  await act(page, 'solo').click()
  await act(page, 'start').click()
  const auto = page.locator('#hud [data-act=auto]')
  await expect(auto).toHaveAccessibleName('Auto-attack Off')
  await auto.focus()

  // Activating Auto renders the current snapshot again, before the next worker message.
  const repeated = await auto.evaluate((button: HTMLButtonElement) => {
    const observer = new MutationObserver(() => {})
    observer.observe(document.querySelector('#hud')!, {
      subtree: true,
      attributeOldValue: true,
      attributeFilter: ['hidden', 'disabled', 'aria-label', 'aria-pressed', 'title', 'data-office', 'data-era'],
    })
    button.click()
    const changes = observer.takeRecords()
    observer.disconnect()
    return changes.flatMap(({ target, attributeName, oldValue }) => {
      const el = target as Element
      return el.getAttribute(attributeName!) === oldValue ? [(el.id || el.className) + ' ' + attributeName] : []
    })
  })
  expect(repeated).toEqual([])
  await expect(auto).toHaveAttribute('aria-pressed', 'true')
  await expect(auto).toHaveAccessibleName('Auto-attack On')
  await expect(auto).toBeFocused()

  await page.keyboard.press('Escape')
  await act(page, 'language').click()
  await page.locator('.head [data-act=resume]').click()
  await expect(auto).toHaveAccessibleName('自动攻击 开')
  await expect(auto).toHaveAttribute('title', '自动攻击前方近敌。')
  await auto.click()
  await expect(auto).toHaveAccessibleName('自动攻击 关')
})
