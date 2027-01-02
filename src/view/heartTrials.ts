import {heartStarts,type HeartTrial} from '../game/heart'
import {say} from '../i18n'
import {canvas,oval,random,rect,stamp} from './art'
import {arms} from './royalArms'

const scenes=new Map<HeartTrial,string>()
// An illuminated triptych of the valley. The founding standards differ
// in shape as well as colour so they carry through to the field at dusk.
function valley(mode:HeartTrial){
  const known=scenes.get(mode)
  if(known)return known
  const g=canvas(392,90),r=random(0x1f17)
  const ink='#181637',blue='#273466',gold='#ffbe60',sun='#fff8bd'
  const flame=mode==='ember'||mode==='skycall'||mode==='rival'
  const frost=mode==='wolf'||mode==='hunt'||mode==='exile'
  const [high,low,water,ridge,bank]=flame?['#472053','#ff974e','#b34648','#a2435b','#592247']:
    frost?['#171459','#6ce8ef','#296999','#5960aa','#2e3364']:
    ['#393165','#ffad88','#478898','#a56176','#46315c']
  const sky=g.createLinearGradient(0,0,0,53)
  sky.addColorStop(0,high);sky.addColorStop(1,low)
  g.fillStyle=sky;g.fillRect(0,0,392,90)
  for(let i=0;i<80;i++)rect(g,'#ffffefaa',r()*392,r()*37,i%4?1:2,1)
  for(const a of [34,27,22,19])oval(g,a>22?'#ffe09922':a>19?gold:sun,275,37,a,a)
  for(let i=0;i<63;i++)rect(g,'#ffddbb55',r()*392,20+r()*35,7+r()*33,1+r()*2)
  for(const i of [0,1])for(let x=0;x<392;x++){
    const y=(i?54:43)-Math.abs(Math.sin(x*.026+i))**3*17-8*Math.cos(x*.079+i)+r()*2
    rect(g,i?bank:ridge,x,y,1,66-y)
  }
  rect(g,water,0,61,392,29)
  for(let i=0;i<190;i++)rect(g,i%2?low+'88':bank+'77',r()*392,61+r()*30,r()*20,1)
  for(let i=0;i<27;i++)rect(g,sun,256+r()*27,61+r()*30,r()*16,1)
  for(let i=0;i<95;i++){
    const x=r()*392,y=58+Math.sin(.05*x)*3
    if(x<90||x>313)continue
    const h=r()*16
    rect(g,blue,x-2,y-h,6,h+6)
    for(let n=0;n<4;n++)rect(g,ink,x-3+n,y-h-n,8-n*2,2)
    rect(g,i%2?gold:sun,x,y-h+2,1,2)
  }
  for(let i=0;i<5;i++){
    const x=87+43*i
    rect(g,ink,x,45,13,20)
    for(let j=0;j<10;j++)rect(g,ink,x-2+j*.8,46-j,17-j*1.6,2)
    rect(g,ink,x+6,25,1,17);rect(g,gold,x+7,26,8,4)
    rect(g,gold,x+4,49,2,5)
  }
  for(let i=0;i<52;i++){
    const x=(i%2?r()*57:341+r()*54),y=60+r()*20,h=14+r()*45
    for(let k=0;k<h;k++)rect(g,ink,x-k*.22,y-h+k,k*.44+2,2)
    rect(g,ink,x-1,y-7,3,31)
  }
  for(let x=0;x<392;x++)rect(g,ink,x,83-22*(Math.abs(x-195)/195)**3-r()*4,1,34)
  let i=0
  for(const key of mode==='council'?['orcHunter','healer','pike'] as const:['wolfRider','healer','fireDrake'] as const){
    const [base,edge,motif]=arms[key]
    const x=[92,148,204][i++],y=x===148?6:15
    rect(g,ink,x-2,y+1,5,81)
    rect(g,gold,x,y,1,77)
    rect(g,ink,x-21,y+4,43,4)
    rect(g,sun,x-20,y+5,41,1)
    for(let k=-17;k<=17;k++){
      const l=51-Math.abs(k)*.74
      rect(g,ink,x+k,y+7,1,l+2)
      rect(g,edge,x+k,y+8,1,l-2)
      if(Math.abs(k)<16)rect(g,base,x+k,y+8,1,l-6)
    }
    g.save();g.translate(x-10,y+15);g.scale(3,3);stamp(g,[...motif],0,0,{'#':sun});g.restore()
    for(const dx of [-21,0,21])oval(g,sun,x+dx,y+(dx?5:1),2,2)
  }
  for(let i=0;i<6;i++){
    const x=249+r()*87,y=7+r()*24
    for(let k=-5;k<6;k++)rect(g,ink,x+k,y-Math.abs(k)*.6,1,2)
  }
  const uri=g.canvas.toDataURL()
  scenes.set(mode,uri)
  return uri
}
export function heartLobby(mode:HeartTrial){
  const scenes:Record<HeartTrial,[string,string]>={
    council:[say('Council','议会'),say('You freed Redwake and led families to Ashwick. Press F to compare two crowns. The same force attacks after either oath. Try your new horn with R.','你解放了赤帆营，把难民送到灰木村。按 F 比较两种立国传统。无论选择哪种，敌军都会来袭。按 R 试试新的号角。')],
    oaths:[say('First stand','初战'),say('Walk to a banner and press F. The dead attack as you take the crown. Sound R to call a pack, bloom or dragon strike.','走到旗帜旁按 F 登基。亡者来袭时按 R 呼唤狼群、繁花或龙焰。')],
    mira:[say('Mira','米拉'),say('Mira reached Ashwick with the refugees. Watch her learn medicine. A rider and a knight are holding the road under incoming fire.','米拉随难民来到灰木村，正学习制药。狼骑和骑士在箭雨下守卫道路。')],
    assembly:[say('Assembly','开国大典'),say('Walk to a banner and press F. Wolves on the left, healers in the middle, dragons on the right. Follow the sparks to your first district.','走到旗帜旁按 F 宣誓。左为群狼，中为医师，右为飞龙。跟随光芒找到第一个街区。')],
    wolf:[say('Wolves','狼骑'),say('Cut the bridge with F. Watch the pack split at the river and hunt the raiders from behind.','按 F 断桥。狼群在河边分兵，绕到劫匪身后。')],
    ember:[say('Ember','烬翼'),say('Press F before the wagon crosses. A dragon can lift an entire load of steel across the river.','趁马车还没过河按 F 断桥。飞龙可以将整车钢材吊到对岸。')],
    refuge:[say('Orchard','繁花'),say('Cut the bridge with F and watch the medic pitch a field hospital on the bank. Protect the stranded families.','按 F 断桥，医师会在河岸扎起野战医院。守护受困的家庭。')],
    lantern:[say('Lanterns','灯狼'),say('This garden has trained Lantern Wolves. Cut the bridge with F and follow the mounted medic to the wounded scout.','这里已有提灯狼骑。按 F 断桥，跟随骑乘医师去救对岸的斥候。')],
    pilgrim:[say('Pilgrim','行走圣所'),say('A living city has loaded medicine at the sanctuary. Walk west with A to lift fallen veterans to the deck. Return for supplies.','行走巨城从医馆装上了药剂。按 A 向西移动，将伤兵救上甲板。可返回医馆补给。')],
    pupil:[say('Pupil','出师'),say('Jun left her master at Westforge. Watch her wagon arrive, then protect the new Thunder Hall while it opens fire.','Jun 告别了西炉城的师父。守护她的马车，见证雷鸣工坊落成并迎击强敌。')],
    hunt:[say('Great Hunt','大狩猎'),say('Fight beside Fen’s pack. Bring the trophy home, then sound your horn with R to call the White Hunt.','与芬的狼群并肩作战。带回战利品，再按 R 吹响号角召唤白狼。')],
    skycall:[say('Wings','千翼'),say('Press R. Hold the line while the dragons fly in from three different roosts. Look for the orc siege rider.','按 R 吹响号角，坚守阵线，等待三处龙巢的援军。留意兽人攻城龙骑士。')],
    sanctuary:[say('Sanctuary','圣所'),say('Watch the last orc families reach the blossom towers. Their craft can live on in Ashwick.','最后一批兽人家庭抵达繁花塔，他们的手艺将在灰木村传承。')],
    exile:[say('Exile','流亡'),say('Follow Iris and her family to Ashwick. The secret of Winterglass left the forge with her.','跟随制箭师 Iris 一家前往灰木村。她从熔炉城带来了冰箭的秘密。')],
    rival:[say('Rival','敌国'),say('Attack the base of the rival tower. Leave the roost in ruins and its dragon loses its hunting ground.','袭击敌国龙塔底部。摧毁龙巢，让敌龙失去狩猎场。')]
  }
  const buttons=heartStarts.map(id=>`<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${mode===id}">${scenes[id][0]}</button>`).join('')
  const [title,tip]=scenes[mode]
  return `<div class="segments">${buttons}</div>
    <img class="dragon-scene" style="object-fit:cover;max-height:20vh" alt="" src="${valley(mode)}">
    <div class="brief"><div><b>${say('The Kingdom You Created','你缔造的王国')} · ${title}</b><p>${tip}</p></div></div>
    <p>${say('WASD move · F interact · R war horn · P journal','WASD 移动 · F 互动 · R 号角 · P 日志')}</p>`
}
