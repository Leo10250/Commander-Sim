import {
  BUILDER_RATE, BUILDINGS, LEGEND_TROOP, ECONOMY, FERRY_TIME, PRIZES, RECOVERY_TIME,
  TYPES, archerShare, duration, extraSlots, majorFor,
  type BasinView, type Building, type Plot, type Lineage, type Structure,
} from '../game/content'
import { foreignHolding, townRecruitment, departurePier, serviceAction,serviceDelay, buildingRadius, plotLimit,structuresAt,SITE_RADIUS, buildTime, captureNeeded, online, shotRange, workingTech } from '../game/map'
import { towerText } from '../game/combinations'
import { discoverable,reservedMajor,recoveryCrew } from '../game/discoveries'
import { crossingPlan } from '../game/ferry'
import { MID, clock, dist2, type Frame, type Side } from '../game/model'
import {layout,segmentHP,edgeOf,intersects,solid} from '../game/rampart'
import {rate,waveMax} from '../game/economy'
import { producerImpact } from '../game/disruption'
import { rosterLimit, GROWTH_SLOTS, campLevy } from '../game/muster'
import { doctrine, census } from '../game/doctrine'
import { careName, majorMode } from './aid'
import { detail, say, t, zh } from '../i18n'
import { townName } from './frontierText'
export { say }

// Numbers here describe current rules and actual buildings. Use these same short
// forecasts on the ground, on the interaction strip and in the remote choices.
export const battleClock = (f: Frame) =>
  clock(f.soloGrowth ? f.tick / 60 : Math.ceil(duration(f.size) - f.tick / 60))
export const pct = (value: number) => Math.round(100 * value) + '%'
export const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ')
export function siteName(view: BasinView, i: number) {
  if (i < 0) return t('camp')
  const town = view.frontier?.towns.find(p => p.site === i)
  if (town) return townName(town)
  const site = view.sites[i]
  if (view.journey && site.name === 'wagon' && site.rescue) return say('Wagon camp', '马车营地')
  if (site.name !== 'outpost') return t(site.name)
  return site.x < MID.x ? say('West outpost','西岸哨所') : say('East outpost','东岸哨所')
}
const change = (a: number | string, b: number | string) => a === b ? String(a) : a + ' → ' + b
const has = (v:BasinView, s:Side, k:Building,except?:Structure) => v.buildings.some((b,i)=>
  b!==except && b.owner===s && b.kind===k && online(b) && !foreignHolding(v,s,b.site,i))
export {waveMax}
export function yardLimits(f:Frame, active:boolean, after?:boolean) {
  const { batch, reduced } = campLevy(!!f.basin?.journey?.memory)
  const paid = waveMax(f.size, active), first = active ? batch : reduced
  const wave = after === undefined ? paid : change(paid, waveMax(f.size, after))
  if (!f.growth) return join(say('Wave limit','每波上限'), String(wave))
  const arrivals = after === undefined ? first : change(first, after ? batch : reduced)
  return join(say('New ≤','扩军 ≤') + arrivals, say('Wave ≤','补员 ≤') + wave)
}
export const perMinute=()=>say('/min','/分')
export const rateChange=(size:number,from:number,to:number,short=false)=>
  (short?'':say('Recruitment ','征兵速度 '))+change(rate(size,from),rate(size,to))+(short?perMinute():say(' per min',' 人/分钟'))
export const capChange = (before:number, after:number) =>
  before === after ? '' : say('Army cap ', '兵力上限 ') + change(before, after)
