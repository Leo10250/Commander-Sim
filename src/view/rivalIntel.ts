import { captureNeeded, SITE_RADIUS } from '../game/map'
import { raidSites } from '../game/captainRaid'
import { onRoad } from '../game/ironConvoy'
import { dist2, type Frame } from '../game/model'
import type { RivalSource, RivalView } from '../game/rivalEconomy'
import { CLAIM_RADIUS } from '../game/wilderness'
import { say } from '../i18n'
import { convoyCard, convoyId, convoyResult, convoyTime, convoyTrail } from './convoyIntel'
import { townName } from './frontierText'
import { duration } from './memoryText'
import { marshalETA, marshalName, regroup } from './marshalText'
import { bendName } from './raidOrders'
import { canRetryDownstream, guardPlan } from './rivalryText'
import { siegeCard } from './siegeReports'
import { occupationView } from './occupationText'
import type { Tale } from './trails'

export function sourceGoods(s:RivalSource,byRoad=false){
  if(!s.held)return say('Cut off','已切断')
  if(!s.secure)return s.alert==='depleted'?say('Too few people','人口不足'):
    s.alert==='settling'?say('Consolidating','立足未稳'):say('Unsafe','受袭停供')
  const iron=byRoad?s.iron+say(' iron per wagon',' 铁 / 车'):'+'+s.iron+say(' iron',' 铁')
  return [s.food?'+'+s.food+say(' provisions',' 粮草'):'',s.iron?iron:''].filter(Boolean).join(' · ')
}

export const draftTime=(r:RivalView,tick:number)=>duration((r.next-tick)/60)
export const rivalId=(s:RivalSource)=>'rival/'+s.town

// A field company can turn an attack into a defense at the same flag.
export function rivalTrail(f:Frame,target?:string):Tale|undefined {
  if(!target?.startsWith('rival/'))return
  const b=f.basin!,r=b.journey!.conquest?.rival
  const o=r?.siege?.occupation
  if(o&&target==='rival/'+o.town&&(!o.ended||f.tick-o.ended<12*60)){
    const place=b.frontier!.towns[o.town],view=occupationView(f,o)
    return {kind:'rival',target,place,mark:townName(place),radius:SITE_RADIUS,
      title:view.action,hint:view.detail,story:view.news}
  }
  const wagon=r?.convoys?.find(c=>c.known&&onRoad(c)&&convoyId(c)===target)
  if(wagon)return convoyTrail(f,wagon)
  const s=r?.sources.find(q=>q.known&&q.held&&rivalId(q)===target)
  if(!s)return
  const place=b.frontier!.towns[s.town],mark=townName(place)
  const flag=place.site>=0?b.sites[place.site]:b.wilderness?.[place.wild]
  const progress=flag&&('raising' in flag?flag.raising:flag.claim)===0?Math.floor(flag.progress*100):0
  const ground=b.teams[0].ground
  const need=ground?captureNeeded(ground):0
  const inside=flag&&'raising' in flag?flag.inside?.[0]??0:0
  const near=dist2(f.heroes[0],place)<350**2
  const hint=progress?say('Hold the flag','守住旗帜')+' · '+progress+'%':
    place.site<0?say('Clear the guards · Hold the flag','击退守军 · 守住旗帜'):
    need?say(`Ground troops at flag · ${near?inside+'/':''}${need} for 6s`,`旗旁地面兵 · ${near?inside+'/':''}${need} 人守 6 秒`):
    say('Stand at the flag for 6s','在旗旁坚守 6 秒')
  return {kind:'rival',target,place,mark,radius:place.site<0?CLAIM_RADIUS:SITE_RADIUS,
    title:say('Seize ','夺取')+mark,hint,story:sourceGoods(s,!!r?.convoys)+' · '+hint}
}

function rematchCard(f:Frame,r:RivalView){
  const state=r.initiative!,history=state.rivalries
  const c=r.convoys?.find(q=>q.known&&onRoad(q))??r.convoys?.find(q=>q.known)
  const last=history?.at(-1)
  if(!last||!c)return
  const raid=r.raid
  const card=(head:string,title:string,detail:string,status:string)=>
    `<span class="rival-head">${head}<kbd>P</kbd></span><strong>${title}</strong>
      <small>${detail}</small><small class="war-status">${status}</small>`
  const review=say('P → Rival · Battle record','P → 敌情 · 交战记录')
  if(!onRoad(c))return card(last.unseen?say('Iron convoy','铁料车队'):last.name+' / '+last.raider,
    c.state==='captured'?say('Wagon seized','成功截获'):c.state==='delivered'?say('Wagon delivered','铁料送达'):say('Cargo lost','铁料遗失'),
    convoyResult(f,c),review)
  if(raid?.wagon===c.id){
    const site=raid.bend?bendName(raid.bend):say('Iron convoy','铁料车队')
    const scout=state.active.find(a=>a.side===1&&a.wagon===c.id&&a.lesson&&a.seen!==undefined)
    const phase=raid.phase==='battle'?say('In battle','交战中'):raid.phase==='ambush'?say('Waiting','设伏中'):say('En route','行军中')
    const intel=scout?.lesson&&!scout.missing&&f.tick-scout.seen!<60?
      scout.name+' · '+guardPlan(scout.lesson):say('M · Watch the road','M · 查看商道')
    const gate=f.basin!.frontier!.towns.find(t=>t.site===1)
    const tip=gate&&gate.owner===1?(f.heroes[0].x>gate.x+280?say('A · Ride west to Bramble','A · 向西进军荆棘村'):
      say('3 · Charge Bramble','3 · 冲锋攻打荆棘村')):review
    return card(raid.name+' · '+raid.left+'/'+raid.sent,site+' · '+phase,intel,tip)
  }
  if(last.wagon===c.id)return card(last.name+' / '+last.raider,
    last.result==='fell'?say(last.name+' fell',last.name+' 战死'):say('Raid repelled','伏击未果'),convoyTime(c),
    last.result==='repelled'&&canRetryDownstream(r,c)?say('P → Rival · Try downstream','P → 敌情 · 下游再战'):review)
  const plan=raidSites(r,c)
  if(!plan||!r.raider)return
  return card(say('Know Your Enemy','知己知彼'),plan.downstream?say('Choose an ambush','选择伏击点'):say('Plan the next raid','筹划下次伏击'),
    last.prior?say(last.name+' lost two wagons here',last.name+' 在此丢过两辆铁料车'):
      plan.lesson==='escort'?say('Expect a closer escort','当心队长随车护送'):say('Watch the old bend','提防旧弯道守军'),
    say('P → Rival · Order '+last.raider,'P → 敌情 · 向 '+last.raider+' 下令'))
}

