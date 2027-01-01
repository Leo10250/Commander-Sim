import { adults } from '../game/peopleRules'
import { conversation } from './peopleDesk'
import { dayNumber } from '../game/campaignTime'
import type { FrontierTown } from '../game/frontier'
import type { Frame } from '../game/model'
import { HIGHLAND_WORK_SECONDS, residentFocus, type Calling, type LocalMoment, type LocalWork, type Resident, type SettlementLife, type Succession } from '../game/settlementTypes'
import type { StewardView } from '../game/stewards'
import { say } from '../i18n'
import { cultureName, townRank } from './frontierText'
import { duration } from './memoryText'
import { settlementPortrait, workerPortrait } from './settlementArt'
import { benefitText, identityName, localQuote, reasonText, residentOrigin, roleName, useText, workName } from './settlementText'
import { goodName } from './wealthNames'
import { stewardPortrait } from './stewardArt'
import { hallName, hallPurpose } from './stewardText'
import { firstService, legacyBenefit, legacyUse, teachingQuote } from './successionText'
import type { Plan } from './townDesk'
import { townMemorials } from '../game/memorial'
import { battlePlace,honored,lossNames,memoryLine } from './memorialText'

const day=(tick:number)=>say('Day ','第 ')+dayNumber(tick)+say('',' 天')

export function townReputation(t:FrontierTown){
  return t.life?.active ? identityName(t.life.active) : cultureName(t)
}

export function residentActivity(t:FrontierTown){
  const work=t.life?.projects.find(p=>p.done===undefined)
  return work ? say('Building ','建造中 · ')+workName(work.kind) : townReputation(t)
}

export function localSummary(t:FrontierTown){
  const l=t.life!
  return `<strong>${cultureName(t)}</strong>
    <small>${say('Trade deliveries','货物送达')} · ${l.trade}</small>
    <small>${say('Attacks survived','抵御袭击')} · ${l.defenses}</small>
    <small>${say('Refugees sheltered','收容难民')} · ${l.refugees}</small>
    <small>${say('Settlers welcomed','定居移民')} · ${l.settlers}</small>`
}

function ambition(kind:Calling){
  switch(kind){
    case 'watch':return say('If the fighting keeps up, I want archers watching the gate.','敌人要是继续进犯，我想让弓手守住城门。')
    case 'refuge':return say('When families flee here, I want a bed for everyone who needs one.','我希望每个逃难到这里的人都有张床。')
    case 'market':return say('If the wagons keep coming, we could put a roof over the stalls.','要是商队常来，我们就能给摊位搭个棚了。')
    case 'forge':return say('Bring enough metal through here and we could forge our own steel.','只要运来足够的金属，我们就能自己炼钢。')
    case 'harvest':return say('Give us a good stretch of peace and we could mill our own grain.','只要有段太平日子，我们就能自己磨面了。')
  }
}

function pauseText(reason:SettlementLife['pause']){
  switch(reason){
    case 'danger':return say('Work paused under attack','战斗中，暂停施工')
    case 'occupied':return say('Work paused under occupation','被占领，暂停施工')
    case 'people':return say('Waiting for more residents','等待更多居民')
    case 'lodge':return say('Finishing another building first','优先完工其他建筑')
    default:return ''
  }
}

type Place=LocalWork|StewardView

function needsBanner(t:FrontierTown,craft:Calling){
  return t.owner===-1&&(craft==='watch'||craft==='refuge')
}

