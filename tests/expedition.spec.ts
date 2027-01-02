import { test, expect, type Page } from '@playwright/test'
import { act, bankTalents, clearSkillHover, fixture, newPlayer, shot, stage } from './players'

// Battles with delayed orders need an actual field party. Normal new rooms
// have no followers. Recruit through each captain's own command context.
const fieldParty=`
  for(const seat of [0,1]) battle.asCaptain(seat,()=>{
    const hero=battle.heroes[0]
    if(!battle.basin.journey.join(hero,'shield'))throw Error('Could not recruit the first guard')
  })
`
const startWithGuards=async(h:Page)=>{
  test.skip(!!process.env.PLAY_URL,'This scenario recruits both guards in a local worker before the first packet')
  await fixture(h,fieldParty,351)
}

async function embark(h:Page, g:Page, beforeFirstFrame?:()=>Promise<void>) {
  await shot(h,'world-title')
  await act(h,'expedition').click()
  const code = await h.locator('#room-code').innerText()
  await shot(h,'world-room')
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await expect(g.locator('.coop-lobby #room-code')).toHaveText(code)
  await act(g,'ready').click()
  await act(h,'start').click()
  if(beforeFirstFrame){
    await stage(g,'game')
    await beforeFirstFrame()
  }
  for (const p of [h,g]) {
    await stage(p,'game')
    await expect(p.locator('#road-goal')).toBeVisible()
  }
}

test('Unknown World room code, independent menus, map and guest reconnect',async({browser})=>{
  const h = await newPlayer(browser)
  const g = await newPlayer(browser,true)
  await embark(h,g)
  for(const p of [h,g])await expect(p.locator('[data-force-menu]')).toBeHidden()
  await shot(h,'world-start')
  await g.keyboard.press('m')
  await expect(g.locator('#overview')).toBeVisible()
  await shot(g,'world-map')
  await h.keyboard.down('d')
  await h.waitForTimeout(540)
  await h.keyboard.up('d')
  await g.keyboard.press('m')
  await g.keyboard.press('Tab')
  await expect(g.locator('#command-view')).toBeVisible()
  await g.keyboard.press('Tab')
  await g.keyboard.down('a')
  await g.keyboard.press('Space')
  await g.waitForTimeout(550)
  await g.keyboard.up('a')
  await shot(g,'world-away')
  await g.reload()
  await expect(g.locator('#road-goal')).toBeVisible()
  await expect(g.locator('[data-force-menu]')).toBeHidden()
  await g.keyboard.press('u')
  await expect(g.locator('#armory')).toBeVisible()
  await expect(h.locator('#armory')).toBeHidden()
  await g.close()
  await h.close()
})

