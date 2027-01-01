import { onRoad } from '../game/ironConvoy'
import { enemyFiles } from './enemyBook'
import type { Frame } from '../game/model'
import { MANEUVER_SECONDS, OBSERVE_SECONDS, type Marshal } from '../game/marshal'
import type { RivalSource, RivalView } from '../game/rivalEconomy'
import { rematch, type Encounter } from '../game/rivalry'
import { rival } from '../game/rivals'
import { say, t } from '../i18n'
import { canvas, oval, random, rect, stamp } from './art'
import { miniFigure, sprite } from './basinArt'
import { convoyPin } from './convoyArt'
import { cargo, convoyResult, convoyRoad, convoyTime, convoyTrail, escorts, knights, otherHolder, raidForecast, raidInstructions } from './convoyIntel'
import { townName } from './frontierText'
import { invasionGoal } from './invasion'
import { marshalPortrait } from './marshalArt'
import { charging, marshalBrief, marshalName, marshalOutcome, marshalPlan, marshalRecord } from './marshalText'
import { duration } from './memoryText'
import { raidAssignment, raidOffer } from './raidOrders'
import { siegeOrders } from './siegeOrders'
import { draftTime, rivalId, rivalTrail, sourceGoods } from './rivalIntel'
import { encounterResult, officerBrief, recordedPlan } from './rivalryText'
import { distance, road, type Tale } from './trails'

// A live report can stay open for minutes. The illustration only changes
// when the front rank trades heavy plate for shields.
const musterArt=new Map<number,string>()
function muster(r:RivalView){
  const heavy=Math.min(3,r.heavy),cached=musterArt.get(heavy)
  if(cached)return cached
  const g=canvas(132,63),rand=random(91)
  const sky=g.createLinearGradient(0,0,0,44)
  sky.addColorStop(0,'#37294f')
  sky.addColorStop(.6,'#ea6457')
  sky.addColorStop(1,'#ffcf79')
  g.fillStyle=sky
  g.fillRect(0,0,132,63)
  oval(g,'#ffbc6480',39,25,19,19)
  oval(g,'#fff097',39,25,14,14)
  for(let i=0;i<18;i++)rect(g,'#ffd6a38c',rand()*132,rand()*31,i%3?1:14,1)
  for(let x=0;x<132;x++){
    rect(g,'#8a4059',x,29+Math.sin(x*.13)*5+rand()*3,1,35)
    rect(g,'#392140',x,41+Math.sin(x*.05)*6+rand()*3,1,32)
  }
  for(const [x,y] of [[95,21],[111,14],[125,23]]){
    rect(g,'#392140',x-6,y,13,38)
    for(let i=-7;i<8;i+=4)rect(g,'#392140',x+i,y-3,3,5)
    rect(g,'#ffb269',x-2,y+4,2,5)
  }
  for(let i=0;i<18;i++){
    const y=30+rand()*17,x=i*8
    rect(g,'#1d1633',x,y,1,33)
    rect(g,'#ffe18e',x,y,1,3)
    oval(g,'#211731',x,46+rand()*3,5,6)
  }
  rect(g,'#12162b',0,49,132,14)
  for(const x of [14,81]){
    rect(g,'#17142b',x-1,5,3,54)
    rect(g,'#ffc858',x,4,1,40)
    stamp(g,['ggggggggggggggg','rrrrrrrrrrrrrr.','rddrrrrrrrrrr..','rddryyryyryyr..','rddryyyyyyyr...',
      'rdddryyyyyr....','rddddryyyrr....','rddddddrrrrr...','ddddddddddddd..','ddddd...ddddd..','dd..........dd.'],
    x+1,7,{g:'#ffc55e',r:'#e92934',y:'#ffef9d',d:'#931d3d'})
  }
  for(const [i,x] of [8,122,98,29,61].entries()){
    g.save()
    const k=i===4?1.45:1
    g.translate(x,i===4?62:56)
    g.scale(-k,k)
    sprite(g,i<2?'pike':4-i<r.heavy?'knight':'shield',1,'idle',false,false,1)
    g.restore()
  }
  const art=g.canvas.toDataURL()
  musterArt.set(heavy,art)
  return art
}

const recruits=(n:number)=>n+(n===1?' recruit':' recruits')

function effect(r:RivalView,s:RivalSource){
  if(!s.held)return say('The rival lost this supply line.','敌军已失去此处补给。')
  if(!s.secure)return say('Seize it before shipments resume.','趁停供时夺取此地。')
  if(!s.without)return ''
  const {planned,heavy}=s.without
  if(r.planned===planned&&r.heavy===heavy)
    return say('If taken · Same draft, fewer supplies','夺取后 · 下轮征兵不变，补给减少')
  if(!planned)return say('If taken · Next draft stops','夺取后 · 下轮停止征兵')
  return say(`If taken · ${recruits(planned)}, ${knights(heavy)}`,`夺取后 · 下轮征兵 ${planned} 人，其中骑士 ${heavy} 人`)
}

