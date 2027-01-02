import type { Frame, Vec } from '../game/model'
import { dist2 } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import type { Workshop, Hybrid, Kin } from '../game/diaspora'
import { WORKSHOP_TICKS, hireTarget, receivingSquad } from '../game/workshop'
import { say } from '../i18n'
import { otherTown, townName, townOwner } from './frontierText'
import { kinColor, kinName, kinSkill, revivalStage as crownStage, stationed, teamwork } from './kinNames'
import { kinPortrait } from './kinFigures'
import { heldByDead as occupied } from './lessonTowns'
import { hireBlock, hireReason } from './recruitment'
import { controlsWorkshop, materialShortage, recruitWait, studied, trainingClue, trainingTerms } from './workshopTraining'
import type { Tale } from './trails'

const title=()=>say('The Impossible Army','不可能的军团')
const specialists=()=>say('Hybrid troops','混合兵')
const recruit=()=>say('B → Recruit','B → 募兵')
const school=(f:Frame,unit:Hybrid)=>studied(f,unit)?kinName(unit):say('Unknown specialty','未见专兵')
const townKey=(i:number)=>'workshop/'+i
const seconds=(ticks:number)=>Math.ceil(ticks/60)+say('s',' 秒')
const ready=(f:Frame,q:Workshop)=>q.established?0:Math.max(1,q.arrived+WORKSHOP_TICKS-f.tick)
const squad=(f:Frame,t:FrontierTown)=>receivingSquad(t,f.basin!.teams[0].squads)
const workshopState=(f:Frame,q:Workshop,t:FrontierTown)=>{
  if(occupied(f,t))return say('Held by the dead','亡灵占据')
  if(t.danger)return say('Under attack','遭受攻击')
  if(!q.established)return say('Building · ','建造中 · ')+seconds(ready(f,q))
  if(t.orcs||t.owner===1)return say('Enemy workshop','敌方工坊')
  if(f.basin?.journey?.realms?.otherTowns.includes(t.id))return say('Other kingdom’s workshop','另一王国的工坊')
  return t.owner===0?say('Our workshop','我方工坊'):say('Independent','独立工坊')
}

type Route={key:string; town:FrontierTown; unit:Hybrid; at:Vec} & (
  {shop:Workshop; company?:never} |
  {company:Kin[]; shop?:never}
)
function routes(f:Frame,includeArmy=false){
  const v=f.basin!.journey!.diaspora!,towns=f.basin!.frontier!.towns
  const list:Route[]=[]
  for(const q of v.houses)if(q.known){
    const t=towns[q.town]
    list.push({key:townKey(q.town),town:t,at:t,unit:q.unit,shop:q})
  }
  if(includeArmy||!list.length){
    // One field portrait per living specialty, including companies whose
    // home workshop no longer teaches their craft.
    const byKind=new Map<Hybrid,Extract<Route,{company:Kin[]}>>()
    const own=f.basin!.journey!.company
    for(const k of v.members){
      if(k.side!==0||k.soldier===undefined||own&&!own.includes(k.soldier))continue
      const u=f.armies[0][k.soldier]
      if(!u?.hp)continue
      const p=byKind.get(k.kind)
      if(!p)byKind.set(k.kind,{key:'company/'+k.kind,town:towns[k.town],unit:k.kind,at:u,company:[k]})
      else{
        p.company.push(k)
        if(dist2(u,f.heroes[0])<dist2(p.at,f.heroes[0]))p.at=u
      }
    }
    list.push(...byKind.values())
  }
  return list
}

