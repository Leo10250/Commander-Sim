import { test, expect, type Page } from '@playwright/test'
import { pair, fixture, shot, fight } from './players'

// Observe only the rendered CSS-space point. No camera probe ships in the game.
async function track(page: Page) {
  await page.evaluate(async () => {
    const path = '/src/view/world.ts'
    const { World } = await import(/* @vite-ignore */ path)
    const proto = World.prototype,
      previous = proto.paint
    proto.paint = function (...args: unknown[]) {
      previous.apply(this, args)
      const x = this.width / 2 + (this.predicted.x - this.cam.x) * this.scale
      const y = this.height / 2 + (this.predicted.y - this.cam.y) * this.scale * 0.81
      document.documentElement.dataset.projected = [x, y, this.scale].join(',')
    }
  })
}
async function inspect(p: Page, label: string) {
  await p.waitForFunction(() => !!document.documentElement.dataset.projected, {}, { timeout: 3500 })
  await p.waitForTimeout(350)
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
      '#choices',
      '.context',
      '#survey',
      '#tactical',
      '#find-card',
    ]
    let clear = innerWidth,
      closest = ''
    for (const key of cards) {
      const e = document.querySelector(key)
      if (!e || getComputedStyle(e).visibility === 'hidden') continue
      const a = e.getBoundingClientRect()
      if (!a.height || !a.width) continue
      const gap = Math.hypot(Math.max(a.left - x, x - a.right, 0), Math.max(a.top - y, y - a.bottom, 0))
      if (gap < clear) {
        clear = gap
        closest = key
      }
    }
    return { x: Math.round(x), y: Math.round(y), z: Math.round(z * 100), clear: Math.round(clear), closest }
  })
  console.log('EDGE', label, JSON.stringify(report))
  await shot(p, 'edge-' + label)
  expect.soft(report.clear, label).toBeGreaterThan(38)
}
for (const upper of [true, false])
  test(
    'screen position stays clear at ' + (upper ? 'northern' : 'southern') + ' map edges',
    async ({ browser }) => {
      test.setTimeout(75000)
      const { h, g } = await pair(browser, 100)
      await Promise.all([track(h), track(g)])
      await fixture(
        h,
        `
   b.creatures=[]
   for(const s of [0,1]){
     const hero=battle.heroes[s]
     Object.assign(hero,{x:s?3280:40,y:${upper ? 40 : 1820}})
     b.sites[s].owner=s
     b.teams[s].points=110
   }
 `,
      )
      await fight(h, g)
      const both = async (fn: (p: Page, name: string) => Promise<void>) =>
        Promise.all([h, g].map((p, i) => fn(p, (upper ? 'n' : 's') + (i ? 'e' : 'w'))))
      for (const wide of [true, false]) {
        await both(async (p, name) => {
          await p.setViewportSize(wide ? { width: 1152, height: 720 } : { width: 1512, height: 982 })
          for (let j = 0; j < (wide ? 12 : 23); j++) await p.keyboard.press(wide ? '-' : '=')
          const prefix = name + (wide ? '-wide' : '-near')
          await inspect(p, prefix)
          for (const key of ['z', 'b', 'l']) {
            await p.keyboard.press(key)
            await inspect(p, prefix + '-' + key)
            await p.keyboard.press('Escape')
          }
          await p.keyboard.down('f')
          await expect(p.locator('#choices')).toBeVisible()
          await inspect(p, prefix + '-hold')
          await p.keyboard.up('f')
        })
      }
      await Promise.all([h.close(), g.close()])
    },
  )
