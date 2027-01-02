import { academyBonus, runeTime, runes, canStudy, recharge, researching, starDamage, reach, outlet, type StarOrder, type StarAge } from '../game/starAge'
import { getQuestHint } from '../game/starQuest'
import { dist2, type Frame } from '../game/model'
import { say } from '../i18n'
import { moonTown, preloadDistrict, townWorks, townDefense, townNetwork, townForts } from './starDistrict'
import { networkDesk, networkEvent, watching } from './starNetworkUI'
import { fortTown } from '../game/starFort'
import { selectFort, type FortSelection } from './starFortUI'
import { networkCamera } from './starNetworkCamera'
import './starNetwork.css'
import { bindQueueDrag, paintPlans, worksDesk, workStatus, recapText, workEvent } from './starWorkUI'
import { districtStep, loadMoonwell, streetQuality, streetView } from './moonwell'
import { towerTicks } from '../game/starStreet'
import { combatArt } from './combatIcons'
import { icon } from './icons'
import type { SkillBar } from './skills'
import './star.css'
import './starWorks.css'
import { townTitle, type TownPage } from './starDefenseUI'
import './starDefense.css'

export type StarAction=StarOrder|'pause'|'resume'|'restart'
const picture=(name:string)=>import.meta.env.BASE_URL+'star-age/'+name+'.png'
const face=(id:number,era=1)=>`<i aria-hidden="true" class="st-face" style="background-image:url('${picture('portraits')}');background-position:${id*50}% ${(era-1)*100}%"></i>`
const touch=()=>matchMedia('(pointer:coarse)').matches
const key=(code:string)=>`<kbd>${code}</kbd>`
const eraName=(v:StarAge)=>v.era===1?say('Advance · Age I → II','文明晋升 · 古代 → 工械时代'):say('Age II · Tidal magic','工械时代 · 引潮水廊')
const planName=(v:StarAge)=>v.plan==='watch'?say('East gate','东门守阵'):say('High garden','高田药圃')
const journal=(id:string,label:string,cls='',disabled=false)=>`<button type="button" data-star="${id}" class="${cls}" ${disabled?'disabled':''}>${label}</button>`

function policySwitch(id:'auto'|'consent'|'construction'|'repair'|'local'|'exchange',checked:boolean,title:string,description:string){
  return `<label class="st-switch">
    <input type="checkbox" role="switch" data-star-${id} aria-label="${title}" ${checked?'checked':''}>
    <span><b>${title}</b><small>${description}</small></span>
    <span class="st-state" aria-hidden="true"><span class="when-off">${say('Off','关')}</span><span class="when-on">${say('On','开')}</span><i></i></span>
  </label>`
}
const delegation=(checked:boolean)=>policySwitch('auto',checked,say('Delegate advancement quests','委托晋升任务'),
  say('Your people complete advancement quests for you.','部下替你完成晋升任务。'))
const advancement=(checked:boolean)=>policySwitch('consent',checked,say('Automatic advancement','自动晋升'),
  say('Enter the next age automatically when ready, without confirmation.','达到晋升条件后自动进入下一个时代，无需你确认。'))
const automaticBuilding=(checked:boolean)=>policySwitch('construction',checked,say('Automatic building','自动建设'),
  say('The town chooses and builds projects, prioritizing your orders.','王国自动选择并建造工程，优先完成你的安排。'))

export function starLobby(){
  if(moonTown)loadMoonwell()
  else preloadDistrict()
  if(townWorks)return `<div class="st-scene wk-scene"><img alt="" src="${picture('council')}">
    <div><small>${say('MAGIC    /    AGE I → AGE II','魔法文明　 /　 古代 → 工械时代')}</small>
    <h1>${townForts?say('Defend the three towns','魔法王国 · 三城守望'):townNetwork?say('The three towns','魔法王国 · 三城商路'):say('Redwake · The first city','赤帆营 · 第一座王城')}</h1>
    <p>${townForts?say('Select a gate or wall, watch a breach and send a crew to rebuild.','指定一处城门或墙段引敌来袭，看守军迎战，用本城建材修复破口。'):townNetwork?say('Connect Redwake with Ashwick and Westforge. Bring home goods and new skills.','从灰木村运来月果，请西炉城的工匠到王城传授铆接术。'):say('Raise the sky canal to unlock Nova in Age II.','修成引潮水廊，晋升工械时代，解锁星爆。')}</p></div></div>
    <div class="wk-policies">${delegation(false)}${advancement(false)}</div>
    <div class="st-starts wk-start">
    <button data-act="start" data-star-start="lead">${face(0)}<span><b>${townForts?say('Inspect the defences','查看三城防线'):townNetwork?say('Manage three towns','规划三座城镇'):say('Plan your capital','规划王城')}</b>
    <small>${townForts?say('Ashwick and Westforge have walls and guards. Build the capital walls in the Build tab.','灰木村和西炉城已有城墙和守军。王城的环城石墙由你安排建造。'):townNetwork?say('Choose a project, dispatch a wagon and ride along. Automation starts off.','点选城镇安排建设，派出车队后可跟车。自动化默认关闭。'):townDefense?say('Build, post guards and defend against raids while you explore.','安排建设，任命队长。你远征时，驻军会自主守城。'):say('Choose your first project. Turn on automatic building anytime to let the town take over.','由你决定先建什么。想交给王国时，随时可以开启「自动建设」。')}</small></span><span aria-hidden="true">→</span></button></div>
    <div class="st-foot"><span>${say('B Build   ·   V Town view   ·   O Council','B 建设　·　V 观城　·　O 议会与任务')}</span><span>${say('Local chapter · No saves','本地短篇　·　不读写存档')}</span></div>`
  return `<div class="st-scene"><img alt="" src="${picture('council')}">
    <div><small>${say('MAGIC   /   AGE I → AGE II','魔法文明　 /　 古代 → 工械时代')}</small>
    <h1>${say('The first rising tide','星泉初明')}</h1>
    <p>${say('Build a sky canal and run water through it twice to reach Age II and unlock Nova.','修建引潮水廊，让河水越过屋脊。两次通水后即可晋升工械时代，解锁法术「星爆」。')}</p></div></div>
    ${advancement(false)}
    <div class="st-starts">
    <button data-act="start" data-star-start="lead">${face(0)}<span><b>${say('Lead the expedition','亲自率队')}　→</b>
    <small>${say('Complete the tasks yourself to advance faster.','亲自完成任务，更快晋升文明。')}</small></span></button>
    <button data-act="start" data-star-start="realm">${face(2)}<span><b>${say('Delegate to the realm','委托王国')}　→</b>
    <small>${say('Your people handle the tasks while you explore. You can take over anytime.','部下替你完成任务。你可以自由探索，随时接手。')}</small></span></button></div>
    <div class="st-foot"><span>${moonTown?say('V · Watch the town grow    B · Build the tower    O · Council','V 观城　·　B 建造箭塔　·　O 议会与任务'):touch()?say('Tap Council to take over anytime','点议会随时交接，进度保留'):say('O · Open council and take over anytime','O 打开议会　·　随时交接，进度保留')}</span><span>${say('Local chapter · No saves','本地短篇　·　不读写存档')}</span></div>`
}

