import type { SiegeFront, SiegeOrder, SiegeReport, SiegeSortie } from '../game/captainSiege'
import { fieldForce } from '../game/fieldRoles'
import { onRoad } from '../game/ironConvoy'
import type { Frame } from '../game/model'
import { say, t } from '../i18n'
import { miniFigure } from './basinArt'
import { localSeat } from './playerColors'
import { postName, postedLeader } from './reinforcementText'
import './siegeOrders.css'
import { companyName } from './companyIdentity'
import { defenseOrders } from './occupationText'

type Surface='army'|'journal'

export function siegeOrder(button:HTMLButtonElement):SiegeOrder{
  if(button.dataset.siege==='recallGuard')return {action:'recallGuard',at:Number(button.dataset.at)}
  if(button.dataset.siege==='recall')return {action:'recallSiege'}
  return {action:'siege',town:Number(button.dataset.town),wait:button.dataset.siege==='wait'}
}

export function siegePhase(a:SiegeSortie,short=false){
  if(a.handoff!==undefined)return say('Banner down','军旗倒下')
  switch(a.phase){
    case 'waiting':return short?say('Wait','待命'):say('Waiting for scouts','等待侦察')
    case 'retreat':return say('Falling back','撤退中')
    case 'march':return short?say('March','行军'):say('Marching','行军中')
    case 'breach':return short?say('Breach','攻城'):say('Breaching the walls','攻破城墙')
    case 'capture':return (short?say('Flag','夺旗'):say('Taking the flag','夺旗中'))+' '+Math.floor((a.progress??0)*100)+'%'
  }
}

function succession(order:SiegeSortie|SiegeReport){
  const {name,predecessor:prior,decision}=order
  if(!prior)return ''
  switch(decision){
    case 'press':return say(name+' raised '+prior+'’s banner and pressed the attack.',name+' 接过 '+prior+' 的军旗，继续进攻。')
    case 'regroup':return say(name+' took command after '+prior+' fell and called the troops together.',prior+' 倒下后，'+name+' 接过指挥权，重新集结部队。')
    case 'withdraw':return say(name+' took command after '+prior+' fell and ordered a retreat.',prior+' 倒下后，'+name+' 接过指挥权，下令撤退。')
    default:return say(name+' took up '+prior+'’s banner.',name+' 接过了 '+prior+' 的军旗。')
  }
}

function officer(f:Frame,role:SiegeFront['role']){
  return miniFigure(role,0,false,f.basin!.teams[0].era,false,undefined,0,undefined,undefined,undefined,f.partner?localSeat(f):undefined)
}

function secondInCommand(lieutenant:NonNullable<SiegeFront['lieutenant']>,captain:string,f:Frame,down:boolean){
  const {name,role,frosthaven,merit,rescues}=lieutenant
  const deed=frosthaven?say('Frosthaven veteran','霜港村老兵'):
    rescues?say(rescues+(rescues===1?' rescue':' rescues'),'救援 '+rescues+' 次'):
    merit?say(merit+' merit',merit+' 功勋'):''
  const title=[say('Lt. '+name,'副队长 '+name),t(role),deed].filter(Boolean).join(' · ')
  const duty=down?say(name+' can take command by reaching the banner.',name+' 可在拾起军旗后接管指挥。'):
    say('If '+captain+' falls, '+name+' can fight on or lead a retreat.',captain+' 若倒下，'+name+' 可接过军旗，继续进攻或率军撤退。')
  return `<div class="siege-leader siege-lieutenant">${officer(f,role)}
    <span><b>${title}</b><small>${duty}</small></span></div>`
}

function blocked(f:Frame,s:SiegeFront){
  switch(s.reason){
    case 'wounded':return say(s.name+' must recover first.',s.name+' 需要先养伤。')
    case 'busy':return postedLeader(f,f.basin!.journey!.standard?.captain,s.name)??say(s.name+' is already on duty.',s.name+' 另有任务。')
    case 'squad':return say('Recall a squad to free a slot.','先召回一支小队，腾出编制。')
    case 'few':return say(s.available+'/12 · Bring '+(12-s.available)+' more free troops near '+s.name+'. Call reserves in Army or recruit at a town.',
      s.available+'/12 · '+s.name+' 身边还缺 '+(12-s.available)+' 人。在军队页调来援军或去城镇募兵。')
  }
}

