import { expect, test, type Page } from '@playwright/test'
import { act, shot } from './players'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

async function clearOfOtherControls(page: Page, selector: string) {
  const issues = await page.locator(selector).evaluateAll((controls) => {
    const problems: string[] = []
    const areas = controls.map((node) => ({ node, rect: node.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width && rect.height)
    for (const [index, { node, rect }] of areas.entries()) {
      const name = node.id || node.className
      if (rect.top < 0 || rect.left < 0 || rect.right > innerWidth + 1 || rect.bottom > innerHeight + 1)
        problems.push(name + ' off screen')
      for (const other of areas.slice(index + 1)) {
        if (Math.min(rect.right, other.rect.right) - Math.max(rect.left, other.rect.left) > 1 &&
            Math.min(rect.bottom, other.rect.bottom) - Math.max(rect.top, other.rect.top) > 1)
          problems.push(name + ' covers ' + (other.node.id || other.node.className))
      }
    }
    return problems
  })
  const viewport = page.viewportSize()
  expect(issues, `${viewport?.width}×${viewport?.height}`).toEqual([])
}

test('guide and language switch remain accessible in both phone orientations', async ({ page }) => {
  await page.goto('./')
  await act(page, 'help').click()
  for (const viewport of [{ width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport)
    await act(page, 'language').click()
    await page.locator('[data-manual="3"]').click()
    await expect(page.locator('#manual-3')).toBeVisible()
    await shot(page, 'guide-phone-' + viewport.width)
    await clearOfOtherControls(page, '#tools,.guide .head,.manual-choices,.manual-body')
    expect(await page.locator('.manual-body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
  }
  await act(page, 'closeHelp').click()
  await expect(act(page, 'solo')).toBeVisible()
})

test('touch movement, skill bar, objective, clock and pause have distinct targets', async ({ page }) => {
  await page.goto('./')
  await act(page, 'solo').click()
  await act(page, 'start').click()
  await expect(page.locator('#road-goal .journal-key')).toBeVisible()
  await expect(page.locator('#paths-key')).toBeHidden()
  // A discovery may arrive between the first frame and opening the journal.
  const badge = await page.locator('#paths-key').evaluate(button => {
    const existing = button.classList.contains('unread')
    button.classList.add('unread')
    const icon = document.querySelector('#road-goal .journal-key')!
    const visible = !button.getBoundingClientRect().width && icon.getBoundingClientRect().width > 0 &&
      getComputedStyle(icon, '::after').content !== 'none'
    button.classList.toggle('unread', existing)
    return visible
  })
  expect(badge).toBe(true)
  await expect(page.locator('#command-key span')).toBeVisible()
  await expect(page.locator('#realm-key span')).toBeVisible()
  for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(viewport)
    await shot(page, 'hud-phone-' + viewport.width)
    await clearOfOtherControls(page, '#command-key,#realm-key,#road-goal,.world-time,.stick,.fighter,.hudtools,.mini')
  }
  await page.locator('#road-goal').tap()
  await expect(page.locator('#paths')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 360, height: 640 })
  await act(page, 'pause').tap()
  await shot(page, 'pause-phone')
  await clearOfOtherControls(page, '#tools,#veil .head')
  await act(page, 'leave').scrollIntoViewIfNeeded()
  await clearOfOtherControls(page, '#tools,#veil .head,[data-act=leave]')
  await page.locator('.head [data-act=resume]').tap()
  await expect(page.locator('#veil')).toBeHidden()
})

for (const world of ['frontier', 'invasion']) test('town controls and battle notices stay separate on touch · ' + world, async ({ page }) => {
  await page.goto('./?world=' + world)
  await act(page, 'start').tap()
  await expect(page.locator('#road-goal')).toBeVisible()
  const skills = page.locator('.hotbar [data-skill]')
  await expect(skills).toHaveCount(6)
  await expect(skills.first().locator('kbd')).toBeHidden()
  for (const [width, height] of [[390, 844], [320, 568], [844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      const insets = innerWidth < innerHeight ? [47, 0, 34, 0] : [0, 44, 21, 44]
      for (const [i, key] of ['t', 'r', 'b', 'l'].entries())
        document.documentElement.style.setProperty('--safe-' + key, insets[i] + 'px')
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    })
    await expect(skills.locator('.skill-name:visible')).toHaveCount(6)
    await shot(page, world + '-phone-' + width)
    const discovery = width > height && width < 740 ? ',#advance[data-kind=home]' : ''
    await clearOfOtherControls(page, '#command-key,#realm-key,#paths-key,#road-goal,#road-use,.world-time,.stick,.orders,.fighter,.hudtools,.mini,#reward-ticker>div,#road-receipt' + discovery)
    const inside = await page.locator('.fighter').evaluate(node => {
      const { left, right } = node.getBoundingClientRect()
      return [...node.querySelectorAll('button')].every(button => {
        const r = button.getBoundingClientRect()
        return !r.width || (r.left >= left && r.right <= right)
      })
    })
    expect(inside).toBe(true)
  }
  if (world === 'invasion') {
    await expect(page.locator('#legend-skill')).toBeVisible()
    return
  }
  await page.locator('[data-act=inspect]').tap()
  const card = page.locator('#skill-info')
  await expect(card).toBeVisible()
  const first = await card.locator('header strong').innerText()
  await card.locator('[data-browse=ArrowRight]').tap()
  await expect(card.locator('header strong')).not.toHaveText(first)
  await shot(page, 'skill-browser')
  await card.locator('[data-browse=Escape]').tap()
  await expect(card).toBeHidden()
  await page.locator('[data-skill=bash]').tap()
  await expect(page.locator('[data-skill=bash]')).toHaveAttribute('data-state', 'cooling')
  await expect(page.locator('[data-skill=bash] b')).toBeVisible()
  await expect(card).toBeHidden()
  await page.locator('#road-use').tap()
  const nearby = page.locator('#road-modal [data-option][aria-pressed=true]')
  if (await nearby.isVisible()) {
    await expect(nearby).toContainText('Visit Frosthaven')
    await page.locator('[data-road=confirm]').tap()
  }
  await expect(page.locator('.pass-card [data-pass=field]')).toBeVisible()
})
