import { chroniclePrompt } from '../game/chronicle'
import { escortEstimate } from './deedText'
import { tribute } from '../game/charters'
import { winch } from '../game/crossing'
import type { Caravan, Craft, Workshop } from '../game/diaspora'
import { coachTarget, hireTarget, previewLesson, receivingSquad, teacherRoute, teacherTarget } from '../game/workshop'
import { lessonTowns } from './lessonTowns'
import type { FrontierTown } from '../game/frontier'
import { kinArt } from './kinFigures'
import { teacherArt } from './diasporaArt'
import { eligibleGrave } from '../game/eternalCrown'
import { complete } from '../game/forgotten'
import { rushOffer, rushPrizes } from '../game/goldrush'
import { panel } from '../game/harvesters'
import { MID, dist2, type Frame, type Input, type Vec } from '../game/model'
import { baseLimit } from '../game/muster'
import { patron, port } from '../game/princes'
import { loose } from '../game/relics'
import { GREETING_RADIUS } from '../game/roadfolk'
import type { Control } from '../game/runner'
import { closestPact } from '../game/travelers'
import { needs, stock } from '../game/wealth'
import { nearArrows, teacher } from '../game/winterglass'
import { say } from '../i18n'
import { song } from './citadelText'
import { cultureName, townName } from './frontierText'
import { blessing, godName, relicName } from './godNames'
import { counter } from './godBook'
import { godImage } from './godFigures'
import { lessonName, teacherName, stationed, kinName, kinSkill } from './kinNames'
import type { Find } from '../game/treasures'
import { description, itemName } from './treasureText'
import { goodName } from './wealthNames'

export type FieldAction = {
  id: string
  label: string
  detail?: string
  /** A commitment gets a preview even when it is the only offer. */
  confirm?: string
  context?: string
  art?: string
  item?: Find
  message?: Control
  pickup?: Input['expect']
  /** Available away from the object. Do not interrupt a local prompt for this. */
  remote?: boolean
  /** Never commit a hostile transfer from the nearby list. */
  warning?: boolean
  town?:number
  track?:string
}

// Journey.join consumes an unused roster slot, even when a veteran has died.
function roomToJoin(f: Frame) {
  const {muster,era}=f.basin!.teams[0]
  return muster && muster.entered<baseLimit(era)
}

// These interactions share one worker command. Match Nations.act's priority
// so a merchant standing on a wreck can't promise a contract in place of loot.
function trade(f: Frame): FieldAction | undefined {
  const b=f.basin!, j=b.journey!, w=j.wealth, h=f.heroes[0]
  if (!w) return
  const { towns, wagons }=b.frontier!
  const message={ type:'barter' as const, round:f.round }
  const cart=nearArrows(h,wagons,j.road?.log)
  if (cart && !w.frost.ice) return {
    id:'barter:ice', message, label:say('Freeze the river','冻结河道'),
    detail:say('Spend one quiver for a 22s crossing','消耗一袋冰箭，开辟 22 秒冰道'),
  }
  const site=rushOffer(w.rush,h)
  if (site) {
    if (site.claimed && !roomToJoin(f)) return
    const prize=rushPrizes[site.kind]
    const hand={dragon:say('drake','火龙'),giant:say('giant','巨人'),wreck:say('gunner','炮手')}[site.kind]
    return {id:(site.claimed?'barter:hire:':'barter:claim:')+site.id, message, label:site.claimed ? say('Hire a ','招募')+hand :
      j.hoard.found.includes(prize) ? say('Refill the horn','补满号角') : say('Claim ','领取')+itemName(prize)}
  }
  const market=port(w.princes,h)
  if (market && market.rank>=3 && !market.gift && market.owner!==1)
    return {id:'barter:gift', message, label:say('Collect the guild gift','领取商会礼物')}
  if (market && market.rank>=2 && j.founded && market.owner!==0 &&
    !f.armies[1].some(u=>u.hp && dist2(u,market)<190**2))
    return {id:'barter:port', message, label:say('Claim the trading port','占领商港')}
  const merchant=patron(w.princes,h)
  if (merchant?.good && !w.princes.merchants.some(m=>m.contract!==undefined)) {
    const town=townName(towns[merchant.to])
    const q=merchant.quote, item=q?.gift
    const pay=q?escortEstimate(q):say('Earn civilization points','获得文明点')
    return {id:'barter:escort:'+merchant.id,
      message:{type:'escort',round:f.round,merchant:merchant.id,town:merchant.to,cargo:merchant.good},
      label:say('Escort merchant ','护送商人')+merchant.name+say(' to ',' 前往')+town,
      detail:pay+(item?' · '+itemName(item):''),item,
      confirm:say('Accept escort','接受护送'),
      context:goodName(merchant.good)+' → '+town+'\n'+
        (merchant.hiring?say('Draw defenders out of Redwake. ','商车可引走赤帆营的守军。'):'')+
        say('Keep yourself or a soldier beside the cart to the gate. Closed gates pay 3 civilization.','途中和抵达时，你或一名士兵须守在车旁。城门关闭时获得 3 点文明。')+
        (h.growth!==undefined?say('\nEach new route earns one deed, even if the gate closes.','\n每条新路线首次护送可获一点功绩，城门关闭也算。'):'')+
        (item?'\n'+itemName(item)+' · '+description(item,h):'')}
  }
  const t=teacher(h,towns)
  if (t && j.relic?.bow.holder==='you' && w.stores[t.id].teacher===undefined &&
    !j.afterlife?.bells.some(q=>q.state==='black' && dist2(t,q)<4))
    return {id:'barter:teach:'+t.id, message, label:say('Teach Winterglass','传授冰箭技艺'),
      detail:townName(t)+say(' learns to craft frost arrows. Keep the bow.','学会制作冰箭，你保留长弓。')}
}

