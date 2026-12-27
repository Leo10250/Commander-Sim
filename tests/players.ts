import { expect, type Page, type Browser } from '@playwright/test'

export const act = (p: Page, name: string) => p.locator('[data-act="' + name + '"]').first()
export const setSize = (p: Page, n: number) => p.locator('[data-n="' + n + '"]').click()
export const stage = (p: Page, phase: string) => expect(p.locator('#app')).toHaveAttribute('data-stage', phase)
export const shot = async (p: Page, id: string) => {
  if (process.env.PLAY_SHOTS) await p.screenshot({ path: '.local/' + id + '.png' })
}

export async function newPlayer(browser: Browser, cn = false) {
  const p = await browser.newPage({
    locale: cn ? 'zh-CN' : 'en-US',
    viewport: { width: cn ? 1280 : 1152, height: cn ? 800 : 720 },
  })
  p.on('pageerror', (e) => {
    throw e
  })
  await p.goto('./')
  await stage(p, 'home')
  return p
}

export async function pair(browser: Browser, size: number, byLink = false) {
  const h = await newPlayer(browser)
  await act(h, 'create').click()
  const code = await h.locator('#room-code').innerText()
  expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  await setSize(h, size)
  await shot(h, 'hosting')
  const g = await newPlayer(browser, true)
  if (byLink) {
    await g.goto('./#join=' + code)
    await expect(g.locator('#code')).toHaveValue(code)
  } else {
    await act(g, 'join').click()
    await g.locator('#code').fill(code.toLowerCase())
  }
  await g.locator('#codeform button').click()
  await expect(g.locator('#room-code')).toHaveText(code)
  await expect(g.locator('.fixed-size strong')).toHaveText(size ? String(size) : '单挑')
  await expect(act(h, 'start')).toBeDisabled()
  await act(g, 'auto').click()
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await shot(g, 'guest')
  return { h, g, code }
}

export async function fight(h: Page, g: Page) {
  await act(h, 'start').click()
  for (const p of [h, g]) {
    await stage(p, 'game')
    await expect(p.locator('#field canvas')).toHaveCount(2)
    await expect(p.locator('.timer')).toHaveText(/^(9|19):/)
  }
  await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'true')
  await expect(act(h, 'auto')).toHaveAttribute('aria-pressed', 'false')
}


// Controlled starting conditions only for Vite development tests. No hooks,
// debug commands or forced states are included in the shipped game.
export async function fixture(p:Page,setup:string) {
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    const start=/solo\s*=\s*msg\.solo;?/
    expect(source).toMatch(start)
    await route.fulfill({response,body:source.replace(start,`$&;
      if (battle.basin && battle.round===1) {
        const b=battle.basin, [blue,red]=b.teams, [h,g]=battle.heroes
        ${setup}
      }
    `)})
  })
}
