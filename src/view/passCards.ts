import { say,t } from '../i18n'
import { travels,type MountainPass,type PassChoice,type TravelLog } from '../game/mountainPass'
import { dist2,type Frame } from '../game/model'
import { mobileDead } from '../game/afterlife'
import { dayNumber } from '../game/campaignTime'
import { HIGHLAND_WORK_SECONDS } from '../game/settlementTypes'
import { townName,townRank } from './frontierText'
import { escortOffer } from './convoyText'
import { roadDetails } from './mountainRoadText'
import { veteranCouncil } from './veteran'
import { workName } from './settlementText'
import { hallName } from './stewardText'
import { miniFigure } from './basinArt'
import { icon } from './icons'
import { orderButtons } from './orderButtons'
import { mail, onDuty, returnMail } from './passMail'
import { MILITIA } from '../game/passSiege'
import { hostCount } from '../game/skadi'
import { skadiReport } from './skadiOrders'
import { SITES, type PassBattle } from '../game/passBattle'
import { canVisit, trailNearby } from '../game/passExplore'
import { description, fieldNotes, person, trailName } from './passDiscover'
import { below, watches } from '../game/foundry'
import { armyCount, foundryName, officer, watchReport, watchTitle } from './foundryView'
import { localSeat, partnerSeat, playerColor } from './playerColors'

export const chapter=()=>say('III  ·  The Age of Exploration','第三章  ·  探索时代')
const choice=(id:string,key:string,label:string,detail='',art='')=>
  '<button class="ui-button" data-pass="'+id+'">'+art+'<span><b>'+label+'</b>'+(detail?'<small>'+detail+'</small>':'')+
  '</span><kbd class="ui-key">'+key+'</kbd></button>'
const close=(id:string)=>choice(id,'Esc',say('Go back','返回'))
const card=(title:string,body:string,foot:string)=>'<section class="ui-sheet" role="dialog" aria-labelledby="pass-title" aria-modal="true"><header><em>'+
  chapter()+'</em><h2 id="pass-title">'+title+'</h2></header>'+body+'<footer>'+foot+'</footer></section>'

const live=(f:Frame)=>f.partner?say('Live · The battle continues','实时 · 战斗仍在继续'):say('Paused','已暂停')
const march=()=>say('Hold Shift to march with your troops. Running leaves slow units behind.','按住 Shift 随队行军。奔跑会甩开慢兵。')
function crossing(f:Frame,peace=false){
  if(!f.partner)return ''
  const mode=f.basin!.journey!.realms?.mode
  const relation=mode==='war'?say('Rival · PvP on','敌国 · 可互相攻击'):mode?say('Ally','盟国'):say('Co-ruler','共治者')
  const rules=peace?say('You can enter and return separately. The kingdom stays live.','可各自往返，王国仍在运转。'):
    mode?say('Both kingdoms can trade. The final blow against the Forgemaster wins the ancient forge and Forgeheart for your kingdom.',
      '两国均可通商。对铸造大师打出最后一击的王国获得远古锻炉和熔炉之心。'):
      say('You share progress and the forge. Take your own troops and return independently.','共享远征进度和锻炉。各自率领自己的部队，可独立进出。')
  return `<div class="pass-coop"><b style="color:${playerColor(localSeat(f)).ink}">● ${say('You','你')}</b>
    <b style="color:${playerColor(partnerSeat(f)).ink}">◆ ${relation}</b><span>${rules}</span></div>`
}

