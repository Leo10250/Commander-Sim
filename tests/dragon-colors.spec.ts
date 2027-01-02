import { expect, test } from '@playwright/test'
import type { Side } from '../src/game/model'

test('Ember, roost dragons and recruited flyers keep their colours on both screens', async ({ page }) => {
  test.skip(!!process.env.PLAY_URL, 'Inspect the local game textures')
  await page.route('**/dragons', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/dragons')
  const errors = await page.evaluate(async () => {
    const game = '/src/game/', view = '/src/view/'
    const { Battle }: typeof import('../src/game/battle') = await import(game + 'battle.ts')
    const { defaultPlan }: typeof import('../src/game/content') = await import(game + 'content.ts')
    const { SIDES }: typeof import('../src/game/model') = await import(game + 'model.ts')
    const { pack, unpackExpedition }: typeof import('../src/game/wire') = await import(game + 'wire.ts')
    const { canvas }: typeof import('../src/view/art') = await import(view + 'art.ts')
    const { dragon, wildheartArt }: typeof import('../src/view/wildheartArt') = await import(view + 'wildheartArt.ts')
    const { basinAtlas }: typeof import('../src/view/basinArt') = await import(view + 'basinArt.ts')
    const errors: string[] = []
    function check(tag: string, tile: HTMLCanvasElement, seat?: Side, x=0, y=0, w=tile.width, h=tile.height) {
      const pixels = tile.getContext('2d')!.getImageData(x,y,w,h).data
      let blue=0, yellow=0, total=0
      for(let i=0;i<pixels.length;i+=4){
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
        if(pixels[i+3]!==255)continue
        total++
        if(b>r+60 && b>g+25)blue++
        if(r>b+85 && g>b+75 && g>r*.72)yellow++
      }
      if(!total || (seat===0 ? blue<total*.18 : blue>total*.01) || (seat===1 && yellow<total*.18))
        errors.push(tag+' · '+blue+' blue, '+yellow+' yellow of '+total)
    }

    // A coloured saddle or membrane cannot compensate for blue scales.
    const atlas=basinAtlas()
    for(const seat of [0,1,'neutral','enemy'] as const){
      const owner=typeof seat==='number'?seat:undefined
      const tile=dragon(seat!=='enemy',0,false,false,false,seat)
      check(seat+' head',tile,owner,70,25,36,23)
      check(seat+' body',tile,owner,33,45,32,20)
      check(seat+' wing',tile,owner,3,4,52,36)
      check(seat+' fallen',dragon(seat!=='enemy',0,false,true,false,seat),owner)
      check(seat+' hatchling',dragon(seat!=='enemy',6,true,false,true,seat),owner)
      for(const kind of ['dragon','mountedDragon','fireDrake','scout'] as const){
        const t=atlas(kind,seat==='enemy'?1:0,false,'idle',false,false,0,undefined,undefined,0,seat)
        const {x,y,width,height}=t.frame
        check(seat+' '+kind,t.source.resource as HTMLCanvasElement,owner,x,y,width,height)
      }
    }
    atlas.flush()
    // Claim one egg at a time. Reuse the same image cache across both
    // viewers, including the guest watching a shared host take flight.
    for(const kingdoms of [undefined,'peace','war'] as const)for(const owner of SIDES){
      if(!kingdoms&&owner)continue
      const battle=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
        plans:[defaultPlan(),defaultPlan()]},true)
      const roost=battle.basin!.journey!.roost, wing=roost.view
      const rider=battle.captain(owner)
      Object.assign(rider,wing.egg)
      roost.advance()
      wing.heat=1
      roost.advance()
      wing.growth=1
      roost.advance()
      // Keep the nest, Vesper and their effects outside the sample.
      Object.assign(wing,{mother:undefined,warden:undefined,plundered:1})
      Object.assign(rider,{x:3500,y:3000,dir:Math.PI})
      Object.assign(battle.captain(owner?0:1),{x:3560,y:3000})
      Object.assign(wing.ally!,{x:3350,y:3000,dir:Math.PI})
      battle.tick=145
      for(const mounted of [false,true]){
        if(mounted)battle.asCaptain(owner,()=>roost.rider.toggle())
        for(const viewer of SIDES){
          const f=battle.asCaptain(viewer,()=>unpackExpedition(pack(battle)))
          if(viewer)f.visiting=true
          const v=f.basin!.journey!.dragon,p=v.ally!,g=canvas(256,220)
          if(!!(v.mounted||v.partnerMounted)!==mounted)errors.push('missing rider')
          wildheartArt(g,f,q=>({x:128+q.x-p.x,y:185+q.y-p.y}),1,false)
          check([kingdoms,owner,mounted,viewer].join('/'),g.canvas,owner)
        }
      }
    }
    return errors
  })
  expect(errors).toEqual([])
})
