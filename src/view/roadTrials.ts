import { canvas, rect, oval, random } from './art'
import { say } from '../i18n'
import type { RoadTrial } from '../game/crossing'

const scenes=new Map<RoadTrial,string>()
function panorama(mode:RoadTrial){
  const saved=scenes.get(mode)
  if(saved)return saved
  const g=canvas(384,100),r=random(351),night='#1e1c38'
  const [sky,glow,ridge,sun]=mode==='orchards'?['#644580','#ffbc99','#a65679',103] as const:
    mode==='highroad'?['#331d4c','#ff752b','#783252',281] as const:['#373976','#ffad5c','#84445d',186] as const
  const light=g.createLinearGradient(0,0,0,57)
  light.addColorStop(0,sky)
  light.addColorStop(1,glow)
  g.fillStyle=light
  g.fillRect(0,0,384,100)
  oval(g,'#ffce72',sun,40,30,30)
  oval(g,'#fff2b3',sun,40,26,26)
  for(let i=0;i<41;i++)rect(g,'#ffd19e88',r()*380,r()*46+8,6+r()*61,1+r()*2)
  for(let x=0;x<384;x++){
    const y=56-10*Math.sin(x*.051)-Math.abs(190-x)*.1+r()*2
    rect(g,ridge,x,y,1,90)
    rect(g,'#482d51',x,66+8*Math.sin(x*.053)-Math.abs(190-x)*.13+r()*5,1,50)
  }
  for(const x of [60,76,100,285,305,318]){
    const top=x%3?29:17
    rect(g,'#482d51',x,top,14,41)
    for(let i=0;i<14;i++)rect(g,'#382845',x+6-i*.66,top-12+i,1+i*1.4,1)
    rect(g,'#ffe487',x+7,top+5,2,5)
    rect(g,'#462441',x+6,top-19,1,11)
    rect(g,'#ff5c3b',x+7,top-18,9,4)
  }
  rect(g,'#714360',0,73,384,29)
  for(let i=0;i<116;i++)rect(g,i%2?glow:'#ffefae',191+(r()-.5)*101,73+r()*27,r()*15,1)
  for(let x=0;x<384;x++)if(Math.abs(x-192)>67)rect(g,night,x,60+r()*5,1,42)
  for(let i=0;i<54;i++){
    const x=i%2?r()*98:285+r()*100,y=66+r()*7,h=17+r()*40
    rect(g,night,x,y-h,3,h)
    if(mode==='orchards'){
      oval(g,'#8b3559',x,y-h,14,12)
      oval(g,'#ee7288',x+1,y-h-4,13,9)
      oval(g,'#ffb699',x+4,y-h-8,8,4)
    }else for(let j=0;j<h;j++)rect(g,night,x-j*.23,y-h+j,2+j*.46,1)
  }
  rect(g,night,104,65,174,7)
  rect(g,'#ffbe5c',104,64,174,1)
  for(let x=118;x<=268;x+=15)rect(g,night,x,60,3,7)
  for(const x of [130,244]){
    rect(g,night,x,48,8,42)
    rect(g,'#c66839',x+2,49,2,33)
    rect(g,'#fff193',x+1,46,6,5)
    rect(g,'#e23b36',x+4,35,12,6)
    rect(g,night,x+3,33,1,15)
    for(let i=0;i<22;i++)rect(g,night,x-16+i,68+i,4,2)
  }
  rect(g,night,174,50,33,10)
  oval(g,night,192,50,13,10)
  oval(g,'#f5ab56',192,49,11,8)
  rect(g,'#ac5438',181,49,23,6)
  rect(g,night,181,55,25,4)
  for(const x of [181,202]){
    oval(g,night,x,60,6,6)
    oval(g,glow,x,60,3,3)
    rect(g,night,x-1,56,2,9)
  }
  oval(g,night,163,55,12,5)
  for(const x of [155,159,169,172])rect(g,night,x,56,2,9)
  rect(g,night,151,46,6,9)
  rect(g,night,146,47,8,5)
  rect(g,'#f94335',157,51,9,5)
  for(let i=0;i<93;i++)rect(g,i%3?'#ffae4d':'#fff9b7',r()*384,r()*98,1,1)
  const url=g.canvas.toDataURL()
  scenes.set(mode,url)
  return url
}

export function roadLobby(mode:RoadTrial){
  const tabs={crossing:say('King’s Crossing','王道桥'),orchards:say('Orchards','果园'),highroad:say('The forge','熔炉城')}
  const buttons=Object.entries(tabs).map(([key,label])=>`<button type="button" data-act="trial" data-trial="${key}" aria-pressed="${mode===key}">${label}</button>`).join('')
  const tip=mode==='crossing'?say('A forge wagon is approaching. Hold the bridge or press F to cut the span. Follow the cart north or slip south across the fallen pine.','熔炉马车正驶来。守住桥梁，或按 F 断桥。跟随马车向北绕行，或往南走倒下的松树过河。'):
    mode==='orchards'?say('Walk the village streets. Follow a cart beyond the orchards to find out where the road leads.','穿行村落，跟着马车走出果园，看看道路通往何方。'):
    say('Leave the smiths behind and follow the trade road towards the river.','离开铁匠铺，沿商道走向河岸。')
  return `<div class="segments">${buttons}</div><img class="dragon-scene" src="${panorama(mode)}" alt=""><div class="brief"><div><b>${say('The King’s Road','国王大道')}</b><p>${tip}</p></div></div>
  <p>${say('WASD move · F bridge · Q fell a tree · Tab command','WASD 移动 · F 桥梁 · Q 砍树 · Tab 指挥')}</p>`
}
