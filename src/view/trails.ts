import { peopleRoutes, peopleTarget, peopleTrail, visitTarget } from './peopleRoad'
import { requestTarget, rescueTarget } from '../game/peopleRules'
import type { Ware } from '../game/estateRules'
import { waypoint } from '../game/map'
import { onRoad } from '../game/ironConvoy'
import { escortEstimate } from './deedText'
import { merchantEmbargo } from './highwayStatus'
import { PLEDGE_RADIUS, type Discovery } from '../game/journey'
import { chosen } from '../game/heart'
import { dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { CLAIM_RADIUS, wildPlaces } from '../game/wilderness'
import { councilTown, realmName, townName, traditionName, districtName } from './frontierText'
import { foundingDeeds, traditions } from '../game/founding'
import { royalOrder } from './foundingText'
import { say, t } from '../i18n'
import { unliving } from './unlivingSigns'
import { cityRoutes } from './cityDiplomacy'
import { walkingTrail } from './walkingBook'
import { harvestTrail } from './harvestBook'
import { godTrail } from './godBook'
import { kinTrail } from './kinBook'
import { supplyTrail } from './supplyRoutes'
import { supportRoutes } from './legionSupport'
import { GREETING_RADIUS } from '../game/roadfolk'
import { goodName } from './wealthNames'
import { itemName } from './treasureText'
import { campaignGoal, passTrail, warFronts } from './conquestText'
import { invasionGoal } from './invasion'
import { convoyTrail } from './convoyIntel'
import { rivalTrail } from './rivalIntel'
import { tideRoutes } from './tideBook'
import { memorialTrails } from './memorialText'
import { escortCue } from './escort'

const touch = globalThis.matchMedia?.('(pointer:coarse)')

type Entry = {
  title: string
  story: string
  mark: string
  hint: string
  place?: Vec
  status?: string
  target?: string
  radius?: number
  action?: string
  request?: {person:number;good?:Ware;source?:string}
  urgent?: boolean
}
export type Tale = Entry & { kind: 'front' | 'kingdom' | 'deed' | 'rumor' | 'escort' | 'supply' | 'people' | 'rival' | Discovery }

// The journal groups the current facts, never a saved "completed" flag.
// A dropped relic or a renewed attack must reappear on the next update.
// Several unfinished stories (heating an egg, searching for a shrine or
// choosing what to do with the Crown) have no map pin yet.
export function pastTrail(f:Frame,path:Tale){
  const j=f.basin!.journey!
  if(path.place||path.urgent)return false
  switch(path.kind){
    case 'kingdom':return j.founded&&(!path.target||path.target==='peace')
    case 'dragon':return !!j.dragon.partnerOwned||j.dragon.stage==='grown'
    case 'gods':return !!j.forgotten?.shrines.some(s=>s.kind==='overlord'&&s.earned!==undefined)
    case 'blades':case 'drum':case 'harvest':case 'walking':return true
    case 'unliving':return j.afterlife?.crown.stage===5&&j.afterlife.crown.path!=='sealed'&&j.afterlife.choice===undefined
    default:return false
  }
}

// Use the same river crossing on the map and on foot. A destination on
// another bridge can require leaving the river, then approaching it again.
export function road(from: Vec, to: Vec, frozen: boolean, breaches?:readonly {y:number}[]) {
  const points = [from]
  for (let i=0; i<4; i++) {
    const step = waypoint(points[i],to,frozen,breaches)
    if (step===to || dist2(points[i],step)<1) break
    points.push(step)
  }
  points.push(to)
  return points
}

export const distance = (points: Vec[]) => Math.ceil(points.slice(1)
  .reduce((sum,p,i)=>sum + Math.sqrt(dist2(p,points[i])),0) / 10)

// Separate rulers convene in the wider town square (Realms.nearby).
const realmCouncilRadius=215

export function councilHint(f: Frame) {
  const j=f.basin?.journey, seat=councilTown(f.basin)
  if (!seat || !j?.envoy) return
  if(j.founding){
    const {blocked,progress}=j.founding
    if(blocked==='road')return say('Envoy blocked · Reopen the road','信使受阻 · 打通道路')
    if(blocked==='danger')return say('Clear the capital square','肃清首都广场')
    if(!j.envoy.arrived)return say('Envoy to ','信使前往')+townName(seat)+' · '+Math.floor(progress*100)+'%'
    if(j.ready&&j.town===seat.id)return say('F · Convene the council','F · 召集议会')
    if(!f.heroes[0].hp||f.heroes[0].back)return say('Recover before taking the oath','恢复后再立誓')
    if(j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined||f.heroes[0].slot!==-1)
      return say('Return to the square on foot','步行返回广场')
    if(j.realms&&dist2(f.heroes[0],seat)<=realmCouncilRadius**2)return say('Clear the capital square','肃清首都广场')
    return townName(seat)+say(' · F in the square',' · 广场按 F')
  }
  if (!j.envoy.arrived) return say('Meet the envoy','与信使会合')
  if (j.ready && j.town===seat.id) return say('F · Swear at this banner','按 F 向这面旗帜宣誓')
  if (f.heroes[0].hp && j.heart && chosen(j.heart.delegates,f.heroes[0]))
    return say('Clear enemies from the square','先清除广场附近的敌军')
  return say('Walk to a banner · F to swear','走到旗帜旁 · 按 F 宣誓')
}

function firstSteps(f:Frame):Entry | undefined {
  const v=f.basin!, j=v.journey!, o=j.opening!, {rescue:r,towns}=v.frontier!
  const town=towns[o.town] ?? towns[j.seat]
  if (town && o.result!=='saved') {
    const mark=townName(town), raid=o.raid, work=o.project
    if (o.result==='lost') return {
      title:say('Retake ','夺回')+mark, mark, place:town, radius:PLEDGE_RADIUS, action:'pledge',
      hint:town.owner===0?say('Clear the square','清理广场'):say('Defeat the occupiers · F at the flag','击退占领军 · 到旗帜旁按 F'),
      story:say('Your first town fell. Win back the square to restore its building and reopen the road to the council.','首城失守。收复广场，恢复首座建筑，重启议会之路。')
    }
    if (raid) {
      const origin=towns[raid.from]
      const from=origin&&visibility(f,0,origin)?townName(origin):say('the frontier','边境')
      return {
        title:say('Defend ','保卫')+mark, mark:raid.fighting?mark:say('Orc raiders','兽人袭击队'),
        place:raid.fighting||visibility(f,0,raid)!==2?town:raid, radius:90, urgent:true,
        hint:say(`${raid.count} from ${from} · `,`${from} 的 ${raid.count} 名袭击者 · `)+(raid.fighting?say('Hold the square','守住广场'):say('Intercept or hold town','拦截或守城')),
        story:say(`Orcs from ${from} can take ${mark} if they hold the square. Cut them off on the road or fight beside your new building.`,
          `${from} 的兽人若占领广场，${mark} 就会失守。在路上拦截，或依托新建筑迎战。`)
      }
    }
    if (work) return {
      title:say('Stand with the builders','保护工匠'), mark, place:work,
      hint:say('Building ready in ','建筑还有 ')+Math.max(0,Math.ceil((work.done-f.tick)/60))+say('s · Watch the road',' 秒建成 · 警戒道路'),
      story:say('The town is building its defenses. Watch for a counterattack from nearby orc camps.','城镇正在修建防御设施。提防附近兽人营地的反攻。')
    }
    return {title:say('Build in ','建设')+mark, mark, place:town, radius:215, action:'build',
      hint:town.danger?say('Clear the square first','先清理广场'):say('B · Choose a defense','B · 选择防御建筑'),
      story:say('The townsfolk will supply your first building. Choose how to hold off a counterattack.','村民愿意出资。选择一座建筑，抵御反攻。')}
  }
  if (!r || town || r.phase==='company' || r.phase==='missed') return
  const place={x:r.x,y:r.y}
  if (r.phase==='scout') return {
    title:say('Stop the orc scout','击败兽人斥候'), place, radius:55, mark:say('Scout','斥候'),
    hint:touch?.matches ?
      say('Drag to move · Tap to attack','拖动摇杆移动，点按攻击') :
      say('WASD move · J strike · K guard','WASD 移动 · J 攻击 · K 格挡'),
    story:say('An orc scout stands between you and a refugee wagon. Save the guards and they may ride with you.','兽人斥候挡在你和难民车之间。救下护卫，他们或许会与你同行。')
  }
  if (r.phase==='ambush') return {
    title:say('Save the wagon guards','救援马车护卫'), place, radius:55, mark:say('Ambush','伏击'),
    hint:say('Q bash · Space to dodge','Q 盾击 · 空格闪避'),
    story:say('Drive off the raiders before the guards fall. The survivors are bound for Ashwick.','击退袭击者，护送幸存者去灰木村。')
  }
  const meet=r.phase==='waiting'
  return {title:meet?say('Meet the survivors','与幸存者会合'):say('Escort the families','护送难民'),
    mark:meet?townName(towns[1]):say('Wagon','马车'),place,radius:GREETING_RADIUS,action:meet?'meet':undefined,
    hint:meet?say('F to speak with ','按 F 交谈 · ')+r.names.join(' & '):say('Follow the wagon to Ashwick','跟随马车前往灰木村'),
    story:!meet?say('Reach Ashwick with the families to earn the Orchard Crown as a founding choice. Talk to the surviving guards there.','护送难民安全抵达灰木村，解锁繁花王庭的立国选择。在村中和获救的护卫交谈。'):
      r.names.join(' & ')+say(' survived the ambush. Talk at Ashwick to form a party. Rest here to recover full health.','逃过了伏击。在灰木村交谈组队，休息可恢复全部生命。')}
}

function escort(f:Frame):Tale|undefined {
  const v=f.basin!, j=v.journey!, {towns,rescue}=v.frontier!
  if(!j.opening)return
  const merchants=j.wealth?.princes.merchants
  const cart=merchants?.find(w=>w.contract!==undefined) ??
    (rescue?.phase==='company' && j.seat<0 ? merchants?.find(w=>w.hiring && w.good && !w.wait&&!merchantEmbargo(f,w)) : undefined)
  if(!cart)return
  const dest=townName(towns[cart.to])
  const trade=cart.good?goodName(cart.good)+' → '+dest:dest
  const base={kind:'escort' as const, target:'merchant/'+cart.id, mark:cart.name}
  if(cart.contract===undefined){
    const q=cart.quote
    const pay=q?' '+escortEstimate(q)+
      (q.gift?' · '+itemName(q.gift):''):''
    return {...base, title:say(`Optional · Escort ${cart.name}`,`支线 · 护送${cart.name}`),
      place:cart, radius:156, action:'barter:escort:'+cart.id,
      hint:trade+say(' · F at the cart',' · 在商车旁按 F'),
      story:trade+say('. Guard the cart to the gate for pay. The trip can draw guards out of Redwake.',
        '。护送商车抵达城门可获报酬，还可能引出赤帆营的守卫。')+pay}
  }
  const cue=escortCue(cart,v.creatures)
  const attacked=cue.state==='attacked'||cue.state==='stolen'
  return {...base, mark:cue.action,
    title:attacked ? cart.good?say('Break the ambush','击退伏兵'):say('Recover the cargo','夺回货物'):
      say('Escort ','护送')+cart.name, place:cue.target,urgent:attacked,
    hint:cue.state==='storm'?cue.action:attacked?(f.count[0]?say('3 Charge · 1 Regroup','3 冲锋 · 1 归队'):say('J Attack · E Rush','J 攻击 · E 冲锋')):
      cart.unguarded?(f.count[0]?say('Catch up or send troops','跟上商车或派兵护送'):say('Catch up to the cart','追上商车')):trade+say(' · Stay close',' · 跟紧商车'),
    story:trade+say('. Protect the cart on the road and at the gate. Your party can guard it for you.',
      '。沿途保护商车，直到抵达城门。也可以派队伍代为护送。')}
}

// The local captain can use F at any eligible square. A shared opening
// quest, raid or workshop cannot delay a separate kingdom's council.
export function realmGoal(f:Frame,pinned?:string):Entry {
  const v=f.basin!,j=v.journey!,{towns}=v.frontier!,h=f.heroes[0]
  const count=j.pledged.length,seat=towns[j.seat]
  if(!j.founded&&count>=2&&seat){
    const home=townName(seat)
    const options=j.founding?traditions(j.founding).map(traditionName).join(' · '):''
    return {title:say('Return to ','回到')+home,mark:home,place:seat,radius:realmCouncilRadius,action:'council',
      hint:dist2(h,seat)>realmCouncilRadius**2?say('F in the square','广场按 F'):councilHint(f)??say('Hold both towns','守住两座城镇'),
      story:say('Enter the safe square on foot and press F to choose a permanent tradition.',
        '步行进入安全的首都广场，按 F 选择立国传统。立誓后无法更改。')+
        (options?'\n'+say('Eligible · ','可选传统 · ')+options:'')}
  }
  const possible=(j.offers.length?j.offers:j.prospects).map(id=>towns[id])
  const target=(j.ready?towns[j.town]:undefined)??possible.find(t=>'town'+t.id===pinned)??
    possible.sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
  const title=j.founded?say('Kingdom','王国')+' · '+count+say(count===1?' town':' towns',' 座城镇'):
    say('Claim two towns','占领两座城镇')+' · '+count+'/2'
  const capture=target&&j.realms!.otherTowns.includes(target.id)
  const hint=!h.hp||h.back?t('waitingReturn'):
    j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined||h.slot!==-1?
      say('Approach on foot','步行进入广场'):
    !target||!j.offers.length?say('Defeat the guards at a town','消灭城镇守军'):
    capture?say('F · Capture','F · 夺取'):say('F · Claim','F · 占领')
  const mark=target?townName(target):''
  return {title,place:target,mark,hint,action:'pledge',radius:PLEDGE_RADIUS,target:target?'town'+target.id:undefined,
    story:(mark?mark+' · ':'')+(capture?say('Taking this town transfers its stores from the other ruler.',
      '夺取对方城镇，一并接管物资。'):say('Clear the square and press F at the flag.','清理广场，在旗帜旁按 F。'))+
      (j.founded?'':count===0?say(' Your first town makes you a lord.','取得首城即可成为领主。'):
        say(' Return to the capital once you hold two towns.','控制两城后返回首都。'))}
}

export function kingdom(f: Frame, pinned?: string): Entry {
  const v=f.basin!, j=v.journey!, {towns}=v.frontier!
  const h=f.heroes[0], seat=towns[j.seat], home=seat?townName(seat):''
  const council=j.envoy
  if (j.realms&&!j.founded)return realmGoal(f,pinned)
  if (j.opening && !j.founded) {
    const step=firstSteps(f)
    if (step) return step
  }
  if (j.founded) {
    const oath=j.heart?.coronation?.kind
    if(j.founding&&oath){
      const order=royalOrder(oath)
      if(j.conquest || j.peaceAt!==undefined){
        const goal=campaignGoal(f)
        return {...goal,story:goal.story+'\n'+home+' · '+districtName(oath)+' · R '+order.name+' · '+order.effect}
      }
      return {title:realmName(j),mark:home,hint:order.tip,status:say('Crowned','已加冕'),
        story:home+' · '+districtName(oath)+'\nR · '+order.name+' · '+order.effect+'\n'+
          say('Protect your camp and destroy the rival camp.','保护我方主营，摧毁敌方主营。')}
    }
    const story=oath==='wolfRider'?say('Your lodges send packs to guard wagons and hunt giants. Sound R to draw nearby packs into the hunt.',
      '各地猎屋派出狼群护送商队、猎杀巨人。按 R 召集附近狼群围猎。'):
      oath==='healer'?say('Your gardens grow medicine along the roads. Sound R and each ready medic spends a dose to heal and shield nearby allies.',
        '医圃在沿途种植药树。按 R 令备有药剂的医师消耗一剂药，为身边战友治疗并加护。'):
      oath==='fireDrake'?say('Your dragons carry stranded wagons over broken crossings. Sound R to call free wings into a three-strike dive.',
        '飞龙运送困在断桥旁的马车。按 R 召来空闲的飞龙，俯冲三连击。'):
      home+say(' raised your banner. Use Tab to send squads to other fronts.','升起你的旗帜。按 Tab 派小队开辟新战线。')
    return {title:realmName(j), mark:home, hint:'', status:say('Crowned','已加冕'),story}
  }
  if (j.founding&&council){
    const blocked=j.founding.blocked
    const origin=townName(towns[council.from])
    const choices=traditions(j.founding).map(traditionName).join(' · ')
    return {
      title:blocked==='danger'?say('Secure ','保卫')+home:blocked==='road'?say('Envoy stalled','信使受阻'):
        council.arrived?say('Found your kingdom','建立王国'):say('Hold both towns','守住两座城镇'),
      mark:blocked==='road'?say('Envoy','信使'):home, place:blocked==='road'?council:seat,
      radius:PLEDGE_RADIUS, action:'council', urgent:blocked==='danger',hint:councilHint(f)??'',
      story:(blocked==='danger'?say('Drive the enemy away from the council in ','驱散围攻议会的敌人 · ')+home:
        blocked==='road'?say('The envoy from ','来自')+origin+say(' needs an open path to ','的信使需要畅通的道路前往')+home:
        council.arrived?home+say(' · Press F anywhere in the safe square to compare traditions. Your troops and training stay with you.',' · 在安全的广场内按 F 比较传统。保留现有士兵和军学。'):
          origin+say(' sent a rider to ','派遣信使前往')+home+say('. Keep both towns until the council meets.','。议会召开前，守住两座城镇。'))+
        '\n'+say('Eligible · ','可选传统 · ')+choices}
  }
  if (council) return {
    title:say('The gathering','领主集会'), mark:home, place:seat, action:'pledge',
    story:council.arrived ? say('The council awaits in ','议会在')+home+say('. Choose a founder in the square and press F at their banner.','等你。返回广场，走到心仪的代表身旁，按 F 加冕。') :
      townName(towns[council.from])+say(' sent a rider to ','派遣信使前往')+home+say('. Hold both towns until the council meets.','。守住两座城镇。'),
    hint:councilHint(f) ?? ''
  }
  if(j.founding&&j.pledged.length>=2)return {
    title:say('Secure the alliance','巩固盟约'),mark:home,place:seat,radius:PLEDGE_RADIUS,
    hint:say('Hold two towns · Defend the capital','控制两座城镇 · 守住首都'),
    story:say('Your second town sends an envoy after your first defense. Even without a special deed you can found the Free Towns.','首城防守成功后，第二座城镇会派出信使。没有特殊壮举也能建立自由城邦。')}
  if (j.pledged.length>=2) {
    const sites=wildPlaces()
    const den=j.dens.find(i=>'den'+i===pinned) ??
      [...j.dens].sort((a,b)=>dist2(h,sites[a])-dist2(h,sites[b]))[0]
    const state=v.wilderness?.[den], progress=state?.claim===0?Math.floor(state.progress*100):0
    return {
      title:say('A banner of our own','我们的战旗'), mark:say('Wolf den','狼穴'),
      place:sites[den], target:den===undefined?undefined:'den'+den, radius:CLAIM_RADIUS,
      story:den===undefined ? say('Free a town held by orcs or bring home a new way to fight from your travels.','解放兽人占领的城镇，或从旅途中带回新的战术。') :
        say('Claim a wolf den to teach both towns to train riders, or bring home a different tradition from your travels.','占领狼穴教两城训练狼骑兵，或从旅途中带回别的军事传统。'),
      hint:den===undefined?say('Free an orc-held town to learn a tradition','解放兽人占领的城镇，学习军学'):
        progress ? say('Hold the den · ','守住狼穴 · ')+progress+'%' : say('Clear the den · Hold it for 2s','清理狼穴 · 驻留两秒'),
      status:say('Choose a deed','选择壮举')
    }
  }
  const options=j.prospects.map(i=>towns[i])
  // Walking past a closer settlement should never steal a selected route.
  const score=(p:typeof towns[number])=>dist2(h,p)*(j.offers.includes(p.id) ? .025 : 1)
  const missed=j.opening && !seat && v.frontier!.rescue?.phase==='missed'
  const redwake=!seat && options.includes(towns[0]) ? towns[0] : undefined
  const recovery=missed ? options.filter(p=>j.offers.includes(p.id)).sort((a,b)=>score(a)-score(b))[0] ?? redwake : undefined
  const target=options.find(p=>'town'+p.id===pinned) ??
    recovery ?? (j.escort ? redwake : undefined) ?? options.sort((a,b)=>score(a)-score(b))[0]
  const title=seat?say('A second banner','第二面旗帜'):say('A place to call home','安身之所')
  if (!target) return {
    title, mark:'', hint:say('Help a town fight off raiders','帮助城镇击退袭击者'), status:say('No offers','暂无邀请'),
    story:say('Come to the aid of a besieged town. Its people may pledge to you when the last raider falls.','救援被围困的城镇。击退最后一名侵略者，居民或许就会向你效忠。')
  }
  const mark=townName(target), offer=j.offers.includes(target.id)
  const guards=v.wilderness?.[target.wild]?.guards
  const fighting=!!guards || !offer
  if(j.opening) {
    const hiring=fighting && target===redwake && v.frontier!.rescue?.phase==='company' &&
      j.wealth?.princes.merchants.find(w=>w.hiring && w.good && !w.wait)
    const hint=!fighting?say('F in the square · Accept the pledge','广场按 F · 接受效忠'):
      hiring?say(`Fight directly or escort ${hiring.name} to draw guards out`,`直接进攻，或护送${hiring.name}引出守卫`):
      guards?say(`${guards} guards · Clear the square`,`剩余 ${guards} 名守卫 · 清理广场`):say('Clear the square · F at the flag','清理广场 · 旗帜旁按 F')
    const next=seat?(j.founding?.blocked==='occupied'?say('The envoy lost a town. Secure two towns to send another.','信使失去了城镇。控制两座城镇，重新派遣信使。'):
      say('Hold two towns for the council. Without a special deed you can still found the Free Towns.','控制两座城镇，召集议会。没有特殊壮举也能建立自由城邦。')):
      say('Become its lord and choose your first building.','成为领主，选择首座建筑。')
    return {
      title:fighting?say('Liberate ','解放')+mark:say(`Accept ${mark}’s pledge`,`接受${mark}的效忠`),
      mark,hint,place:target,target:'town'+target.id,radius:PLEDGE_RADIUS,
      action:hiring?'barter:escort:'+hiring.id:'pledge',
      story:(missed?say('The wagon has gone. You can still earn a town’s trust. ','马车已离开。你仍能赢得城镇的信任。'):'')+
        (fighting?say(`Defeat the defenders at ${mark}. `,`击败${mark}的守军。`):'')+
        say('Press F in the square to accept the pledge. ','在广场按 F 接受效忠。')+next
    }
  }
  const hint=guards ? say('Defenders left · ','剩余守军 · ')+guards :
    offer?say('Clear the square · F to accept','清理广场 · F 接受效忠'):say('Break the defenders · F in town','击退守军 · 城内按 F')
  return {
    title, mark, hint, place:target, target:'town'+target.id, radius:PLEDGE_RADIUS,
    story:!fighting ? mark+say(' will follow you. Clear the square of enemies and press F.','愿意追随你。清理敌军后在广场按 F。') :
      j.escort && target.id===0 && !seat ? say('Win back Redwake for the refugees. Claim it with F, then raise your first building.','为难民夺回赤帆营，按 F 接管，修建第一座建筑。') :
      say('Win the battle at ','打赢战斗，前往')+mark+ (seat ? say('. Press F in the square to earn a second pledge.','，在广场按 F 让第二座城镇效忠。') :
        say('. Press F in the square to become its lord.','，在广场按 F 成为领主。'))
  }
}

function dragon(f:Frame):Entry {
  const d=f.basin!.journey!.dragon
  if (d.partnerOwned) return {
    title:d.ally?say('Ember','烬翼'):say('Dragon egg','龙蛋'),
    mark:say('Dragon egg','龙蛋'), hint:say('Claimed by the other kingdom','已由另一王国获得'),
    status:say('Other kingdom','另一王国'),
    story:d.ally?say('Ember follows the ruler who hatched the egg.','烬翼追随孵化龙蛋的领主。'):
      say('The other ruler carries the egg. It can change hands if dropped.','另一位领主正在携带龙蛋。掉落后，任何人都能捡起。'),
  }
  const key='F'
  const carried=d.stage==='carried', lost=d.stage==='lost', grown=d.stage==='grown'
  const exposed=d.hunting || d.mother===undefined
  const call=d.warden?say(' R calls Vesper with a full horn.',' 号角蓄满按 R 召唤维斯帕。'):''
  return {
    title:d.ally?say('Ember','烬翼'):say('The stolen sun','偷来的太阳'), mark:say('Dragon egg','龙蛋'),
    place:carried||d.ally?undefined:d.egg, radius:68,
    status:grown?say('Grown','成年'):carried?say('Heat ','温度 ')+Math.floor(d.heat*100)+'%':say('Growth ','成长 ')+Math.floor(d.growth*100)+'%',
    story:grown?key+say(' to ride or land. Hold attack for fire. Towns can train drakes.',' 骑乘或落地。长按攻击喷火，城镇可训练火翼龙。')+call:
      d.ally?(d.temper==='guardian'?say('Guardian · Ember rescues you with a blast of wind.','守护者 · 烬翼振翅击退敌人，救你脱险。'):
        d.temper==='hunter'?say('Hunter · Ember plucks stragglers from the ranks.','猎手 · 烬翼会抓走落单的敌人。'):
        d.temper==='tempest'?say('Tempest · Ember cuts through crowds with burning passes.','风暴 · 烬翼俯冲喷火，撕裂敌阵。'):
        say('Travel and fight together to shape Ember’s instincts.','并肩旅行与战斗，塑造烬翼的性情。'))+call:
      carried?say('Run to warm the egg. Vesper’s fire hatches it faster, if you can take the heat.','奔跑使龙蛋升温。龙焰能加速孵化。'):
      lost?say('Recover the egg where you fell. It’s still warm.','到倒下的地方拾回龙蛋。它还很温暖。'):
      exposed?say('The nest is exposed. Run over the egg to steal it, then keep moving.','巢穴无人看守。穿过龙蛋偷走它，然后继续奔跑。'):
      say('Vesper guards her nest. Wait for her to hunt or slip past her and run over the egg.','维斯帕正在守巢。等待她去狩猎，或潜入巢穴，带走龙蛋。'),
    hint:d.warden?say('Full horn · R calls Vesper','号角蓄满 · R 召唤维斯帕'):grown?key+say(' · Ride or land',' · 骑乘或落地'):d.ally?say('Travel and fight together','并肩作战和旅行'):
      carried?say('Movement and fire warm the egg','奔跑与龙焰使龙蛋升温'):lost?say('Run over the egg to recover it','走近拾回龙蛋'):
      exposed?say('Nest exposed · Run over the egg','龙巢无人看守 · 穿过龙蛋'):say('Slip past Vesper · Take the egg','避开维斯帕 · 偷走龙蛋')
  }
}

function blades(f:Frame):Entry {
  const r=f.basin!.journey!.regalia, lost=r.holder==='ground', crown=r.holder==='you'
  if(f.basin!.journey!.partnerCrown)return {
    title:say('Crown of Blades','万剑王冠'),mark:say('Crown','王冠'),status:say('Partner','队友'),
    story:say('Your partner wears the Crown. If they fall, run over it to recover it.','队友戴着王冠。若队友倒下，走近即可拾取王冠。'),
    hint:say('Protect the bearer','保护王冠持有者')
  }
  return {
    title:say('Crown of Blades','万剑王冠'), mark:lost?say('Crown','王冠'):r.name,
    place:crown?undefined:r, radius:lost?66:undefined, status:say('Equipped','已装备'),
    story:crown?say('Tap J to fire the blades. Hold for a wide fan. Fall in battle and the Crown drops.','轻按 J 射出飞剑，长按扇形齐射。战败后王冠会掉落。'):
      lost?say('The Crown has fallen. Run over it before another hunter does.','王冠落地了，抢先拾取。'):
      (r.holder==='rival'?say('Nyx wears the Crown. ','妮克丝戴上了王冠。'):r.rivalPosition?say('Nyx hunts Veyr. ','妮克丝正在追猎维尔。'):say('Veyr holds the Crown. ','维尔持有王冠。'))+
      (f.basin!.journey!.opening?
        say('Face the bearer. Press K on gold to reflect the volley and protect your party. At half health a second volley hits the gaps.','面向持有者，变金时按 K 反弹剑阵，保护队伍。半血后会向空隙补射。'):
        say('Face the bearer and press K as the marks meet in gold. Hold through the hit to reflect it.','面向持有者，标记合拢变金时按 K 并保持到被击中，弹回飞剑。')),
    hint:crown?say('J · Fire blades or hold for a fan','轻按 J 发射 · 长按扇形齐射'):
      lost?say('Walk over the fallen Crown','走近拾起王冠'):say('Face the blades · Press K on gold','面向飞剑 · 变金时按 K')
  }
}

function drum(f:Frame):Entry {
  const q=f.basin!.frontier!.horde, h=f.heroes[0]
  const fallen=q?.mountain===undefined
  if(!fallen && f.basin!.journey!.partnerDrum)return {
    title:say('Drums of the Mountain','巨山战鼓'),mark:say('War drum','战鼓'),status:say('Partner','队友'),
    story:say('Your partner has the drum and can call Old Mountain. Dodge the stampede!','队友持有战鼓，可以召唤巨象。注意闪避！'),
    hint:say('Dodge the stampede','闪避巨象冲锋')
  }
  return {
    title:say('Drums of the Mountain','巨山战鼓'), mark:q?.spoils?say('War drum','战鼓'):say('Drummer','鼓手'),
    place:fallen||q?.stolen?undefined:q?.spoils??q?.drumsAt, radius:q?.spoils?86:undefined,
    status:fallen?say('Fallen','阵亡'):q?.charge?say('Charging','冲锋中'):h.horn?'R · '+Math.ceil(h.horn)+'s':say('R ready','R 已就绪'),
    story:fallen?say('Old Mountain has fallen. The roads are quiet again.','古山巨象已倒下，道路恢复了平静。'):
      q.stolen?say('R calls a stampede to your feet. Stand in an enemy camp, beat the drum, then dodge.','在敌营中按 R 召唤巨象冲锋，然后闪避。'):
      q.spoils?say('The drummer fell. Pick up the drum to call Old Mountain to your position.','鼓手已倒下。捡起战鼓即可召唤巨象。'):
      say('Kill the drummer marching beside Old Mountain. Take his drum and turn the beast on the orcs.','击败鼓手。夺取战鼓，让巨象践踏兽人。'),
    hint:q?.spoils?say('Pick up the war drum','走近拾取战鼓'):say('Take him down · Steal his drum','击败鼓手 · 夺取战鼓')
  }
}

const stories = { dragon, blades, drum, unliving, walking:walkingTrail, harvest:harvestTrail, gods:godTrail, army:kinTrail }
// Testimony describes the spot at the time it was seen. Following a tale
// never follows an unseen soldier through the fog.
export function account(f:Frame,id?:string):Tale|undefined {
  const b=f.basin!,all=b.journey?.history?.heard
  if(!all?.length)return
  const story=all.find(q=>'rumor'+q.id===id)??all[0]
  const ago=Math.max(0,Math.round((f.tick-story.at)/60))
  const time=ago<60?ago+say('s ago',' 秒前'):Math.floor(ago/60)+say('m ago',' 分钟前')
  const name=townName(b.frontier!.towns[story.town])
  const source=story.source==='field'?say('Witnessed','亲历'):story.source==='town'?say('Town gossip','城镇传闻'):
    story.source==='courier'?say('Town courier','城镇信使'):
    story.source==='refugees'?say('Refugees','难民'):story.source==='trade'?say('Merchant','商人'):
    story.source==='settlers'?say('Settlers','移民'):story.source==='rider'?say('Rider','骑手'):story.source
  return {kind:'rumor',target:'rumor'+story.id,title:source+' · '+time,mark:say('Sighting','见闻'),
    place:{x:story.x,y:story.y},story:say(story.en,story.zh),hint:say('Last seen near ','曾出现在 ')+name,radius:92}
}
export function deedTrail(f:Frame,target?:string):Tale|undefined {
  if(!target?.startsWith('deed/'))return
  const b=f.basin!,j=b.journey!,v=j.founding,world=b.frontier!
  const id=foundingDeeds.find(k=>target==='deed/'+k)
  if(!id||!j.envoy?.arrived||!v||j.founded||v.deeds[id])return
  const base={kind:'deed' as const,target,title:traditionName(id)}
  if(id==='orcHunter'&&v.fort!==undefined){
    const place=world.towns[v.fort],mark=townName(place)
    return {...base,place,mark,action:'pledge',radius:PLEDGE_RADIUS,
      hint:j.town===place.id?say('F · Accept the pledge','F · 接受效忠'):say('Liberate ','解放')+mark,
      story:say('Defeat the orcs at ','击败占领军 · ')+mark+say(' and accept the pledge with F. Return to the council.','。按 F 接受效忠，再返回议会。')}
  }
  if(id==='wolfRider'&&j.dens.length){
    const sites=wildPlaces(),seat=world.towns[j.seat]
    const den=j.dens.reduce((a,c)=>dist2(seat,sites[a])<=dist2(seat,sites[c])?a:c)
    return {...base,place:sites[den],mark:say('Wolf den','狼穴'),radius:CLAIM_RADIUS,
      hint:say('Clear the den · Hold it for 2s','清理狼穴 · 驻留两秒'),
      story:say('Claim the den to earn the Wolf Kingdom, then return to the council.','夺下狼穴，解锁狼骑王国，再返回议会。')}
  }
  if(id==='fireDrake') {
    const lead=dragon(f)
    if(lead.place)return {...lead,...base}
  }
  if(id==='healer'){
    const cart=world.wagons.find(w=>w.escort&&!w.escort.lost&&!w.escort.saved&&!w.escort.road&&world.towns[w.from].culture==='orchard')
    if(cart)return {...base,place:cart,mark:say('Families','难民'),radius:136,
      hint:say('Guard the orchard wagon','保护果园马车'),
      story:say('Stay near the wagon until the families escape, then return to the council.','护送马车直至难民脱险，再返回议会。')}
  }
}

export function tales(f:Frame, pinned?:string, home=pinned, source?:string):Tale[] {
  const story=account(f,pinned)
  const cart=escort(f)
  const supply=supplyTrail(f,pinned)
  const rival=rivalTrail(f,pinned)
  const deed=deedTrail(f,pinned)
  const pass=passTrail(f),main=kingdom(f,home)
  return [
    { kind:'kingdom', ...main },
    ...warFronts(f),
    ...(pinned?.startsWith('city/')?cityRoutes(f).filter(route=>route.target===pinned):[]),
    ...supportRoutes(f).filter(route=>route.target===pinned),
    ...memorialTrails(f),
    ...(rival?[rival]:[]),
    ...(pass&&main.target!=='pass'?[pass]:[]),
    ...(deed?[deed]:[]),
    ...(cart?[cart]:[]),
    ...(supply?[supply]:[]),
    ...f.basin!.journey!.discoveries.map(kind=>({kind,...stories[kind](f,pinned)})),
    ...(story?[story]:[]),
    ...peopleRoutes(f,pinned,source),
  ]
}

// A journal row is a preview. Only choosing it changes the pin. Keep the
// original town while on a detour, even if the detour passes another town.
export class TrailTracker {
  private home?:Tale
  private defense?:Tale
  private returnTo?:string
  private contract?:Tale
  private lastReport=0
  private raidShown=false
  private lastOffensive?:number
  private memorialShown=false
  private pin?:Tale
  private recover?:'dragon'|'blades'
  get tracked(){
    if(this.home?.urgent)return this.home
    return this.contract??this.pin??this.defense??this.home
  }
  get pinned(){return this.pin?.target}
  get objective(){return this.contract??this.pin??this.home}
  pages(f:Frame){return tales(f,this.pinned,this.home?.target,this.pin?.request?.source)}
  selected(path:Tale){
    return this.pin?.kind===path.kind && this.pin.target===path.target
  }
  clear(){
    this.pin=undefined
    this.recover=undefined
  }
  select(path:Tale){
    if(path.urgent || (path.kind==='escort'&&!path.action))return
    const clear=this.selected(path)
    this.clear()
    if(!clear)this.pin=path
  }
  follow(f:Frame,target:string){
    const path=peopleTarget(target)?peopleTrail(f,target):target.startsWith('deed/')?deedTrail(f,target):target.startsWith('supply/')?supplyTrail(f,target):{kind:'army' as const,...kinTrail(f,target)}
    if(!path?.place)return
    this.clear()
    this.pin=path
  }
  update(f:Frame){
    const j=f.basin!.journey!
    const cart=escort(f)
    const opening=j.opening&&!j.founded
    for(const event of j.reports??[]){
      if(event.id<=this.lastReport)continue
      this.lastReport=event.id
      if(event.kind==='request'){
        const target=requestTarget(event.person)
        if(event.state==='accepted'||event.state==='ready'&&!this.pin)this.follow(f,target)
        else if(this.pin?.target===target&&(event.state==='paid'||event.state==='abandoned'))this.clear()
      }
      if(event.kind==='rescueTalent'&&event.state==='freed')this.follow(f,rescueTarget(event.specialist))
      if(event.kind==='family'&&event.state==='proposal'&&!this.pin&&j.people?.family?.dating)
        this.follow(f,visitTarget(j.people.family.dating.person))
      if(event.kind==='family'&&(event.state==='married'||event.state==='declined')&&this.pinned?.startsWith('visitPerson/'))this.clear()
      if(event.kind==='hire'&&!event.auto&&this.pin?.target==='workshop/'+event.town)this.clear()
      if(event.kind==='convoy'&&event.from<0&&(event.state==='ride'||event.state==='raid'))
        this.follow(f,'supply/mountain')
      if(event.kind==='shipment'||event.kind==='convoy'&&event.state==='lost'){
        const key='supply/'+event.town+'/'+event.cargo
        if(event.state==='sent')this.follow(f,key)
        else if(this.pin?.target===key)this.clear()
      }
    }
    // A signed contract temporarily takes over. Resolving it restores the
    // previous pin. An unsigned offer never replaces a player's route.
    this.contract=cart?.action?undefined:cart
    this.defense=invasionGoal(f)
    // Start the raid checkpoint facing the first wagon. Once the player
    // changes that pin, neither a new shipment nor a reload replaces it.
    const rival=j.conquest?.rival
    const siege=rival?.siege
    const operation=rival?.offensive
    if(operation?.phase==='active'&&operation.started!==this.lastOffensive){
      this.lastOffensive=operation.started
      // A partner's campaign must not replace the route I chose.
      if(!f.partner||!this.pin||this.pin.kind==='rival')this.pin=rivalTrail(f,'rival/'+operation.main)
    }
    if(operation?.phase==='active'&&operation.mainTaken&&!operation.flankTaken&&!operation.flankEnded&&this.pin?.target==='rival/'+operation.main)
      this.pin=rivalTrail(f,'rival/'+operation.flank)
    if(!operation&&siege?.remembrance&&!siege.active&&!this.memorialShown&&
      (!siege.occupation||siege.occupation.ended!==undefined&&f.tick-siege.occupation.ended>=12*60)){
      const m=memorialTrails(f)[0]
      if(m){
        this.memorialShown=true
        if(!this.pin||this.pin.target==='rival/'+siege.target)this.pin=m
      }
    }
    if(rival?.tide?.trial&&!this.raidShown){
      this.raidShown=true
    }else if(operation?.trial&&!this.raidShown){
      this.raidShown=true
      this.pin??=rivalTrail(f,'rival/'+operation.main)
    }else if(rival?.siege?.trial&&(rival.siege.diversion!==undefined||rival.siege.brothers)&&!this.raidShown){
      this.raidShown=true
      this.pin??=rivalTrail(f,'rival/'+(rival.siege.diversion??rival.siege.target))
    }else if(rival?.captainTrial&&!rival.initiative?.rematchTrial&&!this.raidShown){
      if(!rival.stagedRaid){
        this.raidShown=true
        const town=f.basin!.frontier!.towns.find(t=>t.site===1)
        if(town)this.pin??=rivalTrail(f,'rival/'+town.id)
      }
    }else if(rival?.raidTrial&&!this.raidShown){
      const cart=rival.convoys?.find(c=>c.known&&onRoad(c))
      if(cart){
        this.raidShown=true
        this.pin??=convoyTrail(f,cart)
      }
    }
    if(this.pin||this.contract)this.returnTo??=this.home?.target
    const lead=j.opening?.trialLead
    this.home=lead&&opening?{kind:lead,...stories[lead](f)}:
      opening||j.conquest?{kind:'kingdom',...kingdom(f,this.returnTo)}:undefined
    if(this.home?.target!==this.returnTo)this.returnTo=undefined
    const recover=this.recover
    if((recover==='dragon' && j.dragon.stage==='lost') || (recover==='blades' && j.regalia.holder!=='you')){
      this.pin={kind:recover,...stories[recover](f)}
      this.recover=undefined
    }
    if(!this.pin)return
    const {kind,target}=this.pin
    const path:Tale|undefined=target?.startsWith('city/')?cityRoutes(f).find(p=>p.target===target):
      target?.startsWith('partner-company/')?supportRoutes(f).find(p=>p.target===target):
      target?.startsWith('tide/')?
      (rival?.tide&&rival.tide.ended===undefined?tideRoutes(f,rival.tide).find(p=>p.target===target):undefined):
      target?.startsWith('memorial/')?memorialTrails(f).find(p=>p.target===target):
      target==='pass'?passTrail(f):kind==='deed'?deedTrail(f,target):kind==='kingdom'?this.home??{kind,...kingdom(f,target)}:
      kind==='people'?peopleTrail(f,target??'',this.pin.request?.source):kind==='front'?warFronts(f).find(p=>p.target===target):kind==='rival'?rivalTrail(f,target):
      kind==='escort'?cart:kind==='supply'?supplyTrail(f,target):kind==='rumor'?account(f,target):
      j.discoveries.includes(kind)?{kind,...stories[kind](f,target)}:undefined
    if(!path?.place) {
      if(kind==='dragon'||kind==='blades')this.recover=kind
      this.pin=undefined
      return
    }
    // A second shrine or a later witness is a new decision. Reach a
    // witness's reported position to finish that lead.
    if(((kind==='gods'||kind==='rumor'||kind==='escort') && path.target!==target) ||
       (opening && kind==='rumor' && dist2(f.heroes[0],path.place)<(path.radius??92)**2)){
      this.pin=undefined
      return
    }
    this.pin=path
  }
}
