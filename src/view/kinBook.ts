import type { Frame, Vec } from '../game/model'
import { dist2 } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import type { Caravan, Workshop, DiasporaView, Hybrid, Kin } from '../game/diaspora'
import { WORKSHOP_TICKS, hireTarget, previewLesson, receivingSquad, teacherTarget } from '../game/workshop'
import { needs } from '../game/wealth'
import { wildPlaces } from '../game/wilderness'
import { say } from '../i18n'
import { townName, townOwner } from './frontierText'
import { kinColor, kinName, kinSkill, lessonName, stationed, teacherName, teamwork } from './kinNames'
import { kinPortrait } from './kinFigures'
import { teacherArt } from './diasporaArt'
import { lessonTowns, trainingLine, heldByDead as occupied } from './lessonTowns'
import { goodName } from './wealthNames'
import { missingMaterial } from './fieldActions'
import { wildName } from './wildGuide'
import type { Tale } from './trails'

const title=()=>say('The Impossible Army','不可能的军团')
const caravan=()=>say('Teacher wagon','教师马车')
const school=()=>say('Workshop','工坊')
function crownStage(f:Frame){
  const j=f.basin!.journey!
  return j.opening?j.afterlife?.crown.stage??0:undefined
}
const townKey=(i:number)=>'workshop/'+i
const wagonKey=(w:Caravan,t:FrontierTown)=>'caravan/'+w.id+'/'+t.id
const seconds=(ticks:number)=>Math.ceil(ticks/60)+say('s',' 秒')
const workshop=(v:DiasporaView,t:FrontierTown)=>v.houses.find(q=>q.town===t.id)
const previewCraft=(v:DiasporaView,t:FrontierTown,w:Caravan)=>previewLesson(t,w.craft,workshop(v,t)).role
const ready=(f:Frame,q:Workshop)=>q.established?0:Math.max(1,q.arrived+WORKSHOP_TICKS-f.tick)
const squad=(f:Frame,t:FrontierTown)=>receivingSquad(t,f.basin!.teams[0].squads)
const underAttack=(f:Frame,w:Caravan)=>w.hit!==undefined&&f.tick-w.hit<85
const teacher=(w:Caravan)=>w.leader??teacherName(w.craft)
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
  for(const w of v.wagons)if(w.known&&w.hp>0){
    // Tracking a different destination only changes the guide. The wagon
    // follows the hero until the player confirms a lesson in the square.
    const destinations=w.guided?lessonTowns(f,w):[]
    if(!destinations.length)destinations.push(towns[w.to])
    for(const t of destinations)list.push({key:wagonKey(w,t),town:t,
      at:w.guided&&!underAttack(f,w)&&!occupied(f,t)?t:w,unit:previewCraft(v,t,w),wagon:w})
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

function wagonHint(f:Frame,w:Caravan){
  if(underAttack(f,w))return say('Drive attackers away from the wagon','击退围攻马车的敌人')
  if(f.basin?.journey?.opening){
    if(w.held)return say('Teacher halted · F at the wagon','教师停下等候 · 马车旁按 F')
    if(w.guided)return say('F in town to teach · P → A to compare','城内按 F 授艺 · P → A 对比')
    if(w.waiting)return say('F at the wagon · Guide a civilian','马车旁按 F · 引导平民')
    return w.rescued?say('Traveling alone · F to guide','独自上路 · 按 F 引导'):say('F at the wagon · Guide or send ahead','马车旁按 F · 引导或派出')
  }
  if(w.guided)return say('0  Teach in town · Send onward on road','0  城内授艺 · 路上派出')
  return w.rescued?say('0  Guide the teacher','0  引导教师'):say('9  Send ahead  ·  0  Guide','9  派出  ·  0  引导')
}

function shopHint(f:Frame,t:FrontierTown,q:Workshop){
  if(occupied(f,t))return say('Free the town from the dead','解放亡灵占据的城镇')
  if(t.owner!==0)return t.orcs||t.owner===1?say('Take the town to recruit here','攻下城镇即可招募'):
    f.basin!.journey!.offers.includes(t.id)?say('F at the flag · Accept the pledge','旗帜旁按 F · 接受效忠'):say('Win the town’s allegiance','赢得城镇效忠')
  if(t.danger)return say('Defend the workshop','守住工坊')
  if(!q.established)return workshopState(f,q,t)
  const call=(q.call??0)-f.tick,depart=(q.depart??0)-f.tick
  const need=f.basin?.journey?.opening && missingMaterial(f,q)
  if(need)return say('Need ','需要 ')+need+say(' · Tab → Towns → Workshop',' · Tab → 城镇 → 工坊')
  if(f.basin?.journey?.opening)
    return call<=0?say('F in town · Recruit for ','城内按 F · 招募至')+stationed(squad(f,t)):
      say('Recruit in ','招募冷却 ')+seconds(call)+(depart<=0?say(' · F to guide a teacher',' · 按 F 引导教师'):'')
  return [call>0?say('Recruit in ','招募冷却 ')+seconds(call):say('9  Recruit','9  招募'),
    depart>0?say('Teacher in ','教师冷却 ')+seconds(depart):say('0  Guide a teacher','0  引导教师')].join(' · ')
}

// Pin by wagon identity so two caravans with the same destination remain
// distinct. On delivery the route stays with the new workshop.
export function kinTrail(f:Frame,pinned?:string):Omit<Tale,'kind'>{
  const [type,id]=pinned?.split('/')??[]
  const v=f.basin!.journey!.diaspora!,list=routes(f,type==='company')
  let route=list.find(q=>q.key===pinned)
  if(!route&&type==='caravan'){
    route=list.find(q=>q.wagon?.id===Number(id))??
      list.find(q=>q.shop?.routes?.some(r=>r.wagon===Number(id)))
  }
  const h=f.heroes[0]
  if(type!=='caravan'&&type!=='company'&&type!=='workshop')route??=list.find(q=>q.wagon?.guided)??
    list.find(q=>q.wagon?.held||q.wagon?.waiting)??(v.trail&&list.find(q=>dist2(q.at,v.trail!)<25))??
    list.find(q=>q.town.id===v.focus)??list.sort((a,b)=>dist2(a.at,h)-dist2(b.at,h))[0]
  if(!route)return {title:school(),mark:caravan(),hint:'',status:say('No routes','暂无路线'),
    story:say('Look for a teacher on the road. Their wagon must arrive for a town to learn the craft.','在路上寻找教师。马车抵达后，城镇才能学会技艺。')}
  const {wagon:w,shop:q,company,town:t,unit}=route
  const city=townName(t),who=kinName(unit)
  const base={title:title(),place:route.at,target:route.key}
  if(company)return {...base,mark:who,hint:say(`${company.length} in your army`,`军中 ${company.length} 人`),
    story:who+' × '+company.length+' · '+kinSkill(unit,crownStage(f))}
  if(w){
    const guide=route.at===t
    const label=underAttack(f,w)?say('Protect ','保护')+teacher(w):w.held?say('Rescue ','救援')+teacher(w):
      guide?teacher(w)+' → '+city:w.rescued?say('Follow ','跟随')+teacher(w):say('Meet ','会见')+teacher(w)
    return {...base,title:label,mark:guide?city:teacher(w),radius:guide?200:132,urgent:underAttack(f,w)&&w.rescued,
      action:w.guided?teacherTarget(w,t,workshop(v,t)):'guilds:lead:'+w.id,
      hint:wagonHint(f,w),
      story:city+' · '+trainingLine(t,workshop(v,t),w.craft)+' → '+who+
        say('. The teacher must arrive safely. P → A for workshops.','。教师需平安抵达。P → A 查看工坊。')}
  }
  return {...base,title:who+' · '+city,mark:city,radius:188,hint:shopHint(f,t,q),
    action:missingMaterial(f,q)?'stock':hireTarget(q,squad(f,t)),
    story:city+' · '+workshopState(f,q,t)+' · '+kinSkill(unit,crownStage(f))}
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
      case 'lost':return [say('Teacher wagon lost','教师马车遇难'),city]
      case 'arrived':return [city,say('New craft · ','新技艺 · ')+(unit??school())]
      case 'march':{
        const raid=v.houses.find(q=>q.town===recent.town)?.expedition
        if(raid)return [raid.name+' → '+townName(towns[raid.to]),say('Rival company on the march','敌军出征')]
        break
      }
      case 'rally':return [recent.name??city,say('Rallied the company','重整战阵')]
      case 'revived':return [recent.name??city,say('Returned to battle','重返战场')]
      case 'sent':return [city,say('Teacher traveling independently','教师独自上路')]
      case 'saved':return [city,say('Repaired · Moving faster','马车修复 · 加速前进')]
    }
  }
  const guided=v.wagons.find(w=>w.guided)
  if(guided){
    const town=towns.filter(t=>t.id!==guided.from&&dist2(t,h)<200**2&&!occupied(f,t)).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
    const key=j?.opening?'F':'0'
    if(town)return [townName(town)+' · '+kinName(previewCraft(v,town,guided)),key+say('  Teach ','  传授')+lessonName(guided.craft)]
    return [teacherName(guided.craft),wagonHint(f,guided)]
  }
  const w=v.wagons.filter(q=>q.known&&dist2(h,q)<132**2).sort((a,b)=>dist2(a,h)-dist2(b,h))[0]
  if(w)return [teacherName(w.craft)+' → '+townName(towns[w.to]),wagonHint(f,w)]
  if(recent?.what==='ambush')return [townName(towns[recent.town]),say('Teacher ambushed','教师遭伏击')]
  const shop=v.houses.find(q=>q.known&&towns[q.town].owner===0&&dist2(h,towns[q.town])<188**2)
  if(shop)return [kinName(shop.unit),shopHint(f,towns[shop.town],shop)]
  const close=v.wagons.find(q=>q.known&&dist2(h,q)<390**2)
  if(close)return [teacherName(close.craft)+' → '+townName(towns[close.to]),say('Approach to help or guide','靠近即可援助或引导')]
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

