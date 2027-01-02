import type { Frame } from '../game/model'
import type { Offensive } from '../game/offensive'
import { say } from '../i18n'
import { companyBadge,companyHue,companyName } from './companyIdentity'
import { crown } from './icons'
import { flankStatus,mainStatus,offensiveResult,reliefStatus,wingStatus } from './offensiveText'
import { postName, postedLeader } from './reinforcementText'

const name=()=>say('The Great Offensive','全面攻势')

function canWatch(f:Frame,color:number){
  return f.basin!.journey!.standard?.companies?.some(c=>c.color===color&&c.members.length&&(c.captain||c.fallen))
}

export function offensiveBlock(f:Frame,o:Offensive):string|undefined{
  if(o.phase!=='ready')return
  // The army can change before the next periodic campaign proposal.
  const slots=f.basin!.teams[0].squads.filter(q=>!q).length
  if(slots<2||o.reason==='squad')return slots<2?
    say('Needs two free squads · '+slots+' available. Recall '+(slots?'one squad':'two squads')+' in Tab or wait for orders to finish.',
      '两位队长需要两个空闲分队，现有 '+slots+' 个。按 Tab 召回 '+(2-slots)+' 个分队，或等当前任务结束。'):
    say('Two squads are available. Waiting for the captains to confirm.','两个分队已空出，请等队长确认准备就绪。')
  if(o.reason==='busy'){
    for(const c of f.basin!.journey!.standard?.companies??[]){
      if(!c.captain||c.color!==o.leadColor&&c.color!==o.supportColor)continue
      const hint=postedLeader(f,c.captain.slot,c.captain.name)
      if(hint)return hint
    }
    return say('Wait for the captains to recover or finish their orders.','请等队长恢复或完成当前任务。')
  }
  if(o.reason==='few')return say('Gather 12 for the siege, 6 for support and 12 free troops to follow you.',
    '攻城需 12 人，支援需 6 人，另需 12 名可随你出征的士兵。')
}

