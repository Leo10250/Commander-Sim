import { expect, test } from '@playwright/test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import type { Sprite } from 'pixi.js'

test('lodge escorts keep the army silhouette and gait through armor and trophy upgrades',async({page})=>{
  await page.route('**/lodge',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/lodge')
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const errors=await page.evaluate(async f=>{
    const scene='/src/view/wolfCrownArt.ts', actors='/src/view/basinArt.ts', model='/src/game/model.ts'
    const {wolfPaint}:typeof import('../src/view/wolfCrownArt')=await import(scene)
    const {sprite}:typeof import('../src/view/basinArt')=await import(actors)
    const pose='/src/view/fieldPose.ts'
    const {gait}:typeof import('../src/view/fieldPose')=await import(pose)
    const {TILT}:typeof import('../src/game/model')=await import(model)
    const el=document.createElement('canvas')
    el.width=el.height=128
    const g=el.getContext('2d',{willReadFrequently:true})!
    g.translate(64,88)
    // The pine crossing suppresses dust, so only the animated body changes.
    const rider={x:400,y:400,moving:true,dir:0,mail:false,hp:180,hurt:-200,bite:-200,pine:1}
    const wolf={...rider,hp:94}
    const point={x:400,y:400}
    const lodges=f.basin!.journey!.heart!.wolves.lodges
    lodges.length=0
    lodges.push({...point,trail:point,town:0,owner:0,duty:'escort',bell:-200,hammer:-200,
      homecoming:-400,called:-1000,trophies:0,pack:[rider,wolf]})
    const lodge=lodges[0]
    const errors:string[]=[]
    for(const [i,kind] of (['wolfRider','wolf'] as const).entries()){
      rider.x=i?900:400
      wolf.x=i?400:900
      const read=(time:number,quiet=false,army=false)=>{
        g.clearRect(-64,-88,128,128)
        if(army){
          const frame=gait(kind,i,time*1000/60,true,quiet)
          sprite(g,kind,0,frame<4?'walk':'stride',false,false,0,undefined,undefined,frame)
        }
        else{
          g.save()
          g.translate(-400,-Math.round(400*TILT))
          wolfPaint(g,f,time,quiet)
          g.restore()
        }
        // Exclude shadows and the ground. A zoomed-up frame,
        // floating name or motionless stand-in changes the silhouette.
        const data=g.getImageData(0,0,128,83).data
        let top=83
        for(let n=3;n<data.length;n+=4)if(data[n]>170){
          top=Math.floor(n/512)
          break
        }
        return {top,art:el.toDataURL()}
      }
      const poses=new Set<string>(),still=new Set<string>()
      for(let time=0;time<26;time++){
        const field=read(time),army=read(time,false,true)
        if(field.top!==army.top||field.top===83)errors.push(kind+' height at '+time)
        poses.add(field.art)
        still.add(read(time,true).art)
      }
      if(poses.size!==8||still.size!==1)errors.push(kind+' gait '+poses.size+'/'+still.size)
      const base=read(0,true)
      lodge.pack[i].mail=true
      const armor=read(0,true)
      if(armor.art===base.art||armor.top!==base.top)errors.push(kind+' armor')
      if(!i){
        lodge.trophies++
        const snow=read(0,true)
        if(snow.art===armor.art||snow.top!==base.top)errors.push('white wolf')
      }
    }
    return errors
  },unpackSolo(pack(game)))
  expect(errors).toEqual([])
})

test('road patrols, charter riders and lodge packs keep town colours on either screen after capture',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Inspect the local game textures')
  await page.route('**/town-patrols',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/town-patrols')
  const views=([undefined,'peace','war'] as const).flatMap(kingdoms=>{
    const game=new Battle(40,1,{seed:351,growth:true,opening:true,adventure:true,expedition:true,kingdoms,
      plans:[defaultPlan(),defaultPlan()]},true)
    return ([0,1] as const).map(seat=>game.asCaptain(seat,()=>unpackExpedition(pack(game))))
  })
  const errors=await page.evaluate(async frames=>{
    const view='/src/view/',model='/src/game/model.ts'
    const {FrontierLife}:typeof import('../src/view/frontierLife')=await import(view+'frontierLife.ts')
    const {WealthGround}:typeof import('../src/view/wealthArt')=await import(view+'wealthArt.ts')
    const {wolfPaint,wolfGround}:typeof import('../src/view/wolfCrownArt')=await import(view+'wolfCrownArt.ts')
    const {TILT}:typeof import('../src/game/model')=await import(model)
    const life=new FrontierLife(),wealth=new WealthGround(),errors:string[]=[]
    const el=document.createElement('canvas')
    el.width=el.height=96
    const g=el.getContext('2d',{willReadFrequently:true})!
    const blue=0x2874ff,yellow=0xffe42b,red=0xf5483d,neutral=0x978673
    for(const f of frames){
      const world=f.basin!.frontier!,j=f.basin!.journey!,realm=j.realms
      const p={x:Math.round(f.heroes[0].x)+100,y:Math.round(f.heroes[0].y)}
      const ox=48-p.x,oy=64-Math.round(p.y*TILT)
      const teams=realm?['host','guest','enemy','neutral']:['shared','enemy','neutral']
      for(const team of teams){
        const owner=team==='neutral'?-1:team==='enemy'?1:0
        world.towns[0].owner=owner
        if(realm)realm.otherTowns=owner===0&&realm.captain!==Number(team==='guest')?[0]:[]
        const check=(label:string,paper:HTMLCanvasElement,x=0,y=0,w=paper.width,h=paper.height)=>{
          const data=paper.getContext('2d')!.getImageData(x,y,w,h).data,swatches=new Set<number>()
          for(let i=0;i<data.length;i+=4)if(data[i+3]===255)swatches.add(data[i]<<16|data[i+1]<<8|data[i+2])
          const expected=team==='shared'?[blue,yellow]:[team==='guest'?yellow:team==='host'?blue:team==='enemy'?red:neutral]
          if([blue,yellow,red,neutral].some(color=>swatches.has(color)!==expected.includes(color))||swatches.has(0x3679ff))
            errors.push([realm?.mode,realm?.captain,team,label].join('/'))
        }
        for(const role of ['warden','rider'] as const){
          world.folk=[{...p,id:1,name:'',role,side:owner,home:0,hp:100,max:100,dir:0,moving:false,hit:-200}]
          life.update(f,0,ox,oy,1,96,96,true)
          const tex=(life.children.filter(c=>c.visible).at(-1) as Sprite).texture
          check(role,tex.source.resource as HTMLCanvasElement,tex.frame.x,tex.frame.y,tex.width,tex.height)
        }
        f.tick++
        j.wealth!.crown.patrol={...p,town:0,dir:0}
        wealth.update(f,ox,oy,1,96,96,0,true)
        check('charter',wealth.texture.source.resource as HTMLCanvasElement,32,32,96,96)
        j.heart!.wolves.lodges=[{...p,town:0,owner,trail:p,duty:'patrol',trophies:0,bell:-200,hammer:-200,
          homecoming:-400,called:-1000,pack:[{...p,hp:180,dir:0,moving:false,mail:true,bite:-200,hurt:-200}]}]
        g.setTransform(1,0,0,1,ox,oy)
        g.clearRect(-ox,-oy,96,96)
        wolfPaint(g,f,0,true)
        check('wolf rider',el)
        const homes=j.heart!.homes
        homes.push({...p,town:0,owner,kind:'wolfRider',level:1,born:0,name:'Fen',capital:false,deeds:0,path:[]})
        g.clearRect(-ox,-oy,96,96)
        g.setTransform(.5,0,0,.5,48-p.x/2,64-Math.round(p.y*TILT)/2)
        wolfGround(g,f,0,true)
        check('lodge ribbons',el,16,42,67,7)
        homes.pop()
      }
    }
    return errors
  },views)
  expect(errors).toEqual([])
})
