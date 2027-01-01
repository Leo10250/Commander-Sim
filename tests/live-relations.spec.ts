import { expect, test, type Page } from '@playwright/test'
import { act, clearSkillHover, newPlayer, shot, stage } from './players'

async function enter(h:Page,g:Page){
  const code=await h.locator('#room-code').innerText()
  await act(g,'join').click()
  await g.locator('#code').fill(code)
  await g.locator('#codeform button').click()
  await act(g,'ready').click()
  await act(h,'start').click()
  for(const p of [h,g]){
    await stage(p,'game')
    await expect(p.locator('#road-goal')).toBeVisible()
  }
}

async function menu(p:Page){
  await clearSkillHover(p)
  await p.keyboard.press('Escape')
  await expect(act(p,'resume')).toBeVisible()
}

test('The host can declare war and make peace mid-game. Both clients see and save the same treaty',async({browser})=>{
  const h=await newPlayer(browser,true),g=await newPlayer(browser)
  try{
    await act(h,'expedition').click()
    await act(h,'kingdoms').click()
    await enter(h,g)
    const rule=(p:Page)=>act(p,'friendlyFire')
    await Promise.all([menu(h),menu(g)])
    await expect(rule(h)).toBeEnabled()
    await expect(rule(g)).toBeDisabled()
    await expect(rule(g)).toHaveAttribute('aria-checked','false')
    await shot(h,'allied')
    await rule(h).click()
    await expect(h.locator('.war-review')).toContainText('夺取对方的城镇')
    await shot(h,'before-war')
    await h.keyboard.press('Escape')
    await expect(rule(h)).toHaveAttribute('aria-checked','false')
    await expect(rule(g)).toHaveAttribute('aria-checked','false')
    await rule(h).click()
    await act(h,'confirmWar').click()
    for(const p of [h,g])await expect(rule(p)).toHaveAttribute('aria-checked','true')
    await expect(rule(g)).toContainText('At war')
    await expect(rule(g)).toBeDisabled()
    await shot(g,'at-war-guest')
    await g.reload()
    await stage(g,'game')
    await expect(g.locator('#road-goal')).toBeVisible()
    await menu(g)
    await expect(rule(g)).toHaveAttribute('aria-checked','true')
    await h.setViewportSize({width:390,height:844})
    // The reconnect countdown replaces the host menu.
    if(!await rule(h).isVisible())await menu(h)
    await expect(rule(h)).toBeInViewport()
    await shot(h,'at-war-phone')
    await rule(h).click()
    for(const p of [h,g])await expect(rule(p)).toHaveAttribute('aria-checked','false')
    await expect(rule(g)).toContainText('Allied')
    await rule(h).click()
    await act(h,'confirmWar').click()
    await expect(rule(h)).toHaveAttribute('aria-checked','true')
    await act(h,'saveExpeditionLeave').click()
    await stage(h,'home')
    await expect(act(h,'continueExpedition')).toContainText('两国交战')
    await g.goto('/')
    await stage(g,'home')
    await act(h,'continueExpedition').click()
    await enter(h,g)
    await menu(h)
    await expect(rule(h)).toHaveAttribute('aria-checked','true')
    await rule(h).click()
    await expect(g.locator('#toast')).toContainText('Allied')
    await expect(rule(h)).toHaveAttribute('aria-checked','false')
    await act(h,'saveExpeditionLeave').click()
    await expect(act(h,'continueExpedition')).toContainText('两国结盟')
  }finally{await Promise.all([h.close(),g.close()])}
})

test('A shared crown has no player-hostility switch',async({browser})=>{
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await act(h,'expedition').click()
    await enter(h,g)
    for(const p of [h,g]){
      await menu(p)
      await expect(act(p,'friendlyFire')).toHaveCount(0)
    }
  }finally{await Promise.all([h.close(),g.close()])}
})
