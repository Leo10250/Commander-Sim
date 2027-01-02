import { CAMPS, CAMP_HP, SIEGE_RADIUS, dist2, foe, type Frame, type Vec } from '../game/model'
import type { RoadRecord } from '../game/roadRecord'
import { PASS_REACH } from '../game/mountainPass'
import { deliveryCount, roadStatus } from './mountainRoadText'
import { station, type Flag, type WarReport } from '../game/conquest'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { townName } from './frontierText'
import { company } from './standards'
import type { Tale } from './trails'
import { icon } from './icons'
import { invasionCard, invasionGoal } from './invasion'
import { rivalCard } from './rivalIntel'
import { captainTask, hallName } from './stewardText'
import { completed, districtName, duration, waitingFor } from './memoryText'
import { MEMORY_SECONDS } from '../game/townMemory'
import { nearResidents } from '../game/settlementTypes'
import { workName } from './settlementText'

const name=(f:Frame,id:number)=>id<0?say('Home camp','我方主营'):townName(f.basin!.frontier!.towns[id])
const flagName=(flag:Flag)=>({
  orc:say('Orcs','兽人'),rival:say('Rival army','敌国军队'),dead:say('Undead','亡者'),
  ours:say('Your kingdom','我方王国'),free:say('Independent','独立城镇'),
})[flag]
const next=(flag:Flag)=>flag==='dead'?say('Clear the dead, then F at the bell.','击败亡者，靠近黑钟按 F。'):
  say('Defeat the guards and hold the square.','击败守军并占领广场。')
const danger='danger' as const
const gold='gold' as const

// The journal records who captured the keep, even if it changes hands later.
export function victoryText(f:Frame, report?:Extract<RoadRecord,{kind:'victory'}>) {
  const towns=f.basin?.frontier?.towns, realms=f.basin?.journey?.realms
  const town=report?.town===undefined?towns?.find(t=>t.royalCamp):towns?.[report.town]
  const winner=report?.captain??(town&&realms?.otherTowns.includes(town.id)?foe(realms.captain):undefined)
  const other=winner!==undefined&&winner!==realms?.captain
  const capture=!town?say('The rival army has disbanded','敌军已解散'):
    other?say((winner+1)+'P took '+townName(town),(winner+1)+'P 占领了'+townName(town)):
    say(townName(town)+' is yours',townName(town)+'已归我方')
  const freed=report?.freed??0
  const independent=say(freed+(freed===1?' town freed':' towns freed'),freed+' 座城镇独立')
  return {
    title:other||!town?say('Rival defeated','敌国已败'):say('Victory!','大获全胜！'),
    detail:capture+(freed?' · '+independent:''),
  }
}
const breach=()=>say('Move a ground soldier inside the ring or destroy the camp’s last stronghold.',
  '让地面士兵进入圆环，或摧毁主营最后一座据点。')

export function warNotice(f:Frame,e:WarReport){
  if(e.kind==='siege'){
    if(e.state==='sighted')return {title:say('Rival camp sighted','发现敌方主营'),tone:gold,
      detail:say('Marked on your map · Tab to send troops','地图已标记 · 按 Tab 派兵')}
    return e.state==='breached'?{title:say('Rival camp exposed','敌方主营已暴露'),tone:gold,
      detail:say('Strike the camp while the ring is open','趁防线失守时攻击主营')}:
      {title:say('Rival defenses restored','敌营防线恢复'),detail:breach()}
  }
  const title=name(f,e.town)
  if(e.kind==='territory'){
    if(e.flag==='ours')return {title:title+say(' · Your flag is flying',' · 已升起我方旗帜'),tone:gold,
      detail:say('The square is yours. Tab to station a squad.','广场已归我方。按 Tab 派兵驻守。')}
    const road=e.route!==undefined?say('Supply road cut · ','补给道路中断 · ')+name(f,e.route)+' ↔ '+title:undefined
    return {title:(e.home?say('Lost ','失守 · '):say('New flag · ','易帜 · '))+title+' · '+flagName(e.flag),
      tone:danger,detail:road??next(e.flag),extra:road?next(e.flag):undefined}
  }
  if(e.state==='held')return {title:title+say(' held',' · 守住了'),tone:gold,
    detail:(e.squad?company(e.squad)+' · ':'')+flagName(e.foe)+(e.town<0?say(' driven from camp.','已撤离主营。'):say(' driven from the square.','已撤离广场。'))}
  return {title:flagName(e.foe)+' → '+title,tone:danger,
    detail:e.from!==undefined?say('Marching from ','出兵地点 · ')+name(f,e.from):say('Defend the flag or send a squad with Tab','保卫旗帜或按 Tab 派兵'),
    extra:e.route!==undefined?say('Supply road at risk · ','补给道路告急 · ')+name(f,e.route)+' ↔ '+title:undefined}
}

