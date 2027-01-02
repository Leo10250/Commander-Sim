import { facingHammer,passAction,SITES,warningCovers,type PassAction,type PassBattle,type PassSite } from '../game/passBattle'
import { INFIRMARY, PASS_HEIGHT, PASS_WIDTH, RIVER } from '../game/passRegion'
import { objective,sites,cleared,siteName,peaceName,surveyPass } from './passRoute'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { passMarkerVisible } from './passActor'
import { roadNews, roadStatus } from './mountainRoadText'
import { townName } from './frontierText'
import type { Kind } from '../game/content'
import type { PassOrder } from '../game/mountainPass'
import { clamp,dist2,type Frame,type Order } from '../game/model'
import { say,zh,t } from '../i18n'
import type { Sound } from '../sound'
import { drawPass,drawGate,drawPassForge,passZoom,passMarks,parryReady } from './passArt'
import { cabin } from './passTerrain'
import { paintTradeStall } from './mountainTradeArt'
import { chapter,passCard,planName,raisedAtHome,reliefText } from './passCards'
import { below,canDescend, type WatchOrder } from '../game/foundry'
import { depthGoal,depthUse,drawDepth,floorLabels,foundryNotice,keeper,mapFloor,watchCamera,watchReport,watchTitle } from './foundryView'
import { envelope,homeAction } from './passMail'
import { heartCost, MILITIA } from '../game/passSiege'
import { TRAILS, trails, trailNearby, present, type Trail } from '../game/passExplore'
import { person, discovery, trailName, verb } from './passDiscover'
import { residentPortrait } from './passWildArt'
import './passScreen.css'
import { orderButtons } from './orderButtons'
import { PassMotion } from './passMotion'
import { paintOrder, skadiNotice, skadiStatus } from './skadiOrders'

