import { say } from '../i18n'
import type { StarAge } from '../game/starAge'
import type { StarWorks, WorkKind, WorkLog } from '../game/starWorks'
import { fortName, fortDamage, fortPanel, type FortSelection } from './starFortUI'
import { fortTown, type TownFort } from '../game/starFort'
import { seatUnderAttack, damagedSites, isGate, repairQuote, siteBuilt, siteHP, sites, type Site } from '../game/starDefense'

export type TownPage='works'|'defense'|'history'|'network'
export const townTitle=(page:TownPage)=>page==='works'?say('Town construction','城镇建设'):
  page==='network'?say('Three towns','三城发展'):
  page==='defense'?say('Town defence','城镇防御'):say('Town report','城镇纪事')

export const siteName=(s:Site|WorkKind)=>({
  east:say('East gate','东门'),west:say('West gate','西门'),hall:say('Council hall','议会大厅'),
  farm:say('Moon fields','魔法农田'),tower:say('Bridge tower','东桥箭塔'),wall:say('City walls','环城石墙'),
  academy:say('Academy','魔法学院'),shrine:say('Healing spring','治疗圣所'),barracks:say('Mage barracks','法师兵营'),
})[s]

function consequence(s:Site){
  switch(s){
    case 'east':case 'west':return say('The breach lets troops and attacks through.','敌军和攻击可穿过门洞。')
    case 'hall':return say('Each material delivery takes 4s longer.','每份建材延迟 4 秒。')
    case 'farm':return say('Bonus materials, fruit and arrivals stop.','额外建材、月果和移民暂停。')
    case 'shrine':return say('Healing stops.','城内治疗暂停。')
    case 'tower':return say('The archer stops firing.','弓手停止射击。')
    case 'academy':return say('Lose faster research and 100 spell damage.','研究加速和法术伤害加成失效。')
    case 'barracks':return say('Recruitment stops.','法师停止入伍。')
  }
}

export function defenseLog(e:WorkLog){
  const gate=e.mark?fortName(e.mark):e.front?siteName(e.front):''
  const site=e.mark&&!e.site?gate:e.mark&&e.mark.role!=='seat'?say('Stores','仓库'):e.site?siteName(e.site):''
  switch(e.event){
    case 'alarm':return gate+say(' · Raid imminent · Protect ','即将遇袭 · 保护')+site
    case 'assault':return gate+(e.amount===1?say(' · Siege giant',' · 巨人攻城'):say(' · Raiders',' · 劫掠者来袭'))+' → '+site
    case 'damaged':return site+say(' struck · ','受损 · 剩余 ')+e.amount+'%'
    case 'broken':return site+say(' breached · Stop the intruders','已被攻破 · 拦截入城敌军')
    case 'rally':return gate+say(' · Captain rallied the watch · Stun 2s',' · 队长指挥反击 · 震慑敌军 2 秒')
    case 'disabled':return site+say(' disabled · ','停用 · ')+consequence(e.site!)
    case 'fixed':return site+say(' repaired','已修复')
    case 'plunder':return gate+say(' · Materials stolen −','失守 · 建材被抢 −')+e.amount
    case 'held':return gate+say(' · Attack repelled',' · 击退敌军')
    case 'escaped':return gate+say(' · Enemy withdrew',' · 敌军撤退')
    default:return ''
  }
}
const sec=(at:number,now:number)=>Math.max(0,Math.ceil((at-now)/60))
const safe=(name:string)=>name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const action=(cmd:string,label:string,disabled=false,chosen=false)=>
  `<button data-star="${cmd}" type="button" ${disabled?'disabled':''} ${chosen?'aria-pressed="true"':''}>${label}</button>`

export function threat(w:StarWorks,now:number){
  const d=w.defense!
  return siteName(d.front)+' · '+(w.fleeing?say('Retreating','敌军撤退'):w.raiders.length?
    w.sieger!==undefined?say('Siege giant','巨人攻城'):say('Raid in progress','敌军入侵'):
    say('Raid in ','遇袭倒计时 ')+sec(w.nextRaid,now)+'s')
}

