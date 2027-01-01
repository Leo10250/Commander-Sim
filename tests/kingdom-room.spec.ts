import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

test('separate kingdoms and PvP require guest consent and survive reconnect and return to room', async ({browser}) => {
  const h = await newPlayer(browser), g = await newPlayer(browser, true)
  await act(h, 'expedition').click()
  await expect(act(h, 'kingdoms')).toHaveAttribute('aria-checked', 'false')
  await expect(act(h, 'friendlyFire')).toBeDisabled()
  await act(h, 'kingdoms').click()
  const code = await h.locator('#room-code').innerText()
  await act(g, 'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await expect(act(g, 'kingdoms')).toHaveAttribute('aria-checked', 'true')
  await expect(act(g, 'kingdoms')).toBeDisabled()
  await expect(g.locator('.brief')).toContainText('两国结盟')
  await act(g, 'ready').click()
  await expect(act(h, 'start')).toBeEnabled()
  await act(h, 'friendlyFire').click()
  await expect(act(h, 'start')).toBeDisabled()
  await expect(act(g, 'friendlyFire')).toHaveAttribute('aria-checked', 'true')
  await expect(act(g, 'friendlyFire')).toBeDisabled()
  await expect(g.locator('.brief')).toContainText('两国交战')
  await shot(h, 'kingdoms-host')
  await shot(g, 'kingdoms-guest')
  await act(g, 'ready').click()
  await act(h, 'start').click()
  for (const player of [h, g]) await stage(player, 'game')
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('#road-goal')).toBeVisible()
  await h.keyboard.press('Escape')
  await act(h, 'change').click()
  await act(h, 'endRound').click()
  for (const player of [h, g]) {
    await stage(player, 'lobby')
    await expect(act(player, 'friendlyFire')).toHaveAttribute('aria-checked', 'true')
  }
  await act(h, 'kingdoms').click()
  await expect(act(g, 'kingdoms')).toHaveAttribute('aria-checked', 'false')
  await expect(act(g, 'friendlyFire')).toHaveAttribute('aria-checked', 'false')
  await g.close()
  await h.close()
})

test('two rulers at one workshop only see their own recruitment and Eternal Crown actions', async ({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local workshop and grave checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser)
  // The pledge already grants a guard. Check the actual hire in the guest's
  // own snapshot so a stale force count cannot satisfy the assertion.
  await g.evaluate(async()=>{
    const module='/src/view/world.ts'
    const {World}:typeof import('../src/view/world')=await import(module)
    const accept=World.prototype.accept
    World.prototype.accept=function(frame){
      const members=frame.basin?.journey?.diaspora?.members??[]
      const count=members.filter(m=>m.side===0&&m.town===1&&m.kind==='ironwing').length
      if(document.body.dataset.forgewings!==String(count))document.body.dataset.forgewings=String(count)
      return accept.call(this,frame)
    }
  })
  await fixture(h,`
    const town=b.frontier.towns[1],j=b.journey
    for(const hero of [h,battle.partner])Object.assign(hero,{x:town.x,y:town.y,invuln:999})
    battle.asCaptain(1,()=>{
      if(!j.found(-1))throw Error('Missing pledge')
      j.guilds.open(town)
      j.unliving.crown.take(town)
      j.unliving.remember(town,'shield')
    })
  `,351)
  await act(h,'expedition').click()
  await act(h,'kingdoms').click()
  const code=await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g])await stage(p,'game')
  const privateOffers=/Raise the fallen|Recruit /
  await expect(g.locator('#road-use')).toBeVisible()
  await g.keyboard.press('f')
  await expect(g.locator('[data-option]').filter({hasText:'Raise the fallen'})).toBeVisible()
  const hire=g.locator('[data-option]').filter({hasText:/Recruit /})
  await expect(hire).toBeVisible()
  await expect(h.locator('#road-use')).not.toContainText(privateOffers)
  await h.keyboard.press('f')
  await expect(h.locator('[data-option]').filter({hasText:privateOffers})).toHaveCount(0)
  await hire.click()
  await expect(g.locator('[data-training]')).toHaveCount(12)
  await expect(h.locator('[data-training]')).toHaveCount(0)
  await g.locator('[data-training=ironwing]').click()
  const order=g.locator('[data-desk=confirm]')
  await expect(order).toContainText('Switch to Forgewing')
  await order.click()
  await expect(order).toContainText('Recruit Forgewing')
  await expect(g.locator('[data-force-menu] b')).toHaveText('3')
  await expect(g.locator('body')).toHaveAttribute('data-forgewings','0')
  await order.click()
  await expect(g.locator('body')).toHaveAttribute('data-forgewings','1')
  await expect(g.locator('[data-force-menu] b')).toHaveText('4')
  await expect(h.locator('[data-force-menu] b')).toHaveText('2')
  await g.close()
  await h.close()
})

