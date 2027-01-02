import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage } from './players'

test('scouting the rival camp reveals shield status and the health of visible outer posts',async({page})=>{
  test.skip(!!process.env.PLAY_URL,'Uses local worker fixtures')
  // Start late in a siege while still requiring the real charge and hits.
  await page.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),raw=await response.text()
    const ready=/last\.fill\(0\)/
    expect(raw).toMatch(ready)
    await route.fulfill({response,body:raw.replace(ready,`
      battle.heroes[0].invuln=999
      for(const p of battle.basin.buildings)if(p.owner===1&&p.site<0)p.hp=Math.min(p.hp,90)
      $&`)})
  })
  await page.addInitScript(()=>{
    const painted=new Set<string>(),draw=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,width){
      const mark=innerWidth+' '+text
      if(/Outer |Camp shielded|外防|敌营护盾/.test(text)&&!painted.has(mark)&&this.canvas.closest('#field')){
        painted.add(mark)
        document.body.dataset.siege=[...painted].join('|')
      }
      return width===undefined?draw.call(this,text,x,y):draw.call(this,text,x,y,width)
    }
  })
  await page.goto('/?world=breach')
  await observe(page)
  await page.locator('[data-act=start]').first().click()
  await expect(page.locator('#road-goal')).toBeVisible()
  await page.keyboard.down('d')
  await expect.poll(()=>page.evaluate(()=>document.body.dataset.siege)).toMatch(/Camp shielded|敌营护盾/)
  await page.keyboard.up('d')
  await expect.poll(()=>page.evaluate(()=>document.body.dataset.siege)).toMatch(/(?:Outer |外防).*\d+%/)
  await shot(page,'siege-posts')
  await page.setViewportSize({width:844,height:390})
  await expect.poll(()=>page.evaluate(()=>document.body.dataset.siege)).toMatch(/844 (?:Camp shielded|敌营护盾).*?\d+%/)
  await expect.poll(()=>page.evaluate(()=>document.body.dataset.siege)).toMatch(/844 (?:Outer |外防).*?\d+%/)
  await shot(page,'siege-posts-compact')
  await page.keyboard.press('f')
  await expect(page.locator('#toast')).toContainText(/Press 3 to charge|按 3 冲锋/)
  expect(await page.locator('#toast').evaluate(el=>el.getBoundingClientRect().bottom <
    document.querySelector('.fighter')!.getBoundingClientRect().top)).toBe(true)
  await shot(page,'siege-f')
  const talent=page.locator('#armory.quick-skills:not([hidden]) [data-kit=close]')
  if(await talent.isVisible())await talent.click()
  await page.keyboard.press('3')
  // A kill can advance the era before the last post falls. A solo game
  // pauses on the civilization vote, so choose Later and let combat resume.
  const later=page.locator('button[data-civ=later]')
  await expect.poll(async()=>{
    if(await talent.isVisible())await talent.click()
    if(await later.isVisible())await later.click()
    return page.evaluate(()=>!!window.observedBattle?.exposed?.[1]||window.observedBattle?.camps?.[1]===0)
  },{timeout:42000,intervals:[150,250,450]}).toBe(true)
  await shot(page,'siege-open')
})

test('a visiting rival sees the host volunteer and the posted watch beside the flag',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses a local two-kingdom battle fixture')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await observe(h)
    await fixture(h,`
      const town=b.frontier.towns[1],refuge=b.frontier.towns[12]
      b.creatures=b.creatures.filter(m=>Math.hypot(m.x-town.x,m.y-town.y)>400)
      // Keep this flag clear of Miko's unrelated escort conversation.
      b.journey.nations.princes.view.merchants.length=0
      Object.assign(h,{x:town.x,y:town.y,invuln:999})
      if(!b.journey.found(-1))throw Error('Host could not settle the town')
      Object.assign(h,{x:refuge.x,y:refuge.y})
      Object.assign(battle.partner,{x:town.x,y:town.y,invuln:999,dir:0,weapon:'sword'})
      const volunteer=b.units(0).find(u=>u.hp&&!u.captain&&u.kind==='shield')
      for(const u of b.units(0))if(u.hp)Object.assign(u,{x:refuge.x,y:refuge.y})
      Object.assign(volunteer,{x:town.x+40,y:town.y+8,stun:99,hp:19})
      b.frontier.roadsfolk.postWardens(town,{x:town.x+25,y:town.y-25},1,18)
    `,351)
    await g.evaluate(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText=function(text,x,y,width){
        if(this.canvas.closest('#field')){
          if(text.includes('驻城民兵'))document.body.dataset.warden='true'
          if(text.startsWith('守军 · '))document.body.dataset.volunteer='true'
        }
        return width===undefined?draw.call(this,text,x,y):draw.call(this,text,x,y,width)
      }
    })
    await act(h,'expedition').click()
    await act(h,'kingdoms').click()
    await act(h,'friendlyFire').click()
    await act(g,'join').click()
    await g.locator('#code').fill(await h.locator('#room-code').innerText())
    await g.locator('#codeform button').click()
    await act(g,'ready').click()
    await act(h,'start').click()
    await stage(g,'game')
    await expect(g.locator('body')).toHaveAttribute('data-warden','true')
    await expect(g.locator('body')).toHaveAttribute('data-volunteer','true')
    await shot(g,'pvp-guards')
    await g.keyboard.press('f')
    await expect(g.locator('#toast')).toContainText(/击退附近守军 ×2/)
    await shot(g,'pvp-guards-f')
    await g.keyboard.down('j')
    await expect(g.locator('#road-use')).toContainText('夺取')
    await g.keyboard.up('j')
    await g.keyboard.press('f')
    const transfer=g.locator('#road-modal [data-option]').filter({hasText:'夺取'})
    if(await transfer.isVisible())await transfer.click()
    await g.locator('[data-road=confirm]').click()
    await expect(g.locator('#road-goal')).toContainText('1/2')
    await expect(h.locator('#road-goal')).toContainText('0/2')
    await h.waitForFunction(()=>window.observedBattle?.basin?.journey?.realms?.otherTowns.includes(1))
    await shot(g,'pvp-transfer')
  }finally{await Promise.all([h.close(),g.close()])}
})

