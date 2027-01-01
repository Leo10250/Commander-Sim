import { tribute } from '../game/charters'
import type { Hybrid, Workshop } from '../game/diaspora'
import { worksite } from '../game/estateRules'
import type { FrontierTown } from '../game/frontier'
import { MID, dist2, type Frame } from '../game/model'
import { exploredCell } from '../game/vision'
import { needs, stock, type Good } from '../game/wealth'
import { hireTarget, patrolPosts, receivingSquad, trainingOptions, trainingTarget, type Habitat } from '../game/workshop'
import { say } from '../i18n'
import type { FieldAction } from './fieldActions'
import { otherTown, townName } from './frontierText'
import { kinArt } from './kinFigures'
import { kinName, kinSkill, revivalStage, stationed } from './kinNames'
import { heldByDead } from './lessonTowns'
import { hireBlock, hireReason, workshopFee } from './recruitment'
import { goodName } from './wealthNames'
import type { Plan } from './townDesk'

export function studied(f:Frame,role:Hybrid){
  const j=f.basin!.journey!
  return !j.opening||!!j.diaspora?.observed?.includes(role)
}
const habitats:Record<Exclude<Habitat,Good>,[string,string]>={
  roost:['Dragon roost','龙巢'],lair:['Wolf den','狼穴'],spring:['Spring','泉水'],camp:['Camp','营地'],
  caldera:['Caldera','火山口'],stockade:['Stockade','寨堡'],bell:['Bell tower','钟楼'],cache:['Cache','宝藏'],
}
export function trainingClue(f:Frame,role:Hybrid){
  const j=f.basin!.journey!,v=j.diaspora!
  const post=patrolPosts(j.wealth!.riches.fields,j.afterlife?.bells??[]).find(p=>p.role===role)!
  const area=post.y<MID.y?post.x<MID.x?say('Northwest','西北'):say('Northeast','东北'):
    post.x<MID.x?say('Southwest','西南'):say('Southeast','东南')
  const habitat=post.habitat
  const label=habitat==='fruit'||habitat==='steel'||habitat==='storm'||habitat==='glass'||habitat==='timber'?
    goodName(habitat):say(...habitats[habitat])
  const chart=f.basin!.teams[0].explored??''
  const near=f.basin!.frontier!.towns.filter(t=>dist2(t,post)<1280**2&&exploredCell(chart,t))
    .sort((a,b)=>dist2(a,post)-dist2(b,post))[0]
  const where=near?area+' · '+townName(near):area
  const description=where+say(' · Patrol near ',' · 在')+label+say('','附近寻找巡逻专兵')
  const status=say('Not yet seen · ','尚未遇见 · 已见 ')+(v.observed?.length??0)+'/12'+say(' discovered','')
  const info=say('Approach a patrol or a soldier in battle. Seeing them unlocks training in every town.',
    '靠近巡逻或参战的专兵。亲眼见过后，所有己方城镇都能改训。')
  return {label,description,status,info}
}

// The Sun Gate keeps its reservation until construction finishes.
export function materialShortage(f:Frame,q:Workshop,role=q.unit) {
  const w=f.basin?.journey?.wealth
  if(q.made<2 || !w)return
  const good=needs[role],gate=w.crown.gate
  if(good==='quiver')return
  const reserved=gate?.town===q.town && gate.lit===undefined && tribute.some(k=>k===good)
  if(reserved || !stock(w.stores[q.town],good))return {name:goodName(good),good,reserved}
}

export function trainingTerms(f:Frame,q:Workshop){
  const progress=q.lessons>=3?say(' · Veteran',' · 老兵'):q.lessons?
    say(' · Veteran training ',' · 老兵训练 ')+q.lessons+'/3':''
  const later=q.made<2?' ×'+(2-q.made)+say(' then 1 ','，之后每人 1 ')+goodName(needs[q.unit]):''
  return workshopFee(f,q)+later+progress
}

export function controlsWorkshop(f:Frame,t:FrontierTown){
  const j=f.basin!.journey!
  return t.owner===0&&!t.orcs&&!otherTown(t,j)&&!heldByDead(f,t)&&
    (!j.opening||j.opening.offers.some(o=>o.town===t.id))
}

export function recruitWait(f:Frame,q:Workshop){
  const left=Math.ceil(((q.call??0)-f.tick)/60)
  return left>0?say('Recruit in '+left+'s',left+' 秒后可招募'):''
}

const order=(f:Frame,target:string,label:string):FieldAction=>({
  id:target,label,message:{type:'guilds',lead:false,target,round:f.round}
})