function streets(v:StarAge){
  return [
    say('Coronation · Thatched hall and footpaths','封王 · 草顶议会与乡间土路'),
    say('Sage found · Blue tiles and paving stones','贤者授艺 · 蓝瓦新居与铺路石'),
    say('Core delivered · Guildhall and new uniforms','晶核归城 · 星盘会堂与蓝钢军装'),
    v.plan==='watch'?say('Trials · East gate ward','水廊试流 · 东门结界'):say('Trials · Irrigated herb garden','水廊试流 · 药圃灌溉'),
    say('Age II · Observatory and crystal bridge','第二时代 · 新月议会与晶石桥'),
  ][districtStep(v)]
}

function book(v:StarAge){
  return {
    leaf:[say('Leaf charm','药叶符'),say('Restore up to 65 HP every 6s.','受伤后每 6 秒恢复最多 65 点生命。')],
    bell:[say('Step chime','听步铃'),say('Reveal the guardian’s health from afar.','远程感知遗迹守卫剩余生命。')],
    wind:[say('Wind knot','藏风结'),say('Widen your star spell from 140 to 200.','星环半径从 140 扩至 200。')],
    ember:[say('Ember lamp','余烬灯'),say(`Light the lanes. Spell damage rises to ${195+academyBonus(v)}.`,`点亮道路，星环伤害升至 ${195+academyBonus(v)}。`)],
    flow:[say('Borrow current','借流术'),say('Lift river water into the high channel.','把河水引上高处，供水廊使用。')],
    seal:[say('Stone seal','定形印'),say('Anchor the water in midair with the core.','用晶核固定拱顶，托起悬空水道。')]
  }
}
const stepOf=(v:StarAge)=>v.era===2?5:['mentor','core','craft','trial','ready'].indexOf(v.phase)
function chapters(v:StarAge){
  const patrol=v.captain?.replace(/[<>&]/g,'')??say('Patrol','远征队')
  return [
    [say('Seek the sage','寻访贤者'),v.mentorBy?v.mentorBy==='hero'?say('You learned Borrow Current directly from Esen.','你从伊森处直接学会了借流术。'):patrol+say(' brought the lesson home.','带回了借流术的口诀。'):say('Esen teaches how to lift the river to the canal. Go yourself to learn it instantly.','水廊高过河面。亲访南林的伊森，直接学会引水上行的借流术。')],
    [say('Take the core','夺回晶核'),v.coreBy?v.coreBy==='hero'?say('You mastered the seal on delivery.','你亲送晶核，直接掌握了定形印。'):patrol+say(' delivered the core.','把晶核送回议会。'):say('The seal anchors the canal. Deliver the guardian’s core yourself to master it.','水廊要靠定形印悬在空中。击败守卫，亲送晶核回城即可学会。')],
    [say('Raise the arches','修筑水廊'),v.plan?say('Water goes to ','水流分配给')+planName(v):say('Combine current and seal. Choose one waterway.','借流术和定形印合用。选一处先供水，另一处暂歇。')],
    [say('Run the water','试流两次'),say('Two tides prove the canal can run alone.','连续两次通水，证明水廊能自行运转。')+` ${Math.min(2,v.pulses)}/2`],
    [say('Proclaim Age II','迈入工械时代'),v.era===2?say('Your realm has advanced.','已晋升，水廊仍在运作。'):say(`Upgrade Starburst to Nova. Deal ${500+academyBonus(v)} damage every 1.5s.`,`星环升级为星爆，造成 ${500+academyBonus(v)} 伤害，冷却缩短到 1.5 秒。`)]
  ]
}

