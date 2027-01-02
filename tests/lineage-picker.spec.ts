import { expect, test, type Page } from '@playwright/test'
import { MILESTONES } from '../src/game/content'
import { act, bankTalents, clearSkillHover, fight, fixture, newPlayer, observe, pair, shot, state } from './players'

async function centered(p:Page, count:number) {
  const dialog=p.locator('#lineage')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[data-lineage]')).toHaveCount(count)
  for(const control of ['[data-civ=later]','#lineage-confirm']) {
    await expect(dialog.locator(control)).toBeInViewport({ratio:1})
  }
  const layout=await dialog.evaluate(el=>{
    const box=el.getBoundingClientRect()
    const cards=[...el.querySelectorAll('[data-lineage]')].map(card=>card.getBoundingClientRect())
    return {
      centered:Math.abs(box.left+box.right-innerWidth)<2 && Math.abs(box.top+box.bottom-innerHeight)<2,
      overflow:[el,...el.querySelectorAll('article,button')].some(node=>node.scrollWidth>node.clientWidth+1),
      sideBySide:cards.every((r,i)=>!i||r.left>=cards[i-1].right && r.top===cards[0].top),
    }
  })
  expect(layout).toEqual({centered:true,overflow:false,sideBySide:true})
}

test('each unlock pauses once, previews before confirmation and preserves a deferred choice',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses starting conditions in the Vite worker')
  const p=await newPlayer(browser,true)
  try{
    await act(p,'solo').click()
    await p.selectOption('[data-pick=matchEvent]','blood')
    await observe(p)
    // Start at era I. The ordinary economy grants the three advances in play.
    await fixture(p,`blue.points=${MILESTONES[3]}`,351)
    await act(p,'start').click()
    const key=(code:string)=>p.keyboard.press(code)
    const dialog=p.locator('#lineage'), title=dialog.locator('h2')
    const confirm=dialog.locator('#lineage-confirm')
    await expect(title).toHaveText('选择文明')
    await expect(p.locator('#hud')).toHaveAttribute('data-planning','lineage')
    await centered(p,3)
    await expect(confirm).toBeDisabled()
    await key('Enter')
    await key('f')
    await key('1')
    await expect(confirm).toBeDisabled()
    await dialog.locator('[data-lineage=arcane]').click()
    await expect(confirm).toBeEnabled()
    await expect(dialog.locator('.civ-preview')).toContainText('奥术回响')
    const tick=(await state(p)).tick
    await p.waitForTimeout(220)
    expect((await state(p)).tick).toBe(tick)
    expect((await state(p)).basin!.teams[0].phase).toBe(0)
    await key('Escape')
    await expect(dialog).toBeHidden()
    await expect.poll(async()=>(await state(p)).tick).toBeGreaterThan(tick+10)
    await expect(p.locator('#lineage-toggle')).toBeVisible()
    await key('c')
    await expect(dialog.locator('[data-lineage=arcane]')).toHaveAttribute('aria-pressed','true')
    await p.keyboard.down('Enter')
    await expect(title).toHaveText('选择进化分支')
    await centered(p,2)
    await expect(confirm).toBeDisabled()
    await key('BracketRight')
    await expect(dialog.locator('.civ-preview')).toContainText('巫师屏障')
    await p.keyboard.down('Enter') // auto-repeat while held cannot spend another choice
    await p.keyboard.up('Enter')
    await expect(title).toHaveText('选择进化分支')
    await expect(dialog.locator('[data-lineage=magic]')).toHaveAttribute('aria-pressed','true')
    await shot(p,'lineage-branch')
    for(const [width,height] of [[390,844],[320,568],[667,375]]) {
      await p.setViewportSize({width,height})
      await centered(p,2)
      await shot(p,'lineage-'+width)
    }
    await confirm.click()
    await expect(title).toHaveText('选择辅修科技')
    await centered(p,2)
    await expect(confirm).toBeDisabled()
    await dialog.locator('[data-lineage=plating]').click()
    await confirm.click()
    await expect.poll(async()=>(await state(p)).basin!.teams[0].phase).toBe(3)
    await key('c')
    await expect(dialog).toBeHidden()
    await expect(p.locator('#lineage-toggle')).toBeHidden()
    expect((await state(p)).basin!.teams[0]).toMatchObject({primary:'arcane',path:'magic',secondary:'industry'})
  }finally{await p.close()}
})

