import { armyStarts, type ArmyTrial } from '../game/warTrial'
import type { Hybrid } from '../game/diaspora'
import { canvas, oval, random, rect } from './art'
import { drawKin, kinSize } from './kinFigures'
import { say } from '../i18n'

const bands:Record<ArmyTrial,Hybrid[]>={
  teacher:['mercy','ironwing','skyaxe'],
  witness:['skyaxe','ironwing','skyaxe'],road:['warden','ironwolf','ironwolf'],skyaxe:['skyaxe','skyaxe','steam'],
  wolves:['ironwolf','thunder','ironwolf','thunder'],heirs:['garden','mercy','relic','warden'],
  forgewing:['bolt','ironwing','blink'],convergence:['skyaxe','steam','relic','ironwing','thunder','garden','glass']
}
const skies=[
  ['#672558','#ffbc65'],['#432850','#ffac74'],['#451449','#fd6533'],['#1a2266','#50def2'],
  ['#27204c','#85e6ad'],['#103368','#ef8eb9'],['#39317a','#ff9b43'],['#16315d','#58d9c6']
]
const illustrations=new Map<ArmyTrial,string>()
function panorama(trial:ArmyTrial){
  if(illustrations.has(trial))return illustrations.get(trial)!
  const i=armyStarts.indexOf(trial),g=canvas(384,100),r=random(i+21)
  const night='#171432',sky=g.createLinearGradient(0,0,0,63)
  sky.addColorStop(0,skies[i][0]);sky.addColorStop(1,skies[i][1])
  g.fillStyle=sky;g.fillRect(0,0,384,100)
  for(let n=0;n<62;n++)rect(g,'#fff6ce',r()*384,r()*47,1,1)
  const sun=60+i*44
  oval(g,'#ffe394',sun,39,28,28);oval(g,'#fffbd2',sun,39,24,24)
  for(let n=0;n<22;n++)rect(g,'#ffecd666',r()*384,12+r()*45,5+r()*59,1+r()*2)
  for(let x=0;x<384;x++){
    const y=48+9*Math.sin(x*.049)+4*Math.sin(x*.132)+r()*3
    rect(g,'#40265199',x,y,1,80)
  }
  for(let x=0;x<384;x+=8+Math.floor(r()*13)){
    const y=40+Math.floor(26*r()),tower=y<47
    rect(g,night,x,y,13,32)
    for(let n=0;n<8;n++)rect(g,night,x+n-1,y-n,15-2*n,1)
    if(tower){
      rect(g,night,x+6,y-21,1,17)
      rect(g,skies[i][1],x+7,y-20,13,4)
      rect(g,skies[i][1],x+17,y-21,8,2)
    }
    for(let n=0;n<3;n++)rect(g,'#ffc562',x+2+n*4,y+2+r()*5,2,3)
  }
  rect(g,night,0,66,384,34)
  for(let n=0;n<121;n++)rect(g,n%7?'#49355b':'#eb8350',r()*384,67+r()*33,2+r()*16,1)
  const row=bands[trial]
  for(const [index,unit] of row.entries()){
    const x=Math.round(384*(index+.5)/row.length),y=index%2?94:85
    oval(g,'#0d0924',x,y,24,4)
    g.save();g.translate(x,y)
    const scale=Math.min(1.3,86/kinSize[unit].h,row.length>5?.88:1.3)
    g.scale(scale,scale)
    drawKin(g,unit,13+index*13,{moving:true,attack:index%2===1,enemy:trial==='skyaxe',face:trial==='skyaxe'?Math.PI:0})
    g.restore()
  }
  const url=g.canvas.toDataURL()
  illustrations.set(trial,url)
  return url
}

export function armyLobby(trial:ArmyTrial){
  const names:Record<ArmyTrial,string>={
    teacher:say('Teacher','教师'),
    road:say('Caravan','商队'),witness:say('Witness','旁观者'),skyaxe:say('Skyaxes','飞斧'),wolves:say('Stormfang','雷牙'),
    heirs:say('Rowan','罗温'),forgewing:say('Forgewing','铸翼'),convergence:say('Convergence','万军合鸣')
  }
  const [title,tip]={
    teacher:[say('The Dragon Tamer at Redwake','赤帆营的驯龙师'),say('The watchtower held. Press F by Suri’s wagon to decide who learns Dragon Taming. Open Towns in Tab to commission another defense.','箭塔守住了城镇。在 Suri 的马车旁按 F 决定谁来学习驯龙术。按 Tab 打开城镇，委托建造另一座防御建筑。')],
    road:[say('The last wolf keepers','最后的驯狼人'),say('Press 9 to repair the wagon. Escort it east to the smiths and watch the first Ironwolf Knight ride out.','按 9 修复马车，护送驯狼人向东抵达铁匠铺，见证第一位铁狼骑士出征。')],
    witness:[say('The enemy learns to fly in steel','敌人的铁甲龙军'),say('Watch the engineer reach the stockade. Stay clear as the riders muster and follow their captain to the next town. Or take the wagon with 0.','观察工程师进入兽人营寨。保持距离，等龙骑兵集结后跟随队长出征。也可按 0 拦下马车。')],
    skyaxe:[say('The stockade has wings','长出翅膀的寨子'),say('Dodge the dragonriders’ burning axes, clear the square to the east and seize their workshop.','躲开龙骑士的燃烧飞斧，肃清东边寨中的守军，夺取他们的工坊。')],
    wolves:[say('Two breeds, one pack','双狼同袍'),say('Press 9 beside the storm wagon. Wait for a Stormfang to join your Ironwolves, then charge south together.','在唤雷者的车旁按 9。等雷牙狼骑加入铁狼骑士，一同向南冲锋。')],
    heirs:[say('A captain’s second life','队长再临'),say('Rowan has fallen. Protect the Grave Medic until the captain answers the bell, then rally with R.','罗温已战死。守住引魂医师，等队长循钟声归来，再按 R 吹响号角。')],
    forgewing:[say('Steel for Ember','龙披铁甲'),say('Bring Ember to the Sun Forge smiths. Line up a column of enemies and press R. Her railgun targets the biggest threat.','带烬翼靠近烈日工匠。将敌人引成一列，按 R 让电磁炮瞄准最强敌人。')],
    convergence:[say('One horn, twelve voices','一声号角，十二军团'),say('Face the Sun Forge. Sound R while the companies are together. Four different kinds can call down a joint strike. You have twelve.','面朝烈日熔炉，趁各军集结时按 R。四种兵种即可发动联合打击，这次有十二种。')]
  }[trial]
  const tabs=armyStarts.map(key=>`<button type="button" data-act="trial" data-trial="${key}" aria-pressed="${key===trial}">${names[key]}</button>`).join('')
  return `<div class="segments">${tabs}</div>
    <img class="dragon-scene" src="${panorama(trial)}" alt="">
    <div class="brief"><div><b>${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · Click attack · R war horn · P then A for workshops','WASD 移动 · 点击攻击 · R 号角 · P 后按 A 查看工坊')}</p>`
}
