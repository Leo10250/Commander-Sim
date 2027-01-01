import { setHudAttribute } from './hudAttributes'
import { markAlarm } from './fieldReports'
import { mapDeathPin } from './deathMark'
import {
  CAMPS,
  CAMP_HP,
  FIELD,
  HERO_HP,
  SIDES,
  SOLDIER_HP,
  SIEGE_RADIUS,
  clamp,
  dist2,
  foe,
  guardRadius,
  type Frame,
  type Side,
} from '../game/model'
import { armyColor, armyPips, chartPartner, heroPin, otherPin } from './mapPlayers'
import { playerColor } from './playerColors'
import { guardMarkup, KingdomPanel } from './kingdom'
import { rival } from '../game/rivals'
import { breachTarget } from '../game/breach'
import { activeRaid, campaignIntel, raidWarning } from './empire'
import { t, zh } from '../i18n'
import { locality } from './regions'
import { canBuild, hasCamp, online, townRecruitment } from '../game/map'
import { TYPES } from '../game/content'
import { ADVENTURE_RANKS } from '../game/skillRules'
import { healthCap, maxHealth, maxStamina, staminaCap } from '../game/vitals'
import { visibility, sight } from '../game/vision'
import { ferryMarks, miniDetails, progressText } from './basinFX'
import { raidMarks } from './raidMap'
import { reinforcementMarks } from './reinforcementMap'
import { councilTown } from './frontierText'
import { targetCorners } from './targetMarks'
import { crownPin } from './standards'
import {library,libraryTitle} from './library'
import { Finds, findMarkup } from './finds'
import { LineagePicker } from './lineagePicker'
import { LegendHud } from './legendHud'
import { Overview, mapLauncher, overviewMarkup } from './overview'
import {Office,buildingTools,type FieldCommand} from './office'
import { Armory } from './armory'
import type { Find, Slot } from '../game/treasures'
import { Progress, progressMarkup } from './progress'
import { battleClock, join, pct, say, siteName, waveMax } from './insight'
import { rate } from '../game/economy'
import { reserveSize, type Input } from '../game/model'
import { perMinute } from './insight'
import { supplyMarkup,SupplyCard } from './supply'
import { growthStatus } from './growth'
import './growth.css'
import { SkillBar,skillMarkup } from './skills'
import { dragonControls } from './dragonControls'
import { CombatPortrait, portraitMarkup } from './combatPortrait'
import { below } from '../game/foundry'
import { expeditionView } from './passActor'
import '../combat.css'
import './passHotbar.css'
import './touchTrials.css'
import { icon } from './icons'
import { orderButtons } from './orderButtons'
import { song } from './citadelText'
import { tactics } from '../tactics'
import { listenForOrderPreview } from './orderCue'
import { SquadHud,squadMarkup } from './squadHud'
import { small } from '../menu'
import { RewardTicker } from './rewardTicker'
import { VictoryBanner } from './victoryBanner'

const team = (side: Side) => (side === 0 ? 'blue' : 'red')
const text = (el: HTMLElement, value: string) => {
  if (value !== el.textContent) el.textContent = value
}
function width(el: HTMLElement, pct: number) {
  el.style.transform = 'scaleX(' + clamp(pct, 0, 1).toFixed(3) + ')'
}

// The frame shows capacity, the fill shows the resource remaining. Keep the
// hotkeys fixed while a promotion extends the frame by one whole segment.
function capacity(meter: HTMLElement, max: number, limit: number, unit: number) {
  meter.style.setProperty('--capacity', String(max / limit))
  meter.style.setProperty('--segments', String(max / unit))
}

export class Hud {
  reports?:import('./fieldReports').FieldReports
  private root: HTMLElement
  private rewards: RewardTicker
  private victory?:VictoryBanner
  get celebrating(){return !!this.victory?.active}
  private progress?: Progress
  private panels:HTMLElement[]=[]
  private slow?: HTMLElement
  private maskObserver?: ResizeObserver
  masks: DOMRectReadOnly[] = []