function shopHint(f:Frame,t:FrontierTown,q:Workshop,inBook=false){
  if(f.basin?.journey?.realms?.otherTowns.includes(t.id))return say('Only the town’s ruler can recruit here','仅限本城领主招募')
  if(occupied(f,t))return say('Free the town from the dead','解放亡灵占据的城镇')
  if(!studied(f,q.unit))return recruit()+' · '+trainingClue(f,q.unit).description
  if(t.owner!==0||t.orcs)return t.orcs||t.owner===1?say('Take the town to recruit here','攻下城镇即可招募'):
    f.basin!.journey!.offers.includes(t.id)?say('F at the flag · Accept the pledge','旗帜旁按 F · 接受效忠'):say('Win the town’s allegiance','赢得城镇效忠')
  if(t.danger)return say('Defend the workshop','守住工坊')
  if(!q.established)return workshopState(f,q,t)
  if(!controlsWorkshop(f,t))return say('Recruitment unavailable','暂时无法募兵')
  const need=materialShortage(f,q),wait=recruitWait(f,q)
  if(need)return need.reserved?need.name+say(' reserved for the Sun Gate','已为太阳门预留'):
    say('Town needs 1 ','本城还缺 1 ')+need.name
  if(wait)return wait
  const blocked=hireBlock(f,true)
  if(blocked)return hireReason(f,blocked)
  if(!f.basin!.journey!.opening)return say('9  Recruit','9  招募')
  return (inBook?say('Recruits join ','新兵加入'):recruit()+' → ')+stationed(squad(f,t))
}

// A pin follows the selected town across training changes. Company pins
// follow living soldiers even if their home town now trains another unit.
export function kinTrail(f:Frame,pinned?:string):Omit<Tale,'kind'>{
  const type=pinned?.split('/')[0]
  const list=routes(f,type==='company')
  let route=list.find(q=>q.key===pinned)
  if(type!=='company'&&type!=='workshop'&&type!=='caravan'){
    const h=f.heroes[0]
    let best=Infinity
    for(const entry of list){
      const distance=dist2(h,entry.at)
      if(distance<best){route=entry;best=distance}
    }
  }
  if(!route)return {title:specialists(),mark:specialists(),hint:'',status:say('No target','暂无目标'),
    story:say('Find a specialist and secure a town to train recruits.','找到专兵，再在己方城镇训练新兵。')}
  const {shop:q,company,town:t,unit}=route
  const city=townName(t),who=kinName(unit)
  const base={place:route.at,target:route.key}
  if(company)return {...base,title:who,mark:who,hint:say(`${company.length} in your army`,`军中 ${company.length} 人`),
    story:who+' × '+company.length+' · '+kinSkill(unit,crownStage(f))}
  const canAct=q.established&&!t.danger&&controlsWorkshop(f,t)
  return {...base,title:school(f,unit)+' · '+city,mark:city,radius:188,hint:shopHint(f,t,q),
    action:canAct?f.basin!.journey!.opening?'stock':hireTarget(q,squad(f,t)):undefined,
    story:city+' · '+workshopState(f,q,t)+' · '+(studied(f,unit)?kinSkill(unit,crownStage(f)):trainingClue(f,unit).info)}
}

export function kinHint(f:Frame){
  const j=f.basin?.journey,v=j?.diaspora,h=f.heroes[0]
  if(!v?.discovered||!h.hp||h.back||h.slot!==-1||j?.harvest?.flight!==undefined)return
  const towns=f.basin!.frontier!.towns
  const recent=v.last&&f.tick-v.last.at<154?v.last:undefined
  if(v.links>=2 && v.chorus!==undefined && f.tick-v.chorus<122)
    return [v.links>=4?title():say('Joint strike','协同出击'),say(`${v.links} specialties answered the horn`,`${v.links} 种兵种响应号角`)]
  if(recent){
    const unit=recent.kind&&kinName(recent.kind)
    const home=towns[recent.town]
    const city=home?townName(home):title()
    switch(recent.what){
      case 'full':return [city,say('No room for recruits','军队已满')]
      case 'called':return [unit??city,say('Joined your army · P → A','加入军队 · P → A')]
      case 'mastered':return [unit??city,say('Veteran · ','老兵 · ')+city]
      case 'ember':return [say('Ember wears steel','烬翼披甲'),say('Forged in ','锻造于')+city]
      case 'march':{
        const raid=v.houses.find(q=>q.town===recent.town)?.expedition
        if(raid)return [raid.name+' → '+townName(towns[raid.to]),say('Rival company on the march','敌军出征')]
        break
      }
      case 'rally':return [recent.name??city,say('Rallied the company','重整战阵')]
      case 'revived':return [recent.name??city,say('Returned to battle','重返战场')]
    }
  }
  const shop=v.houses.find(q=>q.known&&dist2(h,towns[q.town])<188**2&&controlsWorkshop(f,towns[q.town]))
  if(shop)return [school(f,shop.unit),shopHint(f,towns[shop.town],shop)]
  const rival=v.houses.find(q=>q.known&&towns[q.town].orcs&&dist2(towns[q.town],h)<510**2)
  if(rival){
    const raid=rival.expedition
    if(raid&&!raid.won&&v.members.some(k=>k.town===rival.town&&k.march===raid.to))
      return [raid.name+' → '+townName(towns[raid.to]),say('Follow their banner','跟随敌军旗帜')]
    if(!rival.established)return [school(f,rival.unit),workshopState(f,rival,towns[rival.town])]
  }
  if(recent?.kind && (recent.what==='trained'||recent.what==='discovered'))
    return [school(f,recent.kind),say('P → A  View troops','P → A  查看兵种')]
}