function meter(label:string,value:number,cap:number,color:string){
  const pct=Math.min(100,100*value/Math.max(1,cap))
  return `<div style="--ink:${color};--fill:${pct}%"><span>${label}</span><b>${value}</b> / ${cap}<i></i></div>`
}

function officerLog(f:Frame,history:Encounter[]){
  const entries=history.slice().reverse().map(e=>{
    const name=townName(f.basin!.frontier!.towns[e.town])
    // Only the checkpoint has a prologue. Later entries report actual
    // encounters, including raids where Noll never saw the watch.
    const first=e.prior==='first'
    const at=e.prior?(first?say('First raid','首次伏击'):say('Second raid','第二次伏击')):duration(e.at/60)
    const line=e.prior?(first?
      say('“We had the iron before Rurik got there.”','“Rurik 赶到时，铁料早已到手了。”'):
      say('“We took the iron again. This time he saw my banner.”','“铁料又到手了。这回他看清了我的旗号。”')):encounterResult(e)
    return `<div data-result="${e.result}">
      <small>${at} · ${name} · ${recordedPlan(e)}</small>
      <span>${e.prior?e.raider:e.name} · <b>${line}</b></span>
    </div>`
  }).join('')
  return `<details class="officer-log" data-entry="encounters"><summary aria-keyshortcuts="D">${say('Past encounters','交锋记录')} · ${history.length}<kbd>D</kbd></summary>${entries}</details>`
}

function shipments(f:Frame,r:RivalView,pin:string|undefined,routes:Tale[]){
  const known=r.convoys?.filter(c=>c.known)??[]
  const historyLog=r.initiative?.rivalries
  if(!known.length&&!r.raid&&!r.raidHistory&&!historyLog?.length)return ''
  const active=known.filter(onRoad)
  // Lead with the recognizable officer's wagon. Keep the first selectable
  // map route and the first set of keyboard orders on that same shipment.
  const focus=active.find(c=>c.id===r.raid?.wagon)??active.find(c=>rematch(r,c))
  if(focus&&active[0]!==focus)active.unshift(...active.splice(active.indexOf(focus),1))
  const file=officerBrief(f,r,focus??known.find(c=>c.id===historyLog?.at(-1)?.wagon))
  const dossier=file?`<div class="officer-file">
    <div>${miniFigure(file.last.role,1,false,1)}<div>
      <strong>${say('Captain ','队长 ')+file.last.name} · ${file.town}</strong>
      <small>${file.why}</small>
    </div></div>
    <div class="officer-read" data-seen="${file.seen}">
      <div><b>${file.label}</b> · ${file.move}</div>
      ${file.tip?'<span>'+file.tip+'</span>':''}
    </div>
  </div>`:''
  const b=f.basin!
  const moving=active.map(c=>{
    const path=convoyTrail(f,c),selected=path.target===pin
    const d=distance(road(f.heroes[0],c,b.freeze,b.journey?.walking?.breaches))
    const button=selected?say('Untrack','取消追踪'):say('Track','追踪')+' › '+d
    const art=canvas(32,28)
    convoyPin(art,c,()=>({x:16,y:14}))
    const offer=r.siege?.active?'':raidOffer(r,c,'journal',f)
    const track=`<button class="rival-convoy" data-rival-track="${routes.push(path)-1}" aria-pressed="${selected}">
      <img alt="" src="${art.canvas.toDataURL()}"><span><strong>${path.title}</strong>
        <small>${cargo(c)} · ${escorts(c)} · ${f.tick<c.depart?say('Gathering escort','护卫集结中'):convoyTime(c)}</small>
        <small>${raidForecast(r,c)}</small></span><b>${button}</b>
    </button>`
    return offer?`<div class="raid-load">${track}<div class="raid-orders">${offer}</div></div>`:track
  }).join('')
  const resolved=known.filter(c=>!onRoad(c)).map(c=>
    `<div class="rival-result" data-state="${c.state}"><strong>${convoyRoad(f,c)}</strong>
      <small>${c.raider&&!otherHolder(f,c)?c.raider.name+(c.raider.assisted?say(' with help',' 获援'):'')+' · ':''}${convoyResult(f,c)}</small></div>`
  ).join('')
  const assignment=r.raid?`<div class="raid-orders">${raidAssignment(f,r.raid,'journal')}</div>`:''
  const h=r.raidHistory
  const history=h?[h.name,say(`${h.victories} independent ${h.victories===1?'victory':'victories'}`,`独立获胜 ${h.victories} 次`),
    h.assists?(f.partner&&!f.basin?.journey?.realms?say(`${h.assists} with a ruler`,`与君主联手 ${h.assists} 次`):say(`${h.assists} with you`,`与你联手 ${h.assists} 次`)):'',
    say(`${h.iron} iron seized · ${h.losses} fallen`,`截获 ${h.iron} 铁 · 阵亡 ${h.losses} 人`),
    h.denied?say(`${h.denied} fewer enemy ${h.denied===1?'knight':'knights'}`,`敌军少征 ${h.denied} 名骑士`):''
  ].filter(Boolean).join(' · '):''
  const need=moving&&!r.raid&&!r.raider&&!r.trial?say('A living standard bearer can lead raids for you.','在世的旗手可以替你率队伏击。'):''
  return `${dossier||'<div class="rival-suppliers"><b>'+say('Iron convoys','铁料车队')+'</b></div>'}
    <div class="rival-routes">${assignment}${moving}${resolved}</div>
    ${historyLog?.length?officerLog(f,historyLog):''}
    ${history?'<p class="raid-history">'+history+'</p>':''}
    ${need?'<p>'+need+'</p>':''}
    ${moving?'<p>'+raidInstructions()+'</p>':''}`
}

