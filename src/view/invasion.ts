import { station } from '../game/conquest'
import { invading, type InvasionReport } from '../game/rivalCampaign'
import { dist2, type Frame } from '../game/model'
import { say } from '../i18n'
import { townName } from './frontierText'
import { icon } from './icons'
import { marshalPortrait } from './marshalArt'
import { marshalBrief, marshalName } from './marshalText'
import type { Tale } from './trails'

function status(a:InvasionReport,tick:number){
  const seconds=Math.ceil((a.ready-tick)/60)
  switch(a.stage){
    case 'muster':return say('Mustering','集结中')+(seconds>0?' · '+seconds+'s':'')
    case 'march':return say('On the march','行军中')
    case 'battle':return say('In battle','交战中')
    case 'repelled':return say('Repelled','已击退')
    case 'withdraw':return say('Withdrawing','撤退中')
    case 'captured':return say('Occupied','已占领')
  }
}

// A soldier who has arrived is already counted in the garrison. The order
// total alone can't tell us how many more defenders are actually coming.
export function defenseCounts(f:Frame,town:number){
  const v=f.basin!,at=v.frontier!.towns[town],busy=v.journey!.unavailable
  let defending=0,incoming=0,assigned=0
  f.armies[0].forEach((u,i)=>{
    if(!u.hp||u.recovering||busy?.includes(i))return
    const q=v.teams[0].squads[(u.group??0)-1]
    const sent=q&&q.mission!=='return'&&station(q,at)
    if(sent)assigned++
    if(dist2(u,at)<400**2)defending++
    else if(sent)incoming++
  })
  return {defending,incoming,assigned}
}

export function capture(f:Frame,a:InvasionReport){
  if(a.stage!=='battle')return 0
  const v=f.basin!,t=v.frontier!.towns[a.town]
  const flag=t.site>=0?v.sites[t.site]:v.wilderness?.[t.wild]
  if(!flag||('raising' in flag?flag.raising:flag.claim)!==1)return 0
  return flag.progress>0?Math.max(1,Math.floor(flag.progress*100)):0
}

// A single destination follows the invasion from the field HUD to the
// journal and the tactical map. A separate player pin still takes priority.
export function invasionGoal(f:Frame):Tale|undefined {
  const v=f.basin!,a=v.journey?.conquest?.invasion
  if(!a||!invading(a))return
  const place=v.frontier!.towns[a.town],mark=townName(place)
  const force=a.count+say(' rival troops',' 名敌军')
  const m=v.journey?.conquest?.rival?.marshal
  const order=m?.trial?say('2 Hold · 3 Charge','2 坚守 · 3 冲锋'):say('Tab → F · Defend','Tab → F · 驰援')
  const advice=m?marshalName()+' · '+marshalBrief(f,m,a).tip:
    say('Hold the square or the town will fall. The red banner shows the last scout report.',
      '守住广场，否则城镇将沦陷。红旗标示侦察兵上次报告的位置。')
  return {kind:'front',target:'defend/'+a.town+'/rival',mark,place,radius:145,
    title:say('Defend ','保卫')+mark,hint:force+' · '+order,
    story:force+' · '+status(a,f.tick)+'\n'+advice+'\n'+order}
}

export function invasionCard(f:Frame,a:InvasionReport){
  const town=townName(f.basin!.frontier!.towns[a.town])
  const active=invading(a),fallen=a.stage==='captured'
  const {defending,incoming,assigned}=defenseCounts(f,a.town)
  const progress=capture(f,a)
  const m=f.basin!.journey?.conquest?.rival?.marshal
  const journal=m?.trial&&!progress
  const title=progress?town+say(' is falling','即将沦陷'):
    a.stage==='battle'?town+say(' under attack','遭到攻击'):
    active?say('Defend ','保卫')+town:fallen?town+say(' fell','失守'):
    a.stage==='repelled'?town+say(' held','守住了'):say('Rival army retreats','敌军撤退')
  const phase=progress?say('Capturing ','占领进度 ')+progress+'%':status(a,f.tick)
  const command=progress?say('Get into the square!','快进入广场！'):
    journal?active?say('Tactics','战术'):say('Record','战报'):
    fallen?say('Reclaim','收复'):!active?say('Review','查看'):
    assigned?say('Orders','军令'):say('Defend','驰援')
  const keys=journal?'<kbd>P</kbd>':'<kbd>Tab</kbd>'+(active&&!assigned&&!progress?' → <kbd>F</kbd>':'')
  const line=active?`<b>${a.count}</b> ${say('rivals','敌军')} · <b>${defending}</b> ${say('defending','守军')}`+
    (incoming?` · <b>${incoming}</b> ${say('en route','增援在途')}`:''):
    fallen?say('Drive them out of the square','将敌军赶出广场'):a.stage==='repelled'?
      say(a.start+' attacked · '+a.count+' retreated',a.start+' 人来袭 · '+a.count+' 人撤退'):
      say('March on '+town+' called off','敌军停止进攻'+town)
  const brief=m&&marshalBrief(f,m,a)
  const crest=m?`<i class="war-crest marshal-crest">${marshalPortrait}</i>`:`<i class="war-crest">${icon(active?'solo':'hold')}</i>`
  const leader=brief?marshalName():say('Rival army','敌国大军')
  // The challenge is already on screen during the muster and march.
  // Free up the battlefield once the column reaches the square.
  const cue=brief&&!progress&&(a.stage!=='battle'||m?.broken)?
    `<span class="marshal-cue">${brief.quote}<small><b>${brief.label}</b> · ${brief.tip}</small></span>`:''
  const state=brief&&!progress?`<span class="marshal-phase">${phase}</span><span class="marshal-order">${say('Vaska','瓦斯卡')} · ${brief.label}</span>`:phase
  return crest+
    `<span class="invasion-head">${leader}<b>${state}</b></span>`+
    `<strong>${title}</strong><small class="invasion-counts">${line}</small>`+
    `<small class="war-status"><span>${keys}</span>${command}</small>`+cue+
    (progress?`<i class="capture-bar" style="width:${progress}%"></i>`:'')
}
