import { test, expect, type Page } from '@playwright/test'
import { act, observe, shot } from './players'

// Stage resources only after the normal frontier checkpoint. Every order below
// goes through the actual buttons, pause/resume protocol and worker.
async function frontier(p:Page,setup=''){
  if(setup)await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),start='last.fill(0)'
    expect(source).toContain(start)
    await route.fulfill({response,body:source.replace(start,`{
      const b=battle.basin, j=b.journey, o=j.opening, h=battle.heroes[0], towns=b.frontier.towns
      ${setup}
      b.survey[0].refresh(b,0)
    }
    ${start}`)})
  })
  await p.goto('/?world=frontier')
  await observe(p)
  await act(p,'start').click()
  await expect(p.locator('#road-goal')).toBeVisible()
}
const click=(p:Page,id:string)=>p.locator('[data-desk="'+id+'"]').click()
const getTown=(p:Page)=>p.locator('.town-desk')
const stocked=`
  const t=towns[o.project.town]
  h.x=t.x;h.y=t.y
  j.wealth.stores[t.id].stock={timber:7,steel:7,fruit:7}
  j.wealth.crown.coins=10
`

test('F gathers nearby heartwood and Sunsteel in one interaction',async({page:p})=>{
  await p.route('**/src/game/runner.ts*',async route=>{
    const response=await route.fetch(),source=await response.text(),start='last.fill(0)'
    expect(source).toContain(start)
    const setup=`{
      const b=battle.basin, j=b.journey, h=battle.heroes[0]
      const all=nearbyForTest()
      const tree=all.find(q=>q.kind==='tree'&&all.some(a=>a.kind==='rock'&&
        Math.hypot(q.x-a.x,q.y-a.y)<142&&
        b.frontier.towns.every(t=>Math.hypot(q.x-t.x,q.y-t.y)>650)))
      const rock=all.find(q=>q.kind==='rock'&&Math.hypot(q.x-tree.x,q.y-tree.y)<142)
      Object.assign(h,{x:(tree.x+rock.x)/2,y:(tree.y+rock.y)/2,invuln:3000})
      j.opening.estate??={pack:{},rocks:{},farms:[],serial:0}
      j.opening.estate.pack={}
      b.survey[0].refresh(b,0)
    }
    ${start}`
    await route.fulfill({response,body:"import {landmarks as nearbyForTest} from '/src/game/landscape.ts';\n"+source.replace(start,setup)})
  })
  await frontier(p)
  await expect(p.getByRole('button',{name:/Gather nearby resources/})).toBeVisible()
  await p.keyboard.press('f')
  await p.waitForFunction(()=>{
    const pack=window.observedBattle?.basin?.journey?.opening?.estate?.pack
    return pack?.timber===1&&pack?.steel===1
  })
  await expect(p.getByText('Choose an action',{exact:true})).toBeHidden()
})

test('Choosing the branch is reversible until confirmation. The finished portrait survives reopening the desk.',async({page:p})=>{
  test.setTimeout(100000)
  await frontier(p,stocked)
  const desk=getTown(p)
  await p.keyboard.press('b')
  await expect(desk.locator('[data-plan="0"]')).toContainText('Watchtower')
  await expect(desk.locator('[data-desk=confirm]')).toContainText('Guard tower')
  await click(p,'confirm')
  await expect(desk.locator('[data-plan="0"]')).toContainText('Upgrading')
  await expect(desk).toBeVisible()
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>window.observedBattle?.basin?.journey?.opening?.project?.level==='tower')
  await p.keyboard.press('b')
  const branch=desk.locator('[data-branch]')
  await expect(branch).toHaveCount(2)
  await expect(desk.locator('[data-desk=confirm]')).toBeHidden()
  await p.keyboard.press('z')
  await expect(desk.locator('[data-desk=confirm]')).toContainText('Eagle eye')
  await p.keyboard.press('x')
  await expect(desk.locator('[data-desk=confirm]')).toContainText('Volley tower')
  const selected=desk.locator('[data-branch=volley] img')
  const image=await selected.getAttribute('src')
  expect(await selected.getAttribute('data-sprite')).toContain('tower/volley/orcHunter')
  await shot(p,'upgrade-english')
  for(const [width,height] of [[390,844],[844,390],[320,568],[1280,760]]){
    await p.setViewportSize({width,height})
    await expect(desk.locator('[data-desk=confirm]')).toBeInViewport({ratio:1})
    expect(await desk.locator('article').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(4)
    await selected.scrollIntoViewIfNeeded()
    await expect(selected).toBeInViewport()
    await shot(p,'branches-'+width)
  }
  await click(p,'confirm')
  await expect(desk.locator('[data-plan="0"]')).toContainText('Upgrading')
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>window.observedBattle?.basin?.journey?.opening?.project?.level==='volley')
  await shot(p,'volley-in-town')
  await p.keyboard.press('b')
  await expect(desk.locator('[data-plan="0"] img')).toHaveAttribute('src',image!)
  await expect(desk).toContainText('Fully upgraded')
  await expect(branch).toHaveCount(0)
  await expect(desk.locator('[data-desk=confirm]')).toBeHidden()
})