function commander(f:Frame,m:Marshal,pin:string|undefined,routes:Tale[]){
  const b=f.basin!,a=b.journey!.conquest!.invasion
  const brief=marshalBrief(f,m,a),defense=invasionGoal(f)
  const name=marshalName(),selected=defense?.target===pin
  const subtitle=defense?say(`Attack ${m.bouts} · ${defense.mark}`,`第 ${m.bouts} 次进攻 · ${defense.mark}`):
    m.rematch?brief.label:say('Rival commander','敌军统帅')
  const order=defense?`<button class="marshal-route" data-rival-track="${routes.push(defense)-1}" aria-pressed="${selected}">
    <strong>${defense.title} · ${a!.count}${say(' rivals',' 名敌军')}</strong>
    <b>${selected?say('Untrack','取消追踪'):say('Track','追踪')}</b></button>`:''
  const report=m.history.slice().reverse().map(h=>
    `<div class="marshal-memory" data-result="${h.result}">
      <div><b>${townName(b.frontier!.towns[h.town])} · ${marshalPlan(h.plan)}</b><span>${marshalOutcome(h)}</span></div>
      <small>${marshalRecord(h)}</small>
    </div>`).join('')
  const advice=m.broken||m.deployed===false?'':m.plan==='advance'?
    say(`She studies your first ${OBSERVE_SECONDS} seconds of attacks. Try 1 Follow and let your archers lead.`,
      `她会观察交战头 ${OBSERVE_SECONDS} 秒的攻击。也可以按 1 跟随，让弓手主攻。`):
    say(`Her opening maneuver lasts ${MANEUVER_SECONDS} seconds. Reach the raven banner to break it early.`,
      `开战后她会变阵 ${MANEUVER_SECONDS} 秒。靠近渡鸦旗可提前破阵。`)
  const tip=defense?`<div class="marshal-tip"><b>${brief.label}</b> · ${brief.tip}
    ${advice?'<small>'+advice+'</small>':''}</div>`:
    m.rematch&&charging(f)?'<div class="marshal-tip">'+brief.tip+'</div>':''
  return `<div class="marshal-page">
    <div class="marshal-profile">${marshalPortrait}<div><small>${subtitle}</small>
      <strong>${name}</strong>${brief.quote?'<span>'+brief.quote+'</span>':''}</div></div>
    ${tip}${order}
    ${report?'<div class="marshal-caption">'+say('What she remembers','她记住的战斗')+'</div>'+report:''}
  </div>`
}