export function trainingStatus(f:Frame,s:Side) {
  const v=f.basin!, team=v.teams[s], n=team.supply.active
  return join(!townRecruitment(v,s) && rateChange(f.size,n,n), say('Army cap ','兵力上限 ')+team.cap)
}
export const thresholdText = (f:Frame, s:Side, i:number) => {
  const v = f.basin!, flag = v.sites[i], n = v.teams[s].ground, h=f.heroes[s]
  const here = flag.inside?.[s] ?? 0
  return n ? join(say('Ground here ','地面兵已到 ')+here,say('Need ','至少 ')+captureNeeded(n)) :
    join(t('commander'), (h.hp && h.slot===-1 && dist2(flag,h)<=SITE_RADIUS**2 && !v.buildings.some(w=>{
      const e=edgeOf(w)
      return e && solid(w) && !(e.gate&&w.owner===s) && intersects(e,h,flag,13)
    }) ? '1' : '0') + '/1')
}
export function counter(k: Lineage):string {
  switch(k) {
    case 'industry': return say('Counter flyers · Tank or UFO','迎击飞兵 · 坦克或飞碟')
    case 'arcane': return say('Sustain your line · Wizard or dragon','治疗前排 · 巫师或巨龙')
    case 'savage': return say('Hunt archers · Troll or titan','追杀弓手 · 巨魔或泰坦')
    case 'modern': return say('Shell forts · Screen the tank','炮击要塞 · 掩护坦克')
    case 'alien': return say('Beam through lines · Avoid rifle fire','光束贯穿队列 · 避开火枪')
    case 'magic': return say('Wizard wards blunt enemy fire','巫师屏障减轻远程伤害')
    case 'mythic': return say('Burn packed melee · Beware bows','焚烧密集步兵 · 提防弓手')
    case 'horde': return say('Break screens and overrun archers','击破前排，压制弓手')
    case 'monster': return say('Crush clusters · Vulnerable to kiting','粉碎密集部队 · 怕敌人游击')
    case 'plating': return say('Troops take 15% less damage','士兵受到的伤害降低 15%')
    case 'ferocity': return say('Below 70% HP · +28% troop damage','士兵生命低于 70% 时伤害提高 28%')
    case 'enchant': return say('Wider shells and empowered spells','炮击范围扩大，强化法术')
  }
}
function rangeShare(f:Frame,s:Side,reverse=false){
  const team=f.basin!.teams[s]
  if(team.era<2)return say('Bows','弓手')+' '+change(pct(archerShare(reverse)),pct(archerShare(!reverse)))
  const {total, counts}=census(f,s)
  const ordinary = total - (team.legend ? counts.get(LEGEND_TROOP[team.legend.id]) ?? 0 : 0)
  // Forecast the live target, including branch weapons and rounding in small armies.
  if(ordinary<3)return say('Ranged target +7 pts','远程兵目标占比 +7%')
  const forecast=(range:boolean)=>[...doctrine(team,workingTech(f.basin!,s),ordinary,range)]
     .reduce((n,[k,c])=>n+Number(TYPES[k].job==='support')*c,0)
  return say('Support target','远程支援目标')+' '+change(forecast(reverse),forecast(!reverse))
}
export function effect(f:Frame,s:Side,k:Building, short=false) {
  const v=f.basin!, team=v.teams[s], base=f.growth ? rosterLimit(team.era, team.muster) : f.size
  const active=has(v,s,k), twice=active && !['gate','tower','wall','fort','castle','bastion','barracks'].includes(k)
  const done=say('Already active','效果已生效')
  switch(k) {
    case 'barracks':
      return say('Nearby soldiers hit harder and take less damage','附近士兵攻防提升')
    case 'training':
      if (townRecruitment(v,s)) return twice ? done : say('More ranged troops from Era II','时代 II 起增训远程兵')
      return join(rateChange(f.size,team.supply.active,team.supply.active+1,short),
        !twice && capChange(team.cap, f.growth ? Math.min(GROWTH_SLOTS,base+extraSlots(base)) : base+extraSlots(base)))
    case 'range':
      return twice ? done : join(rangeShare(f,s), !short && (team.era<2?say('Train gradually from II','时代 II 起逐步训练'):say('Shifts melee training to ranged','逐步把近战训练名额转为远程')))
    case 'smith':
      return team.gear === 2 ? say('Masterwork equipped','已装备精良武具') : team.gear === 1 ?
        say('Masterwork weapons and armor','全军换装精良武具') : say('Equip weapons and armor','全军换装铠甲与武器')
    case 'yard': return townRecruitment(v,s) ? say('Recruit in towns','在城镇招募') : yardLimits(f, active, true)
    case 'wall': return say('Blocks ground troops','阻挡地面部队')
    case 'gate': return say('Enclose this site','环绕据点筑墙')
    case 'tower': case 'bastion': case 'fort': case 'castle':
      return join(k==='fort' && say('Wall wings','附带两翼城墙'),say('Fire radius ','射程 ')+shotRange(k),
        k==='tower' && !!team.primary && towerText(team.primary, zh))
    default: return detail(k)
  }
}
// The keep allows only one watchtower, even after ordinary towns gain a second plot.
export const workshopLimit=(v:BasinView,site:number,era:number)=>
  v.sites[site]?.name==='keep'?1:plotLimit(site,era)
