import { godStarts, type GodTrial } from '../game/warTrial'
import type { God } from '../game/forgotten'
import { canvas, oval, random, rect } from './art'
import { sprite } from './basinArt'
import { drawGod, godSize } from './godFigures'
import { godColor } from './godNames'
import { say } from '../i18n'

const scenes=new Map<GodTrial,string>()
const subject:Record<GodTrial,God>={
  glass:'mirror',glassblades:'mirror',stone:'architect',lightning:'storm',veil:'sorcerer',eclipse:'overlord',ascension:'overlord'
}
function panorama(id:GodTrial){
  const cached=scenes.get(id)
  if(cached)return cached
  const g=canvas(384,100),roll=random(321),kind=subject[id],stars=godColor[kind]
  const dark='#110f29',gold='#ffeb9f'
  const sky=g.createLinearGradient(0,0,0,85)
  sky.addColorStop(0,dark);sky.addColorStop(.7,stars);sky.addColorStop(1,gold)
  g.fillStyle=sky;g.fillRect(0,0,384,100)
  const x=id==='ascension'?192:121
  for(let r=45;r>=24;r-=3)oval(g,gold+'25',x,45,r,r)
  oval(g,gold,x,45,25,25)
  if(id==='eclipse')oval(g,dark,x,44,23,23)
  for(let i=0;i<115;i++){
    const px=roll()*384,py=roll()*55
    rect(g,gold,px,py,1,1)
    if(i%14===0){
      rect(g,'#fffbcb',px,py-2,1,5);rect(g,'#fffbcb',px-2,py,5,1)
    }
  }
  for(let i=0;i<3;i++)for(let d=0;d<384;d+=2){
    const y=59+i*12+6*Math.sin(d*.06+i*5)+7*Math.sin(d*.027+i*3)+roll()*3
    rect(g,['#41285380','#261645a0',dark][i],d,y,2,100-y)
  }
  for(const x of [9,33,63,318,347,367]){
    const y=16+roll()*45
    rect(g,dark,x,y,9,81-y);rect(g,dark,x-3,y,15,4)
    rect(g,'#8f6699',x+2,y+6,1,75-y);rect(g,stars,x-2,y+1,13,1)
    for(let i=0;i<4;i++)rect(g,dark,x+roll()*8,y-roll()*13,roll()*4+1,3)
  }
  for(let k=0;k<6;k++)rect(g,k%2?dark:'#302447',0,81+k*4,384,4)
  for(let i=0;i<56;i++)rect(g,stars+'67',roll()*384,82+roll()*19,roll()*11,1)
  function deity(who:God,x:number,y:number,height:number,ghost=false){
    const scale=height/godSize[who].h
    g.save();g.translate(x,y);g.scale(scale,scale)
    if(ghost)g.globalAlpha=.48
    drawGod(g,who,37,{face:Math.PI,ghost,wind:.32})
    g.restore()
  }
  if(id==='ascension'){
    for(const [i,who] of (['mirror','architect','storm','sorcerer'] as const).entries())
      deity(who,[57,121,259,327][i],78,51,true)
    for(let i=0;i<15;i++){
      const p=roll()*384,y=roll()*34
      for(let n=0;n<24;n++)rect(g,gold,p-n*.6,y+n,2,2)
    }
  }else{
    if(id==='veil'){deity(kind,182,75,54,true);deity(kind,320,75,54,true)}
    if(id==='lightning'){
      for(let i=0;i<40;i++)rect(g,'#fffbe2',156+i*.5+Math.sin(i*.4)*4,i+20,3,2)
      rect(g,gold,175,60,3,27)
    }
    if(id==='glass')deity(kind,205,81,51,true)
    if(id==='glassblades')for(let i=-3;i<=3;i++){
      g.save();g.translate(235,56);g.rotate(i*.12)
      rect(g,'#ff689990',-172,-2,172,4)
      rect(g,stars,-158,-1,158,2)
      rect(g,dark,-128,-3,21,7);rect(g,dark,-115,-6,4,13)
      rect(g,'#fffbc7',-126,-1,18,3);rect(g,'#ffbb61',-114,-5,2,11)
      g.restore()
    }
    deity(kind,249,88,80)
  }
  const hero=id==='ascension'?192:108
  g.save();g.translate(hero,90);g.scale(1.1,1.1)
  sprite(g,'sword',0,'guard',true,false,2);g.restore()
  const url=g.canvas.toDataURL()
  scenes.set(id,url)
  return url
}

export function godLobby(trial:GodTrial){
  const names={
    glass:say('Mirror','镜像'),glassblades:say('Blades','万剑'),stone:say('Stone','磐石'),lightning:say('Storm','雷霆'),
    veil:say('Veil','幻幕'),eclipse:say('Eclipse','日蚀'),ascension:say('Ascend','登神')
  }
  const [title,tip]={
    glass:[say('The knight who fights like you','与你如出一辙的骑士'),say('Press F to challenge the knight. Face its echo and press K on gold. Attack while it’s exposed, then claim the Mirror Mantle.','按 F 挑战骑士。面朝镜像，变金时按 K 招架，趁其破防反击。击败它，拾取镜影披风。')],
    glassblades:[say('The stolen Crown','盗王之影'),say('Press 8 to wake the knight. Hold J for a wide volley. Parry the returning blades with K when their lanes flash gold.','按 8 唤醒骑士。长按 J 扇形齐射，镜像剑阵闪现金光时按 K 招架。')],
    stone:[say('The walls are its flesh','城墙即血肉'),say('Wound the Architect. Watch it pull stones from the broken wall. Smash the wall or bash it with Q to stop the repair.','击伤造物主，观察它从残墙吸取石块。击碎城墙，或按 Q 盾击造物主打断修复。')],
    lightning:[say('Become the lightning rod','引雷入地'),say('Lightning leaps through armored ranks. Stand beside a golden rod when the storm breaks to send the bolt back.','闪电会在重甲士兵之间跳跃。落雷瞬间站在金色引雷柱旁，把雷霆反射回去。')],
    veil:[say('Which one casts a golden shadow?','谁的影子是金色的？'),say('Your own soldiers turn on you. Bash the real Magus with Q to break the spell, or blow the horn with R to call them back.','士兵被操纵了！对真身按 Q 盾击，打破幻术，或按 R 吹号唤回他们。')],
    eclipse:[say('Fight in the last ring of sunlight','在最后的日光中决战'),say('You carry four relics. Sound R to break the spell on your troops. Resist the pull and stay in the gold ring.','你身负四件遗物。按 R 解救被控制的士兵。抵抗引力，日蚀合拢时站在金环内。')],
    ascension:[say('Now you are the calamity','天灾降临'),say('All five relics are yours. Dodge to leave a double, rush with E to chain lightning and sound R to bring down the stars.','五件遗物已集齐。闪避留下分身，按 E 冲锋释放连锁闪电，按 R 召唤群星陨落。')]
  }[trial]
  const tabs=godStarts.map(key=>`<button type="button" data-act="trial" data-trial="${key}" aria-pressed="${key===trial}">${names[key]}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img class="dragon-scene" src="${panorama(trial)}" alt="">
    <div class="brief"><div><b>${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · Click attack · Space dodge · P then O for relics','WASD 移动 · 点击攻击 · 空格闪避 · P 后按 O 查看遗物')}</p>`
}