export function rivalBook(f:Frame,pin?:string,preferred?:number){
  const b=f.basin!,r=b.journey!.conquest!.rival!
  const dynasty=rival(b.worldSeed??0)
  const routes:Tale[]=[]
  const profile=r.marshal?commander(f,r.marshal,pin,routes):''
  const siege=siegeOrders(f,'journal',preferred)
  const convoys=r.siege?.trial?'':shipments(f,r,pin,routes)
  const sources=r.sources.filter(s=>s.known)
  const rows=sources.sort((a,b)=>Number(b.held)-Number(a.held)||b.iron-a.iron||b.food-a.food).map(s=>{
    const target=rivalId(s),path=rivalTrail(f,target)
    const name=townName(b.frontier!.towns[s.town])
    const selected=target===pin
    const status=path?.place?distance(road(f.heroes[0],path.place,b.freeze,b.journey?.walking?.breaches)):0
    const trade=s.secure?say(` · Up to ${recruits(s.people)}`,` · 最多 ${s.people} 人`):''
    const sent=s.sent?say(`Last draft · ${recruits(s.sent)}, ${knights(s.armored??0)}`,`上轮派出 ${s.sent} 人，其中骑士 ${s.armored||0} 人`):''
    const info=`${miniFigure(s.kind,1)}<span><strong>${name} · ${t(s.kind)}</strong>
      <small>${sourceGoods(s,!!r.convoys)}${trade}</small><small>${effect(r,s)}</small>${sent?'<small>'+sent+'</small>':''}</span>`
    if(!path)return '<div class="rival-cut">'+info+'</div>'
    const button=selected?say('Untrack','取消追踪'):say('Track','追踪')+' › '+status
    return `<button data-rival-track="${routes.push(path)-1}" aria-pressed="${selected}">${info}<b>${button}</b></button>`
  }).join('')
  const unknown=r.sources.filter(s=>!s.known&&s.held)
  const unseen=unknown.length?say(`${unknown.length} unscouted · Explore to locate these suppliers.`,`${unknown.length} 处补给地尚未侦察，探索以查明位置。`):''
  const last=r.last?say(`Last draft · ${recruits(r.last.count)}, ${knights(r.last.armored)}`,
    `上轮征兵 · ${r.last.count} 人，其中骑士 ${r.last.armored} 人`):say('First draft pending','尚未首次征兵')
  const who=r.last?.captain
  const denied=r.last?.denied?say(` · ${r.last.denied} fewer ${r.last.denied===1?'knight':'knights'} after ${who?who+'’s':'your'} raid`,` · ${who??''}劫车令敌军少征 ${r.last.denied} 名骑士`):''
  const forecast=r.planned?say(`${recruits(r.planned)}, ${knights(r.heavy)}`,`增兵 ${r.planned} 人 · 骑士 ${r.heavy} 人`):
    r.army>=r.capacity?say('At troop capacity','兵力已达上限'):
    !r.capital&&!r.sources.some(s=>s.secure)?say('No safe recruiting grounds','没有安全的征兵地点'):
    say('Awaiting replacements','等待补员')
  const invasion=b.journey!.conquest!.invasion
  const leadWithRoad=!!r.initiative?.rivalries?.length&&!invasion&&!r.marshal?.trial
  const march=r.launching&&invasion?say(`${invasion.count} troops committed to `,`${invasion.count} 人出征`)+townName(b.frontier!.towns[invasion.town]):
    r.mobilize?say(`Up to ${r.mobilize} can march for ${r.marchCost} provisions.`,`消耗 ${r.marchCost} 粮草可派出至多 ${r.mobilize} 人。`):
    say('No troops ready to march.','暂无可出征的士兵。')
  const html=`<div class="rival-book">
    ${siege}
    ${enemyFiles(f)}
    ${leadWithRoad?convoys:''}
    ${profile}
    <div class="rival-muster"><img alt="" src="${muster(r)}"><div>
      <strong>${say(dynasty.name[0],dynasty.name[1])}</strong>
      <span>${say('Next draft in ','下轮征兵还剩 ')}${draftTime(r,f.tick)}</span>
      <b>${forecast}</b>
    </div></div>
    <div class="rival-stores">${meter(say('Troops','兵力'),r.army,r.capacity,'#ff9b80')}
      ${meter(say('Provisions','粮草'),r.food,r.foodCap,'#ffdc85')}${meter(say('Iron','铁'),r.iron,r.ironCap,'#a6daff')}</div>
    <div class="rival-last">${last}${denied}</div>
    ${leadWithRoad?'':convoys}
    <div class="rival-suppliers"><b>${r.convoys?say('Suppliers','补给地'):say('Supplies per draft','每轮补给')}</b>
      <small>${say(`Camp +${r.capital} provisions`,`主营 +${r.capital} 粮草`)}</small></div>
    <div class="rival-routes">${rows}</div>
    ${unseen?'<p>'+unseen+'</p>':''}
    ${r.convoys?'<p>'+say('Iron counts only on delivery. Taking a forge stops future wagons. Those on the road keep moving.',
      '铁料送达后方可使用。夺取锻炉可阻止后续发车，已出发的车队仍会前进。')+'</p>':''}
    <p>${say(`Every ${duration(r.period/60)}, they can recruit up to ${r.waveLimit}. Each recruit costs 1 provision. Each knight also needs 1 iron. Stored iron lasts until spent.`,
      `每 ${duration(r.period/60)} 最多征兵 ${r.waveLimit} 人。每人消耗 1 粮草，骑士另需 1 铁。夺城后敌方仍可动用库存铁料。`)}</p>
    <p>${say(`They keep ${r.reserve} troops at home. `,`敌军留守 ${r.reserve} 人。`)}${march}</p>
  </div>`
  return {html,routes}
}
