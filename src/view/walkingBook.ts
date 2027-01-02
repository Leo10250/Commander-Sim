import { TYPES } from '../game/content'
import { dist2, type Frame } from '../game/model'
import { armHP, chainHP } from '../game/walkingRealm'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { banner, walkingPortrait } from './walkingRealmArt'
import { citadelDuty, citadelTitle, song, tradition } from './citadelText'
import { localSeat, partnerSeat, playerColor } from './playerColors'

const partnerOrders=()=>say('Your partner freed the citadel and commands its crew. You can escort it and protect the families aboard.',
  '队友解放了巨城，负责指挥守军。你可以沿途护卫，保护城上的居民。')
const rivalOrders=()=>say('The rival player freed the citadel. Only they can board and command it.',
  '敌对玩家解放了巨城。只有对方可以登城并指挥守军。')

export function walkingTrail(f:Frame){
  const b=f.basin!,v=b.journey!.walking!
  const board=b.journey!.opening?'F':'4'
  const rival=v.partnerOwned && b.journey!.realms?.mode==='war'
  const title=citadelTitle(v,rival)
  if(!v.hp)return {title,mark:title,status:say('Fallen','已倒下'),hint:'',
    story:v.escorted?say(`The city fell. ${v.escorted} people found new homes along its road.`,`巨城已经倒下，沿途有 ${v.escorted} 人因它安家。`):
      say('Where the city stood, only its footprints remain.','巨城已倒，只留下深深的脚印。')}
  if(!v.ally)return {title,place:v,mark:title,radius:152,action:'citadel:board',
    story:say(`Break a shackle and press ${board} while it kneels. Or break both to free the city.`,
      `击碎脚镣，趁巨人跪地时按 ${board} 登城。也可以击碎两道脚镣解放巨城。`),
    hint:v.knee?board+say('  Board while it kneels','  趁巨人跪地登城'):say('Aim at the shackles','瞄准脚镣')}
  // The route is a rendezvous on foot, then follows the actual evacuees.
  if(rival)return {title,mark:title,story:rivalOrders(),hint:citadelDuty(v,board,true)}
  const near=v.aboard||dist2(v,f.heroes[0])<360**2
  if(v.families?.waiting){
    const q=v.families,t=b.frontier!.towns[q.from]
    return {title,mark:townName(t),place:t,radius:148,
      story:say(`${q.load} aboard. Hold the gate for ${q.waiting} more.`,`已有 ${q.load} 人登城。守住城门，等待剩余 ${q.waiting} 人。`),
      hint:say('Guard the ramp','保护登城的居民')}
  }
  const town=v.families&&b.frontier!.towns[v.families.to]
  if(v.partnerOwned)return {title,mark:title,place:v,radius:152,
    story:town?say(`Escort the citadel to ${townName(town)} with your partner.`,`与队友一起护送巨城前往${townName(town)}。`):partnerOrders(),
    hint:citadelDuty(v)}
  if(v.roaming){
    const near=dist2(v,f.heroes[0])<=152**2
    const recall=b.journey!.opening?(near?'F':'Tab'):'5'
    return {title,mark:title,place:v,radius:152,action:'citadel:recall',
      story:town?say(`The crew is ferrying ${v.families!.load} people to ${townName(town)}. Defend the road or let them finish the rescue.`,
        `守军正送 ${v.families!.load} 人前往${townName(town)}。可沿途护卫，也可以让守军自行完成救援。`):
        say('The crew searches for families and ferries them to safety.','守军正在寻找难民，护送他们前往安全城镇。'),
      hint:(town?say('Rescue → ','救援 → ')+townName(town):say('Rescue patrol','巡行救援'))+' · '+recall+say(' recall',' 召回')}
  }
  if(near&&town&&v.families){
    const n=v.families.load,name=townName(town)
    return {title,place:town,mark:name,target:'town'+town.id,radius:157,
      story:say(`Bring the ${n} passengers to ${name}. They’ll open a refuge there.`,
        `送 ${n} 名乘客到${name}。他们会在那里建立庇护所。`),
      hint:say('Bring the city to the gates','把巨城带到城门前')}
  }
  if(near&&v.trail&&dist2(v,v.trail)>78**2)return {title,mark:say('Evacuation','接应难民'),place:v.trail,radius:125,
    story:say('Bring the city alongside the refugees. They’ll climb aboard.','让巨城靠近难民，他们会自行登城。'),
    hint:v.aboard&&b.journey!.opening?say('Steer toward the wagon or F for a patrol','驶向马车或按 F 派出救援队'):say('Move close to take them aboard','靠近接应难民')}
  return {title,place:v,mark:title,radius:152,action:v.aboard?'citadel:leave':'citadel:board',
    story:town?say(`Meet the city on its way to ${townName(town)}.`,`与前往${townName(town)}的巨城会合。`):
      b.journey!.opening?say('Press F to board or send the city to rescue families. K opens its log.','按 F 登城或派它救援难民。在日志中按 K 查看城志。'):
      say('Board with 4 or send it to rescue families with 5. Open K here for its log.','按 4 登城，按 5 派它救援难民。在日志中按 K 查看城志。'),
    hint:b.journey!.opening ? (v.aboard || dist2(v,f.heroes[0])<=152**2 ? say('F  Citadel orders','F  巨城指令') :
      say('Rejoin the city','与巨城会合')) :
      v.aboard?say('4  Leave   5  Rescue patrol','4  下城   5  巡行救援'):
      near?say('4  Board   5  Rescue patrol','4  登城   5  巡行救援'):say('Rejoin the city','与巨城会合')}
}