// A school's current specialty can change. Read each lesson's original
// teacher and each soldier's training record rather than today's owner.
function history(f:Frame,q:Workshop,t:FrontierTown){
  const towns=f.basin!.frontier!.towns
  const wild=q.source===undefined?undefined:wildPlaces()[q.source]
  const routes=q.crafts.map(c=>{
    const r=q.routes?.find(a=>a.craft===c)
    const from=r?.from!==undefined?townName(towns[r.from]):wild&&c===q.routes?.[0].craft?wildName(wild.kind):''
    return `<div><span>${lessonName(c)}</span><b>${[r?.leader??teacherName(c),from].filter(Boolean).join(' · ')}</b></div>`
  })
  const former=q.taught?.filter(u=>u!==q.unit).map(kinName)
  const guards=f.basin!.journey!.diaspora!.members.filter(k=>k.town===t.id&&k.resident?.hp).map(k=>kinName(k.kind))
  return `<div class="kin-facts">${routes.join('')}</div>
    ${former?.length?'<p>'+say('Also trained here · ','曾训练 · ')+former.join(' · ')+'</p>':''}
    ${guards.length?'<p>'+say('Town guard · ','城镇守卫 · ')+guards.join(' · ')+'</p>':''}`
}

function roster(f:Frame,company:Kin[]){
  const lines=new Map<string,number>()
  for(const k of company){
    const u=f.armies[0][k.soldier!]
    const home=townName(f.basin!.frontier!.towns[k.town])
    const teacher=k.leader??(k.craft?teacherName(k.craft):'')
    const post=f.basin!.journey!.banners?.posts.find(p=>p.slots.includes(k.soldier!))
    const line=`<span>${[home,teacher].filter(Boolean).join(' · ')}</span><b>${post?say('Army','军队'):stationed(u.group??0)}`
    lines.set(line,1+(lines.get(line)??0))
  }
  return `<div class="kin-facts">${Array.from(lines,([line,n])=>`<div>${line} × ${n}</b></div>`).join('')}</div>`
}

