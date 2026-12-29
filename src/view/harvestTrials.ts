import type { Hardware } from '../game/harvesters'
import { harvestStarts, type HarvestTrial } from '../game/warTrial'
import { canvas, oval, random, rect } from './art'
import { sprite, type Figure } from './basinArt'
import { machinePortrait } from './harvestArt'
import { say } from './insight'

const scenes=new Map<HarvestTrial,string>()
const skies={
  abduction:['#150f35','#533884','#ff8fb3','#76ffe0'],
  prison:['#0a153a','#433a97','#39cfbb','#ffa0d8'],
  mirror:['#241445','#c63f70','#ffd870','#6cfff4'],
  foundry:['#360e37','#ac2f43','#ffbd59','#ffe291'],
  fuse:['#321336','#ce333f','#ff9142','#ffd069'],
  uprising:['#101539','#206194','#bbebca','#95fdff']
}

function panorama(id:HarvestTrial){
  const cached=scenes.get(id)
  if(cached)return cached
  const g=canvas(384,100),roll=random(927),[night,mid,dawn,fire]=skies[id]
  const steel='#12182f',sky=g.createLinearGradient(0,0,0,76)
  sky.addColorStop(0,night);sky.addColorStop(.62,mid);sky.addColorStop(1,dawn)
  g.fillStyle=sky;g.fillRect(0,0,384,100)
  const industrial=id==='foundry'||id==='fuse'||id==='uprising'
  const moon=industrial?266:111
  for(let r=41;r>=20;r-=4)oval(g,dawn+'19',moon,40,r,r)
  oval(g,fire,moon,40,20,20)
  if(!industrial)oval(g,mid,moon+6,35,18,18)
  for(let i=0;i<106;i++){
    const x=roll()*384,y=roll()*56
    rect(g,i%3?fire:'#fff5dd',x,y,1,1)
    if(i%9===0){rect(g,'#fffaea99',x-2,y,5,1);rect(g,'#fffaea99',x,y-2,1,5)}
    if(i%4===0)rect(g,dawn+'58',x,42+y/2,23+roll()*43,1+roll())
  }
  for(let x=0;x<384;x++){
    const y=60+Math.sin(x/18)*8+Math.sin(x/7)*3+roll()*3
    rect(g,night+'99',x,y,1,50)
    rect(g,steel,x,73+Math.cos(x/16)*4+roll()*3,1,40)
  }
  for(let n=0;n<32;n++){
    const x=n*13,h=roll()*26+Math.abs(x-192)*.135,y=77-h
    if(industrial){
      rect(g,steel,x,y,8,h+5)
      rect(g,mid,x+1,y+1,2,h-3)
      rect(g,fire,x,y,9,2)
      for(let i=0;i<3;i++)rect(g,dawn+'65',x+i*3,y-3-i*3,6+i,2)
    }else{
      for(let k=0;k<h;k++)rect(g,steel,x-k*.25,y+k,k*.5+1,2)
    }
  }
  rect(g,mid,0,86,384,1);rect(g,dawn,0,87,384,1)
  for(let i=0;i<110;i++)rect(g,mid+'87',roll()*384,90+roll()*10,roll()*8+1,1)
  function unit(role:Hardware,x:number,y:number,w:number,blue=false){
    g.drawImage(machinePortrait(role,29,blue),Math.round(x-w/2),Math.round(y-w*.438),w,Math.round(w*.875))
  }
  function soldier(role:Figure,x:number,y:number,scale:number,angle=0){
    g.save();g.translate(x,y);g.rotate(angle);g.scale(scale,scale)
    sprite(g,role,0,'guard',role==='sword',false,2);g.restore()
  }
  if(id==='abduction'){
    for(let i=0;i<65;i++){
      const w=10+Math.floor(i*.36)
      rect(g,'#58ffca62',214-w,26+i,w*2,1)
      rect(g,'#91ffd7',214-w,26+i,1,1);rect(g,'#91ffd7',214+w,26+i,1,1)
    }
    oval(g,fire,214,89,33,3)
    unit('harvester',214,24,89)
    unit('probe',297,44,30)
    soldier('shield',209,73,.88,.53)
    soldier('sword',127,90,1.05);soldier('archer',92,90,.82)
  }else if(id==='prison'){
    unit('mother',196,37,118)
    for(const x of [110,282]){unit('cage',x,67,62);unit('sentinel',x<192?56:333,73,47)}
    soldier('knight',194,96,.87)
  }else if(id==='mirror'){
    unit('sentinel',251,57,88);soldier('archer',113,90,1.25)
    for(let i=0;i<89;i++){
      const u=i/89
      rect(g,'#fff3aa',133+i,69-u*19,1,2);rect(g,fire,222-i,50-u*30,1,2)
      rect(g,fire,217+24*(u-.5)**2,15+i*.8,3,2)
    }
  }else if(id==='foundry'){
    unit('forge',193,46,117)
    for(const x of [110,279])unit('relay',x,61,68)
    unit('drone',61,37,34);unit('drone',313,31,34)
  }else if(id==='fuse'){
    for(let i=0;i<34;i++){
      const a=roll()*Math.PI*2,d=roll()*43+18
      rect(g,fire,200+Math.cos(a)*d,50+Math.sin(a)*d,3,2)
    }
    unit('walker',199,55,108);unit('drone',114,35,38);unit('drone',294,63,42)
    soldier('sword',105,90,.96)
  }else{
    unit('walker',104,66,70,true);unit('wyrm',171,34,98,true);unit('harvester',290,40,79)
    soldier('sword',169,91,.91);soldier('rifle',54,91,.81)
    for(let i=0;i<64;i++)rect(g,fire,201+i,45+i*.27,2,2)
  }
  const url=g.canvas.toDataURL()
  scenes.set(id,url)
  return url
}