// The selection is only a preview. A switch has its own quote and never
// spends a free hire, resets the timer or changes existing soldiers.
export function compareTraining(f:Frame,t:FrontierTown,q:Workshop):Plan[]{
  const b=f.basin!,j=b.journey!,o=j.opening,h=f.heroes[0]
  if(!o||q.town!==t.id||!controlsWorkshop(f,t))return []
  const unavailable=t.danger?say('Defend the town first.','先保卫城镇。'):
    !q.established?say('Recruitment opens when construction finishes.','工坊建成后可募兵。'):''
  const wait=recruitWait(f,q),blocked=hireBlock(f,true)
  const away=!h.hp||h.back?say('Recruit after reviving.','复活后可募兵。'):
    h.slot!==-1||j.harvest?.flight!==undefined||j.dragon.mounted||j.walking?.aboard?
      say('Return to the ground to recruit.','回到地面后可募兵。'):''
  const squad=receivingSquad(t,b.teams[0].squads)
  const obstacle=away||(blocked?hireReason(f,blocked):'')
  const estate=o.estate
  const here=worksite(h,t,estate?.farms.find(p=>p.town===t.id))
  return [q.unit,...trainingOptions(t,q)].map((role):Plan=>{
    const current=q.unit===role,label=kinName(role)
    if(!studied(f,role))return {training:role,locked:true,art:kinArt(role),...trainingClue(f,role)}
    const design=current?q:{...q,unit:role,lessons:q.mastery?.[role]??0}
    const shortage=materialShortage(f,design)
    const need=shortage&&!shortage.reserved?shortage.good:undefined
    const carried=need&&estate?.pack[need]
    const ready=!unavailable&&!wait&&!obstacle&&!shortage
    const action=unavailable?undefined:!current?
      order(f,trainingTarget(q,role),say('Switch to ','改训')+label):
      ready?order(f,hireTarget(q,squad),say('Recruit ','招募')+label):undefined
    const note=shortage?.reserved?say('Reserved for the Sun Gate.','已为太阳门预留，建成后可用。'):
      carried?here?say('In pack · Deposit in Supplies.','行囊里已有，去「物资」存入仓库。'):
        say('In pack · Return to deposit.','行囊里已有，带回本城存入仓库。'):
      need?say('Restock to recruit.','补齐后可招募。'):''
    const hint=j.founding?.undying?say('Undying · Switching keeps undead status and honors.','不死军团 · 改训保留亡灵之身与战功。'):
      current?'':say('Free switch. Only new recruits change.','改训免费，只影响新兵。')
    const info=unavailable||[hint,obstacle,wait,note,ready?
      (current?say('Ready · Joins ','可招募 · 加入'):say('Recruit after switching · Joins ','改训后可立即招募 · 加入'))+
      stationed(squad):''].filter(Boolean).join(' ')
    const status=trainingTerms(f,design)+(shortage?.reserved?say(' · Reserved',' · 已预留'):
      need?say(' · Missing',' · 缺料'):q.made>=2?say(' · In store ',' · 库存 ')+stock(j.wealth!.stores[t.id],needs[role]):'')
    return {training:role,art:kinArt(role),label,description:kinSkill(role,revivalStage(f)),
      status,missing:!!shortage,need,info,action}
  })
}

// Render only the two visible portraits and skills, even with twelve choices.
export function trainingComparison(current:Plan,selected:Plan){
  const column=(p:Plan,heading:string)=>`<span class="training-unit" data-locked="${!!p.locked}"><strong>${p.art}<span><i>${heading}</i>${p.label}</span></strong>
    <small>${p.description}</small><em data-short="${!!p.missing}">${p.status}</em></span>`
  if(selected.locked||current.locked){
    const heading=selected.locked?say('Field clue','探索线索'):say('Switch to','改训')
    return `<span class="training-compare">${column(selected,heading)}</span><span class="training-note">${selected.info}</span>`
  }
  return `<span class="training-compare">${column(current,say('Current','当前训练'))}${
    current===selected?'':column(selected,say('Switch to','改训'))}</span><span class="training-note">${selected.info}</span>`
}

export function trainingGrid(plans:Plan[]){
  return `<div class="town-plans training-grid">${plans.map((p,i)=>
    `<button data-plan="${i}" data-training="${p.training}" data-missing="${!!p.missing}" data-locked="${!!p.locked}"${p.locked?' aria-label="'+say('Field clue · ','探索线索 · ')+p.label+'"':''}>${p.art}<span>${p.label}</span><kbd>${'1234567890-='[i]}</kbd></button>`).join('')}</div>`
}
