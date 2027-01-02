import { waypoint } from '../game/map'
import { dist2, type Frame } from '../game/model'
import type { Tide } from '../game/tide'
import { say } from '../i18n'
import { companyBadge } from './companyIdentity'
import { enemyBadge, enemyName } from './enemyHeraldry'
import { icon } from './icons'
import { pinCompany } from './offensiveBook'
import { postName } from './reinforcementText'
import type { Tale } from './trails'

const tideTitle=()=>say('The Turning of the Tide','战局逆转')

export function currentTide(f:Frame){
  const t=f.basin?.journey?.conquest?.rival?.tide
  return t&&(t.ended===undefined||f.tick-t.ended<12*60)?t:undefined
}

// Keep the regroup order accessible after the battlefield notice fades.
export function tideDebrief(f:Frame){
  const rival=f.basin?.journey?.conquest?.rival,t=rival?.tide
  if(t?.trial||t?.phase==='retaken'&&t.regrouped===undefined&&
    !rival?.offensive&&f.basin!.frontier!.towns[t.target!].owner===1)return t
  return currentTide(f)
}

export function supportOrder(f:Frame,t:Tide){
  return t.post===undefined||t.post<0?say('Ride with me','随我出征'):say('Guard ','守卫')+postName(f,t.post)
}

function threat(f:Frame,t:Tide){
  const town=postName(f,t.target??t.base)
  switch(t.phase){
    case 'rally':return say('Regrouping at ','敌军重整于')+town
    case 'march':return say('Marching on ','敌军进攻')+town
    case 'battle':return say('Defend ','保卫')+town
    case 'held':return town+say(' held',' 守住了')
    case 'retaken':return town+say(' fell',' 失守')
    case 'broken':return say('Rally broken','敌军集结失败')
    case 'withdraw':return say('Rival withdrew','敌军撤退')
  }
}

function direction(f:Frame,id:number){
  const hero=f.heroes[0],b=f.basin!,town=b.frontier!.towns[id]
  if(dist2(hero,town)<280**2)return ''
  const step=waypoint(hero,town,b.freeze,b.journey?.walking?.breaches),dx=step.x-hero.x,dy=step.y-hero.y
  return (Math.abs(dx)>Math.abs(dy)?dx>0?'D':'A':dy>0?'S':'W')+' · '
}

function shortage(t:Tide){
  switch(t.blocked){
    case 'food':return say('Waiting for provisions','粮草不足')
    case 'base':return say('Rally disrupted','集结受阻')
    case 'ranks':return say('Waiting for soldiers','兵力不足')
    default:return ''
  }
}

// These points are flags from the report, never the unseen positions of troops.
export function tideRoutes(f:Frame,t:Tide):Tale[]{
  const places=f.basin!.frontier!.towns
  return [t.base,...t.towns].sort((a,b)=>Number(b===t.target)-Number(a===t.target)).map(id=>{
    const base=id===t.base,mark=postName(f,id)
    const hint=base?say('Enemy rally point','敌军集结地'):
      say(t.guards[t.towns.indexOf(id)]+' defenders nearby','附近守军 '+t.guards[t.towns.indexOf(id)]+' 人')
    return {kind:base?'rival':'front',place:places[id],mark,hint,target:'tide/'+id,radius:150,
      title:(base?say('Raid ','袭击'):say('Guard ','守卫'))+mark,story:hint}
  })
}

