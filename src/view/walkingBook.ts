import { TYPES } from '../game/content'
import { dist2, type Frame } from '../game/model'
import { armHP, chainHP, type WalkingView } from '../game/walkingRealm'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { banner, song, walkingPortrait } from './walkingRealmArt'

export function walkingTrail(f:Frame){
  const b=f.basin!,v=b.journey!.walking!
  const title=say('The Walking Kingdom','行走的王国')
  if(!v.hp)return {title,mark:title,status:say('Fallen','已倒下'),hint:'',
    story:v.escorted?say(`The city fell. ${v.escorted} people found new homes along its road.`,`巨城已经倒下，沿途有 ${v.escorted} 人因它安家。`):
      say('Where the city stood, only its footprints remain.','巨城已倒，只留下深深的脚印。')}
  if(!v.ally)return {title,place:v,mark:say('Chained citadel','锁链巨城'),radius:152,
    story:say('Break a shackle and press 4 while it kneels. Or break both to free the city.',
      '击碎脚镣，趁巨人跪地时按 4 登城。也可以击碎两道脚镣解放巨城。'),
    hint:v.knee?say('4  Board while it kneels','4  趁巨人跪地登城'):say('Aim at the shackles','瞄准脚镣')}
  // The route is a rendezvous on foot, then follows the actual evacuees.
  const near=v.aboard||dist2(v,f.heroes[0])<360**2
  if(v.families?.waiting){
    const q=v.families,t=b.frontier!.towns[q.from]
    return {title,mark:townName(t),place:t,radius:148,
      story:say(`${q.load} aboard. Hold the gate for ${q.waiting} more.`,`已有 ${q.load} 人登城。守住城门，等待剩余 ${q.waiting} 人。`),
      hint:say('Guard the ramp','保护登城的居民')}
  }
  const town=v.families&&b.frontier!.towns[v.families.to]
  if(near&&town&&v.families){
    const n=v.families.load,name=townName(town)
    return {title,place:town,mark:name,target:'town'+town.id,radius:157,
      story:say(`Bring the ${n} passengers to ${name}. They’ll open a refuge there.`,
        `送 ${n} 名乘客到${name}。他们会在那里建立庇护所。`),
      hint:say('Bring the city to the gates','把巨城带到城门前')}
  }
  if(near&&v.trail&&dist2(v,v.trail)>78**2)return {title,mark:say('Evacuation','接应难民'),place:v.trail,radius:125,
    story:say('Bring the city alongside the refugees. They’ll climb aboard.','让巨城靠近难民，他们会自行登城。'),
    hint:say('Move close to take them aboard','靠近接应难民')}
  return {title,place:v,mark:banner(v.culture),radius:152,
    story:town?say(`Meet the city on its way to ${townName(town)}.`,`与前往${townName(town)}的巨城会合。`):
      say('Board with 4 or send it to rescue families with 5. Open K here for its log.','按 4 登城，按 5 派它救援难民。在日志中按 K 查看城志。'),
    hint:v.aboard?say('4  Leave   5  Rescue patrol','4  下城   5  巡行救援'):
      near?(v.roaming?say('4  Board   5  Recall','4  登城   5  召回'):say('4  Board   5  Rescue patrol','4  登城   5  巡行救援')):
        v.roaming?say('5  Recall from anywhere','5  远程召回'):say('Rejoin the city','与巨城会合')}
}

function tradition(c:WalkingView['culture']){
  return {
    stone:say('Each crew member drops a boulder on the enemy.','每名守军向敌人投下一块巨石。'),
    orchard:say('Heal the crew and shelter allies under the boughs.','治疗守军，庇护树荫下的友军。'),
    forge:say('Repair the city and rebuild both arms in battle.','在战场上修复城体，重铸双臂。'),
    raider:say('Launch nearby soldiers into a fan of falling rocks.','将身边的士兵投向前方，与扇形石雨一起落地。'),
    machine:say('Lock onto nearby enemies for a triple volley.','锁定附近敌人，连续齐射三轮。'),
    orc:say('Send three quakes rolling forward.','朝前方连续掀起三道地震。'),
    dragon:say('Scorch a widening path ahead with dragonfire.','向前喷吐龙焰，烧出一条渐宽的火路。'),
    spirit:say('Raise a warband from the graves around you.','从身边的坟墓中唤起一支战团。')
  }[c]
}

function gauge(name:string,hp:number,max:number){
  const n=Math.max(0,Math.ceil(hp))
  return `<div class="walk-gauge" style="--hp:${n*100/max}%;--tone:${n<max*.35?'#ff977e':'#9be6bd'}">
    ${name}<b>${n}</b><i></i></div>`
}