function result(f:Frame,s:SiegeFront){
  const last=s.last
  if(!last||s.active)return ''
  if(last.event==='taken'&&s.trial){
    const place=postName(f,last.town)
    const timing=last.predecessor?succession(last):last.wait&&last.rival&&last.diversion!==undefined?
      say(last.name+' struck when scouts spotted '+last.rival+' riding to '+postName(f,last.diversion)+'.',
        '侦察兵发现'+last.rival+'驰援'+postName(f,last.diversion)+'，'+last.name+'趁机攻城。'):
      say(last.name+' attacked on your signal.',last.name+'奉命立即攻城。')
    return `<div class="siege-orders">
      <div class="siege-leader">${officer(f,last.role)}
        <span><b>${(last.company===undefined?last.name:companyName(last.company))+say(' took ','攻占了')+place}</b>
        <small>${say(last.left+' of '+last.sent+' troops survived',last.sent+' 人出征，'+last.left+' 人幸存')}</small></span>
      </div>
      <div class="siege-hint">${timing} ${say(place+' no longer supplies the rival army.',place+'不再向敌军提供补给。')}</div>
    </div>`
  }
  const label=last.event==='taken'?say('Captured','已攻占'):last.event==='withdraw'?say('Withdrew','已撤退'):
    last.event==='fallen'?say('Captain fell','队长阵亡'):last.event==='recalled'?say('Recalled','已召回'):
    last.event==='overridden'?say('Reassigned','已改派'):last.event==='closed'?say('Siege ended','围城结束'):''
  const count=last.left+'/'+last.sent
  const tally=last.event==='fallen'?say(count+' alive when '+last.name+' fell',last.name+' 倒下时尚有 '+count+' 人'):
    last.name+' · '+count+say(' survived',' 人幸存')
  const legacy=succession(last)
  return label?`<div class="siege-result">${postName(f,last.town)} · ${label} · ${tally}${legacy?'<br>'+legacy:''}</div>`:''
}

