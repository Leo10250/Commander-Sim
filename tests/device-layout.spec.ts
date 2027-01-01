import { expect, test, type CDPSession, type Page } from '@playwright/test'
import { act } from './players'

test.use({ hasTouch:true, isMobile:true, viewport:{width:390,height:844} })

// Exercise both a window that already excludes system chrome and edge-to-edge
// app windows. Insets are test inputs, not assumptions about a device model.
type Screen = [width:number,height:number,top:number,right:number,bottom:number,left:number]
const small:Screen = [320,568,0,0,0,0]
const phone:Screen = [390,844,59,0,34,0]
const wide:Screen = [568,320,0,44,21,44]
const tablet:Screen = [768,1024,24,0,20,0]

const clients = new WeakMap<Page,CDPSession>()
async function rotate(page:Page, screen:Screen) {
  const [width,height,top,right,bottom,left] = screen
  await page.setViewportSize({width,height})
  if (page.context().browser()?.browserType().name()==='chromium') {
    const client = clients.get(page) ?? await page.context().newCDPSession(page)
    clients.set(page,client)
    await client.send('Emulation.setSafeAreaInsetsOverride',{insets:{top,right,bottom,left}})
  } else {
    await page.evaluate(edges=>{
      for (const [k,v] of Object.entries(edges)) document.documentElement.style.setProperty('--safe-'+k,v+'px')
    },{t:top,r:right,b:bottom,l:left})
  }
  await page.evaluate(async()=>{
    await document.fonts.ready
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
  })
}

async function accessible(page:Page, screen:Screen, selector:string) {
  const issues=await page.locator(selector).evaluateAll((nodes,[width,height,top,right,bottom,left])=>{
    const problems:string[]=[]
    for (const node of nodes) {
      const rect=node.getBoundingClientRect()
      if (!rect.height || !rect.width || getComputedStyle(node).visibility==='hidden') continue
      const name=node.id || node.getAttribute('data-act') || node.className
      if (rect.top<top+2 || rect.left<left+2 || rect.right>width-right-2 || rect.bottom>height-bottom-2)
        problems.push(name+' outside usable area')
      if (node.matches('button:not(:disabled),input,.stick')) {
        const hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)
        if (!node.contains(hit)) problems.push(name+' covered by '+(hit?.id || hit?.className))
      }
    }
    return problems
  },screen)
  expect(issues,selector+' at '+screen[0]+' × '+screen[1]).toEqual([])
}

test('title, room controls and keyboard stay reachable across rotation',async({page})=>{
  await page.goto('./')
  await expect(act(page,'solo')).toBeVisible()
  for (const screen of [small,phone,wide,tablet,[932,430,0,59,21,59] as Screen]) {
    await rotate(page,screen)
    await page.locator('#title').evaluate(el=>{el.scrollTop=0})
    await accessible(page,screen,'#tools button,#title h1,#title [data-act=solo]')
    await page.locator('#title').evaluate(el=>{el.scrollTop=el.scrollHeight})
    await accessible(page,screen,'#tools button,.help-links button,.release-links button')
    expect(await page.locator('#title').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThan(2)
  }
  await act(page,'join').tap()
  await page.locator('#code').fill('ABCDEF')
  for (const screen of [phone,wide]) {
    await rotate(page,screen)
    const [width,height,top,right,,left]=screen
    const offset=24, visible=height>600?360:148
    await page.evaluate(({offset,visible})=>{
      const view=visualViewport!
      Object.defineProperties(view,{offsetTop:{value:offset,configurable:true},height:{value:visible,configurable:true}})
      view.dispatchEvent(new Event('resize'))
    },{offset,visible})
    await accessible(page,[width,offset+visible,Math.max(top,offset),right,0,left],
      '#tools button,.head button,#code,#codeform button')
    await page.evaluate(()=>{
      const view=visualViewport!
      Reflect.deleteProperty(view,'height')
      Reflect.deleteProperty(view,'offsetTop')
      view.dispatchEvent(new Event('resize'))
    })
    await accessible(page,screen,'#tools button,.head button,#code,#codeform button')
  }
  await expect(page.locator('#code')).toHaveValue('ABCDEF')
  await act(page,'home').tap()
  await act(page,'solo').tap()
  await page.locator('.panel').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await accessible(page,wide,'#tools button,.head button,.loadout .armory-options>div:last-of-type select')
  await act(page,'home').tap()
  await expect(act(page,'join')).toBeVisible()
})

for (const size of ['0','100','growth']) test('touch targets and pause menu · '+size,async({page})=>{
  await page.goto('./')
  await act(page,'solo').tap()
  await page.locator('[data-n="'+size+'"]').tap()
  await act(page,'start').tap()
  await expect(page.locator('#hud .stick')).toBeVisible()
  for (const screen of [phone,small,wide,[780,360,0,47,21,47] as Screen,tablet,[1024,768,24,0,20,0] as Screen]) {
    await rotate(page,screen)
    const hud=await page.locator('#hud').boundingBox()
    expect(hud).toEqual({x:screen[5],y:screen[2],width:screen[0]-screen[3]-screen[5],height:screen[1]-screen[2]-screen[4]})
    await accessible(page,screen,'.hudtools button,.stick,.hotbar button,.orders button,#town-key,#command-key,#realm-key,.scoreboard,#open-map')
  }
  await rotate(page,phone)
  await expect(page.locator('#count')).toBeHidden()
  if (size!=='0') {
    await page.locator('#open-map').tap()
    await expect(page.locator('#overview')).toBeVisible()
    for (const screen of [small,wide]) {
      await rotate(page,screen)
      await page.locator('#overview').evaluate(el=>{el.scrollTop=el.scrollHeight})
      await accessible(page,screen,'[data-atlas=close],[data-atlas=send]')
    }
    // WebKit turns a completed tap into a compatibility mouse click. A cancelled
    // tap or a release on another item must not authorize that click.
    const close=page.locator('[data-atlas=close]')
    await close.evaluate(button=>{
      const tap={pointerType:'touch',pointerId:0,bubbles:true,isPrimary:true}
      const click={pointerType:'mouse',pointerId:1,bubbles:true,detail:1}
      button.dispatchEvent(new PointerEvent('pointerdown',tap))
      button.dispatchEvent(new PointerEvent('pointercancel',tap))
      button.dispatchEvent(new PointerEvent('click',click))
      button.dispatchEvent(new PointerEvent('pointerdown',tap))
      document.querySelector('[data-atlas=next]')!.dispatchEvent(new PointerEvent('pointerup',tap))
      button.dispatchEvent(new PointerEvent('click',click))
    })
    await expect(page.locator('#overview')).toBeVisible()
    await close.tap()
    await expect(page.locator('#overview')).toBeHidden()
  }
  await act(page,'pause').tap()
  await rotate(page,wide)
  await page.locator('#veil .panel').evaluate(el=>{el.scrollTop=el.scrollHeight})
  await accessible(page,wide,'#tools button,.head button,[data-act=leave]')
  await page.locator('.head [data-act=resume]').tap()
  await expect(page.locator('#veil')).toBeHidden()
})
