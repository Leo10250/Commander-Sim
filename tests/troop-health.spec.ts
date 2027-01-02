import { expect, test } from '@playwright/test'
import { shot } from './players'

test('forty troops at a flag keep the capture reason clear and lose bars after healing',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Uses local frame studios')
  await page.route('**/troop-studio',route=>route.fulfill({contentType:'text/html',body:
    '<style>body{margin:0}canvas{position:absolute;inset:0;width:100%;height:100%}</style><main></main>'}))
  await page.goto('/troop-studio')
  await page.evaluate(async()=>{
    const game='/src/game/',view='/src/view/'
    const {Battle}:typeof import('../src/game/battle')=await import(game+'battle.ts')
    const {defaultPlan,TYPES}:typeof import('../src/game/content')=await import(game+'content.ts')
    const {arms}:typeof import('../src/game/diaspora')=await import(game+'diaspora.ts')
    const {neutral,TILT}:typeof import('../src/game/model')=await import(game+'model.ts')
    const {pack,unpackExpedition}:typeof import('../src/game/wire')=await import(game+'wire.ts')
    const {World}:typeof import('../src/view/world')=await import(view+'world.ts')
    const {Command}:typeof import('../src/view/command')=await import(view+'command.ts')
    const {deadSigns}:typeof import('../src/view/unlivingSigns')=await import(view+'unlivingSigns.ts')
    const battle=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
      plans:[defaultPlan(),defaultPlan()]},true)
    const b=battle.basin!,site=b.sites.findIndex(p=>p.name==='ruins')
    const {x,y}=b.sites[site]
    Object.assign(battle.heroes[0],{x,y,dir:0})
    Object.assign(battle.partner!,{x:x+300,y:y+180})
    const m=b.journey!.unliving.spawn('knight',{x:x+200,y:y+92},-1,true)
    Object.assign(m,{x:x+200,y:y+92})
    b.survey[0].refresh(b,0)
    const f=unpackExpedition(pack(battle)),v=f.basin!,j=v.journey!,d=j.diaspora!
    const dead=j.afterlife!.allies.find(p=>p.undead?.role==='knight')!
    j.founded=true
    j.localFlag={site,guards:0,unsafe:false,pressure:{here:40,need:6,enemy:0,resisted:false}}
    Object.assign(v.sites[site],{owner:-1,raising:0,progress:.33,guarded:false})
    j.partnerCompany=[]
    d.members=[]
    const ranks=f.armies[0]
    for(let i=0;i<40;i++){
      const specialist=(['ironwolf','thunder','ironwing','skyaxe'] as const)[i%4]
      const kind=i===0?'shield':i===1?'fireDrake':arms[specialist]
      const point=i===0?{x:x-200,y:y+92}:i===1?{x:x-200,y:y-92}:i===2?{x:x+200,y:y-92}:
        {x:x-90+i%7*29,y:y-40+Math.floor(i/7)*24}
      Object.assign(ranks[i],{...point,kind,hp:TYPES[kind].hp,veteran:i===0?2:0})
      if(i>=2)d.members.push({soldier:i,town:0,side:0,kind:specialist,born:f.tick-500,
        honors:0,veteran:i%5===0,ready:0})
      if(i===0||i===2||i>21)j.partnerCompany.push(i)
    }
    const world=new World()
    await world.mount(document.querySelector('main')!)
    const command=new Command(document.createElement('div'),()=>false,()=>{},()=>{})
    let cover=0
    command.draw=(g,s,ox,oy,z)=>{
      deadSigns(g,s,p=>({x:ox+p.x*z,y:oy+p.y*TILT*z}),z,()=>{})
      // The commander is on the lower canvas. Wings and ground shadows
      // on the upper one must both leave the face clear in dense ranks.
      const face=new DOMPoint(ox+s.heroes[0].x*z,oy+(s.heroes[0].y*TILT-16)*z).matrixTransform(g.getTransform())
      const {data}=g.getImageData(Math.round(face.x)-2,Math.round(face.y)-2,5,5)
      cover=Math.max(...data.filter((_,i)=>i%4===3))
    }
    const brush=CanvasRenderingContext2D.prototype,fill=brush.fillRect,letter=brush.fillText
    const bars:string[]=[],words:string[]=[]
    brush.fillRect=function(x,y,w,h){
      if(this.canvas.closest('main')){
        if(this.fillStyle==='#0d1a30'&&h===6)bars.push('troop')
        if(this.fillStyle==='#58223b'&&h===4)bars.push('specialist')
        if(this.fillStyle==='#37dbc0'&&h===3)bars.push('summon')
      }
      fill.call(this,x,y,w,h)
    }
    brush.fillText=function(text,x,y,width){
      if(this.canvas.closest('main'))words.push(text)
      if(width===undefined)letter.call(this,text,x,y)
      else letter.call(this,text,x,y,width)
    }
    function paint(hurt:boolean,distant:boolean){
      for(const u of ranks.slice(0,3))u.hp=TYPES[u.kind!].hp-Number(hurt)
      dead.hp=dead.max-Number(hurt)
      world.reset(0,false)
      world.accept(f)
      world.zoomBy(distant?-1:.7)
      bars.length=words.length=0
      world.paint(performance.now(),{...neutral(),aim:0},0,true,k=>k,true,false,false,[],command)
      return {bars:bars.sort(),words,cover}
    }
    Object.assign(window,{paint})
  })
  const paint=(hurt:boolean,distant=false)=>page.evaluate(args=>(window as unknown as {
    paint(hurt:boolean,distant:boolean):{bars:string[];words:string[];cover:number}
  }).paint(args.hurt,args.distant),{hurt,distant})
  const healthy=await paint(false)
  await shot(page,'troops-full')
  const hit=await paint(true)
  await shot(page,'troops-injured')
  const healed=await paint(false)
  await page.setViewportSize({width:844,height:390})
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const compact=await paint(false,true)
  await shot(page,'troops-compact')
  expect(healthy.bars).toEqual([])
  expect(healthy.cover).toBeLessThan(32)
  expect(hit.bars).toEqual(['specialist','summon','troop','troop'])
  expect(healed.bars).toEqual([])
  expect(compact.bars).toEqual([])
  for(const frame of [healthy,hit,healed,compact]){
    const words=frame.words.join(' ')
    expect(words).toMatch(/33%/)
    expect(words).toMatch(/Ground 40 \(min 6\)|地面兵 40（至少 6）/)
    expect(words).toMatch(/Hold the ring|守住占领圈/)
    expect(words).not.toMatch(/Guards 0|守军 0/)
  }
})
