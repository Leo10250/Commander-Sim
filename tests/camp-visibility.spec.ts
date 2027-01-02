import { expect, test, type Page } from '@playwright/test'
import { configureWorld } from '../src/game/atlas'
import { CAMPS } from '../src/game/model'
import { act, fixture, newPlayer, observe, shot, stage, state } from './players'

// The camp is the only full-width blue health strip on the world overlay.
// Inspect the live layer, including offscreen draws when the guest spawns
// on a different bank. Soldier strips and the HUD use different sizes.
async function campStrip(p: Page) {
  return p.locator('#field canvas').last().evaluate(async (canvas: HTMLCanvasElement) => {
    const g = canvas.getContext('2d')!
    const fill = g.fillRect
    let strips = 0, paints = 0
    g.fillRect = function (x, y, w, h) {
      paints++
      if (this.fillStyle === '#3679ff' && w === 82 && h === 5) strips++
      fill.call(this, x, y, w, h)
    }
    try {
      for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
      return { strips, paints }
    } finally {
      g.fillRect = fill
    }
  })
}

for (const mode of ['opening', 'kingdom', 'separate'] as const) {
  const founded = mode === 'kingdom'
  test('Both players see camp health and map details only for an existing camp · ' + mode, async ({ browser }) => {
    test.skip(!!process.env.PLAY_URL, 'Local campaign checkpoints')
    const h = await newPlayer(browser), g = await newPlayer(browser, true)
    try {
      // Independent kingdoms spawn away from the empty square. Compare
      // the same coordinates for all three checkpoints.
      configureWorld(351, true, true)
      await fixture(h, `
        ${founded ? "deployTrial(battle,'aldric')" : ''}
        const home = ${JSON.stringify(CAMPS[0])}
        h.x = home.x + 170; h.y = home.y + 70
        battle.partner.x = home.x + 225; battle.partner.y = home.y + 150
        b.survey[0].refresh(b,0)
      `, 351)
      await observe(h)
      await act(h, 'expedition').click()
      if (mode === 'separate') await act(h, 'kingdoms').click()
      await act(g, 'join').click()
      await g.locator('#code').fill(await h.locator('#room-code').innerText())
      await g.locator('#codeform button').click()
      await act(g, 'ready').click()
      await act(h, 'start').click()
      for (const p of [h, g]) {
        await stage(p, 'game')
        await expect(p.locator('#road-goal')).toBeVisible()
      }
      const journey = (await state(h)).basin!.journey!
      expect(journey.founded).toBe(founded)
      expect(!!journey.realms).toBe(mode === 'separate')
      for (const p of [h, g]) {
        await shot(p, 'camp-' + mode + (p === h ? '-en' : '-zh'))
        const sample = await campStrip(p)
        expect(sample.paints).toBeGreaterThan(0)
        expect(sample.strips > 0).toBe(founded)
        await p.keyboard.press('m')
        const summary = p.locator('#overview .chart-camps')
        await expect(summary).toBeVisible()
        await expect(summary).toContainText(p === h ? 'enemy camp' : '敌方主营', { ignoreCase: true })
        expect(/Our camp|我方主营/.test(await summary.innerText())).toBe(founded)
        await p.keyboard.press('m')
      }
    } finally {
      await Promise.all([g.close(), h.close()])
    }
  })
}