export function townTabs(v:StarAge,page:TownPage){
  const n=damagedSites(v).length+(v.forts?.towns.reduce((s,t)=>s+fortDamage(t).length,0)??0)
  return `<nav class="df-tabs" aria-label="${say('Town','王城')}">
    ${v.network?action('network',say('Towns','三城'),false,page==='network'):''}
    ${action('works',say('Build','建设'),false,page==='works')}
    ${action('defense',say('Defence','城防')+(n?` <i>${n}</i>`:''),false,page==='defense')}
    ${action('history',say('Report','纪事')+(v.works?.recap?' •':''),false,page==='history')}
  </nav>`
}

export function lastBattle(w:StarWorks){
  const r=w.defense?.last
  if(!r)return ''
  const facts=[
    r.captain?say('Captain ','队长 ')+safe(r.captain):'',
    r.guard?say('Garrison ','驻军 ')+r.guard:say('No garrison','无驻军'),
    r.losses?say('Lost ','阵亡 ')+r.losses:'',
    r.breach?say('Breached','防线被破'):r.wardLeft!==undefined?say('Integrity ','耐久剩余 ')+r.wardLeft+'%':'',
    r.kills?say('Volley kills ','齐射击杀 ')+r.kills:'',
    r.rally?say('Captain rallied','队长反击'):'',
    r.mark&&r.mark.role!=='seat'?'':siteName(r.target)+(r.down?say(' disabled','停用'):r.damage?say(' −',' −')+r.damage+'%':say(' unharmed','未受损')),
    r.lost?say('Materials −','建材 −')+r.lost:say('No supplies lost','建材无损'),
  ].filter(Boolean)
  return `<div class="df-outcome"><b>${say('Wave ','第 ')+r.wave+say(' · ',' 波 · ')+(r.mark?fortName(r.mark):siteName(r.front))}
    ${r.cleared?say('Attack repelled','击退敌军'):r.lost?say('Plundered','遭到劫掠'):say('Enemy withdrew','敌军撤离')}</b>
    <small>${facts.join('　·　')}</small></div>`
}

function garrison(w:StarWorks,t?:TownFort){
  const order=t?'fort:guard:'+t.id+':':'guard:'
  const g=t?.guard??w.defense!.guard,n=g.count+g.available
  const state={idle:say('Unstaffed','未派驻'),march:say('Marching','换防中'),watch:say('Watching','值守中'),
    fight:say('In combat','交战中'),regroup:say('Recovering at the plaza','广场整备中')}[g.status]
  const pick=(count:2|4)=>{
    const size=Math.min(n,count)
    return action(order+count,say('Post ','驻守 ')+size+say('',' 人'),g.count===size||!size,g.count===size&&!!size)
  }
  return `<section class="df-post">
    <div class="df-line"><b>${say('Garrison','驻军')}　${g.count}</b><span>${state}${g.count?' · '+Math.ceil(g.hp)+' / '+g.max+' HP':''}</span></div>
    <small>${say('Detach troops from your army to meet each wave. Available ','从随行军中派兵，自动前往受袭方向。可调派 ')+g.available+say('.',' 人。')}</small>
    <div class="df-choice">${n?pick(2):''}${n>2?pick(4):''}${action(order+'release',say('Recall','撤回驻军'),!g.count)}</div>
    <div class="df-line"><b>${say('Captain','守城队长')}</b><span>${g.captain?safe(g.captain):say('Vacant','未任命')}</span></div>
    <small>${say('Stronger volleys. On breach, the captain and a nearby guard can stun enemies for 2s.','加强齐射。破防时，队长与一名驻军在场就能震慑敌军 2 秒。')}</small>
    <div class="df-choice">${g.captain?action(order+'dismiss',say('Relieve captain','解除队长职务')):
      action(order+'captain',g.candidate?say('Appoint ','任命 ')+safe(g.candidate):say('Post troops first','先派驻士兵'),!g.candidate)}</div>
    <b>${say('Standing orders','守城方针')}</b>
    <div class="df-choice">${action(order+'hold',say('Hold line','扼守防线'),false,g.mode==='hold')}
      ${action(order+'patrol',say('Patrol','巡防追击'),false,g.mode==='patrol')}</div>
    <small>${say('Hold covers the point under attack. Patrol pursues intruders into town.','扼守会在受袭位置阻击，巡防会追击突入城内的敌人。')}</small>
    ${t?`<small>${say('Three watches use all field squads. Recall one to delegate a quest.','三城同时驻军会用满三个野战编组。委派远征前可撤回一队。')}</small>`:''}
  </section>`
}

