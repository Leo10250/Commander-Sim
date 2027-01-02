import { say } from '../i18n'
import { foundry } from './starDistrictArt'
import type { StarAge } from '../game/starAge'
import { materialSeconds, nextWork, projects, workKinds, type StarWorks, type WorkKind, type WorkLog, type WorkOrder, type WorkRecap } from '../game/starWorks'
import { projectArt } from './starWorkArt'
import { fortDamage, fortThreat, type FortSelection } from './starFortUI'
import { networkEvent } from './starNetworkUI'

import { siteName as workName, defenseDesk, defenseLog, lastBattle, threat, townTabs, townTitle, type TownPage } from './starDefenseUI'
import { damagedSites, siteHP } from '../game/starDefense'

function benefit(kind:WorkKind,forts?:StarAge['forts']){
  if(forts&&kind==='wall')return say('Blocks enemies and fire. Repair breaches in Defence. The east gate strikes back.','阻挡敌军和攻击。各段可在城防页修复，东门额外反击。')
  return ({
    farm:say('Double material income. Grow fruit and attract up to 12 settlers.','建材产量翻倍。收获月果，吸引最多 12 名新居民。'),
    tower:say('An archer fires on raiders crossing the bridge.','弓手自动射击过桥的敌人，保护东门建材。'),
    wall:say('Blocks enemy troops and fire. Help defend the east ward against giants.','拦住地面敌军和攻击。东门会反击，巨人可砸破结界。'),
    academy:say('Double research speed. Your star spell gains 100 damage.','研究速度翻倍。星环与星爆伤害永久 +100。'),
    shrine:say('Every 5s heal the ruler by 80 and nearby troops by 25 in town.','城内每 5 秒恢复生命，君主 +80，士兵各 +25。'),
    barracks:say('Recruit a mage now and every 45s, up to six if there is room.','落成招募 1 名法师。此后每 45 秒补员，最多 6 名，需有空位。'),
  })[kind]
}

const names=(items:WorkKind[])=>items.map(workName).join(say(', ','、'))
const left=(end:number,now:number)=>Math.max(0,Math.ceil((end-now)/60))
const elapsed=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
export function workEvent(e:WorkLog){
  switch(e.event){
    case 'built':return workName(e.kind!)+say(' complete','已建成')
    case 'growth':return say('New settlers +','新居民 +')+e.amount
    case 'healed':return say('Spring restored ','圣所恢复 ')+e.amount+say(' HP',' 点生命')
    case 'trained':return say('Mages recruited +','法师入伍 +')+e.amount
    case 'raid':return say('Raiders on the east bridge','劫掠者正在渡过东桥')
    case 'siege':return say('Siege giant at the east bridge · Defend the gate','攻城巨人已上东桥 · 守住东门结界')
    case 'strike':return say('East gate struck · Ward ','巨人撞击东门 · 结界剩余 ')+e.amount+'%'
    case 'breach':return say('East gate breached · Defend supplies','东门结界已破 · 保护建材')
    case 'restored':return say('East ward restored','东门结界已修复')
    case 'repelled':return say('Gate ward hits · ','城门法阵命中 ')+e.amount+say('',' 次')
    case 'lost':return say('Materials stolen −','东门建材被抢 −')+e.amount
    case 'saved':return say('Raid defeated · Supplies safe','守住东桥 · 建材安全')
    default:return defenseLog(e)
  }
}

export function recapText(r:WorkRecap){
  const list=[
    r.built.length?names(r.built)+say(' completed','落成'):'',
    r.population?say('Residents +','居民 +')+r.population:'',
    r.trained?say('Mages +','法师 +')+r.trained:'',
    r.materials?say('Produced +','建材产出 +')+r.materials:'',
    r.lost?say('Stolen −','被抢 −')+r.lost:'',
    r.disabled?say('Disabled ','停用 ')+r.disabled:'',
    r.fixed?say('Repaired ','修复 ')+r.fixed:'',
    r.losses?say('Fallen guards ','驻军阵亡 ')+r.losses:'',
    r.breaches?say('Gate breaches ','破门 ')+r.breaches+say('',' 次'):'',
    r.saved?say('Raids stopped ','击退敌军 ')+r.saved+say('',' 次'):'',
    r.repelled?say('Gate hits ','东门命中 ')+r.repelled:'',
    r.healed?say('Healed ','治疗 ')+r.healed:'',
  ].filter(Boolean)
  return list.join(' · ')||say('No new work completed.','暂无新成果。')
}

