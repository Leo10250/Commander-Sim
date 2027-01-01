import { say } from '../i18n'
import { forgeAction, watchCount } from '../game/foundry'
import { mapFrame, finishMap } from './mapSurface'
import { FLOOR, FORGE } from '../game/foundryMap'
import { dist2, type Frame, type Vec } from '../game/model'
import type { MountainPass } from '../game/mountainPass'
import { SITES, type PassBattle } from '../game/passBattle'
import { drawFoundry, drawGuardian } from './foundryArt'
import { passGearFX } from './passGearArt'
import { aura, companion, drawPass, drawPassRanks, effect, figure, rivalWarnings, warning } from './passArt'
import type { Brush } from './art'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { heroPin, otherPin } from './mapPlayers'
import { passMarkerVisible } from './passActor'
import { allyOpacity } from './crowdVisibility'

export const foundryName=()=>say('Beneath the Mountain','群山之下')
export const keeper=()=>say('The Crucible Warden','熔炉守卫')
export const officer=(name?:string)=>name??say('Bryn','布林')
export const armyCount=(p:PassBattle)=>p.troops.filter(u=>u.hp).length
export function watchTitle(s:MountainPass){
  const d=s.depth!,p=s.expedition!
  const alive=p.troops.some(u=>u.slot===d.captain&&u.hp)
  return officer(d.name)+(alive?say(' · '+armyCount(p)+' above',' · 地面部队 '+armyCount(p)):say(' · Wounded',' · 负伤'))
}
export function watchReport(s:MountainPass){
  const p=s.expedition!,d=s.depth!
  const attack=p.siege?.command?.force?.order==='mine'?p.foes.filter(f=>f.hp&&f.detached).length:0
  const count=watchCount(p)+attack
  if(!armyCount(p))return say('Mine overrun · Enemies at the stairs','矿场失守 · 敌军逼近阶梯')
  if(!count)return d.waves.east==='broken'?say('Both towers silenced','双塔已被压制'):say('West tower silenced','西塔已被压制')
  if(!d.away)return say('Towers down ','已摧毁敌塔 ')+Object.values(d.waves).filter(w=>w==='broken').length+
    say('/2 · '+count+' attackers left','/2 · 剩余来敌 '+count)
  const advance=d.order==='intercept'&&p.troops.some(u=>u.slot===d.captain&&u.hp)
  return (advance?say('Intercepting','出击拦截'):say('Guarding mine','守卫矿井'))+say(' · '+count+' foes',' · 敌军 '+count)
}
export function foundryNotice(s:MountainPass){
  const d=s.depth,p=s.expedition!
  if(!d?.notice||p.tick-d.notice.at>335)return ''
  const voice=d.room.troops.find(u=>u.hp&&u.name)?.name
  const from=voice?voice+' · ':''
  const name=officer(d.name)
  switch(d.notice.key){
    case 'intro':return name+(d.waves.west==='coming'?say(' · “I’ll take the first wave. Find the heart of the forge.”',' · “第一波交给我。去找熔炉之心吧。”'):say(' · “I’ve got the entrance. Pick up where you left off.”',' · “矿口交给我，继续你们的探索吧。”'))
    case 'west':return name+say(' · West garrison defeated. Their tower has fallen.',' · 西塔守军已被歼灭，西塔已倒下。')
    case 'east':return name+say(' · East tower down. The road to the citadel is clear.',' · 东塔已倒下。前往要塞的路已畅通。')
    case 'pump':return from+say('Vents cooled · Party healed · North gate open','熔炉已冷却 · 同行者恢复生命 · 北门开启')
    case 'chain':return from+say('Armor shattered · Strike from any side · North gate open','护甲已碎 · 从任意方向攻击 · 北门开启')
    case 'ember':return say('Living ember recovered · Take the north lift to awaken Forgeheart III','获得不灭余烬 · 乘北侧升降梯唤醒熔炉之心 III')
    case 'return':return say('Forgeheart III · J unleashes a firestorm','熔炉之心 III · 按 J 释放火焰风暴')+'<br>'+name+' · '+watchReport(s)
    case 'wounded':return say('Carried to the surface · Recover at Frosthaven and try again','被救回地面 · 前往霜港村休养后再试')
    case 'abandon':return say('Reunited · Previous orders restored · Mine remains open','重返地面 · 恢复原军令 · 矿井仍开放')
    default:return ''
  }
}

