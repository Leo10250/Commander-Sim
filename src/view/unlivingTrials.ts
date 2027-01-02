import type { DeadMark, DeadRole } from '../game/afterlife'
import type { DeadTrial } from '../game/warTrial'
import { canvas, oval, random, rect, type Pose } from './art'
import { sprite, type Figure } from './basinArt'
import { say } from './insight'
import { deadFigure, diadem, funeralColors, stroke } from './unlivingFigures'

const scenes=new Map<DeadTrial,string>()
const night='#15112d',gold='#ffdb75',mint='#8effce',ice='#9cfcff'
const palettes={
  coach:['#101637','#255474','#8edbb9','#205163','#142844'],
  siege:['#4b1644','#cd3f45','#ffcb62','#a24046','#502043'],
  knight:['#170c39','#854898','#fda8ae','#693966','#351f50'],
  black:['#100d31','#195073','#48e1b2','#244068','#1e224d'],
  hollow:['#150e35','#483e8c','#7bb7da','#4c4784','#23234f'],
  crown:['#182151','#dc7b7a','#ffde88','#924678','#422856'],
}

function scene(trial:DeadTrial){
  const old=scenes.get(trial)
  if(old)return old
  const g=canvas(384,100),rand=random(675),pal=palettes[trial]
  const sky=g.createLinearGradient(0,0,0,70)
  for(let i=0;i<3;i++)sky.addColorStop(i/2,pal[i])
  g.fillStyle=sky
  g.fillRect(0,0,384,100)
  const moon={coach:117,siege:223,knight:196,black:192,hollow:135,crown:192}[trial]
  const warm=trial==='crown'||trial==='siege',light=warm?'#fff4ae':'#cdffea'
  for(let i=0;i<115;i++){
    const x=rand()*384,y=rand()*48
    if(i%9===0){
      rect(g,light+'88',x-2,y,5,1)
      rect(g,light+'88',x,y-2,1,5)
    }
    rect(g,light,x,y,1,1)
  }
  for(let r=46;r>26;r-=5)oval(g,light+'19',moon,46,r,r)
  oval(g,light,moon,46,28,28)
  if(trial==='black'||trial==='knight')oval(g,pal[0],moon-2,43,26,26)
  for(let i=0;i<27;i++){
    const x=rand()*384,y=14+rand()*41
    rect(g,light+'46',x,y,rand()*33+10,1)
    rect(g,light+'46',x+8,y-2,rand()*14+4,2)
  }
  function spire(x:number,y:number,w:number,color:string){
    for(let n=0;n<2*w;n++)rect(g,color,x-n/4,y+n,w<5?1:1+n/2,1)
    rect(g,color,x-w/2,y+2*w,w,70)
    rect(g,color,x-w/2-1,y+2*w,2+w,3)
    for(let n=0;n<4;n++)rect(g,warm?gold:mint,x-1,y+2*w+6+n*9,2,4)
  }
  for(let i=0;i<62;i++){
    const x=i*6+rand()*4,y=55+Math.sin(i*.61)*4-rand()*13
    if(Math.abs(x-moon)<34)continue
    spire(x,y,6,pal[3])
  }
  const forest=trial==='coach'||trial==='hollow'
  for(let x=0;x<384;x++){
    const y=65+5*Math.sin(x*.037)+3*Math.cos(x*.092)
    rect(g,pal[3],x,y,1,100)
    const ridge=y+12+Math.sin(x*.27)*2
    if(forest&&x%7===0){
      const h=8+rand()*26+Math.max(0,48-Math.min(x,384-x))
      for(let n=0;n<h;n++)rect(g,pal[4],x-n*.16,ridge-h+n,1+n*.32,1)
    }
    rect(g,pal[4],x,ridge,1,100)
  }
  if(!forest)for(const s of [-1,1]){
    for(let i=0;i<6;i++){
      const x=192+s*(186-i*17)
      spire(x,13+Math.sin(i*3.9)*13+i*4,16-i,pal[4])
      rect(g,pal[4],x-10,57,19,32)
    }
  }
  for(let x=0;x<384;x++)rect(g,night,x,88+4*Math.cos(x*.031)+2*rand(),1,16)
  for(let i=0;i<29;i++){
    const x=rand()*384,y=78+rand()*21
    rect(g,night,x-3,y-4,8,13)
    rect(g,night,x-2,y-6,6,3)
    rect(g,pal[4],x-2,y-5,4,1)
    if(i%2)rect(g,pal[4],x,y-4,1,4)
  }

  function ghost(role:DeadRole,x:number,y:number,scale:number,detail:Partial<DeadMark>={},left=true){
    const image=deadFigure(role,8,detail)
    g.save()
    g.translate(x,y)
    g.scale(left?-scale:scale,scale)
    g.drawImage(image,-image.width/2,-image.height*.75)
    g.restore()
  }
  function live(id:Figure,x:number,y:number,scale:number,pose:Pose='guard',left=false){
    g.save()
    g.translate(x,y)
    g.scale(left?-scale:scale,scale)
    sprite(g,id,0,pose,id==='sword',false,2)
    g.restore()
  }
  function thread(x:number,y:number,tx:number,ty:number,c:string){
    for(let i=0;i<=90;i++){
      const a=i/90
      const u=x+(tx-x)*a,v=y+(ty-y)*a+Math.sin(a*Math.PI)*(8+3*Math.cos(a*12))
      rect(g,c+'5a',u,v-2,2,5)
      rect(g,c,u,v,2,1)
      if(i%5===0)rect(g,'#ffffff',u,v+rand()*10-5,1,2)
    }
  }
  if(trial==='coach'){
    for(let i=0;i<3;i++){
      const x=268+i*38,y=57-i*11
      thread(x,y,201,53,mint)
      oval(g,mint+'3c',x,y,10,10)
      oval(g,mint,x,y,5,5)
      rect(g,night,x-4,y-1,2,2)
      rect(g,night,x,y-1,2,2)
    }
    ghost('wagon',202,90,2.1,{moving:true,cargo:5})
    ghost('ghoul',119,90,1.45,{moving:true})
    ghost('ghoul',291,94,1.63,{cast:10})
    live('sword',64,92,2,'sprint')
  }else if(trial==='siege'){
    for(let i=0;i<6;i++){
      const x=78+i*16,y=15+Math.pow(x-153,2)/224
      stroke(g,gold,1,x-8,y+3,x+7,y)
      rect(g,'#ffffcb',x+7,y-1,3,3)
    }
    ghost('giant',234,93,1.11,{cast:10})
    for(let i=0;i<4;i++){
      live('archer',16+i*22,73+i*3,1.2,'lift')
      live('pike',58+i*25,84+i*3,1.38,'cut')
      live('shield',72+i*25,89+i*3,1.45)
      ghost(i%2?'ghoul':'revenant',343-i*21,79+i*5,1.55,{moving:true})
    }
  }else if(trial==='knight'){
    ghost('standard',306,87,1.8)
    thread(320,49,209,35,mint)
    ghost('knight',197,91,2.25,{moving:true,memory:{id:1,side:0,kind:'pike',gear:1,drill:'iron',name:'Rowan'}})
    live('sword',76,90,2.26,'guard')
    ghost('revenant',352,95,1.65)
  }else if(trial==='black'){
    thread(192,52,304,42,mint)
    ghost('anchor',304,88,1.8)
    ghost('king',192,94,1.78,{cast:11,rank:2})
    for(let i=0;i<3;i++)ghost('revenant',338+i*17,82+i*5,1.3,{moving:true})
    live('sword',88,92,2.25,'sprint')
    live('pike',39,95,1.5,'walk')
  }else if(trial==='hollow'){
    thread(336,52,231,46,mint)
    ghost('caller',337,93,1.66,{cast:11})
    for(let i=0;i<3;i++)live('archer',34+i*25,84+i*4,1.56,'lift')
    for(let layer=0;layer<3;layer++)for(let i=0;i<94-layer*6;i++){
      const x=149-i*.74,y=62+i*.24+Math.sin(i*.18)*1.5
      const r=(2+i/10)*(1-layer*.38)
      oval(g,['#177b85',mint,'#ffffb3'][layer],x,y,r*(.65+rand()*.55),r*(.73+rand()*.5))
      if(rand()<.26)rect(g,mint,x-i*.12,y+(rand()-.5)*(i*.5),3,2)
    }
    ghost('dragon',213,77,1.18,{cast:11})
  }else{
    for(let i=0;i<32;i++){
      const a=i*Math.PI/16,x=Math.cos(a),y=Math.sin(a)
      stroke(g,gold,1,192+32*x,46+32*y,192+(i%2?38:55)*x,46+(i%2?38:55)*y)
    }
    for(let i=0;i<3;i++){
      live(i===1?'healer':'shield',35+i*31,79+6*i,1.6,'walk')
      ghost('revenant',343-i*24,78+i*5,1.67,{ally:true,moving:true})
    }
    ghost('knight',248,95,1.77,{ally:true},false)
    live('knight',136,95,1.69,'walk',true)
    live('sword',192,93,2.42,'idle')
    g.save()
    g.translate(192,39)
    g.scale(2.6,2.6)
    diadem(g,funeralColors(true),0,0)
    g.restore()
    for(const d of [-1,1])thread(192+d*119,92,192+d*17,41,d===1?ice:gold)
  }
  for(let i=0;i<54;i++){
    const x=rand()*384,y=rand()*100
    rect(g,(warm?gold:mint)+'bd',x,y,1,i%5===0?3:1)
  }
  const src=g.canvas.toDataURL()
  scenes.set(trial,src)
  return src
}