function direction(f:Frame,v:StarAge){
  const h=f.heroes[0],q=v.quest,m=v.phase==='mentor',byTeam=v.auto||q.carrier==='group'
  const a=byTeam&&q.carrier!=='hero'&&q.group?q.group:h
  const p=m?q.mentor:q.carrier==='hero'&&v.auto&&q.group?q.group:q.carrier?v:q.drop??q.stone
  const dx=p.x-a.x,dy=p.y-a.y
  const d=Math.round(Math.hypot(dx,dy)/10)*10
  const arrow=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]
  return d<100?say('Nearby','已抵达'):arrow+' '+d
}

function now(f:Frame,v:StarAge){
  const q=v.quest,team=q.group?.name?.replace(/[<>&]/g,'')??say('Patrol','远征队')
  const group=v.auto||q.carrier==='group'
  if(v.phase==='mentor'||v.phase==='core'){
    const goal=getQuestHint(q,v.phase)
    const npc=f.basin!.creatures.find(m=>m.id===q.guardian)
    const health=v.tech.includes('bell')&&npc?.hp?say(' · HP ',' · 生命 ')+Math.ceil(npc.hp/npc.max*100)+'%':''
    const d=direction(f,v)
    if(group&&!q.group)return [say('Mustering the patrol','召集远征队'),say('A free soldier will head out. Recall a squad if all are busy.','由空闲士兵出发。若无人可派，可召回部队或亲自接手。')]
    switch(goal){
      case 'find':return [say('Find Esen','南林 · 寻访伊森')+'　'+d,group?team+say(' is seeking the spell that lifts water to the canal.',' 正向伊森求教，学会把河水引上水廊。'):touch()?say('Follow the gold trail. Esen teaches you to lift water to the canal.','沿金色路标靠近伊森，学会把河水引上水廊。'):say('Follow the gold trail with WASD. Esen can lift water to the canal.','用 WASD 沿金色路标找伊森，学会把河水引上水廊。')]
      case 'fight':return [say('Win the core','夺取守卫的晶核')+'　'+d,group?team+say(' fights for the core to anchor the canal',' 正夺取晶核，用它托住水廊')+health:touch()?say('Hold Attack. Tap Starburst near the guardian.','用晶核托住水廊。按住攻击，点星环，躲开红圈')+health:say('Close in. Hold J to attack, Y for a starburst. Dodge the red circle.','用晶核托住水廊。按住 J 攻击，Y 施法，躲开红圈')+health]
      case 'retrieve':return [say('Collect the core','拾取晶核')+'　'+d,group?say('Patrol collecting the core.','远征队正在收集晶核。'):say('Touch the floating crystal to carry it.','走近发光的晶核即可携带。')]
      case 'return':return [say('Return to Redwake','送回赤帆营')+'　'+d,q.carrier==='group'?team+say(' is bringing the core home.',' 正护送晶核回城。'):v.auto?say('Meet the patrol to hand over your core.','你携带着晶核。与小队会合即可交接。'):say('Deliver the core yourself to master the seal without waiting.','亲自把晶核送回议会，直接学会定形印，托住水廊。')]
    }
  }
  if(v.phase==='craft'){
    if(!v.plan)return [say('Allocate the river','把河水引向哪里？'),v.auto?say('Council favors the garden. Open to override.','议会将选药圃。打开议会可改派东门。'):say('Council awaits your choice. Grow herbs or defend the gate.','议会待命。选择药圃疗伤，或东门抗敌。')]
    const missing=(['flow','seal'] as const).filter(k=>!v.tech.includes(k)).map(k=>book(v)[k][0])
    return [planName(v),missing.length?say('Council studies before water can flow · ','议会掌握后即可通水 · ')+missing.join('、'):say('The canal is ready to run.','水廊即将通水。')]
  }
  if(v.phase==='trial')return [planName(v)+say(' · Flow ',' · 试流 ')+v.pulses+'/2',dist2(f.heroes[0],outlet(v))<180**2?touch()?say('Tap Starburst to speed up the flow.','点星环注入星力，加快试流。'):say('Y channels your spell into the canal, saving 2s.','按 Y 向水廊注入星力，加快本次试流。'):say('Two flows unlock Age II. Cast by the gold marker to speed this up.','两次通水后即可晋升。到金色路标处施法可加速。')]
  if(v.phase==='ready')return [say('The realm is ready','工械时代已就绪'),v.consent?say('The council is preparing the proclamation.','议会即将宣布晋升。可撤回授权。'):say('Both flows succeeded. Advance to unlock Nova or stay in Age I.','两次通水成功。确认晋升即可解锁星爆，也可以继续留在古代。')]
  return [say('Starburst → Nova','星环已升级为星爆'),(touch()?say('Tap Nova','点星爆'):say('Press Y','按 Y'))+say(` to hit nearby foes for ${starDamage(v)} damage. Cooldown 1.5s.`,` 轰击周围敌人，造成 ${starDamage(v)} 伤害。冷却 1.5 秒。`)]
}

function choices(v:StarAge){
  if(v.phase!=='craft'&&!v.live)return ''
  const option=(k:'garden'|'watch',title:string,desc:string)=>journal(k,`<b>${v.plan===k?'✓ ':''}${title}</b><small>${desc}</small>`,v.plan===k?'selected':'',v.plan===k)
  return `<div class="st-options">${option('garden',say('Feed the high garden','灌溉西侧药圃'),say('Heal in town and grow fruit. Full store? Charge a spell instead. Gate off.','治疗城中的你，月果 +1。满仓改存星露，命中时伤害 +250。东门停阵。'))}
    ${option('watch',say('Protect the east gate','守卫东门'),say('Blast nearby foes and raise a ward. Irrigation stops.','张开结界，轰击门外敌人。药圃停水。'))}</div>`
}