  // Read the layout only after a panel or the viewport changes size.
  // The canvas and all fixed HUD panels share CSS pixel coordinates.
  watchPanels() {
    const panels = Array.from(this.root.querySelectorAll<HTMLElement>(
      '.development, .score-stack, .world-panel, .hudtools, .orders, .fighter, .mini, .interactions > *, #tactical, #legend-choice, #lineage, #victory-banner, '+
      '#command-key, #realm-key, #paths-key, #lineage-toggle, #build-launch, #town-key, '+
      '#road-goal, #road-use, #road-receipt, #road-log, #road-vigil, #offensive-lines',
    ))
    const toast=this.root.parentElement?.querySelector<HTMLElement>('#toast')
    if(toast)panels.push(toast)
    // The campaign is mounted after the basic HUD. Measure live rows only
    // on resize so wrapping text and changing the army cannot cover a tap.
    const rows = this.root.querySelectorAll<HTMLElement>('#road-use, #road-goal, .orders')
    const score = this.root.querySelector<HTMLElement>('.score-stack')
    const observer = new ResizeObserver(() => {
      if (this.maskObserver !== observer) return
      const app=this.root.parentElement
      const board = this.root.querySelector('.ford-status') ?? score
      if (board) app?.style.setProperty('--score-bottom', Math.ceil(board.getBoundingClientRect().bottom) + 'px')
      for (const row of rows)
        app?.style.setProperty('--'+(row.id || 'orders')+'-height', row.offsetHeight+'px')
      this.masks = Array.from(panels, el => {
        const box=el.getBoundingClientRect()
        if(box.height && el.classList.contains('fighter'))
          this.root.parentElement?.style.setProperty('--fighter-top',Math.ceil(innerHeight-box.top)+'px')
        return box
      }).filter(r => r.width && r.height)
    })
    this.maskObserver = observer
    observer.observe(this.root)
    panels.forEach(el => observer.observe(el))
    rows.forEach(el => observer.observe(el))
  }
  connection(delayed: boolean) {
    if (this.slow && this.slow.hidden === delayed) this.slow.hidden = !delayed
  }
  get sidebar(){return this.panels.some(p=>!p.hidden)}
  armory?:Armory
  wear?:(slot:Slot,item:Find|null)=>void
  office?:Office
  overview?:Overview
  finds?: Finds
  legends?: LegendHud
  lineage?: LineagePicker
  issue?:(cmd:FieldCommand | Pick<Input,'style'|'awaken'|'invoke'|'lineage'>)=>void
  supply?:SupplyCard
  skills?:SkillBar
  private update: (f: Frame, ping: number, auto: boolean) => void = () => {}
  constructor(root: HTMLElement) {
    this.root = root
    this.rewards = new RewardTicker(root)
  }

