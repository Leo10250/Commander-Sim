import { expect, test, type Page } from '@playwright/test'
import { BORDERLANDS_FIELD, type Vec } from '../src/game/model'
import { act, fixture, newPlayer, observe, shot, state } from './players'

async function selectCity(p:Page,t:Vec){
  await p.keyboard.press('m')
  const chart=p.locator('#overview canvas')
  await expect(chart).toBeVisible()
  const box=(await chart.boundingBox())!
  await chart.click({position:{
    x:box.width*t.x/BORDERLANDS_FIELD.width,
    y:box.height*t.y/BORDERLANDS_FIELD.height,
  }})
}

test('Tab and M offer diplomacy separately from standing by at Whitesail or attacking Coppergate',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Local worker checkpoint')
  const h=await newPlayer(browser),g=await newPlayer(browser,true)
  try{
    await fixture(h,`
      for(const seat of [0,1])battle.asCaptain(seat,()=>{
        const t=b.frontier.towns.find(t=>t.city?.kind===(seat?'citadel':'harbor'))
        const hero=battle.heroes[0]
        Object.assign(hero,{x:t.x-100,y:t.y-130,invuln:999})
        Object.assign(t.city.relations[seat],{known:true,state:seat?'war':'neutral',revision:1,price:seat?20:0})
        b.creatures=b.creatures.filter(m=>Math.hypot(m.x-t.x,m.y-t.y)>480)
        b.journey.join({x:t.x-200,y:t.y-230},'shield')
        b.survey[0].refresh(b,0)
      })
    `,351)
    await observe(h)
    await act(h,'expedition').click()
    await act(h,'kingdoms').click()
    await act(g,'join').click()
    await g.locator('#code').fill(await h.locator('#room-code').innerText())
    await g.locator('#codeform button').click()
    await act(g,'ready').click()
    await act(h,'start').click()
    for(const p of [h,g]){
      await expect(p.locator('#road-goal')).toBeVisible()
      const name=p===h?'Whitesail':'铜关城'
      const town=(await state(h)).basin!.frontier!.towns.find(t=>t.city?.kind===(p===h?'harbor':'citadel'))!
      const row=p.locator('.command-city').filter({hasText:name})
      await p.keyboard.press('Tab')
      const send=row.locator('[data-site]')
      await expect(send).toContainText(p===h?'Neutral · Stand by':'交战中 · 进攻')
      await expect(send.locator('small')).toBeVisible()
      await expect(row.locator('[data-negotiate]')).toBeInViewport({ratio:1})
      await shot(p,p===h?'city-command-neutral':'city-command-war')
      await send.click()
      await expect(p.locator('#companies [data-direct="1"]')).toHaveAttribute('title',p===h?/Stand by.*Whitesail/:/进攻.*铜关城/)
      await row.locator('[data-negotiate]').click()
      const terms=p.locator('.city-talk[data-city="'+town.id+'"]')
      await expect(terms).toContainText(name)
      await p.keyboard.press('p')
      await expect(p.locator('#paths')).toBeHidden()
      if(p===g)await p.setViewportSize({width:390,height:844})
      await selectCity(p,town)
      await expect(p.locator('#destination')).toHaveText(name)
      await expect(p.locator('.chart-control')).toContainText(p===h?'Neutral':'交战中')
      await expect(p.locator('.chart-mission')).toContainText(p===h?'March & hold':'进攻')
      await shot(p,p===h?'city-map-neutral':'city-map-war-phone')
      await p.locator('[data-atlas=diplomacy]').click()
      await expect(p.locator('#overview')).toBeHidden()
      await expect(terms).toContainText(name)
    }
    const harbor=(await state(h)).basin!.frontier!.towns.find(t=>t.city?.kind==='harbor')!
    expect(harbor.city!.relations[0].state).toBe('neutral')
  }finally{
    await Promise.all([h.close(),g.close()])
  }
})