function lesson(f:Frame,w:Caravan,t:FrontierTown){
  const b=f.basin!,j=b.journey!,v=j.diaspora!,towns=b.frontier!.towns
  const city=townName(t),original=townName(towns[w.to])
  const {known,previous,role,hostile}=previewLesson(t,w.craft,workshop(v,t))
  const controls=occupied(f,t)?say('Controlled by the dead. Guide the teacher elsewhere.','亡灵占据，请引导教师改道。'):
    hostile?say('Enemy town! Its defenders can use this craft.','敌方城镇！守军可使用这项技艺。'):
    t.owner===0?say('Your town · Recruit here once the workshop opens.','我方城镇 · 工坊建成后可在此招募。'):
    say('Independent · Win its pledge to recruit here.','独立城镇 · 获得效忠后可在此招募。')
  const change=known?say('Already taught here. Training stays the same.','已掌握，无需重复授艺。'):
    previous&&previous!==role?say('Replaces ','替换')+kinName(previous)+say(' for new hires. Veterans keep their skills.','的招募名额。老兵保留原有技能。'):
    previous?say('New craft · Training stays the same.','掌握新技艺，继续训练原兵种。'):''
  const guide=w.guided?
    say(`Lead the wagon to ${city} and press F to teach.`,`带领马车前往${city}，按 F 授艺。`)+
      (w.to===t.id?say(' F on the road sends it ahead alone.','在路上按 F 可让教师独自前行。'):
        say(` Or send it alone to ${original}.`,`也可以派教师独自前往${original}。`)):
    w.held?say('F at the wagon to choose another town.','马车旁按 F 改道。'):
    w.rescued?say('Traveling alone. Catch the wagon and press F to guide it again.','独自上路。在马车旁按 F 可再次引导。'):
    say('F at the wagon to guide the teacher or send them ahead alone.','在马车旁按 F 引导教师或让其独自前行。')
  const options=w.guided?[]:lessonTowns(f,w).filter(a=>a!==t)
  const compare=options.map(a=>{
    const p=previewLesson(a,w.craft,workshop(v,a))
    const owner=p.hostile?say('Enemy','敌方'):a.owner===0?say('Yours','我方'):say('Independent','中立')
    return `<div><span>${townName(a)} · ${owner}</span><b>${kinName(p.role)}${p.known?say(' · Known',' · 已掌握'):''}</b></div>`
  }).join('')
  return `<p class="kin-action">${j.opening?guide:wagonHint(f,w)}</p>
    <p class="${hostile||occupied(f,t)?'kin-enemy':''}">${controls}</p>
    ${change?'<p>'+change+'</p>':''}
    ${compare?'<h4>'+say('Other towns you can guide to','可引导至其他城镇')+'</h4><div class="kin-facts">'+compare+'</div>':''}`
}