function permission(v:StarAge){
  return `<section class="st-policy">${!v.plan?delegation(v.auto):''}${advancement(v.consent)}</section>`
}

function results(v:StarAge){
  const ledger=[planName(v),say('Flows ','通水 ')+v.pulses]
  if(v.harvest)ledger.push(say('Fruit +','月果 +')+v.harvest)
  if(v.nectar)ledger.push(say('Dew ','星露 ')+v.nectar+say(' · +250 on hit',' · 命中 +250'))
  if(v.healing)ledger.push(say('Restored ','治疗 ')+v.healing)
  if(v.repelled)ledger.push(say('Hits ','守阵命中 ')+v.repelled)
  if(v.plan==='watch'&&!v.repelled)ledger.push(say('Gate ward active','东门结界已展开'))
  return '<div class="st-results">'+ledger.join('　·　')+'</div>'
}

function townTools(f:Frame,v:StarAge){
  if(!v.street)return ''
  const seconds=v.towerAt===undefined?undefined:Math.ceil((towerTicks+v.towerAt-f.tick)/60)
  const tower=seconds===undefined?say('Build east tower','建东桥箭塔'):
    seconds>0?say('Building tower · ','箭塔施工中 · ')+seconds+'s':say('Tower on guard','箭塔已值守')
  const note=seconds===undefined?say('An archer guards the bridge after 7s.','7 秒后弓手上岗，自动攻击来敌。'):seconds>0?
    say('Construction resumes when you close the council.','返回游戏后继续施工。'):say('The archer fires at nearby enemies.','弓手自动攻击附近的敌人。')
  const camera=streetView.wide?say('Follow ruler','跟随君主'):say('Town view','观城')
  return `<h3>${say('Redwake','赤帆营')}</h3><div class="st-options">
    ${journal('panorama',`<b>${camera} ${key('V')}</b><small>${streetView.wide?say('Return to your hero.','回到君主身边。'):streets(v)}</small>`)}
    ${v.works?journal('works',`<b>${say('Town construction','城镇建设')} ${key('B')}</b><small>${workStatus(v,f.tick)}</small>`):
      journal('tower',`<b>${tower} ${seconds===undefined?key('B'):''}</b><small>${note}</small>`,'',seconds!==undefined)}
    </div>`
}

function starSpell(skills:SkillBar,send:(o:StarAction)=>void){
  const button=document.createElement('button')
  button.type='button'
  button.className='skill'
  button.dataset.skill='star'
  button.dataset.star='cast'
  button.setAttribute('aria-describedby','skill-info')
  button.innerHTML=`<span class="skill-art">${combatArt('magic')}</span><span class="shade"></span><b></b><i></i><span class="skill-name"></span>${key('Y')}`
  const shade=button.querySelector<HTMLElement>('.shade')!
  const title=button.querySelector<HTMLElement>('.skill-name')!
  const badge=button.querySelector('b')!
  // Normal skills use held inputs. This spell sends one chapter order per cast.
  button.onpointerdown=e=>{e.preventDefault();e.stopPropagation()}
  button.onclick=e=>{
    e.stopPropagation()
    if(button.getAttribute('aria-disabled')!=='true')send('cast')
  }
  skills.addSpell(button)
  let previous=''
  return (f:Frame,v:StarAge)=>{
    const duration=recharge(v),remaining=Math.max(0,v.castAt+duration-f.tick)
    const locked=!f.heroes[0].hp||!!f.heroes[0].back
    const cooldown=Math.ceil(remaining/6)/10
    if(remaining||button.dataset.state==='cooling')shade.style.transform='scaleY('+remaining/duration+')'
    const state=locked?'locked':remaining?'cooling':'ready'
    const power=starDamage(v),radius=reach(v)
    const tag=[state,cooldown,power,radius,v.nectar,v.phase].join('/')
    if(tag===previous)return
    previous=tag
    const name=v.era===1?say('Starburst','星环'):say('Nova','星爆')
    title.textContent=name
    badge.textContent=remaining?String(cooldown):''
    button.dataset.state=state
    button.dataset.era=String(v.era)
    button.setAttribute('aria-disabled',String(state!=='ready'))
    button.setAttribute('aria-label',name+' · Y')
    button.dataset.heading='Y · '+name
    button.dataset.status=locked?say('Unavailable','暂不可用'):remaining?cooldown+'s':say('Ready','已就绪')
    button.dataset.help=say('Damage nearby enemies and raise a ward. ','攻击身边敌人并展开结界。')+
      say('Damage ','伤害 ')+power+(v.nectar?say(' + 250 dew',' + 250 星露'):'')+say(' · Radius ',' · 半径 ')+radius+
      say(' · Cooldown ',' · 冷却 ')+duration/60+'s'+
      (v.phase==='trial'?say(' · Cast at the outlet to speed the trial.',' · 在出水口施放可加快试流。'):'')
  }
}

