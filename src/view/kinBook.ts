import type { Frame, Vec } from '../game/model'
import { dist2 } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import { invention, type Caravan, type Workshop, type DiasporaView, type Hybrid, type Kin } from '../game/diaspora'
import { wildPlaces } from '../game/wilderness'
import { say } from '../i18n'
import { townName, cultureName } from './frontierText'
import { craftName, kinColor, kinName, kinSkill, teamwork } from './kinNames'
import { kinPortrait } from './kinFigures'
import { wildName } from './wildGuide'
import type { Tale } from './trails'

const title=()=>say('The Impossible Army','不可能的军团')
const caravan=()=>say('Caravan','商队')
const school=()=>say('Workshop','工坊')
const townKey=(i:number)=>'workshop/'+i
const wagonKey=(w:Caravan)=>'caravan/'+w.id+'/'+w.to
const seconds=(ticks:number)=>Math.ceil(ticks/60)+say('s',' 秒')
const previewCraft=(v:DiasporaView,t:FrontierTown,w:Caravan)=>{
  const home=v.houses.find(q=>q.town===t.id&&q.known)
  if(home?.crafts.includes(w.craft))return home.unit
  return invention(t,[w.craft,...(home?.crafts??[])])
}
const occupied=(f:Frame,t:FrontierTown)=>f.basin!.journey!.afterlife?.bells.some(q=>q.state==='black'&&dist2(q,t)<4)
const ready=(f:Frame,q:Workshop)=>q.established?0:Math.max(1,q.arrived+390-f.tick)
const workshopState=(f:Frame,q:Workshop,t:FrontierTown)=>{
  if(occupied(f,t))return say('Held by the dead','亡灵占据')
  if(t.danger)return say('Under attack','遭受攻击')
  if(!q.established)return say('Building · ','建造中 · ')+seconds(ready(f,q))
  if(t.orcs||t.owner===1)return say('Enemy workshop','敌方工坊')
  return t.owner===0?say('Our workshop','我方工坊'):say('Independent','独立工坊')
}

