import {test,expect, type Page} from '@playwright/test'
import {act,pair,fight,setSize,stage,shot,fixture,observe,state} from './players'
import {atlas,configureWorld} from '../src/game/atlas'
import {ECONOMY,MILESTONES} from '../src/game/content'
import {economicPoint} from '../src/game/map'

// Seed only the Solo map, including when testing a built game. Ashwick is
// due east on this map and starts outside the commander's sight.
async function discoverAshwick(p:Page) {
  await p.evaluate(()=>{
    Worker.prototype.postMessage = new Proxy(Worker.prototype.postMessage, {
      apply(send, worker, args) {
        const [message] = args
        if(message?.type==='start' && message.solo) {
          Worker.prototype.postMessage=send
          args[0]={...message,scenario:{...message.scenario,seed:24}}
        }
        return Reflect.apply(send,worker,args)
      },
    })
  })
  await act(p,'solo').click()
  await setSize(p,40)
  await act(p,'start').click()
  await expect(p.locator('.timer')).toHaveText(/^19:/)
  await expect(p.locator('.lesson')).toBeHidden()
  await p.keyboard.down('d')
  try {
    await p.waitForFunction(
      ()=>/Discovered · Ashwick|新发现 · 灰木村/.test(document.querySelector('#advance b')?.textContent??''),
      undefined, {timeout:10000},
    )
  } finally {
    await p.keyboard.up('d')
  }
}

test('old plans keep gear only and lessons support skip, disable, language and reset',async({page:p})=>{
  await p.goto('./')
  const gear={weapon:'hammer',armor:'plate',specialty:'ranger'}
  await p.evaluate(gear=>localStorage.setItem('commander-plan',JSON.stringify({...gear,path:'alien',secondary:'arcane'})),gear)
  await p.reload()
  expect(await p.evaluate(()=>JSON.parse(localStorage.getItem('commander-plan')!))).toEqual(gear)
  await discoverAshwick(p)
  await expect(p.locator('#path')).toBeEmpty()
  await expect(p.locator('.lesson')).toContainText('Lead your troops to Ashwick · WASD to move')
  await act(p,'skipTip').click()
  await expect(p.locator('.lesson')).toBeHidden()
  await p.keyboard.press('Escape')
  await act(p,'guidance').click()
  await expect(act(p,'guidance')).toHaveAttribute('aria-checked','false')
  await p.reload()
  await act(p,'language').click()
  await discoverAshwick(p)
  await expect(p.locator('.lesson')).toBeHidden()
  await p.keyboard.press('Escape')
  await expect(act(p,'guidance')).toHaveAttribute('aria-checked','false')
  await act(p,'resetTips').click()
  await expect(act(p,'guidance')).toHaveAttribute('aria-checked','true')
  await act(p,'resume').click()
  await expect(p.locator('.lesson')).toContainText('带兵占领灰木村 · WASD 移动')
  await p.locator('#hud [data-act=auto]').click()
  await expect(act(p,'auto')).toHaveAttribute('aria-pressed','true')
})

test('no storage still allows localized play and skipping tips',async({page:p})=>{
  await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('Unavailable')}}))
  await p.goto('./')
  await act(p,'language').click()
  await discoverAshwick(p)
  await expect(p.locator('#era-name')).toHaveText('I · 部族')
  await expect(p.locator('.lesson')).toContainText('带兵占领灰木村 · WASD 移动')
  await act(p,'skipTip').click()
  await expect(p.locator('.lesson')).toBeHidden()
  await p.keyboard.press('Space')
  await expect(p.locator('.energy b')).toHaveText(/^[0-9]{1,2}$/)
})

