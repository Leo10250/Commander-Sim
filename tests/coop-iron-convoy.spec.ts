import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage, state } from './players'

test.skip(!!process.env.PLAY_URL,'Requires a local expedition frontier')

// Seed two towns and a guest banner. The rival still has to choose the
// route, send the cart and lose contact with it in the running world.
const frontier=`
  const j=b.journey,towns=b.frontier.towns,home=towns.find(t=>t.site===0),forge=towns.find(t=>t.site===4)
  b.land.occupy(home.site,0)
  home.owner=0
  j.seat=home.id
  j.founded=true
  j.foundedAt=battle.tick
  j.beginCampaign()
  b.land.occupy(forge.site,1)
  Object.assign(forge,{owner:1,changed:-3600,orcs:false,culture:'forge',danger:false,rank:1,population:22})
  h.invuln=battle.partner.invuln=999
  battle.asCaptain(1,()=>{
    const p=battle.heroes[0]
    for(let n=0;n<14;n++)j.join(p,'shield')
    const ranks=b.units(0).filter(u=>u.hp&&u.captain===1)
    j.legion.feat(ranks.at(-1),'giant')
  })
  battle.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
`

test('guest sends a captain, seizes a real convoy and recalls the squad without touching the host’s orders',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  await fixture(h,frontier,351)
  await observe(h)
  await act(h,'expedition').click()
  await act(g,'join').click()
  await g.locator('#code').fill(await h.locator('#room-code').innerText())
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g])await stage(p,'game')
  const campaign=async()=>(await state(h)).basin!.journey!.conquest!.rival!
  await expect.poll(async()=>!!(await state(h))?.basin?.journey?.conquest?.rival?.convoys?.length).toBe(true)
  const openArmy=async()=>{
    await g.keyboard.press('Tab')
    await g.locator('[data-banner=army]:visible').click()
  }
  await openArmy()
  const send=g.locator('[data-banner=raid][data-raid=standing]').first()
  await expect(send).toBeVisible()
  await expect(g.locator('#banner-panel .raid-orders:has([data-raid=standing])').first()).toContainText('3 铁')
  await shot(g,'guest-ambush')
  await send.click()
  const recall=g.locator('[data-banner=recallRaid]')
  await expect(recall).toContainText('召回')
  expect((await campaign()).raid).toBeUndefined()
  await expect.poll(async()=>(await campaign()).convoys?.[0]?.raider?.owner,{timeout:45000}).toBe(1)
  const v=await campaign()
  expect(v.convoys![0].state).toBe('captured')
  expect(v.raidHistory).toBeUndefined()
  await expect(g.locator('#banner-panel .raid-outcome')).toContainText('截获 3 铁')
  await shot(g,'guest-ambush-result')
  await recall.click()
  await expect(recall).toHaveCount(0)
  await g.close()
  await h.close()
})
