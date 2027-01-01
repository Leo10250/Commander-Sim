import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage } from './players'

test.skip(!!process.env.PLAY_URL, 'Uses a local campaign checkpoint')

test('the campaign paints its southeast frontier and reveals a moving party beyond the classic map', async ({ browser }) => {
  const p = await newPlayer(browser, true)
  await fixture(p, `
    Object.assign(h,{x:10120,y:9090,invuln:999})
    b.survey[0].refresh(b,0)
  `, 351)
  await observe(p)
  await act(p, 'solo').click()
  await act(p, 'start').click()
  await stage(p, 'game')
  await p.waitForFunction(() => window.observedBattle?.tick >= 35)
  const painted = await p.evaluate(async () => {
    const load = (module: string) => import(/* @vite-ignore */ module)
    const { FIELD, TILT } = await load('/src/game/model.ts')
    const { terrain, LAND_SCALE, apron } = await load('/src/view/terrain.ts')
    const { Shroud } = await load('/src/view/shroud.ts')
    const f = { ...window.observedBattle, armies: [[], []] }, hero = f.heroes[0]
    const edge = apron(false), layer = terrain(false)
    const x = Math.round((hero.x + edge.x) / LAND_SCALE)
    const y = Math.round((hero.y * TILT + edge.y) / LAND_SCALE)
    const ground = layer.getContext('2d')!.getImageData(x, y, 1, 1).data[3]
    const fog = document.createElement('canvas')
    fog.width = fog.height = 256
    const g = fog.getContext('2d')!
    new Shroud().draw(g, f, 0, 128 - hero.x, 128 - hero.y * TILT, 1, 1)
    return {
      field: [FIELD.width, FIELD.height], borderlands: f.basin?.borderlands,
      texture: [layer.width, layer.height], ground, cover: g.getImageData(128, 128, 1, 1).data[3],
      x: hero.x, y: hero.y, tick: f.tick,
    }
  })
  expect(painted.borderlands).toBe(true)
  expect(painted.field).toEqual([10240, 9216])
  expect(Math.max(...painted.texture)).toBeLessThanOrEqual(4096)
  expect(painted.ground).toBe(255)
  expect(painted.cover).toBe(0)
  expect(painted.x).toBeGreaterThan(10000)
  expect(painted.y).toBeGreaterThan(9000)
  await p.keyboard.down('a')
  await p.waitForFunction(tick => window.observedBattle.tick >= tick + 60, painted.tick)
  await p.keyboard.up('a')
  expect(await p.evaluate(() => window.observedBattle.heroes[0].x)).toBeLessThan(painted.x - 30)
  await shot(p, 'cs-borderlands-edge')
})
