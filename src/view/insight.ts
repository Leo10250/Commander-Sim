import {
  BUILDER_RATE, BUILDINGS, COMMIT_TICKS, ECONOMY, FERRY_TIME, PRIZES, RECOVERY_TIME, SMITH_INTERVAL,
  TYPES, archerShare, extraSlots, isProject, majorFor,
  type BasinView, type Building, type Plot, type Project, type Structure,
} from '../game/content'
import { departurePier, serviceAction,serviceDelay, buildingRadius, plotLimit,structuresAt,SITE_RADIUS, buildTime, captureNeeded, online, shotRange, techLevel, workingTech } from '../game/map'
import { discoverable,reservedMajor,recoveryCrew } from '../game/discoveries'
import { crossingPlan } from '../game/ferry'
import { MID, dist2, type Frame, type Side } from '../game/model'
import {layout,segmentHP,edgeOf,intersects,solid} from '../game/rampart'
import {rate,waveMax} from '../game/economy'
import { baseLimit, FIRST_BATCH, FIRST_REDUCED } from '../game/muster'
import { doctrine, census } from '../game/doctrine'
import { careName, majorMode } from './aid'
import { detail, t, zh } from '../i18n'

// Numbers here describe current rules and actual buildings. Use these same short
// forecasts on the ground, on the interaction strip and in the remote choices.
export const say = (en: string, cn: string) => zh ? cn : en
export const pct = (value: number) => Math.round(100 * value) + '%'
export const join = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ')
export const siteName = (view: BasinView, i: number) => i < 0 ? t('camp') : view.sites[i].name==='outpost'
  ? (view.sites[i].x<MID.x?say('West outpost','西岸哨所'):say('East outpost','东岸哨所')) : t(view.sites[i].name)
const change = (a: number | string, b: number | string) => a === b ? String(a) : a + ' → ' + b
const has = (v:BasinView, s:Side, k:Building,except?:Structure) => v.buildings.some(b=> b!==except && b.owner===s && b.kind===k && online(b))
export {waveMax}
export function yardLimits(f:Frame, active:boolean, after?:boolean) {
  const paid = waveMax(f.size, active), first = active ? FIRST_BATCH : FIRST_REDUCED
  const wave = after === undefined ? paid : change(paid, waveMax(f.size, after))
  if (!f.growth) return join(say('Wave limit','每波上限'), String(wave))
  const arrivals = after === undefined ? first : change(first, after ? FIRST_BATCH : FIRST_REDUCED)
  return join(say('New ≤','扩军 ≤') + arrivals, say('Wave ≤','补员 ≤') + wave)
}
export const perMinute=()=>say('/min','/分')
export const rateChange=(size:number,from:number,to:number,short=false)=>
  (short?'':say('Recruitment ','征兵速度 '))+change(rate(size,from),rate(size,to))+(short?perMinute():say(' per min',' 人/分钟'))