function repairs(v:StarAge,now:number,toggle:string){
  const w=v.works!,d=w.defense!,job=d.repair
  const live=sites.filter(s=>siteBuilt(v,s)&&(!v.forts||!isGate(s)&&siteHP(w,s)<100)).sort((a,b)=>siteHP(w,a)-siteHP(w,b))
  const rows=live.map(s=>{
    const hp=siteHP(w,s),{cost,seconds}=repairQuote(w,s)
    const doing=job?.site===s,blocked=!!job||!!v.forts?.towns[0].repair||seatUnderAttack(v)||w.kit<cost
    const label=doing?say('Repairing ','修复中 ')+sec(job.end,now)+'s':
      w.kit<cost?say('Need ','还缺 ')+(cost-w.kit)+say(' materials',' 建材'):
      say('Repair · ','修复 · ')+cost+say(' mat. · ',' 建材 · ')+seconds+'s'
    return `<li class="${hp<100?'df-hurt':''}"><div><b>${siteName(s)}</b>
        ${!hp?`<small>${consequence(s)}</small>`:''}</div>
        <span>${hp?hp+'%':isGate(s)?say('Breached','已破门'):say('Offline','已停用')}</span>
        ${hp<100?action('repair:'+s,label,blocked):''}</li>`
  }).join('')
  if(v.forts)return rows
  return `<section class="df-repair"><b>${say('Repairs','建筑修复')}</b>
    <small>${w.raiders.length?say('New repairs can start after the raid.','战斗结束后可安排新的修复。'):
    say('One repair crew works alongside builders. Pay with materials.','维修队可与施工队同时工作，开工时扣除建材。')}</small>
    ${toggle}<ol>${rows}</ol>
    ${!damagedSites(v).length?`<small>${say('All intact. A building at 0% stops working until repaired.','全部完好。耐久降至 0% 时建筑停用，修好后恢复。')}</small>`:''}</section>`
}

export function defenseDesk(v:StarAge,now:number,toggle:string,selection?:FortSelection){
  if(v.forts&&selection){
    const t=fortTown(v,selection.town)
    return fortPanel(v,now,selection,toggle,garrison(v.works!,t),t.role==='seat'?repairs(v,now,toggle):'')
  }
  const w=v.works!,d=w.defense!,ready=!w.raiders.length&&w.nextRaid-now>5*60
  const objective=d.attacking??d.target
  return `<div class="df-body">
    <div class="df-wave"><div><b>${say('Wave ','第 ')+d.wave+say('　',' 波　')+threat(w,now)}</b>
      <small>${d.attacking?say('Under attack','正在受击'):say('Raid target','袭击目标')} · ${siteName(objective)}　
      ${isGate(objective)?say('At 0%, enemies enter.','结界耗尽后敌军可入城。'):say('At 0% · ','停用后，')+consequence(objective)}</small></div>
      ${ready?action('defense:early',say('Call wave in 5s','提前迎敌 · 5 秒后开战')):''}</div>
    <div class="df-cols">${garrison(w)}${repairs(v,now,toggle)}</div>${lastBattle(w)}
    </div>`
}