export const slotLabel=(v:BasinView,site:number,era:number,n:number,fullHint=true)=>{
  const limit=workshopLimit(v,site,era), full=n>=limit
  const count=say('Building slots ','建筑地块 ')+n+'/'+limit
  return join(count,full&&say('Full','已满'),fullHint && v.sites[site]?.name!=='keep' && (site>=0&&era<2 ?
    say('Era III opens a second slot','时代 III 增至 2 个地块') :
    full?say('X beside a building to replace','在普通建筑旁按 X 改建'):limit-n===1?say('Last slot','仅剩 1 个名额'):''))
}
export function buildingAt(v:BasinView,p:Plot) {
  return p.action==='mend'||p.action==='restart' ? v.buildings[p.target]?.kind : BUILDINGS.find(k=>p.action===k)
}
export function reusesWorker(f:Frame,s:Side,old?:Structure) {
  const u=old && f.armies[s][old.worker]
  return !!(u?.hp && !u.group && u.kind && !(f.basin!.teams[s].pin && TYPES[u.kind].job==='support'))
}
// The contextual plot refreshes every 12 ticks. A squad can land
// between refreshes, so read the live crossing before any old plot block.
function ferryPreview(f: Frame, s: Side, p: Plot) {
  const v = f.basin!
  const team = v.teams[s]
  if (team.sailing) {
    const result = team.ferry > 0
      ? say('Boarding ', '登船中 ') + Math.ceil(team.ferry) + t('sec')
      : t('ferryGo')
    return {
      main: join(t('ferry'), t('squad') + ' ' + team.sailing),
      result,
      note: say('Hold the flag until departure', '出发前守住渡口'),
      blocked: result,
    }
  }
  const origin = departurePier(p, s)
  const plan = crossingPlan(v, s, f.armies[s], origin, undefined, false)
  const post = v.buildings[plan.post]
  const blocked = plan.reason === 'claim' ? say('Take the ferry flag', '占领渡口')
    : plan.reason === 'contested' ? t('contested')
    : plan.reason === 'slots' ? say('Recall a squad first', '请先召回一队')
    : plan.reason ? say('No free ground troops on this bank', '本岸没有可用的地面士兵') : ''
  const result = blocked || join(
    say('Est. party ', '预计小队 ') + plan.party.length + ' → ' + (origin === 0 ? say('East bank', '东岸') : say('West bank', '西岸')),
    post ? say('Raid ', '突袭') + t(post.kind) : say('Guard landing', '守住落点'),
  )
  return {
    main: join(t('sail'), FERRY_TIME + t('sec')),
    result,
    note: blocked ? '' : post
      ? say('Hold the ferry · Keep the target in sight', '守住渡口 · 保持目标在视野内')
      : say('Gather at pier · Hold ferry to board', '先到码头集结 · 登船前守住渡口'),
    blocked,
  }
}

