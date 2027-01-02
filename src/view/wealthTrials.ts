import type { WealthTrial } from '../game/wealth'
import { say } from '../i18n'
import { canvas, oval, random, rect, stamp } from './art'

const scenes=new Map<WealthTrial,string>()
// A caravan in silhouette on the old aqueduct. Each tale changes the
// light over the valley, and what you see against the setting sun.
function panorama(mode:WealthTrial){
  const cached=scenes.get(mode)
  if(cached)return cached
  const g=canvas(392,88),r=random(2147)
  const frost=['arrow','ice','fletcher','bastion'].includes(mode)
  const purple=['treasure','salvage'].includes(mode)
  const flame=mode==='dragon'||mode==='empire'
  const ink='#151731',dusk='#302446',gold='#ffce6d',light='#fff2b4'
  const [sky,rim,horizon,hill,flag]=frost?['#132454','#70def6','#ffe4a5','#54609d','#5cddff']:
    purple?['#281445','#b97ddb','#ffc2b3','#714584','#57ffd6']:
    flame?['#641f48','#ff742c','#ffdc68','#a74849','#ff5636']:
    ['#43205c','#ef6277','#ffcc7d','#904064','#ff6543']
  const sun=mode==='empire'?296:mode==='dragon'?139:frost?165:211
  const grad=g.createLinearGradient(0,0,0,56)
  grad.addColorStop(0,sky);grad.addColorStop(.63,rim);grad.addColorStop(1,horizon)
  g.fillStyle=grad;g.fillRect(0,0,392,88)
  for(let i=0;i<75;i++)rect(g,light+'99',r()*392,r()*31,1,1)
  for(const radius of [36,29,25,22])oval(g,radius>25?light+'33':radius===25?gold:light,sun,33,radius,radius)
  for(let i=0;i<35;i++)rect(g,horizon+'77',r()*385,18+r()*28,8+r()*42,1+r())
  // Snow catches on just the sunward face of each ridge.
  for(let x=0;x<392;x++){
    const y=50+Math.sin(x*.063)*6-13*Math.abs(Math.cos(x*.037))-Math.abs(x-190)*.075+r()*2
    rect(g,hill,x,y,1,54)
    if(Math.cos(x*.063)<0)rect(g,horizon,x,y,1,r()*4)
  }
  for(let x=0;x<392;x++)rect(g,dusk,x,56+Math.sin(x*.05)*5-Math.abs(x-170)*.1+r()*2,1,46)
  const tower=(x:number,y:number,w:number,c:string)=>{
    rect(g,c,x-w,y,2*w,65-y)
    rect(g,hill,x-w,y,3,65-y)
    for(let i=0;i<=w;i++){
      rect(g,ink,x-i-2,y-2*w+2*i,4+i*2,3)
      rect(g,i%2?gold:flag,x-i-2,y-2*w+2*i,2,2)
    }
    for(let i=y+3;i<53;i+=8)for(let j=-w+3;j<w-1;j+=5)rect(g,r()>.25?gold:hill,x+j,i,2,4)
    rect(g,ink,x,y-2*w-9,1,10)
    for(let i=0;i<13;i++)rect(g,flag,x+i+1,y-2*w-8+Math.sin(i*.46),1,5-i*.14)
  }
  for(let i=0;i<44;i++)tower(242+r()*145,42+r()*15,3,dusk)
  tower(295,24,7,dusk);tower(275,32,6,ink);tower(317,29,7,ink)
  if(mode==='empire'){
    oval(g,gold,296,50,13,17);oval(g,light,296,50,10,14)
    rect(g,light,286,48,21,14)
    rect(g,light,294,0,4,39)
  }
  if(mode==='dragon'){
    stamp(g,[
      '.........kk.....................kk.',
      '.......kkkkkk................kkkk..',
      '......kkrrrkkk.............kkkkrkk.',
      '.....kkrrrkrkkk..........kkkkrkrkk.',
      '....kkkrkrrkrkk.........kkkrkrkrk..',
      '...kk.kk.krrkrkk......kkkrrkk.kk...',
      '...k...k..kkkrkk.....kkkrkk........',
      '............kkkk....kkkkk.kkk..k...',
      '..kkkk......kkkkkkkkkkkkkkkgkkkkk..',
      '.kk..kkkkkkkkrkkkkkkkkkkkkkkkkkkkk.',
      '.k......kkkkkggggggggkkk......kkkk.',
      '............kkk..kkk...............',
      '...........kk......kk..............'
    ],119,20,{k:ink,r:'#a12f44',g:gold})
  }else if(mode==='salvage'){
    for(let i=0;i<95;i++)rect(g,flag+'99',146+i,35-i*.4,1,10-i*.1)
    oval(g,ink,150,32,10,6);oval(g,flag,150,31,8,4)
    oval(g,ink,150,36,21,5);rect(g,flag,133,35,34,2)
    for(let x=140;x<164;x+=6)rect(g,light,x,38,3,2)
  }else if(frost){
    for(let i=0;i<(mode==='bastion'?25:6);i++){
      const x=97+r()*133,y=r()*32
      for(let j=0;j<20;j++)rect(g,j<15?flag:light,x+j,y-j*.38,1,2)
      rect(g,light,x+17,y-8,4,4)
    }
  }
  rect(g,hill,0,62,392,26)
  for(let i=0;i<140;i++)rect(g,i%3?rim:horizon,58+r()*213,62+r()*26,r()*26,1)
  for(let x=0;x<392;x++)if(x<57||x>244)rect(g,ink,x,51+r()*5+Math.sin(x*.101)*6,1,45)
  for(let i=0;i<29;i++){
    const x=i%2?r()*52:354+r()*37,h=24+r()*44
    for(let k=0;k<h;k++)rect(g,ink,x-k*.24,67-h+k,2+k*.48,1)
  }
  for(let x=57;x<267;x+=45){
    rect(g,ink,x,63,8,26)
    for(let y=0;y<14;y++){
      rect(g,ink,x+7,66+y,19-Math.sqrt(y)*5,1)
      rect(g,ink,x+25+Math.sqrt(y)*5,66+y,21-Math.sqrt(y)*5,1)
    }
  }
  rect(g,ink,33,62,240,5);rect(g,gold,37,62,229,1)
  for(const x of [75,230]){
    rect(g,ink,x,37,2,26);rect(g,ink,x-9,38,14,2)
    rect(g,flag,x-8,40,5,9);rect(g,light,x-7,41,3,6)
    oval(g,light+'22',x-6,44,10,10)
  }
  for(const x of [100,143,186]){
    const y=x===143?44:46
    oval(g,ink,x,y+5,12,9);oval(g,flag,x,y+5,10,8)
    rect(g,ink,x-13,y+5,27,7);rect(g,gold,x-10,y+6,21,2)
    rect(g,ink,x+9,55,21,2)
    for(const dx of [-8,8]){
      oval(g,ink,x+dx,58,5,5);oval(g,rim,x+dx,58,2,2)
      rect(g,ink,x+dx-1,y-2,2,10)
    }
    stamp(g,['...........k.k','..........kkkkk','..k.......kkkkkk','.kkkkkkkkkkkk.kk','kkkkrggrkkkkk...','k.kkrrrrkkkk....','..kkkkkkkkk.....','..kk.k...kk.....','.kk..k...k.k....','.k...k...k..k...'],x+16,53,{k:ink,r:flag,g:gold})
  }
  for(let i=0;i<76;i++)rect(g,i%3?gold:light,r()*392,r()*88,1,1)
  const url=g.canvas.toDataURL()
  scenes.set(mode,url)
  return url
}