export function unlivingLobby(trial:DeadTrial){
  const choices={
    coach:say('Hearse','灵车'),siege:say('Siege','围城'),knight:say('Rowan','罗文'),
    black:say('King','空心王'),hollow:say('Vesper','维斯帕'),crown:say('Crown','永恒王冠')
  }
  const [title,tip]={
    coach:[say('The grave robbers','盗墓者'),say('Follow the hearse. Watch it collect the fallen, then intercept it before it delivers its cargo to the bell.','跟上灵车，看它收走阵亡者。在它把遗骸运回丧钟前，截住它。')],
    siege:[say('The forge still stands','锻炉城还在抵抗'),say('Fight beside the city guard. Dodge the giant’s fists and watch what falls from its ribs. If the city falls, retake its bell. Press 2 to bind it or 3 to free it.','与守军并肩作战，躲过巨人的重拳，提防从肋骨间掉下的东西。若城池失守，夺回丧钟，按 2 收服或按 3 解放。')],
    knight:[say('He remembers your horn','他还记得你的号角'),say('Rowan commands the dead with your old shield drill. Break the black standard, then sound R beside him to bring him home.','罗文用昔日的盾阵指挥亡军。击碎黑旗，在他身边按 R 吹响号角，唤他归队。')],
    black:[say('The king who keeps returning','杀不死的王'),say('Slay the Hollow King and take his crown. Follow his soul and break the anchor before he returns. At the bell, press 2 to bind the city or 3 to free it.','击倒空心王，拾起王冠。追随他的灵魂，在他归来前摧毁命匣。到丧钟旁按 2 收服城池，或按 3 解放。')],
    hollow:[say('Vesper’s second death','维斯帕的第二次死亡'),say('Dodge the dragon’s sweeping breath. When Vesper collapses, kill the summoner before it knits her bones together again.','躲开扫过战场的龙息。维斯帕倒下后，赶在她的骨骸重新拼合之前击杀召唤师。')],
    crown:[say('Eight souls from immortality','再寻八魂，便得永生'),say('Face the enemy. Press 2 to raise the fallen or 3 to release them and heal your company. Both call up a wall of bone. Reach 20 souls and death will send you home.','面向敌人，按 2 唤起亡者，或按 3 让他们安息并治疗队伍。两种仪式都能筑起骨墙。集齐 20 个灵魂，阵亡时便能在圣所重生。')]
  }[trial]
  const tabs=Object.entries(choices).map(([id,name])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${trial===id}">${name}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img class="dragon-scene" src="${scene(trial)}" alt="">
    <div class="brief"><div><b>${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · Click attack · Space dodge · Q bash · R horn','WASD 移动 · 点击攻击 · 空格闪避 · Q 盾击 · R 号角')}</p>`
}