export function walkingRecord(page:HTMLElement,f:Frame,index:number,tracked:boolean){
  const b=f.basin!,j=b.journey!,v=j.walking!,{refuges}=v,towns=b.frontier!.towns
  const state=!v.hp?say('Fallen','已倒下'):!v.ally?say('Chained','被囚禁'):v.aboard?say('At the helm','正在掌舵'):
    v.roaming?say('Rescue patrol','巡行救援'):v.squad?say('Company ','第 ')+v.squad+say('',' 队'):say('Following','跟随中')
  const live=v.crew.filter(p=>p.hp>0)
  const voyage=v.families
  const controls=!v.hp?'':!v.ally?say('Break a chain and press <kbd>4</kbd> by its feet before it rises. Save both arms for throwing boulders.',
    '击碎一道脚镣，趁巨人跪地时在脚边按 <kbd>4</kbd> 登城。保住双臂，日后就能投掷巨石。'):
    `<kbd>4</kbd> ${say('Board / leave','登城或下城')}　<kbd>5</kbd> ${say('Rescue / recall','救援或召回')}<br>
      <kbd>WASD</kbd> ${say('Steer','掌舵')}　<kbd>J</kbd> ${v.arms.some(Boolean)?say('Boulder','投石'):say('Quake','震地')}　<kbd>Q</kbd> ${say('Stomp','践踏')}
      ${v.arms.some(Boolean)?say('<br><kbd>K</kbd> Fling a nearby foe. In the woods, swing a tree if no one is in reach.','<br><kbd>K</kbd> 抓起近处的敌人投出。林中无人可抓时，拔树横扫。'):''}`
  const log=refuges.map(p=>{
    const dest=towns[p.town]
    const closed=dest.danger||dest.orcs||dest.owner===1||j.afterlife?.bells.some(q=>q.town===p.town&&q.state==='black')
    return `<div class="walk-stop">
      <b>${townName(dest)}</b>　${p.people} ${say('settled','人安家')}
      <small>${say('Founded by families from ','最早来自')}${townName(towns[p.from])} · ${closed?say('In danger','危急'):
        say(`Gave aid ${p.helped} times`,`已援助 ${p.helped} 次`)}</small></div>`
  }).join('')
  page.innerHTML=`<div class="walk-keep">
    <div class="walk-print"></div>
    <div class="walk-condition">
      <small>${state}${v.captain?' · '+v.captain:''}</small>
      <strong>${banner(v.culture)}</strong>
      ${gauge(say('City','城体'),v.hp,v.max)}
      ${v.arms.map((hp,i)=>gauge(i?say('Right arm','右臂'):say('Left arm','左臂'),hp,armHP)).join('')}
      ${v.ally||!v.hp?'':v.legs.map((hp,i)=>gauge(i?say('Right chain','右脚镣'):say('Left chain','左脚镣'),hp,chainHP)).join('')}
    </div></div>
    <div class="roll walk-log">
      ${v.hp?`<button id="walk-track"><kbd>${index+1}</kbd> ${tracked?say('Untrack','取消追踪'):say('Track','追踪')}</button>`:''}
      ${controls?`<div class="cry">${controls}</div>`:''}
      ${v.hp&&v.ally?`<p><b>R · ${song(v.culture)}</b>　${tradition(v.culture)}</p>`:''}
      ${v.hp?`<h4>${say('Crew','守军')} · ${live.length} / 7</h4>
        <div class="walk-crew">${v.crew.map(p=>gauge(t(p.kind),p.hp,TYPES[p.kind].hp)).join('')}</div>
        ${v.ally?`<p>${say('Dock at an allied town to adopt its customs and recruit locals.','停靠友方城镇，融入当地文化并招募守军。')}</p>`:''}`:''}
      <h4>${say('Refuges','庇护所')} · ${v.escorted} ${say('rescued','人获救')}</h4>
      ${voyage?`<p>${voyage.load} ${say('aboard','人登城')} · ${townName(towns[voyage.from])} → ${townName(towns[voyage.to])}</p>`:''}
      ${voyage?.waiting?`<p>${say(`Hold the gate for ${voyage.waiting} more people.`,`守住城门，还有 ${voyage.waiting} 人在等候。`)}</p>`:''}
      ${log}
      <p>${refuges.length?say('Return when the town is safe. The families heal you and repair the giant.','待城镇安全后再来，获救的居民会为你疗伤、修复巨人。'):
        !v.hp?say('The refuge road ends here.','救援之路止于此。'):say('Stop by a refugee wagon or an allied town under siege. Families climb aboard and build a refuge at their destination.','停靠难民车队或被围困的己方城镇，居民会登城，在目的地建立庇护所。')}</p>
    </div>`
  page.querySelector('.walk-print')!.append(walkingPortrait(f.tick,v,!v.ally))
}
