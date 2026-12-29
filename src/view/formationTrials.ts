import type { FormationTrial } from '../game/warTrial'
import { say } from './insight'
import { canvas, oval, rect, random, type Pose } from './art'
import { sprite, type Figure } from './basinArt'
import { dragon } from './wildheartArt'
import { walkingCity } from './walkingCity'
import { wagon } from './frontierPeople'

const scenes=new Map<FormationTrial,string>()
function scene(which:FormationTrial){
  const existing=scenes.get(which)
  if(existing)return existing
  const g=canvas(384,100),rand=random(14)
  const heir=which==='heir'
  const forest=which==='orchard',night=which==='wings'||which==='tusks'||heir
  const forge=which==='forge'
  const pal=night?['#1a1e47','#5a5592','#ed96a6','#423364','#2c244d','#181635']:
    forest?['#16677d','#76caba','#ffe6aa','#387b66','#14535b','#132a41']:
    ['#762e68','#ff845d','#ffce74','#9c4854','#4d2951','#211933']
  const sky=g.createLinearGradient(0,0,0,63)
  pal.slice(0,3).forEach((v,i)=>sky.addColorStop(i/2,v))
  g.fillStyle=sky;g.fillRect(0,0,384,100)
  const sx=night?298:163
  oval(g,'#ffeeaa65',sx,45,36,36)
  oval(g,'#fff7c8',sx,45,29,29)
  for(let i=0;i<45;i++){
    const x=rand()*384,y=rand()*49
    rect(g,'#fff5c955',x,y,i%4?1:22,1)
    if(i%4===0)rect(g,'#fff5c955',x+4,y-2,9,2)
  }
  for(let layer=0;layer<3;layer++)for(let x=0;x<384;x++){
    const y=49+layer*18+Math.sin(x*.043+layer)*5+Math.cos(x*.091+layer*11)*(9-layer*3)
    const c=pal[3+layer]
    rect(g,c,x,y,1,101-y)
    if(layer===1 && rand()<.25){
      const height=rand()*21
      for(let n=0;n<height;n++)rect(g,c,x-n*.22,y-height+n,1+n*.44,1)
    }
  }
  if(!forest){
    for(const [x,top] of [[18,37],[42,21],[66,36],[344,33],[366,42]]){
      rect(g,pal[4],x,top,14,42)
      for(let i=0;i<3;i++)rect(g,pal[4],x+i*5,top-4,4,4)
      for(let i=0;i<2;i++)rect(g,'#ff9c56',x+4+i*6,top+8,2,4)
      rect(g,pal[4],x+7,top-16,1,16)
      rect(g,'#f39843',x+8,top-16,11,6)
      rect(g,'#f66048',x+16,top-14,10,4)
    }
  }else for(let i=0;i<15;i++){
    const x=i<7?i*9:235+i*9,y=27+Math.sin(i*3.25)*13
    rect(g,pal[5],x,y,5,84-y)
    oval(g,'#b84775',x,y,19,17)
    oval(g,'#f67583',x+2,y-4,17,14)
    oval(g,'#ffcb9f',x,y-13,12,7)
  }
  function figure(id:Figure,x:number,y:number,scale:number,left=false,wild=false,pose:Pose='idle'){
    g.save();g.translate(x,y);g.scale(left?-scale:scale,scale)
    sprite(g,id,left?1:0,pose,false,wild,0)
    g.restore()
  }
  if(forest){
    g.save();g.translate(172,86);g.scale(1.85,1.85);wagon(g,'refugees',0,0);g.restore()
    figure('healer',113,88,1.6)
    figure('archer',68,94,1.3)
    figure('pike',225,98,1.56,false,false,'cut')
    for(let i=0;i<4;i++)figure('invader',328-i*16,77+i*6,1.12,true,true,'walk')
    for(let i=0;i<52;i++)rect(g,i%2?'#fef5be':'#ff829e',384*rand(),84*rand(),3,2)
  }else{
    if(heir){
      for(const s of [-1,1]){
        g.save()
        g.translate(198+s*90,79)
        g.scale(s*1.5,1.5)
        g.globalAlpha=.74
        figure('knight',0,0,1.52,true,false,'guard')
        g.globalCompositeOperation='source-atop'
        for(let i=0;i<22;i++)rect(g,'#88eaff',14*rand()-8,-32*rand(),2,4)
        g.restore()
      }
      for(let i=0;i<54;i++)rect(g,i%3?'#7bdfff':'#efffff',rand()*384,rand()*99,1,2)
      g.save();g.translate(190,96);g.rotate(-.15)
      rect(g,'#120f2f',-3,-86,6,90);rect(g,'#fbab5e',-1,-88,2,88)
      for(let i=0;i<9;i++)rect(g,'#ffe2a5',-i/2,-94+i,i+1,2)
      for(let i=0;i<57;i++){
        const y=-79+Math.round(Math.sin(i*.119)*3)
        const h=i>37?34-(i-37)*.7:34
        rect(g,'#1e142c',2+i,y,2,h);rect(g,'#ffc568',2+i,y+2,2,h-4)
        rect(g,i%20<9?'#2469bd':'#1a4b99',2+i,y+5,2,h-10)
      }
      for(const d of [-1,1])for(let i=0;i<9;i++)
        rect(g,'#fff7cf',24+d*i,-55-i,3,6)
      rect(g,'#ffbf59',24,-68,3,15)
      g.restore()
    }else if(which==='tusks'){
      const city=walkingCity(0,false,true).source.resource as HTMLCanvasElement
      g.save();g.translate(280,93);g.scale(-1,1);g.drawImage(city,-76,-94,152,128);g.restore()
    }else if(which==='wings'){
      g.save();g.translate(293,69);g.scale(-1,1);g.drawImage(dragon(false,0,true),-52,-72)
      g.translate(82,-10);g.scale(.56,.56);g.drawImage(dragon(false,3,true),-52,-72);g.restore()
    }else if(forge){
      figure('wolfRider',77,83,1.55,false,false,'walk')
      figure('wolfRider',123,99,1.8,false,false,'cut')
    }else{
      for(let i=0;i<4;i++)figure('invader',270+i*22,68+i*7,1.4,true,true,'walk')
      figure('chief',244,95,1.87,true,true,'cut')
    }
    for(let i=0;i<4;i++){
      const x=forge?351-i*26:32+i*26
      figure(i===3?'knight':'archer',x,68+i*3,1.17,forge,false,'lift')
      const foot=forge?306-i*27:78+i*27
      figure('pike',foot+(forge?16:-16),85+i*3,1.3,forge,false,'cut')
      figure('shield',foot,88+i*3,1.37,forge,false,'guard')
    }
    if(!heir)for(let i=0;i<10;i++){
      const x=73+i*13,y=11+.004*(x-171)**2+i%3*5
      g.save();g.translate(forge?384-x:x,y);g.scale(forge?-1:1,1);g.rotate((x-171)*.008)
      rect(g,'#ffe488',-12,-1,21,1);rect(g,'#291733',0,0,11,2);rect(g,'#ffffc2',9,-1,3,3)
      g.restore()
    }
  }
  const src=g.canvas.toDataURL()
  scenes.set(which,src)
  return src
}

