import { chroniclePrompt, nearbyScar } from '../game/chronicle'
import { escortEstimate } from './deedText'
import { winch } from '../game/crossing'
import { hireTarget, receivingSquad, workshopYard } from '../game/workshop'
import { kinArt } from './kinFigures'
import { rites, hornOffer } from './crownChoices'
import { highwayChoices } from './highwayChoices'
import { merchantEmbargo } from './highwayStatus'
import { merchantChoices } from './merchantChoices'
import { complete } from '../game/forgotten'
import { rushHands, rushOffer, rushPrizes, rushReward, rushTarget } from '../game/goldrush'
import { canBoardBeam, panel } from '../game/harvesters'
import { MID, dist2, type Frame, type Input, type Vec } from '../game/model'
import { hireBlock, hireReason, specialistSkill, workshopFee } from './recruitment'
import { patron, port } from '../game/princes'
import { loose } from '../game/relics'
import { GREETING_RADIUS } from '../game/roadfolk'
import type { Control } from '../game/runner'
import { closestPact } from '../game/travelers'
import { controlsWorkshop, materialShortage, recruitWait, studied } from './workshopTraining'
import { nearArrows, teacher } from '../game/winterglass'
import { say, t as unitName } from '../i18n'
import { song } from './citadelText'
import { otherTown, townName } from './frontierText'
import { blessing, godName, relicName } from './godNames'
import { counter } from './godBook'
import { godImage } from './godFigures'
import { stationed, kinName, kinSkill } from './kinNames'
import type { Find } from '../game/treasures'
import { description, itemName } from './treasureText'
import { goodName } from './wealthNames'

import {cityActions} from './cityDiplomacy'

export type FieldAction = {
  id: string
  /** Visible subject of this prompt, kept out of the worker command. */
  spot?: Vec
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
  /** An inspection-only quote must never issue an order. */
  unavailable?:boolean
  /** A full camp opens a shortlist, never an automatic dismissal. */
  exchange?:number
  replacement?:boolean
  town?:number
  slot?:number
  track?:string
}

