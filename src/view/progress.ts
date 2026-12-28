import { details as legendDetails } from './legendDetails'
import { findButton } from './finds'
import { aftermathText } from './aftermath'
import {Signals} from './signals'
import {thumbnail} from './scenery'
import { portrait,omen } from './weather'
import { BITE_SECONDS, tide, tier } from '../game/raids'
import { giantHealth } from '../game/giants'
import { threatSize } from '../game/threat'
import { localEncounter } from '../game/calendar'
import { PATHS, LANDMARKS, FINALS, ECONOMY, isProject, BUILDINGS, ERAS, FAMILIES, MILESTONES, TECHNIQUES, TYPES, majorFor, type ProjectOrder, type TeamView } from '../game/content'
import { projectOrder, activeTechnique, nearEdit,structuresAt,town,plotLimit,buildTime, choices, nextProjects, remotePlots, techLevel, workingTech } from '../game/map'
import { CAMPS, clamp, dist2, foe, type Frame, type Side } from '../game/model'
import { detail, t } from '../i18n'
import { numerals, progressText, worldNames } from './basinFX'
import { danger, guidance, winText } from './guidance'
import { rateChange, landmarkRule,commitLabel, counter, join, lossText, majorText, pct, preview, say, siteName, workText, yardLimits } from './insight'
import { baseLimit } from '../game/muster'
import { hornInterval } from '../game/skillRules'
import { layout } from '../game/rampart'
import { planInset } from './ramparts'
import { census } from '../game/doctrine'
import {careSite,careName,occupants,majorService} from './aid'
import { icon } from './icons'

export const progressMarkup = () => `
  <div class="development">
    <section class="era-panel plate">
      <div class="era-medal"></div>
      <div class="era-title"><b id="era-name"></b><span id="points"></span></div>
      <div class="progress-meter"><i></i></div>
      <span id="era-next"></span><b id="path"></b>
    </section>
    <section id="lineage" hidden></section>
    <div id="local-updates">
      <button id="project" data-office="tech"></button>
      <span id="major"></span>${findButton()}<span id="advantage"></span><span id="modernizing"></span><span id="gain"></span>
    </div>
    <div class="lesson" hidden><span></span><button data-act="skipTip" title="${t('skipTip')}" aria-label="${t('skipTip')}">${icon('charge')}</button></div>
  </div>
  <div class="mission">${icon('hold')}<span>${winText()}</span></div>
  <section class="world-panel">
    <div class="world-time plate"><canvas class="sky" width="32" height="24"></canvas><span id="stage"></span><div class="timer"></div></div>
    <div class="global" hidden role="status">
      <canvas width="28" height="28" aria-hidden="true"></canvas><b></b><strong></strong>
      <div class="crisis" hidden aria-live="off">
        <em></em><small></small><div class="crisis-bar" aria-hidden="true"><i></i></div>
      </div>
      <span></span>
    </div>
    <button id="threatened" data-office="risk" hidden></button><span id="opponent" hidden></span>
  </section>
  <div class="interactions">
    <button id="survey" class="plate" hidden></button>
    <div id="choices" class="plate" hidden></div>
    <button class="plate" data-act="edit" hidden><kbd>X</kbd><span></span></button>
    <button class="context plate" data-act="interact" hidden><kbd>F</kbd><canvas id="defense-map" width="224" height="176" aria-label="${say('Wall plan and roads','城防布局与道路')}" hidden></canvas><span><b></b><small></small><em></em></span></button>
  </div>
  <div id="advance" role="status" class="plate" hidden><i></i><b></b><span></span></div>
`
const local = (s:Side) => t(s?'red':'blue')
const unlocks = (era:number) => [
  '', say('Archers, builders & shields','弓手、工兵与盾兵'),
  say('Cavalry, siege & branches','骑兵、攻城与终极分支'),
  say('Major deployment & outside techniques','主力出战与外系科技')
][era]
const instruction = (state: TeamView) => [
  say('Choose a family','选择主系'),
  say('Choose a branch','选择分支'),
  say('Optional technique','可辅修科技'),
][state.phase]
const held = (state: TeamView, technique:boolean) => [
  state.primary && t(state.primary),
  state.path && t(state.path),
  state.secondary && (technique?'+ ':'')+t(TECHNIQUES[FAMILIES.indexOf(state.secondary)])+
    (technique?'':state.phase===3?say(' (offline)','（停用）'):say(' (building)','（在建）')),
].filter(Boolean).join(' · ')
const fresh = (now:number,at:number,within=185) => at>0 && now>=at && now-at<within