function workshopNotes(f:Frame,q:Workshop,t:FrontierTown){
  const j=f.basin!.journey!
  const masters=q.lessons>=3?say('New recruits start as veterans.','新兵入伍即为老兵。'):
    say(`Veteran training · ${q.lessons}/3 lessons`,`老兵训练 · ${q.lessons}/3 课`)
  const raid=q.expedition
  const campaign=raid?'<p>'+raid.name+(raid.won?say(' seized ',' 攻占了 '):say(' marched on ',' 出征 '))+townName(f.basin!.frontier!.towns[raid.to])+'</p>':''
  const owned=t.owner===0&&!occupied(f,t)&&!t.danger
  const fee=q.made>=2?'1 '+goodName(needs[q.unit]):say('No cost','免费')
  const offer=owned&&q.established?
    say('Guide a civilian · ','引导平民 · ')+teacherName(q.crafts[0])+((q.depart??0)>f.tick?' · '+seconds(q.depart!-f.tick):''):''
  const ready=owned&&q.established&&(q.call??0)<=f.tick&&!missingMaterial(f,q)
  const hire=ready&&j.opening?say('F in town · Recruit soldier · ','城内按 F · 招募士兵 · ')+fee+' → '+stationed(squad(f,t)):shopHint(f,t,q)
  return `<p class="kin-action">${hire}</p>
    ${offer?'<p>'+offer+'</p>':''}${campaign}
    <h4>${say('Teachers at ','授艺记录 · ')+townName(t)}</h4>${history(f,q,t)}
    ${j.founded||q.lessons?'<p>'+masters+'</p>':''}`
}