export const thresholdText = (f:Frame, s:Side, i:number) => {
  const v = f.basin!, flag = v.sites[i], n = v.teams[s].ground, h=f.heroes[s]
  const here = flag.inside?.[s] ?? 0
  return n ? join(say('Ground here ','地面兵已到 ')+here,say('Need ','至少 ')+captureNeeded(n)) :
    join(t('commander'), (h.hp && h.slot===-1 && dist2(flag,h)<SITE_RADIUS**2 && !v.buildings.some(w=>{
      const e=edgeOf(w)
      return e && solid(w) && !(e.gate&&w.owner===s) && intersects(e,h,flag,13)
    }) ? '1' : '0') + '/1')
}
export function counter(k: Project):string {
  switch(k) {
    case 'foundry': return say('Counter flyers · Tank or UFO','迎击飞兵 · 坦克或飞碟')
    case 'sanctuary': return say('Sustain your line · Wizard or dragon','治疗前排 · 巫师或巨龙')
    case 'lodge': return say('Hunt archers · Troll or titan','追杀弓手 · 巨魔或泰坦')
    case 'factory': return say('Shell forts · Screen the tank','炮击要塞 · 掩护坦克')
    case 'observatory': return say('Beam through lines · Avoid rifle fire','光束贯穿队列 · 避开火枪')
    case 'mageTower': return say('Wizard wards blunt enemy fire','巫师屏障减轻远程伤害')
    case 'roost': return say('Burn packed melee · Beware bows','焚烧密集步兵 · 提防弓手')
    case 'warCamp': return say('Break screens and overrun archers','击破前排，压制弓手')
    case 'lair': return say('Crush clusters · Vulnerable to kiting','粉碎密集部队 · 怕敌人游击')
    case 'plating': return say('Troops take 15% less damage','士兵受到的伤害降低 15%')
    case 'ferocity': return say('Below 70% HP · +28% troop damage','士兵生命低于 70% 时伤害提高 28%')
    case 'enchant': return say('Wider shells and empowered spells','炮击范围扩大，强化法术')
  }
}
function rangeShare(f:Frame,s:Side,reverse=false){
  const team=f.basin!.teams[s]
  if(team.era<2)return say('Bows','弓手')+' '+change(pct(archerShare(reverse)),pct(archerShare(!reverse)))
  const {total}=census(f,s)
  // Forecast the live target, including branch weapons and rounding in small armies.
  if(total<3)return say('Ranged target +7 pts','远程兵目标占比 +7%')
  const forecast=(range:boolean)=>[...doctrine(team,workingTech(f.basin!,s),total,range)]
     .reduce((n,[k,c])=>n+Number(TYPES[k].job==='support')*c,0)
  return say('Support target','远程支援目标')+' '+change(forecast(reverse),forecast(!reverse))
}
export function effect(f:Frame,s:Side,k:Building, short=false) {
  const v=f.basin!, team=v.teams[s], base=f.growth ? baseLimit(team.era) : f.size
  const active=has(v,s,k), twice=active && !['gate','tower','wall','fort','castle','bastion','barracks'].includes(k)
  const done=say('Already active','效果已生效')
  switch(k) {
    case 'barracks':
      return rateChange(f.size,team.supply.active,team.supply.active+1,short)
    case 'training':
      return twice ? done : join(say('Field cap','在场上限')+' '+change(team.cap,base+extraSlots(base)),!short && say('No instant recruits · Fills on waves','不会直接获得新兵，按波次补充'))
    case 'range':
      return twice ? done : join(rangeShare(f,s), !short && (team.era<2?say('Train gradually from II','时代 II 起逐步训练'):say('Shifts melee training to ranged','逐步把近战训练名额转为远程')))
    case 'smith':
      return twice ? done : (short?say('Attack interval ','攻击间隔 '):say('Troop attack interval ','士兵攻击间隔 '))+change('100%',pct(SMITH_INTERVAL))
    case 'yard': return yardLimits(f, active, true)
    case 'wall': return say('Blocks ground troops','阻挡地面部队')
    case 'gate': return say('Enclose this site','环绕据点筑墙')
    case 'tower': case 'bastion': case 'fort': case 'castle':
      return join(k==='fort' && say('Wall wings','附带两翼城墙'),say('Fire radius ','射程 ')+shotRange(k))
    default: return join(detail(k), !short && isProject(k) && counter(k))
  }
}
export const slotLabel=(site:number,era:number,n:number,fullHint=true)=>{
  const limit=plotLimit(site,era), full=n>=limit
  const count=say('Building slots ','普通建筑名额 ')+n+'/'+limit
  return join(count,full&&say('Full','已满'),fullHint && (site>=0&&era<2 ?
    full?say('Era III opens a second slot','时代 III 增至 2 个名额'):say('Choose one · Second slot in III','本次限选一座，时代 III 再开放一个名额') :
    full?say('X beside a building to replace','在普通建筑旁按 X 改建'):limit-n===1?say('Last slot','仅剩 1 个名额'):''))
}
export const landmarkRule=(phase:number)=>join(
  [say('Family locks at start','开工锁定文明主系'),say('Branch locks at start','开工锁定终极分支'),say('Technique locks at start','开工锁定辅修科技')][phase],
  say('Separate slot','不占普通建筑名额'))

export const commitLabel = () => say('Change within ', '可改选 ')+COMMIT_TICKS/60+t('sec')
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
    note: blocked ? '' : say('Gather at pier · Hold ferry to board', '先到码头集结 · 登船前守住渡口'),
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
  if(a==='mend' && target?.kind==='barracks' && online(target)) result=say('Already recruiting · Rate unchanged','兵营运作中 · 征兵速度不变')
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
  } else if (isProject(a)) {
    note=join(siteName(v,p.target),landmarkRule(team.phase),commitLabel())
  } else if (k && ECONOMY.some(x=>x===a)) {
    const current=structuresAt(v,s,site).length
    note=old?join(say('Replace ','替换')+t(old.kind),online(old)&&lossText(f,s,old.kind,old),old.kind==='gate'&&say('Remove entire perimeter','拆除整圈城防'),say('X cancels','X 取消')):
      (a==='gate'?join(siteName(v,site),slotLabel(site,team.era,current,false)):'')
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
  if (team.phase<2) return join(name,say('Finish the landmark','建成地标后筹备'))
  if(workingTech(v,s)<2) return join(name,t('powerLost'))
  return join(name,team.crew>=0?say('Auto-deploy in IV','时代 IV 自动出战'):say('Waiting for eligible crew','等待可用乘员'))
}

export function lossText(f: Frame,s: Side,k:Building,except?:Structure) {
  if (['training','range','smith','yard'].includes(k) && has(f.basin!,s,k,except)) return say('Backup online','仍有同类设施运作')
  switch(k) {
    case 'training': {
      const base=f.growth ? baseLimit(f.basin!.teams[s].era) : f.size
      return join(say('Field cap','在场上限'),change(base+extraSlots(base),base))
    }
    case 'range': return rangeShare(f,s,true)
    case 'yard': return yardLimits(f, true, false)
    case 'tower': case 'bastion': case 'fort': case 'castle': return say('Fire lost · Radius ','失去火力 · 射程 ')+shotRange(k)
    case 'smith': return say('Normal troop attack interval','士兵攻速恢复常规水平')
    case 'barracks': {
      const q=f.basin!.teams[s].supply
      return except && online(except) ? rateChange(f.size,q.active,Math.max(0,q.active-1)) :
        q.change && q.change.to<q.change.from && f.tick-q.change.at<180?
          rateChange(f.size,q.change.from,q.change.to):say('Recruitment paused here','这里停止征兵')
    }
    case 'plating': return say('15% armor bonus lost','已失去 15% 减伤')
    case 'ferocity': return say('Wounded troops lose +28% damage','受伤士兵失去 28% 增伤')
    case 'enchant': return say('Shell and spell bonuses lost','炮击与法术强化暂停')
    default: return techLevel(k) ? t('powerLost') : say('Road opened','通道已开放')
  }
}