test('Residents plant and feed a coop, harvest and store eggs without further orders',async({page:p})=>{
  test.setTimeout(130000)
  await frontier(p,stocked)
  await p.keyboard.press('b')
  await click(p,'farm')
  const desk=getTown(p)
  await expect(desk).toContainText('Build farm')
  await click(p,'confirm')
  await expect(desk.locator('.build-schedule')).toBeVisible()
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>{
    const m=window.observedBattle,farm=m?.basin?.journey?.opening?.estate?.farms[0]
    return farm&&m.tick>=farm.done&&!!farm.crop
  })
  await p.keyboard.press('b')
  await p.keyboard.press('g')
  await expect(desk).not.toContainText(/Plant greens|Harvest Greens|Raise chick/)
  await desk.locator('[data-plan]').filter({hasText:'Build coop'}).click()
  await click(p,'confirm')
  await expect(desk).toContainText('Waiting for greens')
  await expect(desk.locator('[data-plan]')).toHaveCount(5)
  await shot(p,'coop-built')
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>!!window.observedBattle.basin!.journey!.opening!.estate?.farms[0].eggs,undefined,{timeout:85000})
  const farm=await p.evaluate(()=>window.observedBattle.basin!.journey!.opening!.estate!.farms[0])
  expect(farm.hen).toBeTruthy()
  expect(farm.greens).toBeGreaterThan(0)
  expect(farm.crop?.plant).toBe('greens')
  await p.keyboard.press('b')
  await click(p,'farm')
  await shot(p,'hen-and-greens')
})

test('A shortage opens the right material and a gathering route takes over the field goal',async({page:p})=>{
  await frontier(p,stocked+';delete j.wealth.stores[t.id].stock.timber')
  await p.keyboard.press('b')
  const desk=getTown(p)
  await desk.locator('[data-need=timber]').click()
  await expect(desk.locator('[data-ware=timber]')).toHaveAttribute('aria-pressed','true')
  await expect(desk.locator('[data-guide=timber]')).toHaveAccessibleName(/tree/i)
  await click(p,'confirm')
  await expect(p.locator('#road-goal')).toContainText(/Heartwood|tree/)
})

test('A field can be picked by hand. A town purchase and a deposit use the same pack.',async({page:p})=>{
  await frontier(p,stocked+`
    const field=j.wealth.riches.fields.find(q=>q.sealed===undefined)
    field.x=h.x;field.y=h.y
  `)
  await expect(p.locator('#road-use')).toBeVisible()
  await p.keyboard.press('f')
  const choices=p.locator('#road-modal [data-option]')
  if(await choices.count()>1){
    await choices.filter({hasText:'Gather '}).click()
    await p.keyboard.press('f')
  }
  await p.waitForFunction(()=>window.observedBattle.basin!.journey!.opening!.estate?.serial===1)
  await p.keyboard.press('b')
  await click(p,'supplies')
  await getTown(p).locator('[data-ware=steel]').click()
  await expect(getTown(p).locator('[data-desk=confirm]')).toContainText('Buy 1')
  await click(p,'confirm')
  await p.waitForFunction(()=>window.observedBattle.basin!.journey!.opening!.estate?.serial===2)
  await expect(getTown(p)).toBeVisible()
  await expect(getTown(p)).toContainText('Pack 2')
  await expect(getTown(p)).not.toContainText('Pack 2/')
  await getTown(p).locator('[data-plan="0"]').click()
  await expect(getTown(p).locator('[data-desk=confirm]')).toContainText('Deposit')
  await click(p,'confirm')
  await p.waitForFunction(()=>window.observedBattle.basin!.journey!.opening!.estate?.serial===3)
  expect(await p.evaluate(()=>window.observedBattle.basin!.journey!.opening!.estate?.pack)).toEqual({})
})

