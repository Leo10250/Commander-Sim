import { setHudAttribute } from './hudAttributes'
import { details as legendDetails } from './legendDetails'
import { findButton } from './finds'
import { aftermathText } from './aftermath'
import {Signals} from './signals'
import { BreachHint } from './breach'
import {thumbnail} from './scenery'
import { portrait,omen } from './weather'
import { objectiveText } from './objectiveText'
import { moonPanel } from './moonText'
import { stormNotice } from './stormText'
import { BITE_SECONDS, tide, tier } from '../game/raids'
import { giantHealth } from '../game/giants'
import { threatSize } from '../game/threat'
import { localEncounter } from '../game/calendar'
import { dayNumber, eraSeconds } from '../game/campaignTime'
import { GROWTH_SLOTS, rosterLimit } from '../game/muster'
import { ECONOMY, BUILDINGS, ERAS, FAMILIES, MILESTONES, TECHNIQUES, TYPES, majorFor, type TeamView } from '../game/content'
import { lineageOptions } from '../game/lineage'
import { canBuild,nearEdit,structuresAt,town, townRecruitment, choices } from '../game/map'
import { CAMPS, MID, clamp, clock, dist2, foe, type Frame, type Side } from '../game/model'
import { detail, t } from '../i18n'
import { progressText, worldNames } from './basinFX'
import { danger, guidance, winText } from './guidance'
import { capChange, rateChange, join, lossText, majorText, pct, preview, say, siteName, workshopLimit, workText, yardLimits } from './insight'
import { hornInterval } from '../game/skillRules'
import { layout } from '../game/rampart'
import { planInset } from './ramparts'
import { census } from '../game/doctrine'
import {careSite,careName,occupants,majorService} from './aid'
import { icon } from './icons'

const removeHere = () => say('F here to demolish · X cancels', '原地按 F 拆除 · 按 X 取消')

export const progressMarkup = () => `
  <div class="development">
    <section class="era-panel plate">
      <div class="era-medal"></div>
      <div class="era-title"><b id="era-name"></b><span id="points"></span></div>
      <div class="progress-meter"><i></i></div>
      <span id="era-next"></span><b id="path"></b>
    </section>
    <button id="lineage-toggle" type="button" aria-controls="lineage" hidden></button>
    <div id="local-updates">
      <button id="project" data-office="open"></button>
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
    <button class="plate" data-act="edit" hidden><kbd>X</kbd><span></span></button>
    <button class="context plate" data-act="interact" hidden><kbd>F</kbd><canvas id="defense-map" width="224" height="176" aria-label="${say('Wall plan and roads','城防布局与道路')}" hidden></canvas><span><b></b><small></small><em></em></span></button>
  </div>
  <div id="advance" role="status" class="plate" hidden><i></i><b></b><span></span></div>
`
const local = (s:Side) => t(s?'red':'blue')
const unlocks = (era:number, growth = false) => [
  '', growth ? say('Archers, shields & rams · 3 to breach','弓手、盾兵和冲车 · 按 3 破城') : say('Archers, builders & shields','弓手、工兵与盾兵'),
  say('Cavalry, siege & branches','骑兵、攻城与终极分支'),
  say('Major deployment & outside techniques','主力出战与外系科技')
][era]
const held = (state: TeamView) => join(
  !!state.primary && t(state.primary),
  !!state.path && t(state.path),
  !!state.secondary && '+ '+t(TECHNIQUES[FAMILIES.indexOf(state.secondary)]),
)
const fresh = (now:number,at:number,within=185) => at>0 && now>=at && now-at<within