// Keep the founding service and the pupil's contribution separate. A smith
// can keep a refuge open and bring steelworking to it at the same time.
export function lessonView(t:FrontierTown,line:Succession,hall?:StewardView){
  const {mentor,heir,previous,inherited,seconds,total,uses}=line
  const learned=inherited!==undefined
  const paused=hall?hall.state!=='working':t.danger||t.population<5||t.life?.pause==='occupied'
  const stage=learned?say('Took over · ','接管于')+day(inherited):
    (paused?say('Lessons paused · ','暂停授课 · '):say('Apprentice · ','学徒 · '))+duration(total-seconds)+say(' left',' 后出师')
  const when=!learned?say('Once trained · ','出师后 · '):needsBanner(t,heir.craft)?say('Under a kingdom’s banner · ','归属王国后 · '):''
  const serving=previous&&!learned?say(mentor+' still runs it while teaching.',mentor+'在授课期间继续管理。'):''
  return `<div class="resident-lesson">
    <div class="resident-status">
      <strong>${previous?previous+' → ':''}${mentor} → ${heir.name} · ${roleName(heir.craft)}</strong>
      <b>${stage}</b>
    </div>
    ${learned?'':`<progress max="${total}" value="${seconds}" aria-label="${heir.name}"></progress>`}
    <div>${when}${legacyBenefit(heir.craft)}${uses?' <b>· '+legacyUse(heir.craft,uses)+'</b>':''}</div>
    ${serving?`<small>${serving}</small>`:''}
  </div>`
}

function civicWork(f:Frame,t:FrontierTown,kind:Calling,work?:LocalWork){
  const ready=work?.done!==undefined
  const backed=!work&&t.life?.backing===kind
  const tag=backed?say('Next project','优先建设'):!work?say('Local idea','居民设想'):ready?say('Opened ','落成于')+day(work.done!):
    pauseText(t.life!.pause)||say('Building · ','建造中 · ')+duration(work.total-work.seconds)+say(' left','')
  const cause=backed?(t.life!.projects.length?say('The next plot opens two days after the first building.','首个项目落成两天后，居民才能筹建第二个项目。'):say('Requires peace, a free crew, a plot and five residents.','需要城镇安全、至少 5 名居民、空地和施工队。')):work?(work.line?work.lead.name+' · ':'')+reasonText(f,work.reason):
    say('Residents decide what to build. No captain needed.','由居民自行决定建设项目，无需任命队长。')
  const effect=needsBanner(t,kind)?say('Under a kingdom’s banner · ','归属王国后 · '):
    ready?'':work?say('Once open · ','完工后 · '):say('If built · ','若建成 · ')
  return `<div class="resident-work">
    ${settlementPortrait(kind)}
    <div>
      <div class="resident-status"><strong>${workName(kind)}</strong><b>${tag}</b></div>
      <small>${cause}</small>
      ${work&&!ready?`<progress max="${work.total}" value="${work.seconds}" aria-label="${workName(kind)}"></progress>`:''}
      <div>${effect}${benefitText(kind)}${work?.uses?' <b>· '+useText(work)+'</b>':''}</div>
    </div>
  </div>`
}

function captainHall(hall:StewardView){
  const learned=hall.line!.inherited!==undefined
  const keeper=learned?hall.line!.heir.name:hall.name
  const cause=hall.state==='lost'?say('Closed until you reclaim the town.','收复城镇后恢复运作。'):
    learned?say('Stays open without a captain.','无需队长也能继续运作。'):
    hall.slot===undefined?say('Reappoint '+keeper+' to resume lessons.','重新任命'+keeper+'后继续授课。'):
    say('Recalling the captain pauses lessons.','召回队长会暂停授课。')
  return `<div class="resident-work">
    ${stewardPortrait(hall.gift,hall.stage)}
    <div>
      <div class="resident-status"><strong>${hallName(hall.gift)}</strong><b>${keeper}</b></div>
      <small>${cause}</small>
      <div>${hallPurpose(hall.gift)}</div>
    </div>
  </div>`
}

function highlandWork(t:FrontierTown,r:Resident){
  const work=r.highland!
  const good=goodName(r.craft==='forge'?'steel':'fruit')
  const left=HIGHLAND_WORK_SECONDS-work.seconds
  const status=t.danger||t.life?.pause==='occupied'?say('Work paused','暂停工作'):
    left?duration(left)+say(' left',' 后入库'):say('Stores full','仓库已满')
  return `<div class="resident-work">
    ${workerPortrait(r.craft)}
    <div>
      <div class="resident-status"><strong>${legacyUse(r.craft,work.made)}</strong><b>${status}</b></div>
      <progress max="${HIGHLAND_WORK_SECONDS}" value="${work.seconds}" aria-label="${good}"></progress>
      <small>${say('Supplies 1 '+good+' every 3m of peace, even if the pass closes.','太平时每 3 分钟供应 1 份'+good+'，山路中断也能继续生产。')}</small>
    </div>
  </div>`
}

