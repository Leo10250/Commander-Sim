import { test, expect } from '@playwright/test'
import { newPlayer, fixture, act, observe, signalFixture, stage } from './players'

test('A second captain sees a changed town priority, can decline, then turn in on the new terms',async({browser})=>{
  test.setTimeout(120000)
  const host=await newPlayer(browser,true),guest=await newPlayer(browser,true)
  try{
    await fixture(host,`
      const j=b.journey,t=b.frontier.towns[1]
      b.land.occupy(t.site,0)
      t.owner=0
      j.seat=t.id
      j.wealth.stores[t.id].stock={}
      self.addEventListener('supply-ashwick-fruit',()=>{
        j.wealth.stores[t.id].stock.fruit=5
      },{once:true})
      self.addEventListener('supply-ashwick-steel',()=>{
        j.wealth.stores[t.id].stock.steel=4
      },{once:true})
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        const hero=battle.heroes[0];hero.x=t.x;hero.y=t.y
        b.survey[0].refresh(b,0)
        j.opening.estate.pack={fruit:3,timber:3,steel:2}
      })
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
    for(const p of [host,guest]){
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
      await p.keyboard.press('b')
      await expect(p.locator('.town-desk')).toBeVisible()
      await p.keyboard.press('v')
      await p.locator('[data-plan]').filter({hasText:p===host?'Ludo':'Iris'}).first().click()
      await p.locator('[data-person-action=accept]').click()
      await expect(p.locator('[data-person-action=submit]')).toBeVisible()
      await expect(p.locator('.resident-preview')).toContainText(p===host?'优先建设磨坊':'优先建设军械坊')
    }
    await host.locator('[data-person-action=submit]').click()
    await expect(host.locator('.resident-preview')).toContainText('勘察采集点')
    const preview=guest.locator('.resident-preview')
    await expect(preview).toContainText('建设计划已变')
    await expect(preview).not.toContainText('优先建设军械坊')
    await expect(preview).toContainText('磨坊')
    await guest.locator('[data-person-action=submit]').click()
    await expect(preview).toContainText('仍然交付')
    await guest.keyboard.press('Escape')
    await expect(guest.locator('[data-person-action=submit]')).toBeVisible()
    const deliveries=()=>host.evaluate(()=>window.observedBattle.basin!.frontier!.towns[1].life!.history
      .filter(e=>e.event==='supplied').map(e=>e.name))
    expect(await deliveries()).toEqual(['Ludo'])
    await guest.locator('[data-person-action=submit]').click()
    const confirm=guest.locator('[data-desk=decision]')
    await expect(confirm).toContainText('仍然交付')
    // A routine Moonfruit shipment must not dismiss a Sunsteel decision.
    await signalFixture(host,'supply-ashwick-fruit')
    // A merchant can take one of the five before the next snapshot.
    await expect.poll(()=>host.evaluate(()=>window.observedBattle.basin!.journey!.wealth!.stores[1].stock.fruit??0)).toBeGreaterThan(2)
    const timer=guest.locator('.world-time .timer')
    await expect(timer).not.toHaveText(await timer.innerText())
    await expect(confirm).toBeVisible()
    // The same shipment of the requested material changes the quoted stock.
    await signalFixture(host,'supply-ashwick-steel')
    await expect(confirm).toBeHidden()
    await expect(preview).toContainText('4/9 → 5/9')
    expect(await deliveries()).toEqual(['Ludo'])
    await guest.locator('[data-person-action=submit]').click()
    await expect(confirm).toContainText('仍然交付')
    await confirm.click()
    await expect(preview).toContainText('勘察采集点')
    await expect.poll(deliveries).toEqual(['Ludo','Iris'])
  }finally{
    await guest.close()
    await host.close()
  }
})
