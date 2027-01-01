import { expect, test, type Page } from '@playwright/test'
import { BORDERLANDS_FIELD } from '../src/game/model'
import { act, fixture, newPlayer, observe, shot, stage, state } from './players'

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

test('an orc-held former city uses the normal reclaim action in a two-kingdom campaign',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses a checkpoint after the orc raid')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await observe(host)
    await recordTownNames(host)
    await fixture(host,`
      const t=b.frontier.towns.find(t=>t.city?.kind==='harbor')
      Object.assign(t.city,{annexed:true,guards:0})
      Object.assign(t.city.relations[0],{known:true,state:'neutral'})
      Object.assign(t,{owner:-1,orcs:true,changed:1})
      Object.assign(b.wilderness[t.wild],{owner:-1,claim:-1,guards:0})
      Object.assign(h,{x:t.x,y:t.y,invuln:999})
      b.creatures=b.creatures.filter(m=>Math.hypot(m.x-t.x,m.y-t.y)>480)
      b.journey.nations.princes.view.merchants.length=0
      b.journey.join({x:t.x-180,y:t.y-190},'shield')
      b.survey[0].refresh(b,0)
    `,351)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    await act(guest,'join').click()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    await stage(host,'game')
    await expect(host.locator('body')).toHaveAttribute('data-city-field',/Whitesail.*Orc occupation/)
    await expect(host.locator('#road-use')).toContainText('Reclaim Whitesail')
    const city=(await state(host)).basin!.frontier!.towns.find(t=>t.city?.kind==='harbor')!
    await shot(host,'whitesail-orcs')
    await host.keyboard.press('Tab')
    const row=host.locator('.command-city').filter({hasText:'Whitesail'})
    await expect(row.locator('[data-site]')).toContainText('Orcs · Reclaim')
    await expect(row.locator('[data-negotiate]')).toBeHidden()
    await host.keyboard.press('Escape')
    await host.keyboard.press('m')
    const chart=host.locator('#overview canvas')
    await expect(chart).toBeVisible()
    const box=(await chart.boundingBox())!
    await chart.click({position:{x:box.width*city.x/BORDERLANDS_FIELD.width,y:box.height*city.y/BORDERLANDS_FIELD.height}})
    await expect(host.locator('#destination')).toHaveText('Whitesail')
    await expect(host.locator('.chart-control')).toContainText('Orc horde')
    await expect(host.locator('[data-atlas=diplomacy]')).toBeHidden()
    await shot(host,'whitesail-orcs-map')
    await host.keyboard.press('Escape')
    await host.keyboard.press('f')
    await host.locator('[data-road=confirm]').click()
    await host.waitForFunction(id=>{
      const t=window.observedBattle?.basin?.frontier?.towns[id]
      return t?.owner===0&&!t.orcs
    },city.id)
    await shot(host,'whitesail-reclaimed')
  }finally{await Promise.all([host.close(),guest.close()])}
})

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