// This guided journey is only for the local checkpoints. The same town
// develops during ordinary Solo without taking over a chosen destination.
function ashwickGoal(f:Frame):Tale|undefined{
  const b=f.basin!,j=b.journey!,m=j.memory!
  const [red,ash]=b.frontier!.towns,mark=townName(ash)
  const hall=j.stewards?.find(p=>p.town===ash.id && p.gift==='oath')
  const base={kind:'kingdom' as const,target:'ashwick',status:say('The town remembers','小镇的记忆'),
    mark,action:'captain',radius:275,place:ash,
    story:say('Aldric can teach a local healer in Ashwick. Once the apprentice qualifies, recall him and ride out. The residents will keep building. Visit the lodge to see what they accomplished.',
      '奥尔德里克可以在灰烬镇培养一名医师。学徒出师后召回他，一起出城。居民会自行建设城镇，回到疗愈所看看他们的成就。')}
  if(ash.owner!==0||ash.orcs)return {...base,action:'pledge',title:say('Recover ','收复')+mark,
    hint:say('Free the square to resume work','解放广场，恢复建设')}
  if(ash.danger)return {...base,title:say('Defend ','守卫')+mark,hint:say('Work resumes when safe','安全后复工')}
  const explore={...base,place:red,mark:townName(red),action:undefined}
  if(!m.successor){
    if(hall?.slot===undefined)return {...base,title:hall?say('Resume the lessons','恢复教学'):say('Give Aldric a town','任命奥尔德里克'),
      hint:mark+say(' · F to appoint Aldric',' · 按 F 任命奥尔德里克')}
    if(hall.state!=='working')return {...base,title:hall.name+' · '+mark,hint:captainTask(hall,m)}
    return {...explore,title:m.apprentice?say('Aldric teaches ','学医 · ')+m.apprentice:
      m.departed?say('Explore the roads','探索商路'):say('Ride toward ','前往')+townName(red),
      hint:m.apprentice?say('Until graduation · ','距出师 · ')+duration(hall.seconds):captainTask(hall,m)}
  }
  if(m.independent===undefined)return {...base,title:say(m.successor+' is ready',m.successor+'已出师'),
    hint:say('F in town · Recall Aldric','城内按 F · 召回奥尔德里克')}
  const latest=m.districts.filter(d=>d.done!==undefined).at(-1)
  if(latest && (m.lastVisit??0)>=latest.done!){
    if(f.tick-m.lastVisit!>18*60)return
    return {...base,place:undefined,title:m.successor+' · '+mark,
      hint:say('F to visit · ','按 F 拜访 · ')+districtName(latest.kind)}
  }
  if(latest && m.departed!==undefined)return {...base,title:say('Return to ','返回')+mark,
    hint:m.successor+' · '+districtName(latest.kind)}
  if(latest){
    if(f.tick-latest.done!>18*60)return
    return {...base,title:districtName(latest.kind)+' · '+mark,hint:say('Visit the lodge · F','拜访疗愈所 · F')}
  }
  return {...explore,title:m.departed?say('Explore the roads','探索商路'):say('Ride toward ','前往')+townName(red),
    hint:waitingFor(m)||m.successor+' · '+districtName('homes')+' · '+duration(MEMORY_SECONDS.homes-m.seconds)}
}