function residentPreview(f:Frame,t:FrontierTown,r:Resident,place?:Place,memory?:string){
  const work=place&&'lead' in place?place:undefined
  const hall=place&&'gift' in place?place:undefined
  const line=place?.line,kind=work?.kind??r.craft
  const title=hall?hallName(hall.gift):workName(kind)
  const quote=line&&(line.mentor===r.name||line.heir.name===r.name)?
    teachingQuote(f,line,title,line.heir.name===r.name,hall?.gift??work?.kind):
    work?localQuote(f,work):!r.highland?ambition(r.craft):r.craft==='forge'?
      say('I used to mend chains for Skadi. Here I forge steel for the people who broke them.','从前我替斯卡蒂修补锁链，如今我为砸断锁链的人炼钢。'):
      say('I wrapped the cuttings in snow for the trip. Look how well they’ve taken to this soil.','我用雪裹着枝条翻过山来。你看，它们在这里扎根了。')
  const from=residentOrigin(f,r.from)
  const intro=r.name+' · '+roleName(r.craft)+(from?say(' from ',' · 来自')+from:'')
  return `<div class="resident-speech"><strong>${intro}${line?`<span>${title}</span>`:''}</strong>${memory??'“'+quote+'”'}</div>
    ${line?lessonView(t,line,hall):''}
    ${hall?captainHall(hall):work||!r.highland?civicWork(f,t,kind,work):''}`
}

// Keep one card per person even if a pupil also founded a different
// workshop. At a door, put that conversation before any of their others.
export function residentPlans(f:Frame,t:FrontierTown):Plan[]{
  const {projects,residents}=t.life!
  const halls=f.basin!.journey!.stewards?.filter(v=>v.town===t.id&&v.line)??[]
  const focus=residentFocus(t,f.heroes[0],halls)
  const records=townMemorials(f.basin!.journey!.standard,t.id)
  const places:Place[]=[...projects,...halls]
  const original=residents.map(r=>{
    const memory=records.find(m=>m.witness?.name===r.name)
    const priority=(p:Place)=>p===(focus.hall??focus.work)&&r.name===focus.resident.name?4:
      p.line?.heir.name===r.name?3:p.line?.mentor===r.name?2:'lead' in p&&p.lead.name===r.name?1:0
    const mine=places.filter(p=>priority(p)>0).sort((a,b)=>priority(b)-priority(a))
    const place=mine[0],line=place?.line
    const status=line?.heir.name===r.name?line.inherited===undefined?say('Apprentice','学徒'):say('Successor','接班人'):
      line?.mentor===r.name?say('Mentor','师傅'):place&&'lead' in place?workName(place.kind):r.from!==undefined?
      say('From ','来自')+residentOrigin(f,r.from):say('Local idea','居民设想')
    return {art:workerPortrait(r.craft),label:r.name,description:roleName(r.craft),status,info:'',
      priority:memory&&!focus.hall&&!focus.work?5:place?priority(place):focus.resident.name===r.name?4:r.highland?1:0,
      preview:(mine.length?mine.map((p,i)=>residentPreview(f,t,r,p,!i&&memory?memoryLine(f,memory):undefined)).join(''):
        residentPreview(f,t,r,undefined,memory&&memoryLine(f,memory)))+
        (r.highland?highlandWork(t,r):'')}
  })
  const v=f.basin!.journey!.people
  if(!v)return original.sort((a,b)=>b.priority-a.priority)
  return adults(t,v.specialists).map(r=>{
    const local=original.find(q=>q.label===r.name)
    const p=conversation(f,t,r,local)
    p.priority=Math.max(p.priority,local?.priority??0)
    return p
  }).sort((a,b)=>b.priority-a.priority)
}

