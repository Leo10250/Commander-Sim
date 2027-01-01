import { MID, TILT, dist2, type Frame, type Vec } from '../game/model'
import { PLEDGE_RADIUS } from '../game/journey'
import {worldHint} from './worldRelics'
import {assemblyHint,heartHint,heartNames,kingdomHint} from './heartArt'
import {latestStory,royalSeal,storyLines,storySeal} from './kingdomStories'
import {wealthHint} from './wealthArt'
import {patrolArt} from './patrolArt'
import {bellArt} from './bellArt'
import {bellLabel} from './bellText'
import {hallName} from './stewardText'
import {districtName,reliefName} from './memoryText'
import {workName} from './settlementText'
import type {SettlementLife,Succession} from '../game/settlementTypes'
import {legacyUse} from './successionText'
import {watchHint,watchSeal} from './patrolBook'
import { bridgeAction, crossingHint } from './crossingFX'
import { BANK } from '../game/atlas'
import { councilHint, road, distance } from './trails'
import { visibility } from '../game/vision'
import { realmName, townName } from './frontierText'
import { say } from './insight'
import { pennant } from './standards'
import { legionNews } from './legionBook'
import { crownLine, deadSigns } from './unlivingSigns'
import { walkingHint } from './walkingRealmArt'
import { harvestDanger, harvestHint } from './harvestBook'
import { godDanger, godHint } from './godBook'
import { kinHint, kinHorn } from './kinBook'
import './roadJournal.css'

import {arms} from './royalArms'
import {markHeight} from './basinFX'
import {fieldLabels,labelFits,originalMasks,quietLabel} from './fieldLabels'
import {firstTown} from './firstTown'
import {goodName} from './wealthNames'
import {orchardNames} from './orchardCrownArt'
import {wolfNames} from './wolfCrownArt'
import {strideHeading} from './frontierMotion'
import {npc} from './npcArt'
import {rushNames} from './goldrushArt'
import {cargoAnchor,cargoRibbon,hitchLift} from './cargoArt'
import {escortCue} from './escort'

// A town keeps its original buildings. Hang the company's colours by
// the road so the founding story remains readable from the battlefield.
function heraldry(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean){
  const j=f.basin!.journey!, towns=f.basin!.frontier!.towns
  const armsKey=(j.heart?.coronation?.kind??(j.opening?undefined:j.schools[0])) as keyof typeof arms
  const seal=arms[armsKey]
  if(!seal || !j.pledged.length)return
  const [silk,trim,motif]=seal
  for(const i of j.pledged){
    const town=towns[i], p=screen(town)
    if(visibility(f,0,town)!==2)continue
    if(p.x < -330*z || p.x>innerWidth+330*z || p.y < -230*z || p.y>innerHeight+230*z)continue
    g.save()
    g.translate(Math.round(p.x-109*z),Math.round(p.y+87*z))
    g.scale(z*1.52,z*1.52)
    const ink='#141629'
    g.fillStyle=ink;g.fillRect(-2,-56,5,56);g.fillRect(-13,-51,27,4)
    g.fillStyle='#f3a84e';g.fillRect(0,-55,2,55);g.fillRect(-12,-50,25,2)
    g.fillStyle='#fff4b0';g.fillRect(-1,-55,4,4)
    const a=reduced?0:Math.sin(f.tick/15+i)
    for(let x=-9;x<=9;x++){
      const dy=Math.round(a*(x+9)/11)
      g.fillStyle=ink;g.fillRect(x,-48+dy,1,32-Math.abs(x))
      g.fillStyle=trim;g.fillRect(x,-47+dy,1,30-Math.abs(x))
      if(Math.abs(x)<8){g.fillStyle=silk;g.fillRect(x,-46+dy,1,26-Math.abs(x))}
    }
    for(let y=0;y<7;y++)for(let x=0;x<7;x++)if(motif[y][x]==='#'){
      g.fillStyle=y<3?'#fffbdb':trim
      g.fillRect(x*2-7,y*2-43+Math.round(a*(x+1)/6),2,2)
    }
    g.restore()
  }
  const age=f.tick-j.foundedAt
  if(!j.founded || age>170 || !f.heroes[0].hp)return
  const p=screen(f.heroes[0])
  g.save()
  g.globalAlpha=Math.min(1,(170-age)/35)
  g.translate(Math.round(p.x),Math.round(p.y-58*z-(reduced?0:30*Math.max(0,1-age/55)**2)))
  g.scale(z*2,z*2)
  const crest=['.....y.....','....ywy....','y....y....y','yy..yyy..yy','.yyyyyyyyy.','.yysyyyssy.','.yyyyyyyyy.','..wwwwwww..']
  for(const border of [true,false])for(let i=0;i<crest.length;i++)for(const [x,c] of [...crest[i]].entries())if(c!=='.'){
    g.fillStyle=border?'#28192f':c==='s'?silk:c==='y'?'#ffbe3e':'#fffbe1'
    const d=Number(border)
    g.fillRect(x*2-11-d,i*2-18-d,2+2*d,2+2*d)
  }
  g.restore()
}

