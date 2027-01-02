import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage, state } from './players'

test.skip(!!process.env.PLAY_URL,'Requires a local Crown drop checkpoint')

// Only place the ruler and the relic. Use the running worker, the normal
// pickup radius, live HUD orders and actual guest messages for every choice.
const drop=`
  const dead=b.journey.unliving, holder=battle.partner??h
  h.invuln=holder.invuln=999
  if(battle.partner)h.x-=360
  dead.view.graves.length=0
  dead.view.relic={x:holder.x,y:holder.y}
  dead.remember(holder,'shield')
`
const option=(p:Page,text:string)=>p.locator('#road-modal [data-option]').filter({hasText:text})
const confirm=(p:Page)=>p.locator('#road-modal [data-road=confirm]')
const journey=async(p:Page)=>(await state(p)).basin!.journey!

for(const mercy of [true,false])test('Crown pickup · '+(mercy?'vow of rest':'transform and summon'),async({browser})=>{
  const p=await newPlayer(browser,true)
  await fixture(p,drop,351)
  await observe(p)
  await act(p,'solo').click()
  await act(p,'start').click()
  await stage(p,'game')
  await expect(p.locator('#road-use')).toBeVisible()
  await p.keyboard.press('f')
  const label=mercy?'让亡者安息':'接受永恒王冠'
  await expect(option(p,label)).toBeVisible()
  await option(p,label).click()
  await expect(p.locator('.road-context')).toContainText(mercy?'永久放弃':'不可逆')
  await shot(p,mercy?'vow-of-rest':'undying-court')
  await p.keyboard.press('Escape')
  expect((await journey(p)).afterlife?.crown.path).toBe('sealed')
  await p.keyboard.press('f')
  await option(p,label).click()
  await confirm(p).click()
  await expect.poll(async()=>(await journey(p)).afterlife?.crown.path).toBe(mercy?'mercy':'undying')
  const before=await journey(p)
  expect(!!before.founding?.undying).toBe(!mercy)
  expect(before.afterlife?.graves.some(g=>g.kind==='shield')).toBe(true)
  await p.keyboard.press('f')
  if(mercy)await expect(option(p,'唤起亡者')).toHaveCount(0)
  const ritual=option(p,mercy?'安息并治疗':'唤起亡者')
  await expect(ritual).toBeVisible()
  await ritual.click()
  await confirm(p).click()
  await expect.poll(async()=>(await journey(p)).afterlife?.crown.stage).toBe(2)
  const after=(await journey(p)).afterlife!
  expect(after.ranks!.used).toBe(before.afterlife!.ranks!.used+Number(!mercy))
  expect(after.allies).toHaveLength(Number(!mercy))
  await shot(p,mercy?'vow-of-rest-result':'undying-court-result')
  await p.close()
})

test('The guest proposes conversion, the host can refuse, then both agree',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await fixture(h,drop,351)
  await observe(h)
  await act(h,'expedition').click()
  await act(g,'join').click()
  await g.locator('#code').fill(await h.locator('#room-code').innerText())
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g])await stage(p,'game')
  const propose=async()=>{
    await expect(g.locator('#road-use')).toBeVisible()
    await g.keyboard.press('f')
    await option(g,'接受永恒王冠').click()
    await expect(g.locator('.road-context')).toContainText('双方同意')
    await confirm(g).click()
    await expect(h.locator('#co-rulers [data-vote=yes]')).toBeVisible()
    await expect(g.locator('#co-rulers [data-vote=yes]')).toHaveCount(0)
  }
  await propose()
  await shot(h,'undying-court-vote')
  await h.locator('#co-rulers [data-vote=no]').click()
  await expect(g.locator('#co-rulers')).toContainText('提议被拒绝')
  expect((await journey(h)).founding?.undying).toBeUndefined()
  await propose()
  await h.locator('#co-rulers [data-vote=yes]').click()
  await expect(g.locator('#co-rulers')).toContainText('双方已同意')
  await expect.poll(async()=>(await journey(h)).founding?.undying).toBe(true)
  expect((await journey(h)).afterlife?.crown.stage).toBe(0)
  await g.keyboard.press('f')
  await option(g,'唤起亡者').click()
  await confirm(g).click()
  await expect.poll(async()=>(await journey(h)).afterlife?.allies[0]?.undead.captain).toBe(1)
  await g.close()
  await h.close()
})