function gauge(name:string,hp:number,max:number){
  const n=Math.max(0,Math.ceil(hp))
  return `<div class="walk-gauge" style="--hp:${n*100/max}%;--tone:${n<max*.35?'#ff977e':'#9be6bd'}">
    ${name}<b>${n}</b><i></i></div>`
}

export function walkingRecord(page:HTMLElement,f:Frame,index:number,tracked:boolean){
  const b=f.basin!,j=b.journey!,v=j.walking!,{refuges}=v,towns=b.frontier!.towns
  const live=v.crew.filter(p=>p.hp>0)
  const voyage=v.families
  const board=j.opening?'F':'4'
  const rival=v.partnerOwned && j.realms?.mode==='war'
  const controls=!v.hp?'':!v.ally?say(`Break a chain and press <kbd>${board}</kbd> by its feet before it rises. Save both arms for throwing boulders.`,
    `击碎一道脚镣，趁巨人跪地时在脚边按 <kbd>${board}</kbd> 登城。保住双臂，日后就能投掷巨石。`):
    rival?rivalOrders():v.partnerOwned?partnerOrders():
    `<kbd>${board}</kbd> ${say('Board / leave','登城或下城')}　${j.opening?'·':'<kbd>5</kbd>'} ${say('Rescue / recall','救援或召回')}<br>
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
      <strong>${citadelTitle(v,rival)}</strong>
      ${v.hp?`<small style="color:${v.partnerOwned?playerColor(partnerSeat(f)).ink:v.ally?playerColor(localSeat(f)).ink:'#ffac87'}">${citadelDuty(v,board,rival)}</small>`:''}
      ${gauge(say('City','城体'),v.hp,v.max)}
      ${v.arms.map((hp,i)=>gauge(i?say('Right arm','右臂'):say('Left arm','左臂'),hp,armHP)).join('')}
      ${v.ally||!v.hp?'':v.legs.map((hp,i)=>gauge(i?say('Right chain','右脚镣'):say('Left chain','左脚镣'),hp,chainHP)).join('')}
    </div></div>
    <div class="roll walk-log">
      ${v.hp&&!rival?`<button id="walk-track"><kbd>${index+1}</kbd> ${tracked?say('Untrack','取消追踪'):say('Track','追踪')}</button>`:''}
      ${controls?`<div class="cry">${controls}</div>`:''}
      ${v.hp&&v.ally?`<p><b>${banner(v.culture)} · ${v.partnerOwned?'':'R '}${song(v.culture)}</b>　${tradition(v.culture,!!j.opening)}</p>`:''}
      ${v.hp?`<h4>${say('Crew','守军')} · ${live.length} / 7</h4>
        <div class="walk-crew">${v.crew.map(p=>gauge(t(p.kind),p.hp,TYPES[p.kind].hp)).join('')}</div>
        ${v.ally&&!rival?`<p>${say('Allied towns supply new crew. They can change the rooftops and horn power. The crest shows who controls the citadel.','友方城镇可补充守军。新守军会改变屋顶和号角能力。纹章颜色表示巨城归属。')}</p>`:''}`:''}
      <h4>${say('Refuges','庇护所')} · ${v.escorted} ${say('rescued','人获救')}</h4>
      ${voyage?`<p>${voyage.load} ${say('aboard','人登城')} · ${townName(towns[voyage.from])} → ${townName(towns[voyage.to])}</p>`:''}
      ${voyage?.waiting?`<p>${say(`Hold the gate for ${voyage.waiting} more people.`,`守住城门，还有 ${voyage.waiting} 人在等候。`)}</p>`:''}
      ${log}
      <p>${refuges.length?say('When the town is safe, the families heal the captain who freed the citadel and repair the giant.','待城镇安全后，获救的居民会为解放巨城的统帅疗伤、修复巨人。'):
        !v.hp?say('The refuge road ends here.','救援之路止于此。'):say('Families board near refugee wagons or allied towns under siege and build a refuge at their destination.','靠近难民车队或被围困的己方城镇时，居民会登城，在目的地建立庇护所。')}</p>
    </div>`
  page.querySelector('.walk-print')!.append(walkingPortrait(f.tick,v,!v.ally))
}