const markers=new Map<string,HTMLCanvasElement>()
export function passMarker(forge:boolean,time:number,tradeOnly=false){
  const id=(forge&&tradeOnly?'post':Number(forge))+'/'+time
  let el=markers.get(id)
  if(!el){
    el=document.createElement('canvas')
    el.width=202
    el.height=200
    const g=el.getContext('2d')!
    g.translate(101,174)
    if(forge&&tradeOnly){
      g.scale(2,2)
      cabin(g,-8,-8,time,true,'#397ca2')
      g.translate(12,2)
      paintTradeStall(g)
    }else if(forge)drawPassForge(g,time)
    else drawGate(g,time)
    markers.set(id,el)
  }
  return el
}
const actionText=(key:PassAction|'tova')=>({
  outpost:say('Light beacon · Heal survivors','点燃烽火 · 治疗幸存者'),
  ruins:say('Take ice ward · −30% missile damage','取得冰盾 · 远程伤害降低30%'),
  bridge:say('Raise our banner · Secure the crossing','升起旗帜 · 控制大桥'),
  pen:say('Open the cages · Free the smiths','打开牢笼 · 解救铁匠'),
  village:say('Liberate Frosthaven','解放霜港村'),
  tova:say('Talk to Tova · Village defense','与托瓦交谈 · 村庄防御'),
  mine:say('Secure Ember Mine','夺取余烬矿场'),
  ridge:say('Capture Signal Ridge','夺取烽火岭'),
  line:say('Sound the horn · Begin siege','吹响号角 · 开始攻城'),
  boss:say('Awaken the Forgemaster','唤醒铸造大师')
})[key]
const orderName=(o:Order)=>o==='follow'?say('Follow','跟随'):o==='hold'?say('Hold','坚守'):say('Charge','冲锋')
function goal(p:PassBattle,site:PassSite){
  if(p.boss.active)return say('Break the armor','击破装甲')
  if(p.sally&&!p.sally.won)return say('Defend Frosthaven · ','保卫霜港村 · ')+p.foes.filter(q=>q.hp&&q.sortie).length
  if(p.explore?.track)return trailName(p.explore.track)
  if(p.peace)return p.peace.phase==='waiting'?say('A New Frontier','新的边疆'):
    p.peace.deliveries?say('Deliveries · ','已送达 · ')+p.peace.deliveries:say('First shipment','首次送货')
  if(p.explore&&!p.explore.guided&&!p.explore.road&&site==='outpost'&&!p.explore.seen.outpost)return say('Find Frosthaven','寻找霜港村')
  if(p.siege&&p.village){
    if(site==='village')return say('Gather the siege council','召开攻城议会')
    if(site==='gate'){
      if(p.siege.fallen)return say('Breach the gate','攻破大门')
      const n=p.foes.filter(u=>u.hp&&u.site==='gate'&&!u.marshal).length
      return say('Defeat Skadi','击败斯卡蒂')+(n?say(' · '+n+' guards',' · 守军 '+n):'')
    }
    if(site==='line')return say('Muster your army','集结大军')
    if(site==='mine'||site==='ridge'){
      const left=p.foes.filter(q=>q.hp&&q.site===site).length
      return siteName(site)+(left?say(' · '+left+' guards',' · 守军 '+left):say(' · Claim',' · 占领'))
    }
  }
  if(p.support?.phase==='march'&&dist2(p.hero,SITES.village)<490**2)return say('Relief on the road · ','援军在途 · ')+p.support.eta+'s'
  if(site==='boss')return say('Enter the fortress','进入堡垒')
  if(site==='west'||site==='east')return say('Break the towers · ','摧毁双塔 · ')+p.towers.filter(q=>!q.hp).length+'/2'
  if(site==='ford')return say('Cross the ice','越过冰面')
  const count=p.foes.filter(q=>q.hp&&q.site===site).length
  if(site==='bridge'&&p.ballista.hp)return say('Destroy the ballista','摧毁弩炮')
  if(count)return siteName(site)+' · '+count
  if(site==='village'&&!p.pen)return say('Free the prisoners','解救囚犯')
  return site==='outpost'?say('Approach the beacon','靠近烽火'):site==='bridge'?say('Claim the bridge','夺取大桥'):
    site==='pen'?say('Unlock the cages','打开牢笼'):site==='ruins'?say('Search the ruins','搜索遗迹'):say('Raise the village flag','升起村旗')
}
function hint(p:PassBattle,k:PassSite){
  if(p.boss.active)return say('K · Guard just before impact','K · 在命中前格挡')
  if(p.sally&&!p.sally.won)return say('Protect the square · Hold archers by the clinic','守住广场 · 让弓手驻守医馆')
  const e=p.explore
  if(e?.road)return p.bridge?say('Light the beacon to call for supplies.','点燃烽火，请求补给。'):say('Secure the bridge so the wagon can cross.','夺下大桥，让补给车过河。')
  if(e?.track)return say('Following a trail · M for field notes','追踪线索中 · M 查看探索笔记')
  if(p.peace)return roadStatus(p.peace)
  if(e&&!e.guided&&k==='outpost'&&!e.seen.outpost)return e.hints.ferry?
    say('Follow the lanterns east or take the beacon road · M','沿灯笼向东，或走烽火大道 · M'):
    say('Beacon road northeast · M to plan a route','烽火大道向东北 · 按 M 规划路线')
  const s=p.siege
  if(s&&p.village){
    if(k==='village')return say('F · Meet Tova in the square or talk to the villagers.','F · 去广场见托瓦，或与村民交谈。')
    if(k==='line')return say('F at the gold standard starts the battle. M to prepare more.','在集结旗旁按 F 开战。按 M 继续备战。')
    if(k==='mine'||k==='ridge')return say('Clear the guards, then press F for ','消灭守军，按 F 获得')+(s.built?
      (k==='mine'?say('armor','护甲'):say('tower control','敌塔控制权')):k==='mine'?say('the Ember ram','余烬攻城锤'):say('the Skyfire mortar','天火臼炮'))
    if(k==='gate')return s.fallen?say('Aim J at the gate. Forgeheart shatters the ice.','朝城门按 J，熔炉之心可以击碎坚冰。'):
      s.breach?say('Gate down! Defeat Skadi to break the ward.','城门已破！击败斯卡蒂，解除封印。'):
      s.ember?say('Firestorm ready · Break the gate and defeat Skadi.','火焰风暴就绪 · 攻破城门并击败斯卡蒂。'):
      say('Skadi’s fall awakens Forgeheart. Break the gate to enter.','击败斯卡蒂可唤醒熔炉之心。还需攻破城门才能进入要塞。')
  }
  if(p.support?.phase==='march'&&dist2(p.hero,SITES.village)<490**2)return say('Look west for the wagon or ride ahead to the towers.','援军将从西边赶来。也可先行攻塔。')
  if(k==='outpost')return say('Defeat the sentries and light the beacon','击败守军，点燃烽火')
  if(k==='ford')return say('Reach the far bank, then turn south','过河后向南包抄')
  if(k==='ruins')return say('The ward shields your army from arrows','冰盾可保护部队免受部分箭伤')
  if(k==='bridge')return !p.ballista.hp?say('Clear the east bank and raise your banner','肃清东岸，升起旗帜'):
    p.hero.x>RIVER.x+RIVER.half?say('Hit its exposed back for triple damage','从后方攻击，造成三倍伤害'):
    say('Frontal assault or M for a northern flank','正面进攻或按 M 从北侧包抄')
  if(k==='pen')return say('Free the smiths southwest of Frosthaven','解救霜港村西南方的铁匠')
  if(k==='village')return p.outpost&&p.bridge?say('Clear the square to open the relief road','夺回广场，开通补给线'):say('Clear the square and raise your banner','夺回广场并升起旗帜')
  if(k==='boss')return say('F · Awaken the guardian inside','进入堡垒按 F 唤醒守护者')
  if(p.village&&dist2(p.hero,SITES.village)<490**2)return p.sally?.won?
    say('Village defended · Tower fire halved','村庄已守住 · 敌塔射速减半'):
    say('Rest by the green cross · F to speak to Tova','绿十字旁可疗伤 · 按 F 与托瓦交谈')
  return p.village?say('Smiths · +35% damage · Towers restore HP','铁匠 · 伤害 +35% · 摧毁塔可回血'):say('Free Frosthaven to open a supply road','解放霜港村，开通补给线')
}
function combatNote(p:PassBattle){
  const w=p.warnings.find(q=>q.kind==='sweep'||q.kind==='slam')??p.warnings.find(q=>q.kind!=='tower')
  if(p.boss.open)return say('Core exposed! Strike now · ','核心暴露！立即攻击 · ')+Math.ceil(p.boss.open/60)+'s'
  if(w?.source==='gate')return say('Skadi’s volley · Dodge or guard','斯卡蒂齐射 · 闪避或格挡')
  if(w?.kind==='ballista')return say('Ballista! Dodge off the red marks','弩炮来袭！闪避红圈')
  if(w&&w.kind!=='volley'){
    const left=(w.impact-p.tick)/60
    if(!warningCovers(w,p.hero))return p.foundry?say('Core pulse · Stay clear','核心脉冲 · 保持距离'):say('Hammer strike · Stay clear','巨锤将落 · 保持距离')
    if(!facingHammer(p))return p.foundry?say('Face the Warden · K to guard','面向守卫 · 按 K 格挡'):say('Face the hammer · K to guard','面向巨锤 · 按 K 格挡')
    return parryReady(w,p.tick)?say('K  ·  Guard now!','K  ·  立即格挡！'):
      (p.foundry?say('Core pulse · Tap K on impact · ','核心脉冲 · 命中前按 K · '):say('Hammer · Tap K on impact · ','巨锤 · 命中前按 K · '))+left.toFixed(1)+'s'
  }
  if(w?.source==='vent')return say('Steam vent · Dodge with Space','蒸汽喷口 · 按空格闪避')
  if(p.warnings.length)return say('Space · Dodge the red circles','空格 · 闪避红圈')
  if(p.boss.active&&p.foundry)return p.foundry.chain?say('Armor broken · Strike from any side','护甲已碎 · 从任意方向攻击'):
    say('Parry the pulse or strike from behind','格挡脉冲或从背后攻击')
  if(p.boss.active)return say('Parry the hammer or strike from behind','格挡巨锤或从背后攻击')
  return ''
}
function nearbyAction(p:PassBattle){
  if(p.foundry)return
  if(p.peace)return dist2(p.hero,SITES.village)<=215**2?'market':trailNearby(p)?'meet':undefined
  if(canDescend(p))return 'descent'
  if(trailNearby(p))return 'meet'
  return passAction(p)??(p.village&&!p.siege?.plan&&(!p.sally||p.sally.won)&&!p.boss.active&&p.siege?.started===undefined&&dist2(p.hero,SITES.village)<350**2?'tova':undefined)
}
function label(g:CanvasRenderingContext2D,x:number,y:number,line:string,ink:string){
  g.font='600 15px system-ui, sans-serif'
  g.textAlign='center'
  const w=Math.ceil(g.measureText(line).width/2)+9
  g.fillStyle='#08172bea'
  g.beginPath()
  g.roundRect(x-w,y-18,w*2,25,8)
  g.fill()
  g.fillStyle=ink
  g.fillText(line,x,y)
}
function guidance(g:CanvasRenderingContext2D,f:Frame,p:PassBattle,site:PassSite,width:number,height:number,z:number,north:boolean,offset:number){
  const w=Math.min(184,width*.183)
  const map={x:Math.round(width-w-20),y:Math.round(height-w*PASS_HEIGHT/PASS_WIDTH-54)}
  const e=p.explore
  const target=e?.track??site
  const show=!e||e.guided||e.track||e.road||p.siege?.started!==undefined||p.sally&&!p.sally.won
  if(e)for(const k of trails){
    if(!present(p,k)||!e.seen[k])continue
    const v=TRAILS[k],who=person(k)
    const lift=k==='chapel'?220:who?78:105
    const x=Math.round(width/2+(v.x-p.hero.x)*z)
    const y=Math.round(height/2+(v.y-p.hero.y-lift)*z+offset)
    if(x<80||x>width-90||y<113||y>height-143||y>height-220&&Math.abs(x-width/2)<245)continue
    const name=who?trailName(who):trailName(k)
    label(g,x,y<163&&x<380?y+102:y,name,e.used[k]?'#87e9cd':'#ffe299')
  }
  for(const k of sites){
    const mine=k==='mine'&&p.siege?.mine&&!p.siege.ember&&p.siege.started===undefined
    if(k==='boss'&&p.boss.active||cleared(p,k)&&k!=='village'&&!mine)continue
    if(e&&!e.seen[k]&&k!==target)continue
    if(e?.track&&k===site&&!e.seen[k])continue
    const skadi=k==='gate'&&p.siege?.started&&!p.siege.fallen?p.foes.find(f=>f.marshal&&f.hp):undefined
    const q=skadi??(k==='ford'&&site==='ford'&&p.hero.x>RIVER.x-225?{x:RIVER.x+270,y:RIVER.ford}:SITES[k])
    const dx=(q.x-p.hero.x)*z,dy=(q.y-p.hero.y)*z+offset
    const lift=k==='boss'||k==='gate'?202:k==='west'||k==='east'?213:k==='bridge'?102:k==='ford'?88:171
    const x=Math.round(width/2+dx),y=Math.round(height/2+dy-lift*z)
    const ink=k==='village'||k==='ford'?'#8efbe6':'#ffe29a'
    const name=p.peace?peaceName(k):mine?say('Foundry stairs','地下熔炉入口'):skadi?say('Skadi','斯卡蒂'):siteName(k)
    if(skadi&&Math.abs(dx)<width*.46&&Math.abs(dy)<height*.42)continue
    if(x>100&&x<width-100&&y>115&&y<height-145){
      if(!p.peace)label(g,x,y,k==='village'&&p.village?say('Frosthaven · Liberated','霜港村 · 已解放'):name,ink)
    }
    else if(show&&k===target&&Math.hypot(dx,dy)>190)arrow(dx,dy,name,ink)
  }
  if(e?.track){
    const v=TRAILS[e.track],dx=(v.x-p.hero.x)*z,dy=(v.y-p.hero.y)*z+offset
    if(Math.abs(dx)>width*.5-92||Math.abs(dy)>height*.5-139)arrow(dx,dy,trailName(e.track),'#ffe29a')
  }
  const train=p.siege?.command?.train
  if(train?.phase==='moving'&&!p.siege?.fallen&&!e?.track&&(!p.sally||p.sally.won)){
    const dx=(train.x-p.hero.x)*z,dy=(train.y-p.hero.y)*z+offset
    if(Math.abs(dx)>width*.5-65||Math.abs(dy)>height*.5-115){
      const q=SITES[site]
      if(!show||Math.cos(Math.atan2(dy,dx)-Math.atan2(q.y-p.hero.y,q.x-p.hero.x))<.89)
        arrow(dx,dy,say('Arrow wagon','箭车'),'#ff9282')
    }
  }
  function arrow(dx:number,dy:number,name:string,ink:string){
      const r=Math.min(Math.max(width*.24,width*.5-146)/Math.abs(dx),Math.max(height*.19,height*.5-(dy>0?193:142))/Math.abs(dy),.94)
      const a=Math.round(width/2+r*dx)
      const b=Math.min(Math.round(height/2+r*dy),a+20>map.x?map.y-23:Infinity)
      g.save()
      g.translate(a,b)
      g.rotate(Math.atan2(dy,dx))
      g.beginPath()
      g.moveTo(16,0)
      g.lineTo(-7,-11)
      g.lineTo(-2,0)
      g.lineTo(-7,11)
      g.closePath()
      g.fillStyle=ink
      g.strokeStyle='#132743'
      g.lineWidth=5
      g.stroke()
      g.fill()
      g.restore()
      const text=name+' · '+Math.ceil(Math.hypot(dx,dy-offset)/z/10)
      g.font='800 15px Barlow, sans-serif'
      const half=Math.ceil(g.measureText(text).width/2)+12
      const x=clamp(a,half,width-half)
      label(g,x,x+half>=map.x&&b+45>=map.y?b-20:b+33,text,ink)
  }
  surveyPass(g,f,p,north,map,w)
  if(p.village&&!e){
    const x=Math.round(width/2+(INFIRMARY.x-p.hero.x)*z),y=Math.round(height/2+(INFIRMARY.y-p.hero.y-112)*z+offset)
    if(x>60&&x<width-70&&y>112&&y<height-140)label(g,x,y,say('Clinic','医馆'),'#97fbd1')
  }
}

