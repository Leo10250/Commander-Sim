import { test, expect, type Page } from '@playwright/test'
import { act, observe, shot, signalFixture } from './players'

// Set the starting position and pack after the public checkpoint. Every
// dialogue decision still goes through the live worker and its price checks.
async function start(p:Page,setup:string) {
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),mark='last.fill(0)'
    expect(source).toContain(mark)
    await route.fulfill({response,body:source.replace(mark,`{
      const b=battle.basin,j=b.journey,o=j.opening,h=battle.heroes[0],towns=b.frontier.towns
      const t=towns[1],site=j.wealth.riches.fields[j.view.people.specialists[0].field]
      o.estate={farms:[],rocks:{},pack:{timber:2,steel:2,fruit:2,[site.good]:2},serial:0}
      ${setup}
      b.survey[0].refresh(b,0)
    }
    ${mark}`)})
  })
  await p.goto('/?world=frontier')
  await observe(p)
  await act(p,'start').click()
  await expect(p.locator('#road-goal')).toBeVisible()
}
const button=(p:Page,action:string)=>p.locator('[data-person-action="'+action+'"]')
async function changed(p:Page,serial:number){
  await p.waitForFunction(serial=>window.observedBattle?.basin?.journey?.people?.family?.serial===serial,serial)
}
async function residents(p:Page){
  await p.keyboard.press('b')
  await expect(p.locator('.town-desk')).toBeVisible()
  await p.keyboard.press('v')
  await p.locator('[data-plan]').filter({hasText:'Lyra'}).click()
}
test('An adult visitor accepts a request, receives the goods, dates and agrees to start a family',async({page:p})=>{
  test.setTimeout(180000)
  await start(p,'h.x=t.x;h.y=t.y;j.wealth.stores[t.id].stock={fruit:3,steel:3}')
  await residents(p)
  await shot(p,'people-residents')
  await expect(p.locator('.resident-preview')).toContainText('0/9 → 1/9')
  await button(p,'accept').click()
  await changed(p,1)
  await expect(button(p,'submit')).toBeEnabled()
  await expect(p.locator('[data-plan][aria-pressed=true]')).toContainText('Lyra')
  await p.keyboard.press('Escape')
  await p.keyboard.press('p')
  await expect(p.locator('[data-story=people]').filter({hasText:'Lyra'})).toHaveCount(1)
  await shot(p,'people-requests')
  await p.keyboard.press('p')
  await residents(p)
  await button(p,'submit').click()
  await changed(p,2)
  await expect(p.locator('[data-plan][aria-pressed=true]')).toContainText('Lyra')
  await button(p,'gift').click()
  await changed(p,3)
  await residents(p)
  await button(p,'date').click()
  await p.locator('[data-desk=decision]').click()
  await changed(p,4)
  await residents(p)
  await button(p,'propose').click()
  const details=p.locator('.resident-preview .marriage-details')
  await expect(p.locator('.people-confirm .marriage-benefit')).toContainText('horse archers')
  await details.locator('summary').press('Enter')
  await expect(details).toHaveJSProperty('open',true)
  await expect(details).toContainText('45 seconds')
  await expect(p.locator('[data-desk=decision]')).toBeVisible()
  await changed(p,4)
  await p.keyboard.press('Escape')
  await expect(button(p,'propose')).toBeVisible()
  await button(p,'propose').click()
  await p.keyboard.press('f')
  await changed(p,5)
  await p.keyboard.press('b')
  await p.keyboard.press('h')
  await expect(p.locator('.resident-preview .marriage-benefit')).toContainText('horse archers')
  await expect(details).toHaveJSProperty('open',false)
  await details.locator('summary').click()
  await expect(details.locator('small').first()).toContainText('Joined your army')
  await details.locator('summary').press('Space')
  await expect(details).toHaveJSProperty('open',false)
  await button(p,'birth').click()
  await p.keyboard.press('f')
  await changed(p,6)
  await p.keyboard.press('b')
  await p.keyboard.press('h')
  await expect(p.locator('.town-plans [data-plan]')).toHaveCount(2)
  await shot(p,'people-family')
  for(const [width,height] of [[390,844],[844,390],[320,568]]){
    await p.setViewportSize({width,height})
    await p.locator('.town-plans [data-plan]').nth(1).click()
    const preview=p.locator('.resident-preview')
    await preview.scrollIntoViewIfNeeded()
    expect(await p.locator('.town-layout article').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
    await shot(p,'people-family-'+width)
  }
})
test('F by a crash lets the player rescue a specialist and starts the home route',async({page:p})=>{
  await start(p,'h.x=site.x;h.y=site.y;h.invuln=1200')
  await expect(p.locator('#road-use')).toBeVisible()
  await shot(p,'people-rescue')
  await p.keyboard.press('f')
  await expect(p.locator('#road-title')).toBeVisible()
  const row=p.locator('[data-option]').filter({hasText:'Rescue Sora'})
  if(await row.count()){
    await row.click()
    await p.keyboard.press('f')
  }
  await expect(p.locator('#road-title')).toContainText('Rescue Sora')
  await p.keyboard.press('f')
  await changed(p,1)
  await p.keyboard.press('p')
  await expect(p.locator('[data-story=people]').filter({hasText:'Escort'})).toHaveCount(1)
})

test('A missing supply leads to gathering and back to the right resident, including before acceptance',async({page:p})=>{
  await start(p,`
    h.x=t.x;h.y=t.y;h.invuln=1200
    o.estate.pack={}
    j.wealth.stores[t.id].stock={fruit:3,steel:3}
    const field=j.wealth.riches.fields.find(v=>v.good==='timber'&&v.sealed===undefined)
    field.x=h.x+90;field.y=h.y
  `)
  const find=button(p,'findSupply'),use=p.locator('#road-use')
  await residents(p)
  await expect(p.locator('.people-short').first()).toContainText('Missing Heartwood ×1')
  await expect(find).toContainText('Gather Heartwood')
  await shot(p,'people-short')
  await find.click()
  await expect(p.locator('.town-desk')).toBeHidden()
  await expect(use).toContainText('Gather Heartwood')
  expect(await p.evaluate(()=>window.observedBattle.basin?.journey?.people?.family?.requests??[])).toHaveLength(0)
  await residents(p)
  await p.setViewportSize({width:390,height:844})
  await button(p,'accept').click()
  await changed(p,1)
  await expect(find).toHaveAttribute('data-link','0')
  await expect(button(p,'submit')).toHaveCount(0)
  expect(await p.locator('.town-layout article').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
  await shot(p,'people-short-mobile')
  await find.click()
  await expect(use).toContainText('Gather Heartwood')
  await p.keyboard.press('f')
  await expect(p.locator('[data-option]').first()).toContainText('Gather Heartwood')
  await p.keyboard.press('f')
  await expect(use).toContainText('Talk to Lyra')
  await p.keyboard.press('f')
  await expect(p.locator('[data-option]').first()).toContainText('Talk to Lyra')
  await p.keyboard.press('f')
  await expect(p.locator('[data-plan][aria-pressed=true]')).toContainText('Lyra')
  await expect(find).toHaveCount(0)
  await button(p,'submit').click()
  await changed(p,2)
})

test('When no field is ready, the route opens the right ware without buying it',async({page:p})=>{
  await start(p,`
    h.x=t.x;h.y=t.y;h.invuln=1200
    o.estate.pack={}
    j.wealth.crown.coins=10
    // Keep ordinary exports from changing Lyra's offer before we open F.
    j.wealth.stores[t.id].stock={fruit:2,steel:9,timber:9}
    self.addEventListener('ship-timber',()=>{
      j.wealth.stores[t.id].stock.timber=1
      send()
    },{once:true})
    for(const field of j.wealth.riches.fields)if(field.good==='fruit')field.pickedUntil=battle.tick+9000
  `)
  await residents(p)
  const find=button(p,'findSupply')
  await expect(p.locator('.people-short').first()).toContainText('Missing Moonfruit')
  await expect(find).toContainText('Go to Ashwick')
  await find.click()
  await expect(p.locator('#road-use')).toContainText('Town supplies')
  await p.keyboard.press('f')
  await expect(p.locator('[data-option]').first()).toContainText('Town supplies')
  // A final worker snapshot can arrive after the nearby menu has opened.
  // The live offer changes, but the reviewed item should stay selected.
  await signalFixture(p,'ship-timber')
  await expect(p.locator('#road-use')).toContainText('Talk to Lyra')
  await expect(p.locator('[data-option][aria-pressed=true]')).toContainText('Moonfruit')
  await p.keyboard.press('f')
  await expect(p.locator('[data-ware=fruit]')).toHaveAttribute('aria-pressed','true')
  await expect(p.locator('[data-ware=fruit]')).toContainText('Pack 0')
  await expect(p.locator('[data-ware=timber]')).toContainText('Store 1')
  await expect(p.locator('.town-heading')).toContainText('Coins 10')
  await shot(p,'people-shop')
})

test('F can accept and deliver to the same resident on one paused tick',async({page:p})=>{
  await start(p,'h.x=t.x;h.y=t.y;j.wealth.stores[t.id].stock={fruit:3,steel:3}')
  await residents(p)
  await expect(button(p,'accept')).toBeVisible()
  const tick=await p.evaluate(()=>window.observedBattle.tick)
  await p.keyboard.press('f')
  await changed(p,1)
  await expect(button(p,'submit')).toBeEnabled()
  await expect(p.locator('[data-plan][aria-pressed=true]')).toContainText('Lyra')
  await p.keyboard.press('f')
  await changed(p,2)
  await expect(button(p,'submit')).toHaveCount(0)
  await expect(p.locator('.resident-preview')).toBeVisible()
  expect(await p.evaluate(()=>window.observedBattle.tick)).toBe(tick)
})