function apprenticeGoal(f:Frame):Tale|undefined{
  const b=f.basin!,[red,ash]=b.frontier!.towns
  if(!ash.life?.successionTrial||!red.life?.successionTrial||red.owner!==0||ash.owner!==0)return
  const hall=b.journey!.stewards?.find(v=>v.town===red.id&&v.gift==='volley')
  const home=ash.life.projects[0]?.line,yard=hall?.line
  if(!hall||!yard||!home)return
  const hero=f.heroes[0],atYard=nearResidents(hero,red,[hall]),atHome=nearResidents(hero,ash)
  const learned=yard.inherited!==undefined,back=ash.life.returned
  if(learned&&home.inherited!==undefined&&back!==undefined&&f.tick-back>30*60)return
  const visiting=red.life.visited===undefined||!learned
  const target=visiting?red:ash
  const pupil=atYard?yard:atHome?home:visiting?yard:home
  const pause=hall.state!=='working'&&!learned
  const name=townName(target)
  const title=atHome||atYard?pupil.mentor+' → '+pupil.heir.name:
    (visiting?say('Visit ','拜访'):say('Return to ','返回'))+name
  const hint=atHome||atYard?say('F · Talk to ','F · 交谈 · ')+pupil.heir.name:
    pupil.heir.name+' · '+(visiting?hallName(hall.gift):workName('refuge'))
  const status=atYard&&!learned?pause?hall.slot===undefined?say('B → Captain · Reappoint ','B → 队长 · 重新任命')+yard.mentor:
    say('Lessons paused','暂停授课'):say('Trained in ','出师还需 ')+duration(yard.total-yard.seconds):
    atYard&&hall.slot!==undefined?say('B → Captain · Safe to recall','B → 队长 · 可放心召回'):
    visiting?say('Next · ','下一站 · ')+name:
    home.inherited===undefined?ash.danger?say('Lessons paused · ','暂停授课 · ')+name:
      home.heir.name+say(' · Ready in ',' · 出师还需 ')+duration(home.total-home.seconds):
    atHome?say('B → Residents · Town history','B → 居民 · 城镇历史'):say('Return to ','返回')+name
  return {kind:'kingdom',target:'apprentices',title,hint,status,action:'residents',mark:name,
    place:nearResidents(hero,target,[hall])?undefined:target,radius:260,
    story:say('Ask both pupils how they met their teachers. When the yard is in good hands you can recall its captain.',
      '问问两位学徒是如何结识师傅的。等学徒能独立管理弓术场后，就能召回队长了。')}
}

function settlementGoal(f:Frame):Tale|undefined{
  const [red,ash]=f.basin!.frontier!.towns
  const road=red.life,home=ash.life
  if(!road?.trial||!home?.trial||red.owner!==0||ash.owner!==0)return
  const sawWatch=road.visited!==undefined,hero=f.heroes[0]
  const target=sawWatch?ash:red, name=townName(target)
  const work=target.life!.projects[0]
  if(!work)return
  const here=nearResidents(hero,target)
  const finish=home.returned
  if(finish!==undefined&&f.tick-finish>25*60)return
  const localTown=nearResidents(hero,ash)?ash:nearResidents(hero,red)?red:undefined
  const local=localTown?.life!.projects[0]
  const task=workName(work.kind)
  const state=target.danger?say('Paused during attack','遇袭暂停'):
    work.done===undefined?duration(work.total-work.seconds):say('Open','已开放')
  return {kind:'kingdom',target:'settlements',status:say('Living settlements','城镇众生'),
    action:'residents',mark:name,radius:260,place:here?undefined:target,
    title:local&&localTown?townName(localTown)+' · '+local.lead.name:
      sawWatch&&work.done===undefined?say('Explore the roads','探索商路'):sawWatch?say('Return to ','返回')+name:say('Visit ','前往')+name,
    hint:local?say('F · Ask about ','F · 询问')+workName(local.kind):task+' · '+state,
    story:say('No captains here. Meet the people who chose what to build. Visit both towns and see how the raid and the rescue changed them.',
      '无人任职队长。拜访两地居民，看看袭击和救援如何改变了他们的生活。')}
}

