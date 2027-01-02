import {say} from '../i18n'
import {
  canSend, lessonTime, localCost, localInterval, localPlans, shipmentYield, specialty, worksSeconds,
  type Cargo, type LocalTech, type LocalWork, type NetworkEvent, type NetworkTown, type NetworkTrip, type StarNetwork,
} from '../game/starNetwork'
import {networkCamera} from './starNetworkCamera'
import {townForts} from './starDistrict'

const town=(n:StarNetwork,id:number)=>n.towns.find(t=>t.id===id)!
export const townName=(t:Pick<NetworkTown,'role'>)=>({
  seat:say('Redwake','赤帆营'),orchard:say('Ashwick','灰木村'),forge:say('Westforge','西炉城'),
})[t.role]
const name=townName
const work=(k:LocalWork)=>({
  garden:say('Moon orchard','月果园'),clinic:say('Wayside clinic','行旅医馆'),
  foundry:say('Steel foundry','炼钢坊'),depot:say('Trade depot','转运仓'),
})[k]
const cargo=(c:Cargo)=>({
  fruit:say('Moonfruit','月果'),steel:say('Steel','钢锭'),teacher:say('Teacher','导师'),kit:say('Materials','建材'),
})[c]
const method=(k:LocalTech)=>({
  flow:say('Borrow current','借流术'),graft:say('Grafting','嫁接术'),rivets:say('Riveting','铆接术'),
})[k]
const left=(ticks:number)=>Math.max(0,Math.ceil(ticks/60))+'s'
const kit=(qty:number)=>qty+' '+cargo('kit')
const nativeTech={seat:'flow',orchard:'graft',forge:'rivets'} as const
const dew=()=>say('Dew','星露')
const status=(p:NetworkTrip)=>({
  road:say('En route','在途'),escort:say('Escorted','护送中'),danger:say('Slowed','遇敌减速'),waiting:say('Waiting at gate','城门遇袭，等候中'),
})[p.status]+(p.status==='waiting'?'':' · '+left(p.remaining))
const loadName=(p:NetworkTrip)=>p.tech?p.teacher+' · '+method(p.tech):cargo(p.cargo)
const outcome=(t:NetworkTown,k:LocalTech)=>({
  flow:say('Double local production','本地建材和特产产速翻倍'),
  graft:t.role==='seat'?'+1 '+dew()+' / 20s':'+1 '+cargo('kit')+' / 20s',
  rivets:t.role==='seat'?say('Repairs cost 1 less (min 1)','每次修复少花 1 建材，最低 1'):
    townForts?say('Builds and repairs cost 1 less (min 1)','工程和修复都少花 1 建材，最低 1'):say('Local builds cost 1 less','工程少花 1 建材'),
})[k]

export function networkEvent(n:StarNetwork,e:NetworkEvent){
  const t=town(n,e.town)
  const route=(e.from===undefined?'':name(town(n,e.from))+' → ')+name(t)
  const skill=e.tech?method(e.tech):''
  switch(e.event){
    case 'built':return route+' · '+work(e.work!)+say(' finished · +2 residents','落成，居民 +2')
    case 'sent':return route+' · '+(skill?e.teacher+' · '+skill:cargo(e.cargo!))+say(' departed','已出发')
    case 'recalled':return route+say(' · Route lost',' · 商路中断，未送达')
    case 'delivered':return route+' · '+cargo(e.cargo!)+say(' arrived','送达')+' +'+kit(e.amount!)+(e.amountDew?' +1 '+dew():'')
    case 'origin':return route+' · '+e.teacher+say(' unlocked ','掌握了')+skill
    case 'teaching':return route+' · '+e.teacher+say(' is teaching ','正在传授')+skill
    case 'learned':return route+' · '+skill+say(' learned · ','学成 · ')+outcome(t,e.tech!)
  }
}