function urgent(f:Frame){
  const v=f.basin!, j=v.journey!
  const danger=harvestDanger(f)??godDanger(f)
  if(danger)return danger
  const q=j.discoveries.includes('drum')?v.frontier!.horde:undefined
  const mark=q?.charge??(q?.crush && f.tick<q.crush.at ? q.crush : undefined)
  if(q && mark && f.heroes[0].hp){
    const beast=v.creatures.find(m=>m.id===q.mountain)
    const steps=beast && q.charge ? distance(road(beast,mark,v.freeze,j.walking?.breaches)) : 0
    const danger=dist2(f.heroes[0],mark)<205**2
    const call=steps>6?say('Old Mountain · '+steps+' away','巨象距离 · '+steps):say('Impact!','践踏！')
    if(danger)return [call,steps>60?say('Leave the marked ground','离开标记区域'):say('Dodge out of the circle!','快闪出圆圈！')]
    if(!j.ready && !j.opening)return [call,say('Clear of the stampede','已离开践踏范围')]
  }
}

function journal(f:Frame, trail?:string[],story?:string[],post?:string[]){
  const v=f.basin!, j=v.journey!, {towns,escape,news}=v.frontier!
  const q=j.discoveries.includes('drum')?v.frontier!.horde:undefined
  const seat=towns[j.town], name=seat?townName(seat):say('the old fort','旧要塞')
  const {dragon:d,regalia:r}=j
  if(post)return post
  const kingdom=kingdomHint(f)
  if(kingdom)return kingdom
  if(j.founded && f.tick-j.foundedAt<270 && !j.wealth?.trial&&(!j.heart?.trial||j.heart.coronation))
    return [realmName(j),name+say(' crowns you sovereign','拥戴你为君主')]
  if(!j.founded && !f.heroes[0].hp)
    return [say('Wounded','受伤'),say('Recovering on the road…','正在路边休养…')]
  const oath=assemblyHint(f)
  if(oath)return oath
  if(j.ready&&j.seat!==j.town)return [name,j.seat<0?say('F   Become lord of this town','F   成为当地领主'):say('F   Accept their pledge','F   接受效忠')]
  const council=councilHint(f)
  if(council && dist2(f.heroes[0],towns[j.seat])<=360**2)return [townName(towns[j.seat]),council]
  if(story)return story
  const world=worldHint(f)
  if(world)return world
  const heart=heartHint(f)
  if(heart)return heart
  const commerce=wealthHint(f)
  if(commerce)return commerce
  const crossing=crossingHint(f)
  if(crossing)return crossing
  const god=godHint(f)
  if(god)return god
  const walking=walkingHint(f)
  if(walking)return walking
  const harvest=harvestHint(f)
  if(harvest)return harvest
  const army=kinHint(f)
  if(army)return army
  const dead=crownLine(f)
  if(dead)return dead
  if(j.challenge!==undefined)return [townName(towns[j.challenge]),(j.opening?'F':'G')+say('   Challenge the Iron Legion','   挑战钢铁军团')]
  const cache=towns.find(t=>t.salvage && dist2(t.salvage,f.heroes[0])<520**2)
  if(cache)return [say('Recover the medicine','夺回药箱'),say('Clear the road · Take the chest','清除敌人 · 拾取药箱')]
  const wagon=v.frontier!.wagons.find(w=>w.escort && dist2(w,f.heroes[0])<670**2)
  if(wagon?.escort){
    const e=wagon.escort,place=townName(towns[wagon.from])
    if(!e.lost && !e.saved)return [place,say('Escort or cut off the raiders','护送马车或拦截劫匪')]
    if(e.lost && f.tick-e.lost<170)return [place,e.road?say('Raiders looted the wagon','劫匪洗劫了马车'):say('Orcs looted the wagon','马车遭到洗劫')]
    if(e.saved && f.tick-e.saved<260)return [place,e.helped?say('Wagon safe · Return to town','马车脱险 · 返回城镇'):say('The wagon got through','马车已脱险')]
  }
  const guard=v.creatures.find(m=>m.militia && dist2(f.heroes[0],m)<410**2)
  if(guard?.militia && towns[guard.militia.town].culture==='forge')
    return [townName(towns[guard.militia.town]),say('Dodge the volley · Flank the line','躲避齐射 · 迂回侧击')]
  const braced=j.stands?.some(c=>c.kind==='lock' && c.source>=0 && c.source<10000 && dist2(c,f.heroes[0])<145**2)
  if(braced && f.heroes[0].act==='block')return [say('Shields locked','盾墙已成'),say('Release to charge nearby foes','松开防御向近敌反冲锋')]
  const legion=legionNews(f)
  if(legion)return legion
  const shelter=towns.find(t=>t.sanctuary && t.owner!==1 && !t.orcs && dist2(t,f.heroes[0])<235**2)
  if(shelter)return [say('Refugee sanctuary','难民医馆'),say('The families heal your army','获救的村民为部队疗伤')]
  if(q?.stolen && q.mountain!==undefined && !q.crush && !f.heroes[0].horn && f.tick-q.stolen<330)return [say('You stole the war drum','夺取战鼓'),say('R calls Old Mountain · Dodge!','R 召唤巨象 · 快闪避！')]
  if(q?.spoils && dist2(q.spoils,f.heroes[0])<412**2)return [say('The drums fall silent','鼓声渐息'),say('Run over the drum to steal it','走近夺取战鼓')]
  if(d.stage==='carried')return [say('Dragon egg','龙蛋')+'  ·  '+Math.floor(d.heat*100)+'%',say('Keep moving · Fire warms it faster','持续奔跑 · 龙焰加速孵化')]
  if(d.changed && f.tick-d.changed<285){
    if(d.stage==='hatched')return [say('Ember has hatched','烬翼破壳了'),d.warden?say('R calls Vesper to your side','按 R 召唤维斯帕助战'):say('Travel and fight together','一同旅行、战斗')]
    if(d.stage==='grown')return [say('Ember takes flight','烬翼展翅'),(j.opening?'F':'Y')+say(' to ride · Hold click for fire',' 骑乘 · 长按喷火')]
    if(d.stage==='lost' && !trail)return [say('Your egg was dropped','龙蛋掉落'),say('P   Find the egg','P   找回龙蛋')]
  }
  if(j.discoveries.includes('blades') && r.at && f.tick-r.at<265){
    if(r.holder==='you')return [say('Crown of Blades','万剑王冠'),say('Tap J to fire · Hold for a fan','轻按 J 发射 · 长按扇形齐射')]
    if(r.holder==='rival' && !trail)return [say('Nyx took the Crown','妮克丝夺取了王冠'),say('P   Track the new bearer','P   追踪新主人')]
    if(r.holder==='ground' && (!trail || dist2(f.heroes[0],r)<410**2))return [say('The Crown has fallen','王冠掉落'),
      dist2(f.heroes[0],r)<410**2?say('Run over it to take it','走近拾取王冠'):say('P   Find the Crown','P   寻找王冠')]
  }
  if(!trail && j.discoveredAt && f.tick-j.discoveredAt<180){
    const id=j.discoveries.at(-1)
    if(id==='army')return [say('Teachers & workshops','教师与工坊'),say('P → A  Compare destinations','P → A  比较目的地')]
    if(id==='gods')return [say('The Forgotten Gods','被遗忘的诸神'),say('P → O  Shrines and relics','P → O  神殿与圣物')]
    const name=id==='harvest'?say('The Harvesters','收割者'):id==='walking'?say('Walking Citadel','行走巨城'):id==='unliving'?say('Kingdoms of the Unliving','不死诸国'):id==='dragon'?say('The stolen sun','偷来的太阳'):id==='blades'?say('Crown of Blades','万剑王冠'):say('Drums of the Mountain','巨山战鼓')
    return [name,say('P   New trail in your journal','P   日志中有新线索')]
  }
  if(escape && !j.founded && !trail) {
    const from=townName(towns[escape.wagon.from])
    return [say('Flight from ','逃离')+from,say('Orcs on the road · Help the guards','路上有兽人 · 援助护卫')]
  }
  if(news && f.tick-news.at<235) {
    const who=news.name
    switch(news.type){
      case 'retreat':
        if(q?.spoils)return [say('The drums fall silent','鼓声渐息'),say('P   Find the drum','P   寻找战鼓')]
        break
      case 'veteran':return [who!,say('Veteran · Stronger in battle','老兵 · 能力增强')]
      case 'captain':return [who!,say('Your captains train local troops','队长将训练当地士兵')]
      case 'return':return [who!,say('Back on their feet','重新参战')]
      case 'escort':case 'friend':return [who!,say('Now following you · Tab to command','加入队伍 · Tab 指挥')]
      case 'refuge':return [say('The wagon reached ','马车到达')+townName(towns[news.town!]),say('The families settled here','难民在此定居')]
      case 'spoils':return [say('The escort has fallen','护卫阵亡'),say('The orcs stole supplies','兽人抢走了物资')]
      case 'fell':return [say('The road is clear','道路恢复安全'),who?who+say(' leads the riders','率领骑兵'):say('The wagon rides on','马车继续前行')]
      case 'hunt':return [who+say(' joins your party','加入队伍'),say('Freed in battle · Tab to command','战斗解救 · Tab 指挥')]
    }
  }
  if(braced && f.heroes[0].order==='follow' && !trail)
    return [say('Shield wall','盾墙'),say('Hold right click to brace','按住鼠标右键列阵')]
  const horn=kinHorn(f)
  if(horn&&(!trail||j.founded))return horn
  if(j.founded)return
  if(trail)return trail
  if(j.envoy)return [j.envoy.arrived?say('The council awaits','议会等候中'):say('An envoy rides out','信使启程'),say('Meet at ','会合于')+townName(towns[j.seat])+say(' · P for directions',' · 按 P 指引')]
  if(!j.opening&&j.pledged.length>=2 && !j.schools.length)return [say('Two towns, one banner','两城同心'),say('P   Find a way to defend them','P   寻找守卫城镇的方法')]
  if(j.seat>=0)return [say('Lord of ','领主 · ')+townName(towns[j.seat]),say('Unite a second town · P','联合第二座城镇 · P')]
  if(d.stage==='hatched')return [say('Ember','烬翼')+' · '+Math.floor(d.growth*100)+'%',say('Travel and fight to raise your dragon','一同战斗和旅行养育幼龙')]
  if(j.escort && dist2(towns[1],f.heroes[0])<280**2)return [say('A home for the refugees','难民的家园'),say('Win back Redwake · P to track','收复赤帆营 · P 追踪')]
  return [j.followers?j.followers+say(' companions',' 名同伴'):say('Lone adventurer','孤身冒险者'),say('P   Explore the frontier','P   探索边境')]
}

