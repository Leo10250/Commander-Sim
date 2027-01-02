import type { DeadRole } from '../game/afterlife'
import { dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from './insight'
import { townName } from './frontierText'
import { armyPlaces, crownProgress } from './crownChoices'
import { wound } from './enemyHealth'
import { fieldLabels, labelFits } from './fieldLabels'

const crownName=()=>say('Eternal Crown','永恒王冠')
const black=()=>say('Black Bell','丧钟')
const soulRank=(s:number)=>[
  crownName(),say('Whisperer','低语者'),say('Gravekeeper','守墓人'),say('Soulbinder','缚魂者'),
  say('Deathlord','死亡领主'),say('Immortal Sovereign','永生君王')
][s]
const options=(f:Frame)=>f.basin?.journey?.afterlife?.crown.path==='mercy'?
  say('F  Free the living','F  解放居民'):f.basin?.journey?.opening ?
  say('F  Bind the dead or free the living','F  收服亡者或解放居民') :
  say('2  Bind the dead    3  Free the living','2  收服亡者    3  解放居民')
const cast=(f:Frame)=>{
  const a=f.basin?.journey?.afterlife
  if(!f.basin?.journey?.opening)return say('2   Raise    3   Heal once','2   唤起    3   安息并治疗一次')
  if(a?.crown.path==='sealed')return say('F  Choose the Crown’s fate','F  决定王冠的归属')
  if(a?.crown.path==='mercy')return say('F  Release souls to heal once','F  安息并治疗一次')
  if(a?.ranks&&a.ranks.used>=a.ranks.limit)return armyPlaces(a)+say(' · Full · F to heal once',' · 已满，按 F 安息并治疗一次')
  return say('F  Raise or release nearby souls','F  唤起或安息附近亡魂')
}
const seconds=(n:number)=>Math.max(0,Math.ceil(n/60))+'s'

export function crownLine(f:Frame){
  const a=f.basin?.journey?.afterlife
  if(!a?.discovered)return
  const b=f.basin!,h=f.heroes[0],c=a.crown,near=(p:Vec)=>dist2(p,h)<466**2
  const local=b.creatures.filter(m=>m.undead && m.hp && near(m))
  const knight=local.find(m=>m.undead!.role==='knight' && m.undead!.memory?.name && !m.undead!.memory.side)
  const n=a.last
  const recall=c.path==='mercy'?say('Your vow forbids recalling the dead','安息之誓禁止召回亡者'):
    a.ranks&&a.ranks.used>=a.ranks.limit?say('Wait for a vacant army slot','兵额已满，有空位后可唤回'):
    b.journey?.opening && c.stage<3?say('Reach Soulbinder to recall your captain','升至缚魂者后可唤回队长'):
    b.journey?.opening && c.cooldown>f.tick?crownName()+'  '+seconds(c.cooldown-f.tick):
    say('R   Call your captain home','R   唤回你的队长')
  if(c.path==='sealed')return [crownName(),cast(f)]
  if(a.choice!==undefined)return [say('The bell is yours','丧钟已归你所有'),options(f)]
  if(knight)return [knight.undead!.memory!.name!+'  ·  '+say('Death knight','死亡骑士'),knight.undead!.broken?
    recall:say('Break the black standard first','先击碎黑旗，再吹响号角')]
  if(a.relic && near(a.relic))return [crownName(),say('Walk over the crown to claim it','靠近拾取王冠')]
  if(local.some(m=>m.undead?.shattered))return [say('The bones are knitting','龙骨重组中'),say('Q   Bash the summoner or break the ribs','Q   盾击召唤师，或击碎龙骨')]
  if(n && f.tick-n.at<186){
    const name=n.name??''
    switch(n.kind){
      case 'bite':return [say('The dead bit a soldier','士兵被咬伤'),say('Move to a healer or ward','靠近治疗师或进入结界')]
      case 'hear':return [name,recall]
      case 'soul':return [name,say('Your captain remembers','昔日队长重归麾下')]
      case 'spill':return [say('The hearse is broken','灵车已毁'),say('Burn or claim the remains','焚烧或收取遗骸')]
      case 'sever':return [say('The anchor is broken','命匣已碎'),say('P   Hunt the king’s last life','P   追猎仅剩一条命的空心王')]
      case 'ruin':return [say('The king is gone','空心王已陨落'),say('Clear the square and take the bell','清除守军，夺取丧钟')]
      case 'stolen':return [name,say('Your captain marches for the dead','昔日队长已为亡者而战')]
      case 'undying':return [say('Death returned you home','死而复生'),say('Sanctuary rests for 60s','圣所需要休息 60 秒')]
      case 'taken':return [black(),say('Retake the square to decide its fate','夺回广场，决定城镇的命运')]
      case 'giant':return [say('A giant rises','骸骨巨人崛起'),say('Break its arms to stop the hammer','打断双臂，阻止重击')]
      case 'freed':return [say('Sanctuary · Warders','圣所 · 守卫'),say('The bell now clears unnamed graves','丧钟将持续净化无名遗骸')]
      case 'bound':return [say('Bound · Grave knights','收服 · 亡魂骑士'),armyPlaces(a)]
      case 'unbound':return [say('No answering souls','没有回应的灵魂'),say('Veterans need rank III · Beasts IV','队长需要 III 阶 · 巨兽 IV 阶')]
      case 'moon':return [say('Blood moon','血月'),say('The black coaches ride faster','灵车加速，亡军出征')]
      case 'risen':return [say('The Hollow King returns','空心王重生'),say('Break his anchor at the bell','击破丧钟旁的命匣')]
      case 'awaken':case 'ascend':return [soulRank(c.stage),c.stage===5?say('Your sanctuary can defy death','死亡时将在圣所重生'):cast(f)]
    }
  }
  if(a.rebirth && a.anchorKnown)return [say('The king returns in ','空心王重生倒计时 ')+seconds(a.rebirth-f.tick),say('P   Track his anchor and destroy it','P   追踪并摧毁命匣')]
  const home=a.bells.find(t=>near(t) && t.state==='black')
  if(home && !home.id && a.anchor!==undefined)return [say('The Hollow King','空心王'),say('Break the anchor to end his reign','击碎命匣，阻止重生')]
  if(local.some(m=>m.undead!.role==='dragon'))return [say('Hollow Vesper','空骸维斯帕'),say('Get behind the sweeping breath','绕到龙息后方')]
  const cart=local.find(m=>m.undead!.role==='wagon')
  if(cart){
    const count=cart.undead!.cargo??0
    return [say('Black hearse','灵车')+' · '+count+'/'+(a.capacity??5),count?
      say('Break the cart to recover the fallen','击毁灵车，夺回阵亡者的遗骸'):say('Intercept it before the bell tolls','截住灵车，阻止亡者复生')]
  }
  const march=home?.lastMarch
  if(march&&f.tick-march.at<35*60){
    const target=b.frontier?.towns[march.to]
    return [say('The bell sent ','丧钟派出 ')+march.count+say(' troops',' 名亡军'),
      target&&visibility(f,0,target)?say('Marching on ','正向这里进军 · ')+townName(target):say('Clear the square to cut off reinforcements','清除广场守军，夺回丧钟，截断增援')]
  }
  const siege=a.bells.find(t=>near(t)&&t.state==='blight')
  if(siege)return [siege.town>=0?townName(b.frontier!.towns[siege.town]):black(),say('Hold the square · Stop the dead','守住广场，击退亡军')]
  if(home && !home.id && a.hunt)return [say('The last hunt','终猎'),say('P   Follow the king beyond the bell','P   追踪远征途中的空心王')]
  if(home)return [black(),say('Clear the square to claim the bell','清除守军，夺回丧钟')]
  if(c.stage && (local.length || c.whisper && near(c.whisper))){
    const progress=' · '+crownProgress(c)
    return [soulRank(c.stage)+progress,c.cooldown>f.tick?crownName()+'  '+seconds(c.cooldown-f.tick):cast(f)]
  }
}

export function unliving(f:Frame){
  const a=f.basin!.journey!.afterlife!,h=f.heroes[0],c=a.crown
  const nearest=a.bells.filter(t=>t.known && t.state==='black').sort((x,y)=>dist2(x,h)-dist2(y,h))[0]
  const sighted=f.basin!.creatures.filter(m=>m.hp && m.undead && visibility(f,0,m)===2)
  const king=sighted.find(m=>a.king===m.id)??a.hunt
  const target=a.relic??(a.anchorKnown && a.anchor!==undefined?a.bells[0]:king??nearest??sighted[0])
  const title=c.stage?crownName()+' · '+soulRank(c.stage)+' · '+crownProgress(c):say('Kingdoms of the Unliving','不死诸国')
  const mark=a.relic?crownName():target===a.bells[0]&&a.anchor!==undefined?say('Soul anchor','命匣'):
    target && target===king?say('Hollow King','空心王'):target && target===nearest?black():say('The Unliving','不死者')
  const key=f.basin!.journey!.opening?say('F at graves','遗骸旁按 F'):say('2 / 3 at graves','遗骸旁按 2 或 3')
  const next=c.stage===5?say('Hold a bell for rebirth every 60s.','守住丧钟可重生，冷却 60 秒。'):
    c.stage===4?say('Reach 20 souls and hold a bell for rebirth.','集齐 20 魂并守住丧钟即可重生。'):
    c.path==='mercy'?say('Stronger rites protect more allies.','升阶能守护更多友军。'):
    say('Higher ranks can raise stronger allies.','升阶后可唤起更强的亡者。')
  const story=c.path==='sealed'?say('Press F to transform your kingdom and army or renounce summoning. Esc leaves the Crown sealed.',
    '按 F 选择将王国与军队转为不死文明，或放弃召唤，让亡者安息。按 Esc 可暂时封存王冠。'):
    c.path==='mercy'?key+say(' · Release souls to heal once, gaining one soul per grave. You renounced summoning. ',
      '，安息并治疗一次，每具遗骸获得 1 魂。你已放弃召唤。')+next:
    c.stage?key+say(' · Raise allies or release souls to heal once. Each grave grants one soul. ',
      '，唤起亡者或安息并治疗一次，每具遗骸获得 1 魂。')+next+' '+armyPlaces(a):
    say('Follow a black hearse. Reclaim a Black Bell or take the Hollow King’s crown to decide the fate of the dead. Break his anchor to stop his return.',
      '跟随灵车，夺取丧钟或拾取空心王的永恒王冠，决定亡者的命运。摧毁命匣，阻止他重生。')
  const hint=c.path==='sealed'?cast(f):a.relic?say('Walk over the crown','走近拾取王冠'):a.choice!==undefined?options(f):a.anchorKnown && a.anchor!==undefined?
    say('Break the anchor','打碎命匣'):say('Hunt the Hollow King','追猎空心王')
  const occupied=f.basin!.frontier?.towns.filter(t=>t.blackBell).length??0
  const war=occupied?say('Last seen under black bells: '+occupied+'. Destroy loaded hearses and retake their squares to cut off reinforcements. ',
    '已探明亡灵占城 '+occupied+' 座。截杀载满遗骸的灵车，夺回丧钟，切断增援。'):''
  return {title,story:war+story,mark,hint,place:target,radius:89,status:c.stage?crownProgress(c):say('On the road','寻找灵车')}
}

const height:Record<DeadRole,number>={ghoul:20,revenant:29,knight:44,wagon:43,standard:52,anchor:56,caller:43,king:80,giant:107,dragon:105}
export function deadSigns(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number,
  label:(at:Vec,text:string,color:string,offset:number)=>void){
  const a=f.basin!.journey!.afterlife
  if(!a)return
  for(const m of [...f.basin!.creatures,...a.allies]){
    const d=m.undead
    if(!d || !m.hp || visibility(f,0,m)!==2)continue
    const p=screen(m),k=d.role,boss=k==='king'||k==='dragon'||k==='giant'
    const lift=(d.shattered?30:height[k])+4
    const w=boss?87:k==='ghoul'?20:k==='revenant'?26:46,x=Math.round(p.x-w/2),y=Math.round(p.y-lift*z)
    if(x<-95||x>innerWidth+80||y<-20||y>innerHeight+50)continue
    const fullBoss=!d.ally&&(boss||k==='anchor')
    const wounded=wound(m.hp,m.max)
    if(!fullBoss&&wounded===undefined&&d.ally&&!d.memory?.name&&!boss)continue
    const ink=d.ally?'#86fff1':k==='anchor'?'#dd99ff':'#ffab92'
    const used=fieldLabels(g),box={left:x-2,right:x+w+2,top:y-2,bottom:y+7}
    if(fullBoss||(wounded!==undefined&&(!used||labelFits(used,box)))){
      used?.push(box)
      g.fillStyle='#170f28';g.fillRect(x-2,y-2,w+4,boss?9:7)
      g.fillStyle=d.ally?'#37dbc0':k==='anchor'?'#b672fc':'#fc5666'
      g.fillRect(x,y,Math.max(1,Math.floor(w*(wounded??1))),boss?5:3)
    }
    if(z<.67)continue
    const title=k==='king'?say('Hollow King','空心王')+' '+['','I','II','III'][d.rank??1]:
      k==='giant'?say('Bone giant','骸骨巨人'):k==='dragon'?d.shattered?say('Rebuilding','重组中'):d.memory?.vesper?say('Hollow Vesper','空骸维斯帕'):say('Bone wyrm','骨龙'):
      k==='anchor'?say('Soul anchor','命匣'):k==='wagon'?say('Hearse','灵车')+' · '+(d.cargo??0)+'/'+(a.capacity??5):
      k==='standard'?say('Black standard','黑旗'):k==='knight'?d.memory?.name??say('Death knight','死亡骑士'):
      k==='caller'?say('Summoner','召唤师')+(!d.ally&&a.capacity?say(' · Guard ',' · 近卫 ')+
        f.basin!.creatures.filter(c=>c.hp&&c.undead?.escort===m.id&&dist2(c,m)<210**2&&visibility(f,0,c)===2).length:''):undefined
    if(title)label(m,title,ink,lift+7/z)
  }
  if(a.relic && visibility(f,0,a.relic)===2)label(a.relic,crownName(),'#ffe889',61)
  for(const t of a.bells){
    if(!t.known || visibility(f,0,t)!==2)continue
    if(t.state==='blight' && t.siege)label(t,say('Falling','沦陷')+' · '+Math.floor(t.siege*100/240)+'%','#ffb1a0',136)
    if(t.state==='black' && z>.72){
      const camp=f.basin!.frontier?.towns[t.town]?.culture==='orc'
      label(t,black()+' '+['','I','II','III'][t.level]+say(' · Bones ',' · 骨骸 ')+t.bones+(camp?'/3':'/5')+
        (t.reserve?say(' · Reserves ',' · 预备 ')+t.reserve:''),'#c4fff1',196)
    }
    if(a.choice===t.id)label(t,options(f),'#ffe086',125)
  }
}