export function preview(f:Frame,s:Side,p:Plot) {
  if (p.action === 'sail') return ferryPreview(f, s, p)
  const v=f.basin!, a=p.action, team=v.teams[s], k=buildingAt(v,p)
  const title= (a==='mend'||a==='restart') && k ? t(a)+' '+t(k) : t(a)
  const salvage=PRIZES.some(x=>x===a)
  const old=p.replaces!==undefined?v.buildings[p.replaces]:undefined
  const reuse=reusesWorker(f,s,old)
  const drop = salvage && v.loot.find(l=>l.id===p.target)
  const occupied = drop && p.blocked==='full'
  if(occupied) {
    const majorSlot=reservedMajor(drop) && team.major>=0
    const asset=f.armies[s][team.major]?.kind
    const reason=majorSlot ? join(say('Major slot taken','主力名额已用'),asset && t(asset)) :
      team.asset ? join(say('Loot slot taken','战利品名额已用'),t(team.asset)) : say('Crew already recovering loot','正回收另一件战利品')
    const available=!team.asset&&!v.loot.some(l=>l.owner===s)&&discoverable(v,s,f.tick,drop)
    return {main:title,result:reason,note:available?say('V · Study instead','按 V 可改为研究'):majorSlot?say('One major at a time','主力同时只能有一名'):say('One item at a time','同时仅能持有一件'),blocked:reason}
  }
  const target=k&&serviceAction(a) ? v.buildings[p.target] : null
  const blocked = p.blocked==='unsafe'&&target ? join(say('Wait for safety','等待安全'),Math.ceil(serviceDelay(target))+t('sec'))
    : p.blocked ? t(p.blocked)
    : drop && !recoveryCrew(team,drop) ? t('noCrew')
    : (k || (salvage&&!drop)) && !team.available && !reuse ? t('noCrew') : ''
  if(a==='removePlot'&&old) {
    const loss=old.hp&&online(old)?lossText(f,s,old.kind,old):say('Abandon this plot','放弃当前地块')
    return {main:join(t('removePlot'),t(old.kind),say('Free 1 slot','腾出 1 个名额')),result:join(loss,old.kind==='gate'&&say('All walls and gates removed','同时拆除整圈城防')),
      note:say('F confirms · X cancels','按 F 确认拆除 · 按 X 取消'), blocked:''}
  }
  const site=target?.site??p.target
  const duration=k?buildTime(k):salvage?RECOVERY_TIME:0
  const travel=(k || salvage) && say('+ travel','+ 路程')
  const main = join(title, (k || salvage) && t('crewCost'), duration>0 && duration+t('sec'),travel)
  let result=k ? effect(f,s,k,true) : detail(a)
  if(a==='mend' && target?.kind==='training' && online(target)) result=townRecruitment(v,s)
    ? trainingStatus(f,s) : say('Already recruiting · Rate unchanged','训练营运作中 · 征兵速度不变')
  let note = ''
  if(a==='gate'){
    const circle=layout(site,s)!
    result=join(say('Gates ','城门 ')+circle.gates.length+' × '+segmentHP(true,team.era)+' '+t('hp'),
       say('Walls ','墙段 ')+(circle.edges.length-circle.gates.length)+' × '+segmentHP(false,team.era)+' '+t('hp'),
       say('Green gates pass allies · Roads cut in gold','绿门友军可过 · 黄墙截断道路'))
  }
  if (a==='rally') {
    result=join(siteName(v,team.waveSite)+' → '+siteName(v,p.target),say('Up to half a wave if safe','安全时最多半波增援'))
  } else if (salvage) {
    note=join(a==='egg'?t('dragon'):a==='salvage'?t('tank'):a==='survivors'?t('orc'):t('pressE'),say('Protect crew or lose time','保护回收人员，避免中断'),['egg','salvage'].includes(a)?say('Uses both slots','占用战利品和主力名额'):say('Uses the loot slot','占用战利品名额'))
  } else if (k && ECONOMY.some(x=>x===a)) {
    const current=structuresAt(v,s,site).length
    note=old?join(say('Replace ','替换')+t(old.kind),online(old)&&lossText(f,s,old.kind,old),old.kind==='gate'&&say('Remove entire perimeter','拆除整圈城防'),say('X cancels','X 取消')):
      join(siteName(v,site),slotLabel(v,site,team.era,current,false), !!v.empire && say('F · Review','F · 查看建造选项'))
  } else if (target) {
    note=join(siteName(v,site), (a==='mend'||a==='restart') && say('Health ','生命值 ')+change(Math.ceil(target.hp),target.max))
  }
  if(k && careName(k) && a!=='mend') result=join(result,say('Care for ','休整 · ')+careName(k))
  return { main, result, note:blocked||note, blocked }
}
export function workText(f:Frame,b:Structure) {
  const u=f.armies[b.owner][b.worker], k=b.upgrade??b.kind
  const work=b.work??b.progress, rate=u?.kind==='builder'?BUILDER_RATE:1
  const secs=Math.ceil((1-work)*buildTime(k)/rate)
  const wait=b.clear&&(b.upgrade||(b.stalled&&b.scar)) ? say('Wait for safety ','等待安全 ')+Math.ceil(b.clear)+t('sec') : b.down>0 ? Math.ceil(b.down)+t('sec') : b.worker<0 ? t('noWorkers') :
    b.stalled ? (u&&dist2(u,b)>(buildingRadius(b.kind)+30)**2 ? say('En route','赶路中') : say('Under attack','遭袭暂停')) :
    (rate>1?t('builder'):say('Crew','施工'))+' ~'+secs+t('sec')
  return join(t(k),pct(work),wait)
}

