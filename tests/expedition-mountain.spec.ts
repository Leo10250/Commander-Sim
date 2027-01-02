import { expect, test, type Page } from '@playwright/test'
import { act, bankTalents, newPlayer, observe, shot, stage } from './players'

// The save graph needs the original identities from a pristine, seeded
// world. Apply the checkpoint only after the real campaign was created.
async function checkpoint(p:Page,setup:string){
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch()
    const source=await response.text()
    const start=/battle\s*=\s*new Battle\(msg\.size/
    const ready=/trialStep\s*=\s*(?:void 0|undefined);/
    expect(source).toMatch(start)
    expect(source).toMatch(ready)
    await route.fulfill({response,body:"import { withEscorts } from '/tests/fieldParty.ts'\n"+source
      .replace(start,'msg.scenario.seed=351; $&')
      .replace(ready,`$& {withEscorts(battle); const b=battle.basin,h=battle.heroes[0]; ${setup}}`)})
  })
}

async function join(h:Page,g:Page){
  const code=await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await expect(g.locator('.coop-lobby #room-code')).toHaveText(code)
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g])await stage(p,'game')
  return code
}

// Start at a liberated village's mine checkpoint. All crossings, choices,
// combat inputs and withdrawals still use the real browser/worker protocol.
async function cross(p:Page){
  await expect(p.locator('#road-use')).toContainText(/Mountain Pass|越过山隘/)
  await p.keyboard.press('f')
  const option=p.locator('#road-modal [data-option]').filter({hasText:/Mountain Pass|越过山隘/}).first()
  const all=p.locator('.pass-card [data-pass=all]')
  await expect(option.or(all).first()).toBeVisible()
  if(await option.isVisible())await option.click()
  await expect(p.locator('.pass-card .pass-coop')).toContainText(/Co-ruler|共治者/)
  await all.click()
  await expect(p.locator('.pass-exit [data-pass=withdraw]')).toBeVisible()
}

test('Co-rulers cross separately, control the mine, reconnect and come home independently',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Requires the local campaign worker and loopback signalling')
  test.setTimeout(150000)
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await checkpoint(h,`
      const j=b.journey,t=b.frontier.towns[1]
      Object.assign(h,{x:t.x,y:t.y})
      j.win(t)
      if(!j.found(-1))throw Error('Missing pledge')
      j.founded=true
      const gate={x:t.x+310,y:t.y>1050?t.y-760:t.y+760}
      j.pass={gate,revealed:battle.tick}
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        j.pass.atMine=true
        j.pass.foothold={ruins:true,works:{mine:true,ridge:false,plan:'ram',built:'ram'}}
        Object.assign(battle.heroes[0],gate,{invuln:999})
        b.survey[0].refresh(b,0)
      })
    `)
    await observe(h)
    await act(h,'expedition').click()
    const code=await join(h,g)
    await cross(g)
    await expect(h.locator('.pass-card')).toBeHidden()
    await h.keyboard.press('m')
    await expect(h.locator('#overview')).toBeVisible()
    await g.keyboard.press('f')
    await g.locator('.pass-card [data-pass^="captain/"]').first().click()
    await expect(g.locator('.pass-watch')).toBeVisible()
    await h.keyboard.press('m')
    await cross(h)
    await expect(h.locator('.pass-watch')).toBeHidden()
    await h.waitForFunction(()=>window.observedBattle.basin?.journey?.pass?.expedition?.companion?.troops.length)
    await g.keyboard.press('Tab')
    await expect(g.locator('.pass-card .watch-field')).toBeVisible()
    await expect(h.locator('.pass-card')).toBeHidden()
    await g.keyboard.press('d')
    await expect(g.locator('.pass-card')).toBeHidden()
    await g.keyboard.press('e')
    await expect(g.locator('#hud [data-skill=rush]')).toHaveAttribute('data-state','cooling')
    await shot(g,'shared-mine')
    await g.reload()
    await expect(g.locator('.pass-watch')).toBeVisible()
    await g.locator('.pass-exit [data-pass=withdraw]').click()
    await g.locator('.pass-card [data-pass=ascend]').click()
    await h.waitForFunction(()=>!!window.observedBattle.basin?.journey?.pass?.expedition?.companion?.hero)
    await shot(h,'shared-mountain')
    await h.keyboard.press('Escape')
    await act(h,'saveExpeditionLeave').click()
    await stage(h,'home')
    await g.goto('/')
    await h.reload()
    await act(h,'continueExpedition').click()
    expect(await join(h,g)).not.toBe(code)
    for(const p of [h,g])await expect(p.locator('.pass-exit [data-pass=withdraw]')).toBeVisible()
    await h.keyboard.press('m')
    await expect(h.locator('.trail-map')).toBeVisible()
    await expect(g.locator('.pass-card')).toBeHidden()
    await h.keyboard.press('Escape')
    for(const p of [g,h]){
      await p.locator('.pass-exit [data-pass=withdraw]').click()
      await p.locator('.pass-card [data-pass=return]').click()
      await p.locator('.pass-card [data-pass=finish]').click()
      await expect(p.locator('#road-use')).toContainText(/Mountain Pass|越过山隘/)
      if(p===g)await expect(h.locator('.pass-exit [data-pass=withdraw]')).toBeVisible()
    }
  }finally{
    await g.close()
    await h.close()
  }
})

