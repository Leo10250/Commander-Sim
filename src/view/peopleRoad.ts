import type { Frame } from '../game/model'
import { MID, dist2 } from '../game/model'
import { nearResidents, projectHelp } from '../game/settlementTypes'
import { FIELD_REACH } from '../game/estateRules'
import type { Deposit } from '../game/riches'
import type { FrontierTown } from '../game/frontier'
import { foreignResidence, visitBlock } from '../game/residentVisits'
import { adults, bond, nextRequest, progress, requestTarget, rescueTarget, specialists, stockFull, surveyTarget, type Request, type Specialist } from '../game/peopleRules'
import { say } from '../i18n'
import { townName } from './frontierText'
import { goodName } from './wealthNames'
import { occupation, payout, projectPreview, roadTask, routeTransferred, task, title } from './peopleText'
import { requestSupply } from './supplyRoutes'
import type { Tale } from './trails'

const kind='people'
export const visitTarget=(id:number)=>'visitPerson/'+id
export const collectTarget=(q:Request)=>'collectFor/'+q.person+'/'+q.good
export const peopleTarget=(s:string)=>s.startsWith('request/')||s.startsWith('collectFor/')||s.startsWith('rescueTalent/')||s.startsWith('visitPerson/')

export function gatheringDelay(f:Frame,field:Deposit){
  const wait=(field.pickedUntil??0)-f.tick
  if(wait>0)return say('Restocks in ','还有 ')+Math.ceil(wait/60)+say('s',' 秒补货')
}
export function meetingDelay(f:Frame,t:FrontierTown){
  switch(visitBlock(f.basin!,t)){
    case 'rival':return say('Rival town · Visits unavailable','敌方城镇 · 无法拜访')
    case 'occupied':return say('Town occupied · Visit after liberation','城镇被占领 · 收复后拜访')
    case 'danger':return say('Under attack · Defend the town first','城镇遇袭 · 先守住城镇')
  }
  const j=f.basin!.journey!
  if(nearResidents(f.heroes[0],t,j.stewards)){
    if(j.dragon.mounted)return say('Land your dragon to visit on foot','先让龙着陆，再步行拜访')
    if(j.walking?.aboard)return say('Leave the Walking Citadel to visit on foot','先下行走巨城，再步行拜访')
  }
}
export function canMeet(f:Frame,t:FrontierTown){
  const h=f.heroes[0],j=f.basin!.journey!
  return f.outcome===null&&h.hp>0&&!h.back&&h.slot===-1&&!j.pass?.expedition&&
    !j.dragon.mounted&&!j.walking?.aboard&&j.harvest?.flight===undefined&&
    nearResidents(h,t,j.stewards)&&!visitBlock(f.basin!,t)
}