// Tuck travel news into the space the kingdom controls will occupy later.
export class RoadJournal {
  private card:HTMLElement
  private seal=''
  constructor(private hud:HTMLElement,host:HTMLElement){
    host.insertAdjacentHTML('beforeend','<div id="road-note" role="status" hidden><i>'+pennant(0)+'</i><div><b></b><span></span></div><button type="button" id="post-mara" hidden></button></div>')
    this.card=host.querySelector('#road-note')!
  }
  clear(){this.hud.classList.remove('roaming','alone','oath')}
  update(f:Frame, trail?:string[]){
    const j=f.basin!.journey!,entry=latestStory(f)
    const story=entry&&storyLines(f,entry),notice=watchHint(f),post=notice?.lines
    const danger=urgent(f)
    this.card.classList.toggle('urgent',!!danger)
    const line=danger??(j.opening&&!j.founded?undefined:journal(f,trail,story,post))
    this.hud.classList.toggle('roaming',!j.founded)
    this.hud.classList.toggle('alone',!j.founded && !j.followers && !(j.opening && f.basin!.frontier?.fellowship?.length))
    this.hud.classList.toggle('oath',j.ready)
    this.card.hidden=!line
    if(!line)return
    this.card.classList.toggle('raised',j.founded)
    this.card.classList.toggle('story',line===story)
    this.card.classList.toggle('watching',line===post)
    this.card.classList.toggle('overrun',line===post&&!!notice?.lost)
    const send=this.card.querySelector<HTMLButtonElement>('#post-mara')!
    send.hidden=line!==post||!notice?.send
    if(!send.hidden&&send.getAttribute('aria-label')!==line[1])send.setAttribute('aria-label',line[1])
    const seal=line===post?watchSeal:entry&&story===line?storySeal(entry):royalSeal(f)
    if(seal!==this.seal){
      this.seal=seal
      this.card.querySelector('i')!.innerHTML=seal||pennant(0)
    }
    const [b,s]=this.card.querySelectorAll('b,span')
    if(b.textContent!==line[0])b.textContent=line[0]
    if(s.textContent!==line[1])s.textContent=line[1]
  }
}

