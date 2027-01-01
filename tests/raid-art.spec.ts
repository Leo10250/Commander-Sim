import { expect, test } from '@playwright/test'
import type { Frame, Vec } from '../src/game/model'
import type { Merchant, PrincesView } from '../src/game/princes'
import type { RaidView } from '../src/game/highwayRules'

test('the raid flag counts visible fighters and the messenger can outlast the cart',async({page})=>{
  await page.route('**/roadside',route=>route.fulfill({contentType:'text/html',body:'<body></body>'}))
  await page.goto('/roadside')
  const checks=await page.evaluate(async()=>{
    const scene='/src/view/princesArt.ts',lang='/src/i18n.ts'
    const {princesPaint,princesHint}:typeof import('../src/view/princesArt')=await import(scene)
    const {language}:typeof import('../src/i18n')=await import(lang)
    const cart:Merchant={x:900,y:400,id:0,name:'Darya',from:0,to:1,kind:'trade',load:1,good:'fruit',
      tier:2,purse:0,sales:3,dir:0,wait:0,stopped:true,guards:[86,86]}
    const raid:RaidView={id:1,merchant:0,from:0,town:1,captain:0,at:0,cargo:'fruit',guards:[7,8],witness:9}
    const princes:PrincesView={merchants:[cart],markets:[],raids:[raid]}
    const hero={x:900,y:400,hp:100,slot:-1}
    const guard={id:7,x:905,y:442,dir:0,hp:86},second={...guard,id:8,x:1020}
    const runner={...guard,id:9,x:1060}
    const frame=()=>({tick:120,outcome:null,heroes:[hero],armies:[[],[]],basin:{
      sites:[],buildings:[],teams:[{explored:'_'.repeat(180)},{}],frontier:{towns:[cart]},creatures:[guard,second,runner],
      journey:{discoveries:[],founded:false,dragon:{},wealth:{princes}},
    }}) as unknown as Frame
    const el=document.createElement('canvas')
    el.width=480
    el.height=290
    const g=el.getContext('2d',{willReadFrequently:true})!
    g.translate(-760,-180)
    const read=(onScreen:(p:Vec)=>boolean=()=>true,time=0,quiet=true)=>{
      g.clearRect(760,180,480,290)
      princesPaint(g,frame(),time,quiet,onScreen)
      return el.toDataURL()
    }
    language(false)
    const blank=read(()=>false),two=read()
    const order=princesHint(frame())
    cart.guards=[]
    const actorsOnly=two===read()
    const still=two===read(undefined,17)
    const moving=two!==read(undefined,12,false)
    second.hp=0
    const counts=read()!==two
    runner.hp=0
    const one=read()
    const fight=princesHint(frame())
    runner.hp=second.hp=48
    // The guard at the wagon remains in view. The runner and the other
    // guard are in explored fog, even though the canvas fits both.
    hero.x=400
    const fog=one===read()
    hero.x=900
    raid.looted=true
    delete cart.good
    const courier=read(p=>p===runner)
    language(true)
    const pursuit=princesHint(frame())
    const translated=read(p=>p===runner)!==courier
    runner.hp=0
    const stopped=read(p=>p===runner)===blank&&!princesHint(frame())
    const released=read()
    delete princes.raids
    const noFlag=read()===released
    cart.good='fruit'
    const unguarded=read()
    cart.guards=[86]
    return {actorsOnly,still,moving,fog,order,fight,pursuit,translated,stopped,noFlag,
      courier:courier!==blank,counts,regular:unguarded!==read()}
  })
  expect(checks).toEqual({actorsOnly:true,still:true,moving:true,fog:true,courier:true,counts:true,
    stopped:true,translated:true,noFlag:true,regular:true,order:['Darya · 2 guards','Stop the messenger!'],
    fight:['Darya · 1 guard','Fight off the guards'],pursuit:['劫掠商车','拦住报信者！']})
})