export function kinHorn(f:Frame){
  const n=f.basin?.journey?.diaspora?.nearby??0,h=f.heroes[0]
  if(n>=2&&h.slot===-1&&h.hp&&!h.back&&!h.horn&&f.basin!.teams[0].horn>=100&&f.basin!.journey!.harvest?.flight===undefined)
    return [n>=4?title():say('Joint strike','协同出击'),say(`R  Rally ${n} specialties`,`R  号令 ${n} 种兵种`)]
}

function roster(f:Frame,company:Kin[]){
  const lines=new Map<string,number>()
  for(const k of company){
    const u=f.armies[0][k.soldier!]
    const home=townName(f.basin!.frontier!.towns[k.town])
    const post=f.basin!.journey!.banners?.posts.find(p=>p.slots.includes(k.soldier!))
    const line=`<span>${[home,k.leader].filter(Boolean).join(' · ')}</span><b>${post?say('Army','军队'):stationed(u.group??0)}`
    lines.set(line,1+(lines.get(line)??0))
  }
  return `<div class="kin-facts">${Array.from(lines,([line,n])=>`<div>${line} × ${n}</b></div>`).join('')}</div>`
}

function workshopNotes(f:Frame,q:Workshop,t:FrontierTown){
  const j=f.basin!.journey!,raid=q.expedition
  const campaign=raid?'<p>'+raid.name+(raid.won?say(' seized ',' 攻占了 '):say(' marched on ',' 出征 '))+townName(f.basin!.frontier!.towns[raid.to])+'</p>':''
  const owned=controlsWorkshop(f,t)
  const cost=owned&&q.established&&studied(f,q.unit)?'<p>'+trainingTerms(f,q)+'</p>':''
  const hint=shopHint(f,t,q,true)
  const switchHint=owned&&j.opening?recruit()+' · '+(j.diaspora?.observed?.length??0)+'/12 · '+
    say('Meet troops to unlock training. Free switches affect new recruits only.',
      '亲眼见过后可免费改训，只影响新兵。'):''
  const guards=owned?j.diaspora!.members.filter(k=>k.town===t.id&&k.resident?.hp).map(k=>school(f,k.kind)):[]
  return `<p class="kin-action">${hint}</p>${cost}
    ${switchHint?'<p>'+switchHint+'</p>':''}${campaign}
    ${guards.length?'<p>'+say('Town guard · ','城镇守卫 · ')+guards.join(' · ')+'</p>':''}`
}