function localState(t:NetworkTown,now:number){
  if(!t.owned)return say('Control lost','已失守')
  if(t.lesson)return method(t.lesson.tech)+say(' class ','研习中 ')+left(t.lesson.end-now)
  if(t.job)return work(t.job.kind)+' · '+left(t.job.end-now)
  if(t.pending)return work(t.pending)+say(' queued','待建')
  return kit(t.kit)
}
export function watching(n:StarNetwork,now:number){
  const trip=n.trips.find(p=>p.id===networkCamera.trip)
  const t=town(n,networkCamera.town)
  if(trip)return loadName(trip)+' → '+name(t)+' · '+status(trip)
  return name(t)+' · '+localState(t,now)+say('   Switch town ›','　切换城镇 ›')
}

function buildList(t:NetworkTown,now:number){
  if(t.role==='seat')return `<button data-star="works"><b>${say('Capital projects →','安排王城建设 →')}</b>
    <small>${say('Choose defences, farms or schools. Materials are shared with repairs.','安排农田、城防或学院。建材与修复工程共用。')}</small></button>
    <button data-star="defense">${say('Manage garrison and repairs →','管理驻军和修复 →')}</button>`
  const period=t.tech.includes('flow')?8:16
  const effect={
    garden:'+1 '+cargo('fruit')+' / '+period+'s · '+say('Unlock grafting','解锁嫁接术'),
    clinic:say('Heal ruler +80 and troops +25 nearby every 5s','附近君主每 5 秒恢复 80 生命，士兵恢复 25'),
    foundry:'+1 '+cargo('steel')+' / '+period+'s · '+say('Unlock riveting','解锁铆接术'),
    depot:say('Each fruit delivery here yields 1 extra material','运到本城的每车月果额外换 1 建材'),
  }
  return localPlans[t.role].map(k=>{
    const done=t.built.includes(k),busy=t.job?.kind===k,pending=t.pending===k
    const cost=localCost(t)
    const label=done?say('Built','已建成'):busy?say('Building ','施工 ')+left(t.job!.end-now):
      pending?say('Cancel','取消安排'):t.pending?say('Build instead','改建此项'):
        t.job||t.kit<cost?say('Queue','排队'):say('Build','建造')
    return `<button data-star="net:work:${t.id}:${k}" ${done||busy||!t.owned?'disabled':''} aria-pressed="${pending}">
    <span><b>${work(k)}</b> ${!done&&!busy?kit(cost)+' · '+worksSeconds[k]+'s':''} <strong>${label}</strong></span>
    <small>${effect[k]}</small></button>`
  }).join('')
}

function shipping(n:StarNetwork,a:NetworkTown,z:NetworkTown){
  const route=n.routes.find(r=>r.from===a.id&&r.to===z.id)
  const c=specialty(a),hasTrip=n.trips.some(p=>p.from===a.id)
  const locked=!a.owned||!z.owned||!route||route.closed
  const blocked=locked?say('Route lost','商路中断'):hasTrip?say('Wagon busy','车队在途'):''
  const benefit='+'+kit(shipmentYield(z,c))+(c==='fruit'&&z.role==='seat'?say(' · +1 Dew (max 3) for +250 damage',' · 星露 +1（上限 3），法术增伤 250'):'')
  const send=(load:Cargo|LocalTech,title:string,reason:string,help:string)=>
    `<button data-star="net:ship:${a.id}:${z.id}:${load}" ${canSend(n,a,z,load)?'':'disabled'}>
      <span><b>${title}</b><strong>${blocked||reason||say('Dispatch →','出发 →')}</strong></span><small>${help}</small></button>`
  const source=a.role==='seat'?say('Meet the sage to learn Borrow current','寻访贤者，学会借流术'):a.role==='forge'?say('Build a foundry to teach riveting','建炼钢坊可传授铆接术'):say('Grow an orchard to teach grafting','建月果园可传授嫁接术')
  const receiving=z.lesson||n.trips.some(p=>p.to===z.id&&p.tech)
  const teach=a.tech.filter(k=>!z.tech.includes(k)).map(k=>send(k,a.master+say(' teaches ',' 传授')+method(k),
    a.activeTeacher?say('Away','导师外出'):receiving?say('Class full','对方已有导师'):'',
    say('After arrival, ','到达后研习 ')+lessonTime+'s · '+outcome(z,k)))
  return `<div class="nt-line"><b>${say('Send to','运往')}</b><div class="df-choice">${n.towns.filter(t=>t!==a).map(t=>
    `<button data-star="to-${t.id}" aria-pressed="${t===z}">${name(t)}</button>`).join('')}</div>
    <small>${route?.via!==undefined?say('via ','经')+name(town(n,route.via))+' · ':''}${route?'≈ '+left(route.ticks):'—'}</small></div>
    ${send(c,say('Send ','运送 ')+(c==='kit'?3:1)+' '+cargo(c),a.canExport?'':say('No surplus','暂无余量'),name(z)+' '+benefit)}
    ${teach.join('')}
    ${!a.tech.includes(nativeTech[a.role])?`<p>${source}</p>`:
      teach.length?'':`<p>${name(z)+say(' knows all local techniques.','已掌握本城全部技术。')}</p>`}`
}

