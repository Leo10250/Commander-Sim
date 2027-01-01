import { expect, test } from '@playwright/test'
import { WEAPONS } from '../src/game/content'
import { weapons, type Blade } from '../src/game/treasures'

test('weapons stay in the hand and leave room for the commander rim at every level', async ({ page }) => {
  await page.route('**/weapon-studio', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/weapon-studio')
  const errors = await page.evaluate(async ({ kits, blades }) => {
    const art = '/src/view/art.ts', hero = '/src/view/heroArt.ts'
    const gear = '/src/view/heroWeapon.ts', poses = '/src/view/fieldPose.ts'
    const { POSES }: typeof import('../src/view/art') = await import(art)
    const { heroPixels }: typeof import('../src/view/heroArt') = await import(hero)
    const { handWeapon }: typeof import('../src/view/heroWeapon') = await import(gear)
    const { weaponPitch }: typeof import('../src/view/fieldPose') = await import(poses)
    const sheet = document.createElement('canvas')
    sheet.width = sheet.height = 96
    const g = sheet.getContext('2d', { willReadFrequently: true })!
    g.imageSmoothingEnabled = false
    g.translate(48, 66)
    const errors: string[] = []
    const clear = () => g.clearRect(-48, -66, 96, 96)
    const opaque = (x: number, y: number) => g.getImageData(x + 48, y + 66, 1, 1).data[3] > 0
    for (const id of [...kits, ...Object.keys(blades) as Blade[]]) {
      const named = id in blades ? id as Blade : undefined
      const weapon = named ? blades[named] : id as typeof kits[number]
      for (let rank = 0; rank < 12; rank++) {
        clear()
        handWeapon(g, weapon, rank, named, 'follow')
        if (!opaque(0,0) || !opaque(0,-1)) errors.push(id+' missed the grip at '+rank)
        if (weapon === 'bow') {
          if (opaque(5,0) || opaque(0,-16)) errors.push(id+' loose arrow or tall limb')
          clear()
          handWeapon(g, weapon, rank, named, 'lift')
          if (!opaque(-12,0) || !opaque(5,0)) errors.push(id+' bowstring detached')
        }
        for (const pose of POSES) {
          const pitches = new Set([-2,-1,0,1,2].map(step => weaponPitch(pose,step*Math.PI/4)))
          for (const pitch of pitches) {
            clear()
            heroPixels(g, 0, pose, weapon, 'lightArmor', rank, 0, { weapon: named }, pitch)
            // The 72 px atlas has 36 px on either side and 18 px below the feet.
            g.clearRect(-35, -53, 70, 70)
            if (g.getImageData(0,0,96,96).data.some(value => value !== 0))
              errors.push([id,rank,pose,pitch].join('/'))
          }
        }
      }
    }
    return errors
  }, { kits: WEAPONS, blades: weapons })
  expect(errors).toEqual([])
})

test('Winterglass travels with its bearer in the field and after resurrection', async ({ page }) => {
  await page.route('**/weapon-studio', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/weapon-studio')
  const found = await page.evaluate(async () => {
    const game = '/src/game/battle.ts', content = '/src/game/content.ts', trial = '/src/game/warTrial.ts'
    const relics = '/src/view/worldRelics.ts', wire = '/src/game/wire.ts'
    const { Battle }: typeof import('../src/game/battle') = await import(game)
    const { defaultPlan }: typeof import('../src/game/content') = await import(content)
    const { deployTrial }: typeof import('../src/game/warTrial') = await import(trial)
    const { pack, unpackSolo }: typeof import('../src/game/wire') = await import(wire)
    const { relicBearers }: typeof import('../src/view/worldRelics') = await import(relics)
    return (['bequest','patrol','five'] as const).map(mode => {
      const battle = new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
      deployTrial(battle,mode)
      const b = battle.basin!
      if (mode === 'bequest') b.journey!.relics.exchange('glacier',b.units(0)[0].serial)
      for (let i=0; i<6; i++) battle.advance()
      const frame = unpackSolo(pack(battle))
      const drawn = structuredClone(frame)
      const held = relicBearers(frame, drawn)
      const body = held?.byBlade.get('glacier')
      return [frame.basin!.journey!.relic!.bow.holder,body?.kind,body && held?.byBody.get(body)?.weapon]
    })
  })
  expect(found).toEqual([
    ['captain','archer','glacier'],
    ['captain','horseBow','glacier'],
    ['knight',expect.any(String),'glacier'],
  ])
})