function orderButtons(w:StarWorks, k:WorkKind, i:number){
  const btn=(step:number,title:string,icon:string)=>`<button type="button" data-step="${step}"
    data-star="${step?`move:${k}:${i+step}`:`cancel:${k}`}" ${!w.queue[i+step]?'disabled':''}
    aria-label="${title} · ${workName(k)}" title="${title}">${icon}</button>`
  const arrows=w.queue.length>1?btn(-1,say('Move up','上移'),'↑')+btn(1,say('Move down','下移'),'↓'):''
  return `<li data-row="${k}"><i aria-hidden="true"></i><span>${i+1}</span><strong>${workName(k)}</strong>
    ${arrows}${btn(0,say('Remove','移除'),'×')}</li>`
}

// Capture the pointer on the row so touch drags keep working outside the grip.
// Only preview the order here. Release commits one command to the paused game.
export function bindQueueDrag(dialog:HTMLDialogElement,send:(order:WorkOrder)=>void){
  let cancel:(()=>void)|undefined
  dialog.onpointerdown=e=>{
    if(cancel||!e.isPrimary||e.button!==0||!(e.target instanceof Element)||e.target.closest('button'))return
    const row=e.target.closest<HTMLElement>('.wk-queue [data-row]')
    if(!row)return
    const rows=[...row.parentElement!.children] as HTMLElement[]
    if(rows.length<2)return
    const from=rows.indexOf(row), boxes=rows.map(r=>r.getBoundingClientRect())
    const start=boxes[from], id=e.pointerId
    let to=from
    row.setPointerCapture(id)
    row.classList.add('dragging')
    row.onpointermove=move=>{
      if(move.pointerId!==id)return
      const dy=Math.min(boxes.at(-1)!.bottom-start.bottom,Math.max(boxes[0].top-start.top,move.clientY-e.clientY))
      row.style.transform=`translateY(${dy}px)`
      const mid=start.top+start.height/2+dy
      const target=boxes.findIndex(box=>mid<box.bottom)
      if(target===to||target<0)return
      to=target
      rows.forEach((r,i)=>{
        if(i===from)return
        const slot=i<from&&i>=to?i+1:i>from&&i<=to?i-1:i
        r.style.transform=`translateY(${boxes[slot].top-boxes[i].top}px)`
      })
    }
    const clear=()=>{
      row.onpointermove=row.onpointerup=row.onlostpointercapture=null
      if(row.hasPointerCapture(id))row.releasePointerCapture(id)
      row.classList.remove('dragging')
      for(const r of rows)r.style.transform=''
      cancel=undefined
    }
    cancel=clear
    row.onlostpointercapture=clear
    row.onpointerup=up=>{
      if(up.pointerId!==id)return
      clear()
      if(from!==to)send(`move:${row.dataset.row as WorkKind}:${to}`)
    }
  }
  return ()=>{
    if(!cancel)return false
    cancel()
    return true
  }
}

export function workStatus(v:StarAge,now:number){
  const w=v.works!, job=w.current, next=nextWork(v)
  if(job){
    const section=job.kind==='wall'?['南','东','西','北'][Math.min(3,Math.floor(4*(v.wallProgress??0)))]:null
    return (section?say('Wall section '+(Math.floor(4*(v.wallProgress??0))+1)+'/4',section+'段城墙'):workName(job.kind))+
      say(' · Building · ',' · 施工中 · ')+left(job.end,now)+'s'
  }
  if(!next)return w.done.length===workKinds.length?say('All six projects complete','六项工程全部完工'):say('Crew available','施工队待命')
  const gap=projects[next].cost-w.kit
  return workName(next)+(gap>0?say(' · Need ',' · 还缺 ')+gap+say(' materials',' 建材'):say(' · Ready',' · 可以开工'))
}