export function tideBook(f:Frame,t:Tide){
  const j=f.basin!.journey!,towns=f.basin!.frontier!.towns
  const ours=(id:number)=>towns[id].owner===0&&(!j.realms||j.pledged.includes(id))
  const ready=t.phase==='rally',base=postName(f,t.base),target=t.target===undefined?'':postName(f,t.target)
  const done=t.ended!==undefined,available=t.support&&t.supportCount>0&&!done
  const banner=t.standard===undefined?say('Rival army','敌国大军'):enemyName(t.standard)
  const title=(t.captain?t.captain+' · ':'')+banner
  const line=ready&&j.realms?say('The rival lost two towns. Survivors at '+base+' are looking for a weak flag to retake.',
    '敌军连失两城。残部正向'+base+'集结，准备夺回守备薄弱的城镇。'):
    ready?say('You took both towns. The survivors are gathering at '+base+' to strike a weak flag.',
    '你已连下两城。敌军残部正向'+base+'集结，准备反攻守备薄弱的城镇。'):
    done?threat(f,t):say((t.captain??'The rival')+' has committed to '+target+'. Hold the flag.',
      (t.captain??'敌军')+' 已向'+target+'发动反攻。守住军旗。')
  const account=say(t.veterans+' veterans · '+t.recruits+' recruits · '+t.cost+' provisions '+(t.target===undefined?'needed':'spent'),
    t.veterans+' 名老兵 · '+t.recruits+' 名新兵 · '+(t.target===undefined?'需要':'消耗')+t.cost+' 份粮草')
  const rows=t.towns.map((id,i)=>{
    const town=postName(f,id),seen=t.scouts?.[i]
    const detail=done?say('At battle’s end','战斗结束时'):seen==null?say('Defenders nearby','附近守军'):
      say('Defenders nearby · Scouts saw '+seen,'附近守军 · 敌方侦察发现 '+seen+' 人')
    const home=f.basin!.frontier!.towns[id]
    const c=f.basin!.journey!.standard?.companies?.find(c=>c.captain&&dist2(f.armies[0][c.captain.slot],home)<420**2)
    const guard=c?.captain?c.captain.name:''
    const mark=c?companyBadge(c.color):icon('hold')
    const ink=t.target===id?'#ffcf88':'#88e7d3'
    return `<div class="offensive-line" style="--silk:${ink}">
      ${mark}<div><b>${town}${guard?' · '+guard:''}</b><small>${detail}</small></div>
      <strong>${t.guards[i]}</strong></div>`
  }).join('')
  const button=(id:number,i:number)=>{
    const selected=t.ordered&&(t.post??-1)===id
    const unavailable=id>=0&&!ours(id)
    const order=id<0?say('Ride with me','随我出征'):say('Guard ','守卫')+postName(f,id)
    return `<button data-tide="${id}" data-company-choice="${i+1}" aria-keyshortcuts="${i+1}"
        aria-pressed="${!!selected}" ${selected||unavailable?'disabled':''}>
      <b><kbd>${i+1}</kbd>${order}</b>${unavailable?'<small>'+(j.realms?.otherTowns.includes(id)?
        say('Only its ruler can post guards','仅本城领主可派驻军'):say('Retake the flag first','先夺回军旗'))+'</small>':
        selected?'<small>'+say('Current order','当前军令')+'</small>':''}</button>`
  }
  const prompt=available?say((t.ordered?'Redirect ':'Command ')+t.support+' · '+t.supportCount+' troops',
    (t.ordered?'改派 ':'指挥 ')+t.support+' · '+t.supportCount+' 人'):''
  const fallback=t.phase==='retaken'&&towns[t.target!].owner===1&&t.regrouped===undefined?
    t.towns.find(id=>ours(id)&&!towns[id].orcs):undefined
  const occupied=!available&&!done&&j.standard?.companies?.some(c=>!c.primary&&c.captain)&&!f.basin!.teams[0].squads.includes(null)
  const choice=fallback!==undefined?`<div class="offensive-options"><button data-tide="${fallback}" data-regroup data-company-choice="1">
      <b><kbd>1</kbd>${say('Regroup at ','集结于')+postName(f,fallback)}</b>
      <small>${say('Send your field troops and reinforcements to the surviving flag.','让主力和援军前往仍在我方手中的军旗。')}</small></button></div>`:
    available?`<div class="offensive-call">${prompt}</div>
    <div class="offensive-options">${[...t.towns,-1].map(button).join('')}</div>`:
    done?'':`${occupied?'<small>'+say('All squads are busy. Recall one with Tab, or lead the defense yourself.','分队已全部派出。按 Tab 召回一队，或亲自领兵防守。')+'</small>':''}
      <div class="offensive-options"><button data-company-ride>${say('Lead the defense','亲自领兵防守')}</button></div>`
  const hint=ready?say('Hold your flags or raid '+base+' to stop recruitment. P reopens orders.',
    '守住两城，或突袭'+base+'阻止征兵。按 P 可更改军令。'):
    t.regrouped!==undefined?say('Rally ordered at '+postName(f,t.regrouped)+'. Press 1 in the field to lead the survivors.',
      '已下令在'+postName(f,t.regrouped)+'集结。回到战场按 1 率领幸存者。'):
    done?say('P → History · Review the counterattack','P → 历程 · 查看反攻战报'):
    say('Reinforce the square. Click a captain to pin a live view.','增援广场。点击队长名字可固定实况小窗。')
  return `<div class="offensive-book tide-book">
    <div class="company-caption">${tideTitle()}</div><p>${line}</p>
    <div class="offensive-roles">
      <div class="offensive-line" style="--silk:#ffad86">${t.standard===undefined?icon('solo'):enemyBadge(t.standard)}
        <div><b>${title}${ready&&t.blocked?' · '+shortage(t):''}</b>
        <small>${account}</small></div><strong>${t.count}</strong></div>
      ${rows}
    </div>${choice}<small>${hint}</small>
  </div>`
}

export function tideHud(f:Frame,t:Tide,pinned?:string){
  const rally=t.phase==='rally',done=t.ended!==undefined
  const id=t.target??t.base,town=postName(f,id),key=direction(f,id)
  const goal=done?threat(f,t):rally?key+say('Raid ','突袭')+town:key+say('Defend ','驰援')+town
  const title=rally?shortage(t)||say('Hold or disrupt rally','守城或打断敌军集结'):tideTitle()
  const status=done?say('Legion','军团战史'):rally?say(t.count+' rallied',t.count+' 人集结'):say('Orders','军令')
  const leader=f.basin!.journey!.standard?.companies?.find(c=>c.primary)
  const guard=leader?.captain&&t.towns.find(id=>dist2(f.armies[0][leader.captain!.slot],f.basin!.frontier!.towns[id])<420**2)
  const primary=guard!==undefined&&leader?.captain?pinCompany(f,pinned,leader.color,leader.captain.name,leader.members.length,postName(f,guard)):''
  const support=t.supportColor!==undefined&&t.support&&t.supportCount?
    pinCompany(f,pinned,t.supportColor,t.support,t.supportCount,supportOrder(f,t)):''
  return `<button data-offensive-orders><b>${title}</b><kbd>P</kbd>
    <strong>${goal}</strong><span>${status}</span></button>${done?'':primary+support}`
}
