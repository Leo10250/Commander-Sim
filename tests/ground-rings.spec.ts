import { expect, test } from '@playwright/test'
import type { Zone } from '../src/game/content'

test('ground effects keep actors visible and mark the projected hit radius at both zooms', async ({ page }) => {
  await page.route('**/rings', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/rings')
  const errors = await page.evaluate(async () => {
    const view = '/src/view/', model = '/src/game/model.ts'
    const { TILT }: typeof import('../src/game/model') = await import(model)
    const { healingField }: typeof import('../src/view/supportArt') = await import(view + 'supportArt.ts')
    const { wardTell }: typeof import('../src/view/wardTell') = await import(view + 'wardTell.ts')
    const { diveTell, burningGround }: typeof import('../src/view/diveTell') = await import(view + 'diveTell.ts')
    const { blastTell }: typeof import('../src/view/blastTell') = await import(view + 'blastTell.ts')
    const { allyTell }: typeof import('../src/view/allyTell') = await import(view + 'allyTell.ts')
    const { quakeTell }: typeof import('../src/view/dreadFX') = await import(view + 'dreadFX.ts')
    const { trapTell }: typeof import('../src/view/trapTell') = await import(view + 'trapTell.ts')
    const { simpleTell }: typeof import('../src/view/simpleTell') = await import(view + 'simpleTell.ts')
    const errors: string[] = []
    const cv = document.createElement('canvas')
    cv.width = cv.height = 720
    const g = cv.getContext('2d', { willReadFrequently: true })!
    const mid = cv.width / 2
    const z: Zone = { x: -180, y: 0, tx: 0, ty: 0, radius: 92, total: 1.8, left: .15, source: 1, owner: 1, kind: 'dive' }

    for (const scale of [.42, 1.6]) {
      function check(name: string, radius: number, tilted: boolean, draw: () => void) {
        g.clearRect(0, 0, cv.width, cv.height)
        g.save()
        g.translate(mid, mid)
        g.scale(scale, scale * (tilted ? TILT : 1))
        draw()
        g.restore()
        const r = radius * scale, half = Math.ceil(r) + 3
        const data = g.getImageData(mid - half, mid - half, 2 * half, 2 * half).data
        const alpha = (x: number, y: number) => data[((half + y) * 2 * half + half + x) * 4 + 3]
        // Include feet and head space, even when standing off-centre.
        let opacity = 0
        for (let y = -Math.floor(.44 * r * TILT); y <= .44 * r * TILT; y++)
          for (let x = -Math.floor(.44 * r); x <= .44 * r; x++)
            opacity = Math.max(opacity, alpha(x, y))
        if (opacity > 24) errors.push(name + ' covered centre at ' + scale)
        let marked = 0
        for (let i = 0; i < 80; i++) {
          const a = Math.PI * i / 40
          for (let d = r - 2; d <= r + 2; d++) {
            if (alpha(Math.round(d * Math.cos(a)), Math.round(d * Math.sin(a) * TILT)) > 100) {
              marked++
              break
            }
          }
        }
        if (marked < (name === 'ally' ? 32 : 70)) errors.push(name + ' lost edge at ' + scale)
        return data
      }

      for (const r of [155, 200])
        check('heal', r, false, () => healingField(g, { x: 0, y: 0 }, r, 48, false))
      check('ward', 105, true, () => wardTell(g, { ...z, radius: 105 }, scale, true, false, 32))
      check('fire', 64, true, () => burningGround(g, { ...z, kind: 'fire', radius: 64 }, false, scale))
      check('trap', 45, true, () => trapTell(g, { ...z, kind: 'trap', radius: 45 }, scale))
      check('quake', 148, false, () => quakeTell(g, { ...z, kind: 'slam', radius: 148 }, scale, false))
      check('simple', 92, false, () => simpleTell(g, z, false, true, scale, false))
      check('ally', 92, true, () => allyTell(g, { ...z, owner: 0 }, scale, false))
      for (const kind of ['slam', 'spell', 'volley', 'shell', 'towerShot'] as const)
        check(kind, 92, true, () => blastTell(g, { ...z, kind }, scale, false))
      const dive = (left: number) => check('dive', 92, true, () => diveTell(g, { ...z, left }, scale, true))
      const hot = dive(.15), early = dive(1.5)
      if (!hot.some((v, i) => v !== early[i])) errors.push('reduced motion lost the dive countdown')
    }
    return errors
  })
  expect(errors).toEqual([])
})

test('landscape dodge instruction and countdown clear the skill bar', async ({ page }) => {
  await page.route('**/rings', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/rings')
  const clear = await page.evaluate(async () => {
    const path = '/src/view/attackCue.ts'
    const { drawCue }: typeof import('../src/view/attackCue') = await import(path)
    const cv = document.createElement('canvas')
    cv.width = 844
    cv.height = 390
    const g = cv.getContext('2d', { willReadFrequently: true })!
    const panel = new DOMRect(251, 281, 342, 103)
    for (const direction of ['', 'W']) {
      g.clearRect(0, 0, cv.width, cv.height)
      drawCue(g, { name: 'Dragon dive', left: .1, total: 1.8, ready: true, threats: 1 },
        422, 195, 93, cv.width, cv.height, [panel], direction)
      if (g.getImageData(0, 275, 844, 115).data.some(v => v)) return false
      if (!g.getImageData(0, 219, 844, 56).data.some(v => v)) return false
    }
    return true
  })
  expect(clear).toBe(true)
})
