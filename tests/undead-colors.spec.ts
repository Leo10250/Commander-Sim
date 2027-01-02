import { expect, test } from '@playwright/test'

test('graves remember their captain while raised troops and bells wear the current colours', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Inspect local game textures')
  await page.route('**/afterlife', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/afterlife')
  const errors = await page.evaluate(async () => {
    const game = '/src/game/', view = '/src/view/'
    const { Battle }: typeof import('../src/game/battle') = await import(game + 'battle.ts')
    const { defaultPlan }: typeof import('../src/game/content') = await import(game + 'content.ts')
    const { pack, unpackExpedition }: typeof import('../src/game/wire') = await import(game + 'wire.ts')
    const { deadFigure }: typeof import('../src/view/unlivingFigures') = await import(view + 'unlivingFigures.ts')
    const { necropolis, graveArt }: typeof import('../src/view/unlivingArt') = await import(view + 'unlivingArt.ts')
    const errors: string[] = []
    const seats = [0, 1] as const
    const colors = [0x2874ff, 0xffe42b, 0xf5483d, 0x978673]
    function check(name: string, image: HTMLCanvasElement, expected: number) {
      // Ignore the pip under the boots. The actual clothing and markings must match too.
      const pixels = image.getContext('2d')!.getImageData(0, 0, image.width, image.height * .75).data
      const seen = new Set<number>()
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i + 3] === 255) seen.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
      if (!seen.has(colors[expected]) || colors.some((color, i) => i !== expected && seen.has(color)) ||
          (expected !== 0 && [0x47c5ff, 0x3679ff, 0x36cfff, 0x3152c2, 0x89dcff].some(c => seen.has(c))))
        errors.push(name + ' failed for palette ' + expected)
    }
    const battle = new Battle(40, 1, { seed: 351, growth: true, adventure: true, opening: true,
      expedition: true, kingdoms: 'war', plans: [defaultPlan(), defaultPlan()] }, true)
    const basin = battle.basin!, dead = basin.journey!.unliving
    for (const seat of seats) {
      if (!battle.asCaptain(seat, () => basin.journey!.join(battle.heroes[0], 'shield')))
        throw new Error('Each ruler needs one soldier to test grave colors')
      const unit = basin.units(0).find(u => u.hp && u.captain === seat && !basin.companion(u))!
      dead.record(unit)
    }
    for (const viewer of seats) {
      const frame = battle.asCaptain(viewer, () => unpackExpedition(pack(battle)))
      const after = frame.basin!.journey!.afterlife!
      const fallen = after.graves.slice(-2)
      for (const seat of seats) check('grave', graveArt({ ...fallen[seat], name: 'Rowan' }, 0), seat)
      const memory = { ...fallen[0], name: 'Rowan', color: 0 }
      check('neutral grave', graveArt({ ...memory, side: -1 }, 0), 3)
      check('enemy grave', graveArt({ ...memory, side: 1 }, 0), 2)
      for (const captain of [0, 1, undefined] as const) {
        const expected = captain ?? 2
        for (const state of captain === undefined ? ['black', 'blight'] as const : ['bound', 'free'] as const)
          check(state, necropolis({ ...after.bells[0], state, captain }, 0, true), expected)
        for (const role of ['ghoul', 'revenant', 'knight', 'caller', 'king', 'giant', 'dragon', 'wagon', 'anchor', 'standard'] as const)
          check(role, deadFigure(role, 15, { ally: captain !== undefined, captain, memory, moving: true }, 0, false, undefined, true), expected)
      }
    }
    return errors
  })
  expect(errors).toEqual([])
})