export function passTrail(f:Frame):Tale|undefined{
  const v=f.basin!,j=v.journey!,s=j.pass
  if(!s)return
  if(s.forge){
    const town=v.frontier!.towns[s.forge.town]
    const road=s.road
    if(f.partner&&(!j.pledged.includes(town.id)||town.orcs)){
      return {kind:'kingdom',target:'pass',place:town,radius:160,
        title:say('Reclaim ','夺回')+townName(town),mark:townName(town),
        hint:s.tradeOnly?say('The trading post is occupied','商站已被占领'):say('The forge is occupied','锻炉已被占领'),
        story:say('Reclaim the town to resume travel and trade.','夺回城镇后可恢复旅行和贸易。')}
    }
    const watch=s.vigil
    if(watch&&watch.phase!=='held'&&watch.cleared===undefined){
      const blocked=watch.phase==='lost',offer=watch.phase==='offer'
      const mark=say('Frosthaven road','霜港商路')
      const hint=offer?say('F · Choose a defense','F · 选择防御方案'):
        blocked?say('Drive the raiders off the road','赶走商路上的敌人'):
        watch.order==='delegate'?watch.name+' · '+watch.left+'/'+watch.sent:
        watch.order==='lead'?say('You lead the defense','亲自率军防守'):say('Wagon unguarded','商车无人保护')
      return {kind:'kingdom',target:'pass',place:watch,radius:170,mark,hint,
        title:blocked?say('Reopen the road','打通商路'):offer&&!watch.fallen?watch.name+say(' asks for command',' 请命出战'):mark,
        story:say(watch.foes+' raiders threaten the wagon to '+townName(town)+'.',watch.foes+' 名敌兵威胁着通往'+townName(town)+'的商路。')+' '+hint}
    }
    if(road&&road.phase!=='waiting'&&(!road.trips||road.guest&&road.settled===undefined)){
      const arrival=road.phase==='return'||road.phase==='climb'
      const place=road.stopped?town:road.stall
      const passenger=road.guest&&road.settled===undefined?road.guest+' · ':''
      return {kind:'kingdom',target:'pass',place,radius:140,action:arrival?'forge':undefined,
        title:passenger+townName(town)+say(' · Trading post',' · 商站'),mark:townName(town),
        hint:road.stopped?roadStatus(road):arrival?dist2(f.heroes[0],place)<140**2?
          say('F · Inspect the new stall','F · 查看新货摊'):say('Visit the new stall','前往新货摊'):
          say('Watch for the wagon flag','留意商车上的旗子'),
        story:roadStatus(road)+say('. The wagon travels on its own. Visit Frosthaven again from town or the pass.','。商车自行往返。可从城镇或山隘重返霜港村。')}
    }
    const h=f.heroes[0],gate=town.owner!==0||dist2(h,s.gate)<dist2(h,s.forge)
    const place=gate?s.gate:s.forge,radius=gate?PASS_REACH:145
    return {kind:'kingdom',target:'pass',action:'pass',place,radius,
      mark:gate?say('Mountain pass','山隘'):s.tradeOnly?say('Trading post','商站'):say('Ancient forge','远古锻炉'),
      title:say('Frosthaven ↔ ','霜港村 ↔ ')+townName(town),
      hint:dist2(h,place)<=radius**2?j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined?
        say('Dismount to visit Frosthaven','请先下坐骑再前往霜港村'):say('F · Visit Frosthaven','F · 重返霜港村'):
        s.road?roadStatus(s.road):say('Visit the town or pass','前往城镇或山隘'),
      story:(s.tradeOnly?say('Visit Frosthaven from the trading post or pass. Liv runs the Sunsteel wagons.','从商站或山隘重返霜港村。莉芙负责日钢商路。'):
        say('Visit Frosthaven from the forge or pass. Liv runs the Sunsteel wagons. Your forge trains armored infantry.','从锻炉或山隘重返霜港村。莉芙负责日钢商路。锻炉可训练重甲步兵。'))+
        (s.road?' '+roadStatus(s.road)+' · '+deliveryCount(s.road.deliveries):'')}
  }
  const near=dist2(s.gate,f.heroes[0])<=PASS_REACH**2
  if(s.tradeOnly)return {kind:'kingdom',target:'pass',action:'pass',place:s.gate,radius:PASS_REACH,
    title:say('Trade with Frosthaven','与霜港村通商'),mark:say('Mountain pass','山隘'),
    hint:near?say('F · Choose a trading post','F · 选择商站'):say('Go to the mountain gate','前往山门'),
    story:say('The other kingdom won the forge. Choose a town to receive Sunsteel from Frosthaven.',
      '另一王国赢得锻炉。你可以选择一座城镇，接收来自霜港村的日钢。')}
  return {kind:'kingdom',target:'pass',action:'pass',place:s.gate,radius:PASS_REACH,
    title:say('Beyond the Mountain Pass','越过山隘'),mark:say('Mountain pass','山隘'),
    hint:near?j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined?say('Dismount at the gate','请先下坐骑'):
      say('F · Choose your expedition','F · 选择远征队'):say('Travel to the mountain gate','前往山门'),
    story:j.realms?say('Both kingdoms can trade. The kingdom that lands the final blow on the Forgemaster wins Forgeheart and the ancient forge.',
      '两国都可通商。对铸造大师打出最后一击的王国获得熔炉之心和远古锻炉。'):
      s.foothold?say('Frosthaven is free. Regroup in the square, defeat the Last Forgemaster and bring the ancient forge home.',
      '霜港村已解放。在广场集结，击败最后的铸造大师，把远古锻炉带回家乡。'):
      say('Light the beacon, take the bridge and liberate Frosthaven. Your towns can send troops and medicine before you face the Last Forgemaster.',
      '点燃烽火，夺回大桥，解放霜港村。迎战最后的铸造大师之前，家乡可以派出援军与药车。')}
}