export function roadSigns(g:CanvasRenderingContext2D,f:Frame,screen:(p:Vec)=>Vec,z:number,reduced:boolean,watching:boolean) {
  if(f.basin?.journey?.opening)firstTown(g,f,screen,z,reduced)
  const v=f.basin!,j=v.journey!, t=v.frontier!, h=f.heroes[0]
  heraldry(g,f,screen,z,reduced)
  patrolArt(g,f,screen,z,reduced)
  bellArt(g,f,screen,z,reduced)
  const used=fieldLabels(g)??[]
  const local:(Vec & {half?:number})[]|undefined=originalMasks(g)?[]:undefined
  if(local&&!watching&&j.founded&&h.hp&&!h.back&&h.slot===-1){
    const p=screen(h),lift=Math.max(markHeight(h,z),v.teams[0].legend?45*z:0)
    local.push({x:p.x,y:p.y-lift-23},{x:p.x,y:p.y-lift-5})
  }
  const font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  function paint(x:number,y:number,half:number,text:string,color:string,sign:boolean){
    x=Math.round(x)
    y=Math.round(y)
    if(sign){
      g.fillStyle='#0b182be8'
      g.fillRect(x-half,y-15,half*2,21)
      g.fillStyle=color
      g.fillRect(x-half,y+4,half*2,2)
    }
    g.lineWidth=3.5;g.lineJoin='round'
    g.strokeStyle='#10152a';g.strokeText(text,x,y)
    g.fillStyle=color;g.fillText(text,x,y)
  }
  function ambient(at:Vec,text:string,color:string,offset=44,sign=false){
    name(at,text,color,offset,sign,'quiet')
  }
  function name(at:Vec,text:string,color:string,offset=44,sign=false,mode?:'lesson'|'quiet'){
    const p=screen(at)
    // A fractional camera pan mustn't alternate two adjacent labels
    // between overlapping and clear. Round only the finished layout.
    let x=p.x,y=p.y-offset*z
    if(x<14||x>innerWidth-14)return
    const half=Math.ceil(g.measureText(text).width/2)+6
    // Riding into a town from the far gate often puts the classroom
    // under the day clock. Move its single sign down by the front step.
    if(mode==='lesson'){
      x=Math.min(innerWidth-half-6,Math.max(half+6,x))
      if(y<100)y=p.y+34*z+12
    }
    if(y<45||y>innerHeight-12)return
    if((sign||!local&&mode==='quiet')&&(x-half<4||x+half>innerWidth-4))return
    if(local){
      for(let i=0;local.some(u=>Math.abs(u.x-x)<half+(u.half??32)&&Math.abs(u.y-y)<(sign?23:18));i++){
        if(i>=3||y<63)return
        y-=18
      }
      local.push({x,y,half})
      paint(x,y,half,text,color,sign)
      return
    }
    const box={left:x-half,right:x+half,top:y-15,bottom:y+(sign?6:4)}
    if(mode==='quiet'){
      quietLabel(g,box,()=>{
        g.save()
        g.font=font;g.textAlign='center';g.textBaseline='alphabetic'
        paint(x,y,half,text,color,sign)
        g.restore()
      })
      return
    }
    for(let i=0;!labelFits(used,box);i++){
      if(i>=3||y<69)return
      y-=24;box.top-=24;box.bottom-=24
    }
    used.push(box)
    paint(x,y,half,text,color,sign)
  }
  g.save()
  g.font=font;g.textAlign='center'
  if(!local)g.textBaseline='alphabetic'
  const contract=j.wealth?.princes.merchants.find(w=>w.contract!==undefined)
  if(contract){
    const cue=escortCue(contract,v.creatures)
    const at=visibility(f,0,cue.target)===2&&cargoAnchor(cue,screen(cue.target),screen(h),z)
    if(at){
      g.save()
      g.translate(Math.round(at.x),Math.round(at.y))
      const half=cargoRibbon(g,cue.state,cue.action,reduced?0:f.tick,at.pointer,at.below)
      g.restore()
      if(local)for(const dy of [-13,13,at.below?-24:24])local.push({x:at.x,y:at.y+dy,half})
      else used.push({left:at.x-half,right:at.x+half,top:at.y-34,bottom:at.y+34})
    }
  }
  if(j.founded)for(const house of j.road?.bells??[]){
    if(visibility(f,0,house)!==2)continue
    const label=bellLabel(f,house,watching)
    if(label)name(house,label,'#ffdf82',house.stage===1?90:129)
  }
  const lever=bridgeAction(f)
  if(!watching&&lever)name({x:MID.x+(h.x<MID.x?-1:1)*(BANK+29),y:lever.y-58},lever.action,'#ffe488',72)
  const raid=j.road?.watch,bandit=raid?.thief??raid?.grab?.id
  if(bandit!==undefined){
    const m=v.creatures.find(p=>p.id===bandit&&p.hp)
    if(m&&visibility(f,0,m)===2)name(m,raid!.thief!==undefined?say('Stolen cargo','失窃货物'):say('Plundering!','劫掠中！'),'#ffc664',58)
  }
  deadSigns(g,f,screen,z,name)
  if(watching && j.discoveries.includes('drum')){
    for(const m of v.creatures){
      if(m.id===t.horde?.mountain)name(m,say('Old Mountain','古山巨象'),'#ffe588',168)
      if(m.id===t.horde?.drum)name(m,say('War drummer','战鼓手'),'#ffcb8a',43)
    }
  }
  // A runner can be a screen away before the last spark reaches them.
  // Keep the exact gains with the hero, independent of the pinned story.
  const gift=j.supplies
  if (gift && !watching && f.tick-gift.at>=66 && f.tick-gift.at<214) {
    const age=f.tick-gift.at-66, p=screen(h)
    const y=Math.round(p.y-Math.max(74,61*z)-(reduced?10:Math.min(21,age*.62)))
    const rows=[
      gift.hp ? [say('HP +','生命 +')+gift.hp,'#8fffc6'] : undefined,
      gift.horn ? [say('Horn +','号角 +')+gift.horn,'#99eaff'] : undefined,
      [say('Civilization +','文明 +')+gift.points,'#ffdf76'],
    ].filter((r):r is string[]=>!!r)
    const aid=[]
    if (gift.healed.length) aid.push(say('Healed ','治愈 ')+gift.healed.join(' · '))
    if (gift.revived.length) aid.push(say('Revived ','救起 ')+gift.revived.join(' · '))
    g.save()
    g.globalAlpha=Math.min(1,(148-age)/26)
    g.font='900 17px Barlow,"Microsoft YaHei",sans-serif'
    g.lineWidth=4.5;g.lineJoin='round';g.strokeStyle='#111835'
    const widths=rows.map(([label])=>g.measureText(label).width+15)
    const span=widths.reduce((a,b)=>a+b,0)
    const center=Math.round(Math.max(span/2,Math.min(innerWidth-span/2,p.x)))
    let x=center-span/2
    for(const [i,[label,color]] of rows.entries()) {
      const rise=reduced?0:Math.max(0,13-(age-i*6)*.8)
      if (reduced || age>=i*6) {
        g.fillStyle=color
        const cx=Math.round(x+widths[i]/2),cy=Math.round(y+rise)
        g.strokeText(label,cx,cy)
        g.fillText(label,cx,cy)
      }
      x+=widths[i]
    }
    g.font='800 14px Barlow,"Microsoft YaHei",sans-serif'
    g.fillStyle='#c6fff2'
    for(const [i,label] of aid.entries()) {
      g.strokeText(label,center,y-21-i*19)
      g.fillText(label,center,y-21-i*19)
    }
    if(local)for(let i=0;i<=aid.length;i++)local.push({x:center,y:y-i*20})
    else {
      const half=Math.max(span,...aid.map(label=>g.measureText(label).width))/2+5
      used.push({left:center-half,right:center+half,top:y-20-aid.length*20,bottom:y+16})
    }
    g.restore()
  }
  const memory=j.memory
  if(memory&&z>.56){
    const medicine=memory.cart
    if(medicine&&visibility(f,0,medicine)===2){
      name(medicine,reliefName()+' → '+townName(t.towns[medicine.to]),'#a8ffe1',75,true)
      if(medicine.hp<medicine.max){
        const p=screen(medicine)
        g.fillStyle='#10152a';g.fillRect(p.x-22,p.y-70*z,44,6)
        g.fillStyle='#ff957c';g.fillRect(p.x-21,p.y-70*z+1,42*medicine.hp/medicine.max,4)
      }
    }
    // Highlight work completed during this trip when the rider can finally
    // see it. Later, keep ordinary signs local to their own street.
    const arrival=memory.lastVisit!==undefined && f.tick-memory.lastVisit<900
      ?j.reports?.find(e=>e.kind==='memory'&&e.event==='return'&&e.at===memory.lastVisit):undefined
    for(const d of memory.districts){
      const building=d.done===undefined
      const fresh=d.done!==undefined && (f.tick-d.done<900 || arrival?.kind==='memory' && arrival.changes?.includes(d.kind))
      const range=building||fresh?510:222
      if(visibility(f,0,d)!==2||!watching&&dist2(d,h)>range**2)continue
      const title=(building?say('Building ','建设中 · '):fresh?say('New · ','新建 · '):'')+districtName(d.kind)
      const height=building?56:d.kind==='sanctuary'?128:d.kind==='homes'?116:96
      const show=fresh||building?name:ambient
      show(d,title,fresh?'#ffdf84':building?'#fee5b0':'#b3ffe1',height,true)
    }
  }
  // One sign tells the story of this building. Let the first service
  // briefly replace the nameplate instead of stacking another popup.
  function successionSign(line:Succession,life:SettlementLife,place:string,paused:boolean,captain?:string){
    const {heir,mentor,inherited}=line
    if(inherited===undefined)return paused?heir.name+say(' · Lessons paused',' · 暂停学习'):
      say(mentor+' teaches '+heir.name,mentor+' 正在教导 '+heir.name)
    if(line.last!==undefined&&f.tick-line.last<300){
      const first=life.history.find(e=>e.at>=inherited && e.event==='legacy' &&
        e.name===heir.name && e.mentor===mentor && f.tick-e.at<300)
      if(first)return heir.name+' · '+legacyUse(heir.craft,first.count??1)
    }
    if(captain&&f.tick-inherited<900)return say(heir.name+' can cover for '+captain,heir.name+' 可以代替'+captain)
    return f.tick-inherited<900?say(heir.name+' runs the '+place,heir.name+' 接管了'+place):
      heir.name+' · '+place
  }
  if(z>.56)for(const town of t.towns)if(town.life)for(const work of town.life.projects){
    const building=work.done===undefined
    const {line}=work
    const fresh=work.done!==undefined && (f.tick-(line?.inherited??line?.start??work.done)<900 ||
      town.life.returned!==undefined&&f.tick-town.life.returned<900&&town.life.active===work.kind)
    const range=line?660:building||fresh||town.life.trial?510:275
    if(!watching&&dist2(work,h)>range**2 || visibility(f,0,work)!==2)continue
    const status=!building?'':town.life.pause?say('Paused · ','暂停 · '):say('Building ','建设中 · ')
    const title=line?successionSign(line,town.life,workName(work.kind),town.danger||town.life.pause==='occupied'||town.population<5):
      work.lead.name+' · '+status+workName(work.kind)
    const lift=building?80+26*Math.floor(3*work.seconds/work.total):work.kind==='refuge'?100:136
    const mode=line?'lesson':fresh||building?undefined:'quiet'
    name(work,title,line?.inherited!==undefined?'#abffe2':line||fresh?'#ffdf84':building?'#fee5b0':'#b3ffe1',lift,true,mode)
  }
  if(z>.56)for(const hall of j.stewards??[]){
    if(!hall.line||hall.state==='lost'||(!watching&&dist2(h,hall)>660**2)||visibility(f,0,hall)!==2)continue
    const life=t.towns[hall.town].life
    if(!life)continue
    const title=successionSign(hall.line,life,hallName(hall.gift),hall.state!=='working',
      hall.slot===undefined?undefined:hall.name)
    name(hall,title,hall.line.inherited!==undefined?'#abffe2':'#ffdf84',hall.gift==='storm'?133:122,true,'lesson')
  }
  if(z>=.65 && j.wealth)rushNames(f,name,ambient)
  if(z>.72){
    for(const p of t.towns)if(p.salvage && visibility(f,0,p.salvage)===2)
      name(p.salvage,say('Medicine','药箱'),'#a7ffbc',46)
    const l=j.standard
    if(l?.fallen && !l.carried && visibility(f,0,l.fallen)===2)
      name(l.fallen,say('Recover banner','夺回军旗'),'#ffe997',61)
    else if(l && l.captain>=0 && f.armies[0][l.captain]?.hp){
      const vigil=j.pass?.vigil
      const keeper=vigil?.keeper&&vigil.point&&vigil.slot===l.captain
      name(f.armies[0][l.captain],l.name+(keeper?say(' · Keeper of the Pass',' · 守隘者'):''),'#ffe997',85,keeper)
    }
    for(const [k,who] of Object.entries(t.comrades??{})){
      const u=f.armies[0][+k]
      if(u?.hp && (!j.founded || f.tick-j.foundedAt<300 || f.count[0]<16))name(u,who,'#89f5ff',u.kind==='horseBow'?52:36)
    }
    for(const u of t.folk??[])if(u.hp && u.name && (u.role!=='rider' || !j.founded) && visibility(f,0,u)===2){
      const show=u.role==='wanderer'||!j.founded?name:ambient
      show(u,u.name,u.role==='wanderer'?'#ffe298':'#fff2b2',u.role==='rider'||u.name==='Mara'?52:36)
    }
    for(const hall of j.stewards??[]){
      if(hall.line||hall.state==='lost'||dist2(h,hall)>440**2||visibility(f,0,hall)!==2)continue
      const local=memory?.town===hall.town&&hall.gift==='oath'?memory:undefined
      const steward=hall.slot===undefined?local?.successor:hall.name
      const title=(steward?steward+' · ':'')+hallName(hall.gift)
      ambient(hall,title,local?.successor?'#abffe2':'#fff2ad',hall.gift==='storm'?133:122,!!local)
      const resident=local?.successor??local?.apprentice
      if(local&&resident&&resident!=='Mira'&&local.reason!=='danger'&&local.reason!=='lost'&&
        (hall.slot!==undefined||dist2(h,hall)<130**2))
        ambient({x:hall.x-48,y:hall.y+36},resident+(local.successor?say(' · Physician',' · 医师'):say(' · Apprentice',' · 学徒')),'#a9ffe2',32)
    }
    // The same screen-space labels as the party. Never bake these into
    // a zoomed cart or rider, where the text can dwarf the player.
    const travelers=j.wanderers
    for(const u of travelers?.parties??[]){
      if(!u.hp||visibility(f,0,u)!==2)continue
      const queen=travelers?.crown
      const title=u.name==='Garrick'?say('Garrick','加里克'):
        queen?.raised!==undefined&&queen.fallen===undefined?say('Queen Yara','狼后雅拉'):say('Yara','雅拉')
      const height=(u.name==='Garrick'?53:45)+(u.hp<u.hpMax?6:0)
      name(u,(u.pact===undefined?'':'◆ ')+title,u.pact===undefined?'#ffdf83':'#81ffda',height)
    }
    for(const w of t.wagons)if(w.requested&&w.cargo&&visibility(f,0,w)===2)
      name(w,goodName(w.cargo)+' → '+townName(t.towns[w.to]),'#ffe88e',64)
    for(const w of j.wealth?.princes.merchants??[]){
      if(w===contract||w.wait||visibility(f,0,w)!==2)continue
      const danger=w.grab||(!w.good&&w.robbed!==undefined&&f.tick-w.robbed<700)
      const title=danger?(w.good?say('Under attack!','商车遇袭！'):say('Stolen cargo!','货物被劫！')):
        w.name+(w.good&&dist2(h,w)<360**2?' · '+goodName(w.good):'')
      const height=Math.max((w.tier>=2?76:66)+(w.hiring?21:0),hitchLift(w.dir)*(w.tier===3?125:85))
      if(danger)name(w,title,'#ff9581',height)
      else ambient(w,title,'#ffe298',height)
    }
    if(j.heart){
      orchardNames(f,name)
      wolfNames(f,name)
      heartNames(f,reduced,name,ambient)
    }
    if(!j.founded && visibility(f,0,j.home))name(j.home,say('Ruined fort','旧要塞'),'#a2eaff',92)
    for(const w of t.wagons)if(w.escort && visibility(f,0,w)===2){
      const e=w.escort
      if(e.saved || e.lost)continue
      for(const m of v.creatures)if(m.hp && e.hunters.includes(m.id) && visibility(f,0,m)===2){
        const q=screen(m)
        g.fillStyle='#2a193c';g.fillRect(q.x-6,q.y-57*z,12,12)
        g.fillStyle='#ff965f';g.fillRect(q.x-2,q.y-56*z,4,6)
        g.fillStyle='#ffedab';g.fillRect(q.x-2,q.y-56*z+7,4,3)
      }
      const p=screen(w), red=f.tick-e.hit<30
      name(w,say('Escort','护送')+' · '+w.load,red?'#ff6950':'#8affba',72)
      g.fillStyle='#112136';g.fillRect(p.x-26,p.y-z*68,52,6)
      g.fillStyle=red?'#ff6950':'#78ffaf';g.fillRect(p.x-24,p.y-z*68+1,.48*e.integrity,4)
    }
    const cart=t.wagons.find(w=>w.flight)
    if(cart && !watching)name(cart,say('Refugees','难民'),'#ffe8ce',53)
  }
  if(j.ready && !watching && j.seat!==j.town){
    const site=t.towns[j.town]??j.home
    const p=screen(site)
    g.strokeStyle='#fff3a0d9';g.lineWidth=2;g.setLineDash([7,7])
    g.beginPath();g.ellipse(p.x,p.y,PLEDGE_RADIUS*z,PLEDGE_RADIUS*TILT*z,0,0,Math.PI*2);g.stroke()
    g.setLineDash([])
    if(!j.opening)name(h,j.seat<0?say('[F]  Become lord','[F]  成为领主'):say('[F]  Unite towns','[F]  联合城镇'),'#fff294',69)
  }
  const drum=t.horde?.spoils, impact=t.horde?.charge??t.horde?.crush
  if(drum && visibility(f,0,drum)){
    const p=screen(drum)
    g.save()
    g.translate(p.x,p.y+(reduced?0:4*Math.sin(f.tick/14)))
    g.scale(z,z)
    g.fillStyle='#261530';g.fillRect(-15,-23,30,26)
    g.fillStyle='#d53740';g.fillRect(-13,-21,26,22)
    g.fillStyle='#ffda76';g.fillRect(-14,-22,28,6);g.fillRect(-14,-4,28,5)
    for(let i=-10;i<14;i+=6)g.fillRect(i,-16,2,13)
    g.restore()
    if(j.discoveries.includes('drum'))name(drum,say('War drum','战鼓'),'#ffce93',38)
  }
  if(impact) {
    const p=screen(impact), a=t.horde?.charge?0:Math.max(0,f.tick-t.horde!.crush!.at)/54
    g.save()
    const beast=v.creatures.find(m=>m.id===t.horde?.mountain)
    const danger=!a && dist2(h,impact)<205**2
    const radius=(205+48*a)*z
    const ink=danger?'#ff8065':'#ffda86'
    // Double arrow on the incoming side, pointing toward the fixed mark.
    // It stays legible even when the beast is far off screen.
    if(t.horde?.charge && beast && dist2(beast,impact)>170**2){
      const from=screen(beast)
      const step=reduced?0:Math.sin(f.tick/6)*5
      g.save();g.translate(p.x,p.y);g.scale(z,z*TILT)
      g.rotate(Math.atan2((from.y-p.y)/TILT,from.x-p.x))
      g.translate(213+step,0);g.lineJoin='round'
      for(const x of [0,19]){
        g.beginPath();g.moveTo(x+12,-15);g.lineTo(x,0);g.lineTo(x+12,15)
        g.lineWidth=10;g.strokeStyle='#20162a';g.stroke()
        g.lineWidth=5;g.strokeStyle=ink;g.stroke()
      }
      g.restore()
    }
    g.globalAlpha=1-a;g.lineWidth=4;g.strokeStyle=ink
    g.beginPath();g.ellipse(p.x,p.y,radius,radius*TILT,0,0,Math.PI*2);g.stroke()
    if(!reduced)for(let i=0;i<60;i++){
      const r=radius*(.65+.55*a)*((i*97%10)/16+.65)
      g.fillStyle=i%2?'#ff992d':'#fff2b3'
      g.fillRect(p.x+r*Math.cos(i),p.y+r*Math.sin(i)*TILT-160*a*(1-a),5*z,5*z)
    }
    g.restore()
  }
  if(j.envoy){
    const e=j.envoy, p=screen(e), arrived=e.arrived
    const heading=strideHeading(e)
    const dir=heading??((t.towns[j.seat]?.x??h.x)<e.x?Math.PI:0)
    g.save();g.translate(p.x,p.y)
    g.scale(Math.cos(dir)<0?-z:z,z)
    const moving=heading!==undefined
    const {frame}=npc(g,'cavalry',{x:0,y:0,dir:0,seed:e.from,time:f.tick,moving,quiet:reduced,palette:'trade'})
    const bob=moving&&!reduced?-Math.round(Math.sin(frame*Math.PI/2)):Number(frame>=5)
    g.translate(-11,bob)
    g.fillStyle='#18142a';g.fillRect(-1,-51,3,32);g.fillRect(-15,-51,16,11)
    g.fillStyle='#ffda66';g.fillRect(0,-50,1,30);g.fillRect(-14,-50,14,9)
    g.fillStyle='#176078';g.fillRect(-11,-49,10,7)
    g.fillStyle='#fff8d2';g.fillRect(-7,-48,2,5);g.fillRect(-9,-46,6,1)
    g.restore()
    if(!arrived||!j.opening)name(e,arrived?say('Council','议会'):say('Envoy','使者'),'#fff2a6',57)
  }
  for(const pack of t.horde?.packs??[])if(!watching && pack.count && dist2(pack,t.towns[pack.to])>340**2)
    name(pack,say('Orc warband','兽人战团')+' × '+pack.count,'#ffbd82',60)
  g.restore()
}