test('after recruitment the captains retain independent orders across a guest reconnect',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await startWithGuards(h)
  await embark(h,g)
  for(const p of [h,g])await expect(p.locator('[data-force-menu] b')).toHaveText('1')
  await g.keyboard.press('2')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await expect(h.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await h.keyboard.press('3')
  await expect(h.locator('[data-order=charge]')).toHaveAttribute('aria-pressed','true')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await h.keyboard.press('1')
  await g.reload()
  await expect(g.locator('#road-goal')).toBeVisible()
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await g.keyboard.press('1')
  await expect(g.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await Promise.all([g.close(),h.close()])
})

async function observeInputs(h:Page){
  await h.evaluate(()=>{
    const send=Worker.prototype.postMessage
    Worker.prototype.postMessage=function(message, options?: StructuredSerializeOptions | Transferable[]){
      if(message.type==='input' && !message.retry)
        document.body.dataset['seat'+message.side]=JSON.stringify(message.cmd)
      Reflect.apply(send,this,[message,options])
    }
  })
}

// No recruits are needed for movement. Check the host actually receives
// the replacement tab's input for player two, including the key release.
async function guestWalk(h:Page,g:Page,key:'a'|'d'){
  const input=(seat:number)=>h.evaluate(i=>JSON.parse(document.body.dataset['seat'+i]??'null'),seat)
  await expect(g.locator('#road-goal')).toBeVisible()
  await g.keyboard.down(key)
  try{
    await expect.poll(()=>input(1)).toMatchObject({dx:key==='d'?1:-1,dy:0})
    expect(await input(0)).toMatchObject({dx:0,dy:0})
  }finally{
    await g.keyboard.up(key)
  }
  await expect.poll(()=>input(1)).toMatchObject({dx:0,dy:0})
}

test('auto-attack stays on through Enter and live orders for both captains',async({browser})=>{
  const h=await newPlayer(browser), g=await newPlayer(browser)
  await observeInputs(h)
  await embark(h,g)
  for(const [side,p] of [h,g].entries()){
    const button=p.locator('#hud [data-act=auto]')
    await expect(button).toHaveAttribute('aria-pressed','false')
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed','true')
    await p.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-pressed','true',{timeout:1000})
    await p.keyboard.down('d')
    await p.keyboard.press('Tab')
    await p.keyboard.up('d')
    await expect(p.locator('#command-view')).toBeVisible()
    await p.waitForTimeout(550)
    const cmd=await h.evaluate(i=>JSON.parse(document.body.dataset['seat'+i]!),side)
    expect(cmd).toMatchObject({auto:true,dx:0,dy:0,held:0,press:0})
    await p.keyboard.press('Tab')
    await p.keyboard.press('o')
    await expect(button).toHaveAttribute('aria-pressed','true')
    await expect(button.locator('kbd')).toHaveCount(0)
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed','false')
    await p.keyboard.press('o')
    await expect(button).toHaveAttribute('aria-pressed','false')
  }
  await g.close()
  await h.close()
})

test('a large co-op army switches to smaller updates and both players can check recent performance',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Use a seeded late-game kingdom on the test server')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await fixture(h,"deployTrial(battle,'banners')",351)
  await h.evaluate(()=>{
    const send=RTCDataChannel.prototype.send
    let first=0, count=0, total=0
    RTCDataChannel.prototype.send=function(data:unknown){
      if(data instanceof ArrayBuffer){
        if(!first)first=data.byteLength
        if(++count>5){
          total+=data.byteLength
          document.body.dataset.saving=String(1-total/(count-5)/first)
        }
      }
      Reflect.apply(send,this,[data])
    }
  })
  await embark(h,g)
  await g.keyboard.down('d')
  await g.waitForTimeout(2400)
  await g.keyboard.up('d')
  await expect.poll(()=>h.evaluate(()=>Number(document.body.dataset.saving))).toBeGreaterThan(.3)
  for (const [p,source] of [[g,/画面 \d+ FPS · 网络更新 \d+ 次\/秒/],[h,/Render \d+ FPS · Local updates \d+\/s/]] as const) {
    await clearSkillHover(p)
    await p.keyboard.press('Escape')
    await expect(p.locator('.play-rates')).toContainText(source)
    await shot(p,p===h?'coop-rates-host':'coop-rates-guest')
    await act(p,'resume').click()
  }
  await g.close()
  await h.close()
})

test('a guest order during the first snapshot delay is sent once the army arrives',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    // Withhold world packets. The handshake and start message still arrive.
    await h.evaluate(()=>{
      const send=RTCDataChannel.prototype.send as (this:RTCDataChannel,data:string|ArrayBuffer)=>void
      RTCDataChannel.prototype.send=function(this:RTCDataChannel,data:string|ArrayBuffer){
        if(typeof data==='string'||document.body.dataset.allowWorld)send.call(this,data)
      } as typeof RTCDataChannel.prototype.send
    })
    await embark(h,g,async()=>{
      await expect(g.locator('#road-goal')).not.toBeVisible()
      await g.keyboard.press('2')
      await h.evaluate(()=>{document.body.dataset.allowWorld='yes'})
    })
    await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
    await expect(h.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  }finally{await g.close();await h.close()}
})