export function campaignGoal(f:Frame):Tale{
  const v=f.basin!,known=v.teams[0].sightedAt!==undefined
  const j=v.journey!
  const support=j.banners?.support
  if(support?.trial&&!j.conquest?.invasion){
    const block=support.blocks[0]
    const column=support.columns.find(c=>c.town>=0)
    const road=block??column
    if(road){
      const from=name(f,road.town)
      const title=block?block.patrol?say('Patrol on the road','巡逻队已出发'):say('Reopen the road','打通道路'):
        say('Reinforcements','援军在路上')
      const hint=block?block.patrol?say('Keep exploring or help fight','继续探索或支援巡逻队'):
        block.canPatrol?say('Tab → Army → Dispatch patrol','Tab → 军队 → 派出巡逻队'):say('Clear the road yourself','亲自清除路障'):
        say('Your soldiers are on their way','士兵正在赶来')
      return {kind:'kingdom',target:'connected',title,hint,mark:from,
        status:from+' · '+road.count+(block?say(' waiting',' 人等待'):say(' marching',' 人增援')),
        story:say('Towns keep watch and send spare troops to you. Clear the road or send a patrol. You can keep exploring while they fight.',
          '各镇留下守军，并派出援军。你可以亲自打通道路，也可以派出巡逻队后继续探索。')}
    }
  }
  if(!j.conquest?.invasion){
    const visit=apprenticeGoal(f)??settlementGoal(f)
    if(visit)return visit
  }
  if(j.memory?.trial && !j.conquest?.invasion){
    const path=ashwickGoal(f)
    if(path)return path
  }
  if(j.captainTrial && !j.conquest?.invasion){
    const [red,ash]=v.frontier!.towns,post=j.stewards?.find(q=>q.town===ash.id)
    if(ash.owner===0 && !ash.orcs && (!post?.returned || f.tick-post.returned<600 && post.slot!==undefined && !ash.danger)){
      const base={kind:'kingdom' as const,target:'captain',status:say('Life in the kingdom','王国日常')}
      if(post?.slot===undefined)return {...base,place:ash,mark:townName(ash),radius:280,action:'captain',
        title:say('Appoint a captain','任命队长'),hint:townName(ash)+say(' · F to choose Aldric',' · F 选择奥尔德里克'),
        story:say('Leave Aldric in charge of the town. He will build a Healing Lodge and train local guards.','任命奥尔德里克留守，建设疗愈所并训练守卫。')}
      if(post.returned)return {...base,mark:townName(ash),action:'captain',
        title:post.name+' · '+hallName(post.gift),hint:say('F to visit · B to manage towns','按 F 查看 · 按 B 管理城镇'),
        story:say('Your captain can keep developing the town while you explore. Check the post in Towns or call your companion back.','探索时，队长会继续建设城镇。可在城镇页面查看进展或召回同伴。')}
      const back=post.awaySince!==undefined && (post.stage>0 || ash.danger)
      const waiting=post.state==='away'||post.state==='wounded'
      const place=back||waiting?ash:red
      return {...base,place,mark:townName(place),radius:260,action:place===ash?'captain':undefined,
        title:waiting?post.name+' · '+townName(ash):back?say('Return to ','返回')+townName(ash):
          post.awaySince!==undefined?say('Explore the roads','探索商路'):say('Ride toward ','前往')+townName(red),
        hint:back&&!ash.danger?post.name+' · '+hallName(post.gift):captainTask(post),
        story:say('Ride out with your party and return when the hall opens. B → Captain shows progress while you travel.','与伙伴出发，等设施建好后再回来。途中可按 B 查看队长的进度。')}
    }
  }
  const road=j.pass?.road
  const watch=j.pass?.vigil
  if(watch&&watch.phase!=='held'&&watch.cleared===undefined){
    if(!j.conquest?.invasion&&(watch.order==='lead'||watch.phase==='lost'))return passTrail(f)!
  }else if(j.pass&&!j.conquest?.invasion&&(j.pass.forge?f.tick-j.pass.forge.built<30*60||
    road&&road.phase!=='waiting'&&!road.trips&&!road.stopped:
    dist2(j.pass.gate,f.heroes[0])<520**2))return passTrail(f)!
  if(j.peaceAt!==undefined)return {kind:'kingdom',target:'peace',title:say('Rival defeated','敌国已败'),
    mark:say('Kingdom','王国'),hint:say('B · Manage towns','B · 管理城镇'),
    story:say('The rival army has disbanded. Keep exploring and growing your kingdom.','敌军已解散，可以继续探索和经营。')}
  const win=say('Capture the rival camp to claim it as a town. Protect your home camp.',
    '攻下敌营即可接管王城。守住我方主营。')
  const base={kind:'kingdom' as const,target:'conquest',status:say('War for the kingdom','王国战争')}
  if(!known){
    const market=!!visibility(f,0,v.sites[1])
    const squad=v.teams[0].squads.findIndex(q=>q?.searching&&q.mission!=='return')
    return {...base,place:v.journey!.conquest!.search??v.sites[1],title:say('Find the rival camp','寻找敌方主营'),
      mark:market?say('Search area','搜索区域'):say('Market road','集市之路'),
      hint:squad>=0?company(squad+1)+say(' scouting · Tab for orders','正在侦察 · Tab 下令'):
        market?say('Scout beyond the market','侦察集市周边'):say('Market road · Tab to send scouts','沿商路前进 · Tab 派兵侦察'),
      story:win+' '+say('Traders put the rival camp near the far market. Explore the marked area or send a squad with Tab.','商人说敌营就在远方集市附近。亲自探索标记区域或按 Tab 派遣小队侦察。')}
  }
  const place=CAMPS[1],live=visibility(f,0,place)===2
  const exposed=live&&f.exposed[1]
  const mark=say('Rival camp','敌方主营')
  return {...base,place,radius:SIEGE_RADIUS,mark,
    title:!live?say('March on the rival camp','进军敌方主营'):exposed?say('Capture the camp','攻占敌营'):say('Break the camp shield','攻破敌营护盾'),
    hint:!live?say('Last sighting · Tab to attack','上次目击处 · 按 Tab 进攻'):exposed?
      mark+' · '+f.camps[1]+' / '+CAMP_HP:say('3 Charge · Soldiers in the inner ring','3 冲锋 · 派地面士兵进入内圈'),
    story:win+' '+(!live?say('Return to check the defenses.','返回查看防线。'):exposed?
      say('Keep ground troops inside the ring while you strike the camp.','让地面部队在圆环里坚守，趁机攻击主营。'):
      say('The rival still has ground troops and a stronghold. ','敌人仍有地面士兵和据点。')+breach())}
}