export function eventNotice(f: Frame, s: Side) {
  const v = f.basin, ev = v?.event
  if (!v || !ev) return
  const h = f.heroes[s]
  const point = ev.points.reduce((a, p) => !a || dist2(p, h) < dist2(a, h) ? p : a, ev.points[0])
  const bearing = point ? Math.round(Math.atan2(point.y-h.y, point.x-h.x) * 4/Math.PI) : 0
  const direction = point ? dist2(point,h) <= 108**2 ? '◎' : ['→','↘','↓','↙','←','↖','↑','↗'][(bearing + 8)%8] : ''
  if(v.journey?.afterlife?.moon)return moonPanel(f,direction)
  if(ev.storm)return stormNotice(f,ev,ev.points.indexOf(point),direction)
  const countdown = Math.ceil(ev.left) + t('sec')
  const location = ev.name === 'giants' ? say('Mid bridge', '中央桥') :
    ev.name === 'boss' || ev.name === 'freeze' ? say('River', '河道') :
    ev.name === 'merchant' ? say('Trade road', '商道') : ev.name === 'eruption' ? say('Marked vents', '喷发区') :
    ev.name === 'blood' ? say('River & flanks', '河道与两翼') : point ? t(point.y < MID.y ? 'north' : 'south') : say('Both banks', '两岸')
  const name = ev.name === 'blood' && ev.active && f.tick - (ev.startedAt ?? 0) < 300 ? say('Blood Moon rises', '血月降临') : t(ev.name)
  const remaining = (unit: string) => v.creatures.reduce((sum, u) => sum + Number(u.hp > 0 && u.kind === unit), 0)
  const size = threatSize(f, ev)
  const band = f.growth && !ev.active && ev.name !== 'merchant' && say('Threat ', '威胁 ') + (tier(size) + 1) + '/3'
  let title = name, response = objectiveText(ev)
  let meter: { label:string; value:string; fraction:number; urgent?:boolean } | undefined
  if (ev.name === 'blood') {
    const zombies = ev.active ? remaining('zombie') : tide(size) * 2
    const horde = ev.active ? say('In sight ', '可见尸群 ') + zombies : say('Horde ', '尸群 ') + zombies
    if (zombies) title = f.growth ? say(`${name} (${horde})`, join(name, horde)) : join(name, horde)
    if (!ev.active) response = say('Hunt callers to stop reinforcements', '击杀召尸者，阻止增援')
    else {
      let count = 0, soonest = BITE_SECONDS
      for (const q of v.bites) if (q.side === s) {
        count++
        soonest = Math.min(soonest,q.left)
      }
      const callers = ev.remaining ?? remaining('caller')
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
      const total = ev.remaining ?? alive
      const fraction=alive ? clamp(hp / (alive*giantHealth(size,ev.stage)),0,1) : total/2
      const eligible=!!((ev.giantCredit??0) & (1<<s))
      meter={
        label:say(`Giants ${total}/2`,`巨人 ${total}/2`),
        value:alive ? say('Visible HP ','可见生命 ')+Math.ceil(100*fraction)+'%' : say('Bridge','中央桥'),
        fraction,
      }
      response=!total ? say('Bridge clear · Retake the keep','桥面已清空 · 夺回要塞') :
        eligible ? say('Focus together +85% · Clear both for a 25s ward','双方集火 +85% · 全歼可获 25 秒结界') :
        say('Slay both · Deal 12% to either for a ward','击败两名巨人 · 对任一巨人造成 12% 伤害可获结界')
    }
  } else if (ev.hold && point && ev.remaining) {
    const fraction = ev.hold[ev.points.indexOf(point)]
    meter = {
      label:ev.name==='merchant' ? say('Visit','到访') : say('Seal nearest','封印最近据点'),
      value:pct(fraction),
      fraction,
    }
  }
  const status = ev.remaining === 0
    ? ev.name === 'freeze' ? join(say('Thaw','融冰'),countdown) : say('Cleared','已解决')
    : join(say('M Map ','M 地图 ')+direction, ev.name === 'merchant' ? say('Open','营业中') :
      say(`${ev.remaining ?? ev.points.length} left`, `剩余 ${ev.remaining ?? ev.points.length}`))
  return {
    when: ev.active ? status : f.growth ? say(`Incoming in ${countdown} (${location})`, join('预警', location, countdown)) :
      join(say('Incoming', '预警'), location, countdown),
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
  private opposition:string=''
  private until=0
  private signals:Signals
  private breach:BreachHint
  private previous:Frame|undefined
  private showResult=''
  private resultUntil=0
  private lastInitial=-1
  private hornUntil=0
  constructor(root:HTMLElement,me:Side) {
    this.root=root
    this.me=me
    this.signals=new Signals(root,me)
    this.breach=new BreachHint(root)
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
  private compare(f:Frame) {
    const box=this.element('#survey'), v=f.basin!, s=this.me, h=f.heroes[s]
    const edit=this.element('[data-act=edit]')
    if (!canBuild(v,s)) {
      edit.toggleAttribute('hidden', true)
      box.toggleAttribute('hidden', true)
      return
    }
    const team=v.teams[s], focus=team.focus, editing=team.editing
    const index=editing>=0 ? editing : nearEdit(v,s,h)
    edit.toggleAttribute('hidden', index<0 || !h.hp)
    if(!edit.hidden) {
      const current=v.buildings[index]
      const keep=v.sites[current.site]?.name==='keep'
      const hint=keep ? (editing>=0 ? removeHere() : t('removePlot')) :
        editing>=0 ? say('F here to remove or at a new plot to replace · X cancels','原地按 F 拆除，移至新地块按 F 改建 · X 取消') :
        say('Replace or demolish','改建或拆除')
      this.put('[data-act=edit] span',join(t(current.kind),hint))
    }
    if (!h.hp || (danger(f,s)&&editing<0)) { box.toggleAttribute('hidden', true);return }
    const plots=choices(v,s).filter(p=>ECONOMY.some(k=>k===p.action))
    const closest=plots.filter(p=>dist2(p,h)<245**2).sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
    const building=v.buildings.filter(p=>!p.vacant&&p.owner===s&&dist2(p,h)<154**2&&ECONOMY.some(k=>k===p.kind)).sort((a,b)=>dist2(h,a)-dist2(h,b))[0]
    const nearby=v.sites.findIndex(p=>town(p)&&p.owner===s&&dist2(p,h)<200**2)
    const site=index>=0 ? v.buildings[index].site : nearby>=0?nearby:closest?.target??building?.site??(dist2(h,CAMPS[s])<225**2?-1:undefined)
    if (site===undefined) { box.toggleAttribute('hidden', true);return }
    const occupied=structuresAt(v,s,site)
    const limit=workshopLimit(v,site,team.era), full=occupied.length>=limit
    const keep=v.sites[site]?.name==='keep'
    const closing=site>=0&&v.sites[site].contested
    const header=join(siteName(v,site),occupied.length+'/'+limit,
      closing?t('contested'):full?say('Full','已满'):!keep&&!occupied.length&&site>=0&&team.era<2?say('Choose one','限选一座'):'')
    const aid=careSite(f,s)
    const service=aid&&aid.site===site&&join(t(aid.kind),occupants(aid),careName(aid.kind),
      !aid.beds?.closed&&say('Hold · 8s unhurt','驻守 · 8 秒不受击'))
    const tip=service || (keep?t('tower'):full&&site>=0&&team.era<2?say('Second slot at III','时代 III 新增 1 位'):full?say('Replace','改建'):
      focus?say('Options','查看全部'):say('Build here','在此建造'))
    // In Solo the town desk now owns B. Leave the direct works shortcut
    // on the plot, with its full keyboard path, and keep the square clear.
    const towns=v.journey?.stewards && v.journey.opening?.offers.length
    if(towns && !service && editing<0 && v.frontier?.towns.some(t=>t.owner===s && dist2(t,h)<310**2)){
      box.toggleAttribute('hidden', true)
      return
    }
    const html=`<kbd>${towns?'B → R':'B'}</kbd><b>${header}</b><small>${tip}</small>`
    setHudAttribute(box, 'data-office', 'near/'+site)
    if(box.dataset.content!==html) {box.innerHTML=html;box.dataset.content=html}
    box.hidden=false
  }
  update(f:Frame) {
    const s=this.me,e=foe(s), v=f.basin!, team=v.teams[s], enemy=v.teams[e], h=f.heroes[s]
    const siege = this.breach.update(f,s)
    const works=canBuild(v,s)
    const usesCamp=!townRecruitment(v,s)
    const opening=works && f.tick<45*60 && dist2(h,CAMPS[s])<810**2 && !structuresAt(v,s,-1).length
    this.put('.mission span',v.journey?.peaceAt!==undefined?say('Rival defeated','敌国已败'):siege ?? (team.sightedAt!==undefined ? winText() : opening ?
      say('B · Build / G · Home guard','B · 建造 / G · 调整驻军') :
      say('Explore the fog · Find the enemy camp','探索迷雾 · 寻找敌方主营')))
    const old=this.previous?.basin, last=old?.teams[s], other=old?.teams[e]
    if(!last || f.tick<(this.previous?.tick??0)) this.lastInitial=f.tick
    const era=team.era, ceil=MILESTONES[era+1], floor=MILESTONES[era]
    this.root.classList.toggle('in-combat',danger(f,s))
    setHudAttribute(this.root, 'data-era', String(era))
    if(!last||era!==last.era)this.element('.era-medal').innerHTML=thumbnail('capital',s,era)
    this.put('#era-name',progressText(v,s))
    const campaign=!!v.journey?.memory
    const wait=campaign && ceil ? eraSeconds(team,f.tick) : 0
    const target=ceil && join(say('Earn ','积累 ')+ceil+say(' points',' 点'),
      wait>0 && say('Reach ','达到 ')+clock(f.tick/60+wait),
      say('Army cap ','兵力上限 ')+rosterLimit(era+1,team.muster,!!v.journey?.realms))
    const finalCap = team.muster?.expanded && era === 3 && (v.journey?.realms
      ? say('Per ruler ', '每人上限 ') + team.cap
      : say('Base cap ', '基础上限 ') + rosterLimit(3,team.muster) + say(' · With training ', ' · 训练营上限 ') + GROWTH_SLOTS)
    setHudAttribute(this.element('.era-panel'), 'title', finalCap || (campaign && target ? target : ''))
    const waiting=wait>0 && team.points>=ceil
    this.put('#points',campaign && !v.journey!.founded && ceil && team.points>=ceil && !wait ? say('Earn the crown','先加冕') :
      waiting ? ['II','III','IV'][era]+say(' in ',' 还需 ')+clock(wait) :
      ceil ? team.points+' / '+ceil : say('Final era','最终时代'))
    this.element('.progress-meter').hidden=!ceil
    if(ceil){
      const fraction=Math.min(wait>0 ? 1-wait/eraSeconds(team,team.advanceAt) : 1,(team.points-floor)/(ceil-floor))
      this.element('.progress-meter i').style.transform='scaleX('+clamp(fraction,0,1).toFixed(3)+')'
    }
    const available=lineageOptions(team).length
    this.put('#era-next',ceil ? '→ '+t(ERAS[era+1])+' · '+(era===2 && team.path?t(majorFor(team.path)):unlocks(era+1,f.growth)) : '')
    this.put('#path',held(team))
    const building=v.buildings.find(b=>b.owner===s && !b.vacant && (b.upgrade || b.hp&&b.progress<1))
    const loot=v.loot.find(l=>l.owner===s)
    const work=building ? join(building.span !== undefined && '№' + (building.span + 1), workText(f,building)) : loot ? join(t(loot.offer?.studying?loot.offer.kind:loot.kind),pct(loot.progress),loot.worker>=0?t('recovering'):t('noWorkers')) : ''
    this.put('#project',works ? work : '',true)
    setHudAttribute(this.element('#project'), 'data-office', building?'near/'+building.site+'/service/'+v.buildings.indexOf(building):'open')
    const show=team.phase>0&&(fresh(f.tick,team.advanceAt,720) || fresh(f.tick,team.chosenAt??0,720))
    const roll=show&&census(f,s)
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
    const message=!works||alert||endangered||interrupted||v.event&&!localEncounter(v.event.name)||this.root.classList.contains('constructing')?'':guidance.suggest(f,s)
    this.element('.lesson').toggleAttribute('hidden', !message)
    this.put('.lesson span',message)
    this.put('#stage',join(campaign?say('Day ','第 ')+dayNumber(f.tick)+say('',' 天'):say('World ','世界 ')+(v.stage+1),
      !v.journey?.afterlife?.moon&&t(worldNames[v.stage])))
    const ev=v.event, announcement=eventNotice(f,s)
    this.element('.global').toggleAttribute('hidden', !ev)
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
    const rally=usesCamp && team.rally>=0 && team.waveSite<0 && f.wave[s]>0 && f.reserves[s]>0
    const crossing=enemy.squads[enemy.sailing-1]
    const raid=crossing&&join(say('Enemy at the ferry','敌军渡河'),enemy.ferry?Math.ceil(enemy.ferry)+t('sec'):say('Gathering','集结中'),say('Contest flag','争夺渡口'))
    setHudAttribute(this.element('#threatened'), 'data-office', threatened?'near/'+threatened.site+'/service/'+v.buildings.indexOf(threatened):raid?'near/3':'supply')
    const lava=threatened&&ev?.name==='eruption'&&ev.active&&ev.points.some(p=>dist2(p,threatened)<210**2)
    this.put('#threatened',!works?'':threatened?join('! '+siteName(v,threatened.site),t(threatened.kind),threatened.down>0?t('disabled'):pct(threatened.hp/threatened.max),
        lava?say('Avoid lava','避开熔岩'):say('Defend','速援')):raid?raid:rally?join(siteName(v,team.rally),say('Unsafe · Z routes','受阻 · Z 看改道')):'',true)
    const nextPoint=works && team.focus
    this.element('.context').toggleAttribute('hidden', !nextPoint || !h.hp)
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
    this.compare(f)
    const continuous=last&&other&&f.tick-(this.previous?.tick??0)<90
    const muster = finalCap || (f.growth && era > 0 && say('Army cap ','兵力上限 ') + team.cap)
    this.signals.update(f,this.previous,join(unlocks(era,f.growth),muster,!!available&&say('C · Choose your path','C · 选择文明路线')))
    const unit=enemy.major>=0&&f.armies[e][enemy.major]?.kind
    const report = continuous && team.sightedAt!==undefined && join(enemy.era>other.era&&progressText(v,e),
      enemy.phase>other.phase&&held(enemy),
      !!enemy.legend && !other.legend && legendDetails(enemy.legend.id).name,
      enemy.research.when>other.research.when&&!!enemy.research.last&&t(enemy.research.last),
      unit&&enemy.majorState.deployed!==other.majorState.deployed&&TYPES[unit].major&&join(t(unit),say('Deployed','已出战')))
    if(report) { this.opposition=join(local(e),report); this.until=f.tick+225 }
    this.put('#opponent',f.tick<this.until?this.opposition:'',true)
    const finish=team.completion
    if (continuous && finish && finish.at>this.lastInitial && finish.at!==last.completion?.at) {
      const k=finish.kind
      const result=k==='training' ? usesCamp && capChange(last.cap,team.cap) :
        k==='yard' ? usesCamp && (f.growth ? yardLimits(f,true) : say('Wave limit ','每波上限 ')+Math.ceil(f.size*.15)) : detail(k)
      this.showResult=join(finish.site!==undefined && siteName(v,finish.site), t(k),
        finish.span!==undefined && '№'+(finish.span+1), t(finish.repair?'repaired':'bonus'),result)
      this.resultUntil=f.tick+216
    }
    const delta=usesCamp && team.supply.change
    if (!delta || !fresh(f.tick,delta.at,148)) this.element('.team.'+(s?'red':'blue')+' .rate').classList.toggle('flash', false)
    if(continuous && delta && delta.at>this.lastInitial && delta.at!==last.supply.change?.at) {
      const place=delta.site===-2?say('Multiple sites','多处据点'):siteName(v,delta.site)
      const effect=delta.to<delta.from ? say('Training camp offline','训练营停产') : say('Training camp active','训练营投产')
      this.showResult=join(place,effect,rateChange(f.size,delta.from,delta.to),capChange(last.cap,team.cap))
      this.resultUntil=f.tick+260
      const count=this.element('.team.'+(s?'red':'blue')+' .rate')
      count.classList.remove('flash')
      requestAnimationFrame(()=>count.classList.add('flash'))
    } else if(usesCamp && works && continuous && last.supply.active===team.supply.active && last && this.previous!.reserves[s] && !f.reserves[s]){
      this.showResult=say('Reserves empty · Recruiting · Build training camps for faster recovery','预备兵耗尽 · 正在征募新兵，建造训练营可加速')
      this.resultUntil=f.tick+215
    }
    const diverted = usesCamp && team.supply.detour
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
    if (team.note && fresh(f.tick,team.noteAt,170) && team.noteAt>this.lastInitial && !['nextEra','bonus','repaired','readyTech','earnedHorn','rankUp'].includes(team.note) &&
        !(team.note==='siteReward' && team.siteYields && Object.values(team.siteYields).some(r=>r?.refit?.at===team.noteAt))) {
      const extra=team.action
      const lost=BUILDINGS.find(k=>k===extra)
      const keepEdit=team.note==='editing' && v.sites[v.buildings[team.editing]?.site]?.name==='keep'
      notice=join(keepEdit?removeHere():t(team.note),!!extra&&t(extra),!!lost&&['lost','disabled'].includes(team.note)&&lossText(f,s,lost))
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
    const failed=team.note && !(delta && fresh(f.tick,delta.at,260) && (team.action==='training'||team.note==='removed')) && ['changedSite','changedMission','removed','noCrew','full','missedFind','sealed','lost','disabled','wounded','relocated','interrupted'].includes(team.note)
    const stopped=interrupted && say('Care interrupted · Hold near a safe facility','休整中断 · 在安全的医疗设施旁驻守')
    this.element('#news').classList.toggle('urgent',!!alert)
    this.put('#news',alert || (failed && notice) || find || stopped || (f.tick<this.resultUntil ? this.showResult : notice),true)
    this.previous=f
  }
}