function moment(f:Frame,t:FrontierTown,e:LocalMoment){
  const n=e.count??1, source=residentOrigin(f,e.from)
  const from=source?say(' from ',' · 来自')+source:''
  const work=e.gift?hallName(e.gift):e.kind&&workName(e.kind)
  switch(e.event){
    case 'supplied':return e.name+say(' received ',' 收到')+goodName(e.good!)+' ×1'+
      (e.kind?' · '+workName(e.kind)+(e.count?say(' advanced ',' 工期缩短 ')+e.count+say('s',' 秒'):say(' prioritized',' 优先建设')):'')
    case 'settled':return say(n+(n===1?' settler':' settlers')+' arrived','迁入 '+n+' 名新居民')+from
    case 'hosted':return say('Sheltered '+n+(n===1?' refugee':' refugees'),'收容 '+n+' 名难民')+from
    case 'defended':return reasonText(f,{why:'defenses',count:n})
    case 'trade':return reasonText(f,{why:'trade',count:n,from:e.from})
    case 'changed':return e.owner===0?say('Joined your kingdom','加入你的王国'):e.owner===1?
      say('Fell to the rival kingdom','被敌国占领'):say('Left royal rule','脱离王国统治')
    case 'grew':return say('Grew into a ','发展为')+townRank({...t,rank:n})
    case 'started':return e.name+say(' began work on ','开始建造')+work
    case 'opened':{
      const original=t.life!.projects.find(p=>p.kind===e.kind&&p.lead.name===e.name)
      return e.name+say(' opened the ','建成了')+work+
        (original?.line?`<small>“${localQuote(f,original)}”</small>`:'')
    }
    case 'served':return work+' · '+useText({kind:e.kind!,uses:n})
    case 'lesson':return say(e.mentor+' took on '+e.name+' as an apprentice',e.mentor+'收'+e.name+'为徒')+' · '+work
    case 'inherited':return say(e.name+' took over the '+work+' from '+e.mentor,e.name+'从'+e.mentor+'手中接管了'+work)+
      (e.reason?' · '+reasonText(f,e.reason):'')
    case 'legacy':return e.name+' · '+work+' · '+legacyUse(e.craft!,n)+
      `<small>“${firstService(e.craft!,e.reason?.why,e.gift??e.kind)}”</small>`
    case 'passHeld':return e.name+say(' held the pass road against seven riders. All six travelers got through.','挡住了山路上的七名骑兵，六名旅人全部脱险。')
    case 'passBreach':return e.name+say(' led three travelers to safety when raiders broke through.','在劫匪冲破路障时救出了三名旅人。')
    case 'passShelter':return e.name+say(' made a home here for '+n+' travelers from the mountains.','为 '+n+' 名来自雪山的旅人安了家。')
    case 'mountainSmith':return e.name+say(' came from Frosthaven after the rescue and lit the ancient forge.','获救后从霜港村迁来，点燃了远古锻炉。')
    case 'highlander':return say(e.name+' the '+roleName(e.kind!).toLowerCase()+' moved here from Frosthaven.',roleName(e.kind!)+' '+e.name+' 从霜港村搬到这里。')
    case 'firstBatch':return e.name+(e.kind==='forge'?say(' forged a first batch of Sunsteel for the town.','为本镇炼出了第一批日钢。'):
      say(' brought in the first Moonfruit harvest from Frosthaven cuttings.','用霜港村带来的枝条收获了第一批月果。'))
    case 'taught':return from?e.name+' · '+roleName(e.kind!)+from:
      e.name+say(' took up a new trade · ','学会新手艺 · ')+roleName(e.kind!)
  }
}

export function localHistory(f:Frame,t:FrontierTown){
  const entries=t.life!.history.map(e=>({at:e.at,text:moment(f,t,e)}))
  for(const m of townMemorials(f.basin!.journey!.standard,t.id)){
    entries.push({at:m.raised!,text:battlePlace(f,m)+' · '+say('Remembering ','纪念 ')+lossNames(m)})
    if(m.visited!==undefined){
      const name=honored(m)?.name
      entries.push({at:m.visited,text:name?say('You laid flowers for '+name+'.','你为 '+name+' 献了花。'):say('You left flowers.','你在碑前献了花。')})
    }
  }
  const rows=entries.sort((a,b)=>b.at-a.at).map(e=>`<div><b>${day(e.at)}</b><span>${e.text}</span></div>`)
  return `<div class="resident-history">
    <strong>${say('Town history','城镇大事记')}</strong>
    ${rows.join('')||say('No milestones yet.','尚无大事记录。')}
  </div>`
}