// Both panels use the same target and the same conditions. Changing the
// town only previews an order. An explicit button press commits troops.
export function siegeOrders(f:Frame,surface:Surface,preferred?:number){
  const b=f.basin!,r=b.journey!.conquest?.rival,s=r?.siege
  const tide=r?.tide&&(r.tide.trial||r.tide.ended===undefined)
  if(tide||r?.offensive?.trial||r?.offensive?.phase==='active'){
    const key=surface==='army'?'Tab → P → L':'L'
    const title=tide?say('The Turning of the Tide','战局逆转'):say('The Great Offensive','全面攻势')
    return '<div class="siege-orders"><div class="siege-heading">'+title+'</div>'+
      '<div class="siege-hint">'+key+say(' · Open Legion for orders and live reports',' · 打开军团战史，下达命令并查看实况')+'</div></div>'
  }
  if(s?.occupation&&(!s.occupation.outcome||s.price))return defenseOrders(f,s.occupation)
  if(!r||!s||r.raid)return ''
  const a=s.active,army=surface==='army'
  const town=a?.town??(preferred!==undefined&&s.towns.includes(preferred)?preferred:s.target??s.towns[0])
  if(!a&&(!s.towns.length||s.trial&&s.last?.event==='taken'))return s.trial?result(f,s):''
  const name=a?.name??s.name,place=postName(f,town)
  const down=a?.handoff!==undefined
  const wait=s.waitTowns.includes(town),pending=a?.phase==='waiting'&&!down
  const deputy=a?a.lieutenant:s.lieutenant
  const opening=s.standardTrial&&!a&&!s.last
  const diversion=s.trial?s.diversion:undefined
  const target=diversion!==undefined?postName(f,diversion):undefined
  // Fog can hide a town's live owner even when the briefing identifies it.
  const diversionOpen=diversion!==undefined&&!b.journey!.pledged.includes(diversion)&&
    !r.sources.some(q=>q.town===diversion&&q.known&&!q.held)
  const engines=say(s.engines+(s.engines===1?' siege engine':' siege engines'),s.engines+' 台攻城器械')
  const officers=a?siegePhase(a)+' · '+a.left+'/'+a.sent+say(' troops',' 人')+
    (a.foes?' · '+say(a.foes+' in sight','发现 '+a.foes+' 名敌军'):''):
    (opening?say('Wounded · Last Stand spent','负伤 · 背水之誓已用'):say(s.available+' troops',s.available+' 人'))+' · '+engines
  const leader=down?say(name+' has fallen',name+' 倒下了')+' · '+place:
    name+' → '+place+(opening?say(' · '+s.available+' troops',' · '+s.available+' 人'):'')
  const team=b.teams[0]
  const field=Math.max(0,fieldForce(f).length-(!s.staged&&!a&&!s.reason?s.available:0))
  const retained=!s.trial&&!a&&!s.reason?say('You keep '+field+' field troops.','你留下 '+field+' 名野战士兵。'):''
  const you=target&&diversionOpen&&(!a||pending)?`<div class="siege-you">
    ${miniFigure(team.plan.weapon,0,false,team.era,true,team.plan,team.mastery,team,b.journey!.hoard.worn,f.heroes[0].look,f.partner?localSeat(f):undefined)}
    <span><b>${say('You','你')} → ${target} · ${say(field+' troops',field+' 人')}</b>
      <small>${say('Ride south with S. Press 3 at the village to charge.','按 S 南下，到村口按 3 冲锋。')}</small></span></div>`:''
  const towns=!a&&!s.trial&&s.towns.length>1?`<div class="siege-towns ui-group" role="group" aria-label="${say('Siege target','围攻目标')}">
    ${s.towns.map(id=>`<button class="ui-button" type="button" ${army?'data-banner="siegeTarget"':''} data-siege-town="${id}" aria-pressed="${id===town}">${postName(f,id)}</button>`).join('')}
  </div>`:''
  const unavailable=!a&&(b.journey!.standard?.fallen?say('Recover the banner so another soldier can lead.','拾回军旗，让幸存的士兵接任。'):blocked(f,s))
  const relief=a?.returning!==undefined?say('Enemy reinforcements are returning.','敌方援军正在回防。'):''
  const hint=unavailable||(
    down?say('Wait for a survivor to raise the banner or recall the troops.','等待幸存者举起军旗，或召回部队。'):
    a?.predecessor?[succession(a),relief].filter(Boolean).join(' '):
    opening&&target&&diversionOpen?say('Draw Rurik to '+target+' to weaken the guard at '+place+'.','引 Rurik 驰援'+target+'，削弱'+place+'的守军。'):
    a?.phase==='retreat'?say(name+' is leading the survivors back to safety.',name+' 正带领幸存者撤至安全地带。'):
    a&&!pending?relief||(
      a.wait&&a.rival?say('Scouts saw '+a.rival+' leave. '+name+' took the opening.','侦察兵发现'+a.rival+'已离开。'+name+'已趁机出击。'):
      b.journey?.standard?.companies?.some(c=>c.primary)&&(!r.trial||s.price)?
        say('After capture the company will stay to guard the flag.','夺城后战团将留下守旗。'):
        say('The siege is underway. Survivors return to their duties.','围城进行中，幸存者会返回原岗位。')):
    target&&diversionOpen&&pending?say('Draw Rurik toward '+target+'. '+name+' will march as soon as scouts spot him away from '+place+'.',
      '将 Rurik 引向'+target+'。一旦侦察兵发现他远离'+place+'，'+name+'就会自动出击。'):
    target&&diversionOpen?say('Attack '+target+' to draw Rurik out of '+place+'. Spot him on the road so '+name+' can attack a weaker garrison.',
      '进攻'+target+'，引 Rurik 离开'+place+'。在路上发现他后，'+name+'就能趁守军减弱时攻城。'):
    pending?say('Still waiting. Spot the enemy captain far from home or order the attack now.','仍在等待。侦察到敌将远离驻地，或下令立即进攻。'):
    wait?say('Attack another enemy town. '+name+' can wait until scouts spot the captain far from '+place+'.',
      '佯攻另一座敌城。'+name+'可等到侦察兵发现敌将远离'+place+'后再出击。'):
    say('Send a detachment to break the walls and take the flag.','派出小队攻破城墙，夺取旗帜。'))
  const shift=!s.trial&&!a&&r.raider&&r.convoys?.some(c=>c.known&&onRoad(c))?4:0
  function order(mode:'wait'|'now'|'recall',key:number,title:string,copy:string){
    const primary=mode==='wait'||(mode==='now'&&(!wait||pending))
    return `<button type="button" class="ui-button${primary?' primary':''}" data-siege="${mode}" data-town="${town}" aria-keyshortcuts="${key}" ${army?'data-banner="siege"':''}>
      <kbd class="ui-key">${key}</kbd><span><b>${title}</b>${army?'':'<small>'+copy+'</small>'}</span></button>`
  }
  const waitFor=target?say('Wait for Rurik','等 Rurik 离城'):say('Wait for an opening','等待时机')
  const options=[
    !a&&wait&&order('wait',1+shift,waitFor,say('Strike when scouts see him leave','发现守将远离后出击')),
    (!a||pending)&&order('now',2+shift,say('Strike now','立即进攻'),pending?
      say('Stop waiting for the scouts','取消等待侦察兵'):say('Risk the full garrison','可能遭遇全部守军')),
    a&&order('recall',3,down?say('Recall troops','召回部队'):say('Recall '+name,'召回 '+name),say('Return to previous duties','恢复原任务'))
  ].filter(Boolean).join('')
  return `<div class="siege-orders">
    <div class="siege-heading">${s.stags?say('Banners of the Enemy','敌军战旗'):s.price?say('The Price of Victory','胜利的代价'):s.eyes?say('Through Their Eyes','身临其境'):s.remembrance?say('In Their Memory','铭记英魂'):s.brothers?say('Brothers in Arms','并肩作战'):s.standardTrial?say('The Standard Must Stand','军旗不倒'):s.trial?say('A war on two fronts','两线作战'):say('Independent siege','独立攻城')}${b.journey?.standard?.companies?.length?' · '+companyName(b.journey.standard.color):''}</div>
    ${towns}${you}
    <div class="siege-leader${down?' siege-fallen':''}">${officer(f,a?.role??s.role)}<span><b>${leader}</b><small>${officers}</small></span></div>
    ${deputy&&deputy.slot!==a?.slot&&f.armies[0][deputy.slot]?.hp?secondInCommand(deputy,name,f,down):''}
    <div class="siege-hint">${retained?retained+' ':''}${hint}</div>
    ${unavailable?'':'<div class="siege-actions ui-group">'+options+'</div>'}
    ${result(f,s)}
  </div>`
}