test('two rulers convene separate councils and keep both crowns after a reload', async ({browser}) => {
  test.skip(!!process.env.PLAY_URL, 'Seed four settled towns on the local server')
  const h = await newPlayer(browser), g = await newPlayer(browser)
  await fixture(h,`
    const towns = b.frontier.towns
    for (const seat of [0,1]) battle.asCaptain(seat, () => {
      const hero = battle.heroes[0]
      const ids = seat ? [12,3] : [1,13]
      for (const id of ids) {
        const town = towns[id]
        if (town.wild >= 0) b.wilderness[town.wild].guards=0
        b.creatures = b.creatures.filter(m => Math.hypot(m.x-town.x,m.y-town.y)>350)
        Object.assign(hero,{x:town.x,y:town.y,invuln:999})
        if (!b.journey.found(-1)) throw Error('Missing pledge '+id)
      }
      Object.assign(hero,{x:towns[ids[0]].x,y:towns[ids[0]].y})
    })
  `,351)
  await act(h,'expedition').click()
  await act(h,'kingdoms').click()
  const code = await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for (const p of [g,h]) {
    await expect(p.locator('#road-use')).toContainText('Convene the council')
    await p.keyboard.press('f')
    const confirm = p.locator('[data-council=confirm]')
    await confirm.click()
    const emblem=p.locator('[data-flag-part="emblem"]')
    await emblem.locator('[data-step="1"]').click()
    if(p===g)await emblem.locator('[data-step="1"]').click()
    await expect(emblem.locator('output')).toHaveAttribute('data-index',p===g?'2':'1')
    await confirm.click()
    await expect(p.locator('#road-goal')).toContainText('Kingdom · 2 towns')
    if (p===g) await expect(h.locator('#road-goal')).toContainText('Return to')
  }
  await g.reload()
  await expect(g.locator('#road-goal')).toContainText('Kingdom · 2 towns')
  await g.keyboard.press('Tab')
  await expect(g.locator('#command-view')).toBeVisible()
  await expect(g.locator('#command-view .command-receipt')).toContainText('1P flies blue flags')
  await shot(g,'separate-command')
  await g.close()
  await h.close()
})

test('PvP guest captures an undefended host town with F and keeps it on reconnect', async ({ browser }) => {
  test.skip(!!process.env.PLAY_URL, 'Seed a host-owned town on the local server')
  const h = await newPlayer(browser), g = await newPlayer(browser)
  await fixture(h, `
    const town = b.frontier.towns[1], refuge = b.frontier.towns[12]
    b.creatures = b.creatures.filter(m => Math.hypot(m.x-town.x,m.y-town.y)>400)
    Object.assign(h, {x: town.x, y: town.y, invuln: 999})
    if (!b.journey.found(-1)) throw Error('Host could not settle the town')
    Object.assign(h, {x: refuge.x, y: refuge.y})
    Object.assign(battle.partner, {x: town.x, y: town.y + 40, invuln: 999})
    for (const u of b.units(0)) if (u.hp) {
      const hero = battle.captain(u.captain)
      Object.assign(u, {x: hero.x + 48, y: hero.y + 48})
    }
  `, 351)
  await act(h, 'expedition').click()
  await act(h, 'kingdoms').click()
  await act(h, 'friendlyFire').click()
  const code = await h.locator('#room-code').innerText()
  await act(g, 'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g, 'ready').click()
  await act(h, 'start').click()
  await expect(h.locator('#road-goal')).toContainText('1/2')
  await expect(g.locator('#road-goal')).toContainText('0/2')
  await expect(g.locator('#road-use')).toContainText('Capture ')
  await shot(g, 'kingdom-capture')
  await g.keyboard.press('f')
  await expect(g.locator('[data-road=confirm]')).toContainText('Raise your flag')
  await g.locator('[data-road=confirm]').click()
  await expect(g.locator('#road-goal')).toContainText('1/2')
  await expect(h.locator('#road-goal')).toContainText('0/2')
  await g.reload()
  await expect(g.locator('#road-goal')).toContainText('1/2')
  await g.close()
  await h.close()
})