export function formationStart(which:FormationTrial){
  const choices={
    heir:say('Fallen Banner','夺回军旗'),
    line:say('Shield Wall','盾墙'),forge:say('Iron Legion','钢铁军团'),orchard:say('Orchard','果园'),
    tusks:say('Old Mountain','古山巨象'),wings:say('Twin Dragons','双龙')
  }
  const [name,hint]={
    heir:[say('The dead answer your horn','英魂应召'),say('Your captain has fallen. Run right to recover the banner. When a survivor takes it up, press R near them to call the fallen into the fight.','队长已阵亡。向右跑，夺回军旗。战友接过军旗后，在新队长身旁按 R 吹响号角，召唤英魂。')],
    line:[say('Your shield is the signal','举盾为号'),say('Hold right click to brace your line. Aim the shields with the mouse. Release as the orcs close in to launch a countercharge.','按住鼠标右键举盾列阵，移动鼠标调整盾墙朝向。等兽人逼近时松开右键，率军反冲锋。')],
    forge:[say('Trial by steel','钢铁试炼'),say('The forge has accepted your challenge. Dodge across the volley, get behind the shields and break their archers. Press F in the square after victory.','锻炉城已应战。侧闪躲过齐射，绕至盾后击溃弓手。获胜后在广场按 F 接受效忠。')],
    orchard:[say('The last wagon','最后一辆马车'),say('Stay beside the wagon or intercept the two raiders. Save the families to found a sanctuary. If the wagon falls, recover their medicine.','护送马车或截杀两名劫掠者。获救的村民将在新家开设医馆。若马车遇劫，夺回药箱。')],
    tusks:[say('Hold the forge','坚守锻炉城'),say('Old Mountain is marching on a free city. Fight beside its defenders. Strike the drummer and steal his drum before the charge.','古山巨象正向自由城进军。与守军并肩作战，冲锋前击倒鼓手，夺取战鼓。')],
    wings:[say('Fire above the line','烈焰越阵'),say('Drakes can fly over a shield wall. Keep your archers alive to bring one down, then strike while its wing is folded.','双龙从盾墙上空掠过。保护弓手，击落飞龙，趁它折翼时出击。')]
  }[which]
  const tabs=Object.entries(choices).map(([id,title])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${id===which}">${title}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img class="dragon-scene" src="${scene(which)}" alt="">
    <div class="brief"><div><b>${name}</b><p>${hint}</p></div></div>
    <p>${say('WASD move · Click attack · Space dodge · Q bash · Tab command','WASD 移动 · 点击攻击 · 空格闪避 · Q 盾击 · Tab 指挥')}</p>`
}