test('a summoned army clears the player and the direction of attack without fading rear ranks',async({page})=>{
  await page.route('**/crowd-studio',route=>route.fulfill({contentType:'text/html',body:
    '<style>body{margin:0}canvas{position:absolute;inset:0;width:100%;height:100%}</style><main></main>'}))
  await page.goto('/crowd-studio')
  const poses=await page.evaluate(async()=>{
    const game='/src/game/',view='/src/view/'
    const {Battle}:typeof import('../src/game/battle')=await import(game+'battle.ts')
    const {defaultPlan}:typeof import('../src/game/content')=await import(game+'content.ts')
    const {neutral}:typeof import('../src/game/model')=await import(game+'model.ts')
    const {deployTrial}:typeof import('../src/game/warTrial')=await import(game+'warTrial.ts')
    const {pack,unpackSolo}:typeof import('../src/game/wire')=await import(game+'wire.ts')
    const {World}:typeof import('../src/view/world')=await import(view+'world.ts')
    const {Command}:typeof import('../src/view/command')=await import(view+'command.ts')
    const battle=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,
      plans:[defaultPlan(),defaultPlan()]},true)
    deployTrial(battle,'breach')
    const b=battle.basin!,j=b.journey!,h=battle.heroes[0]
    Object.assign(j.unliving.crown.view,{stage:4,raised:18,path:'undying'})
    const point=(dx:number,dy:number)=>({x:h.x+dx,y:h.y+dy})
    const summon=(role:import('../src/game/afterlife').DeadRole,dx:number,dy:number)=>{
      const m=j.unliving.spawn(role,point(dx,dy),-1,true)
      Object.assign(m,point(dx,dy))
    }
    summon('ghoul',60,0)
    summon('ghoul',-60,0)
    summon('giant',-16,80)
    summon('dragon',-60,82)
    for(let i=0;i<14;i++)summon('revenant',-90+23*(i%7),-39+69*Math.floor(i/7))
    const world=new World()
    await world.mount(document.querySelector('main')!)
    world.reset(0,false)
    world.accept(unpackSolo(pack(battle)))
    // Keep the live overlays (including undead magic and hero markers).
    // Only the strategic menu itself stays closed in this studio.
    const command=new Command(document.createElement('div'),()=>false,()=>{},()=>{})
    command.draw=()=>{}
    function paint(aim:number){
      world.paint(performance.now(),{...neutral(),aim},0,true,k=>k,true,false,false,[],command)
      const bodies=(world as unknown as {sprites:import('pixi.js').Sprite[]}).sprites
      const visible=(w:number)=>bodies.filter(s=>s.visible&&s.texture.width===w).sort((a,b)=>a.x-b.x).map(s=>s.alpha)
      return {ghouls:visible(60),giants:visible(88),dragons:visible(152)}
    }
    return {west:paint(Math.PI),east:paint(0)}
  })
  await shot(page,'undead-crowd')
  expect(poses.east.ghouls).toEqual([1,expect.any(Number)])
  expect(poses.east.ghouls[1]).toBeLessThan(.55)
  expect(poses.west.ghouls[0]).toBeLessThan(.55)
  expect(poses.west.ghouls[1]).toBe(1)
  expect(poses.east.giants[0]).toBeLessThan(.55)
  expect(poses.east.dragons[0]).toBeLessThan(.55)
})