export function networkDesk(n:StarNetwork,now:number,from:number,to:number,toggles:string){
  const a=town(n,from),z=town(n,to)
  const cards=n.towns.map(t=>{
    const c=specialty(t)
    const role={seat:say('Capital','王城'),orchard:say('Orchard','果乡'),forge:say('Steelworks','冶炼')}[t.role]
    const art={seat:'academy',orchard:'farm',forge:'forge'}[t.role]
    return `<button data-star="from-${t.id}" aria-pressed="${t===a}">
      <canvas width="170" height="126" data-art="${art}" aria-hidden="true"></canvas>
      <span><b>${name(t)}</b> · ${role}
      <small>${t.population} ${say('residents','人')} · ${kit(t.kit)}${c!=='kit'?' · '+t[c]+' '+cargo(c):''}</small>
      <em>${!t.owned||t.job||t.pending||t.lesson?localState(t,now):t.tech.map(method).join(' · ')||say('Select to manage','点选管理')}</em></span></button>`
  }).join('')
  const trips=n.trips.map(p=>`<button data-star="follow-${p.id}">
    <b>${name(town(n,p.from))} → ${name(town(n,p.to))}</b>
    <small>${loadName(p)} · ${status(p)} <strong>${say('Follow →','跟车 →')}</strong></small></button>`).join('')
  const stats=a.role==='seat'?say('Capital crew','王城施工队'):'+1 '+cargo('kit')+' / '+localInterval(a)+'s'
  const lesson=a.lesson
  const news=n.log[0]
  return `<div class="nt-body">
    <div class="nt-cards">${cards}</div>
    <div class="nt-details">
      <section><div class="nt-line"><b>${name(a)} · ${say('Projects','建设')}</b><small>${stats}</small></div>
        ${buildList(a,now)}
        ${lesson?`<p>${lesson.teacher} · ${method(lesson.tech)} · ${left(lesson.end-now)} → ${outcome(a,lesson.tech)}</p>`:''}
        ${a.tech.filter(k=>k!==nativeTech[a.role]).map(k=>`<p>${method(k)} · ${outcome(a,k)}</p>`).join('')}
      </section>
      <section>${shipping(n,a,z)}</section>
    </div>
    <div class="nt-routes">${trips||`<button data-star="history">${news?networkEvent(n,news):say('Wagons ready · Send a load now or build to unlock teaching.','车队待命 · 可直接运货，也可先建造特产工坊，解锁跨城传艺。')} <strong>${say('Report →','纪事 →')}</strong></button>`}</div>
    <div class="nt-options">${toggles}</div>
  </div>`
}
