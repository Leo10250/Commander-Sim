import { expect,test,type Page } from '@playwright/test'
import { act,fixture,newPlayer,observe,shot,stage } from './players'

// Read the two pieces of fabric actually composited by the world canvas.
// A single flag with the wrong owner or both flags facing the same way
// must not pass just because the network frame held two correct records.
async function watchCloth(page:Page){
  await page.evaluate(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage=function(this:CanvasRenderingContext2D,...args:Parameters<typeof draw>){
      const cloth=args[0]
      if(cloth instanceof HTMLCanvasElement&&cloth.width===44&&cloth.height===46&&this.canvas.closest('#field')){
        const data=cloth.getContext('2d')!.getImageData(0,0,44,46).data
        let blue=0,yellow=0
        for(let i=0;i<data.length;i+=4){
          if(data[i]===40&&data[i+1]===116&&data[i+2]===255)blue++
          if(data[i]===255&&data[i+1]===228&&data[i+2]===43)yellow++
        }
        if(blue||yellow)document.body.dataset[blue>yellow?'blueCloth':'yellowCloth']=this.getTransform().a>0?'right':'left'
      }
      draw.apply(this,args)
    } as typeof draw
  })
}

test('co-rulers see two fallen colours and the same two banners on one rescuer',async({browser})=>{
  test.skip(!!process.env.PLAY_URL,'Uses the local two-captain fixture')
  const host=await newPlayer(browser),guest=await newPlayer(browser,true)
  try{
    await observe(host)
    await Promise.all([host,guest].map(watchCloth))
    await fixture(host,`
      const p={x:h.x+120,y:h.y},j=b.journey
      Object.assign(battle.partner,{x:h.x,y:h.y})
      h.x-=100
      const guards=[0,1].map(id=>battle.asCaptain(id,()=>{
        j.join(p,'shield')
        j.join(p,'archer')
        const company=b.units(0).filter(u=>u.hp&&u.captain===id)
        for(const u of company)Object.assign(u,p)
        j.legion.feat(company[0],'rush')
        return company[0]
      }))
      for(const u of guards)battle.fallen(Object.assign(u,{hp:0}))
      for(const u of b.units(0))if(u.hp)Object.assign(u,{x:p.x-490,y:p.y,stun:99})
    `,351)
    await act(host,'expedition').click()
    await act(guest,'join').click()
    await guest.locator('#code').fill(await host.locator('#room-code').innerText())
    await guest.locator('#codeform button').click()
    await act(guest,'ready').click()
    await act(host,'start').click()
    const both=async(page:Page)=>{
      await stage(page,'game')
      await expect(page.locator('body')).toHaveAttribute('data-blue-cloth','left')
      await expect(page.locator('body')).toHaveAttribute('data-yellow-cloth','right')
    }
    await Promise.all([host,guest].map(both))
    await shot(guest,'cooperative-fallen')
    await guest.keyboard.down('d')
    await host.waitForFunction(()=>{
      const j=window.observedBattle?.basin?.journey
      return j?.partnerStandard&&j.standard?.carried&&j.partnerLegion?.carried
    })
    await guest.keyboard.up('d')
    for(const page of [host,guest])await page.evaluate(()=>{
      delete document.body.dataset.blueCloth
      delete document.body.dataset.yellowCloth
    })
    await Promise.all([host,guest].map(both))
    await shot(guest,'cooperative-recovered')
  }finally{await Promise.all([host.close(),guest.close()])}
})