test('a staged checkpoint keeps its controls and a restored pending branch opens once',async({page:p})=>{
  await p.goto('/?world=skadi')
  await bankTalents(p)
  await act(p,'start').click()
  await expect(p.locator('#road-use')).toContainText('Mountain Pass')
  const dialog=p.locator('#lineage')
  await expect(dialog).toBeHidden()
  await p.keyboard.press('c')
  await expect(dialog).toBeVisible()
  await p.setViewportSize({width:390,height:785})
  await centered(p,3)
  await dialog.locator('[data-lineage=industry]').click()
  await dialog.locator('#lineage-confirm').click()
  await expect(dialog.locator('h2')).toHaveText('Choose a branch')
  await dialog.locator('[data-civ=later]').click()
  await expect(dialog).toBeHidden()
  await p.locator('#lineage-toggle').click()
  await centered(p,2)
  await p.keyboard.press('Escape')
  await p.setViewportSize({width:1280,height:760})
  await expect(dialog).toBeHidden()
  await p.keyboard.press('Escape')
  await act(p,'saveLeave').click()
  await act(p,'continueKingdom').click()
  await centered(p,2)
  await expect(dialog.locator('h2')).toHaveText('Choose a branch')
  await expect(dialog.locator('#lineage-confirm')).toBeDisabled()
  await p.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // A restored bank of points can open just after the branch closes.
  // Clicking the game menu lets the talent handler dismiss that offer first.
  await act(p,'pause').click()
  await act(p,'language').click()
  await act(p,'resume').click()
  await expect(p.locator('#lineage-toggle')).toContainText('选择进化分支')
  await expect(dialog).toBeHidden()
  await p.locator('#lineage-toggle').click()
  await centered(p,2)
  await expect(dialog.locator('h2')).toHaveText('选择进化分支')
})

test('a live unlock waits for the map, affects its own seat and leaves both players moving',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses starting conditions in the Vite worker')
  const {h,g}=await pair(browser,40)
  try{
    await observe(h)
    // Passive income crosses the threshold three seconds into the round.
    await fixture(h,`red.points=${MILESTONES[1]-1}; b.creatures=[]`,351)
    await fight(h,g)
    await g.keyboard.press('m')
    await expect(g.locator('#overview')).toBeVisible()
    await expect.poll(async()=>(await state(h)).basin!.teams[1].era).toBe(1)
    await expect(g.locator('#lineage')).toBeHidden()
    await g.keyboard.press('m')
    await centered(g,3)
    await expect(g.locator('#lineage header')).toContainText('战斗继续')
    await expect(h.locator('#lineage')).toBeHidden()
    const [host,guest]=(await state(h)).heroes
    await h.keyboard.down('d')
    await g.keyboard.down('a')
    try{
      await expect.poll(async()=>(await state(h)).heroes[0].x).toBeGreaterThan(host.x+10)
      await expect.poll(async()=>(await state(h)).heroes[1].x).toBeLessThan(guest.x-10)
    }finally{
      await h.keyboard.up('d')
      await g.keyboard.up('a')
    }
    await g.locator('[data-lineage=savage]').click()
    await g.locator('#lineage-confirm').click()
    await expect.poll(async()=>(await state(h)).basin!.teams[1].primary).toBe('savage')
    expect((await state(h)).basin!.teams[0].phase).toBe(0)
  }finally{await Promise.all([h.close(),g.close()])}
})

test('a shared expedition keeps C local and defers a new branch behind the guest menu',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses the local banners checkpoint in a shared kingdom')
  const h=await newPlayer(browser), g=await newPlayer(browser,true)
  try{
    await observe(h)
    await fixture(h,"deployTrial(battle,'banners')",351)
    await act(h,'expedition').click()
    const code=await h.locator('#room-code').innerText()
    await act(g,'join').click()
    await g.locator('#code').fill(code)
    await g.locator('#codeform button').click()
    await act(g,'ready').click()
    await act(h,'start').click()
    for(const p of [h,g]){
      await expect(p.locator('#road-goal')).toBeVisible()
      await clearSkillHover(p)
    }
    // Keep the large banners snapshot in the page while polling the live game.
    const tick=()=>h.evaluate(()=>window.observedBattle.tick)
    const start=await tick()
    await expect.poll(tick).toBeGreaterThan(start+4)
    await h.keyboard.press('c')
    await centered(h,3)
    await expect(g.locator('#lineage')).toBeHidden()
    await g.keyboard.press('Escape')
    await expect(act(g,'resume')).toBeVisible()
    await h.locator('[data-lineage=industry]').click()
    await h.locator('#lineage-confirm').click()
    await expect(h.locator('#lineage h2')).toHaveText('Choose a branch')
    await expect(h.locator('#hud[data-planning]')).toHaveCount(0)
    await expect(g.locator('#lineage')).toBeHidden()
    await act(g,'resume').click()
    await centered(g,2)
    const guestX=()=>h.evaluate(()=>window.observedBattle.partner!.x)
    const before=await guestX()
    await g.keyboard.down('d')
    try{
      await expect.poll(guestX).toBeGreaterThan(before+6)
    }finally{await g.keyboard.up('d')}
    await g.keyboard.press('Escape')
    await expect(g.locator('#lineage')).toBeHidden()
    await expect(h.locator('#lineage')).toBeVisible()
  }finally{await Promise.all([h.close(),g.close()])}
})