export function raisedAtHome(f:Frame){
  const dead=f.basin?.journey?.afterlife
  return dead?.allies.filter(u=>mobileDead(u,dead.bells,localSeat(f))).length??0
}
function depart(f:Frame,s:MountainPass){
  const raised=raisedAtHome(f)
  const staying=raised?'<p class="pass-caption">'+say('Raised troops ×'+raised+' stay in the kingdom and still count toward your army limit.','召唤亡军 ×'+raised+' 留在主世界，仍占用王国兵额。')+'</p>':''
  const lineup=s.lineup!,towns=f.basin!.frontier!.towns
  const army=lineup.filter(u=>u.field)
  const names=army.filter(u=>u.name).map(u=>u.name)
  const leaving=(id:PassChoice)=>lineup.filter(u=>travels(u,id)).length
  const make=(id:PassChoice,key:string,label:string,detail:string,sprite:string)=>{
    const n=leaving(id)
    return choice(id,key,label+' · '+n,detail,sprite)
  }
  const left=s.before!.map(town=>{
    const t=towns[town.town]
    const guards=lineup.filter(u=>u.town===town.town&&u.guard&&f.armies[0][u.slot]&&dist2(f.armies[0][u.slot],t)<480**2)
    const captain=guards.find(u=>u.name===town.captain)?.name
    return '<b>'+townName(t)+'</b> '+guards.length+say(' guarding',' 守军')+
      (captain?' · '+captain:'')+(t.danger?say(' · Under attack',' · 遭到袭击'):'')
  })
  if(s.road){
    const town=townName(towns[s.road.town])
    return card(say('A New Frontier','新的边疆'),roadDetails(s.road,town)+crossing(f,true)+staying+
      (s.tradeOnly?'<div class="pass-insight">'+icon('hold')+'<span>'+say('Your trading post receives Sunsteel. The other kingdom holds the forge.','商站可接收日钢。锻炉由另一王国持有。')+'</span></div>':
      '<div class="pass-insight">'+miniFigure('armored')+'<span><b>'+town+say(' · Armored recruits trained · ',' · 已训练重甲兵 · ')+s.forge!.trained+
      '</b><br>'+say('Every other regular recruit wears heavy armor. Perfect guard with K, then strike with J to unleash Forgeheart.','每两名普通新兵就有一名换上重甲。按 K 完美格挡，再按 J 释放熔炉之心。')+'</span></div>')+
      '<p>'+(f.partner?say('Meet Liv in the square.','到广场找莉芙。'):say('The pass is safe. Meet Liv in the square. Your towns keep growing at half speed.','山隘已安全。到广场找莉芙。王国内的城镇将以半速发展。'))+'</p>'+
      '<div class="pass-options">'+
      make('field','1',say('Take nearby troops','带上身边部队'),say('Leave captains and guards at their posts.','守军与队长留守。'),miniFigure('shield'))+
      make('friends','2',names.length?say('Take nearby companions','只带身边伙伴'):say('Travel alone','独自出发'),names.join(' · ')||say('All troops stay home.','部队留守。'),miniFigure('horseBow'))+
      make('all','3',say('Bring everyone available','全军出发'),say('Include the watch and captains. Assigned squads stay on task.','带走守军与队长。已分派的分队继续原任务。'),miniFigure('knight'))+
      '</div>',close('cancel')+'<small>'+left.join('　')+'</small>')
  }
  const letters=!s.letters?.length&&s.before!.some(r=>!towns[r.town].danger)
  return card(s.atBeacon?say('A Worthy Adversary','棋逢对手'):s.atMine?foundryName():s.foothold?say('The Frozen Citadel','冰封要塞'):
    s.scouting?say('A Land Worth Exploring','自由探索山隘'):
    letters&&s.before!.filter(q=>q.captain).length>1?say('The Kingdom Behind You','身后的王国'):say('The Liberation of Frosthaven','解放霜港村'),
    '<p>'+(s.atBeacon?say('Skadi saw the beacon. Meet her riders at the bridge or take the ferry south. Every guard you defeat here is one less at the citadel. Press M to see her orders.','烽火惊动了斯卡蒂。去大桥迎击狼骑，或从南边渡河。在这里击败一名守军，攻城时就少一名。按 M 查看她的军令。'):
      s.atMine?say('Frosthaven is free. Your ram is waiting at Ember Mine. Press F by the mine to choose a captain and explore below.','霜港村已经解放。攻城锤正在余烬矿场等候。到矿口按 F 选择队长，探索地下。'):
      s.foothold?.works?.plan?say('Your previous siege plan stands. Review it with M in Frosthaven.','继续执行上次的攻城计划。在霜港村按 M 查看或修改。'):
      s.foothold?say('Regroup in liberated Frosthaven. Speak to Tova with F to muster the village militia and plan your siege.','部队将在解放的霜港村集结。按 F 与托瓦交谈，召集民兵，准备攻城。'):
      s.scouting?say('The smiths of Frosthaven are prisoners across the river. The beacon road leads northeast. Follow it or strike out on your own. M opens your map and field notes.','霜港村的铁匠被关在河对岸。烽火大道通往东北，也可以自行探路。按 M 查看地图和笔记。'):
      say('The smiths are prisoners. Light the beacon, take the bridge and free Frosthaven to open a supply road from home.','铁匠们被俘了。点燃烽火、夺下大桥并解放霜港村，开通来自家乡的补给线。'))+'</p>'+
    crossing(f)+staying+(left.length?'<div class="pass-insight">'+icon('hold')+'<span>'+left.join('　')+'</span></div>':'')+
    '<p class="pass-caption">'+(letters&&!s.foothold?say('The beacon also guides fleeing families. Leave guards to protect them and read letters with L. ','烽火也会为难民指路。留下守军保护他们，按 L 阅读家书。'):'')+
      (f.partner?say('Your kingdom stays live. Fallen soldiers are lost. Wounded companions come home.','王国仍在运转。士兵阵亡后无法复活，受伤的伙伴会随你回家。'):
        say('Towns grow at half speed. Major battles pause. Fallen soldiers are lost. Wounded companions come home.','城镇以半速发展，大战暂停。士兵阵亡后无法复活，受伤的伙伴会随你回家。'))+
      (lineup.length?'<br>'+march():'')+'</p>'+
    '<div class="pass-options">'+
    make('field','1',say('Take nearby troops','带上身边部队'),say('Leave the watch and captains on duty.','守军与队长留守。')+
      (names.length?say(' Joining you · ',' 同行 · ')+names.join(', '):''),miniFigure('shield'))+
    (names.length?make('friends','2',say('Take nearby companions','只带身边伙伴'),names.join(', ')+say(' · Troops wait for a request.',' · 士兵等待召唤。'),miniFigure('horseBow')):
      choice('friends','2',say('Travel alone','独自出发'),say('Everyone stays behind. Request help after freeing Frosthaven.','全员留守。解放霜港村后可请求援助。'),miniFigure('horseBow')))+
    make('all','3',say('Bring everyone available','全军出征'),say('Take the watch and captains. Residents must cope alone. Assigned squads stay on task.','带走守军与队长。居民只能自救，已分派的分队继续执行原任务。'),miniFigure('knight'))+
    '</div>',close('cancel')+'<small>'+(s.foothold?say('Siege force · 60–100 recommended','攻城建议兵力 · 60–100'):say('Village · 15–30　Siege · 60–100','解救村庄 · 15–30　攻城 · 60–100'))+'</small>')
}
function record(f:Frame,log:Pick<TravelLog,'before'|'after'>){
  return log.after.map(q=>{
    const v=f.basin!.frontier!.towns[q.town],b=log.before.find(t=>t.town===q.town)
    if(!b)return '<article><b>'+townName(v)+'</b><span>'+say('New territory','新领地')+'</span></article>'
    const notes:string[]=[]
    if(q.stage>b.stage&&q.captain&&q.hall)notes.push(q.captain+say(' expanded the ',' 扩建了')+hallName(q.hall))
    else if(q.remaining!==undefined&&q.hall&&q.remaining!==b.remaining)
      notes.push(q.captain+' · '+hallName(q.hall)+' · '+q.remaining+say('s left',' 秒后完成'))
    if(q.heir&&q.heir!==b.heir)notes.push(q.heir+say(' finished training',' 完成学业'))
    for(const kind of q.districts??[])if(!b.districts?.includes(kind))notes.push((q.heir??townName(v))+
      (kind==='homes'?say(' built new cottages',' 建成了新民居'):kind==='orchard'?say(' planted an orchard',' 开辟了果园'):say(' opened a sanctuary',' 建成了庇护所')))
    if(q.rank>b.rank)notes.push(townRank({...v,rank:b.rank})+' → '+townRank(v))
    for(const w of q.projects){
      const old=b.projects.find(t=>t.kind===w.kind)
      if(w.heir&&old?.heir!==w.heir)notes.push(w.heir+say(' took over the ',' 接手了')+workName(w.kind))
      if(!w.left&&old?.left!==0)notes.push(w.name+say(' opened the ',' 建成了')+workName(w.kind))
      else if(w.left&&w.left!==old?.left)notes.push(w.name+' · '+workName(w.kind)+' · '+w.left+say('s left',' 秒后完成'))
    }
    return '<article><b>'+townName(v)+'</b><span>'+say('Population ','人口 ')+b.population+' → '+q.population+
      '　'+say('Recruits +','新兵 +')+(q.recruits-b.recruits)+'</span><small>'+
      (notes.join(' · ')||say('Prosperity ','繁荣度 ')+b.prosperity+' → '+q.prosperity)+'</small></article>'
  }).join('')
}
export function reliefText(f:Frame,s:MountainPass,short=false){
  const p=s.expedition!,c=p.support
  if(p.village&&(!p.outpost||!p.bridge))return say('Frosthaven is free. For supplies, ','霜港村已解放。要获得补给，')+
    (!p.bridge&&!p.outpost?say('light the beacon and secure the bridge.','点燃烽火并夺下大桥。'):
      !p.bridge?say('secure the bridge.','夺下大桥。'):say('light the beacon.','点燃烽火。'))
  if(!p.outpost||!p.bridge||!p.village)return !p.outpost?say('Light the beacon, take the bridge and free Frosthaven to open the road.','点燃烽火，夺下大桥并解放霜港村，开通补给线。'):
    !p.bridge?say('Take the bridge and free Frosthaven to open the supply road.','夺下大桥并解放霜港村，开通补给线。'):
    say('Free Frosthaven to open the supply road.','解放霜港村，开通补给线。')
  if(!c){
    if(s.delay==='home')return short?say('Troops at home · L to request help','士兵留守 · 按 L 请求援助'):
      say('Your troops are staying home. You can call for one column while the rest remain on duty.','部队正在留守。可临时召集一支援军，其余士兵继续坚守。')
    if(s.delay==='danger')return say('Relief delayed · No safe road from home','援军延误 · 家乡没有安全的道路')
    return say('Town watch on duty · Awaiting spare troops','守军正在执勤 · 等待更多新兵')
  }
  const name=townName(f.basin!.frontier!.towns[c.town])
  const waiting=c.phase==='march'
  if(short)return name+' · '+(waiting?c.crew.length+say(' en route · ',' 人在途 · ')+c.eta+'s':'+'+c.crew.length+say(' joined',' 人加入'))+'  <kbd>L</kbd>'
  const units=[...new Set(c.crew.map(v=>v.kind))].map(k=>t(k)+' ×'+c.crew.filter(v=>v.kind===k).length).join(' · ')
  const sent=c.teacher?c.teacher+say(' in ',' · ')+name:name
  const note=waiting?say('Look west. The wagon reaches the square in ','往西看，援军抵达广场还需 ')+c.eta+'s.':
    say('The soldiers joined your ranks at Frosthaven.','援军已在霜港村加入队伍。')
  const letter=waiting&&c.teacher?(c.teacher==='Mira'&&c.medicine?
    say('“I packed the dressings myself. There’s enough for everyone who made it across.”','“这些药是我亲手包好的，够所有过桥的战士用。”'):
    say('“We saw your beacon. The watch can hold here. Help is on the way.”','“我们看见了烽火。守军能守住家乡，援军已经出发。”')):''
  return '<b>'+sent+'</b> · '+units+'<br>'+(letter?letter+'<br>':'')+note+(c.medicine?
    (c.usedAt!==undefined?say(' Medicine restored ',' 药品已恢复 ')+c.treated+say(' HP.',' 生命值。'):
    below(s)?say(' Use the medicine with H on the surface once the wagon arrives.',' 补给车送达后，回到地面按 H 用药。'):
    waiting?say(' Press H once the medicine arrives to restore 45% health to all survivors. One use.',' 药车送达后按 H 为全军恢复 45% 生命。仅限一次。'):
    say(' Press H to restore 45% health to all survivors. One use.',' 按 H 为全军恢复 45% 生命。仅限一次。')):'')
}
export function planName(p:PassBattle){
  const s=p.siege!
  if(s.plan==='ram'&&!s.mine)return s.engine?say('Reinforce armor','加固护甲'):say('Build the Ember ram','打造余烬攻城锤')
  if(s.plan==='mortar'&&!s.ridge)return s.engine?say('Silence the towers','压制敌塔'):say('Build the Skyfire mortar','打造天火臼炮')
  return say('March to the muster field','前往集结地')
}
function plans(p:PassBattle,council=false){
  const s=p.siege!
  const ram=s.built==='ram'
  const weapons=s.built?(ram?say('Ember ram','余烬攻城锤'):say('Skyfire mortar','天火臼炮')):''
  const chosen=s.built?'<b>'+weapons+'</b> · '+say('Ready to march','准备出征'):''
  const extras=(council||!!s.plan&&dist2(p.hero,SITES.village)<350**2)&&!p.sally&&!s.ridge&&p.towers.every(t=>t.hp)
  const supply=!council&&p.explore&&(!p.outpost||!p.bridge)
  const current=s.plan?s.plan==='ram'&&!s.mine?'ram':s.plan==='mortar'&&!s.ridge?'mortar':'assault':undefined
  const summary=current?'<div class="pass-current"><em>'+say('Current plan','当前计划')+'</em><b>'+planName(p)+'</b><small>'+
    (chosen?chosen+' · ':'')+say('Choose another route below to change it.','如需改道，请在下方重新选择。')+'</small></div>':''
  const items=
    (s.mine?'':choice('ram','1',s.engine?say('Reinforce armor','加固护甲'):say('Build the Ember ram','打造余烬攻城锤'),
      say('Ember Mine · −25% damage from soldiers. Explore the foundry below.','余烬矿场 · 敌兵伤害降低 25%。可深入地下熔炉。')+(!s.engine&&council?say(' The ram smashes the gate.','攻城锤能撞破城门。'):''),miniFigure('ram')))+
    (s.ridge?'':choice('mortar','2',s.engine?say('Silence the towers','压制敌塔'):say('Build the Skyfire mortar','打造天火臼炮'),
      (s.command?.train?.phase==='destroyed'?say('Signal Ridge · Silence both towers.','烽火岭 · 压制双塔。'):say('Signal Ridge · Silence the towers and weaken Skadi’s volleys.','烽火岭 · 压制敌塔，削弱斯卡蒂的齐射。'))+(!s.engine&&council?say(' Bombard the ranks from safety.','从远处炮击敌军。'):''),miniFigure('catapult')))+
    choice('assault','3',say('March to the muster field','前往集结地'),s.engine?say('Lead your engine north. Sound the charge with F.','带攻城器械北上，按 F 吹响号角。'):
      say('Skip preparations. Your soldiers must break the gate.','直接出征。靠士兵攻破城门。'),miniFigure('shield'))+
    (extras?choice('sally','4',say('Ring the bell · Optional','敲响警钟 · 可选'),s.command?say('Lure 22 guards here. Defeat them to halve tower fire.','引来 22 名守军。击败他们，敌塔射速减半。'):say('Defend the village now to halve tower fire.','立即迎战，守住村庄可使敌塔射速减半。'),miniFigure('archer')):'')+
    (supply?choice('supplyRoad',extras?'5':'4',p.explore?.road?say('Stop tracking supplies','取消追踪补给线'):say('Open the supply road','开通补给线'),
      say('Recover the road for aid from home. Your siege plan stays in place.','夺回补给线，获得家乡援助。现有攻城计划不变。')):'')+'</div>'
  return '<div class="pass-options siege-plans">'+summary+(current?items.replace('data-pass="'+current+'"','aria-current="true" data-pass="'+current+'"'):items)
}
function commandCard(f:Frame,s:MountainPass){
  const p=s.expedition!,r=below(s),field=r??p
  const living=field.troops.filter(u=>u.hp)
  const groups=[undefined,...new Set(living.map(u=>u.kind))]
  const orders=groups.map(k=>{
    const count=k?living.filter(u=>u.kind===k).length:living.length
    const name=k?t(k):r?say('Companions','同行者'):say('All troops','全军')
    const cmd=k?field.orders[k]?.order??field.order:Object.keys(field.orders).length?'mixed':field.order
    return '<div class="pass-rank"><strong>'+name+' · '+count+'</strong>'+orderButtons({place:'roster',kind:k,current:cmd})+'</div>'
  }).join('')
  const home=s.before!.map(q=>townName(f.basin!.frontier!.towns[q.town])).join(' · ')
  const d=s.depth
  const camera=r&&d?'<div class="watch-review"><canvas class="watch-field" width="840" height="386"></canvas><div><b>'+watchTitle(s)+'</b><small>'+
    watchReport(s)+'</small><p>'+say('Your captain leads until you return.','队长会指挥部队直至你归来。')+'</p>'+
    (p.troops.some(u=>u.hp&&u.slot===d.captain)?(['intercept','defend'] as const).map((o,i)=>
    '<button aria-pressed="'+(d.order===o)+'" data-pass="watch/'+o+'">'+(i?say('Hold the entrance','坚守矿口'):say('Intercept raiders','主动迎击'))+'<kbd>'+(i?'D':'A')+'</kbd></button>').join(''):
    say('Survivors hold the entrance.','幸存者正在坚守入口。'))+'</div></div>':''
  return card(say('Command','指挥')+' · '+(r?say('Ember Mine','余烬矿场'):say('Army','军队')+' '+armyCount(p)),camera+
    '<p class="pass-caption">'+(r?say('Below · Orders for companions only','地下 · 仅指挥同行者'):f.partner?say('Live · These orders affect only your troops.','战斗仍在继续 · 只指挥自己的部队。'):say('Select an order for everyone or for one unit type.','可对全军或单个兵种下令。'))+
      (!r&&armyCount(p)?'<br>'+march():'')+'</p>'+
    '<div class="pass-ranks">'+orders+'</div>',
    choice('resume','Tab',say('Resume','继续'))+choice('news','L',p.peace?say('Trade & home','贸易与家园'):say('Letters & relief','家书与援军'),home))
}
function escorts(f:Frame){
  const officers=f.basin!.journey!.convoyOfficers??[]
  const button=(id:string,key:string,label:string)=>
    '<button data-pass="protect/'+id+'" aria-pressed="'+(id==='none')+'">'+label+' <kbd>'+key+'</kbd></button>'
  return '<div class="convoy-choice" role="group" aria-label="'+say('Escort','护航')+'"><b>'+say('Escort','护航')+'</b>'+
    button('none','X',say('None','不派人'))+button('ride','R',say('Myself','亲自护航'))+
    officers.map(({slot,serial,name,count},i)=>button(slot+'/'+serial,'ASDGHJK'[i]??'',name+' · '+count+say(' troops',' 人'))).join('')+
    '</div><small>'+say('With an escort you return home to meet the wagon. Raiders can take 1 Sunsteel.',
    '选护航后返回王国接车。遇劫可能损失 1 份日钢。')+' '+escortOffer()+'</small>'
}
export function passCard(f:Frame,s:MountainPass){
  if(s.panel==='veteran'&&s.vigil)return veteranCouncil(f,s.vigil)
  if(s.panel==='prepare')return depart(f,s)
  if(s.road&&s.expedition){
    const road=s.road,town=townName(f.basin!.frontier!.towns[road.town])
    const back=choice('resume','Esc',say('Keep exploring','继续探索'))
    const returnHome=choice('return','F',say('Return home','返回王国'))
    if(s.panel==='market'){
      const canInvite=!road.guest&&(road.phase==='waiting'||road.phase==='rest')
      const available=(name:string)=>road.reserved!==name&&!f.basin!.frontier!.towns.some(t=>t.life?.residents.some(r=>r.name===name))
      const runa=available('Runa'),ivar=available('Ivar')
      const intro=canInvite?say('“We can spare one pair of hands. Who would you welcome in '+town+'?”','“我们能派一个人去帮忙。你希望谁在'+town+'定居？”'):
        road.trips>=2?say('“See the lights in those new windows? We used to board them up when the riders came.”','“看见新窗里的灯火了吗？以前狼骑兵来时，我们都得把窗户钉死。”'):
        road.trips?say('“I bought my first loaf here today. The baker wants to build a house beside the square.”','“我今天在这里买了第一块面包。面包师想在广场旁盖间房子。”'):
        say('“Look for the flag on the wagon. You can watch it come down the road at home, too.”','“认准车上的旗子。回到王国也能看到商车下山。”')
      return card(say('Liv · Frosthaven market','莉芙 · 霜港市集'),'<p>'+intro+'</p>'+
        '<div class="pass-insight">'+icon('hold')+'<span>'+say('Each wagon delivers 1 Sunsteel to '+town+' or earns 1 coin if full. It brings back spare local goods or builders.',
        '商车每次为'+town+'送去 1 份日钢，库存已满则获得 1 金币。返程带回多余特产或工匠。')+'</span></div>'+
        (canInvite&&(runa||ivar||road.phase==='waiting')?escorts(f):'')+
        (canInvite?'<p>'+(runa||ivar?say('Invite one permanent resident. They work every '+HIGHLAND_WORK_SECONDS/60+' peaceful minutes while the town has storage space.','只能邀请一人永久定居。和平时每 '+HIGHLAND_WORK_SECONDS/60+' 分钟生产一次，仓满则暂停。'):
          say('Both residents have already left. Trade can continue.','两位居民都已离开，商路仍可运转。'))+'</p>'+
          '<div class="pass-options">'+
          (runa?choice('runa','1',say('Invite Runa · Smith','邀请 Runa · 铁匠'),say('+1 Sunsteel for weapons and armor','日钢 +1 · 打造武器和盔甲')):'')+
          (ivar?choice('ivar','2',say('Invite Ivar · Grower','邀请 Ivar · 果农'),say('+1 Moonfruit for your town','月果 +1 · 补充城镇物资')):'')+
          (road.phase==='waiting'?choice('trade','3',say('Send goods only','只送货物'),say('Invite someone later while the wagon loads here.','日后可在商车回村装货时邀请。')):'')+
          '</div>':roadDetails(road,town)+(!road.guest?'<p>'+say('You can invite a resident when the wagon is loading here again.','商车回村装货时可以邀请一位居民。')+'</p>':'')),
        back+returnHome)
    }
    if(s.panel==='news')return card(say('Trade & home','贸易与家园'),roadDetails(road,town)+
      (s.letters?.length?mail(f,s):'')+'<div class="pass-notes">'+record(f,{before:s.before!,after:s.news!})+'</div>',back)
    if(s.panel==='withdraw')return card(say('Return to your kingdom?','返回王国？'),roadDetails(road,town)+
      '<p>'+say('Your troops return with you. Visit again from town or the mountain pass.','部队将随你回家。从城镇或山隘可以再次来访。')+'</p>',back+returnHome)
  }
  if(s.panel==='command')return commandCard(f,s)
  if(s.panel==='descent'){
    const p=s.expedition!
    const choices=watches(p).map(({leader,party},i)=>choice('captain/'+leader.slot,String(i+1),
      officer(leader.name)+say(' leads ',' 率领 ')+(armyCount(p)-party.length)+say(' above',' 名地面部队'),
      (leader.name?'':leader.local?say('Militia captain · ','民兵队长 · '):say('Acting captain · ','临时队长 · '))+
      (party.length?say('With you · ','与你同行 · ')+party.map(q=>q.name??t(q.kind)).join(' · '):say('You go alone','你将独自进入')),miniFigure(leader.kind))).join('')
    return card(foundryName(),'<p>'+say('“There’s a living ember below. Bring it up and Forgeheart will wake before we reach Skadi.” — Tova','“地下藏着不灭余烬。带回来，在见到斯卡蒂前就能唤醒熔炉之心。” —— 托瓦')+'</p>'+
      '<div class="pass-insight">'+icon('hold')+'<span>'+say('Your captain faces the tower guards. Losses count. Tab shows the battle and lets you change orders.','队长将迎击双塔守军。伤亡会保留。按 Tab 查看战斗并调整命令。')+'</span></div>'+
      (s.depth?'<p>'+say('Previous captain · ','上次的队长 · ')+officer(s.depth.name)+say(' · Choose again for this descent.',' · 本次下井可重新选择。')+'</p>':'')+
      '<div class="pass-options">'+choices+'</div>',close('resume')+'<small>'+say('Optional · Return by the stairs anytime','可选 · 随时可原路返回')+'</small>')
  }
  const r=below(s)
  if(s.panel==='route'&&r){
    const v=r.foundry!
    return card(foundryName(),'<canvas class="floor-map" width="540" height="478"></canvas><p class="pass-caption">'+
      (v.ember?say('Ride the north lift to reunite with the army.','乘北侧升降梯与军队会合。'):
      say('Either mechanism opens the north gate. Use both to weaken the Warden further.','任意一处机关均可打开北门。两处都开启可进一步削弱守卫。'))+'</p>',
      choice('resume','Esc',say('Resume','继续'))+'<small>'+say('White ring · You　 Green · Secured','白圈 · 你　绿色 · 已开启')+
        (r.companion?.rival?say('　◆ × · Rival','　◆ × · 敌国玩家'):r.companion?say('　◆ · Partner','　◆ · 同伴'):'')+'</small>')
  }
  if(s.panel==='withdraw'&&r)return card(say('Return to the army?','返回地面部队？'),'<p>'+
    say('Your companions come with you. The fighting above continues. You can come back through Ember Mine before the siege.','同行者将随你返回。地面战斗仍在继续。攻城前可从余烬矿场重新进入。')+'</p>',
    close('resume')+choice('ascend','F',say('Return to the mine','返回矿口')))
  if(s.panel==='encounter'){
    const p=s.expedition!,k=trailNearby(p)!
    const [line,result,accept]=description(p,k),who=person(k)
    const blocked=k==='lake'&&!canVisit(p,k)
    const speech=blocked?say('Behind you! Get those riders off the ice and cut us loose!','小心身后！先打退冰上的狼骑兵，再帮我们松绑！'):line
    const heading=who?trailName(who):trailName(k)
    return card(heading,'<div class="trail-talk">'+
      (who?'<canvas class="trail-portrait" width="96" height="96" data-resident="'+who+'"></canvas>':'')+
      '<p>'+(who?'“'+speech+'”':speech)+'</p></div>'+
      '<div class="pass-insight">'+icon('hold')+'<span>'+(blocked?say('Wolf riders remaining · ','剩余狼骑兵 · ')+p.foes.filter(v=>v.pack&&v.hp).length:result)+'</span></div>',
      choice('resume','Esc',say('Leave','离开'))+(canVisit(p,k)?choice('accept','F',accept):''))
  }
  if(s.panel==='notes'){
    return card(say('Field notes','探索笔记'),fieldNotes(s.expedition!),
      choice('route','M',say('Back to map','返回地图'))+choice('resume','Esc',say('Resume','继续')))
  }
  if(s.panel==='route'){
    const p=s.expedition!
    const siege=p.siege
    const e=p.explore
    const options=p.siege&&p.village&&p.siege.started===undefined?plans(p):!p.bridge&&!p.village&&!p.explore?.east?'<div class="pass-options">'+
      choice('road','1',say('Storm the bridge','强攻大桥'),say('Take the road east. Draw fire away from your soldiers.','向东沿路前进，引开敌方弩炮。'),miniFigure('shield'))+
      choice('north','2',say('Flank across the ice','冰面包抄'),say('Find the ward in the ruins. Cross the ice and strike the ballista from behind.','在遗迹找到冰盾，过冰面绕后攻击弩炮。'),miniFigure('archer'))+
      (e&&(e.hints.ferry||e.seen.ferry)?choice('track/ferry','3',e.track==='ferry'?say('Stop tracking ferry','取消追踪渡口'):say('Find the rope ferry','寻找绳渡口'),say('Follow the lanterns. The ferry carries troops but no supply wagons.','跟随灯笼前进。渡船可运送士兵，补给车无法通过。')):'')+'</div>':''
    return card(say('Mountain pass','山隘'),'<div><canvas class="trail-map" width="1080" height="702"></canvas>'+skadiReport(p)+'</div>'+
      '<p class="pass-caption">'+(f.partner?say('White arrow · You　 Diamond · Other player　 Gold · Objective','白边箭头 · 你　菱形 · 另一玩家　金色 · 目标'):
        say('White · You　 Gold · Objective　 Green · Friendly','白色 · 你　 金色 · 目标　 绿色 · 友方'))+
      (e?say('　? · Rumor','　? · 传闻'):'')+'</p>'+options+
      (siege?.started!==undefined?'<p><b>'+say('Citadel gate','要塞大门')+' · '+Math.ceil(100*siege.gate.hp/siege.gate.max)+'%</b><br>'+
        (siege.fallen?say('Skadi fell. Use J near the gate or the Forgemaster to unleash Forgeheart.','斯卡蒂已倒下。靠近城门或铸造大师，按 J 释放熔炉之心。'):
          siege.ember?say('Forgeheart III is awake. Defeat Skadi and break the gate to enter.','熔炉之心 III 已觉醒。击败斯卡蒂并攻破城门，方可进入要塞。'):
          say('Defeat Skadi to awaken Forgeheart. The fortress opens when both Skadi and the gate fall.','击败斯卡蒂可唤醒熔炉之心。击败她并攻破大门，方可进入要塞。'))+'</p>':
        p.peace?'<div>'+roadDetails(p.peace,townName(f.basin!.frontier!.towns[p.peace.town]))+
          '<p>'+say('Liv waits in the square. The road north leads through the open gates to the Forgeheart memorial.','莉芙在广场等你。向北穿过敞开的城门，即可到达熔炉之心纪念碑。')+'</p></div>':
          !options?'<p>'+reliefText(f,s)+'</p>':''),
      choice('resume','Esc',say('Resume','继续'))+(e?
        (siege?.started===undefined?choice('guide','G',e.track||e.road?say('Track main objective','追踪主线'):e.guided?say('Hide guide arrow','关闭指引箭头'):say('Show guide arrow','显示指引箭头')):'')+
        choice('notes','N',say('Field notes','探索笔记')):'<small>'+live(f)+'</small>'))
  }
  if(s.panel==='tova'){
    const p=s.expedition!
    if(p.siege&&p.siege.started===undefined){
      const n=p.troops.filter(u=>u.hp&&!u.local).length
      const defenders=hostCount(p).alive
      return card(say('Siege council · Frosthaven','攻城议会 · 霜港村'),
        '<p>'+(p.siege.ember?say('“You brought the fire back. Use it against Skadi and the gate.” — Tova','“你带回了火种。用它击败斯卡蒂，攻破大门。” —— 托瓦'):
          say('“Skadi commands the gate. Take her down and Forgeheart will wake. I can build one engine for you.” — Tova','“斯卡蒂镇守大门。击败她就能唤醒熔炉之心。我可以为你造一台攻城器械。” —— 托瓦'))+'</p>'+
        '<div class="pass-insight">'+icon('hold')+'<span><b>'+n+say(' troops + ',' 人 + ')+(p.siege.heart?p.troops.filter(u=>u.local&&u.hp).length:MILITIA)+say(' militia',' 民兵')+'</b>　'+
        say('against Skadi and '+defenders+' defenders','对阵斯卡蒂和 '+defenders+' 名守军')+'<br>'+
        say('Militia fight in the pass and stay here when you go home.','民兵会在山隘中并肩作战，战后留守霜港村。')+'</span></div>'+
        (p.siege.command?.train?.phase==='moving'?'<p class="pass-caption">'+say('Skadi’s arrow wagon is heading north. Destroy it to stop her volleys.','斯卡蒂的箭车正向北行进。摧毁它可阻止齐射。')+'</p>':'')+
        plans(p,true),choice('resume','Esc',say('Leave','离开'))+'<small>'+say('First site secured builds the engine. M changes your route.','首个夺取的据点决定器械。按 M 改变路线。')+'</small>')
    }
    const available=!p.sally&&p.towers.every(q=>q.hp)
    return card(say('Tova · Smith of Frosthaven','托瓦 · 霜港村铁匠'),
      '<p>'+say('“Hear that? The forge is singing again. Bring your wounded to the green tent. I’ll mend your armor every time a tower falls.”','“听见了吗？锻炉又响了。把伤员带到绿色帐篷，每夺下一座塔我都会为你们修复护甲。”')+'</p>'+
      '<div class="pass-insight">'+miniFigure('armored')+'<span>'+say('Smiths · +35% damage until you leave the pass','铁匠援助 · 远征期间伤害 +35%')+'</span></div>'+
      (available?'<p>'+say('“Ring the bell and the garrisons will come down both roads. Beat them here and their towers will fire half as often.”','“敲钟会把两座塔的守军引下山。在这里击败他们，塔的射速就会减半。”')+'</p>'+
        choice('sally','1',say('Ring the bell · Defend the square','敲钟 · 保卫广场'),say('Optional battle now · Enemies approach on two roads','可选战斗 · 敌军将从两路来袭')):
        f.basin!.journey!.realms?crossing(f):
        '<p>'+say('When the Last Forgemaster falls, I’ll bring the forge to a town of your choosing.','铸造大师倒下后，我会把锻炉带到你选的城镇。')+'</p>'),
      choice('resume','Esc',say('Leave the smithy','离开铁匠铺')))
  }
  if(s.panel==='archive'||s.panel==='home'&&s.reading!==undefined)return card(say('Letters from home','家书'),
    mail(f,s),choice('resume','Esc',s.panel==='home'?say('Back to homecoming','返回归乡见闻'):say('Back to town','返回城镇')))
  if(s.panel==='news')return card(s.letters?.length?say('Letters from home','家书'):say('Dispatches from home','来自家乡的消息'),
    mail(f,s)+onDuty(f,s)+
    (!s.letters?.length&&!s.duty?'<p>'+say('Day ','第 ')+dayNumber(f.tick)+(s.expedition!.outpost?
      say(' · No safe town can receive travelers.',' 天 · 没有安全的城镇可以接待旅人。'):
      say(' · Light the beacon to guide families down the pass.',' 天 · 点亮烽火，为逃难的家人指引下山的路。'))+'</p>':'')+
    '<div class="pass-insight">'+icon('hold')+'<span>'+reliefText(f,s)+'</span></div>'+
    (s.delay==='home'?choice('request','F',say('Request one relief column','请求一支援军'),say('Keep the town watch and existing orders.','保留守军及现有命令。')):'')+
    '<div class="pass-notes">'+record(f,{before:s.before!,after:s.news!})+'</div>',
    choice('resume','Esc',say('Continue exploring','继续探索'))+'<small>'+live(f)+'</small>')
  if(s.panel==='withdraw')return card(say('Leave the pass?','撤出山隘？'),
    '<p>'+(f.partner?say('You and your own survivors return, wounds and all. The other commander may keep fighting.','你和自己的幸存者会带伤回家。另一位指挥官可继续战斗。'):
      say('Survivors will keep their wounds. The fortress will regroup before your next attempt.','幸存者的伤势将保留。下次远征前堡垒守军会重整旗鼓。'))+
      (s.expedition!.village&&(s.expedition!.explore||s.expedition!.bridge&&s.expedition!.outpost)?say(' Frosthaven stays free. Your next expedition starts there.',' 霜港村将保持自由，下次远征从这里开始。'):'')+
      (s.expedition!.siege?.built?say(' Tova will rebuild your engine.','托瓦会重造攻城器械。'):'')+
      (s.expedition!.siege?.heart&&!f.basin!.journey!.realms?say(' Only victory over the Forgemaster lets you take Forgeheart home.','战胜铸造大师才能将熔炉之心带回家。'):'')+'</p>'+crossing(f),
    choice('resume','Esc',say('Keep exploring','继续探索'))+choice('return','F',say('Return home','返回王国')))
  if(s.panel==='home'){
    const log=s.log!,v=log.veteran,won=log.outcome==='won'
    const days=say('Day ','第 ')+dayNumber(f.tick)+say('  ·  ',' 天  ·  ')+
      Math.floor((f.tick-log.started)/3600)+say('m ',' 分 ')+Math.floor((f.tick-log.started)/60)%60+say('s at home',' 秒过去了')
    const towns=f.basin!.frontier!.towns,j=f.basin!.journey!
    const options=won&&!s.forge?log.after.filter(q=>!f.partner||j.pledged.includes(q.town)&&towns[q.town].owner===0&&!towns[q.town].orcs):[]
    const home=!!(log.took||log.before.length)
    return card(home?say('Welcome home','欢迎回家'):say('The mountain road is open','山道已通'),
      (home?'<p>'+days+'　'+log.returned+'/'+log.took+say(' soldiers returned',' 士兵归来')+'</p>':'')+
      (log.siege?'<p class="pass-caption">'+log.siege.survivors+'/'+log.siege.locals+say(' militia survived and stayed in Frosthaven.',' 名民兵幸存，留守霜港村。')+
        (log.siege.built&&!won?say(' Your secured sites will supply the next siege.','已夺取的据点会支援下次攻城。'):'')+'</p>':'')+
      (log.siege?.valleyLosses!==undefined?'<p class="pass-caption">'+say('Skadi lost '+log.siege.valleyLosses+' guards before the siege.','攻城前，斯卡蒂损失了 '+log.siege.valleyLosses+' 名守军。')+
        (log.siege.intercepted?say(' Your ambush stopped her volleys.','你截下了箭车，阻止了齐射。'):'')+'</p>':'')+
      (log.aid?'<p class="pass-caption">'+townName(towns[log.aid.town])+say(' sent ',' 派出 ')+log.aid.count+say(' reinforcements',' 名援军')+
        (log.aid.treated?say(' · Medicine restored ',' · 药品恢复 ')+log.aid.treated+' HP':'')+'</p>':'')+
      (v?'<div class="pass-insight">'+miniFigure(v.kind)+'<span><b>'+v.name+'</b> · '+say('Veteran of the pass','山隘老兵')+
        ' · '+t(v.kind)+' · '+v.kills+say(' kills',' 击杀')+'</span></div>':'')+
      returnMail(f,s)+'<div class="pass-notes">'+record(f,log)+'</div>'+
      (options.length?'<p><b>'+(s.tradeOnly?say('Where should the trading post stand?','在哪里建立商站？'):
        log.village?say('Where should Tova build the ancient forge?','让托瓦在哪里建造远古锻炉？'):say('Who should learn ancient forging?','把远古锻造术传给谁？'))+
        '</b><br>'+(s.tradeOnly?say('The other kingdom won the forge and Forgeheart. You can still trade for Sunsteel with Frosthaven.','另一王国获得了锻炉和熔炉之心。你仍可与霜港村通商，运回日钢。'):
          say('One town can refit up to two guards now and train every other regular recruit as armored infantry.','选择一座城镇。最多两名守军立即换上重甲，之后每两名普通新兵中有一人成为重甲步兵。'))+
        '</p><div class="pass-forges">'+options.map((q,i)=>choice('forge/'+q.town,String(i+1),townName(towns[q.town]),'',s.tradeOnly?icon('hold'):miniFigure('armored'))).join('')+'</div>':
        won?'<p>'+(s.forge?townName(towns[s.forge.town])+say(' now holds the ancient forge. Visit it to open trade.','已建成远古锻炉。前往那里可开通商路。'):
          say('Secure a town, then return to the mountain pass to choose a site.','守住一座城镇后，回到山隘选择地点。'))+'</p>':''),
      options.length?'<small>'+(s.tradeOnly?say('Your choice is permanent. Visit the post to open trade.','商站选址永久生效。前往商站可开通商路。'):
        say('Your choice permanently links this town to Frosthaven. Visit the forge to open trade.','所选城镇将永久连通霜港村。前往锻炉可开通商路。'))+'</small>'+
        (f.partner?choice('finish','F',say('Decide later','稍后再定'),say('Return to the pass to choose','回到山隘即可选址')):''):
        choice('finish','F',say('Back to the kingdom','返回王国')))
  }
  const p=s.expedition!,won=p.outcome==='won'
  const title=won?say('The Last Forgemaster falls','最后的铸造大师倒下了'):
    !p.hero.hp?'<span class="pass-fall">'+t('youDied')+'</span>':say('The expedition fell back','远征失利')
  return card(title,
    (won&&s.tradeOnly?'<div class="pass-insight">'+icon('hold')+'<span><b>'+say('The road to Frosthaven is open','霜港商路已通')+
      '</b><br>'+say('The other kingdom landed the final blow and took the forge and Forgeheart. Return to build a trading post for Sunsteel.','另一王国打出最后一击，获得锻炉和熔炉之心。回家后可建立商站，运回日钢。')+'</span></div>':
      won?'<div class="pass-insight">'+icon('hold')+'<span><b>'+say('Forgeheart · Yours to keep','熔炉之心 · 永久获得')+
      '</b><br>'+say('Your next strike releases a shockwave. Time a perfect guard with K to charge it again.','下一击释放冲击波。按 K 完美格挡可再次充能。')+'</span></div>'+
      '<p>'+(p.village?say('Tova, the smith you freed in Frosthaven, offers to build an ancient forge in your kingdom.','你在霜港村救出的铁匠托瓦愿在你的王国建造远古锻炉。'):
        say('You recovered the designs for an ancient forge. Take them home to teach a settlement.','你找到了远古锻炉的图纸，带回王国传授给一座城镇。'))+'</p>':
      '<p>'+(p.village&&(p.explore||p.bridge&&p.outpost)?say('Frosthaven stays free. Regroup there with fresh troops. The citadel’s defenders will return.','霜港村将保持自由。带援兵来村里重整旗鼓，要塞守军会再次集结。'):
        say('Regroup at home. Free the village for healing and stronger attacks.','返回王国重整旗鼓。解救村民可获得治疗和力量。'))+
        (p.siege?.built?say(' Tova will rebuild your engine.','托瓦会重造攻城器械。'):'')+
        (p.boss.active?say(' Guard just before the hammer hits to expose its core.','巨锤落下前格挡，让核心暴露。'):'')+'</p>'),
    choice('return','F',say('Return home','返回王国'))+'<small>'+p.troops.filter(u=>!u.local&&(u.hp||u.name)).length+' / '+p.troops.filter(u=>!u.local).length+say(' returning',' 归来')+'</small>')
}