test('guest keeps walking when the host is hidden and worker timers slow to 1 Hz',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Throttle the local host worker only')
  const h=await newPlayer(browser),g=await newPlayer(browser)
  await h.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    // Simulate a browser that batches background timers to one per second.
    const body='const setInterval=(fn)=>self.setInterval(fn,1000);\n'+source.replace('msg.scenario','{...msg.scenario,seed:351}')
      .replace(/solo\s*=\s*msg\.solo;?/,`$&;\n${fieldParty}`)
    await route.fulfill({response,body})
  })
  await g.evaluate(async()=>{
    const module='/src/view/world.ts'
    const {World}=await import(module)
    const accept=World.prototype.accept
    World.prototype.accept=function(f:import('../src/game/model').Frame){
      document.body.dataset.walk=JSON.stringify({tick:f.tick,x:f.heroes[0].x})
      return accept.call(this,f)
    }
  })
  await embark(h,g)
  const walk=()=>g.evaluate(()=>JSON.parse(document.body.dataset.walk!) as {tick:number;x:number})
  await h.evaluate(async()=>{
    const module='/src/view/world.ts'
    const {World}:typeof import('../src/view/world')=await import(module)
    const paint=World.prototype.paint
    World.prototype.paint=function(...args){
      if(document.hidden)document.body.dataset.hiddenPaint='yes'
      else document.body.dataset.resumedPaint='yes'
      return paint.apply(this,args)
    }
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await g.waitForTimeout(450)
  const before=await walk()
  await g.keyboard.down('a')
  await g.waitForTimeout(1500)
  await g.keyboard.up('a')
  const after=await walk()
  console.log('Hidden host, 1.5 s of guest movement',before,after)
  expect(after.tick-before.tick).toBeGreaterThan(60)
  expect(before.x-after.x).toBeGreaterThan(95)
  await g.keyboard.press('Tab')
  await expect(g.locator('#command-view')).toBeVisible()
  const opened=await walk()
  await g.waitForTimeout(800)
  expect((await walk()).tick-opened.tick).toBeGreaterThan(26)
  await g.keyboard.press('Tab')
  await h.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(h.locator('body')).toHaveAttribute('data-resumed-paint','yes')
  expect(await h.locator('body').getAttribute('data-hidden-paint')).toBeNull()
  await h.keyboard.press('2')
  await expect(h.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await g.close()
  await h.close()
})

test('guest can stop a charge before its reply arrives',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await startWithGuards(h)
  // Delay the guest's outbound traffic so both commands are in flight together.
  await g.evaluate(()=>{
    const send=RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send=function(data:unknown){
      setTimeout(()=>{if(this.readyState==='open')Reflect.apply(send,this,[data])},180)
    }
  })
  await embark(h,g)
  await expect(g.locator('[data-force-menu] b')).toHaveText('1')
  await expect(g.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await g.keyboard.press('3')
  await g.waitForTimeout(100)
  await g.keyboard.press('2')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await expect(h.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await g.close()
  await h.close()
})

test('guest at a cleared Black Bell can free the town and recruit its defenders',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await fixture(h,`
    const u=b.journey.unliving,t=b.frontier.towns[1],bell=u.parish.bell(t,t.id)
    bell.state='black';bell.known=true;u.view.discovered=true
    Object.assign(battle.partner,{x:t.x,y:t.y,invuln:999})
  `,351)
  await embark(h,g)
  await expect(g.locator('#road-use')).toBeVisible()
  await expect(h.locator('#road-use')).not.toContainText('Bind the dead')
  await g.keyboard.press('f')
  await expect(g.locator('[data-option]').filter({hasText:'收服亡者'})).toBeVisible()
  await g.locator('[data-option]').filter({hasText:'解放居民'}).click()
  await shot(g,'guest-bell-choice')
  await g.locator('[data-road=confirm]').click()
  await expect(g.locator('[data-force-menu] b')).toHaveText('3')
  await expect(h.locator('[data-force-menu]')).toBeHidden()
  await g.close()
  await h.close()
})

test('guest frees and pilots the Walking Citadel beside an idle host, even after reconnecting',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await fixture(h,`
    const city=b.journey.citadel.view
    for(const captain of [h,battle.partner])battle.commandArmy(captain,'hold')
    // A scout can reach the idle host during a slow reload. Exclude knockback
    // so the position assertion measures whether the guest steered both heroes.
    Object.assign(h,{x:city.x+30,y:city.y-12,invuln:999})
    Object.assign(battle.partner,{x:city.x-86,y:city.y+14,dir:0})
    const right=b.creatures.find(m=>m.citadel==='right')
    battle.asCaptain(1,()=>b.wild.damage(right,right.hp,0,false,true))
    const left=b.creatures.find(m=>m.citadel==='left')
    battle.asCaptain(1,()=>b.wild.damage(left,left.hp-1,0,false,true))
  `,351)
  await h.evaluate(async()=>{
    const module='/src/view/world.ts'
    const {World}=await import(module)
    const accept=World.prototype.accept
    World.prototype.accept=function(f:import('../src/game/model').Frame){
      const v=f.basin!.journey!.walking!
      document.body.dataset.city=JSON.stringify({x:v.x,host:f.heroes[0].x,patrol:v.roaming,
        partner:v.partnerOwned,pilot:v.partnerAboard,aboard:v.aboard,guest:f.partner!.x})
      return accept.call(this,f)
    }
  })
  const city=()=>h.evaluate(()=>JSON.parse(document.body.dataset.city!))
  const choose=async(label:string)=>{
    await g.keyboard.press('f')
    await g.locator('[data-option]').filter({hasText:label}).click()
    await g.locator('[data-road=confirm]').click()
  }
  await embark(h,g)
  await expect(g.locator('#road-use')).toContainText('解放并登上行走巨城')
  await g.keyboard.down('j')
  await expect(g.locator('#road-use')).toContainText('F登上行走巨城')
  await g.keyboard.up('j')
  await expect.poll(city).toMatchObject({partner:true,aboard:false})
  await expect(h.locator('#road-use')).toBeHidden()
  const start=await city()
  await shot(h,'citadel-idle-host')
  await choose('登上行走巨城')
  await expect(g.locator('#road-use')).toContainText('巨城指令')
  await expect.poll(city).toMatchObject({pilot:true,aboard:false})
  await g.reload()
  await expect(g.locator('#road-use')).toContainText('巨城指令')
  await g.keyboard.down('d')
  await expect.poll(async()=>(await city()).x).toBeGreaterThan(start.x+65)
  await g.keyboard.up('d')
  await shot(g,'citadel-guest-pilot')
  await shot(h,'citadel-partner-piloting')
  const moved=await city()
  expect(moved.host).toBeCloseTo(start.host)
  expect(moved.guest).toBeCloseTo(moved.x)
  await choose('离开行走巨城')
  await expect(g.locator('#road-use')).toContainText('登上行走巨城')
  await expect.poll(city).toMatchObject({partner:true,pilot:false})
  await expect(h.locator('#road-use')).toBeHidden()
  await choose('登上行走巨城')
  await act(g,'rescue').click()
  await expect.poll(city).toMatchObject({patrol:true,pilot:false})
  await expect(g.locator('#road-use b')).toBeVisible()
  await choose('召回行走巨城')
  await expect.poll(city).toMatchObject({partner:true,pilot:false,patrol:false})
  await g.close()
  await h.close()
})