test('English and Chinese switch in play and persist. The 80 portraits are original, distinct and uncropped.',async({page:p})=>{
  await frontier(p,stocked+';o.project.level="tower"')
  await p.keyboard.press('Escape')
  await act(p,'language').click()
  await expect(p.locator('html')).toHaveAttribute('lang','zh-CN')
  await p.keyboard.press('Escape')
  await p.keyboard.press('b')
  await expect(getTown(p)).toContainText('鹰眼塔')
  await p.locator('[data-branch=marksman]').click()
  await shot(p,'upgrade-chinese')
  await click(p,'farm')
  await expect(getTown(p)).toContainText('建造农庄')
  await click(p,'supplies')
  await expect(getTown(p)).toContainText('日钢')
  await shot(p,'supplies-chinese')
  const art=await p.evaluate(async()=>{
    const artPath='/src/view/estateArt.ts',rulesPath='/src/game/estateRules.ts'
    const {buildingSprite}=await import(/* @vite-ignore */ artPath)
    const {specs}=await import(/* @vite-ignore */ rulesPath)
    const seen=new Set<string>()
    for(const culture of ['pike','orcHunter','healer','wolfRider','fireDrake'])
      for(const kind of ['tower','barracks','infirmary','farm'])
        for(const level of [undefined,...Object.keys(specs).filter(id=>specs[id].kind===kind)]){
          const c=buildingSprite(kind,level,culture) as HTMLCanvasElement
          const {width:w,height:h}=c,rgba=c.getContext('2d')!.getImageData(0,0,w,h).data
          for(let i=0;i<w*h;i++)if(rgba[4*i+3]&&(i%w===0||i%w===w-1||i<w||i>=w*(h-1)))return -1
          seen.add(c.toDataURL())
        }
    return seen.size
  })
  expect(art).toBe(80)
  await p.reload()
  await expect(p.locator('html')).toHaveAttribute('lang','zh-CN')
  await act(p,'language').click()
  await expect(p.locator('html')).toHaveAttribute('lang','en')
})

test('Compact construction keeps both branch choices and the queue above the fold',async({page:p})=>{
  await frontier(p,stocked+';o.project.level="tower"')
  await p.keyboard.press('Escape')
  await act(p,'language').click()
  await p.keyboard.press('Escape')
  await p.keyboard.press('b')
  const desk=getTown(p)
  await desk.locator('[data-branch=volley]').click()
  const fits=async(queued:boolean)=>{
    for(const [width,height] of [[1024,722],[1280,720],[900,600]]){
      await p.setViewportSize({width,height})
      await expect(desk.locator('[data-plan]')).toHaveCount(3)
      await expect(desk.locator('[data-branch]')).toHaveCount(2)
      const confirm=desk.locator('[data-desk=confirm]')
      if(queued){
        await expect(confirm).toBeHidden()
        await expect(desk.locator('[data-queue=toggle]')).toBeInViewport({ratio:1})
      }else await expect(confirm).toBeInViewport({ratio:1})
      for(const card of await desk.locator('[data-plan],[data-branch]').all())
        await expect(card).toBeInViewport({ratio:1,timeout:2000})
      expect(await desk.locator('article').evaluate(a=>a.scrollHeight-a.clientHeight)).toBeLessThanOrEqual(1)
    }
  }
  await fits(false)
  await shot(p,'branch-compact')
  await desk.locator('[data-queue=add]').click()
  await expect(desk.locator('[data-queue=toggle]')).toContainText('队列 1')
  await fits(true)
  await p.keyboard.press('t')
  await expect(desk.locator('[data-queue=toggle]')).toHaveAttribute('aria-expanded','true')
  await p.keyboard.press('Escape')
  await expect(desk.locator('[data-queue=toggle]')).toHaveAttribute('aria-expanded','false')
  await expect(desk.locator('[data-branch=volley]')).toBeInViewport({ratio:1})
})

test('A shortage offers a free live gathering trip. Only the actual return credits the town.',async({page:p})=>{
  await p.setViewportSize({width:1024,height:722})
  await frontier(p,stocked+';delete j.wealth.stores[t.id].stock.timber')
  await p.keyboard.press('b')
  const desk=getTown(p)
  await desk.locator('[data-need=timber]').click()
  const send=desk.locator('.ledger-crew [data-dispatch=timber]')
  await expect(send).toHaveAccessibleName(/Send crew.*Heartwood.*Forest.*Free.*[0-9]+s/)
  await expect(send).toBeInViewport({ratio:1})
  await send.click()
  await expect(desk.locator('.ledger-trip')).toContainText(/Heartwood.*Fetching/)
  await expect(send).toBeHidden()
  await shot(p,'shortage-crew')
  const timber=()=>p.evaluate(()=>{
    const j=window.observedBattle.basin!.journey!
    return j.wealth!.stores[j.opening!.project!.town].stock.timber??0
  })
  expect(await timber()).toBe(0)
  await p.keyboard.press('Escape')
  await expect.poll(timber,{timeout:30000}).toBe(1)
  await p.keyboard.press('b')
  await click(p,'supplies')
  await expect(desk.locator('.ledger-trip')).not.toContainText('Heartwood')
})