test('Two allied kingdoms see the actual last blow, establish different sites and invite different passengers',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Requires the local campaign worker and loopback signalling')
  test.setTimeout(120000)
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    // Stage both founders at the final encounter. Only a real attack from
    // the guest can finish the fight, and both clients must see the result.
    await checkpoint(h,`
      const j=b.journey
      const step=()=>{for(let i=0;i<6;i++)battle.advance()}
      step()
      for(const seat of [1,0]){
        battle.asCaptain(seat,()=>{
          const t=b.frontier.towns[seat?1:12]
          Object.assign(battle.heroes[0],{x:t.x,y:t.y})
          if(!j.found(-1))throw Error('Missing capital '+seat)
          j.founded=true
        })
        step()
      }
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        Object.assign(battle.heroes[0],j.pass.gate)
        if(!passOrder(b,'prepare')||!passOrder(b,'friends'))throw Error('Could not enter '+seat)
        const p=j.pass.expedition
        p.village=true
        if(seat){
          Object.assign(p.hero,{x:p.boss.x-50,y:p.boss.y,dir:0})
          Object.assign(p.boss,{active:true,open:9999,hp:1})
        }
      })
    `)
    await act(h,'expedition').click()
    await act(h,'kingdoms').click()
    await join(h,g)
    await expect(g.locator('.pass-exit [data-pass=withdraw]')).toBeVisible()
    await g.keyboard.down('j')
    await expect(g.locator('.pass-card')).toContainText('熔炉之心 · 永久获得')
    await g.keyboard.up('j')
    await expect(h.locator('.pass-card')).toContainText('The road to Frosthaven is open')
    await shot(h,'mountain-last-hit')
    for(const p of [h,g]){
      await bankTalents(p)
      await p.locator('.pass-card [data-pass=return]').click()
      await expect(p.locator('.pass-card')).toContainText(p===h?'Where should the trading post stand?':'锻炉')
      await p.locator('.pass-card [data-pass="forge/'+(p===h?12:1)+'"]').click()
      await expect(p.locator('#road-use')).toContainText(/Visit Frosthaven|重返霜港村/)
      await p.locator('#road-use').click()
      const option=p.locator('#road-modal [data-option]').filter({hasText:/Visit Frosthaven|重返霜港村/}).first()
      const travel=p.locator('.pass-card [data-pass=friends]')
      await expect(option.or(travel).first()).toBeVisible()
      if(await option.isVisible())await option.click()
      await travel.click()
      await expect(p.locator('.pass-exit [data-pass=withdraw]')).toBeVisible()
      await p.keyboard.press('f')
      await expect(p.locator('.pass-card [data-pass=runa]')).toBeVisible()
    }
    await g.locator('.pass-card [data-pass=runa]').click()
    await expect(h.locator('.pass-card [data-pass=runa]')).toBeHidden()
    await expect(h.locator('.pass-card [data-pass=trade]')).toBeVisible()
    await h.locator('.pass-card [data-pass=ivar]').click()
    for(const p of [h,g])await expect(p.locator('.pass-card')).toBeHidden()
  }finally{
    await g.close()
    await h.close()
  }
})