function council(f:Frame,v:StarAge,celebrate:boolean){
  const [title,note]=now(f,v),n=stepOf(v),active=researching(v),labels=book(v)
  const close='<button type="button" class="st-close" data-star="close" aria-label="'+say('Close','关闭')+'">×</button>'
  if(celebrate)return `<div class="st-victory"><img alt="" src="${picture('festival')}">${close}
    <div><small>${say('AGE II   /   REDWAKE','第二时代　 /　 赤帆营')}</small>
    <h1>${say('Age II · Nova unlocked','工械时代 · 解锁星爆')}</h1>
    <p>${v.consent?say('The council proclaimed the new age.','议会宣告王国晋升。'):say('Your proclamation echoes across the river.','你的诏令传遍河谷。')}${say('Water now flows above the streets.','水流越过屋脊，沿街亮起星灯。')}</p>
    <div class="st-cast">${[0,1,2].map(i=>face(i,2)).join('')}<span>${touch()?say('Tap Nova','点星爆'):say('Press Y to cast Nova','按 Y 释放星爆')}${say(` · ${starDamage(v)} damage every 1.5s`,` · 范围伤害 ${starDamage(v)}，冷却 1.5 秒`)}<br>${v.mage==='joined'?say('A mage joined your company.','一名法师加入你的部队。'):v.mage==='trained'?say('An archer trained as a mage.','一名弓手转职为法师。'):say('The canal runs without you.','水廊已能独立运转。')}</span></div>
    ${journal('dismiss',say('Return to the realm','回到王国')+'　→','st-primary')}</div></div>`
  const timeline=chapters(v).map(([name,what],i)=>`<li class="${n===i?'current':n>i?'done':''}"><span>${n>i?'✓':i+1}</span><div><b>${name}</b> <em>${n===i?say('Now','当前'):n>i?say('Done','完成'):say('Next','待办')}</em><small>${what}</small></div></li>`).join('')
  const tech=(required:boolean)=>runes.filter(k=>(k==='flow'||k==='seal')===required).map(k=>{
    const [name,desc]=labels[k],done=v.tech.includes(k),locked=!canStudy(v,k)
    const status=done?say('✓ Learned','✓ 已掌握'):locked?(k==='seal'?say('Core','需晶核'):say('Sage','需贤者')):active===k?say('Studying ','研究中 ')+Math.floor(v.study/runeTime*100)+'%':say('Prioritize','优先研究')
    return journal(k,`<b>${name}</b><em>${status}</em><small>${desc}</small>`,done?'done':active===k?'selected':'',done||locked||active===k)
  }).join('')
  return `<div class="st-desk">
    <div class="st-head" style="--hall:url('${picture(v.era===2?'festival':'council')}')">${face(v.auto?2:0,v.era)}<div><small>${eraName(v)}　/　${say('Paused','已暂停')}</small><h2>${say('Redwake · Sky canal','赤帆议会 · 引潮水廊')}</h2></div>
    ${close}</div>
    <div class="st-columns"><div class="st-path"><ol>${timeline}</ol>
    ${journal('retry',say('Replay this chapter…','重新选择开局…'),'st-retry')}</div>
    <div class="st-main">
    <div class="st-brief">${face(1,v.era)}<div><b>${title}</b><small>${note}</small></div></div>
    ${v.phase==='ready'?journal('ascend',say('Proclaim Age II now','宣布晋升 · 进入工械时代')+'　→','st-primary'):''}
    ${v.live?results(v):''}${choices(v)}
    ${v.era===1?permission(v):journal('review',say('Revisit the ceremony','回看晋升庆典'),'st-primary')}
    ${townTools(f,v)}
    <h3>${say('Required for the canal','修筑水廊所需的法术')}</h3>
    <div class="st-tech">${tech(true)}</div>
    <details class="st-studies"><summary>${say('Other council studies','议会的其他研究')}　<small>${say('Optional · automatic','自动研究，不影响晋升资格')}</small></summary>
      <div class="st-tech">${tech(false)}</div></details>
    ${active?`<small class="st-research-note">${say('Council studying ','议会正在研究「')+labels[active][0]+say('. Pick a priority to transfer progress.','」。可改选优先研究的法术，已有进度保留。')}</small>`:''}
    </div></div>
    <div class="st-bottom">${journal('close',say('Resume','继续游戏')+'　'+key('O'),'st-primary')}</div>
    </div>`
}