test('guest opens a chest and keeps her own weapon after reconnecting',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser)
  await fixture(h,`
    const chest = b.wild.frontier.places.find(p=>p.kind==='cache')
    Object.assign(battle.partner,{x:chest.x-158, y:chest.y})
  `,351)
  await embark(h,g)
  await expect(h.locator('#kit-key')).toBeHidden()
  await g.keyboard.down('d')
  await expect(g.locator('#kit-key')).toBeVisible()
  await g.keyboard.up('d')
  await expect(h.locator('#kit-key')).toBeHidden()
  await expect(h.locator('#weapon-offer')).toBeHidden()
  await expect(g.locator('#weapon-offer')).toContainText('Stormcaller')
  await g.locator('[data-kit^=pick-equip-conduit-]').click()
  await expect(g.locator('#weapon-offer')).toBeHidden()
  await g.keyboard.press('u')
  await expect(g.locator('[data-kit=conduit]')).toHaveAttribute('aria-pressed','true')
  await shot(g,'world-chest')
  await g.locator('[data-kit=starter]').click()
  await expect(g.locator('[data-kit=starter]')).toHaveAttribute('aria-pressed','true')
  await g.reload()
  await expect(g.locator('#kit-key')).toBeVisible()
  await g.keyboard.press('u')
  await g.locator('[data-kit=conduit]').click()
  await expect(g.locator('[data-kit=conduit]')).toHaveAttribute('aria-pressed','true')
  await expect(h.locator('#kit-key')).toBeHidden()
  await g.close()
  await h.close()
})