// A Sun Gate reserves the materials in town until construction finishes.
export function missingMaterial(f: Frame, q: Workshop) {
  const w=f.basin?.journey?.wealth
  if (q.made<2 || !w) return
  const good=needs[q.unit], gate=w.crown.gate
  const reserved=gate?.town===q.town && gate.lit===undefined && tribute.some(k=>k===good)
  if (reserved || !stock(w.stores[q.town],good)) return goodName(good)
}

function workshops(f: Frame, actions: FieldAction[]) {
  const b=f.basin!, j=b.journey!, v=j.diaspora, h=f.heroes[0]
  if (!v) return
  const {towns}=b.frontier!
  const occupied=(t:Vec)=>!!j.afterlife?.bells.some(q=>q.state==='black' && dist2(q,t)<4)
  const closest=(a:Vec,c:Vec)=>dist2(a,h)-dist2(c,h)
  const order=(target:string,lead:boolean)=>({id:target,message:{type:'guilds' as const,round:f.round,lead,target}})
  const house=(t:FrontierTown)=>v.houses.find(q=>q.town===t.id)
  const guided=v.wagons.find(w=>w.guided)
  const describe=(t:FrontierTown,craft:Craft)=>{
    const p=previewLesson(t,craft,house(t))
    const owner=p.hostile?say('Enemy','敌方'):t.owner===0?say('Yours','我方'):say('Independent','中立')
    return townName(t)+' · '+owner+' · '+cultureName(t)+' → '+kinName(p.role)+
      (p.known?say(' (already taught)','（已学会）'):p.previous&&p.previous!==p.role?
        say(' (replaces ','（替换')+kinName(p.previous)+say(')','）'):'')
  }
  const guide=(id:string,craft:Craft,to:number,from?:number,name?:string)=>{
    const list=lessonTowns(f,{to,from})
    const routes=list.slice(0,3).map(t=>describe(t,craft))
    actions.push({...order(id,true),art:teacherArt(craft),
      label:say('Guide ','引导')+(name?name+' · ':say('a ','一名'))+teacherName(craft),
      detail:say('Civilian wagon · F at another town to teach ','平民马车 · 到另一座城镇按 F 传授')+lessonName(craft),
      context:say('Follows you. Planned stop · ','跟随你。原定目的地 · ')+townName(towns[to])+'\n'+routes.join('\n')+
        (list.length>3?say('\nP → Workshops for more destinations.','\n按 P 查看工坊的其他目的地。'):''),
      confirm:say('Guide wagon','带领马车')})
  }
  const send=(w:Caravan,t:FrontierTown,local:boolean)=>{
    const q=house(t), p=previewLesson(t,w.craft,q)
    const warning=p.hostile?say('Enemy town! Its defenders will learn this craft.\n','敌方城镇！守军会学会这项技艺。\n'):''
    actions.push({...order(teacherTarget(w,t,q),!!w.guided),art:teacherArt(w.craft),warning:p.hostile,
      label:local?say('Teach ','传授')+lessonName(w.craft)+say(' in ',' · ')+townName(t):
        say('Send teacher onward to ','让工匠自行前往')+townName(t),
      detail:describe(t,w.craft),confirm:p.hostile?say('Aid enemy town','支援敌方城镇'):say('Send teacher','派出工匠'),
      context:warning+(w.leader??teacherName(w.craft))+say(' travels independently. Only a safe arrival teaches ','自行前往。安全抵达后传授')+
        lessonName(w.craft)+'.\n'+kinSkill(p.role,j.afterlife?.crown.stage??0)})
  }
  if (guided) {
    const local=towns.filter(t=>t.id!==guided.from && dist2(t,h)<200**2 && !occupied(t)).sort(closest)[0]
    if(local)send(guided,local,true)
    if(local?.id!==guided.to&&!occupied(towns[guided.to]))send(guided,towns[guided.to],false)
  }
  const wagon=v.wagons.filter(w=>!w.guided&&dist2(w,h)<132**2)
    .sort((a,b)=>Number(!!b.waiting)-Number(!!a.waiting)||closest(a,b))[0]
  if (wagon && !guided) {
    guide('guilds:lead:'+wagon.id,wagon.craft,wagon.to,wagon.from,wagon.leader)
    if ((!wagon.rescued||wagon.waiting||wagon.held)&&!occupied(towns[wagon.to]))send(wagon,towns[wagon.to],false)
  }
  const q=v.houses.find(q=>towns[q.town].owner===0 && dist2(h,towns[q.town])<188**2)
  if (!q?.established) return
  const town=towns[q.town]
  if (town.danger || occupied(town)) return
  const missing=missingMaterial(f,q)
  if (f.tick>=(q.call??0)) {
    const squad=receivingSquad(town,b.teams[0].squads)
    const terms=townName(town)+' → '+stationed(squad)+(q.made>=2?say(' · Costs 1 ',' · 消耗 1 ')+goodName(needs[q.unit]):say(' · No cost',' · 免费'))
    actions.push({...(missing?{id:'stock',town:q.town}:order(hireTarget(q,squad),false)),art:kinArt(q.unit),
      label:missing?say('Find ','寻找')+missing+say(' for ',' · ')+kinName(q.unit):say('Recruit ','招募')+kinName(q.unit),
      detail:kinSkill(q.unit,j.afterlife?.crown.stage??0),confirm:missing?say('Town supplies','城镇物资'):say('Recruit','招募'),
      context:terms})
  }
  if (!guided && f.tick>=(q.depart??0) && v.wagons.length<30) {
    const to=q.destination===undefined?teacherRoute(towns,v.houses,town,q.crafts[0],occupied):towns[q.destination]
    if(to)guide(coachTarget(q,to,house(to)),q.crafts[0],to.id,q.town,q.legacy)
  }
}

