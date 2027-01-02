import { test, expect, type Page } from '@playwright/test'
import { bounds, TILT } from '../src/game/model'
import { clearSkillHover, pair, fixture, shot, fight } from './players'

// Observe only the rendered CSS-space point. No camera probe ships in the game.
async function track(page: Page) {
  await page.evaluate(async (tilt) => {
    const path = '/src/view/world.ts'
    const { World } = await import(/* @vite-ignore */ path)
    const proto = World.prototype,
      previous = proto.paint
    let last = ''
    proto.paint = function (...args: unknown[]) {
      previous.apply(this, args)
      const x = this.width / 2 + (this.predicted.x - this.cam.x) * this.scale
      const y = this.height / 2 + (this.predicted.y - this.cam.y) * this.scale * tilt
      const current = [x, y, this.scale].map(value => value.toFixed(3)).join(',')
      if (current === last) document.documentElement.dataset.projected = current
      last = current
    }
  }, TILT)
}
async function inspect(p: Page, label: string) {
  // Wait for a stable projection after each zoom or sidebar transition.
  await p.evaluate(() => { delete document.documentElement.dataset.projected })
  await p.waitForFunction(() => !!document.documentElement.dataset.projected, {}, { timeout: 3500 })
  const report = await p.evaluate(() => {
    const [x, y, z] = document.documentElement.dataset.projected!.split(',').map(Number)
    const cards = [
      '#office',
      '#field-book',
      '#supply-info',
      '#skill-info',
      '.orders',
      '.fighter',
      '.mini',
      '#groups',
      '#squad-note',
      '.era-panel',
      '#local-updates',
      '.lesson',
      '#build-launch',
      '.scoreboard',
      '.world-panel',
      '#news',
      '#warning',
      '#advance',
      '#lineage-toggle',
      '.mission',
      '#reward-ticker > div',
      '[data-act=edit]',
      '#breach',
      '.context',
      '#survey',
      '#tactical',
      '#find-card',
    ]
    let clear = Math.min(x, y, innerWidth - x, innerHeight - y),
      closest = 'viewport'
    for (const key of cards) for (const e of document.querySelectorAll(key)) {
      if (getComputedStyle(e).visibility === 'hidden') continue
      const a = e.getBoundingClientRect()
      if (!a.height || !a.width) continue
      const gap = Math.hypot(Math.max(a.left - x, x - a.right, 0), Math.max(a.top - y, y - a.bottom, 0))
      if (gap < clear) {
        clear = gap
        closest = key
      }
    }
    const corner = (y < innerHeight / 2 ? 'n' : y > innerHeight / 2 ? 's' : '') +
      (x < innerWidth / 2 ? 'w' : x > innerWidth / 2 ? 'e' : '')
    return { x: Math.round(x), y: Math.round(y), z: Math.round(z * 100), clear: Math.round(clear), closest, corner }
  })
  console.log('EDGE', label, JSON.stringify(report))
  await shot(p, 'edge-' + label)
  expect.soft(report.corner, label).toBe(label.slice(0, 2))
  expect.soft(report.clear, label).toBeGreaterThan(38)
}
for (const upper of [true, false])
  test(
    'screen position stays clear at ' + (upper ? 'northern' : 'southern') + ' map edges',
    async ({ browser }) => {
      test.setTimeout(75000)
      const { h, g } = await pair(browser, 100)
      await Promise.all([track(h), track(g)])
      const field = bounds(false)
      // Keep wilderness patrols away from the corners during both zoom passes.
      await fixture(
        h,
        `
   b.creatures=[]
   for(const s of [0,1]){
     const hero=battle.heroes[s]
     Object.assign(hero,{x:s?${field.right}:${field.x},y:${upper ? field.y : field.bottom}})
     b.land.drop('egg',hero)
     b.sites[s].owner=s
     b.teams[s].points=110
   }
 `,
        351,
      )
      await fight(h, g)
      const both = async (fn: (p: Page, name: string) => Promise<void>) =>
        Promise.all([h, g].map((p, i) => fn(p, (upper ? 'n' : 's') + (i ? 'e' : 'w'))))
      await both(async (p) => {
        await clearSkillHover(p)
        await expect(p.locator('#lineage')).toBeVisible()
        await p.keyboard.press('Escape')
        await expect(p.locator('#lineage-toggle')).toBeVisible()
      })
      for (const wide of [true, false]) {
        await both(async (p, name) => {
          await p.setViewportSize(wide ? { width: 1152, height: 720 } : { width: 1512, height: 982 })
          for (let j = 0; j < (wide ? 12 : 23); j++) await p.keyboard.press(wide ? '-' : '=')
          const prefix = name + (wide ? '-wide' : '-near')
          await inspect(p, prefix)
          for (const [key, panel] of [['z', '#supply-info'], ['b', '#office'], ['l', '#field-book']]) {
            await p.keyboard.press(key)
            await expect(p.locator(panel)).toBeVisible()
            await inspect(p, prefix + '-' + key)
            await p.keyboard.press('Escape')
            await expect(p.locator(panel)).toBeHidden()
          }
          // Civilization choices now open in a centered dialog. Check its controls
          // and then the live interaction strip at the same position and zoom.
          await p.keyboard.press('c')
          const dialog = p.locator('#lineage')
          await expect(dialog).toBeInViewport({ ratio: 1 })
          await expect(dialog.locator('[data-lineage]')).toHaveCount(3)
          await expect(dialog.locator('[data-civ=later]')).toBeInViewport({ ratio: 1 })
          await expect(dialog.locator('#lineage-confirm')).toBeInViewport({ ratio: 1 })
          await shot(p, 'edge-' + prefix + '-c')
          await p.keyboard.press('Escape')
          await expect(dialog).toBeHidden()
          const pickup = p.locator('.context')
          await p.keyboard.down('f')
          try {
            await expect(pickup).toBeVisible()
            await expect(pickup).toBeEnabled()
            await inspect(p, prefix + '-hold')
            // Keep the pickup for the second pass, then claim it on release.
            if (wide) await p.keyboard.press('Escape')
          } finally {
            await p.keyboard.up('f')
          }
          if (!wide) await expect(pickup).toBeHidden()
        })
      }
      await Promise.all([h.close(), g.close()])
    },
  )
