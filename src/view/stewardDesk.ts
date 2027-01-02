import type { FrontierTown } from '../game/frontier'
import type { Frame } from '../game/model'
import { STEWARD_RESIDENTS, STEWARD_STAGES, STEWARD_YEARS, type StewardView } from '../game/stewards'
import type { TownMemory } from '../game/townMemory'
import { say } from '../i18n'
import { townName } from './frontierText'
import { icon } from './icons'
import { stewardPortrait } from './stewardArt'
import { duration } from './memoryText'
import { lessonView } from './residentDesk'
import { teachingQuote } from './successionText'
import { successorPreview } from './townChronicle'
import { candidates, captainFigure, captainResults, captainStatus, hallName, hallPurpose, hallTraining, type Candidate } from './stewardText'
import type { Plan } from './townDesk'

function afterLeaving(site:StewardView){
  const line=site.line!,pupil=line.heir.name,hall=hallName(site.gift)
  return line.inherited!==undefined?
    say(pupil+' keeps the '+hall+' open.',pupil+'继续管理'+hall+'。'):
    say(pupil+'’s lessons pause until '+line.mentor+' returns.',pupil+'的课程暂停，'+line.mentor+'回来后继续。')
}

function consequence(p:Candidate,t:FrontierTown,current?:StewardView,m?:TownMemory,origin?:StewardView){
  const {name,gift}=p.companion
  if(p.serving){
    if(gift==='oath'&&m?.successor)return say('Recall '+name+' to your party. '+m.successor+' will keep the lodge open and the town will keep building.',
      '召回'+name+'入队。'+m.successor+'会继续管理疗愈所，居民会自行建设。')
    if(current?.line)return say('Recall '+name+' to your party. ','召回'+name+'入队。')+afterLeaving(current)
    if(current?.state==='away')return say('Send the army home to resume work. Recall removes this appointment.','让军队归驻地即可复工。召回会解除队长职务。')
    if(gift==='oath'&&m)return m.lodge?
      say('Recall now and basic care continues. Training pauses until '+name+' returns to duty.','现在召回会保留基础治疗。'+name+'重新到岗后恢复教学。'):
      say('Recall pauses construction. Keep '+name+' here to train a successor.','召回会暂停施工。让'+name+'留守可培养接班人。')
    if(t.life&&current?.stage!==3)return say('Recall pauses the hall. Train a local successor to keep it open without '+name+'.',
      '召回后设施暂停运作。培养一名本地接班人，'+name+'离开后也能继续运作。')
    return say('Recall brings '+name+' back to your party. The hall stops work but keeps its progress.',
      '召回'+name+'回到队伍。设施暂停运作，进度保留。')
  }
  if(p.blocked)return p.blocked+' · '+say('Choose another companion or return later.','请选择其他同伴，或稍后再来。')
  const moving=p.origin?say(name+' leaves '+p.origin+' to lead '+townName(t)+'.',name+'从'+p.origin+'调至'+townName(t)+'。'):
    say(name+' leaves your party to lead '+townName(t)+'.',name+'离开你的队伍，前往管理'+townName(t)+'。')
  const handoff=current?.slot!==undefined?say(current.name+' returns to your party. ',current.name+'回到队伍。')+
    (current.line?afterLeaving(current):m?.successor?say(m.successor+' keeps the lodge open.',m.successor+'继续管理疗愈所。'):
      m?.lodge&&current.gift==='oath'?say('The lodge stays. Lessons pause.','疗愈所保留，教学暂停。'):
      current.slow?say('Both projects keep their progress.','两项工程保留各自进度。'):say('Town progress carries over.','城镇进度保留。')):
    m?.successor?say(m.successor+' keeps the lodge open.',m.successor+'继续管理疗愈所。'):
    m&&gift==='oath'?say('A trained successor can take over later.','接班人学成后可独立管理。'):
    t.danger?say('Work starts when the town is safe.','城镇安全后开始工作。'):say('Recall anytime from Towns or Army.','随时可以在城镇或军队页面召回。')
  return moving+' '+(origin?.line?afterLeaving(origin)+' ':'')+handoff
}

