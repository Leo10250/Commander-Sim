import { expect, test, type Page } from '@playwright/test'
import { act, observe, state } from './players'

// Sample the actual scene after the game's animation callback and before the
// browser clears the WebGL drawing buffer. A HUD over a blank world must fail.
async function scene(page: Page) {
  return page.locator('#field canvas').first().evaluate(async (surface: HTMLCanvasElement) => {
    await new Promise(resolve => requestAnimationFrame(resolve))
    const gl = surface.getContext('webgl2')
    const type = gl && !gl.isContextLost() ? 'webgl' : surface.getContext('2d') ? 'canvas' : 'none'
    const sample = document.createElement('canvas')
    sample.width = 32
    sample.height = 24
    const ctx = sample.getContext('2d')!
    ctx.drawImage(surface, 0, 0, 32, 24)
    const pixels = new Uint32Array(ctx.getImageData(0, 0, 32, 24).data.buffer)
    return { type, colors: new Set(pixels).size, width: surface.width, height: surface.height }
  })
}

test('the active renderer draws the frontier before and after movement and a resize', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 600 })
  await page.goto('./?world=frontier')
  await observe(page)
  await act(page, 'start').click()
  await expect(page.locator('#road-goal')).toBeVisible()
  await expect.poll(async () => (await scene(page)).colors).toBeGreaterThan(16)
  const first = await scene(page)
  expect(['canvas', 'webgl']).toContain(first.type)
  if (process.env.PLAY_RENDERER) expect(first.type).toBe(process.env.PLAY_RENDERER)
  const start = (await state(page)).heroes[0]
  await page.keyboard.down('d')
  try {
    await expect.poll(async () => (await state(page)).heroes[0].x).toBeGreaterThan(start.x + 5)
  } finally {
    await page.keyboard.up('d')
  }
  await page.setViewportSize({ width: 800, height: 520 })
  await expect.poll(async () => {
    const next = await scene(page)
    return next.type === first.type && next.width === 800 && next.height === 520 && next.colors > 16
  }).toBe(true)
})
