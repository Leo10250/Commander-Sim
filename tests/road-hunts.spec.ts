import {test,expect} from '@playwright/test'
import {act,fixture,newPlayer,shot,stage} from './players'

test.skip(!!process.env.PLAY_URL,'Local campaign checkpoint')

test('the road warns of a visible pack before contact and lets the player retreat',async({browser})=>{
  const page=await newPlayer(browser,true)
  try{
    await page.evaluate(()=>{
      const draw=CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText=function(label,...args){
        if(label.includes('巡猎狼群'))document.body.dataset.pack=label
        draw.call(this,label,...args)
      }
    })
    await fixture(page,`
      b.frontier.view.rescue.phase='missed'
      battle.tick=1200
      for(let i=0;i<840;i++){battle.advance(true);battle.fx.length=0}
      const wolf=b.creatures.find(m=>m.id===80017)
      Object.assign(h,{x:wolf.x-420,y:wolf.y})
      b.survey[0].refresh(b,0)
    `,4248142895)
    await act(page,'solo').click()
    await act(page,'start').click()
    await stage(page,'game')
    await expect(page.locator('body')).toHaveAttribute('data-pack',/绕行/)
    await shot(page,'road-hunt-warning')
    await page.keyboard.down('d')
    await expect(page.locator('body')).toHaveAttribute('data-pack',/转向/)
    await page.keyboard.up('d')
    await page.keyboard.down('a')
    await expect(page.locator('body')).toHaveAttribute('data-pack',/绕行/)
    await page.keyboard.up('a')
  }finally{await page.close()}
})