function requestTrail(f:Frame,q:Request,source?:string,preview=false):Tale{
  const b=f.basin!,j=b.journey!,t=b.frontier!.towns[q.town],h=f.heroes[0]
  const person=adults(t,j.people!.specialists).find(n=>n.id===q.person)
  const name=person?.name??townName(t)
  const count=progress(q,j.opening!.estate?.pack,h.kills),label=count+'/'+q.count
  const target=preview?collectTarget(q):requestTarget(q.person),title=task(q.stage,q.road)+' · '+name+' · '+label
  const request={person:q.person,good:q.good}
  const foreign=foreignResidence(b,t)
  const town=townName(t),help=q.stage===0&&!foreign?projectHelp(t,person?.role==='local'?person.craft:undefined):undefined
  const story=town+' · '+payout(q.coins,q.points)+(q.stage===0?projectPreview(q,help,t.life?.backing,foreign):'')
  if(stockFull(q,j.wealth!.stores[q.town])){
    const delay=meetingDelay(f,t)
    return {kind,target,title,place:t,radius:255,action:delay?undefined:'residents',mark:name,request,
      hint:delay??(foreign?say('Try delivering later','暂时无法交付，请稍后再来'):say('Warehouse full · Use town stock first','仓库已满 · 先消耗库存')),
      story:foreign?town+' · '+payout(q.coins,q.points):town+' · '+goodName(q.good)+' 9/9'}
  }
  if(count>=q.count){
    const delay=meetingDelay(f,t)
    const hint=preview?say('F · Talk to ','按 F 拜访 ')+name:say('F · Turn in to ','按 F 交给 ')+name
    return {kind,target,title,place:t,radius:255,action:delay?undefined:'residents',mark:name,request,
      hint:delay??hint,story:preview?town+' · '+hint:say('Turn in at ','交付地点 · ')+story}
  }
  if(q.stage===0){
    const supply=requestSupply(f,q.good,source),path=supply.path,mark=goodName(q.good)
    const need=say('Missing ','还缺')+mark+' ×'+(q.count-count)
    if(!path)return {kind,target,title,mark,hint:supply.label,story:need+' · '+supply.label}
    const returnTo=preview?say('Visit ','拜访 ')+name:say('Return to ','交给 ')+name
    return {...path,kind,target,title,request:{...request,source:path.target},
      hint:path.action?.startsWith('gather/')?path.hint+' '+mark:path.hint,
      story:need+' · '+supply.label+' → '+returnTo+' · '+story}
  }
  const field=j.wealth!.riches.fields[q.field],place={x:field.x,y:field.y}
  if(q.stage===1)return {kind,target,title,place,radius:FIELD_REACH,action:surveyTarget(q.person),mark:task(q.stage),
    hint:say('F · Mark the work site','按 F 标记采集点'),story:goodName(field.good)+say(' · Mark the site and report back. ',' · 到场标记后返回。')+story}
  const route=q.road
  if(route){
    if(foreign){
      const delay=meetingDelay(f,t)
      return {kind,target,title,place:t,radius:255,action:delay?undefined:'residents',mark:name,request,
        hint:delay??say('F · Review the request','按 F 查看委托'),story:routeTransferred()}
    }
    const trail={kind,target,title,radius:150,mark:task(q.stage,route),story:roadTask(route)+' '+story} as const
    if(route.kind==='patrol'){
      const block=j.banners?.support?.blocks.find(v=>v.town===q.town)
      return {...trail,place:block??t,hint:block?block.canPatrol?say('Tab → Army · Dispatch patrol','Tab → 军队 · 派出巡逻队'):
        say('Clear the blockade','消灭拦路敌人'):say('Reinforcements recalled · Resume or abandon in town','援军已撤回 · 恢复增援或回城放弃')}
    }
    if(route.kind==='crew'){
      const c=j.opening?.estate?.crews?.find(v=>v.town===q.town&&v.good===route.cargo)
      const bridge=c&&!c.full&&j.walking?.breaches.some(v=>v.y===c.bridge)?c.bridge:undefined
      return {...trail,place:bridge===undefined?t:{x:MID.x,y:bridge},hint:bridge!==undefined?
        say('Repair the crossing or wait for it to reopen','修桥或等候恢复通行'):c?.full?say('Use some town stock first','仓满 · 先用掉部分库存'):
        c?say('Wait for the crew to unload','等待采集队卸货'):say('B → Supplies · Send another crew','B → 物资 · 重新派出采集队')}
    }
    const w=b.frontier!.wagons.find(w=>w.requested&&!w.returning&&w.from===route.from&&w.to===q.town&&w.cargo===route.cargo)
    const from=b.frontier!.towns[route.from]
    return {...trail,place:w??t,hint:w?say('Protect the wagon until it arrives','护送商车进城'):
      say('Request another shipment from ','重新从此地调货 · ')+townName(from)}
  }
  const enemies=b.creatures.filter(m=>m.hp&&!m.undead?.ally&&!m.militia?.friendly)
  const enemy=enemies.reduce<typeof enemies[number]|undefined>((a,c)=>!a||dist2(h,c)<dist2(h,a)?c:a,undefined)
  return {kind,target,title,place:enemy?{x:enemy.x,y:enemy.y}:undefined,radius:70,mark:task(q.stage),
    hint:say('Defeat enemies in person · ','亲手击败敌人 · ')+label,
    story:say('Defeat three enemies anywhere, then return. ','在任意地点击败 3 名敌人后返回。')+story}
}

