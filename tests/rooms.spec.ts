import { test, expect, type Page } from '@playwright/test'
import { act, newPlayer, pair, shot, setSize } from './players'
const sizes = [
  [1152, 720],
  [1280, 800],
  [1440, 900],
  [1512, 982],
  [1920, 1080],
]
async function check(p: Page, id: string) {
  await p.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
  })
  await shot(p, 'room-' + id)
  const bad = await p.evaluate(() => {
    const problems: string[] = []
    const tools = document.querySelector('#tools')?.getBoundingClientRect()
    for (const v of document.querySelectorAll<HTMLElement>(
      '.panel,.title-wrap,.roomcode,.supply-rule,.kit-stats,.manual-choices,.armory-options small,.plan-note,.brief,#veil button,#veil select',
    )) {
      const r = v.getBoundingClientRect()
      if (!r.height || !r.width) continue
      if (
        r.top < 0 ||
        r.bottom > innerHeight ||
        r.left < 0 ||
        r.right > innerWidth ||
        v.scrollWidth > v.clientWidth + 2
      )
        problems.push(v.className + ' ' + [r.top, r.bottom, v.scrollWidth - v.clientWidth].join('/'))
      if (tools && r.top < tools.bottom && r.right > tools.left && r.bottom > tools.top && r.left < tools.right)
        problems.push(v.className + ' behind top controls')
    }
    for (const img of document.querySelectorAll<HTMLImageElement>('.panel img'))
      if (!img.naturalWidth) problems.push('missing artwork')
    return problems
  })
  expect.soft(bad, id).toEqual([])
}
for (const cn of [false, true])
  test('room, role preview and four quick manual sections · ' + (cn ? 'zh' : 'en'), async ({ browser }) => {
    const p = await newPlayer(browser, cn)
    const lang = cn ? 'zh' : 'en'
    await p.setViewportSize({ width: 1152, height: 720 })
    await check(p, 'title-' + lang)
    if (!cn) {
      // Exercise wider system font metrics even on machines with a narrow default face.
      await p.locator('.game-title').evaluate((title) => { title.style.letterSpacing = '.08em' })
      await check(p, 'title-wide-en')
    }
    await act(p, 'help').click()
    for (const n of [0, 1, 2, 3]) {
      await p.locator('[data-manual="' + n + '"]').click()
      await expect(p.locator('.guide-layout:visible')).toHaveCount(1)
      await expect(p.locator('#manual-' + n)).toBeVisible()
      if (n === 1) {
        await expect(p.locator('#manual-1 kbd').filter({ hasText: /^M$/ })).toHaveCount(1)
        await expect(p.locator('#manual-1')).toContainText(cn ? '战场地图' : 'Live map')
        await expect(p.locator('#manual-1')).toContainText('15%')
      }
      await check(p, 'manual-' + lang + '-' + n)
      const clipped = await p.locator('.manual-body').evaluate((el) => el.scrollHeight - el.clientHeight)
      expect.soft(clipped, 'content below the fold in ' + lang + n).toBeLessThan(4)
    }
    await p.keyboard.press('Escape')
    await act(p, 'join').click()
    await check(p, 'join-' + lang)
    await p.keyboard.press('Escape')
    await act(p, 'solo').click()
    await setSize(p, 250)
    await check(p, 'ai-' + lang)
    const old = await p.locator('.mannequin img').getAttribute('src')
    const reach = p.locator('.kit-stats strong').nth(1)
    const recovery = p.locator('.kit-stats strong').nth(2)
    await p.selectOption('[data-pick=weapon]', 'bow')
    await expect(reach).toHaveText('271')
    expect(await p.locator('.mannequin img').getAttribute('src')).not.toBe(old)
    const first = await recovery.textContent()
    await p.selectOption('[data-pick=armor]', 'plate')
    await expect(recovery).not.toHaveText(first!)
    await p.selectOption('[data-pick=specialty]', 'berserker')
    await p.selectOption('[data-pick=matchEvent]', 'blood')
    await check(p, 'kit-' + lang)
    await setSize(p, 0)
    await expect(p.locator('.loadout')).toHaveCount(0)
    await check(p, 'duel-' + lang)
    await p.close()
  })
test('both seats can see the invite, readiness and start control at laptop and desktop sizes', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await expect(g.locator('[data-pick=weapon]')).toBeDisabled()
  for (const [width, height] of sizes) {
    for (const [p, name] of [
      [h, 'host'],
      [g, 'guest'],
    ] as const) {
      await p.setViewportSize({ width, height })
      await check(p, name + '-' + width)
    }
  }
  await act(g, 'ready').click()
  await expect(g.locator('[data-pick=weapon]')).toBeEnabled()
  await act(h, 'language').click()
  await act(g, 'language').click()
  await h.setViewportSize({ width: 1152, height: 720 })
  await g.setViewportSize({ width: 1152, height: 720 })
  await check(h, 'swap-zh')
  await check(g, 'swap-en')
  await g.close()
  await h.close()
})