export function depthGoal(r:PassBattle,heading?:string){
  const f=r.foundry!
  const goal=f.ember?say('Return to your army','回到军队身边'):r.boss.active?say('Claim the living ember','夺取不灭余烬'):
    f.pump||f.chain?say('Enter the northern vault','进入北方密室'):say('Open the north gate','开启北门')
  const tip=f.ember?say('Take the lift north · Forgeheart III','乘北侧升降梯 · 熔炉之心 III'):
    r.boss.active?(f.chain?say('Armor broken · Keep attacking','护甲已碎 · 全力攻击'):say('Parry with K to expose the core','用 K 格挡，暴露核心')):
    f.chain&&f.pump?say('Armor broken · Vents cooled','护甲已碎 · 熔炉已冷却'):
    f.chain?say('West pump · Heal your party','西侧水泵 · 救治同行者'):
    f.pump?say('Optional · Break the chain to the east','可选 · 前往东侧斩断锁链'):
    r.hero.y>2100?say('Head north to the junction · M for map','向北前往岔路口 · M 查看地图'):
    say('West · Heal and cool the vents<br>East · Break the Warden’s armor','西侧 · 救治同行者并冷却熔炉<br>东侧 · 击碎守卫护甲')
  return (heading??'<em>'+foundryName()+'</em>')+'<b>'+goal+'</b><small>'+tip+'</small>'
}
export function depthUse(r:PassBattle){
  const key=forgeAction(r)
  return key?{
    entrance:say('Climb back to the army','返回地面部队'),
    lift:say('Ride the lift · Awaken Forgeheart','乘升降梯 · 唤醒熔炉之心'),
    pump:say('Cool the vents · Restore companions','冷却熔炉 · 救治同行者'),
    chain:say('Break the chain · Strip armor','斩断铁链 · 击碎护甲'),
    guardian:say('Wake the Warden','唤醒守卫')
  }[key]:''
}

export function drawDepth(g:Brush,r:PassBattle,view:Vec&{width:number;height:number},time:number,f:Frame){
  const team=f.basin!.teams[0],worn=f.basin!.journey!.hoard.worn
  g.imageSmoothingEnabled=false
  drawFoundry(g,view,time,r.foundry!)
  for(const w of r.warnings)warning(g,w,r.tick,r.boss)
  rivalWarnings(g,r)
  const peer=r.companion,other=partnerSeat(f),role=peer?.rival?'rival':'ally'
  const remote=peer?.hero?.skills?{...team,...peer.hero.skills.team}:team
  const actors=[...r.troops,...(peer?.troops??[]),...r.foes].filter(u=>u.hp).sort((a,b)=>a.y-b.y)
  const own=f.partner?localSeat(f):undefined,fade=allyOpacity(r.hero,peer?.rival?other:undefined,1)
  for(const u of actors){
    const guest='slot' in u&&peer?.troops.includes(u)
    figure(g,u,time,'slot' in u?u.slot:Math.round(u.home.x),guest?remote:team,undefined,guest?other:own,fade,guest?role:undefined)
  }
  drawPassRanks(g,actors,r.hero)
  drawGuardian(g,r.boss,time,r.foundry!.chain)
  for(const u of actors)if('slot' in u&&u.name)companion(g,u)
  if(peer?.hero?.hp)figure(g,peer.hero,time,0,remote,f.basin!.journey!.partnerWorn,other,fade,role)
  aura(g,r.hero,r.siege!,time)
  figure(g,r.hero,time,0,team,worn,own)
  passGearFX(g,r,!time)
  for(const fx of r.effects)effect(g,fx,r.tick,!time)
}