export function rivalCard(f:Frame,r:RivalView,path:Tale){
  const tracked=path.kind==='rival'
  const operation=r.siege&&siegeCard(f,r.siege,path.target)
  if(operation)return operation
  if(r.initiative?.rematchTrial&&(!tracked||path.target?.startsWith('rival/convoy/'))){
    const card=rematchCard(f,r)
    if(card)return card
  }
  if(r.marshal?.trial&&!tracked){
    const m=r.marshal,eta=marshalETA(m,f.tick)
    const home=m.home===undefined?'':townName(f.basin!.frontier!.towns[m.home])
    const title=eta||(m.bouts?say('The battle is over','战斗结束'):say('Defend ','保卫')+home)
    const tip=eta?regroup():m.bouts?
      say('Review what she learned','回顾她记住的战术'):say('2 Hold or 3 Charge','2 坚守或 3 冲锋')
    return `<span class="rival-head">${marshalName()}<kbd>P</kbd></span><strong>${title}</strong>
      <small>${tip}</small><small class="war-status">${say('P → Rival · Battle record','P → 敌情 · 交战记录')}</small>`
  }
  if(r.stagedRaid&&r.raider&&!tracked){
    const a=r.raider,c=r.convoys?.find(onRoad)
    return '<span class="rival-head">'+say('Captains at War','队长出征')+'<kbd>P</kbd></span><strong>'+
      say(a.name+' awaits orders',a.name+' 等待军令')+'</strong><small>'+
      say(a.available+' troops · '+(c?.guards??0)+' enemy guards',a.available+' 士兵 · '+(c?.guards??0)+' 敌方护卫')+
      '</small><small class="war-status">'+say('P → 1 · Raid the iron route','P → 1 · 持续伏击铁料车队')+'</small>'
  }
  if(r.convoys){
    const known=r.convoys.filter(c=>c.known)
    // Let the checkpoint show what the last raid changed at the draft,
    // even if the next load has already left the forge.
    const result=known.find(c=>!onRoad(c)&&f.tick-c.due<10*60)
    const cart=tracked?known.find(c=>convoyId(c)===path.target):
      r.raidTrial?result??known.find(onRoad):undefined
    if(cart)return convoyCard(f,r,cart)
  }
  const forge=r.sources.find(s=>s.known&&s.secure&&s.iron>0)??
    r.sources.find(s=>s.known&&s.held&&s.iron>0)
  const town=forge&&townName(f.basin!.frontier!.towns[forge.town])
  const draft=r.planned?say(`+${r.planned} in ${draftTime(r,f.tick)}`,`${draftTime(r,f.tick)}后征兵 +${r.planned}`):
    r.army>=r.capacity?say('At capacity','兵力已满'):say('Draft halted','暂停征兵')
  const title=tracked?path.title:say(`${r.army} troops · ${draft}`,`${r.army} 人 · ${draft}`)
  const detail=tracked?path.hint:town&&forge?.secure?say(`${town} supplies their iron`,`${town}为敌军供铁`):
    r.convoys?.some(c=>c.known&&onRoad(c))?say('Iron convoy on the road','铁料车队仍在路上'):
    r.iron?say('Using stored iron','正消耗库存铁料'):town?town+' · '+sourceGoods(forge!):
    say('Iron cut off · No new knights','铁料中断 · 无法征募骑士')
  const badge=tracked?draft:say('The Rival Kingdom','敌对王国')
  if(r.captainTrial&&tracked&&path.place&&f.basin?.frontier?.towns.some(t=>t.site===1&&path.target==='rival/'+t.id)){
    const approach=f.heroes[0].x>path.place.x+280&&Math.abs(f.heroes[0].y-path.place.y)<260
    const note=approach?say('Ride west (A) · Break the gate','按 A 向西 · 攻破城门'):path.hint
    const watch=r.raid?r.raid.name+' · '+r.raid.left+'/'+r.raid.sent+say(' on the road · M',' 人伏击中 · M'):badge
    return '<span class="rival-head">'+say('Main army','主力部队')+'<kbd>P</kbd></span><strong>'+title+
      '</strong><small>'+note+'</small><small class="war-status">'+watch+'</small>'
  }
  return '<span class="rival-head">'+badge+'<kbd>P</kbd></span><strong>'+title+'</strong><small>'+detail+
    '</small><small class="war-status">'+say('Scout report','侦察报告')+' › '+r.heavy+say(r.heavy===1?' knight next':' knights next',' 名骑士待征')+'</small>'
}
