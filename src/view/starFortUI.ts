import {say} from '../i18n'
import type {StarAge} from '../game/starAge'
import {district,fortQuote,fortTown,mark,percent,repairBusy,targetPart,underAttack,
  type FortMark,type TownFort,type FortPart} from '../game/starFort'
import {townName} from './starNetworkUI'
import './starFort.css'

export type FortSelection={town:number;part:number}
const secs=(until:number,now:number)=>Math.max(0,Math.ceil((until-now)/60))+'s'
function partName(m:FortMark){
  const side={east:say('East','东'),west:say('West','西'),north:say('North','北'),south:say('South','南')}[m.side]
  return side+(m.gate?say(' gate','门'):say(' wall ','墙 ')+m.number)
}
export const fortName=(m:FortMark)=>townName(m)+' · '+partName(m)
export const fortDamage=(t:TownFort)=>t.parts.filter(p=>p.built&&p.hp<p.max)
export function fortThreat(v:StarAge,now:number){
  const w=v.works!,p=targetPart(v),t=fortTown(v)
  const stage=w.fleeing?say('Retreating','敌军撤退'):w.raiders.length?
    !p.built||!p.hp?say('Intercept raiders','拦截敌军'):say('Under siege ','遭袭 ')+percent(p)+'%':
    say('Raid in ','袭击倒计时 ')+secs(w.nextRaid,now)
  return fortName(mark(t,p))+' · '+stage
}
export function selectFort(v:StarAge,id:number):FortSelection{
  const t=fortTown(v,id)
  const pick=fortDamage(t).sort((a,b)=>percent(a)-percent(b))[0]??t.parts.find(p=>p.gate)??t.parts[0]
  return {town:id,part:id===v.forts!.focus?v.forts!.part:pick.index}
}

function diagram(t:TownFort,p:FortPart){
  const xs=t.parts.map(r=>r.a.x),ys=t.parts.map(r=>r.a.y)
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y
  const buttons=t.parts.map(r=>{
    const label=partName(mark(t,r))+' · '+(r.built?percent(r)+'%':say('Unbuilt','未建'))
    const color=!r.built?'blueprint':!r.hp?'gap':r.hp<r.max?'hit':r.gate?'gate':'wall'
    // The diagram uses the same world endpoints, fitted to a 1.6:1 field.
    const dx=r.dx/w,dy=r.dy/h/1.6
    const style=`left:${(r.x-x)*100/w}%;top:${(r.y-y)*100/h}%;width:${100*r.len*Math.hypot(dx,dy)}%;transform:translate(-50%,-50%) rotate(${Math.atan2(dy,dx)}rad)`
    return `<button style="${style}" class="${color}" data-star="segment-${r.index}" title="${label}" aria-label="${label}" aria-pressed="${r===p}">${r.gate?'<i></i>':''}</button>`
  }).join('')
  return `<div class="ft-map"><div class="ft-plan">${buttons}
    <div class="ft-pin"><canvas width="184" height="106" data-art="${t.role==='seat'?'academy':t.role==='forge'?'forge':'farm'}"></canvas>
    <b>${townName(t)}</b></div></div></div>`
}
function fix(v:StarAge,t:TownFort,p:FortPart,now:number){
  const a=district(v,t),{seconds,cost}=fortQuote(v,t,p)
  const blocked=underAttack(v,t)?say('After battle','战后修复'):repairBusy(v,t)?say('Crew busy','维修队忙碌'):
    a.kit<cost?say('Short by ','缺建材 ')+(cost-a.kit):''
  return `<button data-star="fort:repair:${t.id}:${p.index}" ${blocked||!a.owned?'disabled':''}>
    ${t.repair?.part===p.index?say('Repairing ','修复中 ')+secs(t.repair.end,now):blocked||say('Repair · ','修复 · ')+cost+say(' mat. · ',' 建材 · ')+seconds+'s'}</button>`
}

export function fortPanel(v:StarAge,now:number,selection:FortSelection,toggle:string,watch:string,buildings:string){
  const f=v.forts!,w=v.works!,t=fortTown(v,selection.town),p=t.parts[selection.part],a=district(v,t)
  const damaged=fortDamage(t)
  const tabs=f.towns.map(other=>{
    const n=fortDamage(other).length
    const name=townName(other)
    return `<button data-star="district-${other.id}" aria-pressed="${other===t}">${name} ${n?`<em>${n}${say(' damaged','处受损')}</em>`:''}
      <small>${district(v,other).kit}${say(' mat.',' 建材')} · ${other.guard.count}${say(' guards',' 驻军')}</small></button>`
  }).join('')
  const repairs=damaged.filter(s=>s!==p).map(s=>`<li class="df-hurt"><button data-star="segment-${s.index}">${partName(mark(t,s))}</button>
    <span>${s.hp?percent(s)+'%':say('Breach','破口')}</span>${fix(v,t,s,now)}</li>`).join('')
  const state=!p.built?say('Unbuilt','未建成'):!p.hp?say('Breach','已攻破'):percent(p)+'%'
  const wave=!!w.raiders.length
  const reason=!a.owned?say('Control lost','已失守'):!p.built?say('Build city walls first.','先在「建设」修筑环城石墙。'):
    !p.hp?say('Raiders can enter directly.','敌军和攻击可以直接穿过此处。'):
    say('Break this point to open a path for raiders.','耐久归零时，敌军能从此处入城。')
  return `<div class="df-body ft-body">
    <div class="ft-head"><div class="df-choice">${tabs}</div>
    <button class="ft-warning" data-star="locate-raid"><b>${fortThreat(v,now)}　›</b>
    <small>${say('Wave ','第 ')+w.defense!.wave+say(' · Locate target',' 波 · 定位受袭位置')}</small></button></div>
    <div class="df-cols">
      <section class="ft-inspect">
        <div class="df-line"><b>${say('Select a gate or wall','点选城门或墙段')}</b><span>${say('◆ Gate　▰ Wall','◆ 城门　▰ 城墙')}</span></div>
        ${diagram(t,p)}
        <div class="df-line"><b>${partName(mark(t,p))} · ${state}</b>
        ${p.built&&p.hp<p.max?fix(v,t,p,now):''}</div>
        <small>${reason}</small>
        <div class="df-choice">
          ${!p.built?`<button data-star="works">${say('Build walls →','前往建设 →')}</button>`:
          `<button class="ft-test" data-star="fort:raid:${t.id}:${p.index}" ${wave||!a.owned?'disabled':''}>${wave?say('Battle in progress','正在交战'):say('Provoke raid here · 5s','引敌攻此处 · 5 秒')}</button>`}
        </div>
        <small>${say('Provoking a raid changes the next wave. Damage and lost supplies persist.','引敌会改变下一波的袭击目标，战损和物资损失会保留。')}</small>
      </section>
      ${watch}
    </div>
    <div class="ft-maintain df-repair">${toggle}<div>${repairs||buildings?`<ol>${repairs}${buildings}</ol>`:
      `<small>${damaged.length?say('Repair the selected section above.','所选位置的修复操作和进度见上方。'):say('No repairs needed. One crew per town.','暂无损毁。每城各有一支维修队。')}</small>`}</div></div>
  </div>`
}
