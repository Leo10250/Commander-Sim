import { expect, test } from '@playwright/test'
import type { Sprite } from 'pixi.js'

test('gateposts, wall faces and boundary flags follow the current ruler on both screens', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Inspect the local game textures')
  await page.route('**/walls', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/walls')
  const errors = await page.evaluate(async () => {
    const game = '/src/game/', view = '/src/view/'
    const { Battle }: typeof import('../src/game/battle') = await import(game + 'battle.ts')
    const { defaultPlan }: typeof import('../src/game/content') = await import(game + 'content.ts')
    const { layout }: typeof import('../src/game/rampart') = await import(game + 'rampart.ts')
    const { pack, unpackSolo, unpackExpedition }: typeof import('../src/game/wire') = await import(game + 'wire.ts')
    const { Ramparts }: typeof import('../src/view/ramparts') = await import(view + 'ramparts.ts')
    const { Districts }: typeof import('../src/view/evolution') = await import(view + 'evolution.ts')
    const { sectors }: typeof import('../src/view/territory') = await import(view + 'territory.ts')
    const { TILT, SIDES }: typeof import('../src/game/model') = await import(game + 'model.ts')
    const errors: string[] = []
    // Reuse the texture cache across captures. A small correctly coloured
    // pennant alone cannot pass this check if the wall beneath it is wrong.
    const walls = new Ramparts(), districts = new Districts()
    for (const mode of ['solo', 'shared', 'peace', 'war'] as const) {
      const expedition = mode !== 'solo'
      const kingdoms = mode === 'peace' || mode === 'war' ? mode : undefined
      const battle = new Battle(40, 1, {
        seed: 351, adventure: true, growth: true, opening: true, expedition: expedition || undefined, kingdoms,
        plans: [defaultPlan(), defaultPlan()],
      }, true)
      const b = battle.basin!, site = 4, ring = layout(site, 0)!
      const post = sectors(b.sites)[site].posts[0]
      // Let both captains see the square, including when they're at war.
      Object.assign(battle.heroes[0], ring.center)
      if (battle.partner) Object.assign(battle.partner, ring.center)
      for (const side of SIDES) {
        Object.assign(b.teams[side], { era: 2, phase: 1, primary: side ? 'arcane' : 'savage',
          legend: { id: side ? 'storm' : 'phoenix', cast: 0, ready: 3, since: 3, x: 0, y: 0 } })
        if (mode === 'war') battle.asCaptain(side, () => {
          b.journey!.founding!.flag = { shape: side + 1, pattern: side, emblem: side + 2 }
        })
      }
      if (b.realms) b.realms.team(1).legend = { id: 'frost', cast: 0, ready: 3, since: 3, x: 0, y: 0 }
      b.land.add(0, site, 'gate', ring.gates[0], true)
      for (const holder of ['host', 'guest', 'ai', 'host'] as const) {
        if (holder === 'guest' && !kingdoms) continue
        b.land.occupy(site, holder === 'ai' ? 1 : 0)
        if (holder !== 'ai') b.realms?.occupiedSite(site, holder === 'guest' ? 1 : 0)
        // Skip the repair wait and the separate gate repair patch sprite.
        for (const p of b.buildings) if (p.site === site && p.span !== undefined) {
          p.hp = p.max
          p.down = 0
          delete p.scar
        }
        for (const viewer of SIDES) {
          if (viewer && !expedition) continue
          const f = battle.asCaptain(viewer, () => (expedition ? unpackExpedition : unpackSolo)(pack(battle)))
          const { x, y } = ring.center
          walls.update(f.basin, 0, 400 - x, 400 - y * TILT, 1, 800, 800, f)
          const parts = walls.children.filter(p => p.visible) as Sprite[]
          if (parts.length !== ring.edges.length) errors.push(mode + ' missing wall or gate')
          districts.update(f, 0, 400 - post.x, 400 - post.y * TILT, 1, 800, 800, true)
          const flag = districts.children.find(p => p.visible && p.x === 400 && p.y === 400) as Sprite | undefined
          if (!flag) errors.push(mode + ' missing boundary flag')
          else parts.push(flag)
          for (const part of parts) {
            const c = part.texture.source.resource as HTMLCanvasElement
            const box = part.texture.frame
            const pixels = c.getContext('2d')!.getImageData(box.x, box.y, box.width, box.height).data
            let solid = 0, blue = 0, red = 0, yellow = 0, sharedTrim = false
            for (let i = 0; i < pixels.length; i += 4) {
              if (pixels[i + 3] !== 255) continue
              solid++
              const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2]
              if (b > r + 80 && b >= g - 12) blue++
              if (r > b + 80 && r > g + 50) red++
              if (r > b + 80 && g > b + 80 && g > r * .8) yellow++
              if (r === 255 && g === 228 && b === 43) sharedTrim = true
            }
            const main = holder === 'ai' ? red : holder === 'guest' ? yellow : blue
            const shared = mode === 'shared' && holder !== 'ai'
            if (main < solid * (part === flag ? .1 : .25) || !solid || (holder !== 'host' && blue) || (shared && !sharedTrim))
              errors.push(`${mode} · ${holder} viewed by ${viewer} · ${part === flag ? 'flag' : 'wall'} · ${blue} blue, ${red} red, ${yellow} yellow of ${solid}`)
          }
        }
      }
    }
    return errors
  })
  expect(errors).toEqual([])
})