// Keep buttons mounted as the patrol moves. A changing distance or cooldown
// must never consume a click or steal keyboard focus.
function mount(root:HTMLElement,send:(o:StarAction)=>void,skills:SkillBar){
  const el=document.createElement('section')
  el.id='star-hud'
  el.classList.toggle('with-works',townWorks)
  el.innerHTML=`<div class="st-salute" role="status">${say('Age II · Nova unlocked','工械时代 · 解锁星爆')}<small></small></div>
    <button data-star="fold" aria-expanded="true" class="st-top"><span></span><i></i></button>
    <button type="button" data-star="quest" class="st-info" aria-haspopup="dialog">
      <span class="st-steps"></span><span class="st-goal"></span><span class="st-next"></span>
    </button>
    ${journal('council',icon('book')+'<span>'+say('Council','议会')+'</span>'+key('O'),'st-council')}
    ${townWorks?journal(townForts?'town-desk':townNetwork?'network':'works',icon('create')+'<span>'+(townNetwork?say('Towns','城镇'):say('Build','建设'))+'</span>'+key('B'),'st-council wk-launch')+
      '<button class="wk-notice" data-star="history" aria-live="polite" hidden></button>':''}
    ${moonTown?`${townNetwork?'<button class="st-town-change" data-star="cycle-town"></button>':'<div class="st-town-change"></div>'}${journal('panorama',key('V')+' '+say('Follow ruler','跟随君主'),'st-return')}
    <label class="st-density" title="${say('Higher settings smooth fine details but may reduce frame rate. Also applies when following the ruler.','提高倍率让建筑边缘更平滑，也更耗显卡。跟随君主时同样生效。')}">${say('Detail','画质')}
      <select data-star="detail"></select>
    </label>`:''}
    <dialog aria-label="${say('Council','议会')}" class="st-modal"></dialog>`
  root.querySelector('#road-hud')!.append(el)
  const dialog=el.querySelector('dialog')!
  const cancelDrag=bindQueueDrag(dialog,send)
  const quality=el.querySelector<HTMLSelectElement>('[data-star=detail]')
  let previousScale=''
  if(quality){
    quality.onkeydown=e=>e.stopPropagation()
    quality.onchange=()=>{
      streetView.quality=Number(quality.value)
      quality.blur()
    }
  }
  const spell=starSpell(skills,send)
  const open=()=>dialog.showModal()
  let page:TownPage='works', workKey='',firstFrame=true, noticeKey='',noticeEnd=0
  let from=1,to=0,selection:FortSelection|undefined
  const chosenTown=()=>page==='network'?from:page==='defense'&&selection?selection.town:0
  const watch=(id:number,trip?:number)=>{
    networkCamera.town=id
    networkCamera.trip=trip
    streetView.wide=el.classList.toggle('st-panorama',true)
    if(dialog.open)close()
  }
  const close=()=>{
    cancelDrag()
    if(frame.basin?.starAge?.phase==='festival')send('dismiss')
    if(dialog.querySelector('.wk-records')&&frame.basin?.starAge?.works?.recap)send('works:read')
    dialog.close()
    send('resume')
  }
  dialog.onchange=e=>{
    const input=e.target
    if(!(input instanceof HTMLInputElement))return
    if(input.hasAttribute('data-star-auto'))send(input.checked?'realm':'lead')
    if(input.hasAttribute('data-star-consent'))send(input.checked?'ratify':'hold')
    if(input.hasAttribute('data-star-repair')){
      if(selection)send(input.checked?`fort:auto:${selection.town}`:`fort:manual:${selection.town}`)
      else send(input.checked?'defense:auto':'defense:manual')
    }
    if(input.hasAttribute('data-star-construction'))send(input.checked?'works:auto':'works:manual')
    if(input.hasAttribute('data-star-local'))send(input.checked?'net:auto':'net:manual')
    if(input.hasAttribute('data-star-exchange'))send(input.checked?'net:trade':'net:stop')
  }
  const plans=(tab:TownPage=townForts?(firstFrame?'defense':page):townNetwork?'network':'works')=>{
    const v=frame.basin!.starAge!, w=v.works!
    const d=w.defense,g=d?.guard
    if(v.forts&&!selection)selection=selectFort(v,v.forts.towns[1].id)
    const local=selection&&fortTown(v,selection.town)
    const key=[tab,from,to,selection?.town,selection?.part,v.forts?.revision,v.network?.revision,w.auto,...w.queue,w.current?.kind,w.done.length,w.kit,frame.tick,
      w.nextRaid,d?.auto,d?.repair?.site,g?.count,g?.candidate,g?.captain,g?.mode].join('/')
    if(dialog.open&&dialog.querySelector('.wk-desk')&&workKey===key)return
    cancelDrag()
    const active=document.activeElement
    const editing=dialog.open&&!!dialog.querySelector('.wk-desk')&&page===tab
    const button=editing&&active instanceof HTMLButtonElement?active:undefined
    const row=button?.closest<HTMLElement>('[data-row]')?.dataset.row
    const selector=editing&&active instanceof HTMLInputElement?(tab==='network'?(active.hasAttribute('data-star-local')?'[data-star-local]':'[data-star-exchange]'):tab==='defense'?'[data-star-repair]':'[data-star-construction]'):
      button?.dataset.project?`[data-project="${button.dataset.project}"]`:
      row?`[data-row="${row}"] [data-step="${button!.dataset.step}"]:enabled`:
      button?.dataset.star?'[data-star="'+button.dataset.star+'"]':''
    const scroll=editing?dialog.scrollTop:0
    page=tab
    workKey=key
    dialog.setAttribute('aria-label',townTitle(page))
    const repairs=local?policySwitch('repair',local.auto,say('Local auto repair','本城自动修复'),
      say('After battle, pay from local supplies to repair damage.','战后使用本城建材，优先修复破口。')):d?policySwitch('repair',d.auto,say('Automatic repairs','自动修复'),
      say('Spend materials after battle, starting with the most damaged site.','战后自动消耗建材，优先修复受损最重的建筑。')):''
    const n=v.network
    const network=n&&page==='network'?networkDesk(n,frame.tick,from,to,
      policySwitch('local',n.auto,say('Local construction','地方自动建设'),
        say('Ashwick and Westforge choose their own projects.','灰木村和西炉城自行安排工程，优先执行你的选择。'))+
      policySwitch('exchange',n.trade,say('Automatic exchange','自动运输与传艺'),
        say('Send teachers and surplus goods. Keep capital materials.','派出导师和富余特产，保留王城建材。'))):''
    dialog.innerHTML=worksDesk(v,frame.tick,automaticBuilding(w.auto),page,repairs,network,selection)
    if(!dialog.open){skills.close();send('pause');open()}
    if(selector){
      const focus=dialog.querySelector<HTMLElement>(selector)??(row&&(
        dialog.querySelector<HTMLElement>(`[data-row="${row}"] button:enabled`)||
        dialog.querySelector<HTMLElement>(`[data-project="${row}"], .wk-queue button:enabled, .st-bottom button`)))
      if(focus)focus.focus({preventScroll:true})
    }
    dialog.scrollTop=scroll
    if(tab==='works'||tab==='network'||tab==='defense'&&v.forts){
      const content=dialog.firstElementChild
      const paint=()=>{
        if(dialog.open&&dialog.firstElementChild===content&&paintPlans(dialog,v.era))
          setTimeout(paint,150)
      }
      paint()
    }
  }
  const townAction=(action:'tower'|'panorama')=>{
    const v=frame.basin!.starAge!
    if(!v.street)return false
    if(action==='tower'){
      if(v.works){plans();return true}
      if(v.towerAt!==undefined)return true
      send('tower')
    }else{
      if(!streetView.wide&&v.network){watch(0);return true}
      streetView.wide=el.classList.toggle('st-panorama')
    }
    if(dialog.open)close()
    return true
  }
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onkeydown=e=>{
    e.stopPropagation()
    if(e.code==='Escape'&&cancelDrag()){e.preventDefault();return}
    if(dialog.querySelector('.wk-desk')&&(e.code==='KeyB'||e.code==='KeyV')){
      e.preventDefault()
      if(!e.repeat){
        if(e.code==='KeyV'&&frame.basin?.starAge?.network)watch(chosenTown())
        else if(e.code==='KeyV'&&!streetView.wide)townAction('panorama')
        else close()
      }
      return
    }
    if((e.code==='KeyV'||e.code==='KeyB')&&dialog.querySelector('.st-desk')){
      if(!e.repeat)townAction(e.code==='KeyV'?'panorama':'tower')
      return
    }
    if(e.code==='KeyO'||e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)close()
    }
  }
  el.onpointerdown=e=>e.stopPropagation()
  let frame:Frame,previous='',wasReady=false
  const render=(festival=false)=>{
    dialog.setAttribute('aria-label',say('Council','议会'))
    dialog.innerHTML=council(frame,frame.basin!.starAge!,festival)
    dialog.scrollTop=0
    if(dialog.open)dialog.querySelector('button')?.focus({preventScroll:true})
  }
  el.onclick=e=>{
    e.stopPropagation()
    const btn=(e.target as Element).closest('button')
    const action=btn?.dataset.star
    if(!action||btn?.disabled)return
    if(!btn?.closest('.wk-queue,.wk-grid'))btn?.blur()
    const v=frame.basin!.starAge!
    if(v.forts){
      if(action==='town-desk'){plans();return}
      if(action.startsWith('district-')||action==='locate-raid'){
        selection=selectFort(v,action==='locate-raid'?v.forts.focus:Number(action.slice(9)))
        plans('defense')
        return
      }
      if(action.startsWith('segment-')&&selection){
        selection.part=Number(action.slice(8))
        plans('defense')
        return
      }
      if(action.startsWith('fort:raid:')&&selection){
        send(action as StarOrder)
        watch(selection.town)
        return
      }
      if(action==='defense'&&btn?.classList.contains('wk-notice')){
        selection=selectFort(v,btn.dataset.town?Number(btn.dataset.town):v.forts.focus)
      }else if(action==='defense'&&btn?.classList.contains('wk-threat'))selection=selectFort(v,v.forts.focus)
      else if(action==='defense'&&(page==='works'||page==='network'))selection=selectFort(v,v.forts.towns[0].id)
    }
    if(v.network){
      const n=v.network
      if(action==='cycle-town'){
        watch(n.towns[(n.towns.findIndex(t=>t.id===networkCamera.town)+1)%n.towns.length].id)
        return
      }
      if(action==='watch-town'){watch(chosenTown());return}
      if(action.startsWith('follow-')){
        const p=n.trips.find(t=>t.id===Number(action.slice(7)))
        if(p)watch(p.to,p.id)
        return
      }
      if(action.startsWith('from-')||action.startsWith('to-')){
        const id=Number(action.split('-')[1])
        if(action.startsWith('from-')){
          if(to===id)to=from
          from=id
        }else to=id
        plans('network')
        return
      }
    }
    if((action==='network'&&v.network)||action==='works'||action==='history'||(action==='defense'&&v.works?.defense)){
      if(action!=='history'&&dialog.querySelector('.wk-records')&&v.works?.recap)send('works:read')
      plans(action)
      return
    }
    if(action==='watch-town'){
      if(streetView.wide)close()
      else townAction('panorama')
      return
    }
    if(action.includes(':')){send(action as StarOrder);return}
    if(action==='panorama'||action==='tower'){townAction(action);return}
    if(action==='fold'){btn?.setAttribute('aria-expanded',String(!el.classList.toggle('st-fold')));return}
    if(action==='council'||action==='quest'){
      skills.close()
      send('pause')
      render(v.phase==='festival')
      open()
      return
    }
    if(action==='review'){render(true);return}
    if(action==='close'||action==='dismiss'){close();return}
    if(action==='retry'){
      dialog.innerHTML=`<div class="st-ask"><h2>${say('Leave this run?','结束本次试玩？')}</h2><p>${say('This chapter has no saves. Your progress will be lost.','本地短篇不保存进度。将返回加冕议会。')}</p>
        ${journal('restart',say('Restart','重新开局'),'st-primary') }${journal('back',say('Cancel','取消'))}</div>`
      dialog.querySelector<HTMLButtonElement>('[data-star=back]')?.focus()
      return
    }
    if(action==='back'){render();return}
    if(action==='restart'){dialog.close();send('restart');return}
    send(action as StarOrder)
    if(action!=='ascend')close()
  }
  const find=(q:string)=>el.querySelector<HTMLElement>(q)!
  const change=(q:string,text:string)=>{
    const node=find(q)
    if(node.innerHTML!==text)node.innerHTML=text
  }
  const update=(f:Frame)=>{
    frame=f
    const v=f.basin!.starAge!,n=stepOf(v)
    spell(f,v)
    if(v.phase==='festival')change('.st-salute small',(touch()?say('Tap Nova','点星爆'):say('Press Y','按 Y'))+say(' · Area damage ',' · 范围伤害 ')+starDamage(v))
    if(v.works){
      const w=v.works
      if(firstFrame&&!w.auto&&!w.current&&!w.queue.length&&!w.done.length)plans()
      firstFrame=false
      if(dialog.open&&dialog.querySelector('.wk-desk'))plans(page)
      const notice=find('.wk-notice'),launch=find('.wk-launch')
      const news=w.log.find(e=>['raid','siege','breach','restored','lost','built','saved','alarm','assault','broken','disabled','plunder','held','escaped','fixed','rally'].includes(e.event))
      const recap=w.recap
      const home=recap&&(!news||recap.at>=news.at||f.tick-recap.at<360)
      const entry=v.network?.log.find(e=>e.event!=='sent'&&e.event!=='teaching')
      const latest=!home&&entry&&entry.at>(news?.at??0)?entry:undefined
      const tag=latest?'net'+latest.at:home?'back'+recap.at:news?news.event+news.at:''
      if(tag!==noticeKey){
        noticeKey=tag
        notice.dataset.star=latest?'network':w.defense&&!home&&news&&news.event!=='built'?'defense':'history'
        notice.dataset.town=!latest&&!home&&news?.mark?String(news.mark.town):''
        noticeEnd=latest?latest.at+210:home?recap.at+440:news?news.at+210:0
        notice.textContent=latest?networkEvent(v.network!,latest):home?say('Welcome home · ','回城 · ')+recapText(recap):news?workEvent(news):''
      }
      notice.hidden=!tag||dialog.open||f.tick>=noticeEnd||v.phase==='festival'
      launch.classList.toggle('wk-unread',!!recap)
      if(f.tick%15===0||!launch.title)launch.title=workStatus(v,f.tick)
    }
    if(v.street){
      const {limit,scale}=streetQuality(innerWidth,innerHeight)
      if(quality&&previousScale!==String(limit)){
        previousScale=String(limit)
        const available=[1,2,3,4].filter(n=>n<limit).concat(limit)
        quality.innerHTML=available.map(n=>`<option value="${n}">${n}×</option>`).join('')
        quality.value=String(scale)
      }
      if(streetView.wide)change('.st-town-change',v.network?watching(v.network,f.tick):v.works?workStatus(v,f.tick):streets(v))
    }
    const ready=v.phase==='ready'||v.phase==='craft'&&!v.plan||v.phase==='festival'
    if(v.phase!==previous){
      if(v.phase==='festival'){
        if(dialog.open)render(true)
        else if(!v.consent){send('pause');render(true);open()}
      }
      if(ready){el.classList.remove('st-fold');find('.st-top').setAttribute('aria-expanded','true')}
      previous=v.phase
    }
    if(dialog.open){
      // Orders are acknowledged by the paused worker. Keep focus on the switch.
      if(dialog.querySelector('.st-policy')){
        const [title,note]=now(f,v)
        change('.st-brief b',title)
        change('.st-brief small',note)
        const portrait=dialog.querySelector<HTMLElement>('.st-head .st-face')!
        portrait.style.backgroundPositionX=v.auto?'100%':'0%'
      }
      return
    }
    if(f.tick%6!==0&&wasReady===ready&&el.dataset.step===v.phase)return
    wasReady=ready
    el.dataset.step=v.phase
    const [title,note]=now(f,v)
    change('.st-top span',eraName(v)+'　·　'+(n===5?say('Complete','已完成'):(n+1)+'/5'))
    change('.st-steps',Array.from({length:5},(_,i)=>`<i class="${i<n?'done':i===n?'current':''}"></i>`).join(''))
    change('.st-goal',v.era===1&&v.phase!=='ready'?say('Build the sky canal · Unlock Nova','修建引潮水廊 · 晋升解锁星爆'):'')
    change('.st-next',`${face(v.phase==='mentor'?1:v.auto?2:0,v.era)}<span><b>${title}</b><small>${note}</small></span>`)
    const council=find('[data-star=council]')
    const label=v.phase==='festival'?say('Ceremony','庆典'):v.phase==='ready'?say('Advance','晋升'):v.phase==='craft'&&!v.plan?say('Waterway','水路'):say('Council','议会')
    change('[data-star=council] span',label)
    council.classList.toggle('st-primary',ready)
  }
  const press=(code:string)=>{
    if(code==='KeyV'||code==='KeyB')return townAction(code==='KeyV'?'panorama':'tower')
    const target=code==='KeyO'?'council':code==='KeyY'?'cast':''
    if(!target)return false
    root.querySelector<HTMLButtonElement>('[data-star='+target+']')?.click()
    return true
  }
  return {update,press}
}
const panels=new WeakMap<HTMLElement,ReturnType<typeof mount>>()
export function updateStarHUD(root:HTMLElement,f:Frame,send:(o:StarAction)=>void,skills:SkillBar){
  const panel=root.querySelector<HTMLElement>('#star-hud')
  let hud=panel&&panels.get(panel)
  if(!hud){
    hud=mount(root,send,skills)
    panels.set(root.querySelector<HTMLElement>('#star-hud')!,hud)
  }
  hud.update(f)
}
export function starKey(code:string,repeat=false){
  if(!['KeyO','KeyY','KeyB','KeyV'].includes(code))return false
  const el=document.querySelector<HTMLElement>('#star-hud')
  const hud=el&&panels.get(el)
  return !!hud&&(repeat||hud.press(code))
}