function milestone(p:PassBattle,f:Frame){
  const recent=(tick?:number,seconds=5)=>tick!==undefined&&p.tick-tick<60*seconds
  const s=p.siege
  const lead=discovery(p)
  if(lead&&(p.explore?.notice?.key==='saved'||p.explore?.notice?.key==='snare'))return lead
  if(s){
    if(recent(s.fallen,6))return s.ember?say('Skadi defeated · Firestorm ready · Army healed 35%','击败斯卡蒂 · 火焰风暴就绪 · 全军恢复35%'):say('Forgeheart awakened · J unleashes a firestorm · Army healed 35%','熔炉之心觉醒 · 按 J 释放火焰风暴 · 全军恢复35%')
    if(recent(s.breach))return say('The gate has fallen!','城门已破！')
    if(recent(s.flank,3)&&!p.explore?.snared)return say('Wolf riders in the rear!','狼骑兵正在包抄！')
    if(recent(s.started,4))return s.command?.valleyLosses?
      say('Siege · '+s.command.valleyLosses+' fewer guards · 3 Charge','攻城 · 守军已减员 '+s.command.valleyLosses+' 人 · 3 冲锋'):
      say('The siege begins · 3 Charge','攻城开始 · 3 冲锋')
    if(recent(s.prepared,6))return (s.built==='ram'?say('Ember ram','余烬攻城锤'):say('Skyfire mortar','天火臼炮'))+
      (s.ridge&&s.mine?say(' · Both sites secured',' · 已夺取两处据点'):s.mine?say(' · Armor reinforced',' · 护甲已加固'):say(' · Towers silenced',' · 敌塔已被压制'))+
      (s.ridge&&s.mine?'':say(' · Forgeheart II',' · 熔炉之心 II'))
    if(recent(s.oath,5))return say('Forgeheart kindled · '+MILITIA+' militia joined','熔炉之心点燃 · '+MILITIA+' 名民兵加入')
  }
  if(lead)return lead
  if(p.explore&&recent(p.ruinsAt,7)&&!p.explore.seen.chapel)return say('Ice ward claimed · Chimes echo to the northeast · M','获得冰盾 · 东北方传来钟声 · M')
  const c=p.support
  if(c&&recent(c.usedAt,3))return say('Medicine · Restored ','药品 · 恢复 ')+c.treated+say(' HP across the army',' 点全军生命值')
  if(c&&recent(c.arrived,7)){
    const source=townName(f.basin!.frontier!.towns[c.town])
    const same=c.crew.length&&c.crew.every(u=>u.kind===c.crew[0].kind)
    return say('Reinforcements from ','来自')+source+say(' · ','的援军 · ')+(same?t(c.crew[0].kind):say('Troops','士兵'))+' ×'+c.crew.length
  }
  if(recent(p.sally?.won,7))return say('Frosthaven held · The towers fire half as often','霜港村守住了 · 敌塔射击频率减半')
  if(p.sally&&!p.sally.won&&recent(p.sally.at)&&!s?.command)return say('Raiders on both roads! Hold the village square.','敌军两路来袭！守住村庄广场。')
  if(recent(p.rescuedAt,7))return p.explore?.used.refuge?say('Frosthaven is free · Edda has returned home','霜港村已解放 · 艾达回家了'):say('Frosthaven is free  ·  Forge and clinic open','霜港村已解放 · 锻炉和医馆开放')
  if(recent(p.freedAt))return say('Smiths freed · Riders from the village!','铁匠获救 · 村中骑兵来袭！')
  if(recent(p.crossedAt))return say('Bridge secured · The prison camp lies east','夺下大桥 · 东边有座囚营')
  if(recent(p.ruinsAt))return say('Ice ward · Your army takes 30% less missile damage','冰盾 · 全军受到的远程伤害降低30%')
  if(recent(p.litAt,7))return say('Scouts found a second crossing · M to plan','斥候发现另一处渡口 · 按 M 规划路线')
  return ''
}