function rites(f: Frame, actions: FieldAction[]) {
  const dead=f.basin!.journey!.afterlife
  if (!dead) return
  const {stage,cooldown}=dead.crown, bell=dead.choice!==undefined
  if (!bell && (!stage || cooldown>f.tick)) return
  for (const mercy of [false,true]) {
    const bodies=!bell && dead.graves.some(g=>eligibleGrave(g,f.heroes[0],stage,mercy))
    if (!bell && !bodies && stage<4) continue
    const label=bell ? (mercy ? say('Free the living','解放居民') : say('Bind the dead','收服亡者')) :
      bodies ? (mercy ? say('Release souls and heal','安息并治疗') : say('Raise the fallen','唤起亡者')) :
      (mercy ? say('Sanctify the ground','净化大地') : say('Raise a bone wall','升起骨墙'))
    actions.push({id:'rite:'+(dead.choice??'crown')+':'+mercy, label, remote:!bell && !bodies,
      message:{type:'rite',round:f.round,mercy}})
  }
}

/** The prompt, pointer and keyboard use the same offers from the latest frame.
 * The worker still checks the actual actor and target at the moment of use. */
export function fieldActions(f: Frame): FieldAction[] {
  const b=f.basin, j=b?.journey, h=f.heroes[0], round=f.round
  if (!b?.frontier || !j?.opening || !h.hp || h.back || h.slot!==-1 || f.outcome!==null) return []
  const {walking,dragon,harvest,forgotten,posting}=j
  const actions:FieldAction[]=[]
  const ride={type:'ride' as const,round}, board={type:'citadel' as const,round,alt:false,expect:'board' as const}
  const rescue={...board,alt:true,expect:'patrol' as const}, beam={type:'harvest' as const,round,order:false}
  const patrol=say('Ferry families to safety · Tab to recall','护送居民到安全城镇 · 按 Tab 召回')
  if (harvest?.flight!==undefined) return [{id:'harvest:jump',label:say('Jump free','脱身'),message:beam}]
  if (dragon.mounted) return [{id:'ride:land',label:say('Land Ember','让烬翼着陆'),message:ride}]
  if (walking?.aboard) return [
    {id:'citadel:leave',label:say('Leave the Walking Citadel','离开行走巨城'),
      detail:say('The citadel will follow you.','下城后巨城跟随你。'),message:{...board,expect:'leave'}},
    {id:'citadel:patrol',label:say('Leave and send a rescue patrol','下城并派出救援队'),detail:patrol,message:rescue},
  ]

  if (roomToJoin(f)) for (const person of b.frontier.folk??[]) {
    if (person.role!=='wanderer' || !person.hp || (person.inviteUntil??0)<=f.tick ||
        dist2(person,h)>GREETING_RADIUS**2) continue
    actions.push({id:'invite:'+person.id,label:say('Invite ','邀请')+person.name,
      detail:say('Fought beside you · Chain lightning','并肩作战 · 连锁闪电'),
      message:{type:'invite',round,actor:person.id}})
  }
  const relic=j.relic && loose(j.relic,h)
  if (relic) actions.push({id:'relic:'+relic.id,label:say('Recover ','取回')+itemName(relic.id),
    message:{type:'encounter',round,action:'relic'}})
  const history=j.history && chroniclePrompt(j.history,h,true)
  if (history) actions.push({id:'history:'+history, message:{type:'encounter',round,action:'history'},
    detail:history==='salvage'?say('Refill your horn · The Eternal Crown can wake the dead.','补满号角 · 永恒王冠可唤醒亡者。'):undefined,
    label:history==='cache' ? say('Search the wreck','搜寻遗物') :
      history==='rally' ? say('Rally the dead','召回阵亡者') : say('Recover the war horn','找回号角')})
  const traveler=j.wanderers && closestPact(j.wanderers,h)
  if (traveler) actions.push({id:'travelers:'+traveler.name,label:say('Ally with ','结盟 · ')+traveler.name,
    message:{type:'encounter',round,action:'travelers'}})
  const offer=trade(f)
  if (offer) actions.push(offer)
  workshops(f, actions)
  if (posting?.offer) {
    const n=posting.offer.count-1
    actions.push({id:'watch', label:say('Post Mara at the bridge','派玛拉守桥'), message:{type:'watch',round},
      confirm:say('Post guards','派出守卫'),detail:say(`Mara and ${n} more leave your party to guard the road.`,`玛拉带 ${n} 名士兵离队守桥。`)})
  }
  const y=winch(h,b)
  if (y && j.road && !j.road.fuse) {
    const gap=walking?.breaches.find(p=>p.y===y)
    const builder=gap && f.armies[0].some(u=>u.hp && u.kind==='builder' && dist2(u,{x:MID.x,y})<238**2)
    if (!gap || ((gap.until??gap.at+480)-f.tick>105 && (j.road.timber || builder)))
      actions.push({id:'crossing:'+y+(gap?':repair':':cut'), message:{type:'crossing',round},
        label:gap ? say('Repair the bridge','修复桥梁') : say('Cut the bridge','切断桥梁'),
        detail:!gap ? say('Wagons must detour','马车将绕道') : builder ? say('Builder ready','工匠就绪') : say('Uses timber','消耗木材')})
  }
  if (j.challenge!==undefined) actions.push({id:'challenge:'+j.challenge, message:{type:'challenge',round},
    label:say('Challenge the Iron Legion','挑战钢铁军团'), detail:townName(b.frontier.towns[j.challenge])})
  if (forgotten) {
    const shrine=forgotten.shrines.find(s=>s.earned===undefined && s.woke===undefined && dist2(h,s)<270**2)
    if (shrine && (shrine.kind!=='overlord' || complete(forgotten)))
      actions.push({id:'gods:'+shrine.kind, label:say('Awaken ','唤醒')+godName(shrine.kind),message:{type:'gods',round},
        art:godImage(shrine.kind),detail:relicName(shrine.kind)+' · '+blessing(shrine.kind),
        context:counter(shrine.kind),confirm:say('Awaken guardian','唤醒守护者')})
    else if (forgotten.guide)
      actions.push({id:'gods:seek',label:say('Sense the next shrine','感应下一座神殿'),message:{type:'gods',round},remote:true})
  }
  rites(f,actions)
  if (harvest) {
    const m=panel(harvest,h)
    if (m?.role==='cage') actions.push({id:'harvest:free:'+m.id, message:beam,
      label:say('Open the cage','打开囚笼'), detail:m.prisoner?.name??say('Weaken the shield','削弱护盾')})
    else if (harvest.gate?.open && dist2(h,harvest.gate)<76**2)
      actions.push({id:'harvest:escape',label:say('Escape with the rescued','带上获救者撤离'),message:beam})
    else if (m?.role==='forge' && !harvest.machines.some(q=>q.hp && q.role==='relay'))
      actions.push({id:'harvest:forge',label:say('Claim the Sun Forge','接管烈日熔炉'),message:beam})
    else if (m?.role==='harvester')
      actions.push({id:'harvest:ride:'+m.id,label:say('Ride to the mothership','搭乘飞碟前往母舰'),message:beam})
    if (harvest.forge.ally && harvest.forge.hp)
      actions.push({id:'harvest:orders',message:{...beam,order:true},remote:dist2(h,harvest.forge)>=337**2,
        label:harvest.mode==='escort' ? say('Guard the forge','守卫熔炉') :
          harvest.mode==='guard' ? say('Hunt the fleet','猎杀舰队') : say('Machines escort me','机甲护送我')})
  }
  if (walking?.hp) {
    const close=dist2(h,walking)<=152**2
    if (close && (walking.ally || walking.knee))
      actions.push({id:'citadel:board',label:walking.ally?say('Board the Walking Citadel','登上行走巨城'):
        say('Free and board the Walking Citadel','解放并登上行走巨城'),
        detail:say('You steer · Q stomp','你在掌舵 · Q 践踏')+(walking.crew.some(p=>p.hp)?' · R '+song(walking.culture):''),message:board})
    if (walking.ally && (close || walking.roaming))
      actions.push(walking.roaming?{id:'citadel:recall',label:say('Recall the Walking Citadel','召回行走巨城'),
        detail:say('Bring everyone aboard back to you.','让巨城带着所有乘客归队。'),message:{...rescue,expect:'recall'},remote:!close}:
        {id:'citadel:patrol',label:say('Send the citadel to rescue families','派巨城救援难民'),detail:patrol,message:rescue})
  }
  if (dragon.stage==='grown' && dragon.ally)
    actions.push({id:'ride',label:say('Ride Ember','骑乘烬翼'),message:ride,remote:dist2(h,dragon.ally)>152**2})
  return actions
}
