import { expect, test, type Page } from '@playwright/test'
import { act, fixture, newPlayer, observe, shot, stage } from './players'

async function recordTownNames(p:Page){
  await p.evaluate(()=>{
    const fill=CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText=function(text,x,y,width){
      if(/Whitesail|Coppergate|白帆城|铜关城/.test(text)){
        if(this.canvas.closest('#field'))document.body.dataset.cityField=text
        if(this.canvas.closest('#overview'))document.body.dataset.cityChart=text
      }
      if(width===undefined)fill.call(this,text,x,y)
      else fill.call(this,text,x,y,width)
    }
  })
}

test('one commander visits Whitesail while the other besieges Coppergate',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses two independent local campaign checkpoints')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await observe(host)
    await Promise.all([host,guest].map(recordTownNames))
    await fixture(host,`
      const city=k=>b.frontier.towns.find(t=>t.city?.kind===k)
      const harbor=city('harbor'),gate=city('citadel')
      Object.assign(h,{x:harbor.x-82,y:harbor.y+18,invuln:999})
      Object.assign(battle.partner,{x:gate.x+95,y:gate.y+30,invuln:999})
      Object.assign(gate.city.relations[1],{state:'war',known:true,revision:1,price:20})
      b.creatures=b.creatures.filter(m=>[harbor,gate].every(t=>Math.hypot(m.x-t.x,m.y-t.y)>600))
    `,351)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    await act(guest,'join').click()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await Promise.all([host,guest].map(p=>stage(p,'game')))
    await expect(host.locator('body')).toHaveAttribute('data-city-field',/Whitesail.*Independent/,{timeout:12000})
    await expect(guest.locator('body')).toHaveAttribute('data-city-field',/铜关城.*击败守军.*12/)
    await shot(host,'whitesail-neutral')
    await shot(guest,'coppergate-war')
    await guest.keyboard.press('m')
    await expect(guest.locator('body')).toHaveAttribute('data-city-chart',/铜关城/)
    await shot(guest,'coppergate-chart')
  }finally{await Promise.all([host.close(),guest.close()])}
})