function forgeState(p:PassBattle){
  const s=p.siege
  if(!s?.heart)return ''
  const e=s.engine
  const built=e?.kind==='ram'?say('Ember ram','余烬攻城锤'):say('Skyfire mortar','天火臼炮')
  const ember=s.charged?(s.heart===3?say('J · Unleash firestorm','J · 释放火焰风暴'):say('J · Release shockwave','J · 释放冲击波')):
    s.embers>=heartCost(s)?say('Recharging…','充能中…'):
    say('K · Parry or ','K · 完美格挡或')+(s.heart===3?say('strike','攻击'):say('defeat foes','歼敌'))+' '+s.embers+'/'+heartCost(s)
  return '<div class="pass-heart '+(s.charged?'ready':'')+'"><strong>'+say('Forgeheart','熔炉之心')+
    ' '+['','I','II','III'][s.heart]+'<span>'+'◆'.repeat(s.heart)+'◇'.repeat(3-s.heart)+'</span></strong><small>'+ember+'</small>'+
    (e&&!s.breach?'<small>'+built+' · '+(e.hp?Math.ceil(e.hp/e.max*100)+'%':say('Destroyed','已损毁'))+'</small>':'')+'</div>'
}

export class PassScreen {
  private motion=new PassMotion()
  private map=document.createElement('canvas')
  private hud=document.createElement('div')
  private card=document.createElement('div')
  private signature=''
  private chartTick=-1
  private last?:PassBattle
  private selected?:Kind
  private choosing=false
  private north=false
  private soundAt=0
  private offset=0
  private viewed=-1
  aim(x:number,y:number){
    return Math.atan2(y-innerHeight/2-this.offset,x-innerWidth/2)
  }
  constructor(private root:HTMLElement,private notify:(q:PassOrder)=>void,
    private act:(order?:Order)=>void,private sound:Sound){
    root.append(this.map,this.hud,this.card)
    this.hud.className='pass-hud'
    this.card.className='pass-card'
    root.onclick=e=>{
      const el=(e.target as HTMLElement).closest('button')
      if(!el)return
      el.blur()
      if(el.dataset.tactic)this.command(el.dataset.tactic as Order)
      else if(el.dataset.pass==='use')this.use()
      else if(el.dataset.pass==='types')this.choosing=!this.choosing
      else if(el.dataset.kind!==undefined){
        this.selected=el.dataset.kind as Kind||undefined
        this.choosing=false
      }
      else if(el.dataset.pass)this.execute(el.dataset.pass)
    }
  }
  private command(order:Order){
    this.choosing=false
    this.notify({order,kind:this.selected})
  }
  private use(){
    const action=this.last&&nearbyAction(this.last)
    if(action==='tova'||action==='meet'||action==='descent'||action==='market')this.execute(action)
    else this.act()
  }
  private execute(id:string){
    this.choosing=false
    this.sound.click()
    if(id.startsWith('protect/')){
      for(const button of this.card.querySelectorAll<HTMLButtonElement>('[data-pass^="protect/"]'))
        button.setAttribute('aria-pressed',String(button.dataset.pass===id))
      this.card.querySelector('.escort-unavailable')?.remove()
      for(const button of this.card.querySelectorAll<HTMLButtonElement>('.pass-options button'))button.disabled=false
      return
    }
    if(id==='runa'||id==='ivar'||id==='trade'){
      const choice=this.card.querySelector<HTMLButtonElement>('.convoy-choice [aria-pressed=true]')?.dataset.pass
      if(choice){
        const [,slot,serial]=choice.split('/')
        this.notify({shipment:id,protection:slot==='none'||slot==='ride'?slot:{slot:+slot,serial:+serial}})
        return
      }
    }
    if(id.startsWith('order/')){
      const [,order,kind]=id.split('/')
      this.selected=kind as Kind||undefined
      this.command(order as Order)
      return
    }
    this.notify(id.startsWith('captain/')?{captain:Number(id.slice(8))}:
      id.startsWith('watch/')?{watch:id.slice(6) as WatchOrder}:
      id.startsWith('forge/')?{forge:Number(id.slice(6))}:
      id.startsWith('track/')?{track:id.slice(6) as Trail}:
      id.startsWith('letter/')?{letter:Number(id.slice(7))}:id as PassOrder)
  }
  key(key:string,repeat=false){
    if(!this.card.hidden){
      if((key==='Tab'||key==='Escape'||key==='KeyM'&&!this.card.querySelector('[data-pass="route"]')||key==='KeyL'&&this.card.querySelector('.pass-notes'))&&this.card.querySelector('[data-pass="resume"]')){
        if(!repeat)this.execute('resume')
        return true
      }
      const match=key==='Escape'?'Esc':key.replace(/^(Digit|Numpad|Key)/,'')
      const pick=Array.from(this.card.querySelectorAll('button')).find(e=>e.querySelector('kbd')?.textContent===match)
      if(pick&&!pick.disabled&&!repeat)this.execute(pick.dataset.pass!)
      if(key==='Escape'&&!pick)return false
      return key!=='Enter'&&key!=='Tab'
    }
    if(key==='Escape'&&this.choosing){this.choosing=false;return true}
    if(key==='Escape')return false
    if(key==='Tab'&&!repeat)this.execute('command')
    if(key==='KeyL'&&!repeat)this.execute('news')
    if(key==='KeyM'&&!repeat)this.execute('route')
    if(key==='KeyH'&&!repeat)this.execute('medicine')
    if(key==='KeyF'&&!repeat)this.use()
    if(key==='KeyC'&&!repeat&&this.last){
      const kinds=[...new Set(this.last.troops.filter(u=>u.hp).map(u=>u.kind))]
      this.selected=this.selected?kinds[kinds.indexOf(this.selected)+1]:kinds[0]
    }
    if(key==='Digit0'||key==='Numpad0'){this.selected=undefined;this.choosing=false}
    if(/^(Digit|Numpad)[123]$/.test(key)&&!repeat)this.command((['follow','hold','charge'] as const)[Number(key.at(-1))-1])
    return !/^(Key[WASDJKQERO]|Arrow(Up|Down|Left|Right)|Space|Equal|Minus)$/.test(key)
  }
  reset(){
    this.motion.reset()
    this.offset=0
    this.root.hidden=true
    this.root.classList.remove('crossed')
    this.hud.replaceChildren()
    this.card.replaceChildren()
    this.signature=''
    this.last=undefined
    this.selected=undefined
    this.choosing=false
    this.map.hidden=this.card.hidden=this.hud.hidden=true
  }
  update(f:Frame,auto=false){
    const s=f.basin?.journey?.pass,r=s&&below(s),p=r??s?.expedition
    if(!s||!s.panel&&!p){
      if(!this.root.hidden)this.reset()
      return
    }
    this.root.hidden=false
    this.root.classList.toggle('crossed',!!p)
    this.map.hidden=!p
    this.hud.hidden=!p||!!s.panel||!!p.outcome
    const card=!!s.panel||!!p?.outcome
    this.north=!!s.north
    this.card.hidden=!card
    const j=f.basin!.journey!,road=s.road
    const change=f.partner&&card?[j.realms?.mode,s.tradeOnly,s.forge?.town,
      s.panel==='home'&&s.log?.after.map(q=>{
        const t=f.basin!.frontier!.towns[q.town]
        return [q.town,j.pledged.includes(q.town),t.owner,!!t.orcs]
      }),
      s.panel==='market'&&[road?.phase,road?.guest,road?.reserved,road?.stopped,j.convoyOfficers?.map(o=>[o.slot,o.serial,o.count])],
      s.panel==='prepare'&&[road?.phase,road?.guest,raisedAtHome(f),s.lineup?.map(u=>u.slot),s.before?.map(q=>!!f.basin!.frontier!.towns[q.town].danger)],
      s.panel==='route'&&[p?.siege?.built,p?.siege?.plan,p?.village,p?.outpost,p?.bridge,p?.companion?.rival],
      s.panel==='news'&&[s.delay,s.letters?.length,p?.support?.phase]]:''
    const panel=[f.round,zh,s.panel,s.reading,p?.outcome,!!r].join('/')+'|'
    const signature=panel+change
    if(signature!==this.signature){
      const same=this.signature.startsWith(panel)
      const previous=same&&this.card.querySelector('section')
      const escort=previous&&previous.querySelector<HTMLButtonElement>('.convoy-choice [aria-pressed=true]')?.dataset.pass
      const reconfirm=previous&&previous.querySelector('.escort-unavailable')
      const scroll=previous&&previous.scrollTop
      this.signature=signature
      this.card.innerHTML=card?passCard(f,s):''
      this.viewed=-1
      this.chartTick=f.tick
      const choices=this.card.querySelector('.convoy-choice')
      if(choices&&(escort||reconfirm)){
        const buttons=Array.from(choices.querySelectorAll<HTMLButtonElement>('button'))
        const available=buttons.some(b=>b.dataset.pass===escort)
        for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.pass===escort))
        if(!available){
          choices.insertAdjacentHTML('afterend','<p role="alert" class="escort-unavailable">'+
            say('That officer is no longer available. Choose an escort again.','这位军官已无法出发，请重新选择护航方式。')+'</p>')
          for(const button of this.card.querySelectorAll<HTMLButtonElement>('.pass-options button'))button.disabled=true
        }
      }
      if(scroll)this.card.querySelector('section')!.scrollTop=scroll
      const floor=this.card.querySelector<HTMLCanvasElement>('.floor-map')
      if(floor&&r)mapFloor(floor.getContext('2d')!,f,r,floor.width)
      const chart=this.card.querySelector<HTMLCanvasElement>('canvas.trail-map')
      if(chart&&p)surveyPass(chart.getContext('2d')!,f,p,this.north,{x:0,y:0},chart.width,true)
      const portrait=this.card.querySelector<HTMLCanvasElement>('canvas.trail-portrait')
      if(portrait){
        const g=portrait.getContext('2d')!
        g.translate(48,86)
        g.scale(3,3)
        residentPortrait(g,portrait.dataset.resident as 'edda'|'sella'|'orrin')
      }
      this.hud.innerHTML=''
    }else if(f.partner&&p&&s.panel==='route'&&f.tick-this.chartTick>=8){
      this.chartTick=f.tick
      const floor=this.card.querySelector<HTMLCanvasElement>('.floor-map')
      if(floor&&r){
        const g=floor.getContext('2d')!
        g.clearRect(0,0,floor.width,floor.height)
        mapFloor(g,f,r,floor.width)
      }
      const chart=this.card.querySelector<HTMLCanvasElement>('canvas.trail-map')
      if(chart)surveyPass(chart.getContext('2d')!,f,p,this.north,{x:0,y:0},chart.width,true)
    }
    if(!p){this.last=undefined;return}
    if(!!this.last?.foundry!==!!r){this.last=undefined;this.selected=undefined;this.choosing=false;this.sound.bell()}
    const last=this.last
    this.last=p
    if(!last||last.tick>p.tick)this.soundAt=0
    else if(p.siege?.breach&&!last.siege?.breach||p.siege?.started&&!last.siege?.started||
      p.siege?.command?.reports.at(-1)?.at!==last.siege?.command?.reports.at(-1)?.at)this.sound.thunder()
    else if(p.peace?.event?.at!==last.peace?.event?.at||p.explore?.notice?.at!==last.explore?.notice?.at||p.siege?.heart!==last.siege?.heart||s.letters?.some(l=>l.at>f.tick-(p.tick-last.tick)/2)||!last.outcome&&p.outcome==='won'||!last.outpost&&p.outpost||!last.village&&p.village||
      !last.bridge&&p.bridge||!last.pen&&p.pen||!last.ruins&&p.ruins||
      !last.support?.arrived&&p.support?.arrived||!last.sally?.won&&p.sally?.won)this.sound.bell()
    else if(p.effects.some(e=>e.at>last.tick&&e.kind==='blast')&&p.tick>this.soundAt){
      this.sound.thunder()
      this.soundAt=p.tick+18
    }else if(p.effects.some(e=>e.at>last.tick&&e.kind==='parry'))this.sound.bell()
    else if(p.hero.hp<last.hero.hp)this.sound.passStrike('hurt')
    else if(p.hero.dash>last.hero.dash)this.sound.passStrike('dash')
    else if(p.hero.swing>last.hero.swing)this.sound.passStrike('swing')
    else if(p.tick>this.soundAt&&p.troops.some((u,i)=>u.swing>last.troops[i]?.swing&&dist2(u,p.hero)<460**2)){
      this.sound.passStrike('clash')
      this.soundAt=p.tick+9
    }
    if(this.hud.hidden)return
    const site=r?'mine':objective(p,s.north),action=nearbyAction(p),boss=p.boss
    const per=(n:number,d:number)=>Math.round(100*n/d)+'%'
    const bar=(name:string,n:number,d:number)=>'<div class="pass-meter '+name+'"><i style="width:'+per(n,d)+'"></i><b>'+Math.ceil(n)+' / '+d+'</b></div>'
    const note=combatNote(p)
    // Only update changed regions. Replacing a pressed button between
    // pointerdown and pointerup would silently swallow that order.
    const cell=(id:string,content:string)=>{
      let node=this.hud.querySelector<HTMLElement>('.pass-'+id)
      if(!node){
        node=document.createElement('div')
        node.className='pass-'+id
        if(id!=='use'&&id!=='exit'&&id!=='relief')node.classList.add('ui-card')
        this.hud.append(node)
      }
      if(node.dataset.content!==content){node.innerHTML=content;node.dataset.content=content}
      node.hidden=!content
      return node
    }
    const siege=p.siege
    const atCouncil=!r&&siege?.plan&&siege.started===undefined&&dist2(p.hero,SITES.village)<380**2
    const objectiveText=action==='descent'?say('Explore below with companions, or march on the citadel.','带同行者深入地下，或继续进军要塞。'):
      atCouncil?planName(p)+say(' · M to change plan',' · M 更改计划'):hint(p,site)
    const peer=p.companion
    const seen=peer?.hero?.hp&&passMarkerVisible(p,peer.hero)
    const mode=j.realms?.mode
    const relation=mode==='war'?(seen?say('Rival nearby · PvP','敌国接近 · 可交战'):say('At war · PvP on','两国交战 · 可互相攻击')):
      !peer?say('Allied · PvP off','两国结盟 · 互伤关闭'):!peer.hero?say('Ally below','同伴在地下'):
      !peer.hero.hp?say('Ally wounded','同伴负伤'):!peer.troops.some(u=>u.hp)?say('Ally alongside','同伴同行'):
      say('Ally · ','同伴 · ')+peer.troops.filter(u=>u.hp).length+say(' troops',' 名随从')
    const company=mode||peer?'<span class="pass-relation" style="color:'+playerColor(partnerSeat(f)).ink+'">◆ '+
      (mode==='war'?'× ':'')+relation+'</span>':'<em>'+chapter()+'</em>'
    cell('goal',(r?depthGoal(r,mode||peer?company:undefined):company+'<b>'+goal(p,site)+'</b><small>'+objectiveText+'</small>')+forgeState(p)+(r?'':skadiStatus(p)))
    const unread=s.letters?.filter(l=>!l.read)??[],latest=unread.at(-1)
    const post=p.peace?'<button data-pass="news">'+say('Trade','贸易'):latest?'<button class="pass-unread" data-pass="news">'+envelope+unread.length:s.letters?.length?
      '<button data-pass="news">'+say('Letters','家书'):'<button data-pass="news">'+say('Home','家乡')
    cell('exit','<button data-pass="command">'+say('Command','指挥')+' <kbd>Tab</kbd></button>'+post+' <kbd>L</kbd></button><button data-pass="withdraw">'+(p.peace?say('Return home','返回王国'):r?say('Surface','返回地面'):say('Withdraw','撤回'))+'</button><button data-act="pause" aria-label="'+say('Expedition menu','远征菜单')+'">Esc</button>')
    cell('tools','<button data-act="auto" aria-pressed="'+auto+'">'+say('Auto','自动')+' '+t(auto?'on':'off')+'</button><button data-pass="route">'+say('Map','地图')+' <kbd>M</kbd></button>')
    const watch=cell('watch',r?'<button data-pass="command"><b></b><canvas class="watch-field" width="420" height="202"></canvas><small><span></span> <kbd>Tab</kbd></small></button>':'')
    if(r){
      const title=watch.querySelector('b')!,report=watch.querySelector('small span')!
      const name=watchTitle(s),status=watchReport(s)
      if(title.textContent!==name)title.textContent=name
      if(report.textContent!==status)report.textContent=status
    }
    const surface=s.expedition!
    const dispatch=skadiNotice(surface)
    const event=p.peace?.event
    const trade=event&&f.tick-event.at<180&&roadNews(event.report,townName(f.basin!.frontier!.towns[event.report.town]))
    const receipt=trade?trade.title+'<br>'+trade.detail:foundryNotice(s)||(r?'':milestone(p,f))||dispatch
    const subject=siege?.started&&site==='gate'?(siege.fallen?siege.gate:p.foes.find(f=>f.marshal)):undefined
    cell('boss',boss.active?'<b>'+(r?keeper():siteName('boss'))+'</b>'+bar('red',boss.hp,boss.max):
      subject&&!receipt?'<b>'+(siege!.fallen?siteName('gate'):say('Marshal Skadi','统帅斯卡蒂'))+'</b>'+bar('red',subject.hp,subject.max):'')
    cell('warn',note)
    const notice=latest&&f.tick-latest.at<12*30?
      (unread.length===1?say('Letter from ','来信 · ')+latest.name:say('Two letters from home','两封家书')):
      s.duty?.scene==='watch'?townName(f.basin!.frontier!.towns[s.duty.town])+' · '+homeAction(s.duty):''
    const letter=notice?'<button data-pass="news">'+envelope+notice+' <kbd>L</kbd></button>':''
    const banner=cell('receipt',!boss.active&&(!note||innerWidth>860)?receipt||(subject?'':letter):'')
    if(dispatch&&receipt===dispatch)paintOrder(banner)
    const c=p.support,med=c?.phase==='arrived'&&c.medicine&&c.usedAt===undefined
    const relief=s.delay||c?.phase==='march'||c?.arrived&&p.tick-c.arrived<12*60
    cell('relief',(!r&&relief?'<button data-pass="news">'+reliefText(f,s,true)+'</button>':'')+
      (med?'<button data-pass="medicine" '+(![p.hero,...p.troops].some(u=>u.hp&&u.hp<u.max)?'disabled':'')+'><kbd>H</kbd> '+
        say('Medicine · Heal 45% · ×1','药品 · 全军回复 45% · ×1')+'</button>':''))
    const label=r?depthUse(r):action==='market'?(p.peace?.phase==='waiting'?say('Liv · Open trade route','莉芙 · 开通商路'):say('Liv · View trade route','莉芙 · 查看商路')):
      action==='descent'?(s.depth?say('Re-enter the foundry','重返地下熔炉'):say('Explore the foundry · Choose a captain','探索地下熔炉 · 选择队长')):
      action==='meet'?verb(trailNearby(p)!,p):action==='tova'&&siege?say('Tova · Plan the siege','托瓦 · 商议攻城'):action==='tova'&&(p.sally||p.towers.some(q=>!q.hp))?say('Talk to Tova','与托瓦交谈'):action?actionText(action):''
    cell('use',label?'<button data-pass="use"><kbd>F</kbd> '+label+'</button>':'')
    const live=p.troops.filter(u=>u.hp),kinds=[...new Set(live.map(u=>u.kind))]
    if(this.selected&&!kinds.includes(this.selected))this.selected=undefined
    const pick=this.selected,order=pick?p.orders[pick]?.order??p.order:p.order
    const caption=(k?:Kind)=>k?t(k)+' ×'+live.filter(u=>u.kind===k).length:(r?say('Companions','同行者'):say('All troops','全军'))+' · '+live.length+'/'+p.troops.length
    const orders=(k?:Kind)=>k?p.orders[k]?.order??p.order:p.order
    cell('party',r?r.troops.map(u=>'<span class="'+(!u.hp?'down':'')+'">'+(u.name??t(u.kind))+
      '　'+(u.hp?Math.ceil(u.hp)+'/'+u.max:u.name?say('Wounded','负伤'):say('Fallen','阵亡'))+'</span>').join('')+
      (!r.foundry!.pump&&r.troops.some(u=>!u.hp&&u.name)?'<small>'+say('West pump · Treat wounds','西侧水泵 · 救治伤员')+'</small>':''):'')
    cell('army','<button data-pass="types" aria-expanded="'+this.choosing+'"><span>'+caption(pick)+'</span><kbd>C</kbd> ▴</button>'+
      '<div class="ui-group">'+orderButtons({place:'pass',current:!pick&&Object.keys(p.orders).length?'mixed':order})+'</div>'+
      (pick?'<button data-kind="">'+say('Select all','选择全军')+' <kbd>0</kbd></button>':
        Object.keys(p.orders).length?'<small>'+say('Next order applies to everyone','下一条命令将指挥全军')+'</small>':''))
    cell('types',this.choosing?[undefined,...kinds].map(k=>'<button data-kind="'+(k??'')+'" aria-pressed="'+(k===pick)+'">'+caption(k)+'<small>'+orderName(orders(k))+'</small></button>').join(''):'')
  }
  paint(f:Frame,reduced:boolean,zoom:number){
    const s=f.basin?.journey?.pass,r=s&&below(s),active=r??s?.expedition
    if(!active||!s)return
    const p=this.motion.draw(active,performance.now(),this.hud.hidden)
    if(r&&(this.viewed<0||this.viewed>p.tick||p.tick-this.viewed>=5)){
      const camera=this.root.querySelector<HTMLCanvasElement>('.watch-field')
      if(camera){watchCamera(camera,s,f,reduced);this.viewed=p.tick}
    }
    const width=innerWidth,height=innerHeight
    if(this.map.width!==width||this.map.height!==height){this.map.width=width;this.map.height=height}
    const g=this.map.getContext('2d')!
    // Pull back gradually at the muster field, keeping both armies visible
    // while preserving the same cursor bearing as the commander travels.
    const field=p.siege&&p.village?clamp((1390-Math.sqrt(dist2(p.hero,SITES.line)))/550,0,1):0
    const lead=field*clamp((p.hero.y-SITES.gate.y)/770,0,1)
    this.offset=Math.round(height*.154*lead)
    const z=passZoom(width,height,zoom)*(1-.32*field-.15*lead)
    const view={x:p.hero.x-width/(2*z),y:p.hero.y-(height/2+this.offset)/z,width:width/z,height:height/z}
    g.fillStyle='#263e60'
    g.fillRect(0,0,width,height)
    g.save()
    g.scale(z,z)
    g.translate(-view.x,-view.y)
    if(r)drawDepth(g,p,view,reduced?0:p.tick/60,f)
    else drawPass(g,p,view,reduced?0:p.tick/60,f.basin!.teams[0],f.basin!.journey!.hoard.worn,false,f)
    passMarks(g,p,f,reduced)
    if(this.selected)for(const u of p.troops)if(u.hp&&u.kind===this.selected){
      g.beginPath()
      g.ellipse(Math.round(u.x),Math.round(u.y),19,8,0,0,Math.PI*2)
      g.lineWidth=5;g.strokeStyle='#131d35';g.stroke()
      g.lineWidth=2;g.strokeStyle=playerColor(localSeat(f)).base;g.stroke()
    }
    g.restore()
    if(this.hud.hidden)return
    if(r)floorLabels(g,f,p,z,width,height,label)
    else guidance(g,f,p,objective(p,this.north),width,height,z,this.north,this.offset)
  }
}