export function eventNotice(f: Frame, s: Side) {
  const v = f.basin, ev = v?.event
  if (!v || !ev) return
  const point = ev.points[s] ?? ev.points[0]
  const countdown = Math.ceil(ev.left) + t('sec')
  const location = ev.name === 'giants' ? say('Mid bridge', '中央桥') :
    ev.name === 'boss' || ev.name === 'freeze' ? say('River', '河道') :
    ev.name === 'merchant' ? say('Trade road', '商道') : ev.name === 'eruption' ? say('Marked vents', '喷发区') :
    ev.name === 'blood' ? say('River & flanks', '河道与两翼') : point ? t(point.y < 930 ? 'north' : 'south') : say('Both banks', '两岸')
  const name = ev.name === 'blood' && ev.active && ev.left > ev.duration - 5 ? say('Blood Moon rises', '血月降临') : t(ev.name)
  const remaining = (unit: string) => v.creatures.reduce((sum, u) => sum + Number(u.hp > 0 && u.kind === unit), 0)
  const size = threatSize(f, ev)
  const band = f.growth && !ev.active && ev.name !== 'merchant' && say('Threat ', '威胁 ') + (tier(size) + 1) + '/3'
  let title = name, response = detail(ev.name)
  let meter: { label:string; value:string; fraction:number; urgent?:boolean } | undefined
  if (ev.name === 'blood') {
    const zombies = ev.active ? remaining('zombie') : tide(size) * 2
    const horde = say('Horde ', '尸群 ') + zombies
    title = f.growth ? say(`${name} (${horde})`, join(name, horde)) : join(name, horde)
    if (!ev.active) response = say('Hunt callers to stop reinforcements', '击杀召尸者，阻止增援')
    else {
      let count = 0, soonest = BITE_SECONDS
      for (const q of v.bites) if (q.side === s) {
        count++
        soonest = Math.min(soonest,q.left)
      }
      const callers = remaining('caller')
      if (count) {
        meter = {
          label:say(`Bitten ${count}`,`我军感染 ${count} 人`),
          value:say('Turns in ','最快尸变 ')+Math.ceil(soonest)+t('sec'),
          fraction:soonest/BITE_SECONDS,
          urgent:true,
        }
        response=callers ? say('Bash the biter with Q or kill its caller','按 Q 盾击感染源，或击杀对应召尸者') :
          say('Use a ward to save the bitten','用结界救下伤员')
      } else {
        response = callers ? say(`Slay callers (${callers}) to scatter packs`, `击杀召尸者（余 ${callers}）驱散尸群`) :
          zombies ? say('Hordes retreating','尸群正在溃退') : say('Horde defeated','尸群已清除')
      }
    }
  } else if (ev.name === 'giants') {
    if (!ev.active) response=say('1 Regroup · Pull back from the bridge','按 1 集结，撤离中央桥')
    else {
      let alive=0, hp=0
      for (const m of v.creatures) if (m.kind==='colossus' && m.hp) {
        alive++
        hp+=m.hp
      }
      // Dead mobs leave the snapshot. Use the original pair as denominator,
      // including when reconnecting after the first giant falls.
      const fraction=clamp(hp / (2*giantHealth(size,ev.stage)),0,1)
      const eligible=!!((ev.giantCredit??0) & (1<<s))
      meter={
        label:say(`Giants ${alive}/2`,`巨人 ${alive}/2`),
        value:say('HP ','总生命 ')+Math.ceil(100*fraction)+'%',
        fraction,
      }
      response=!alive ? say('Bridge clear · Retake the keep','桥面已清空 · 夺回要塞') :
        eligible ? say('Focus together +85% · Clear both for a 25s ward','双方集火 +85% · 全歼可获 25 秒结界') :
        say('Deal 12% to either for a ward if both fall','对任一巨人造成 12% 伤害，全歼后获得结界')
    }
  } else if (ev.active && ev.name === 'freeze' && ev.left <= 9) response = t('thaw')
  else if (ev.active && ((ev.name === 'orcs' && !remaining('chief')) || (ev.name === 'boss' && !remaining('overlord'))))
    response = say('Threat repelled', '威胁已解除')
  return {
    when: f.growth && !ev.active ? say(`Incoming in ${countdown} (${location})`, join('预警', location, countdown)) :
      join(ev.active ? location : say('Incoming', '预警'), !ev.active && location, countdown),
    title,
    hint: join(band, response),
    meter,
  }
}