export function offensiveBook(f:Frame,o:Offensive){
  const main=postName(f,o.main),flank=postName(f,o.flank)
  const ready=o.phase==='ready',ended=o.phase==='ended',screen=o.plan==='screen'
  const result=(town:string,taken?:boolean)=>town+(taken?say(' · Taken',' · 已占领'):say(' · Uncaptured',' · 未占领'))
  const mainOrder=ended?result(main,o.mainTaken):mainStatus(f,o)
  const siegeOrder=ended?result(flank,o.flankTaken):flankStatus(f,o)
  const plan=screen?say('Cut off relief','截断援军'):say('Reinforce '+main,'增援'+main)
  const wingOrder=ready?say('Awaiting your orders','等待你的命令'):plan+' · '+wingStatus(f,o)
  const blocked=offensiveBlock(f,o)
  const row=(color:number,who:string,count:number,order:string)=>{
    const title=who+' · '+companyName(color)
    const watch=!ready&&canWatch(f,color)
    return `<div class="offensive-line" style="--silk:${companyHue(color)}">
      ${companyBadge(color)}<div><b>${title}</b><small>${order}</small></div><strong>${count}</strong>
      ${watch?'<button data-observe="'+color+'" aria-label="'+say('Watch ','观战 · ')+who+'">'+say('Watch','观战')+'</button>':''}</div>`
  }
  const choice=(cut:boolean,key:number)=>{
    const order=cut?say('Cut off relief','截断援军'):say('Reinforce me','增援主力')
    const hint=cut?say('Intercept the enemy column, then join you.','截击敌方援军，随后与你会合。'):
      say('Attack '+main+' with you. Leave the road open.','与你合攻'+main+'，放弃拦截。')
    return `<button data-offensive="${cut?'screen':'reinforce'}" data-company-choice="${key}"
      aria-keyshortcuts="${key}" ${blocked?'disabled aria-describedby="offensive-block"':''}><b><kbd>${key}</kbd>${order}</b><small>${hint}</small></button>`
  }
  const redirect=!(o.wing==='lost'||o.wing==='return'||o.wing==='overridden'||o.relief==='arrived'||o.relief==='repelled')
  const first=ready?say('You lead the main army into '+main+'. '+o.lead+' attacks '+flank+' at the same time.',
    '你亲率主力攻打'+main+'，'+o.lead+' 同时向'+flank+'进攻。'):
    ended?offensiveResult(o):say(o.lead+' → '+flank+'　·　You → '+main,o.lead+' → '+flank+'　·　你 → '+main)
  const news=reliefStatus(f,o)
  const recall=ended?say('Dismiss report','收起战报'):say('Call off the offensive','取消攻势')
  return `<div class="offensive-book">
    <div class="company-caption">${name()}</div>
    <p>${first}</p>
    <div class="offensive-roles">
      <div class="offensive-line" style="--silk:#ffda78">${crown}<div><b>${say('You · Main army','你 · 主力军')}</b>
        <small>${mainOrder}</small></div><strong>${o.mainCount}</strong></div>
      ${row(o.leadColor,o.lead,o.leadCount,siegeOrder)}
      ${row(o.supportColor,o.support,o.supportCount,wingOrder)}
    </div>
    ${news?'<p class="offensive-news">'+news+'</p>':''}
    ${o.phase==='active'&&redirect?'<div class="offensive-call">'+say('Change '+o.support+'’s orders','调整 '+o.support+' 的军令')+'</div>':''}
    ${ready?`<div class="offensive-call"${blocked?' id="offensive-block" role="status"':''}>${blocked??say('Choose '+o.support+'’s orders to launch both attacks','给 '+o.support+' 下令，发动两路攻势')}</div>
      <div class="offensive-options">${choice(true,1)}${choice(false,2)}</div>
      <small>${blocked?'':say('Your troops follow you. Ride toward the marker, then press 3 to charge.','主力军会跟随你。朝标记行军，接敌时按 3 冲锋。')}</small>`:
      `<div class="offensive-options">
        ${!ended&&redirect?choice(!screen,screen?2:1):''}
        ${ended&&o.trial?'':'<button class="offensive-recall" data-offensive="cancel"><b>'+recall+'</b><small>'+
          (ended?say('Prepare another operation.','准备下一轮进攻。'):say('Recall both captains.','召回两位队长。'))+'</small></button>'}
      </div>
      <small>${ended?say('P → History · Review the battle','P → 历程 · 查看战报'):
        say('Click a captain in the field report to pin a live view. Watch opens fullscreen.','点击战场简报中的队长可固定实况小窗。选择「观战」可全屏跟随。')}</small>`}
  </div>`
}

// Keep the mission in the usual objective slot. A pin only changes the
// inset camera, so the hero and the field controls stay with the player.
export function pinCompany(f:Frame,pinned:string|undefined,color:number,who:string,count:number,order:string){
  const pin=String(color)===pinned
  const available=pin||canWatch(f,color)
  const action=pin?say('Unpin','取消'):say('Pin','固定')
  return `<button data-pin-company="${color}" style="--silk:${companyHue(color)}" aria-pressed="${pin}"
      title="${action+' · '+who}" ${available?'':'disabled'}>
    ${companyBadge(color)}<b>${who} · ${count}</b><span>${order}</span><i>${available?action:'–'}</i>
  </button>`
}

export function offensiveHud(f:Frame,o:Offensive,pinned?:string){
  const ready=o.phase==='ready',ended=o.phase==='ended'
  const task=ready?say('Choose a plan','选择战术'):ended?offensiveResult(o):mainStatus(f,o)
  return `<button data-offensive-orders><b>${name()}</b><kbd>P</kbd>
    <strong>${task}</strong><span>${ready||ended?say('Legion','军团战史'):say('You · ','你 · ')+o.mainCount}</span></button>
    ${ready||ended?'':
       pinCompany(f,pinned,o.leadColor,o.lead,o.leadCount,flankStatus(f,o))+pinCompany(f,pinned,o.supportColor,o.support,o.supportCount,wingStatus(f,o))}
  `
}
