import { expect, test } from '@playwright/test'
import type { Frame } from '../src/game/model'
import type { Merchant } from '../src/game/princes'

test('merchant cloth, harness and guards keep the supplier colours in both views',async({page})=>{
  await page.route('**/wagon-colors',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/wagon-colors')
  const views=await page.evaluate(async()=>{
    const scene='/src/view/princesArt.ts'
    const {princesPaint}:typeof import('../src/view/princesArt')=await import(scene)
    const cart:Merchant={x:900,y:400,id:3,name:'Jin',from:0,to:1,kind:'trade',load:1,good:'fruit',
      tier:3,purse:0,sales:3,dir:0,wait:0,stopped:true,guards:[86,86]}
    const canvas=document.createElement('canvas')
    canvas.width=320
    canvas.height=240
    const g=canvas.getContext('2d',{willReadFrequently:true})!
    g.translate(-740,-170)
    const read=(captain:number,source:number,shared=false)=>{
      cart.from=source
      const towns=[0,0,1,-1].map((owner,id)=>({id,site:id,owner,x:700,y:400}))
      const realms=shared?undefined:{captain,otherTowns:[1-captain]}
      const hero={x:900,y:400,hp:100,slot:-1}
      const f={tick:0,outcome:null,heroes:[hero],armies:[[],[]],partner:hero,basin:{
        frontier:{towns},sites:towns,buildings:[],teams:[{}],
        journey:{realms,founded:false,discoveries:[],wealth:{princes:{merchants:[cart],markets:[]}}},
      }} as unknown as Frame
      g.clearRect(740,170,320,240)
      princesPaint(g,f,0,true,()=>true)
      const pixels=new Set<number>(),{data}=g.getImageData(0,0,320,240)
      for(let i=0;i<data.length;i+=4)if(data[i+3]===255)pixels.add(data[i]<<16|data[i+1]<<8|data[i+2])
      return [0x2874ff,0xffe42b,0xf5483d,0x167ac1,0x2254b0].filter(c=>pixels.has(c))
    }
    return [0,1].map(captain=>{
      cart.dir=captain*Math.PI
      delete cart.contract
      const free=[0,1,2,3].map(source=>read(captain,source))
      cart.contract=1
      return [...free,...[0,1,2,3].map(source=>read(captain,source)),read(captain,0,true)]
    })
  })
  const expected=[[0x2874ff],[0xffe42b],[0xf5483d],[]]
  for(const view of views)expect(view).toEqual([...expected,...expected,[0x2874ff,0xffe42b]])
})