test.describe('controlled Vite starting positions',()=>{
  test.skip(!!process.env.PLAY_URL,'requires local Vite worker source')
  // Bramble is east of the river in this world, with its forge one pad
  // west of the training camp. Let real crews do all the building.
  const seed=351
  function atBramble() {
    const {seed:previous,expandedTowns}=atlas
    configureWorld(seed)
    const pad=economicPoint(atlas.sites[1],ECONOMY.indexOf('training'),false,1)
    configureWorld(previous,expandedTowns)
    return `
      b.creatures=[]
      b.sites[1].owner=1
      red.rally=1
      Object.assign(g,${JSON.stringify(pad)})
      for (const u of b.units(1)) if (u.hp && !u.guard) {
        u.x=g.x+(u.slot%10-5)*14
        u.y=g.y+Math.floor(u.slot/10)*14
      }
    `
  }
  test('the Keep offers one plot in era III and confirms only the selected tower', async ({browser}) => {
    const {h,g} = await pair(browser, 40)
    const {seed: previous, expandedTowns} = atlas
    configureWorld(seed)
    const index = atlas.sites.findIndex(site => site.name === 'keep')
    const pad = economicPoint(atlas.sites[index], ECONOMY.indexOf('tower'), false, 0)
    configureWorld(previous, expandedTowns)
    await observe(h)
    await fixture(h, `
      b.creatures = []
      b.sites[${index}].owner = 0
      Object.assign(blue,{era:2,points:${MILESTONES[2]},phase:1,primary:'industry'})
      const pad = ${JSON.stringify(pad)}
      b.land.add(0, ${index}, 'tower', pad, true)
      Object.assign(h,pad)
    `, seed)
    await fight(h,g)
    const panel = h.locator('#office')
    const pick = (key:string) => panel.locator('[data-office="'+key+'"]')
    const hasTower = async () => (await state(h)).basin!.buildings.some(p =>
      p.kind === 'tower' && p.site === index && !p.vacant && p.hp > 0)
    await expect.poll(hasTower).toBe(true)
    await h.keyboard.press('b')
    await pick('site/'+index).click()
    await pick('tab/build').click()
    await expect(panel.locator('.work-site')).toContainText('1/1')
    await expect(panel.locator('.work-banner')).toContainText('One watchtower only')
    await expect(pick('submit')).toContainText('Demolish')
    await expect(panel).not.toContainText(/second slot|Replace or remove/)
    await pick('submit').click()
    await expect(panel.locator('[data-office^="pick/"]')).toHaveCount(1)
    await expect(panel.locator('.work-banner')).toContainText('Demolish')
    await pick('submit').click()
    await expect(panel.locator('.work-details')).toContainText('Permanently remove')
    await shot(h, 'keep-demolition')
    expect(await hasTower()).toBe(true)
    await pick('submit').click()
    await expect.poll(hasTower).toBe(false)
    await expect(panel).toBeVisible()
    await expect(panel.locator('.work-site')).toContainText('0/1')
    await expect(pick('pick/tower')).toBeVisible()
    await h.close()
    await g.close()
  })

  test('guest sees slot limits and may cancel, replace and demolish without a duplicate payout', async({browser})=>{
    const {h,g}=await pair(browser,100)
    await observe(h)
    await fixture(h,atBramble(),seed)
    await fight(h,g)
    const survey=g.locator('#survey')
    await expect(survey).toContainText('0/1')
    await expect(survey).toContainText('限选一座')
    await survey.click()
    const details=g.locator('.work-details')
    await g.locator('[data-office="pick/smith"]').click()
    await expect(details).toContainText('强化全军武器与护甲')
    await g.locator('[data-office="pick/training"]').click()
    await expect(details).toContainText('2 → 6')
    await expect(details).toContainText('100 → 120')
    await g.keyboard.press('Escape')
    await expect(survey).toContainText('0/1')
    await expect(act(g,'interact')).toContainText('训练营')
    await expect(act(g,'interact')).toContainText('2 → 6')
    await expect(act(g,'interact')).toContainText('100 → 120')
    await shot(g,'v1-slot-before')
    await g.keyboard.press('f')
    await expect(g.locator('#project')).toContainText('训练营')
    await expect(survey).toContainText('1/1')
    await expect(survey).toContainText('时代 III')
    const checkSupply=async(rate:number,cap:number)=>{
      for(const p of [g,h]) {
        await expect(p.locator('.red .rate')).toHaveText('+'+rate+(p===g?'/分':'/min'))
        await expect(p.locator('.red .capacity')).toHaveText('/'+cap)
        await expect(p.locator('.red .remaining')).toHaveText('50')
      }
    }
    // Watch the temporary receipt while both seats receive the updated supply.
    await Promise.all([
      expect(g.locator('#gain')).toContainText('建造完成 · +10'),
      expect(g.locator('#project')).toBeEmpty(),
      checkSupply(6,120),
    ])
    const firstBuild=(await state(h)).basin!.teams[1]
    expect(firstBuild.gain).toBe('build')
    await shot(g,'v1-slot-full')
    await g.keyboard.press('x')
    await expect(act(g,'interact')).toContainText('拆除')
    await expect(act(g,'interact')).toContainText('6 → 2')
    await expect(act(g,'interact')).toContainText('120 → 100')
    await g.keyboard.press('Escape')
    await expect(act(g,'edit')).toContainText('改建或拆除')
    await stage(g,'game')
    await g.keyboard.press('x')
    await expect(act(g,'interact')).toContainText('拆除')
    await g.keyboard.down('a')
    try {
      await g.waitForFunction(
        ()=>document.querySelector('[data-act=interact] b')?.textContent?.includes('锻造坊'),
        undefined, {timeout:4000},
      )
    } finally {
      await g.keyboard.up('a')
    }
    await expect(act(g,'interact')).toContainText('锻造坊')
    await expect(act(g,'interact')).toContainText('替换训练营')
    await expect(act(g,'interact')).toContainText('6 → 2')
    await expect(act(g,'interact')).toContainText('全军换装铠甲与武器')
    await shot(g,'v1-slot-replace')
    await g.keyboard.press('f')
    await expect(g.locator('#project')).toContainText('锻造坊')
    await checkSupply(2,100)
    await expect(g.locator('#project')).toBeEmpty()
    await expect.poll(async()=>(await state(h)).basin!.teams[1].gear).toBe(1)
    // Passive progress continues. The construction reward is once per slot.
    const replaced=(await state(h)).basin!.teams[1]
    expect(replaced.gainAt).toBe(firstBuild.gainAt)
    expect(replaced.supply.produced).toBe(0)
    await g.keyboard.press('x')
    await expect(act(g,'interact')).toContainText('失去锻造武具')
    await g.keyboard.press('f')
    await expect(survey).toContainText('0/1')
    await survey.click()
    await expect.poll(async()=>(await state(h)).basin!.teams[1].gear).toBe(0)
    await g.locator('[data-office="pick/barracks"]').click()
    await expect(details).toContainText('强化附近士兵的攻击与防御')
    await g.locator('[data-office="pick/training"]').click()
    await expect(details).toContainText('2 → 6')
    await g.keyboard.press('Escape')
    await checkSupply(2,100)
    await Promise.all([g.close(),h.close()])
  })

  test('guest cancels held F, fights, changes a civilization preview and resumes a pending branch on rejoin',async({browser})=>{
    const {h,g}=await pair(browser,40)
    await observe(h)
    // The guest earns two decisions. Only confirmation may spend either.
    await fixture(h,`
      ${atBramble()}
      blue.points=${MILESTONES[1]}
      red.points=${MILESTONES[2]}
    `,seed)
    await fight(h,g)
    await expect(g.locator('#advance')).toContainText(/II · 聚落|III · 要塞/)
    await expect(h.locator('#advance')).toContainText('Settlement')
    const picker=g.locator('#lineage')
    const confirm=picker.locator('#lineage-confirm')
    const key=(name:string)=>g.keyboard.press(name)
    await expect(g.locator('#era-name')).toContainText('III ·')
    await expect(picker).toBeVisible()
    await expect(picker.locator('[data-lineage]')).toHaveCount(3)
    await expect(picker).toContainText('时代 II · 战斗继续')
    await expect(picker).toContainText('本局锁定 · 不占地块')
    await expect(confirm).toBeDisabled()
    await key('BracketRight')
    await expect(confirm).toHaveText('确立工业文明')
    await key('Escape')
    await expect(picker).toBeHidden()
    await expect(g.locator('#path')).toBeEmpty()

    // B owns site selection. A civilization preview uses no building slot.
    await key('b')
    const camp=g.locator('[data-office="site/-1"]'), village=g.locator('[data-office="site/1"]')
    await expect(village).toHaveAttribute('aria-pressed','true')
    await key('Tab')
    await key('Tab')
    await key('ArrowLeft')
    await key('Enter')
    await expect(camp).toHaveAttribute('aria-pressed','true')
    await expect(g.locator('.work-site')).toContainText('0/3')
    await village.click()
    await expect(g.locator('.work-site')).toContainText('0/2')
    await key('Escape')
    await expect(g.locator('#office')).toBeHidden()

    // The home bastion is already upgrading automatically. Canceling a
    // nearby plot or adopting a civilization must not replace that job.
    const project=g.locator('#project')
    await expect(project).toHaveAttribute('data-office',/^near\/-1\/service\//)
    const homeJob=(await project.getAttribute('data-office'))!
    const follow=g.locator('[data-order=follow]')
    const holdPlot=async()=>{
      await expect(act(g,'interact')).toContainText('训练营')
      await expect(act(g,'interact')).toBeEnabled()
      await g.keyboard.down('f')
    }
    // Wait for a subsequent accepted order before checking that releasing
    // the canceled F did not commit a building on the host.
    const checkCanceled=async()=>{
      await g.keyboard.up('f')
      await key('2')
      await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
      await expect(g.locator('#survey')).toContainText('0/2')
      await expect(project).toHaveAttribute('data-office',homeJob)
      expect((await state(h)).basin!.buildings.filter(b=>b.owner===1 && b.site===1 && !b.vacant)).toHaveLength(0)
      await key('1')
      await expect(follow).toHaveAttribute('aria-pressed','true')
    }
    await holdPlot()
    await key('Escape')
    await checkCanceled()
    await holdPlot()
    await g.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await checkCanceled()

    await key('t')
    await expect(g.locator('#tactical')).toBeVisible()
    await holdPlot()
    await g.keyboard.down('t')
    await key('3')
    await g.keyboard.up('t')
    await key('c')
    await expect(g.locator('#tactical')).toBeHidden()
    await expect(g.locator('#groups button:visible')).toHaveCount(0)
    await expect(picker).toBeHidden()
    await key('Space')
    await key('j')
    await expect(g.locator('.energy b')).toHaveText(/^\d{1,2}$/)
    await expect(follow).toHaveAttribute('aria-pressed','true')
    await key('Escape')
    await g.keyboard.up('f')
    await stage(g,'game')

    await key('c')
    await expect(picker.locator('[data-lineage=industry]')).toHaveAttribute('aria-pressed','true')
    await key('BracketRight')
    await expect(confirm).toHaveText('确立奥术文明')
    await expect(picker.locator('.civ-preview')).toContainText('魔法 / 神话')
    await expect(g.locator('#path')).toBeEmpty()
    const teams=(await state(h)).basin!.teams
    expect(teams.map(t=>t.phase)).toEqual([0,0])
    expect(teams[1].squads.every(q=>!q)).toBe(true)
    await key('Enter')
    await expect(g.locator('#path')).toHaveText('奥术')
    await expect(picker.locator('h2')).toHaveText('选择进化分支')
    await expect(confirm).toBeDisabled()
    await expect(project).toHaveAttribute('data-office',homeJob)
    await g.reload()
    await stage(g,'game')
    await expect(g.locator('#path')).toHaveText('奥术')
    await expect(g.locator('#advance')).toBeHidden()
    await expect(project).toHaveAttribute('data-office',homeJob)
    await expect(project).toContainText(/要塞|城堡/)
    await expect(picker).toBeVisible()
    await expect(picker.locator('h2')).toHaveText('选择进化分支')
    await expect(picker.locator('[data-lineage]')).toHaveCount(2)
    await expect(confirm).toBeDisabled()
    await shot(g,'v1-remote-rejoin')
    await picker.locator('[data-lineage=magic]').click()
    await confirm.click()
    await expect(g.locator('#path')).toHaveText('奥术 · 魔法')
    await expect(g.locator('#lineage-toggle')).toBeHidden()
    await expect(h.locator('#path')).toBeEmpty()
    await expect.poll(async()=>(await state(h)).basin!.teams.map(t=>t.phase)).toEqual([0,2])
    await key('2')
    await expect(g.locator('[data-order=hold]')).toHaveAttribute('aria-pressed','true')
    await key('1')
    await expect(follow).toHaveAttribute('aria-pressed','true')
    await expect(act(g,'dispatch')).toContainText('小队')
    await Promise.all([h.close(),g.close()])
  })
})
