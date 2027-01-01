import { expect, test } from '@playwright/test'
import type { Pose } from '../src/view/art'
import type { Side } from '../src/game/model'
import { field } from './fixture'

test('alien units retain their owner, motion and takeover clearance in every pose',async({page})=>{
  const {blue}=field()
  Object.assign(blue,{primary:'industry',path:'alien',phase:2,era:3})
  await page.route('**/alien-gallery',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/alien-gallery')
  const errors=await page.evaluate(async team=>{
    const art='/src/view/art.ts',figures='/src/view/basinArt.ts'
    const {POSES,colors}:typeof import('../src/view/art')=await import(art)
    const {sprite,miniFigure,figureStudy}:typeof import('../src/view/basinArt')=await import(figures)
    const roles=['alienGuard','laser','aegisDrone','repairDrone','interceptor','plasma','ufo','saucer'] as const
    const sheet=document.createElement('canvas')
    sheet.width=sheet.height=96
    const g=sheet.getContext('2d',{willReadFrequently:true})!
    g.translate(48,66)
    const errors:string[]=[]
    const portraits=new Set<string>()
    for(const role of roles){
      const wild=role==='saucer'
      const draw=(side:Side,pose:Pose,frame:number)=>{
        g.clearRect(-48,-66,96,96)
        sprite(g,role,side,pose,false,wild,team.era,team,undefined,frame)
      }
      for(const side of [0,1] as const){
        const dye=parseInt(colors[side].slice(1),16)
        for(const pose of POSES)for(let frame=0;frame<8;frame++){
          draw(side,pose,frame)
          const pixels=g.getImageData(0,0,96,96).data
          let owner=0,outside=false
          for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]){
            // The atlas is 72 square, anchored at (36,54), with a 1 px local outline.
            const x=(i/4)%96-48,y=Math.floor(i/384)-66
            if(x < -35||x>=35||y < -53||y>=17)outside=true
            if((pixels[i]<<16|pixels[i+1]<<8|pixels[i+2])===dye)owner++
          }
          if(outside)errors.push([role,side,pose,frame,'clipped'].join('/'))
          if(wild?owner!==0:owner<8)errors.push([role,side,pose,frame,'dye',owner].join('/'))
        }
      }
      const frames=new Set<string>(),actions=new Set<string>()
      for(let n=0;n<8;n++){
        draw(0,n<4?'walk':'stride',n)
        frames.add(sheet.toDataURL())
      }
      for(const pose of ['idle','lift','cut','follow'] as const){
        draw(0,pose,0)
        actions.add(sheet.toDataURL())
      }
      if(frames.size!==8||actions.size!==4)errors.push(role+' lost a movement or attack frame')
      if(!figureStudy(role,wild))errors.push(role+' lost its study')
      portraits.add(miniFigure(role,0,wild,team.era,false,undefined,0,team))
    }
    if(portraits.size!==roles.length)errors.push('duplicate portraits')
    return errors
  },blue)
  expect(errors).toEqual([])
})