function project(f:Frame,p:Candidate,t:FrontierTown,sites:StewardView[]){
  const j=f.basin!.journey!,memory=j.memory
  const origin=p.origin?j.stewards!.find(s=>s.slot===p.companion.index):undefined
  const current=sites.find(s=>s.slot!==undefined)
  const site=memory||t.life?sites.find(s=>s.gift===p.companion.gift):sites.find(s=>!s.persisted)
  const gift=p.companion.gift,stage=site?.stage??0
  const local=memory?.town===t.id?memory:undefined
  const lodge=gift==='oath'?local:undefined
  const effect=consequence(p,t,current,local,origin)
  if(lodge?.successor&&p.serving)return successorPreview(lodge,effect)
  const tasks=lodge?[say('Open the lodge','开设疗愈所'),
    lodge.apprentice?say('Take on '+lodge.apprentice+' as apprentice','收'+lodge.apprentice+'为徒'):say('Take on a local apprentice','招收本地学徒'),
    say('Train a successor','培养接班人')]:
    [say('Open the hall','设施开张'),hallTraining(gift)+say(' from local recruits','（本地新兵）'),
      t.life?say('Train a local successor','培养本地接班人'):memory?say('Expand the hall','扩建设施'):say('Expand the town','扩建城镇')]
  const times=memory?STEWARD_YEARS:STEWARD_STAGES
  const elapsed=stage===3?times[2]:times[stage]-(site?.seconds??times[0])
  const clock=!p.serving?say('Time on duty','所需在岗时间'):site?.state==='working'?say('Time left','剩余时间'):
    site?.state==='travel'?say('Starts on arrival','到达后开工'):say('Work paused','暂停施工')
  const status=lodge?.successor?say(lodge.successor+' runs the lodge',lodge.successor+'接管疗愈所'):
    site?.line?.inherited!==undefined?say(site.line.heir.name+' can run it alone',site.line.heir.name+'可独立管理'):
    site?.line&&!p.serving?say('Resume teaching ','继续教导')+site.line.heir.name:
    lodge?.apprentice&&p.serving&&site?.state==='working'?say('Teaching '+lodge.apprentice,'教导'+lodge.apprentice):
    p.serving&&site?site.state==='working'&&!stage?say('Under construction','正在建造'):captainStatus(site):
    site?.stage?say('Keep existing progress','沿用现有进度'):say('Planned','规划中')
  const record=site&&captainResults(site)
  const mentor=site?.line
  return `<div class="captain-hall">
    ${stewardPortrait(gift,p.serving&&stage?stage:3)}
    <div><strong>${hallName(gift)}</strong><b>${status}</b>
    <div>${hallPurpose(gift)}</div></div>
  </div>
  ${mentor?`<div class="captain-voice"><b>${mentor.mentor}</b> “${teachingQuote(f,mentor,hallName(gift),false,gift)}”</div>`:''}
  ${site?.line?lessonView(t,site.line,site):`<div class="captain-milestones">${tasks.map((task,i)=>{
    const done=i<stage,seconds=Math.max(1,Math.ceil(times[i]-elapsed))
    return `<div class="${done?'finished':i===stage?'next':''}">
      <i>${done?'✓':i+1}</i><span>${task}</span>
      <small>+${STEWARD_RESIDENTS[i]}${say(' residents',' 居民')}</small>
      <b>${done?say('Done','已完成'):memory?duration(seconds):seconds+say('s','秒')}</b>
    </div>`
  }).join('')}</div>`}
  <div class="captain-results">${record||say('Each stage adds residents and prosperity.','每阶段增加居民和繁荣度。')}
    ${stage<3&&!site?.line?'<b>'+clock+'</b>':''}</div>
  <div class="captain-effect">${effect}</div>`
}

export function captainPlans(f:Frame,t:FrontierTown):Plan[]{
  const j=f.basin!.journey!,sites=j.stewards!.filter(s=>s.town===t.id)
  const memory=j.memory,local=memory?.town===t.id?memory:undefined
  const current=sites.find(s=>s.slot!==undefined)
  const people=candidates(f,t.id)
  if(!people.length&&!local?.successor)return [{
    label:say('No companions yet','尚无同伴'),art:icon('people'),status:'',info:'',
    description:say('Rescue a traveler','救助旅人'),
    preview:'<div class="captain-effect">'+say('Fight alongside a traveler to earn a companion. Leave them here to build a hall and train local troops.',
      '和旅人并肩作战，让他们加入你的队伍。留下同伴管理城镇，建造设施并训练当地士兵。')+'</div>'
  }]
  const plans:Plan[]=people.map(p=>({
    label:p.companion.name,art:captainFigure(p.companion.gift),description:p.role,
    status:p.blocked??(p.serving?say('Captain here','本城队长'):p.origin??say('In party','同行中')),
    missing:!!p.blocked,info:'',preview:project(f,p,t,sites),
    action:p.blocked?undefined:{id:'appointment',label:p.action,message:{type:'field',round:f.round,
      order:{banners:{action:'captain',town:t.id,slot:p.serving?-1:p.companion.index}}}}
  }))
  // Opening the lodge after recall should show the town's work first.
  // The resident physician cannot join an army or displace a captain.
  if(local?.successor&&current?.gift!=='oath'){
    plans.splice(current?1:0,0,{art:stewardPortrait('oath',3),label:local.successor,
      description:say('Local physician','本地医师'),status:say('Runs the lodge','管理疗愈所'),info:'',preview:successorPreview(local)})
  }
  return plans
}

// The selected companion's preview describes one post. Recalling or
// changing that captain leaves every other graduate on duty.
export function residentHalls(f:Frame,t:FrontierTown){
  const sites=f.basin!.journey!.stewards!.filter(s=>s.town===t.id&&s.slot===undefined&&s.line?.inherited!==undefined)
  if(!sites.length)return ''
  return `<div class="resident-halls"><b>${say('Run by residents','居民自主经营')} · V</b>
    ${sites.map(s=>`<span>${s.line!.heir.name} · ${hallName(s.gift)}</span>`).join('')}</div>`
}
