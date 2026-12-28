import { expect, test } from '@playwright/test'
import { FAMILIES, KINDS, WORKSHOPS } from '../src/game/content'
import { field } from './fixture'

test('the same living slot gets new pixels for each forge tier, while commanders keep their own equipment', async ({ page }) => {
  const { blue } = field()
  blue.era = 1
  blue.phase = 1
  blue.primary = 'industry'
  // Use real Canvas2D and Pixi texture caching without starting a simulated match.
  await page.route('**/atelier', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/atelier')
  const errors = await page.evaluate(async ({ blue, kinds, families, workshops }) => {
    const poses = '/src/view/basinArt.ts', buildings = '/src/view/scenery.ts'
    const { basinAtlas, miniFigure }: typeof import('../src/view/basinArt') = await import(poses)
    const { thumbnail }: typeof import('../src/view/scenery') = await import(buildings)
    const draw = basinAtlas(), errors: string[] = []
    const tiers = [0, 1, 2].map(gear => ({ ...blue, gear }))
    for (const k of kinds) {
      const faces = tiers.map(t => miniFigure(k, 0, false, t.era, false, undefined, 0, t))
      if (faces.includes('') || new Set(faces).size !== tiers.length) errors.push(k + ' portrait')
      const poses = tiers.map(t => draw(k, 0, false, 'cut', false, false, t.era, t))
      if (new Set(poses).size !== tiers.length || poses[0] !== draw(k, 0, false, 'cut', false, false, blue.era, blue))
        errors.push(k + ' atlas')
    }
    if (new Set(tiers.map(t => draw('sword', 0, true, 'idle', false, true, t.era, t))).size !== 1)
      errors.push('commander')
    for (const k of workshops) {
      const art = families.map(family => thumbnail(k, 0, 1, family))
      if (new Set(art).size !== families.length) errors.push(k + ' family')
      if (families.some((family, i) => art[i] === thumbnail(k, 0, 3, family))) errors.push(k + ' age')
    }
    for (const town of ['ashwick', 'bramble', 'outpost'] as const) {
      const ranks = [0, 1, 2, 3, 4].map(rank => thumbnail(rank === 4 ? 'citadel' : town, 0, Math.min(3, rank), 'arcane'))
      if (new Set(ranks).size !== 5) errors.push(town + ' prosperity')
    }
    return errors
  }, { blue, kinds: KINDS, families: FAMILIES, workshops: WORKSHOPS })
  expect(errors).toEqual([])
})