export function majorText(f:Frame,s:Side) {
  const v=f.basin!, team=v.teams[s], slot=team.major
  if(slot>=0) {
    const u=f.armies[s][slot]
    if (u?.kind && TYPES[u.kind].major) {
      const hp=f.heroes[s].slot===slot?f.heroes[s].hp:u.hp
      return join(say('Your ','我方')+t(u.kind)+' '+pct(hp/TYPES[u.kind].hp),slot===team.assetSlot&&say('Captured','缴获'),majorMode(f,s,u.kind,hp))
    }
  }
  if (!team.path) return ''
  const name=t(majorFor(team.path))
  if (team.native) return join(name,say('Fallen · No replacement','已阵亡 · 不可补充'))
  if(v.loot.some(l=>l.owner===s && reservedMajor(l))) return join(name,say('Recovery pending','正在回收主力'))
  return join(name,team.crew>=0?say('Auto-deploy in IV','时代 IV 自动出战'):say('Waiting for eligible crew','等待可用乘员'))
}

export function lossText(f: Frame,s: Side,k:Building,except?:Structure) {
  if (['range','yard'].includes(k) && has(f.basin!,s,k,except)) return say('Backup online','仍有同类设施运作')
  switch(k) {
    case 'training': {
      const v=f.basin!, team=v.teams[s], n=team.supply.active
      // A live demolition preview and an already-applied loss refer to
      // different frames. Never subtract another site from a loss receipt.
      if (townRecruitment(v,s)) {
        if (except && has(v,s,k,except)) return say('Backup online','备用训练营仍在运作')
        return join(say('Army cap unchanged','兵力上限不变'),String(team.cap))
      }
      if (!except) return trainingStatus(f,s)
      const loss=producerImpact(v,f.size,f.reserves[s],v.buildings.indexOf(except))
      if (loss?.backup) return say('Backup online','备用训练营仍在运作')
      if (!loss?.rate) return say('Recruitment unchanged','征兵速度不变')
      return join(rateChange(f.size,n,n-1),
        !!loss.cap && capChange(...loss.cap))
    }
    case 'range': return rangeShare(f,s,true)
    case 'yard': return townRecruitment(f.basin!,s) ? say('Town recruitment unchanged','城镇招募不变') : yardLimits(f, true, false)
    case 'tower': case 'bastion': case 'fort': case 'castle': return say('Fire lost · Radius ','失去火力 · 射程 ')+shotRange(k)
    case 'smith': return has(f.basin!,s,k,except) ? say('Lose masterwork gear','失去精良武具') : say('Lose forged gear','失去锻造武具')
    case 'barracks': return say('Lose local protection','失去当地防护')
    default: return say('Road opened','通道已开放')
  }
}