export function harvestLobby(trial:HarvestTrial){
  const names={
    abduction:say('Beam','光束'),prison:say('Rowan','罗文'),mirror:say('Shield','反射盾'),
    foundry:say('Forge','熔炉'),fuse:say('Fuse','过载'),uprising:say('Revolt','反击')
  }
  const [title,tip]={
    abduction:[say('Let them take you','让它把你带走'),say('Step out of the beam or bash the saucer to cut it. Or press 6 to ride it all the way to the mothership. Space jumps free.','走出光束，或盾击飞碟切断牵引。也可以按 6 主动登上光束，直达敌方母舰。空格可中途脱身。')],
    prison:[say('The captain in the glass','玻璃牢笼中的队长'),say('Rowan is still alive. Press 6 beside his cage to get your captain back. Each broken cage weakens the mothership’s shield.','罗文还活着。靠近囚笼按 6，救回你的队长。每摧毁一个囚笼，母舰的护盾就会减弱。')],
    mirror:[say('Your arrow is coming back','小心自己的箭'),say('Shoot the sentinel from the front. Dodge the return shot, then slip behind its shield or break its guard with Q.','迎面向哨卫射箭。闪过反射的箭矢，再绕到盾后，或用 Q 破防。')],
    foundry:[say('Steal the assembly line','夺取生产线'),say('Follow the drones hauling scrap. Smash both relays and press 6 at the Sun Forge. Even the machine under construction will be yours.','跟随搬运残骸的工蜂，击碎两座中继塔，在烈日熔炉旁按 6 接管。正在组装的机甲也将归你所有。')],
    fuse:[say('The last two seconds','最后两秒'),say('A wounded walker is chasing you. Lead it back to a relay, dodge the detonation and watch what crawls out of its shell.','受损的步行机甲正在追你。把它引向中继塔，躲开爆炸，看看有什么从残骸中爬出来。')],
    uprising:[say('Turn their weapons on them','以彼之矛'),say('You own the forge. Sound R to call a strike. Press 7 to switch your machines between escort, forge defense and hunting the fleet.','熔炉已归你所有。按 R 呼叫齐射，按 7 切换机甲任务，护卫统帅、镇守熔炉或追击舰队。')]
  }[trial]
  const tabs=harvestStarts.map(key=>`<button type="button" data-act="trial" data-trial="${key}" aria-pressed="${key===trial}">${names[key]}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img class="dragon-scene" src="${panorama(trial)}" alt="">
    <div class="brief"><div><b>${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · Click attack · Q bash · Space dodge · P then H for intel','WASD 移动 · 点击攻击 · Q 盾击 · 空格闪避 · P 后按 H 查看情报')}</p>`
}
