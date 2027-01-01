import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage } from './players'

test('A guest identifies the lightning marker on M and sends actual ground troops to reopen that road',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Requires the local campaign worker and loopback signalling')
  test.setTimeout(130000)
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await fixture(host,`
      b.wild.schedule('storm',12)
      const p=b.event.points[0]
      // Isolate the dispatch from nearby wild packs. Unit movement and
      // command validation still run through the two real clients.
      b.creatures=b.creatures.filter(m=>Math.hypot(m.x-p.x,m.y-p.y)>900)
      const captain=battle.captain(1)
      Object.assign(captain,{x:p.x-190,y:p.y,invuln:999})
      battle.asCaptain(1,()=>{
        for(const kind of ['shield','archer'])
          if(!b.journey.join({x:p.x-190,y:p.y+40},kind))throw Error('No recruits')
      })
      battle.asCaptain(1,()=>b.survey[0].refresh(b,0))
    `,351)
    await observe(host)
    await act(host,'expedition').click()
    const code=await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await expect(guest.locator('.coop-lobby #room-code')).toHaveText(code)
    await act(guest,'ready').click()
    await act(host,'start').click()
    for(const p of [host,guest])await stage(p,'game')
    const card=guest.locator('.global[data-event=storm]')
    await expect(card).toContainText('魔法风暴')
    const at=await host.evaluate(async()=>{
      const source='/src/game/model.ts'
      const {FIELD}:typeof import('../src/game/model')=await import(source)
      const p=window.observedBattle.basin!.event!.points[0]
      return {x:p.x/FIELD.width,y:p.y/FIELD.height}
    })
    await shot(guest,'storm-field')
    await shot(host,'storm-field-en')
    await host.keyboard.press('m')
    await host.locator('#overview [data-atlas=hazard]').click()
    await expect(host.locator('#overview [data-atlas=send]')).toBeDisabled()
    await expect(host.locator('#overview .chart-status')).toContainText('No free ground troops')
    await shot(host,'storm-no-company')
    await host.keyboard.press('Escape')
    await guest.keyboard.press('m')
    const map=guest.locator('#overview'),canvas=map.locator('canvas')
    await expect(map.locator('[data-atlas=hazard]')).toContainText('魔法风暴')
    const rect=await canvas.boundingBox()
    await canvas.click({position:{x:rect!.width*at.x,y:rect!.height*at.y}})
    await expect(map.locator('#destination')).toContainText('↔')
    await expect(map.locator('.chart-note')).toContainText('共得 1 雷石')
    await expect(map.locator('.chart-effect')).toContainText('地面兵')
    const send=map.locator('[data-atlas=send]')
    await expect(send).toContainText('派兵封印')
    await expect(send).toBeEnabled()
    await shot(guest,'storm-overview')
    await send.click()
    await expect(map).toBeHidden()
    await host.waitForFunction(()=>window.observedBattle.basin?.event?.storm?.[0]?.worked[1],undefined,{timeout:60000})
    await shot(guest,'storm-sealing')
    await host.waitForFunction(()=>window.observedBattle.basin?.journey?.reports?.some(
      r=>r.kind==='roadStorm'&&r.captain===1&&r.reward!==undefined),undefined,{timeout:45000})
    await expect(card).toContainText('魔法风暴 · 1')
    await guest.setViewportSize({width:390,height:844})
    await guest.keyboard.press('m')
    await map.locator('[data-atlas=hazard]').click()
    await expect(map.locator('#destination')).toContainText('↔')
    await expect(map.locator('.chart-effect')).toContainText('地面兵')
    await shot(guest,'storm-mobile')
    await send.scrollIntoViewIfNeeded()
    await expect(send).toBeInViewport()
    await expect(send).toContainText('派兵封印')
    await shot(guest,'storm-mobile-order')
  }finally{
    await guest.close()
    await host.close()
  }
})