export function posted(f:Frame,at:Vec){
  const squads=f.basin!.teams[0].squads
  const i=squads.findIndex(q=>q&&q.left>0&&q.mission!=='return'&&station(q,at))
  return i>=0?i+1:0
}

function formationName(f:Frame,id:number){
  const q=f.basin!.teams[0].squads[id-1]
  const response=f.basin!.journey?.conquest?.rival?.initiative?.active.find(r=>
    !r.side&&r.group===id&&r.ordered===q?.ordered&&r.slot===q.captain)
  return response?.name??company(id)
}

export function campaignCard(f:Frame,path?:Tale){
  const v=f.basin!,j=v.journey!
  if(j.conquest?.invasion)return invasionCard(f,j.conquest.invasion)
  if(!path)return ''
  if(path.target?.startsWith('partner-company/'))return '<span class="road-steps">'+say('Co-ruler · ','共治者 · ')+path.hint+
    '</span><strong>'+path.title+'</strong><small>'+path.story+'</small>'
  if(path.target==='peace')return '<strong>'+path.title+'</strong><small>'+path.hint+'</small>'
  if(path.target?.startsWith('memorial/'))return '<span class="road-steps">'+say('In Their Memory','铭记英魂')+
    '</span><strong>'+path.title+'</strong><small>'+path.hint+'</small><small class="war-status">'+path.status+'</small>'
  const rival=j.conquest?.rival
  if(rival&&(path.kind==='rival'||rival.trial&&path.target==='conquest'))return rivalCard(f,rival,path)
  if(path.target==='pass')return '<span class="road-steps">'+say('III · The Age of Exploration','第三章 · 探索时代')+
    '</span><strong>'+path.title+'</strong><small>'+path.hint+'</small>'
  if(path.target==='connected')return '<span class="road-steps">'+say('A connected kingdom','王国相连')+'</span><strong>'+
    path.title+'</strong><small>'+path.hint+'</small><small class="war-status">'+path.status+'</small>'
  if(path.target==='apprentices')return '<span class="road-steps">'+say('Who takes over?','谁来接班？')+'</span><strong>'+
    path.title+'</strong><small>'+path.hint+'</small><small class="war-status">'+path.status+'</small>'
  if(path.target==='settlements'){
    const [red,ash]=v.frontier!.towns
    const site=red.life!.visited===undefined?red:ash
    const work=site.life!.projects[0]
    const detail=site.danger?say('Defend ','守卫')+townName(site):
      site===red?say('Next · Visit ','接着前往')+townName(red):
      work.done===undefined?townName(ash)+say(' · Ready in ',' · 还需 ')+duration(work.total-work.seconds):
      nearResidents(f.heroes[0],ash)?say('B → Residents · Town history','B → 居民 · 城镇历史'):
      say('Return to ','返回')+townName(ash)
    return '<span class="road-steps">'+say('Living settlements','城镇众生')+'</span><strong>'+path.title+
      '</strong><small>'+path.hint+'</small><small class="war-status">'+detail+'</small>'
  }
  const tour=path.target==='captain'
  const local=path.target==='ashwick'?j.memory:undefined
  const stage=local?(local.independent!==undefined?(completed(local,'homes')?2:1):local.successor?2:local.founder?1:0):
    tour?(path.action!=='captain'?1:j.stewards?.some(q=>q.town===1 && q.slot!==undefined)?2:0):
    v.teams[0].sightedAt===undefined?0:visibility(f,0,CAMPS[1])===2&&f.exposed[1]?2:1
  const steps=local?local.independent!==undefined?[say('Recall','召回'),say('Ride out','出发'),say('Return','返回')]:
    [say('Appoint','任命'),say('Teach','教学'),say('Recall','召回')]:
    tour?[say('Appoint','任命'),say('Ride out','出发'),say('Return','返回')]:
    [say('Scout','侦察'),say('Breach','破防'),say('Destroy','摧毁')]
  const markers=steps.map((n,i)=>`<i class="${i===stage?'now':i<stage?'done':''}">${n}</i>`).join(icon('arrow'))
  const front=warFronts(f)[0],total=j.conquest!.fronts.length+j.conquest!.lost.length
  const post=front&&posted(f,front.place!)
  const note=front?front.title+(total>1?' +'+(total-1):'')+' · '+(post?formationName(f,post):'Tab'):
    local?say('B → Captain · Check on Ashwick','B → 队长 · 查看灰烬镇'):
    say('Home camp','我方主营')+' · '+f.camps[0]+' / '+CAMP_HP
  return `<span class="road-steps">${markers}</span><strong>${path.title}</strong><small>${path.hint||path.mark}</small>`+
    `<small class="war-status ${front?'alarm':''}">${note}</small>`
}