  build(me: Side, armySize: number, solo: boolean, expedition = false) {
    this.rewards.reset()
    const size = armySize
    this.maskObserver?.disconnect()
    this.maskObserver = undefined
    this.root.parentElement?.style.removeProperty('--score-bottom')
    this.masks = []
    this.overview?.close()
    tactics.clear()
    const automatic = `<button class="skill auto" data-act="auto" title="${t('autoHelp')}">
      <span>${t('auto')}</span><strong></strong></button>`
    const teamBar = (side: Side) => `<div class="team ${team(side)}">
      <div class="side-row"><b>${t(team(side))} · ${t(me === side ? 'you' : solo ? 'bot' : 'opponent')}</b>
        <span>${icon(size ? 'people' : 'heart')}<strong class="count"></strong>${size ? '<small class="capacity"></small>' : ''}</span></div>
      <div class="meter" title="${t(size ? 'camp' : 'hp')}"><i></i></div>
      ${size ? '<div class="era-row"><strong></strong><small></small></div>' : ''}
      ${size?supplyMarkup(side,me):''}${size&&side!==me?'<div id="field-intel"><strong></strong><i><b></b></i><span></span><small></small></div>':''}</div>`
    const squad = orderButtons({place:'field'})
    this.root.innerHTML = `<div class="scoreboard">
        ${teamBar(0)}${size ? '<i class="score-divider"></i>' : `<div class="timer" aria-label="${t('time')}">10:00</div>`}${teamBar(1)}
        ${size?'<section id="supply-info" class="plate" hidden></section>':''}
      </div>
      <div class="hudtools">${small('pause', 'menu', 'menu')}<span class="ping" title="${t('lag')}"></span>
        <span class="slow-link" role="status" title="${t('slowLink')}" aria-label="${t('slowLink')}" hidden>${t('lagShort')}</span></div>
      <div class="player ${team(me)}">
        ${size ? portraitMarkup : `<div class="myname"><span>${icon('people')}<b id="who"></b></span><strong class="buff"></strong></div>`}
        <div class="resource health" title="${t('hp')}">${icon('heart')}<div class="meter"><i></i><b></b></div></div>
        <div class="resource energy" title="${t('stamina')}">${icon('bolt')}<div class="meter"><i></i><b></b></div></div>
      </div>
      <div class="hotbar">
        ${skillMarkup(!!size)}
        ${dragonControls()}
        <div class="wing-controls city-controls" hidden>
          <button type="button" data-deck="attack">${icon('boulder')}<strong></strong><kbd>J</kbd></button>
          <button type="button" data-deck="block" title="${say('Fling a nearby enemy or swing a tree in the woods','抓起身边的敌人掷出，或在林中挥动树干')}">${icon('fling')}<strong>${say('Fling','抓投')}</strong><kbd>K</kbd></button>
          <button type="button" data-deck="bash">${icon('stomp')}<strong>${say('Stomp','践踏')}</strong><kbd>Q</kbd></button>
          <button type="button" data-deck="horn">${icon('horn')}<strong></strong><kbd>R</kbd></button>
          <button type="button" data-act="land">${icon('join')}${say('Leave','下城')}<kbd>4</kbd></button>
          <button type="button" data-act="rescue">${icon('people')}${say('Rescue','救援')}<kbd>5</kbd></button>
        </div>
        <button data-act="ride" type="button" hidden><strong></strong><kbd>Y</kbd></button>
        <button type="button" data-act="inspect" aria-label="${t('inspectSkills')}"><kbd>I</kbd>${icon('book')}<span class="inspect-name">${say('Info','说明')}</span></button>
        ${size ? '' : automatic}
      </div>
      ${
        size
          ? `<div class="orders" role="group" aria-label="${t('orders')}">${guardMarkup()}${squad}
        <button class="pin" data-act="pin" aria-pressed="false"><span class="bowmark">➹</span><span class="pin-name">${t('pin')}</span><kbd>4</kbd><span role="tooltip" class="order-hint">${t('pinTip')}</span></button>
        <div class="order-status"></div><div id="ordered" role="status" hidden></div></div>
        ${progressMarkup()}${buildingTools()}${findMarkup()}<aside id="field-book" class="library" aria-label="${libraryTitle()}" hidden></aside>
        <div class="mini" title="${t('mapHint')}"><canvas width="352" height="184" aria-label="${t('map')}"></canvas>${automatic}${mapLauncher()}</div>
        ${squadMarkup()}${overviewMarkup()}`
          : ''
      }
      <section id="skill-info" role="tooltip" hidden></section>
      <div class="announcements"><div id="news" role="status" hidden></div><button type="button" id="warning" hidden></button>${size?'':'<div id="ordered" role="status" hidden></div>'}</div>
      <div class="stick" aria-label="${t('touchMove')}"><span></span></div>`
    const find = (selector: string) => this.root.querySelector<HTMLElement>(selector)!
    if(size){
      const stack=document.createElement('div')
      stack.className='score-stack'
      const center=document.createElement('div')
      center.className='fighter'
      find('.development').append(find('#supply-info'),find('#skill-info'))
      find('.development').insertBefore(find('#build-launch'),find('#local-updates'))
      find('#build-launch').insertAdjacentHTML('beforeend',`<button id="book-key" type="button" data-act="library" aria-label="${libraryTitle()}" aria-controls="field-book" aria-expanded="false"><kbd>L</kbd>${icon('book')}<span>${say('Guidebook','图鉴')}</span></button>`)
      find('.mini').append(find('.squad-tools'))
      stack.append(find('.scoreboard'),find('.mission'), find('#advance'), find('.announcements'))
      center.append(find('.player'),find('.hotbar'))
      this.root.append(center)
      this.root.append(stack)
    }
    this.root.classList.toggle('basin-hud', !!size)
    this.root.classList.remove('reading-now','celebrating')
    this.victory=size?new VictoryBanner(this.root):undefined
    library.mount(this.root)
    this.root.classList.remove('constructing')
    this.root.classList.remove('studying')
    this.finds=size?new Finds(this.root,me,discover=>this.issue?.({discover})):undefined
    this.office=size?new Office(this.root,me,cmd=>this.issue?.(cmd)):undefined
    this.overview=size?new Overview(this.root,me,dispatch=>this.issue?.({dispatch})):undefined
    this.armory=size&&solo?new Armory(this.root,(slot,id)=>this.wear?.(slot,id),expedition):undefined
    this.progress=size?new Progress(this.root,me):undefined
    const timer = find('.timer')
    const bars = SIDES.map((s) => find('.team.' + team(s) + ' .meter i'))
    const intel = size ? find('#field-intel') : null
    const counts = SIDES.map((s) => find('.team.' + team(s) + ' .count'))
    const supply = size
      ? SIDES.map((s) => ({
          button: find('.team.' + team(s) + ' .supply'),
          store: find('.team.' + team(s) + ' .store-line'),
          lost: find('.team.' + team(s) + ' .lost'),
          remaining: find('.team.' + team(s) + ' .remaining'),
          capacity: find('.team.' + team(s) + ' .capacity'),
          eta: find('.team.' + team(s) + ' .eta'),
          cap:find('.team.'+team(s)+' .store-cap'),
          rate:find('.team.'+team(s)+' .rate'),
        }))
      : null
    this.supply=size?new SupplyCard(this.root,me):undefined
    this.skills=new SkillBar(this.root,me,style=>this.issue?.({style}))
    this.legends=size?new LegendHud(this.root, me, cmd=>this.issue?.(cmd)):undefined
    this.lineage=size?new LineagePicker(this.root, me, lineage=>this.issue?.({lineage})):undefined
    const era = size
      ? SIDES.map((s) => {
          const el = find('.team.' + team(s) + ' .era-row')
          return {
            label: el.querySelector('strong')!,
            points: el.querySelector('small')!,
          }
        })
      : []
    this.panels=size ? ['#field-book','#office','#skill-info','#supply-info','#find-card'].map(find) : []
    const pin = find('.pin'),
      pinName = find('.pin-name')
    const parties=size?new SquadHud(this.root):null
    this.root.classList.remove('commanding')
    const portrait = size ? new CombatPortrait(this.root) : undefined
    if (!size) text(find('#who'), t('commander'))
    const hp = find('.health i'),
      hpText = find('.health b')
    const stamina = find('.energy i'),
      staminaText = find('.energy b')
    const player = find('.player')
    const alert = find('#warning')
    const indicator = find('.ping')
    this.slow = find('.slow-link')
    const autoButton = find('.auto'),
      autoText = find('.auto strong')
    listenForOrderPreview(this.root)
    const orders = [...this.root.querySelectorAll<HTMLElement>('[data-order]')]
    const status = find('.order-status'),
      confirmation = find('#ordered')
    const chargeHint = find('#charge-hint')
    const kingdom = size ? new KingdomPanel(this.root) : undefined
    const wing=find('.dragon-controls'), ride=find('[data-act=ride]'), rideText=find('[data-act=ride] strong')
    const gust=find('#wing-gust'),dash=find('#wing-dash'),wingCall=find('#wing-call'),callName=find('#wing-call strong')
    const deck=find('.city-controls'),rock=find('.city-controls [data-deck=attack] strong'),stomp=find('.city-controls [data-deck=bash]')
    const fling=find('.city-controls [data-deck=block]'),anthem=find('.city-controls [data-deck=horn]'),anthemName=find('.city-controls [data-deck=horn] strong')
    let orderTick = -1
    const minimap = this.root.querySelector<HTMLCanvasElement>('.mini canvas')?.getContext('2d')
    let lastTick = -10
    let homeDanger = false
    this.update = (f, ping, auto) => {
      this.victory?.update(f)
      this.armory?.update(f)
      const pass = !me ? f.basin?.journey?.pass : undefined
      const expedition = pass && (below(pass) ?? pass.expedition)
      const combat = expedition ? expeditionView(f,expedition) : f
      const h = combat.heroes[me],
        enemy = foe(me)
      const waiting = h.act === 'dead' && h.back > 0
      const max = expedition?.hero.max ?? (h.kind ? TYPES[h.kind].hp : h.slot >= 0 ? SOLDIER_HP : maxHealth(h))
      const energy = expedition?.hero.cap ?? maxStamina(h)
      const view = f.basin,
        local = view?.teams[me]
      const armySize = view?.journey?.company?.length ?? f.count[me]
      text(timer, battleClock(f))
      for (const s of SIDES) {
        width(bars[s], size ? f.camps[s] / CAMP_HP : f.heroes[s].hp / HERO_HP)
        text(counts[s], String(size ? s===me?armySize:f.count[s] : Math.ceil(f.heroes[s].hp)))
        bars[s].classList.toggle('exposed', f.exposed[s])
        if (supply) {
          const bar = supply[s]
          const left = f.reserves[s]
          const cap = view?.teams[s].cap ?? size
          text(bar.capacity, '/' + cap)
          const local = !!view && townRecruitment(view, s)
          if (bar.store.hidden !== local) bar.store.hidden = local
          const impaired = view && !local && !view.buildings.some((v) => v.owner === s && v.kind === 'yard' && online(v))
          const q=view?.teams[s].supply
          if (!local) {
            text(bar.remaining,String(left))
            text(bar.cap,'/'+reserveSize(size))
            text(bar.rate,q?'+'+rate(size,q.active)+perMinute():'')
            bar.rate.classList.toggle('full',left>=reserveSize(size))
          }
          const m = view?.teams[s].muster
          if (m) {
            const status = growthStatus(f, s)
            bar.button.classList.toggle('growth', true)
            bar.capacity.classList.toggle('over', f.count[s] > cap)
            text(bar.lost, t('soldiersLost') + ' ' + m.losses)
            bar.eta.classList.toggle('impaired', status.blocked || !!impaired)
            bar.eta.classList.toggle('arrived', status.arrived)
            text(bar.eta, status.message)
            continue
          }
          const limit = ' · ≤' + waveMax(size,!impaired)
          bar.eta.classList.toggle('impaired', !!impaired && !!left && !!f.wave[s])
          const arrived=!!q?.at && f.tick-q.at<150
          bar.eta.classList.toggle('arrived', arrived)
          text(
            bar.eta,
            arrived
              ? q?.sent ? t('reinforcements') + ' +' + q.sent : say('Delayed','延迟增援')
              : !left
                ? t('exhausted')
                : f.wave[s]
                  ? t('nextWave') + ' ' + Math.ceil(f.wave[s]) + t('sec') + (impaired?limit:'')
                  : '',
          )
        }
      }
      if (view && local) {
        kingdom?.update(f, me)
        for (const s of SIDES) {
          text(era[s].label, progressText(view, s))
          const cause=!f.exposed[s] ? '' : !view.teams[s].ground ? say('No troops','无地面兵') :
            !view.buildings.some(b=>b.owner===s && b.site<0 && b.hp>0 && b.progress===1 && ['yard','bastion','fort','castle'].includes(b.kind)) ?
              say('Posts lost','外防失守') : say('Breach','已突入')
          text(era[s].points,join(t('camp')+' '+pct(f.camps[s]/CAMP_HP),cause))
          era[s].points.classList.toggle('breach',!!cause)
        }
        if(intel) {
          intel.parentElement!.hidden=view.journey?.peaceAt!==undefined
          const known=local.sightedAt!==undefined
          const dynasty = solo ? rival(view.worldSeed ?? 0) : null
          if (dynasty) text(intel.parentElement!.querySelector('.side-row b')!, dynasty.name[zh ? 1 : 0])
          const visible=visibility(f,me,CAMPS[enemy])===2
          intel.parentElement!.classList.toggle('under-fog',!visible)
          if(!visible){
            const grid=sight(f,me)
            let seen=0
            for(const n of grid)if(n)seen++
            const percent=Math.round(100*seen/grid.length)
            text(intel.querySelector('strong')!,locality(f.heroes[me],zh)+' · '+percent+say('% explored','% 已探索'))
            const bar=intel.querySelector('b')!
            bar.style.width=percent+'%'
            const report = campaignIntel(view, f.tick)
            intel.classList.toggle('incoming', activeRaid(view.empire?.raid))
            text(intel.querySelector('span')!,dynasty && report ?
              join(dynasty.name[zh ? 1 : 0], known ? say('Camp on M','M 查看敌营') : say('Camp hidden','敌营未知')) :
              known?say('Enemy camp marked on M','敌营已在地图标记'):
              dynasty ? dynasty.name[zh ? 1 : 0] + say(' · Hidden',' · 位置未知') : say('Enemy camp hidden','敌营位置未知'))
            const scouts=local.squads.filter(q=>q?.scout).length
            text(intel.querySelector('small')!,report || (scouts?say('Scouting parties · ','侦察队 · ')+scouts:
              dynasty && f.tick > 600 ? dynasty.style[zh ? 1 : 0] : say('M · Send scouts into the fog','M · 派斥候探索迷雾')))
          }
        }
        this.progress?.update(f)
        this.office?.update(f)
        this.overview?.update(f,auto)
        this.finds?.update(f)
        setHudAttribute(pin, 'aria-pressed', String(!!local.pin))
        text(pinName, local.pin ? t('unpin') : t('pin'))
        parties?.update(f,me)
      }
      portrait?.update(combat, me, auto)
      const walker=view?.journey?.walking
      const ship=!expedition&&walker?.aboard?walker:undefined
      deck.toggleAttribute('hidden', !ship)
      const growing = local?.adventurer && !ship && !h.back && h.slot < 0
      if (growing && player.dataset.vitals !== String(local.mastery)) {
        player.dataset.vitals = String(local.mastery)
        capacity(hp.parentElement!, max, healthCap(ADVENTURE_RANKS.length), 40)
        capacity(stamina.parentElement!, energy, staminaCap(ADVENTURE_RANKS.length), 25)
      } else if (!growing && player.dataset.vitals !== undefined) delete player.dataset.vitals
      if(ship){
        text(find('[data-act=land] kbd'),view?.journey?.opening?'F→1':'4')
        text(find('[data-act=rescue] kbd'),view?.journey?.opening?'F→2':'5')
        const crew=ship.crew.filter(p=>p.hp>0).length
        width(hp,ship.hp/ship.max)
        width(stamina,crew/7)
        text(hpText,say('Hull ','城体 ')+Math.ceil(ship.hp))
        text(staminaText,say('Crew ','守军 ')+crew+' / 7')
        text(rock,ship.arms.some(Boolean)?say('Boulder','投石'):say('Quake','地裂'))
        fling.hidden=!ship.arms.some(Boolean)
        const horn=local?.horn??0
        stomp.classList.toggle('resting',h.bash>0)
        anthem.classList.toggle('resting',!crew||h.horn>0||horn<100)
        text(anthemName,!crew?say('No crew','无守军'):h.horn>0?Math.ceil(h.horn)+'s':horn<100?Math.floor(horn)+'%':song(ship.culture))
      }else{
        width(hp, h.hp / max)
        width(stamina, h.stamina / energy)
        text(hpText, waiting ? '—' : Math.ceil(h.hp) + (growing ? '/' : ' / ') + max)
        text(staminaText, waiting ? '—' : Math.floor(h.stamina) + (growing ? '/' + energy : ''))
      }
      text(indicator, ping ? ping + ' ' + t('ms') : '')
      indicator.classList.toggle('lag', ping > 160)
      this.supply?.update(f)
      this.skills?.update(combat,expedition)
      const dragon=f.basin?.journey?.dragon
      const flying=!expedition&&!!dragon?.mounted
      ride.toggleAttribute('hidden', !!expedition || !!ship || !h.hp || !!h.back || h.slot>=0 || dragon?.stage!=='grown' ||
        !dragon.ally || !!(dragon.partnerOwned ?? f.visiting) || flying || dist2(h,dragon.ally)<=152**2)
      wing.toggleAttribute('hidden', !flying)
      if(!ride.hidden)text(rideText,say('Ride','骑乘'))
      if(flying){
        gust.classList.toggle('resting',h.bash>0)
        dash.classList.toggle('resting',h.dash>0)
        const horn=local?.horn??0
        wingCall.classList.toggle('resting',h.horn>0||horn<100)
        text(callName,h.horn>0?Math.ceil(h.horn)+'s':horn<100?Math.floor(horn)+'%':dragon.warden?say('Vesper','维斯帕'):say('Horn','号角'))
      }
      const panelBusy=this.celebrating || this.sidebar || !!this.overview?.open || tactics.active
      this.legends?.update(f, panelBusy)
      this.lineage?.update(f,panelBusy)
      setHudAttribute(autoButton, 'aria-pressed', String(auto))
      text(autoText, (size?say('Auto ','自动 '):'')+ t(auto ? 'on' : 'off'))
      setHudAttribute(autoButton, 'aria-label', t('auto')+' '+t(auto?'on':'off'))
      if(size) setHudAttribute(autoButton, 'title', t('autoHelp'))
      const wall = f.growth && view && h.hp && h.order === 'charge' && breachTarget(view, me, h)
      const breach = wall && (wall.hp ? say('Breaching defenses','攻破城防') : say('Pushing through','突入城内'))
      const peace=view?.journey?.peaceAt!==undefined
      if(peace)text(chargeHint,say('Engage nearby enemies. Pinned support stays put.','迎击附近的敌人，定点支援部队留在原地。'))
      if (size && orderTick !== h.orderTick) {
        orderTick = h.orderTick
        for (const el of orders) el.setAttribute('aria-pressed', String(h.order === el.dataset.order))
        text(
          confirmation,
          peace && h.order==='charge' ? say('Charge!','冲锋！') :
          view?.ford && h.order==='charge' ? say('Charge the bridge!','冲上桥面！') : breach || (h.order==='charge'&&local?.sightedAt!==undefined?
            say('Charge the rival camp!','冲向敌方主营！'):t(h.order === 'hold' ? 'flagPlaced' : h.order === 'follow' ? 'followSent' : 'chargeSent')),
        )
      }
      if (size) {
        const active = local?.regrouping
          ? 'regroup'
          : h.order === 'hold'
            ? 'defending'
            : h.order === 'follow'
              ? 'following'
              : 'advancing'
        text(status, view?.ford ? '' : peace&&armySize&&active==='advancing'?say('Engaging nearby enemies','迎击附近敌人'):
          breach || t(armySize ? active : f.reserves[me] ? 'waveOrders' : 'outOfTroops'))
      }
      confirmation.toggleAttribute('hidden', !size || !armySize || orderTick <= 0 || f.tick - orderTick >= 132)
      if (size) status.toggleAttribute('hidden', !confirmation.hidden)
      if(view?.ford){
        alert.toggleAttribute('hidden', true)
        return
      }
      const attacking = f.exposed[enemy] && dist2(CAMPS[enemy], h) < (SIEGE_RADIUS + 60) ** 2
      // Warn off-camera commanders while an ordinary group still has time
      // to turn around. The warning never orders or recalls real troops.
      if(size && view && f.tick-lastTick>=5) {
        let attackers=0
        const threshold=Math.max(3,Math.ceil(size*.06))
        homeDanger=f.armies[enemy].some(u=>!!u.hp && dist2(CAMPS[me],u)<535**2 &&
          (!!(u.kind && TYPES[u.kind].major)|| ++attackers>=threshold))
      }
      const officeReady=!!view && canBuild(view,me)
      const danger=!!size && officeReady && (homeDanger || f.exposed[me] || !f.count[me])
      const relief=local?.squads.find(q=>q?.mission==='guard'&&dist2(q,CAMPS[me])<65**2)
      const distress= f.exposed[me] ? say('Camp exposed','主营暴露') : say('Enemy approaching camp','敌军逼近主营')
      const call = !f.count[me] ? t('noGuard') :
        relief ? join(distress,relief.state==='march'?say('Returning ','回防中 ')+relief.left:say('Guards ','守军 ')+relief.left) :
        local && !local.squads.includes(null) ? join(distress,say('Hold 1 · Recall','长按 1 召回小队')) :
        f.exposed[me] ? t('warn') : join(distress,say('B → Camp → Defend ›','B → 主营 → 防守 ›'))
      const risk = view && local && !danger && !waiting && !attacking
        ? view.sites.findIndex(p => p.owner === me && (p.contested || (p.evacuation &&
            p.evacuation.clear === undefined && f.tick - p.evacuation.start < 480)))
        : -1
      const raid = view && officeReady && !danger && !waiting && !attacking && risk < 0 && raidWarning(view, f.tick)
      const notice =
        !size ? '' :
        danger ? call :
        waiting ? '' :
        attacking ? t('strike') :
        risk >= 0 && view ? join(siteName(view, risk), officeReady ? say('Under attack · Defend ›','遇袭 · 派队防守 ›') : say('Under attack','遇袭')) :
        raid ? raid :
        view && (!hasCamp(view,enemy)||visibility(f,me,CAMPS[enemy])!==2) ? '' :
        !f.count[enemy] ? t('openCamp') :
        f.exposed[enemy] ? t('strike') :
        dist2(CAMPS[enemy], h) < (SIEGE_RADIUS + 60) ** 2 ? t('bring') : ''
      alert.toggleAttribute('hidden', !notice)
      text(alert, notice)
      alert.classList.toggle('danger', danger || risk >= 0 || !!raid)
      if (danger) alert.dataset.office='protect'
      else if (officeReady && risk >= 0) alert.dataset.office='protect/' + risk
      else if (raid) alert.dataset.office='protect/' + view!.empire!.raid!.target
      else delete alert.dataset.office
      alert.toggleAttribute('disabled', !officeReady || (!danger && risk < 0 && !raid))
      if (minimap && f.tick - lastTick >= 5) {
        lastTick = f.tick
        drawMap(minimap, f, me, this.office?.marker)
        const alert=this.reports?.marker
        if(alert)markAlarm(minimap,alert,minimap.canvas.width/FIELD.width,minimap.canvas.height/FIELD.height,true)
      }
    }
  }
  // Resolve modal choices first so even a paused promotion queues its receipt.
  resolvePrompts(f: Frame, me: Side) {
    this.armory?.promptSkills()
    this.rewards.update(f,me,this.celebrating||!!this.armory?.promptingSkills)
  }

