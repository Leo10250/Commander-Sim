import { expect, test } from '@playwright/test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackSolo } from '../src/game/wire'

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
