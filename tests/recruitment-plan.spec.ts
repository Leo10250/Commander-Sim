import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer } from './players'

const desk=(p:Page)=>p.locator('#kingdom-recruitment')
async function open(p:Page){
  await expect(p.locator('#road-goal strong')).not.toBeEmpty()
  await p.keyboard.press('Tab')
  await p.locator('[data-banner=army]').click()
  await p.locator('[data-banner=recruitment]').click()
  await expect(desk(p)).toBeVisible()
}
async function select(p:Page,role:string,n:number){
  const d=desk(p)
  await d.locator('[data-act=add]').click()
  await d.locator('[data-role="'+role+'"]').click()
  await d.locator('[data-goal="'+role+'"] input').fill(String(n))
  await d.locator('[data-act=apply]').click()
  await expect(d.locator('[role=status]')).toContainText(/Goals saved|已下令/)
}

test('Army and town pages edit the same goals. Escape returns to the army and cancel preserves the last order',async({page})=>{
  await page.goto('/?world=banners')
  await act(page,'start').click()
  await open(page)
  await select(page,'healer',12)
  await page.keyboard.press('Escape')
  await expect(desk(page)).toHaveCount(0)
  await expect(page.locator('#banner-panel')).toBeVisible()
  await page.keyboard.press('Tab')
  await page.keyboard.press('b')
  await page.locator('[data-desk=workshop]').click()
  await page.locator('[data-kingdom-recruit]').click()
  await expect(desk(page).locator('input')).toHaveValue('12')
  await desk(page).locator('[data-act=minus]').click()
  await page.keyboard.press('Escape')
  await page.locator('[data-banner=recruitment]').click()
  await expect(desk(page).locator('input')).toHaveValue('12')
  await desk(page).locator('[data-act=remove]').click()
  await desk(page).locator('[data-act=apply]').click()
  await expect(desk(page).locator('[role=status]')).toContainText(/restored|恢复/)
})

test('A live guest can set a specialist goal without replacing the host’s plan',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses local worker checkpoint')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await fixture(host,`
      deployTrial(battle,'aldric')
      const j=b.journey
      j.guilds.observed().push('thunder','mercy')
      for(const t of b.frontier.towns)if(t.owner===0)j.guilds.open(t)
      j.banners.refresh()
    `,351)
    await act(host,'expedition').click()
    await act(guest,'join').click()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await Promise.all([open(host),open(guest)])
    await Promise.all([select(host,'mercy',4),select(guest,'thunder',12)])
    await expect(desk(host).locator('.partner-plan')).toContainText(/Stormfang.*12/)
    await expect(desk(guest).locator('.partner-plan')).toContainText(/引魂医师.*4/)
    await expect(desk(guest).locator('input')).toHaveValue('12')
    await expect(desk(host).locator('input')).toHaveValue('4')
  }finally{
    await Promise.all([host.close(),guest.close()])
  }
})

test('Independent rulers see only their own training towns, goals and discoveries',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses local worker checkpoint')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await fixture(host,`
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        const t=b.frontier.towns[seat?12:1],j=b.journey
        Object.assign(battle.heroes[0],{x:t.x,y:t.y,invuln:999})
        if(!j.found(-1))throw Error('Missing pledge')
        j.guilds.observed().push(seat?'thunder':'mercy')
      })
    `,351)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    await act(guest,'join').click()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await Promise.all([open(host),open(guest)])
    await Promise.all([select(host,'mercy',4),select(guest,'thunder',12)])
    for(const p of [host,guest]){
      await expect(desk(p).locator('.recruit-post')).toHaveCount(1)
      await expect(desk(p).locator('.partner-plan')).toBeEmpty()
      await desk(p).locator('[data-act=add]').click()
      await expect(desk(p).locator(p===host?'[data-role=thunder]':'[data-role=mercy]')).toHaveCount(0)
    }
  }finally{
    await Promise.all([host.close(),guest.close()])
  }
})