// These interactions share one worker command. Match Nations.act's priority
// so a merchant standing on a wreck can't promise a contract in place of loot.
function trade(f: Frame): FieldAction | undefined {
  const b=f.basin!, j=b.journey!, w=j.wealth, h=f.heroes[0]
  if (!w) return
  const { towns, wagons }=b.frontier!
  const message={ type:'barter' as const, round:f.round }
  const cart=nearArrows(h,wagons,j.road?.log)
  if (cart && !otherTown(towns[cart.to],j) && !w.frost.ice) return {
    spot:cart,id:'barter:ice', message:{...message,intent:'barter:ice:'+cart.from+':'+cart.to}, label:say('Freeze the river','冻结河道'),
    detail:say('Spend one quiver for a 22s crossing','消耗一袋冰箭，开辟 22 秒冰道'),
  }
  const site=rushOffer(w.rush,h,j.realms?.captain,b.teams[0].horn,j.hoard.found)
  if (site) {
    const hire=!rushReward(site,b.teams[0].horn,j.hoard.found)
    const id=rushTarget(site,hire), action={id,spot:site,message:{...message,target:id}}
    const role=rushHands[site.kind], name=unitName(role)
    if(hire){
      const issue=hireBlock(f)
      if(issue){
        const candidates=j.replacements
        const room=candidates?.some(c=>c.role===role)
        if(room)return {id,spot:site,exchange:site.id,label:say('Recruit ','招募')+name,
          detail:say('Army full · Choose who to replace','部队已满 · 选择替换'),
          context:specialistSkill(role),confirm:say('Choose replacement','选择替换')}
        return {id,spot:site,label:name+say(' · No slot',' · 暂无名额'),detail:hireReason(f,issue),
          confirm:say('Back','返回'),context:candidates?
            say('No eligible regulars nearby. Bring a healthy unassigned soldier or return later. The recruit will wait.',
              '暂无可替换的普通兵。带一名满血、未派驻的普通兵来，或稍后再招募。'):
            say('This recruit will wait here.','这名士兵会在此等候。')}
      }
      return {...action,label:say('Recruit ','招募')+name,
        detail:say('Free · Joins your party · ','免费入队 · ')+specialistSkill(role)}
    }
    const prize=rushPrizes[site.kind]
    const next=site.stage===2?say('Then recruit ','随后可招募')+name:
      say('Protect the miners to unlock ','保护矿工，建城后可招募')+name+' · '+site.cut+'/3'
    if(j.hoard.found.includes(prize)){
      const refill=hornOffer(b.teams[0].horn)
      return {...action,label:say('Refill the horn','补满号角'),detail:refill.detail,
        context:say('Uses this camp’s one reward. ','用掉营地的这次奖励。')+next,
        confirm:say('Refill','补充')}
    }
    return {...action,label:say('Claim ','领取')+itemName(prize),detail:next}
  }
  const market=port(w.princes,h)
  if (market && market.rank>=3 && !market.gift && market.owner!==1 && (b.teams[0].horn<100||!j.hoard.found.includes('tide')) &&
    (market.captain===undefined||market.captain===j.realms?.captain))
    return {spot:market,id:'barter:gift', message:{...message,intent:'barter:gift:'+w.princes.markets.indexOf(market)}, label:say('Collect the guild gift','领取商会礼物'),
      detail:itemName('tide')+say(' if unclaimed · Horn to 100%','（若未领取） · 号角充至 100%'),
      context:say('One gift per port.','每座商港只能领取一次。'),confirm:say('Collect gift','领取礼物')}
  if (market && market.rank>=2 && j.founded && market.owner!==0 &&
    !f.armies[1].some(u=>u.hp && dist2(u,market)<190**2))
    return {spot:market,id:'barter:port', message:{...message,intent:'barter:port:'+w.princes.markets.indexOf(market)}, label:say('Claim the trading port','占领商港'),
      detail:say('Transfer the port to your kingdom','商港归入你的王国'),confirm:say('Claim port','占领商港')}
  const merchant=patron(w.princes,h)
  if (merchant?.good && !w.princes.merchants.some(m=>m.contract!==undefined)) {
    if(merchantEmbargo(f,merchant))return {spot:merchant,id:'embargo/'+merchant.id,
      label:merchant.name+say(' · Trade suspended',' · 停止交易'),unavailable:true,
      detail:say('Resolve the dispute before trading or accepting an escort contract.','请先与对方和解，再交易或接护送委托。'),
      confirm:say('Back','返回')}
    const town=townName(towns[merchant.to])
    const q=merchant.quote, item=q?.gift
    const pay=q?escortEstimate(q):say('Earn civilization points','获得文明点')
    return {spot:merchant,id:'barter:escort:'+merchant.id,
      message:j.opening?{type:'escort',round:f.round,merchant:merchant.id,town:merchant.to,cargo:merchant.good}:{...message,intent:'barter:escort:'+merchant.id},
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
  if (t && !otherTown(t,j) && j.relic?.bow.holder==='you' && w.stores[t.id].teacher===undefined &&
    !j.afterlife?.bells.some(q=>q.state==='black' && dist2(t,q)<4))
    return {spot:t,id:'barter:teach:'+t.id, message:{...message,intent:'barter:teach:'+t.id}, label:say('Teach Winterglass','传授冰箭技艺'),
      detail:townName(t)+say(' learns to craft frost arrows. Keep the bow.','学会制作冰箭，你保留长弓。')}
}

// One nearby entry opens the same roster as B → Recruit. Keep the other
// eleven designs and their material searches out of the per-frame prompt.
function workshops(f: Frame, actions: FieldAction[]) {
  const b=f.basin!, j=b.journey!, h=f.heroes[0],towns=b.frontier!.towns
  const q=j.diaspora?.houses.find(q=>dist2(h,towns[q.town])<188**2&&controlsWorkshop(f,towns[q.town]))
  if(!q?.established)return
  const t=towns[q.town]
  if(t.danger)return
  if(!studied(f,q.unit)){
    const n=j.diaspora?.observed?.length??0
    actions.push({id:'stock',spot:workshopYard(t),town:q.town,label:say('Recruit · ','募兵 · ')+n+'/12',
      detail:townName(t)+' · '+(n?say('Select a known specialty','选择已见过的专兵'):say('Find patrols','查看巡逻线索')),
      context:say('B → Recruit · Approach a soldier to unlock training.','B → 募兵 · 靠近专兵，亲眼见过后可改训。')})
    return
  }
  const need=materialShortage(f,q),blocked=hireBlock(f,true),wait=recruitWait(f,q)
  const spot=workshopYard(t),art=kinArt(q.unit),fee=workshopFee(f,q)
  if(j.opening){
    const detail=need?need.reserved?need.name+say(' reserved for the Sun Gate','已为太阳门预留'):
      say('Town needs 1 ','本城还缺 1 ')+need.name:blocked?hireReason(f,blocked):wait||fee
    actions.push({id:'stock',spot,art,town:q.town,label:say('Recruit · ','募兵 · ')+kinName(q.unit),
      detail:townName(t)+' · '+detail,context:say('B → Recruit · Recruit or switch to a known specialty for free.',
        'B → 募兵 · 可招募当前兵种，也可免费改训已见过的专兵。')})
    return
  }
  // Standalone trials have no town desk.
  if(need||blocked||wait)return
  const squad=receivingSquad(t,b.teams[0].squads),target=hireTarget(q,squad)
  actions.push({id:target,spot,art,label:say('Recruit ','招募')+kinName(q.unit),
    detail:kinSkill(q.unit,j.afterlife?.crown.stage??0),confirm:say('Recruit','招募'),
    context:townName(t)+' → '+stationed(squad)+' · '+fee,
    message:{type:'guilds',lead:false,round:f.round,target}})
}

/** The prompt, pointer and keyboard use the same offers from the latest frame.
 * The worker still checks the actual actor and target at the moment of use. */
export function fieldActions(f: Frame): FieldAction[] {
  const b=f.basin, j=b?.journey, h=f.heroes[0], round=f.round
  if (!b?.frontier || !j || !h.hp || h.back || h.slot!==-1 || f.outcome!==null) return []
  const {walking,dragon,harvest,forgotten,posting}=j
  const actions:FieldAction[]=[]
  const ride={type:'ride' as const,round,intent:dragon.mounted?'land':'mount'}, board={type:'citadel' as const,round,alt:false,expect:'board' as const}
  const rescue={...board,alt:true,expect:'patrol' as const}, beam={type:'harvest' as const,round,order:false}
  const patrol=say('Ferry families to safety · Tab to recall','护送居民到安全城镇 · 按 Tab 召回')
  if (harvest?.flight!==undefined) return [{id:'harvest:jump',label:say('Jump free','脱身'),message:{...beam,intent:'harvest:jump:'+harvest.flight}}]
  if (dragon.mounted) return [{id:'ride:land',label:say('Land Ember','让烬翼着陆'),message:ride}]
  if (walking?.aboard) return [
    {id:'citadel:leave',label:say('Leave the Walking Citadel','离开行走巨城'),
      detail:say('The citadel will follow you.','下城后巨城跟随你。'),message:{...board,expect:'leave'}},
    {id:'citadel:patrol',label:say('Leave and send a rescue patrol','下城并派出救援队'),detail:patrol,message:rescue},
  ]

  for(const t of b.frontier.towns)if(t.city&&t.owner===-1&&dist2(h,t)<240**2)
    actions.push(...cityActions(f,t))
  if (!hireBlock(f)) for (const person of b.frontier.folk??[]) {
    if (person.role!=='wanderer' || !person.hp || (person.inviteUntil??0)<=f.tick ||
        dist2(person,h)>GREETING_RADIUS**2) continue
    actions.push({id:'invite:'+person.id,spot:person,label:say('Invite ','邀请')+person.name,
      detail:say('Fought beside you · Chain lightning','并肩作战 · 连锁闪电'),
      message:{type:'invite',round,actor:person.id}})
  }
  const relic=j.relic && loose(j.relic,h)
  if (relic) actions.push({spot:relic,id:'relic:'+relic.id,label:say('Recover ','取回')+itemName(relic.id),
    message:{type:'encounter',round,action:'relic',intent:relic.id}})
  const history=j.history && chroniclePrompt(j.history,h,!!j.opening,b.teams[0].horn)
  if (history) actions.push({id:'history:'+history, message:{type:'encounter',round,action:'history',intent:history+':'+nearbyScar(j.history!,h)!.id},
    ...(history==='salvage'?hornOffer(b.teams[0].horn):{}),
    label:history==='cache' ? say('Search the wreck','搜寻遗物') :
      history==='rally' ? say('Rally the dead','召回阵亡者') : say('Refill the horn','补满号角')})
  const traveler=j.wanderers && closestPact(j.wanderers,h)
  if (traveler) {
    const rider=traveler.escort.some(u=>u.hp&&dist2(u,traveler)<215**2)
    const unit=unitName(traveler.name==='Yara'?'wolfRider':'knight')
    const offer=!rider?say('No escort nearby. No recruit this time.','附近没有护卫，结盟不会获得新兵。'):
      hireBlock(f)?say('No room. If you ally now, the recruit is lost.','名额已满，现在结盟将错过赠兵。'):
      say('One nearby escort can join now · ','附近可有 1 名护卫加入 · ')+unit
    actions.push({spot:traveler,id:'travelers:'+traveler.name,label:say('Ally with ','结盟 · ')+traveler.name,
      detail:say('Aid can reach you from farther away below half health.','生命低于一半时，盟友能从更远处赶来救援。'),
      context:offer,confirm:say('Form alliance','确认结盟'),
      message:{type:'encounter',round,action:'travelers',intent:traveler.name}})
  }
  const offer=trade(f)
  if (offer) actions.push(offer)
  merchantChoices(f,actions)
  highwayChoices(f,actions)
  workshops(f, actions)
  if (posting?.offer) {
    const n=posting.offer.count-1
    actions.push({spot:posting.offer,id:'watch', label:say('Post Mara at the bridge','派玛拉守桥'), message:{type:'watch',round,intent:'watch:'+posting.offer.y+':'+posting.offer.count},
      confirm:say('Post guards','派出守卫'),detail:say(`Mara and ${n} more leave your party to guard the road.`,`玛拉带 ${n} 名士兵离队守桥。`)})
  }
  const y=winch(h,b)
  if (y && j.road && !j.road.fuse) {
    const gap=walking?.breaches.find(p=>p.y===y)
    const builder=gap && f.armies[0].some(u=>u.hp && u.kind==='builder' && dist2(u,{x:MID.x,y})<238**2)
    if (!gap || ((gap.until??gap.at+480)-f.tick>105 && (j.road.timber || builder)))
      actions.push({id:'crossing:'+y+(gap?':repair':':cut'), message:{type:'crossing',round,intent:'crossing:'+y+(gap?':repair':':cut')},
        label:gap ? say('Repair the bridge','修复桥梁') : say('Cut the bridge','切断桥梁'),
        detail:!gap ? say('Wagons must detour','马车将绕道') : builder ? say('Builder ready','工匠就绪') : say('Uses timber','消耗木材')})
  }
  if (j.challenge!==undefined) actions.push({spot:b.frontier.towns[j.challenge],id:'challenge:'+j.challenge, message:{type:'challenge',round,intent:String(j.challenge)},
    label:say('Challenge the Iron Legion','挑战钢铁军团'),warning:true,
    detail:townName(b.frontier.towns[j.challenge])+say(' · 8 guards attack immediately',' · 8 名守卫将立即迎战'),
    context:say('Defeat the legion to earn the town’s pledge.','击败钢铁军团后，可以接受这座城的效忠。'),
    confirm:say('Start battle','开始战斗')})
  if (forgotten) {
    const shrine=forgotten.shrines.find(s=>s.earned===undefined && s.woke===undefined && dist2(h,s)<270**2)
    if (shrine && (shrine.kind!=='overlord' || complete(forgotten)))
      actions.push({spot:shrine,id:'gods:'+shrine.kind, label:say('Awaken ','唤醒')+godName(shrine.kind),message:{type:'gods',round,intent:'gods:'+shrine.kind},
        art:godImage(shrine.kind),detail:relicName(shrine.kind)+' · '+blessing(shrine.kind),
        context:counter(shrine.kind),confirm:say('Awaken guardian','唤醒守护者')})
    else if (forgotten.guide)
      actions.push({id:'gods:seek',label:say('Sense the next shrine','感应下一座神殿'),message:{type:'gods',round,intent:'gods:seek'},remote:true})
  }
  rites(f,actions)
  if (harvest) {
    const m=panel(harvest,h)
    if (m?.role==='cage') actions.push({spot:m,id:'harvest:free:'+m.id, message:{...beam,intent:'harvest:free:'+m.id},
      label:say('Open the cage','打开囚笼'), detail:m.prisoner?.name??say('Weaken the shield','削弱护盾')})
    else if (harvest.gate?.open && dist2(h,harvest.gate)<76**2)
      actions.push({spot:harvest.gate,id:'harvest:escape',label:say('Escape with the rescued','带上获救者撤离'),message:{...beam,intent:'harvest:escape'}})
    else if (m?.role==='forge' && !harvest.machines.some(q=>q.hp && q.role==='relay'))
      actions.push({spot:m,id:'harvest:forge',label:say('Claim the Sun Forge','接管烈日熔炉'),message:{...beam,intent:'harvest:forge'}})
    else if (m?.role==='harvester' && canBoardBeam(harvest,f.visiting))
      actions.push({spot:m,id:'harvest:ride:'+m.id,label:say('Ride to the mothership','搭乘飞碟前往母舰'),message:{...beam,intent:'harvest:ride:'+m.id}})
    if (harvest.forge.ally && harvest.forge.hp && !harvest.partnerForge)
      actions.push({spot:harvest.forge,id:'harvest:orders',message:{...beam,order:true,intent:'harvest:orders:'+harvest.mode},remote:dist2(h,harvest.forge)>=337**2,
        label:harvest.mode==='escort' ? say('Guard the forge','守卫熔炉') :
          harvest.mode==='guard' ? say('Hunt the fleet','猎杀舰队') : say('Machines escort me','机甲护送我')})
  }
  if (walking?.hp && !walking.partnerOwned) {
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
  if (dragon.stage==='grown' && dragon.ally && !(dragon.partnerOwned ?? f.visiting))
    actions.push({id:'ride',label:say('Ride Ember','骑乘烬翼'),message:ride,remote:dist2(h,dragon.ally)>152**2})
  return actions
}