function rescueTrail(f:Frame,p:Specialist):Tale|undefined{
  const b=f.basin!,j=b.journey!,v=j.people!,towns=b.frontier!.towns,r=specialists[p.id]
  if(p.town!==undefined||p.seat!==undefined&&p.seat!==v.seat)return
  const target=rescueTarget(p.id),label=title(r)+' · '+r.name
  if(p.seat!==undefined){
    const home=towns.filter(t=>j.pledged.includes(t.id)&&!t.danger).sort((a,c)=>dist2(a,f.heroes[0])-dist2(c,f.heroes[0]))[0]
    const place=home??towns[j.seat]??towns[j.offers[0]]??towns[0]
    const hint=home?say('F · Settle in ','按 F 安置在')+townName(home):
      j.pledged.length?say('Defend your town first','先守住城镇'):say('Claim a town first','先获得一座城镇')
    return {kind,target,title:say('Escort · ','护送 · ')+label,place,mark:townName(place),radius:255,hint,
      action:home?'welcome/'+p.id:undefined,story:hint+' · '+occupation(r.craft)}
  }
  const field=j.wealth!.riches.fields[p.field],good=field.good,have=!!j.opening!.estate?.pack[good]
  const hint=have?say('F · Rescue ','按 F 营救 ')+r.name:gatheringDelay(f,field)??say('F · Gather ','按 F 就地采集')+goodName(good)
  return {kind,target,title:say('Rescue · ','营救 · ')+label,place:{x:field.x,y:field.y},radius:FIELD_REACH,
    action:have?'free/'+p.id:'gather/'+p.field,mark:r.name,hint,
    story:townName(towns[field.town])+' · '+goodName(good)+say(' ×1 · After rescue · ',' ×1 · 安置后 · ')+occupation(r.craft)}
}

export function peopleTrail(f:Frame,target:string,source?:string):Tale|undefined{
  const b=f.basin!,j=b.journey!,v=j.people
  if(!v)return
  const id=Number(target.split('/')[1])
  if(target.startsWith('request/')){
    const q=v.family?.requests.find(q=>q.person===id)
    return q&&requestTrail(f,q,source)
  }
  if(target.startsWith('rescueTalent/')){
    const p=v.specialists[id]
    return p&&rescueTrail(f,p)
  }
  const t=b.frontier!.towns[Math.floor(id/100)]
  if(!t)return
  const who=adults(t,v.specialists).find(r=>r.id===id)
  if(!who)return
  if(target.startsWith('collectFor/')){
    const q=nextRequest(who,bond(v.family,id).done,j.wealth!.riches.fields,t,f.heroes[0].kills,j.wealth!.stores[t.id],undefined,foreignResidence(b,t))
    if(q?.stage===0&&collectTarget(q)===target)return requestTrail(f,q,source,true)
    // An unaccepted offer can change as deliveries arrive. Don't switch the
    // player to a different item or turn the preview into a real request.
    const hint=meetingDelay(f,t)??say('Offer changed · Talk to ','需求已变 · 拜访 ')+who.name
    return {kind,target,title:who.name,place:t,radius:255,mark:townName(t),action:meetingDelay(f,t)?undefined:'residents',
      hint,story:hint,request:{person:who.id}}
  }
  const ask=v.family?.dating?.person===id&&v.family.dating.proposal
  const delay=meetingDelay(f,t)
  return {kind,target,title:who.name+' · '+title(who),place:t,radius:255,mark:townName(t),request:{person:id},action:delay?undefined:'residents',
    hint:delay??(ask?say('F · Reply to proposal','按 F 答复求婚'):say('F · Talk to ','按 F 拜访 ')+who.name),
    story:townName(t)+' · '+(ask?say('“Will you marry me?”','“你愿意和我结婚吗？”'):title(who))}
}
export function peopleRoutes(f:Frame,pinned?:string,source?:string):Tale[]{
  const j=f.basin!.journey!,v=j.people
  if(!v)return []
  const paths=(v.family?.requests??[]).map(q=>requestTrail(f,q,requestTarget(q.person)===pinned?source:undefined))
  if(pinned?.startsWith('collectFor/')){
    const preview=peopleTrail(f,pinned,source)
    if(preview)paths.push(preview)
  }
  const visiting=pinned?.startsWith('visitPerson/')?pinned:
    v.family?.dating?.proposal?visitTarget(v.family.dating.person):undefined
  const path=visiting&&peopleTrail(f,visiting)
  if(path)paths.push(path)
  const escort=v.specialists.find(p=>p.seat===v.seat&&p.town===undefined)
  for(const p of escort?[escort]:v.specialists){
    const trail=rescueTrail(f,p)
    if(trail)paths.push(trail)
  }
  return paths
}