const names=()=>({
  entrance:say('Stairs · Army','阶梯 · 军队'),pump:say('Coolant pump','冷却水泵'),chain:say('Armor chain','护甲锁链'),
  gate:say('North gate','北门'),guardian:keeper(),lift:say('Lift','升降梯'),hub:say('Junction','岔路口')
})
export function mapFloor(g:Brush,f:Frame,r:PassBattle,width:number,x=0,y=0){
  const big=width>235,scale=width/3460
  const a=r.foundry!
  g.save()
  g.translate(x,y)
  const edge=mapFrame(g,width,3060*scale)
  g.fillStyle=big?'#0a1727':'#0b1628f2'
  g.fill(edge)
  // Rooms and halls come from the collision map, including the two short
  // connectors that let the player walk out of the central junction.
  const floor=new Path2D()
  for(const q of FLOOR)floor.roundRect(q.x*scale,q.y*scale,q.w*scale,q.h*scale,Math.min(15,scale*100))
  g.strokeStyle=big?'#48637c':'#597288'
  g.lineWidth=big?3:1.5
  g.stroke(floor)
  g.fillStyle='#2d445c'
  g.fill(floor)
  function dot(v:Vec,color:string,radius:number){
    g.fillStyle=color
    g.beginPath()
    g.arc(v.x*scale,v.y*scale,radius,0,Math.PI*2)
    g.fill()
    g.strokeStyle='#071428'
    g.lineWidth=1.5
    g.stroke()
  }
  const labels=names()
  for(const k of ['entrance','pump','chain','gate',a.ember?'lift':'guardian'] as const){
    const v=FORGE[k]
    const done=k==='gate'?a.chain||a.pump:k==='chain'||k==='pump'?a[k]:k==='entrance'
    dot(v,done?'#6ff4cc':k==='gate'?'#fe6569':'#ffcc5b',big?7:4)
    if(big){
      g.font='600 18px system-ui, sans-serif'
      g.textAlign='center'
      const label=labels[k],half=Math.ceil(g.measureText(label).width/2)+9
      const x=Math.max(half+3,Math.min(width-half-3,v.x*scale))
      const y=v.y*scale+(k==='entrance'?27:k==='lift'?26:-25)
      g.beginPath()
      g.roundRect(x-half,y-15,half*2,29,8)
      g.fillStyle='#0e2136ef'
      g.fill()
      g.fillStyle=done?'#a1f8e0':'#f2f6fc'
      g.fillText(label,x,y+6)
    }
  }
  const own=playerColor(localSeat(f)).base
  for(const u of r.troops)if(u.hp)dot(u,u.local?'#5ffbea':own,big?4:2)
  const peer=r.companion
  if(peer){
    const color=playerColor(partnerSeat(f)).base
    for(const u of peer.troops)if(u.hp&&passMarkerVisible(r,u))dot(u,color,big?4:2)
    if(peer.hero?.hp&&passMarkerVisible(r,peer.hero))otherPin(g,f,
      {x:peer.hero.x*scale,y:peer.hero.y*scale},{x:r.hero.x*scale,y:r.hero.y*scale},big?8:5)
  }
  heroPin(g,r.hero.x*scale,r.hero.y*scale,own,big?7:4)
  finishMap(g,edge)
  g.restore()
}
export function floorLabels(g:Brush,frame:Frame,r:PassBattle,z:number,w:number,h:number,label:(g:Brush,x:number,y:number,line:string,ink:string)=>void){
  const f=r.foundry!,labels=names()
  for(const k of ['entrance','gate','pump','chain','guardian','lift'] as const){
    if(k==='guardian'&&(r.boss.active||f.ember)||k==='gate'&&(f.pump||f.chain)||k==='lift'&&!f.ember)continue
    const v=FORGE[k],x=w/2+(v.x-r.hero.x)*z,y=h/2+(v.y-r.hero.y-(k==='guardian'?138:105))*z
    if(x<90||x>w-90||y<110||y>h-165)continue
    const done=(k==='pump'||k==='chain')&&f[k]
    label(g,Math.round(x),Math.round(y),labels[k]+(done?' ✓':''),done?'#8deed7':'#ffdc80')
  }
  const narrow=w<=739&&w<h,width=narrow?Math.min(88,w*.23):Math.min(168,w*.16,h*.22)
  mapFloor(g,frame,r,width,narrow?8:w-width-18,h-width*.885-(narrow?231:54))
}

// Render the actual paused or live battlefield, including the captain.
// The commander is below, so the surface camera never gets a player sprite.
export function watchCamera(canvas:HTMLCanvasElement,s:MountainPass,f:Frame,reduced:boolean){
  const p=s.expedition!,d=s.depth!
  const g=canvas.getContext('2d')!,w=canvas.width,h=canvas.height
  const u=p.troops.find(u=>u.slot===d.captain&&u.hp)
  const scale=w/(w>480?1010:810)
  const q=u&&dist2(u,SITES.mine)<780**2?u:SITES.mine
  const cx=q.x,cy=q.y-20
  const view={x:cx-w/(2*scale),y:cy-h/(2*scale),width:w/scale,height:h/scale}
  g.save()
  g.scale(scale,scale)
  g.translate(-view.x,-view.y)
  drawPass(g,p,view,reduced?0:p.tick/60,f.basin!.teams[0],undefined,true,f)
  if(u){
    g.beginPath()
    g.arc(u.x,u.y-10,29,0,Math.PI*2)
    g.strokeStyle='#152342'
    g.lineWidth=5/scale
    g.stroke()
    g.strokeStyle='#ffdf7d'
    g.lineWidth=2/scale
    g.stroke()
  }
  g.restore()
}