function defence(w:StarWorks,now:number){
  if(w.repairAt!==undefined)return say('East ward repairs · ','东门修复中 · ')+left(w.repairAt,now)+'s'
  if(w.sieger!==undefined){
    if(w.fleeing)return say('The giant is retreating','巨人正在撤退')
    if(!w.gateHp)return say('East gate breached!','东门结界已破！')
    return say('Under siege · East ward ','巨人攻城 · 东门结界 ')+w.gateHp+'%'
  }
  if(w.raiders.length)return w.fleeing?say('Raiders retreating','劫掠者正在撤退'):say('Raiders at the bridge!','劫掠者已登上东桥！')
  return say('East bridge raid in ','东桥遇袭倒计时 ')+left(w.nextRaid,now)+'s'
}

export function worksDesk(v:StarAge,now:number,toggle:string,page:TownPage,repairToggle:string,network='',selection?:FortSelection){
  const history=page==='history', defense=page==='defense'
  const w=v.works!, job=w.current, next=nextWork(v)
  const done=w.done.length===workKinds.length
  const project=(k:WorkKind)=>{
    const {cost,seconds}=projects[k]
    const current=job?.kind===k, complete=w.done.includes(k), index=w.queue.indexOf(k)
    const damaged=complete&&w.defense&&(k==='wall'?(v.forts?fortDamage(v.forts.towns[0]).length>0:w.gateHp<100||w.defense.westHp<100):siteHP(w,k)<100)
    const action=damaged?say('See repairs →','查看修复 →'):complete?say('✓ Built','✓ 已建成'):current?say('Building','施工中'):index>=0?say('#','排队 ')+(index+1)+say(' · Cancel',' · 取消'):
      job||w.queue.length?say('+ Queue','＋ 排队'):say('Build first','优先建造')
    return `<button type="button" data-project="${k}" data-star="${damaged?'defense':(index>=0?'cancel:':'build:')+k}" class="wk-card ${current?'active':complete?'complete':index>=0?'queued':''}" ${current||complete&&!damaged?'disabled':''}>
      <canvas width="240" height="148" data-art="${k}" aria-hidden="true"></canvas><b>${workName(k)}</b>
      <small>${benefit(k,v.forts)}</small><span class="wk-cost">${cost} ${say('mat.','建材')} · ${seconds}s<strong>${action}</strong></span></button>`
  }
  const income=materialSeconds(w)
  const auto=w.auto&&!w.queue.length&&next
  const gap=next?projects[next].cost-w.kit:0
  const delay=left(w.nextKit,now)+income*(gap-1)
  const progress=job?Math.round(100*(now-job.start)/(job.end-job.start)):0
  const recap=w.recap
  const duration=recap?elapsed(recap.seconds):''
  const entries=history?[
    ...w.log.map(e=>({at:e.at,text:workEvent(e)})),
    ...(v.network?.log.map(e=>({at:e.at,text:networkEvent(v.network!,e)}))??[]),
  ].sort((a,b)=>b.at-a.at):[]
  const records=`<div class="wk-records">${lastBattle(w)}${recap?`<div class="wk-recap"><b>${say('While away · ','离城期间 · ')}${duration}</b><small>${recapText(recap)}</small></div>`:''}
      <div class="wk-summary">${[say('New settlers','迁入居民'),say('Mages','招募法师'),say('Gate hits','东门命中'),say('Healing','恢复生命')].map((s,i)=>`<span>${s}<b>${[w.population,w.trained,w.repelled,w.healed][i]}</b></span>`).join('')}</div>
      ${v.network?`<small class="nt-totals">${say('Local projects','地方工程')} +${v.network.built}　·　${say('Loads delivered','物资送达')} ${v.network.delivered}　·　${say('Lessons completed','传艺完成')} ${v.network.taught}</small>`:''}
      <ol>${entries.map(e=>`<li><time>${left(now,e.at)}${say('s ago',' 秒前')}</time>${e.text}</li>`).join('')||`<li>${say('Construction and defence will be recorded here.','开工后，城镇会在这里记录建设、运输和守城成果。')}</li>`}</ol></div>`
  return `<section class="wk-desk">
    <header class="wk-header"><div><small>${network||defense&&v.forts||history&&v.network?say('REALM    /    PAUSED','王国　/　已暂停'):say('REDWAKE    /    PAUSED','赤帆营　/　已暂停')}</small><h2>${townTitle(page)}</h2></div>${w.defense?townTabs(v,page):''}
    <div class="wk-stock"><b>${network||v.forts||history&&v.network?say('Capital stock','王城建材'):say('Materials','建材')}　${w.kit}</b><small>${say('+1 every ','每 ')}${income}${say('s',' 秒 +1')}</small></div>
    <button type="button" class="st-close" data-star="close" aria-label="${say('Close','关闭')}">×</button></header>
    ${network?network:defense?defenseDesk(v,now,repairToggle,selection):`<div class="wk-layout">
      <aside>${toggle}
        <div class="wk-job"><b>${workStatus(v,now)}</b>${job?`<progress max="100" value="${progress}"></progress>`:''}
          <small>${done?say('The crew finished the town.','施工队已完成所有工程。'):!job&&gap>0?say('Stock ready in about ','预计 ')+delay+say('s if supplies stay safe.',' 秒后备齐，遇袭可能推迟。'):say('One crew. Materials are paid at the start of each job.','只有一支施工队。开工时扣除建材。')}</small>
        </div>
        ${done?'':`<h3>${say('Build order','建设顺序')}</h3>
        ${w.queue.length>1?`<p class="wk-tip">${say('Drag or use the arrows to reorder.','拖动工程或点箭头调整顺序。')}</p>`:''}
        <ol class="wk-queue" aria-label="${say('Build order','建设顺序')}">${w.queue.map((k,i)=>orderButtons(w,k,i)).join('')}</ol>
        ${auto?`<p>${say('Council plans to build ','王国计划建造「')}${workName(auto)}${say(' next.','」。')}</p>`:!w.queue.length?`<p>${say('Select projects in the order you want them built.','按你想建造的顺序点选工程。')}</p>`:''}`}
        ${w.defense?`<button class="wk-threat df-link" data-star="defense"><b>${v.forts?fortThreat(v,now):threat(w,now)}</b>
          <small>${damagedSites(v).length?say('Check damage and repair →','查看损毁与修复 →'):say('Post guards and appoint a captain →','派驻士兵、任命队长 →')}</small></button>`:`<div class="wk-threat">${defence(w,now)}
          <small>${w.done.includes('wall')?say('Each hit costs 20% of the ward. Defend it with archers or spells.','巨人每击削减 20% 结界。用箭塔或法术帮忙守门。'):say('Guard the supplies yourself or build defences.','守住东桥可保住建材。派兵、建塔或修墙都能帮忙。')}</small></div>`}
      </aside>
      ${history?records:`<div class="wk-grid">${workKinds.map(project).join('')}</div>`}
    </div>`}
    <footer class="st-bottom">${w.defense?`<span class="df-foot">${network?say('Ride near a wagon to speed it up by 35%. See Report for arrivals.','君主靠近车队可提速 35%。送达和传艺结果见「纪事」。'):history?say('Most recent events appear first.','最近的事件排在最前。'):defense&&v.forts?say('Only the selected town spends materials on repairs.','修复只消耗所选城镇的建材。'):defense?say('Your orders take effect when play resumes.','继续游戏后，驻军与维修队开始行动。'):say('Drag rows to change build order.','待建工程可拖动排序。')}</span>`:`<button data-star="${history?'works':'history'}">${history?say('Projects','建设工程'):say('Town report','城镇纪事')+(recap?' •':'')}</button>`}
      <button data-star="watch-town">${network?say('View town','查看选中城镇'):say('Watch town','观城')} <kbd>V</kbd></button>
      <button data-star="close" class="st-primary">${page==='works'&&!job&&next?(gap>0?say('Resume & gather','继续筹备'):say('Begin work','开工')):say('Resume','继续游戏')}　→</button></footer>
    </section>`
}

export function paintPlans(dialog:HTMLDialogElement,era:1|2){
  const targets=dialog.querySelectorAll<HTMLCanvasElement>('[data-art]')
  let missing=false
  for(const el of targets){
    const art=el.dataset.art==='forge'?foundry(false):projectArt(el.dataset.art as WorkKind,era)
    if(!art){missing=true;continue}
    const scale=Math.min(el.width/art.width,el.height/art.height)
    const g=el.getContext('2d')!
    g.imageSmoothingQuality='high'
    g.drawImage(art,(el.width-art.width*scale)/2,(el.height-art.height*scale)/2,art.width*scale,art.height*scale)
  }
  return missing
}