test('guest accepts the first pledge and commissions the town defenses',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser)
  await bankTalents(g)
  await fixture(h,`
    for(let i=0;i<6;i++)battle.advance()
    const town=b.frontier.towns[0]
    for(const guard of b.wild.militia(town.wild)) b.wild.damage(guard,3000,0,true,true)
    b.journey.win(town)
    Object.assign(battle.partner,{x:town.x,y:town.y})
  `,351)
  await embark(h,g)
  const prompt = g.locator('#road-use')
  await expect(prompt).toContainText('pledge')
  await g.keyboard.press('f')
  await g.locator('[data-road=confirm]').click()
  await expect(g.locator('#road-goal')).toContainText('Build in Redwake')
  await expect(prompt).not.toContainText('Choose your first building')
  await g.locator('#town-key').click()
  await g.locator('[data-desk=build]').click()
  // Live updates must leave an unchanged quote focused and clickable.
  const build = g.locator('[data-desk=confirm]'), timer = g.locator('.world-time .timer')
  await expect(build).toContainText('Build Watchtower')
  await build.focus()
  await expect(timer).not.toHaveText(await timer.innerText())
  await expect(build).toBeFocused()
  await build.click()
  // The scout or the new market can still be available after commissioning.
  await expect(prompt).not.toContainText('Choose your first building')
  for (const p of [h,g]) await expect(p.locator('#road-goal')).toContainText('Defend Redwake')
  await g.close()
  await h.close()
})

test('distant guest picks up two Wizard relics and spends just one on Rush',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser,true)
  await fixture(h,`
    const guest=battle.partner
    guest.x+=360
    b.land.drop('relic',guest)
    b.land.drop('relic',guest)
    b.land.drop('device',h)
  `,351)
  await embark(h,g)
  const skill=g.locator('[data-skill=rush] .skill-name')
  await expect(g.locator('#road-use')).toContainText('法师遗物')
  await g.keyboard.press('f')
  const uses = g.locator('[data-skill=rush] i')
  await expect(skill).toHaveText('法术突进')
  await expect(uses).toHaveText('×1')
  await g.keyboard.press('f')
  await expect(uses).toHaveText('×2')
  await expect(skill).toHaveText('法术突进')
  await expect(h.locator('[data-skill=rush] .skill-name')).toHaveText('Rush')
  await shot(g,'world-spells')
  await g.keyboard.press('e')
  await expect(uses).toHaveText('×1')
  await expect(skill).toHaveText('法术突进')
  await g.close()
  await h.close()
})

test('guest commands a large personal garrison and sends it back after founding',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser,true)
  await fixture(h,`
    deployTrial(battle,'banners')
    const guest=battle.partner
    b.land.drop('relic',guest)
  `,351)
  await embark(h,g)
  await expect(g.locator('#road-use')).toContainText('法师遗物')
  await g.keyboard.press('f')
  await expect(g.locator('[data-skill=rush] .skill-name')).toHaveText('法术突进')
  const count=g.locator('#force-picker [data-force=all] b')
  const hostCount=h.locator('[data-force-menu] b')
  const oldHost=await hostCount.innerText()
  await g.keyboard.press('Tab')
  await expect(g.locator('[data-direct=muster]')).toBeVisible()
  const field=Number(await count.innerText())
  await g.locator('[data-direct=muster]').click()
  await expect.poll(async()=>Number(await count.innerText())).toBeGreaterThan(field+15)
  await expect(hostCount).toHaveText(oldHost)
  await g.locator('[data-tactic=hold]').click()
  await expect(g.locator('[data-tactic=hold]')).toHaveAttribute('aria-pressed','true')
  await g.locator('#force-picker [data-force=ranged]').click()
  await g.locator('[data-tactic=charge]').click()
  await expect(g.locator('[data-tactic=charge]')).toHaveAttribute('aria-pressed','true')
  await shot(g,'world-own-army')
  await g.locator('[data-banner=army]').click()
  // Hold through live snapshots, including changes to the drill or march
  // counters. A single release must issue the order to the guest's army.
  const receipt=g.locator('.command-receipt')
  await g.locator('[data-banner=call]').click({delay:420})
  await expect(receipt).toContainText('已发出召集令')
  await g.locator('[data-banner=home]').click({delay:420})
  await expect(receipt).toContainText('返回驻地')
  await expect(hostCount).toHaveText(oldHost)
  await g.locator('[data-banner=orders]').click()
  await expect.poll(async()=>Number(await count.innerText())).toBeLessThan(field+4)
  await expect(g.locator('[data-direct=muster]')).toBeVisible()
  await shot(g,'world-return')
  // Drag across the camp guard line in this 1280x800 checkpoint. A single
  // group order must pull them back out without changing the host's party.
  await g.mouse.move(494,175)
  await g.mouse.down()
  await g.mouse.move(1060,390,{steps:8})
  await g.mouse.up()
  await shot(g,'world-highlight')
  await expect.poll(async()=>Number((await g.locator('.force-heading strong').innerText()).match(/\d+/)?.[0])).toBeGreaterThan(5)
  await g.keyboard.press('1')
  await expect.poll(async()=>Number(await count.innerText())).toBeGreaterThan(field+4)
  await expect(hostCount).toHaveText(oldHost)
  await g.close()
  await h.close()
})