export function battleAlert(f:Frame){
  const v=f.basin!,j=v.journey!,war=j.conquest
  if(!war)return
  if(f.exposed[0])return {title:say('Home camp exposed','我方主营已暴露'),tone:danger,
    art:icon('hold'),detail:f.camps[0]+' / '+CAMP_HP+say(' HP · Drive them out of the ring!',' 生命 · 把敌人赶出圆环！')}
  const pack=v.frontier!.horde?.packs.find(p=>p.progress>0&&j.pledged.includes(p.to))
  if(pack&&pack.progress>=(j.afterlife?.moon?.siege??0))return {tone:danger,art:icon('hold'),
    title:name(f,pack.to)+say(' is falling','即将沦陷')+' · '+Math.floor(pack.progress*100)+'%',
    detail:say('Stop the orcs · Get into the square!','阻止兽人 · 进入广场！')}
  if(j.afterlife?.moon?.siege)return
  // The invasion has its own live banner. Never repeat it as a timed alert.
  if(war.invasion?.stage==='battle')return
  const a=war.fronts.find(q=>q.foe!=='dead'&&!(q.foe==='rival'&&q.town===war.invasion?.town)&&
    (f.tick-q.since<360||q.engaged!==undefined&&f.tick-q.engaged<300))
  if(!a)return
  const place=v.frontier!.towns[a.town]??CAMPS[0],id=posted(f,place)
  const title=flagName(a.foe)+(a.from===undefined?'':say(' from ','来自')+name(f,a.from))+' → '+name(f,a.town)
  const detail=id?formationName(f,id)+say(' assigned · Tab to reinforce','已派出 · 按 Tab 增援'):
    a.town<0?say('Protect your camp or send a squad with Tab','保卫主营或按 Tab 派兵'):
    say('Hold the square or send a squad with Tab','守住广场或按 Tab 派兵')
  return {title,detail,art:icon('hold'),tone:danger,
    extra:a.route!==undefined?say('Road at risk · ','道路告急 · ')+name(f,a.route)+' ↔ '+name(f,a.town):undefined}
}
export function warFronts(f:Frame):Tale[]{
  const v=f.basin!,j=v.journey!,war=j.conquest
  if(!war)return []
  const defense=invasionGoal(f)
  const list:Tale[]=defense?[defense]:[]
  for(const a of war.fronts){
    if(defense&&a.foe==='rival'&&a.town===war.invasion!.town)continue
    const place=v.frontier!.towns[a.town]??CAMPS[0],mark=name(f,a.town)
    const id=posted(f,place),foe=flagName(a.foe)
    const reason=a.town<0?say('If this camp falls, you lose.','主营若失守，王国将灭亡。'):
      a.route!==undefined?say('Supply road at risk · ','补给道路告急 · ')+name(f,a.route)+' ↔ '+mark:say('Hold the square to keep the town.','守住广场，保住城镇。')
    const origin=a.from===undefined?foe:foe+say(' from ','来自')+name(f,a.from)
    const order=id?formationName(f,id)+say(' assigned','已派出'):say('Tab · Send a squad','Tab · 派出小队')
    list.push({kind:'front',target:'defend/'+a.town+'/'+a.foe,mark,place,radius:a.town<0?SIEGE_RADIUS:145,
      title:say('Defend ','保卫')+mark,hint:foe+' · '+order,
      story:origin+' → '+mark+'\n'+reason+'\n'+order})
  }
  for(const t of war.lost){
    const mark=name(f,t.town)
    list.push({kind:'front',target:'reclaim/'+t.town,mark,place:v.frontier!.towns[t.town],radius:145,
      title:say('Reclaim ','收复')+mark,hint:next(t.flag),
      story:say('Last banner · ','上次目击的旗帜 · ')+flagName(t.flag)+'\n'+next(t.flag)})
  }
  return list
}