export function kinRecord(page:HTMLElement,f:Frame,path:Tale,index:number,tracked:boolean){
  const b=f.basin!,v=b.journey!.diaspora!,list=routes(f,true),current=list.find(r=>r.key===path.target)
  const nearby=v.nearby??0
  const head=`<div class="kin-head"><strong>${current?.wagon?.guided?say('Compare destinations','对比目的地'):say('Teachers & workshops','教师与工坊')}</strong>
    <span>${current&&list.length>1?'← '+(list.indexOf(current)+1)+' / '+list.length+' →':''}</span></div>`
  if(!current){page.innerHTML=head+'<div class="roll">'+path.story+'</div>';return}
  const {town:t,unit,wagon:w,shop:q,company}=current
  const city=townName(t),ink=kinColor[unit]
  const tabs=list.filter(r=>!r.company).map(r=>{
    const target=townName(r.town),a=r.wagon
    const place=a?a.guided?(a.to===r.town.id?say('Planned · ','原定 · '):say('Guide to ','改道至'))+target:teacher(a)+' → '+target:target
    return `<button data-kin="${r.key}" style="--kin:${kinColor[r.unit]}" aria-pressed="${r===current}" title="${place}">
      <strong>${place}</strong><small>${a?say('Could train ','可训练'):school()+' · '}${kinName(r.unit)}</small></button>`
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
  }else if(w){
    const moving=underAttack(f,w)?say('Under attack','遇袭'):w.held?say('Blocked','受阻'):
      w.waiting?say('Waiting','等候中'):w.guided?say('Following you','跟随中'):say('Traveling alone','独自上路')
    state=city+' · '+trainingLine(t,workshop(v,t),w.craft)
    banner=`<div class="kin-rider">${teacherArt(w.craft)}<div>
      <strong>${[w.leader,teacherName(w.craft)].filter(Boolean).join(' · ')}</strong>
      <span>${say('Civilian','平民')} · ${moving} · ${w.hp} HP</span></div></div>`
    details=lesson(f,w,t)
  }else{
    state=city+' · '+trainingLine(t,q)
    banner=`<div class="kin-school"><b>${workshopState(f,q,t)}</b>
      <span>${t.owner===0?say('Soldiers trained · ','已训练士兵 · ')+q.made:townOwner(t)}</span></div>`
    details=workshopNotes(f,q,t)
  }
  const box=page.querySelector('.kin-list')
  const scroll=box?.scrollTop??0
  const track=tracked?say('Untrack','取消追踪'):w?.guided?say('Track town','追踪城镇'):w?say('Track wagon','追踪马车'):say('Track','追踪')
  page.innerHTML=head+`<div class="kin-list">${tabs}</div>
    ${soldiers?'<div class="kin-members">'+soldiers+'</div>':''}
    <div class="kin-target">${banner}<button id="army-track"><kbd>${index>=0&&index<9?index+1:'F'}</kbd> ${track}</button></div>
    <div class="kin-profile" style="--kin:${ink}">
      <div class="kin-portrait"></div><div><b>${state}</b><strong>${kinName(unit)}</strong>${kinSkill(unit,crownStage(f))}</div>
    </div>
    <div class="kin-body">${details}</div>`+horn
  page.querySelector('.kin-portrait')!.append(kinPortrait(unit))
  page.querySelectorAll<HTMLCanvasElement>('.kin-members canvas').forEach((el,i)=>el.getContext('2d')!.drawImage(kinPortrait(rosters[i].unit),0,0))
  const tabsBox=page.querySelector<HTMLElement>('.kin-list')!,active=tabsBox.querySelector<HTMLElement>('[aria-pressed=true]')
  tabsBox.scrollTop=active?Math.min(active.offsetTop,Math.max(scroll,active.offsetTop+active.offsetHeight-tabsBox.clientHeight)):scroll
  page.scrollTop=0
}