test('guest convenes the council and founds one kingdom for both heroes',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser)
  await fixture(h,`
    deployTrial(battle,'council')
    Object.assign(battle.partner,{x:h.x, y:h.y})
    Object.assign(h,b.journey.home)
  `,351)
  await embark(h,g)
  await expect(g.locator('#road-use')).toContainText('Convene the council')
  await expect(h.locator('#road-use')).not.toContainText('Convene the council')
  await g.keyboard.press('f')
  const confirm = g.locator('[data-council=confirm]')
  await g.locator('.oath-card[data-kind=healer]').click()
  await confirm.click()
  await shot(g,'world-council')
  await confirm.click()
    await expect(g.locator('#co-rulers')).toContainText('Awaiting your co-ruler')
    await expect(g.locator('#co-rulers [data-vote=yes]')).toHaveCount(0)
    await expect(h.locator('#co-rulers')).toContainText('Recovery')
    await expect(h.locator('[data-skill=horn] .skill-name')).not.toHaveText('Recovery')
    await shot(h,'world-council-approval')
    await h.locator('[data-vote=yes]').click()
  for(const p of [h,g]) {
    await expect(p.locator('[data-skill=horn] .skill-name')).toHaveText('Recovery')
    await expect(p.locator('#road-receipt')).toContainText('Orchard Crown founded')
  }
  await shot(h,'world-nation')
  await g.keyboard.press('2')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await expect(h.locator('[data-order=follow]')).toHaveAttribute('aria-pressed','true')
  await h.keyboard.press('1')
  await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
  await g.close()
  await h.close()
})

test('duplicating a guest tab transfers the seat once even when its last notice is lost',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await observeInputs(h)
  await embark(h,g)
  await h.evaluate(()=>{
    const send=RTCDataChannel.prototype.send as (this:RTCDataChannel,data:string|ArrayBuffer)=>void
    let drop=true
    RTCDataChannel.prototype.send=function(this:RTCDataChannel,data:string|ArrayBuffer){
      if(drop && typeof data==='string' && data.includes('"replaced"')){
        drop=false
        return
      }
      send.call(this,data)
    } as typeof RTCDataChannel.prototype.send
  })
  // Opening with an opener copies the current tab's sessionStorage, just like Duplicate Tab.
  const [next]=await Promise.all([
    g.waitForEvent('popup'),
    g.evaluate(()=>{window.open(location.href,'_blank')}),
  ])
  await stage(next,'game')
  await stage(g,'error')
  await expect(g.locator('#app')).toContainText('另一个标签页')
  await guestWalk(h,next,'d')
  await next.waitForTimeout(3100)
  await stage(next,'game')
  await stage(g,'error')
  await stage(h,'game')
  await guestWalk(h,next,'a')
  await Promise.all([h.close(),g.close(),next.close()])
})

test('a returning guest survives a missing host on the first signaling attempt after reload',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await observeInputs(h)
  await embark(h,g)
  await g.addInitScript(()=>{
    const send=WebSocket.prototype.send
    let first=true
    WebSocket.prototype.send=function(data){
      if(first && typeof data==='string' && data.includes('"OFFER"')){
        first=false
        const lost=JSON.stringify({type:'EXPIRE',src:JSON.parse(data).dst})
        setTimeout(()=>this.dispatchEvent(new MessageEvent('message',{data:lost})),20)
        return
      }
      send.call(this,data)
    }
  })
  await g.reload()
  await expect(g.locator('#panel-heading')).toContainText('重连')
  await stage(g,'game')
  await stage(h,'game')
  await guestWalk(h,g,'d')
  await Promise.all([h.close(),g.close()])
})