export function kinRecord(page:HTMLElement,f:Frame,path:Tale,index:number,tracked:boolean){
  const b=f.basin!,v=b.journey!.diaspora!,list=routes(f,true),current=list.find(r=>r.key===path.target)
  const nearby=v.nearby??0
  const head=`<div class="kin-head"><strong>${specialists()}</strong>
    <span>${current&&list.length>1?'← '+(list.indexOf(current)+1)+' / '+list.length+' →':''}</span></div>`
  if(!current){page.innerHTML=head+'<div class="roll">'+path.story+'</div>';return}
  const {town:t,unit,shop:q,company}=current
  const clue=q&&!studied(f,unit)?trainingClue(f,unit):undefined
  const city=townName(t),ink=kinColor[unit]
  const tabs=list.filter(r=>!r.company).map(r=>{
    const place=townName(r.town)
    return `<button data-kin="${r.key}" style="--kin:${kinColor[r.unit]}" aria-pressed="${r===current}" title="${place}">
      <strong>${place}</strong><small>${school(f,r.unit)}</small></button>`
  }).join('')
  const rosters=list.filter(r=>r.company!==undefined)
  const soldiers=rosters.map(r=>`<button data-kin="${r.key}" style="--kin:${kinColor[r.unit]}" aria-pressed="${r===current}"
    aria-label="${kinName(r.unit)}" title="${kinName(r.unit)} · ${r.company.length}"><canvas width="128" height="112"></canvas></button>`).join('')
  const horn=rosters.length>1?`<div class="kin-horn"><kbd>R</kbd>${say(`${nearby} types nearby. Two shield the army. Four unleash a joint strike.`,`附近有 ${nearby} 种特殊兵种。集齐两种可保护友军，四种可发动总攻。`)}</div>`:''
  let state,details,banner=''
  if(company){
    const veterans=company.filter(k=>k.veteran).length
    const officer=company.find(k=>k.officer)
    state=say('In your army','军中人数')+' × '+company.length+' · '+say('Veterans','老兵')+' × '+veterans
    banner='<b>'+say('Active soldiers','现役士兵')+'</b>'
    details=`<h4>${say('Training town & assignment','训练城镇与去向')}</h4>${roster(f,company)}
      ${officer?'<p>'+say('Captain ','队长 ')+officer.officer+say(' · Rallies wounded troops',' · 援救伤兵')+'</p>':''}
      <p>${teamwork(unit,crownStage(f))}</p>`
  }else{
    state=city
    banner=`<div class="kin-school"><b>${workshopState(f,q,t)}</b>
      <span>${t.owner===0&&!otherTown(t,b.journey)?say('Soldiers trained · ','已训练士兵 · ')+q.made:townOwner(t,b.journey)}</span></div>`
    details=workshopNotes(f,q,t)
  }
  const box=page.querySelector('.kin-list')
  const scroll=box?.scrollTop??0
  const track=tracked?say('Untrack','取消追踪'):say('Track','追踪')
  page.innerHTML=head+`<div class="kin-list">${tabs}</div>
    ${soldiers?'<div class="kin-members">'+soldiers+'</div>':''}
    <div class="kin-target">${banner}<button id="army-track"><kbd>${index>=0&&index<9?index+1:'F'}</kbd> ${track}</button></div>
    <div class="kin-profile" style="--kin:${ink}">
      <div class="kin-portrait"></div><div><b>${state}</b><strong>${clue?.status??kinName(unit)}</strong>${clue?.description??kinSkill(unit,crownStage(f))}</div>
    </div>
    <div class="kin-body">${details}</div>`+horn
  const portrait=page.querySelector<HTMLElement>('.kin-portrait')!
  if(clue)portrait.style.filter='brightness(0) drop-shadow(0 0 1px #c7e5fa)'
  portrait.append(kinPortrait(unit))
  page.querySelectorAll<HTMLCanvasElement>('.kin-members canvas').forEach((el,i)=>el.getContext('2d')!.drawImage(kinPortrait(rosters[i].unit),0,0))
  const tabsBox=page.querySelector<HTMLElement>('.kin-list')!,active=tabsBox.querySelector<HTMLElement>('[aria-pressed=true]')
  tabsBox.scrollTop=active?Math.min(active.offsetTop,Math.max(scroll,active.offsetTop+active.offsetHeight-tabsBox.clientHeight)):scroll
  page.scrollTop=0
}