type Route={key:string; town:FrontierTown; unit:Hybrid; at:Vec} & (
  {wagon:Caravan; shop?:never; company?:never} |
  {shop:Workshop; wagon?:never; company?:never} |
  {company:Kin[]; shop?:never; wagon?:never}
)
function routes(f:Frame,includeArmy=false){
  const v=f.basin!.journey!.diaspora!,towns=f.basin!.frontier!.towns
  const list:Route[]=[]
  for(const w of v.wagons)if(w.known){
    const t=towns[w.to]
    list.push({key:wagonKey(w),town:t,at:w.rescued?t:w,unit:previewCraft(v,t,w),wagon:w})
  }
  for(const q of v.houses)if(q.known){
    const t=towns[q.town]
    list.push({key:townKey(q.town),town:t,at:t,unit:q.unit,shop:q})
  }
  if(includeArmy){
    // One field portrait per living specialty, including companies whose
    // home workshop no longer teaches their craft.
    const byKind=new Map<Hybrid,Extract<Route,{company:Kin[]}>>()
    for(const k of v.members){
      if(k.side!==0||k.soldier===undefined)continue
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

function wagonHint(w:Caravan){
  if(w.guided)return say('0  Settle in town · Release on road','0  城内定居 · 路上放行')
  return w.rescued?say('0  Lead the caravan','0  带领商队'):say('9  Aid  ·  0  Lead','9  援助  ·  0  带领')
}

function shopHint(f:Frame,t:FrontierTown,q:Workshop){
  if(occupied(f,t))return say('Free the town from the dead','解放亡灵占据的城镇')
  if(t.owner!==0)return t.orcs||t.owner===1?say('Take the town to recruit here','攻下城镇即可招募'):say('Win the town’s allegiance','赢得城镇效忠')
  if(t.danger)return say('Defend the workshop','守住工坊')
  if(!q.established)return workshopState(f,q,t)
  const call=(q.call??0)-f.tick,depart=(q.depart??0)-f.tick
  return [call>0?say('Recruit in ','招募冷却 ')+seconds(call):say('9  Recruit','9  招募'),
    depart>0?say('Master in ','工匠冷却 ')+seconds(depart):say('0  Take a master','0  带走工匠')].join(' · ')
}

// Pin by wagon identity so two caravans with the same destination remain
// distinct. On delivery the route stays with the new workshop.
export function kinTrail(f:Frame,pinned?:string):Omit<Tale,'kind'>{
  const [type,id,dest]=pinned?.split('/')??[]
  const v=f.basin!.journey!.diaspora!,list=routes(f,type==='company')
  let route=list.find(q=>q.key===pinned)
  if(!route&&type==='caravan'){
    route=list.find(q=>q.wagon?.id===Number(id))??
      list.find(q=>q.shop?.routes?.some(r=>r.wagon===Number(id)))??list.find(q=>q.shop?.town===Number(dest))
  }
  const h=f.heroes[0]
  if(type!=='caravan'&&type!=='company')route??=list.find(q=>q.wagon?.guided)??(v.trail&&list.find(q=>dist2(q.at,v.trail!)<25))??
    list.find(q=>q.town.id===v.focus)??list.sort((a,b)=>dist2(a.at,h)-dist2(b.at,h))[0]
  if(!route)return {title:title(),mark:caravan(),hint:'',status:say('No routes','暂无路线'),
    story:say('Look for another caravan on the road.','留意路上其他商队。')}
  const {wagon:w,shop:q,company,town:t,unit}=route
  const city=townName(t),who=kinName(unit)
  const base={title:title(),place:route.at,target:route.key}
  if(company)return {...base,mark:who,hint:say(`${company.length} in your army`,`军中 ${company.length} 人`),
    story:who+' × '+company.length+' · '+kinSkill(unit)}
  if(w)return {...base,mark:w.rescued?city:caravan(),radius:w.rescued?200:132,
    hint:w.rescued&&!w.guided?say('Escort the caravan','护送商队'):wagonHint(w),
    story:w.guided?say('Lead the master into a town, then press 0 to settle. A shows your workshops.','带工匠进入城镇，按 0 定居。按 A 查看工坊。'):
      say(`${city} could train ${who}. Press A for caravan routes.`,`${city}有望训练${who}。按 A 查看商队路线。`)}
  return {...base,mark:city,radius:188,hint:shopHint(f,t,q),
    story:city+' · '+who+' · '+workshopState(f,q,t)+say('. Press A for workshops.','。按 A 查看工坊。')}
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
      case 'lost':return [say('Caravan lost','商队覆灭'),city]
      case 'arrived':return [city,say('New craft · ','新技艺 · ')+(unit??school())]
      case 'march':{
        const raid=v.houses.find(q=>q.town===recent.town)?.expedition
        if(raid)return [raid.name+' → '+townName(towns[raid.to]),say('Rival company on the march','敌军出征')]
        break
      }
      case 'rally':return [recent.name??city,say('Rallied the company','重整战阵')]
      case 'revived':return [recent.name??city,say('Returned to battle','重返战场')]
      case 'sent':return [city,say('Caravan on its way','商队已出发')]
      case 'saved':return [city,say('Repaired · Moving faster','商队修复 · 加速前进')]
    }
  }
  const guided=v.wagons.find(w=>w.guided)
  if(guided){
    const town=towns.filter(t=>t.id!==guided.from&&dist2(t,h)<200**2&&!occupied(f,t)).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
    if(town)return [townName(town)+' · '+kinName(previewCraft(v,town,guided)),say('0  Settle the master here','0  工匠在此定居')]
    return [craftName(guided.craft),say('Lead into town · 0 to release','带入城镇 · 0 放行')]
  }
  const w=v.wagons.filter(q=>q.known&&dist2(h,q)<132**2).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
  if(w)return [craftName(w.craft)+' → '+townName(towns[w.to]),wagonHint(w)]
  if(recent?.what==='ambush')return [townName(towns[recent.town]),say('Caravan ambushed','商队遭伏击')]
  const shop=v.houses.find(q=>q.known&&towns[q.town].owner===0&&dist2(h,towns[q.town])<188**2)
  if(shop)return [kinName(shop.unit),shopHint(f,towns[shop.town],shop)]
  const close=v.wagons.find(q=>q.known&&dist2(h,q)<390**2)
  if(close)return [craftName(close.craft)+' → '+townName(towns[close.to]),say('Approach to help or lead','靠近即可援助或带领')]
  const rival=v.houses.find(q=>q.known&&towns[q.town].orcs&&dist2(towns[q.town],h)<510**2)
  if(rival){
    const raid=rival.expedition
    if(raid&&!raid.won&&v.members.some(k=>k.town===rival.town&&k.march===raid.to))
      return [raid.name+' → '+townName(towns[raid.to]),say('Follow their banner','跟随敌军旗帜')]
    if(!rival.established)return [kinName(rival.unit),workshopState(f,rival,towns[rival.town])]
  }
  if(recent?.kind && (recent.what==='trained'||recent.what==='discovered'))
    return [kinName(recent.kind),say('P → A  Inspect workshop','P → A  查看工坊')]
}

export function kinHorn(f:Frame){
  const n=f.basin?.journey?.diaspora?.nearby??0,h=f.heroes[0]
  if(n>=2&&h.slot===-1&&h.hp&&!h.back&&!h.horn&&f.basin!.teams[0].horn>=100&&f.basin!.journey!.harvest?.flight===undefined)
    return [n>=4?title():say('Joint strike','协同出击'),say(`R  Rally ${n} specialties`,`R  号令 ${n} 种兵种`)]
}

// Credit the actual teacher and origin after a route closes. When a town
// changes specialty, its earlier companies keep their own names and arms.
function history(f:Frame,q:Workshop,t:FrontierTown){
  const towns=f.basin!.frontier!.towns
  const wild=q.source===undefined?undefined:wildPlaces()[q.source]
  const routes=q.crafts.map(c=>{
    const r=q.routes?.find(a=>a.craft===c)
    const from=r?.from!==undefined?townName(towns[r.from]):wild&&c===q.routes?.[0].craft?wildName(wild.kind):''
    const source=[from,r?.leader??(c===q.crafts[0]?q.legacy:undefined)].filter(Boolean).join(' · ')
    return craftName(c)+(source?' ('+source+')':'')
  })
  const former=q.taught?.filter(u=>u!==q.unit).map(kinName)
  return `<p>${cultureName(t)} + ${routes.join(' + ')}</p>
    ${former?.length?'<p>'+say('Also trained ','曾训练 ')+former.join(' · ')+'</p>':''}`
}

export function kinRecord(page:HTMLElement,f:Frame,path:Tale,index:number,tracked:boolean){
  const v=f.basin!.journey!.diaspora!,list=routes(f,true),current=list.find(r=>r.key===path.target)
  const nearby=v.nearby??0
  const head=`<div class="kin-head"><strong>${title()}</strong>
    <span>${current&&list.length>1?'← '+(list.indexOf(current)+1)+' / '+list.length+' →　':''}${say('Nearby types','附近兵种')} · ${nearby}</span></div>`
  const horn=`<div class="kin-horn"><kbd>R</kbd>${say('Two types shield your army. Four unleash a joint strike.','号角召集两种特殊兵种可护卫友军，集齐四种发动总攻。')}</div>`
  if(!current){page.innerHTML=head+'<div class="roll">'+path.story+'</div>'+horn;return}
  const {town:t,unit,wagon:w,shop:q,company}=current
  const city=townName(t),ink=kinColor[unit]
  const tabs=list.filter(r=>!r.company).map(r=>`<button data-kin="${r.key}" style="--kin:${kinColor[r.unit]}" aria-pressed="${r===current}">
    <strong>${r.wagon?caravan()+' → ':''}${townName(r.town)}</strong><small>${kinName(r.unit)}</small></button>`).join('')
  const rosters=list.filter(r=>r.company!==undefined)
  const soldiers=rosters.map(r=>`<button data-kin="${r.key}" style="--kin:${kinColor[r.unit]}" aria-pressed="${r===current}"
    aria-label="${kinName(r.unit)}" title="${kinName(r.unit)} · ${r.company.length}"><canvas width="128" height="112"></canvas></button>`).join('')
  let state,details
  if(company){
    const veterans=company.filter(k=>k.veteran).length
    const home=[...new Set(company.map(k=>townName(f.basin!.frontier!.towns[k.town])))].join(' · ')
    const officer=company.find(k=>k.officer)
    const teachers=[...new Set(company.map(k=>k.leader).filter(Boolean))].join(' · ')
    state=say('In your army','军中人数')+' × '+company.length+' · '+say('Veterans','老兵')+' × '+veterans
    details=`<p class="kin-action">${say('Trained in ','来自 ')}${home}</p>
      ${officer?'<p>'+say('Captain ','队长 ')+officer.officer+say(' · Rallies wounded troops',' · 援救伤兵')+'</p>':''}
      ${teachers?'<p>'+say('Trained by ','师从 ')+teachers+'</p>':''}
      <p>${teamwork(unit)}</p>`
  }else if(w){
    const from=w.from!==undefined?townName(f.basin!.frontier!.towns[w.from]):''
    state=[w.guided?say('Following you','跟随中'):caravan(),w.hp+' HP'].join(' · ')
    details=`<p>${[from,w.leader,craftName(w.craft)].filter(Boolean).join(' · ')} → ${city} · ${cultureName(t)}</p>
      ${w.rescued?'':'<p><kbd>9</kbd>'+say('Repair once and speed up the caravan.','修复并加速商队，限一次。')+'</p>'}
      <p><kbd>0</kbd>${w.guided?say('At another town, send the master there. On the road, resume the original route.','在其他城镇让工匠定居。在路上放行，商队将恢复原路线。'):
      say('Lead the master. Press again in town to open a workshop.','带领工匠。在城镇内再按一次，传授技艺。')}</p>`
  }else{
    state=city+' · '+workshopState(f,q,t)
    const masters=q.lessons>=3?say('New recruits start as veterans.','新兵入伍即为老兵。'):
      say(`Veteran training · ${q.lessons}/3 lessons`,`老兵训练 · ${q.lessons}/3 课`)
    const action=t.owner===0&&!q.established&&!t.danger&&!occupied(f,t)?
      say('First recruits will march from here.','首批新兵将从这里出发。'):shopHint(f,t,q)
    const raid=q.expedition
    const campaign=raid?'<p>'+raid.name+(raid.won?say(' seized ',' 攻占了 '):say(' marched on ',' 出征 '))+townName(f.basin!.frontier!.towns[raid.to])+'</p>':''
    details=`<p class="kin-action">${action}</p>${campaign}${history(f,q,t)}
      ${t.owner===0&&q.established?'<p>'+say('A master can teach another town · ','可传授技艺 · ')+craftName(q.crafts[0])+'</p>':''}
      <p>${masters}</p>`
  }
  const box=page.querySelector('.kin-list')
  const scroll=box?.scrollTop??0
  page.innerHTML=head+`<div class="kin-list">${tabs}</div>
    ${soldiers?'<div class="kin-members">'+soldiers+'</div>':''}
    <div class="kin-profile" style="--kin:${ink}">
      <div class="kin-portrait"></div><div><b>${state}</b><strong>${kinName(unit)}</strong>${kinSkill(unit)}</div>
    </div>
    <div class="kin-body"><button id="army-track"><kbd>${index+1}</kbd> ${tracked?say('Untrack','取消追踪'):say('Track','追踪')}</button>${details}</div>`+horn
  page.querySelector('.kin-portrait')!.append(kinPortrait(unit))
  page.querySelectorAll<HTMLCanvasElement>('.kin-members canvas').forEach((el,i)=>el.getContext('2d')!.drawImage(kinPortrait(rosters[i].unit),0,0))
  const tabsBox=page.querySelector<HTMLElement>('.kin-list')!,active=tabsBox.querySelector<HTMLElement>('[aria-pressed=true]')
  tabsBox.scrollTop=active?Math.min(active.offsetTop,Math.max(scroll,active.offsetTop+active.offsetHeight-tabsBox.clientHeight)):scroll
  page.scrollTop=0
}