  render(f: Frame, ping: number, auto: boolean) {
    this.update(f, ping, auto)
  }
}

function drawMap(g: CanvasRenderingContext2D, f: Frame, me: Side,selected?:{x:number;y:number}) {
  const X = g.canvas.width / FIELD.width,
    Y = g.canvas.height / FIELD.height
  g.clearRect(0, 0, 352, 184)
  g.fillStyle = '#a7cc8755'
  g.fillRect(0, 0, 352, 184)
  g.fillStyle = '#f7d69055'
  g.fillRect(0, 82, 352, 20)
  if (f.basin) miniDetails(g, f, X, Y, me)
  const own = armyColor(f,me)
  for (const s of SIDES) {
    armyPips(g,f,me,s,g.canvas.width,g.canvas.height,true)
    const c = CAMPS[s]
    if (!hasCamp(f.basin, s)) continue
    const state = f.basin && (s !== me || f.basin.journey?.realms) ? visibility(f, me, c) : 2
    if (!state) continue
    g.fillStyle = state === 1 ? '#a28988' : f.partner && !s ? playerColor(0).base : armyColor(f,s)
    g.strokeStyle = state === 2 && f.exposed[s] ? '#ffe337' : '#101729'
    g.lineWidth = 3
    g.fillRect(c.x * X - 10, c.y * Y - 10, 20, 20)
    if (!s && f.partner && !f.basin?.journey?.realms) {
      g.fillStyle = playerColor(1).base
      g.fillRect(c.x * X, c.y * Y - 10, 10, 20)
    }
    g.strokeRect(c.x * X - 10, c.y * Y - 10, 20, 20)
  }
  if(f.basin) ferryMarks(g,f,X,Y,me)
  const post = f.heroes[me].post
  if (post) {
    const x = post.x * X,
      y = post.y * Y
    g.strokeStyle = f.partner ? own : '#ffe785'
    g.lineWidth = 3
    g.beginPath()
    g.arc(x, y, guardRadius(f.growth ? f.count[me] : f.size) * X, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#131e30'
    g.fillRect(x - 3, y - 32, 7, 33)
    g.fillRect(x, y - 32, 23, 17)
    g.fillStyle = f.partner ? own : '#ffe36e'
    g.fillRect(x - 1, y - 30, 3, 30)
    g.fillRect(x + 1, y - 30, 20, 13)
  }
  if(!me)reinforcementMarks(g,f,g.canvas.width,g.canvas.height)
  const hero = f.heroes[me]
  mapDeathPin(g, f, me)
  const partner = chartPartner(f)
  if (partner) otherPin(g,f,{x:partner.x * X,y:partner.y * Y},{x:hero.x * X,y:hero.y * Y},11)
  for (const s of [foe(me), me]) {
    const h = f.heroes[s]
    if (!h.hp || (f.basin && s !== me && visibility(f,me,h) !== 2)) continue
    const x = h.x * X,
      y = h.y * Y
    if (s === me && f.partner) {
      heroPin(g,x,y,own,9)
      continue
    }
    g.beginPath()
    g.moveTo(x, y - 12)
    g.lineTo(x + 10, y)
    g.lineTo(x, y + 12)
    g.lineTo(x - 10, y)
    g.closePath()
    g.fillStyle = me === s ? '#ffe852' : s ? '#ff6043' : '#52afff'
    g.strokeStyle = '#11182a'
    g.lineWidth = 3
    g.fill()
    g.stroke()
  }
  if (f.basin) raidMarks(g, f, me, g.canvas.width, g.canvas.height, true)
  const seat = councilTown(f.basin)
  if (seat) crownPin(g, { x: seat.x * X, y: seat.y * Y }, 1.25)
  if(selected && (!f.basin || visibility(f,me,selected))){
    const x=Math.round(selected.x*X),y=Math.round(selected.y*Y)
    targetCorners(g,x,y,16,16,f.partner ? own : undefined)
  }
}