export function wealthLobby(mode:WealthTrial){
  const tales:Record<WealthTrial,[string,string]>={
    arrow:[say('Arrows','护送冰箭'),say('Guard the blue wagon on the bridge. Or head south and press Enter by the fallen pine to freeze a crossing for refugees.','守住桥上的蓝色马车，或南下至倒松旁按 Enter 冻结河面，帮难民渡河。')],
    fletcher:[say('Fletcher','制箭师'),say('Press Enter to teach the fletcher the secret of Winterglass. Follow the first shipment of blue arrows to the forge.','按 Enter 向制箭师传授冰川长弓的技艺。跟着首批蓝色冰箭前往熔炉城。')],
    ice:[say('Ice ford','冰渡口'),say('Press Enter by the fallen pine to spend the entire shipment of ice arrows. The refugees can cross, but the forge will have to fight without it.','在倒松旁按 Enter，消耗整车冰箭冻结河面。难民能过河，但熔炉城将失去这批援箭。')],
    bastion:[say('Bastion','坚守'),say('The dead are at the forge. Hold them back for four seconds and watch the first volley fly.','亡灵兵临熔炉城。守住四秒，见证第一轮冰箭齐射。')],
    treasure:[say('Vault','宝库'),say('Walk into the Winterglass vault. Try your new bow on the creatures outside.','走入冰川长弓宝库，用新弓迎击守在外面的怪物。')],
    prince:[say('Darya','商队'),say('Press Enter beside Darya to take a contract. Ride with her caravan and see who comes for the cargo.','在 Darya 身旁按 Enter 接下委托。跟随商队，看看谁会来抢货。')],
    city:[say('Guild city','商会城'),say('Watch the last wagon arrive. Press Enter at the guild to collect your gift.','看着最后一辆马车进城。在商会旁按 Enter 领取赠礼。')],
    dragon:[say('Dragonfall','屠龙'),say('Slay the wounded matriarch. Press Enter at her heart for Phoenix Plate. Stay to watch a city rise between her ribs.','击倒负伤的龙母，在龙心旁按 Enter 取得不死鸟战甲，见证龙骨城拔地而起。')],
    salvage:[say('Starfall','坠星'),say('Claim a Clockwork Wasp with Enter. Catch the raider before he escapes with the miners’ cargo.','按 Enter 取得发条黄蜂。截住劫匪，夺回矿工的货物。')],
    empire:[say('Sun Gate','太阳之门'),say('Open the journal with P, then press W. Commission the Sun Gate at the forge and draw the dead into its light.','按 P 打开日志，再按 W。在熔炉城下令建造太阳之门，把亡灵引入圣光。')]
  }
  const buttons=Object.entries(tales).map(([id,[label]])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${mode===id}">${label}</button>`).join('')
  const [title,tip]=tales[mode]
  return `<div class="segments" style="grid-template-columns:repeat(5,minmax(0,1fr))">${buttons}</div>
    <img class="dragon-scene" style="object-fit:cover;max-height:20vh" alt="" src="${panorama(mode)}">
    <div class="brief"><div><b>${say('The Wealth of Nations','国富论')} · ${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · Enter interact · P then W for trade','WASD 移动 · Enter 互动 · P 后按 W 查看贸易')}</p>`
}
