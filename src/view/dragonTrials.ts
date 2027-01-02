import type { DragonTrial } from '../game/warTrial'
import { dragon, egg } from './wildheartArt'
import { saddle, hoard } from './dragonNest'
import { canvas, oval, rect } from './art'
import { say } from './insight'

const scenes=new Map<DragonTrial,string>()
function illustration(slot:DragonTrial){
  const cached=scenes.get(slot)
  if(cached)return cached
  const g=canvas(352,102)
  const fire=slot==='crater', dawn=slot==='nest'||slot==='hatch'
  const hue=fire?['#320f33','#a52b3c','#ff6827','#ffc954']:dawn?
    ['#1e275d','#854678','#e67569','#ffc766']:['#12204e','#2c4685','#3f99b4','#aefde6']
  const sky=g.createLinearGradient(0,0,0,85)
  hue.forEach((c,i)=>sky.addColorStop(i/3,c))
  g.fillStyle=sky;g.fillRect(0,0,352,102)
  const sun=slot==='rider'?102:235
  oval(g,fire?'#ffaf46':dawn?'#ffeba3':'#cdffff',sun,46,34,34)
  for(let i=0;i<77;i++){
    const x=i*97%351,y=(i*133+3)%49
    if(Math.abs(sun-x)>30)rect(g,'#fff4dcad',x,y,1,i%8?1:2)
  }
  for(let i=0;i<15;i++){
    const x=(i*153)%362-20,y=20+(i*79)%39
    rect(g,hue[2],x,y,18+i%6*8,1)
    rect(g,hue[2],x+12,y-2,14,2)
  }
  for(let x=0;x<352;x++){
    const y=64+11*Math.sin(x*.066)+8*Math.cos(x*.151)+3*Math.sin(x*.37)
    rect(g,fire?'#b43546':'#5b4778',x,y,1,102-y)
    const hill=78+8*Math.sin(x*.051)+4*Math.sin(x*.173)
    rect(g,fire?'#612036':'#282958',x,hill,1,102-hill)
    const land=89+8*Math.cos(.033*x+1.24)+2*Math.sin(x*.3)
    rect(g,'#130f2d',x,land,1,103-land)
    if(x%7===1){
      const h=(Math.sin(x*9)+1)*7+7
      for(let n=0;n<h;n++)rect(g,'#130f2d',x-Math.floor(n/5),land-h+n,2*Math.floor(n/5)+1,2)
    }
  }
  function creature(x:number,y:number,scale:number,mirror=false,blue=false,pose=1){
    g.save();g.translate(x,y);g.scale(mirror?-scale:scale,scale)
    g.drawImage(dragon(blue,pose,slot==='crater'||slot==='roost'),-52,-72)
    if(slot==='rider'&&blue)saddle(g,15,'tempest',true)
    g.restore()
  }
  if(slot==='nest'){
    creature(93,69,.78)
    g.save();g.translate(272,97);g.scale(.54,.54);hoard(g,28);g.restore()
    g.drawImage(egg(),210,52,32,40)
  }else if(slot==='hatch'){
    g.drawImage(egg(),116,54,34,43)
    creature(188,81,.73,true,true)
    for(let i=0;i<35;i++)rect(g,'#fff5ad',130+Math.sin(i*7)*28,30+i*1.8,2,2)
  }else if(slot==='rider'){
    creature(224,57,.45,true,false,5);creature(292,45,.28,true)
    creature(134,92,1.25,false,true)
  }else{
    creature(249,72,.76,true,false,4)
    if(fire)creature(46,60,.57,true)
    creature(fire?155:114,fire?96:84,fire?1.32:1.01)
  }
  const result=g.canvas.toDataURL()
  scenes.set(slot,result)
  return result
}

export function dragonStart(slot:DragonTrial){
  const touch=matchMedia('(pointer: coarse)').matches
  const choices={
    nest:say('The Nest','龙巢'), roost:say('Twin Hunt','双龙围猎'), crater:say('Starfall','星陨之战'),
    hatch:say('Hatching','破壳'),rider:say('Dragonrider','龙骑士')
  }
  const [name,tip]={
    nest:[say('The stolen sun','偷来的太阳'),say('Run east for the egg, or skirt the nest to steal Vesper’s treasure. Keep the egg moving. Her fire warms it faster.','向右冲进巢穴偷蛋，也可绕行偷取维斯帕的宝藏。奔跑使龙蛋升温，龙焰能加速孵化。')],
    roost:[say('The crossing','交叉火线'),say('Two drakes hunt together. Run across their flight paths. Protect your archers and strike when a wing buckles.','双龙交替俯冲。横穿火线，保护弓手。龙翼受伤落地时近身追击。')],
    crater:[say('The matriarch','陨星龙母'),say('Three dragons guard the crater. Dodge the falling stars, then close in for a shield bash before the matriarch breathes fire.','三头龙守卫火山。避开流星，在龙母喷火前贴身盾击。')],
    hatch:[say('First flight','初次飞行'),touch?
      say('Head east to hatch the egg. Travel and fight together to shape Ember’s temperament. When grown, approach Ember and tap Ride.','向右走，让龙蛋孵化。并肩作战，一同旅行，塑造烬翼的性情。成年后靠近烬翼，轻点骑乘。'):
      say('Head east. Your egg is about to hatch. Travel and fight together to shape Ember’s temperament. Press F by Ember to ride when grown.','向右走，龙蛋即将孵化。并肩作战，一同旅行，塑造烬翼的性情。成年后靠近烬翼，按 F 骑乘。')],
    rider:[say('Fire over the stockade','烈焰越战寨'),touch?
      say('Steer Ember with the stick. Hold the fire button to sweep the enemy ranks. Sound the horn to call Vesper.','用摇杆控制烬翼的方向，长按喷火扫过敌阵。吹响号角，召唤维斯帕。'):
      say('Fly Ember into battle. Hold attack and sweep the cursor through enemy ranks. Sound the horn with R to call Vesper down on them.','骑乘烬翼冲入战场。按住攻击，移动鼠标横扫敌阵。按 R 吹响号角，召唤维斯帕俯冲助战。')]
  }[slot]
  const tabs=Object.entries(choices).map(([id,title])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${id===slot}">${title}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img alt="" class="dragon-scene" src="${illustration(slot)}">
    <div class="brief"><div><b>${name}</b><p>${tip}</p></div></div>
    ${touch?'':`<p>${slot==='rider'?say('WASD fly · Hold click to breathe fire · Space surge · Q gust · F land','WASD 飞行 · 长按喷火 · 空格加速 · Q 振翅 · F 落地'):
      say('WASD move · Click attack · Space dodge · Q bash','WASD 移动 · 点击攻击 · 空格闪避 · Q 盾击')}</p>`}`
}