/** Tracks only presentation edges. The persistent HUD is re-derived from the
 * current snapshot, also on rejoin, language change and after tab suspension. */
export class Progress {
  private nodes = new Map<string,HTMLElement>()
  private root: HTMLElement
  private me:Side
  private frame?:Frame
  private options?:ProjectOrder[]
  private alternate?:ProjectOrder[]
  private opposition:string=''
  private until=0
  private signals:Signals
  private previous:Frame|undefined
  private showResult=''
  private resultUntil=0
  private lastInitial=-1
  private hornUntil=0
  constructor(root:HTMLElement,me:Side,order:(project:ProjectOrder)=>void) {
    this.root=root
    this.me=me
    this.signals=new Signals(root,me)
    this.element('#lineage').onclick=event=>{
      const v=this.frame?.basin
      const id=(event.target as Element).closest<HTMLElement>('[data-lineage]')?.dataset.lineage
      if(!v || !isProject(id) || !nextProjects(v.teams[me]).includes(id)) return
      order(projectOrder(v,-1,id))
    }
  }
  private lineage(team:TeamView, show:boolean) {
    const el=this.element('#lineage')
    el.hidden=!show
    if(!show) return
    const options=nextProjects(team)
    const key=options.join('/')+'/'+team.era
    if(el.dataset.options===key) return
    el.dataset.options=key
    const title=[say('Choose a civilization','选择文明'),say('Choose a branch','选择进化分支'),say('Add a technique','选择辅修科技')][team.phase]
    const buttons=options.map(k=>{
      const house=LANDMARKS.findIndex(x=>x===k)
      const path=PATHS[FINALS.findIndex(x=>x===k)]
      const accent=house>=0?FAMILIES[house]:path?team.primary:FAMILIES[TECHNIQUES.findIndex(x=>x===k)]
      const name=house>=0?t(FAMILIES[house]):path?t(path):t(k)
      const perk=house>=0?[
        say('Knights & rifles','骑士与火枪手'),say('Mages & healers','法师与治疗师'),say('Orcs & beasts','兽人与战兽')
      ][house]:path?'IV · '+t(majorFor(path)):t(accent!)
      return `<button data-lineage="${k}" data-house="${accent}" title="${t(k)} · ${detail(k)}">
        ${thumbnail(k,this.me,team.era)}<b>${name}</b><span>${perk}</span><i>›</i></button>`
    }).join('')
    el.innerHTML=`<header><b>${title}</b><small>${say('Build at camp','主营建造')}</small></header>${buttons}`
  }
  private element(key:string) {
    let el=this.nodes.get(key)
    if (!el) { el=this.root.querySelector<HTMLElement>(key)!;this.nodes.set(key,el) }
    return el
  }
  private put(key:string,value:string,hide=false) {
    const el=this.element(key)
    if(el.textContent!==value) el.textContent=value
    if(hide && el.hidden===!!value) el.hidden=!value
  }
  projects(open:boolean) {
    const f=this.frame, box=this.element('#choices')
    if(!open || !f?.basin || !f.heroes[this.me].hp) {
      this.options=undefined
      this.alternate=undefined
      box.hidden=true
      this.element('.interactions').classList.remove('choosing')
      return
    }
    this.options=remotePlots(f.basin,this.me,f.heroes[this.me]).map(({target,action})=>projectOrder(f.basin!,target,action))
    const home=choices(f.basin,this.me,false).flatMap(({action,target})=>target===-1 && isProject(action)?[projectOrder(f.basin!,target,action)]:[])
    this.alternate=this.options[0] && this.options[0].target>=0 && home.length?home:undefined
    this.element('.interactions').classList.add('choosing')
    box.hidden=false
    this.drawOptions(f)
  }
  switchSite() {
    if(!this.frame || !this.options || !this.alternate)return
    const previous=this.options
    this.options=this.alternate
    this.alternate=previous
    this.drawOptions(this.frame)
  }
  project(index:number) { return this.options?.[index] }
  private drawOptions(f:Frame) {
    const opts=this.options
    if (!opts) return
    const s=this.me, v=f.basin!, team=v.teams[s]
    const valid=choices(v,s,false) // A physical replacement does not consume landmark space.
    const stale=opts.some(o=>!valid.some(p=>p.action===o.action&&p.target===o.target))
    const why = !f.heroes[s].hp?t('waitingReturn'):stale?t('changedSite'):
      workingTech(v,s)<team.phase?t(workingTech(v,s)===2?'techniqueLost':'powerLost'):
      team.phase===3?say('All landmarks built','全部地标已建成'):
      !opts.length?(team.phase>=team.era?
        join(say('Opens in','解锁于'),numerals[team.phase+1],t(ERAS[team.phase+1])) :
        say('Finish or repair the current landmark','请先完成或修复当前地标')):
      !team.available?t('noCrew'):''
    const head=opts.length&&!stale ? join(instruction(team),siteName(v,opts[0].target),t('crewCost'),buildTime(opts[0].action)+t('sec')+say(' + travel','另计路程')) : ''
    const prompt=join(why || (opts.length>0 && join(landmarkRule(team.phase),commitLabel())), say('Release F to cancel','松开 F 取消'))
    const other=this.alternate?.[0]
    const switcher=other ? `<button data-act="project-site" class="project-site"><kbd>Tab</kbd> → ${siteName(v,other.target)}</button>`:''
    const risk=opts[0]?.target>=0 && (team.phase===2?say('If lost, bonus pauses','失守会暂停加成'):say('If lost, training pauses','失守会暂停训练'))
    const html=`<b>${head}</b><div class="options">${opts.map((p,i)=>
      `<button data-act="landmark" data-index="${i}" ${why?'disabled':''}><span><kbd>${i+1}</kbd> ${t(p.action)}</span>${thumbnail(p.action,s,team.era)}<strong>${detail(p.action)}</strong><small>${counter(p.action)}</small></button>`).join('')}</div><span>${prompt}</span>${switcher?`<div class="plot-switch">${risk?`<i>${risk}</i>`:''}${switcher}</div>`:''}`
    const el=this.element('#choices')
    if (el.dataset.content!==html) { el.innerHTML=html; el.dataset.content=html }
  }
  private compare(f:Frame) {
    const box=this.element('#survey'), v=f.basin!, s=this.me, h=f.heroes[s]
    const team=v.teams[s], focus=team.focus, editing=team.editing
    const index=editing>=0 ? editing : nearEdit(v,s,h)
    const edit=this.element('[data-act=edit]')
    edit.hidden=!!this.options || index<0 || !h.hp
    if(!edit.hidden) {
      const current=v.buildings[index]
      this.put('[data-act=edit] span',editing>=0 ? join(t(current.kind),say('F here to remove or at a new plot to replace · X cancels','原地按 F 拆除，移至新地块按 F 改建 · X 取消')):
        join(t(current.kind),say('Replace or demolish','改建或拆除')))
    }
    if (this.options || !h.hp || (danger(f,s)&&editing<0)) { box.hidden=true;return }
    const plots=choices(v,s).filter(p=>ECONOMY.some(k=>k===p.action)||isProject(p.action))
    const closest=plots.filter(p=>dist2(p,h)<245**2).sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
    const building=v.buildings.filter(p=>!p.vacant&&p.owner===s&&dist2(p,h)<154**2&&ECONOMY.some(k=>k===p.kind)).sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
    const nearby=v.sites.findIndex(p=>town(p)&&p.owner===s&&dist2(p,h)<200**2)
    const site=index>=0 ? v.buildings[index].site : nearby>=0?nearby:closest?.target??building?.site??(dist2(h,CAMPS[s])<225**2?-1:undefined)
    if (site===undefined) { box.hidden=true;return }
    const occupied=structuresAt(v,s,site)
    const full=occupied.length>=plotLimit(site,team.era)
    const closing=site>=0&&v.sites[site].contested
    const header=join(siteName(v,site),occupied.length+'/'+plotLimit(site,team.era),
      closing?t('contested'):full?say('Full','已满'):!occupied.length&&site>=0&&team.era<2?say('Choose one','限选一座'):'')
    const aid=careSite(f,s)
    const service=aid&&aid.site===site&&join(t(aid.kind),occupants(aid),careName(aid.kind),
      !aid.beds?.closed&&say('Hold · 8s unhurt','驻守 · 8 秒不受击'))
    const tip=service || (full&&site>=0&&team.era<2?say('Second slot at III','时代 III 新增 1 位'):full?say('Replace','改建'):
      focus?say('Options','查看全部'):say('Build here','在此建造'))
    const html=`<kbd>B</kbd><b>${header}</b><small>${tip}</small>`
    box.dataset.office='near/'+site
    if(box.dataset.content!==html) {box.innerHTML=html;box.dataset.content=html}
    box.hidden=false
  }
  update(f:Frame) {
    const s=this.me,e=foe(s), v=f.basin!, team=v.teams[s], enemy=v.teams[e], h=f.heroes[s]
    const old=this.previous?.basin, last=old?.teams[s], other=old?.teams[e]
    this.frame=f
    if(!last || f.tick<(this.previous?.tick??0)) this.lastInitial=f.tick
    const era=team.era, ceil=MILESTONES[era+1], floor=MILESTONES[era]
    this.root.classList.toggle('in-combat',danger(f,s))
    this.root.dataset.era=String(era)
    if(!last||era!==last.era)this.element('.era-medal').innerHTML=thumbnail('capital',s,era)
    this.put('#era-name',progressText(v,s))
    this.put('#points',ceil ? team.points+' / '+ceil : say('Final era','最终时代'))
    this.element('.progress-meter').hidden=!ceil
    if(ceil) this.element('.progress-meter i').style.transform='scaleX('+clamp((team.points-floor)/(ceil-floor),0,1).toFixed(3)+')'
    const available=nextProjects(team).length && workingTech(v,s)===team.phase
    const direct=!!(available && !team.commitAt && h.hp && team.editing < 0)
    this.lineage(team,direct)
    const cue=available && !direct ? join(instruction(team), say('Hold F','长按 F')) : ''
    this.put('#era-next',ceil ? '→ '+t(ERAS[era+1])+' · '+(era===2 && team.path?t(majorFor(team.path)):unlocks(era+1)) : '')
    this.put('#path',held(team,!!activeTechnique(v,s)))
    const offline=v.buildings.find(b=>b.owner===s && !b.upgrade && techLevel(b.kind) && (!b.hp || b.down>0))
    const building=v.buildings.find(b=>b.owner===s && !b.vacant && (b.upgrade || b.hp&&b.progress<1) && techLevel(b.kind))??
      v.buildings.find(b=>b.owner===s && !b.vacant && (b.upgrade || b.hp&&b.progress<1))
    const loot=v.loot.find(l=>l.owner===s)
    const work=team.commitAt ? join(t('underway'),Math.max(0,(team.commitAt-f.tick)/60).toFixed(1)+t('sec'),say('Hold F to change','长按 F 改选')) :
      offline ? join(t(offline.kind),offline.down>0 ? Math.ceil(offline.down)+t('sec'):offline.progress<1?say('Restart in B','按 B 重建'):say('Repair in B','按 B 修复'),t(techLevel(offline.kind)===3?'techniqueLost':'powerLost')) :
      building ? join(building.span !== undefined && '№' + (building.span + 1), workText(f,building)) : loot ? join(t(loot.offer?.studying?loot.offer.kind:loot.kind),pct(loot.progress),loot.worker>=0?t('recovering'):t('noWorkers')) : ''
    this.put('#project',work || cue)
    this.element('#project').dataset.office=offline?'near/'+offline.site+'/service/'+v.buildings.indexOf(offline):building?'near/'+building.site+'/service/'+v.buildings.indexOf(building):loot?'open':'tech'
    this.element('#project').classList.toggle('choice',!!cue&&!work)
    const done=team.completion
    const show=team.phase>0&&(fresh(f.tick,team.advanceAt,720) || (done&&techLevel(done.kind)>0&&fresh(f.tick,done.at,720)))
    const roll=show&&!offline&&census(f,s)
    this.put('#modernizing',roll&&roll.total?join(say('Specialists','已转训的专属兵种'),
      roll.armed+'/'+roll.total,say('Z Army','Z 军队')):'')
    this.put('#major',majorText(f,s))
    this.put('#advantage',join(team.asset&&(team.assetSlot<0 || team.assetSlot!==team.major)&&join(t(team.research.loaded??team.asset),team.assetSlot<0&&t('pressE'))||'',
      h.buff>0&&say('Attack interval −','全军攻击间隔 −')+pct(1-hornInterval(team)),team.ward>0 && t('ward')+' '+Math.ceil(team.ward)+t('sec'),team.escort && t('escorted'),!!team.pin && t('pinnedCount')+' '+team.pinned))
    this.put('#gain',team.gain && fresh(f.tick,team.gainAt) ? t(team.gain) : '')
    const a=team.signals
    const lost=a.warned>=0 && f.tick-a.warned<260
    const endangered=a.risk>=0?v.buildings[a.risk]:undefined
    const major=f.armies[s][team.major]
    const critical=!major?.recovering&&a.critical>=0&&f.tick-a.critical<320&&major?.hp&&major.kind&&major.hp<=TYPES[major.kind].hp*.22
    const help=critical?majorService(f,s):undefined
    const alert=critical&&major.kind ? join(t(major.kind)+' '+pct(major.hp/TYPES[major.kind].hp),
      help?say('Critical · Lead to ','濒危 · 带回')+t(help.kind)+say(' · 2 Hold',' · 按 2 驻守'):say('Critical · 1 Regroup behind infantry','濒危 · 按 1 集结，步兵掩护')) :
      lost?say(`Heavy losses · ${a.losses} in 15s · 1 regroups the main force`,`战损严重 · 15 秒损失 ${a.losses} 人 · 按 1 集结主力`):''
    const interrupted=team.aid.interrupt>=0&&f.tick-team.aid.interrupt<180 && team.aid.interrupt>this.lastInitial
    const message=alert||endangered||interrupted||v.event&&!localEncounter(v.event.name)||this.root.classList.contains('constructing')?'':guidance.suggest(f,s)
    this.element('.lesson').hidden=!message
    this.put('.lesson span',message)
    this.put('#stage',join(say('World ','世界 ')+(v.stage+1),t(worldNames[v.stage])))
    const ev=v.event, announcement=eventNotice(f,s)
    this.element('.global').hidden=!ev
    if(ev && announcement) {
      const panel=this.element('.global')
      const minor=localEncounter(ev.name)
      this.put('.global b',announcement.when)
      this.put('.global strong',announcement.title)
      this.put('.global span',announcement.hint)
      const meter=announcement.meter
      const readout=this.element('.crisis')
      readout.hidden=!meter
      if(meter) {
        this.put('.crisis em',meter.label)
        this.put('.crisis small',meter.value)
        readout.classList.toggle('infected',!!meter.urgent)
        this.element('.crisis-bar i').style.transform='scaleX('+meter.fraction.toFixed(3)+')'
      }
      panel.classList.toggle('incoming',!ev.active)
      panel.classList.toggle('minor',minor)
      if(panel.dataset.event!==ev.name){
        panel.dataset.event=ev.name
        panel.style.setProperty('--omen',omen(ev))
        portrait(this.element('.global canvas') as HTMLCanvasElement,ev)
      }
    }
    const threatened=endangered??v.buildings.find((b,i)=>b.owner===s && b.hp && (b.down>0||v.creatures.some(m=>m.mark===i&&m.hp)||
      (b.hp<b.max && f.armies[e].some(u=>u.hp&&dist2(u,b)<165**2))))
    const rally=team.rally>=0 && team.waveSite<0 && f.wave[s]>0 && f.reserves[s]>0
    const crossing=enemy.squads[enemy.sailing-1]
    const raid=crossing&&join(say('Enemy at the ferry','敌军渡河'),enemy.ferry?Math.ceil(enemy.ferry)+t('sec'):say('Gathering','集结中'),say('Contest flag','争夺渡口'))
    this.element('#threatened').dataset.office=threatened?'near/'+threatened.site+'/service/'+v.buildings.indexOf(threatened):raid?'near/3':'supply'
    const lava=threatened&&ev?.name==='eruption'&&ev.active&&ev.points.some(p=>dist2(p,threatened)<210**2)
    this.put('#threatened',threatened?join('! '+siteName(v,threatened.site),t(threatened.kind),threatened.down>0?t('disabled'):pct(threatened.hp/threatened.max),
        lava?say('Avoid lava','避开熔岩'):say('Defend','速援')):raid?raid:rally?join(siteName(v,team.rally),say('Unsafe · Z routes','受阻 · Z 看改道')):'',true)
    const nextPoint=team.focus
    this.element('.context').hidden=!nextPoint || !h.hp
    if(nextPoint) {
      const hint=preview(f,s,nextPoint)
      const plan=nextPoint.action==='gate'?layout(nextPoint.target,s):null
      const map=this.element('#defense-map') as HTMLCanvasElement
      map.hidden=!plan
      if(plan){
        const key=plan.site+'/'+v.buildings.map(p=>p.hp>0?p.x:0).join()
        if(map.dataset.site!==key){map.dataset.site=key;planInset(map,plan,v)}
      }
      this.put('.context b',hint.main)
      this.put('.context small',hint.result)
      this.put('.context em',hint.note)
      const action=this.element('.context') as HTMLButtonElement
      action.classList.toggle('occupied',!!hint.blocked)
      action.disabled=!!hint.blocked
      const key=action.querySelector('kbd')!
      if(key.textContent!==(hint.blocked?'×':'F'))key.textContent=hint.blocked?'×':'F'
    }
    this.drawOptions(f)
    this.compare(f)
    const continuous=last&&other&&f.tick-(this.previous?.tick??0)<90
    const muster = f.growth && era > 0 && (era === 1 ? say('New arrivals at camp','主营开始扩军') :
      say('Base cap ','基础上限 ') + baseLimit(era))
    this.signals.update(f,this.previous,join(unlocks(era),muster,!!available&&say('Pick a path on the left','在左侧选择路线')))
    const unit=enemy.major>=0&&f.armies[e][enemy.major]?.kind
    const report = continuous && join(enemy.era>other.era&&progressText(v,e),
      !!enemy.legend && !other.legend && legendDetails(enemy.legend.id).name,
      enemy.research.when>other.research.when&&!!enemy.research.last&&t(enemy.research.last),
      unit&&enemy.majorState.deployed!==other.majorState.deployed&&TYPES[unit].major&&join(t(unit),say('Deployed','已出战')))
    if(report) { this.opposition=join(local(e),report); this.until=f.tick+225 }
    this.put('#opponent',f.tick<this.until?this.opposition:'',true)
    const finish=team.completion
    if (continuous && finish && finish.at>this.lastInitial && finish.at!==last.completion?.at) {
      const k=finish.kind
      const result=k==='training' ? say('Field cap ','在场上限 ')+last.cap+' → '+team.cap :
        k==='yard' ? (f.growth ? yardLimits(f,true) : say('Wave limit ','每波上限 ')+Math.ceil(f.size*.15)) : detail(k)
      this.showResult=join(finish.site!==undefined && siteName(v,finish.site), t(k),
        finish.span!==undefined && '№'+(finish.span+1), t(finish.repair?'repaired':'bonus'),result)
      this.resultUntil=f.tick+216
    }
    const delta=team.supply.change
    if (!delta || !fresh(f.tick,delta.at,148)) this.element('.team.'+(s?'red':'blue')+' .rate').classList.remove('flash')
    if(continuous && delta && delta.at>this.lastInitial && delta.at!==last.supply.change?.at) {
      const place=delta.site===-2?say('Multiple sites','多处据点'):siteName(v,delta.site)
      const effect=delta.to<delta.from ? say('Barracks offline','兵营停产') : say('Barracks active','兵营投产')
      this.showResult=join(place,effect,rateChange(f.size,delta.from,delta.to))
      this.resultUntil=f.tick+260
      const count=this.element('.team.'+(s?'red':'blue')+' .rate')
      count.classList.remove('flash')
      requestAnimationFrame(()=>count.classList.add('flash'))
    } else if(continuous && last.supply.active===team.supply.active && last && this.previous!.reserves[s] && !f.reserves[s]){
      this.showResult=say('Reserves empty · Recruiting · Build barracks for faster recovery','预备兵耗尽 · 正在征募新兵，建造兵营可加速')
      this.resultUntil=f.tick+215
    }
    const diverted = team.supply.detour
    if (continuous && diverted && diverted.at > this.lastInitial && diverted.at !== last.supply.detour?.at) {
      this.showResult = join(siteName(v, diverted.site),
        diverted.count + say(' via home', ' 人从主营出发'),
        say('~+','约多走 ') + diverted.seconds + t('sec'), say('Z Routes', 'Z 路线'))
      this.resultUntil = f.tick + 230
    }
    if (continuous && team.firstBow && !last.firstBow && this.resultUntil<=f.tick) {
      this.showResult=t('firstArchers')+' · '+say('Trained','已完成训练')
      this.resultUntil=f.tick+148
    }
    if (continuous && team.aftermath && team.aftermath.name!=='giants' && team.aftermath.at !== last.aftermath?.at && this.resultUntil<=f.tick) {
      this.showResult=aftermathText(f,s,true)
      this.resultUntil=f.tick+245
    }
    let notice=''
    if (team.note && fresh(f.tick,team.noteAt,170) && team.noteAt>this.lastInitial && !['nextEra','bonus','repaired','readyTech','earnedHorn','rankUp'].includes(team.note)) {
      const extra=team.action
      const lost=BUILDINGS.find(k=>k===extra)
      notice=join(t(team.note),!!extra&&t(extra),!!lost&&['lost','disabled'].includes(team.note)&&lossText(f,s,lost))
    }
    // Readiness is a client-visible transition. Recharging while the horn
    // cools or a soldier is controlled must never consume another message.
    const canBlow=!!h.hp && !h.back && !h.horn && team.horn>=100
    const prior=this.previous?.heroes[s]
    if(!continuous || !canBlow) this.hornUntil=0
    else if(prior && (!prior.hp || prior.back || prior.horn || last.horn<100)) this.hornUntil=f.tick+125
    if(!notice && canBlow && f.tick<this.hornUntil)notice=t('earnedHorn')
    const find=team.research.last && fresh(f.tick,team.research.when,178) &&
      join(t('uncovered'),t(team.research.last))
    const failed=team.note && !(delta && fresh(f.tick,delta.at,260) && (team.action==='barracks'||team.note==='removed')) && ['changedSite','changedMission','removed','noCrew','full','missedFind','sealed','lost','disabled','wounded','relocated','interrupted'].includes(team.note)
    const stopped=interrupted && say('Care interrupted · Hold near a safe facility','休整中断 · 在安全的医疗设施旁驻守')
    this.element('#news').classList.toggle('urgent',!!alert)
    this.put('#news',alert || (failed && notice) || find || stopped || (f.tick<this.resultUntil ? this.showResult : notice),true)
    this.previous=f
  }
}
