import { captureReadout } from './capture'
import { cityNews, cityStatus, knownTown, relations } from './citySigns'
import { SHARES, type Assignment, type Share } from '../game/content'
import { FERRY_SITE, crossingPlan } from '../game/ferry'
import { hasCamp, PIERS } from '../game/map'
import { previewMission, sameMission, type MissionPreview, type MissionRoute } from '../game/mission'
import { frontier, hiddenGoal, revisit, scoutPreview } from '../exploration'
import { visibility } from '../game/vision'
import { worldName } from '../game/atlas'
import { CAMPS, CAMP_HP, FIELD, homeBank, clamp, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { RouteAtlas } from '../game/routes'
import { t, zh } from '../i18n'
import { suggestedTarget } from '../tactics'
import { wildPlaces } from '../game/wilderness'
import type { FrontierTown } from '../game/frontier'
import { wildAt, wildName, wildReport } from './wildGuide'
import { chartFire, lit } from './mapFog'
import { CampaignMap, chartTown, mapPoints, nearestPoint, targetLabel } from './cartography'
import { armyColor } from './mapPlayers'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { cultureName, otherTown, townName, townOwner, townRank, townRole, townTrait } from './frontierText'
import { objective } from './expedition'
import { raidText } from './disruption'
import { danger } from './guidance'
import { sealAt } from '../game/stormRules'
import { stormLink, stormOrder, stormTime } from './stormText'
import { battleClock, join, pct, say, siteName } from './insight'
import { dayNumber } from '../game/campaignTime'
import { raidLocations } from './raidMap'
import {
  assignmentStatus,
  commandName,
  commitment,
  eventAdvice,
  fighterText,
  latestReport,
  manpower,
  positionReport,
} from './mapReport'
import { blockage, compareRoutes } from './routeText'
import { sky } from './signals'
import { missionOutcome, squadComposition, squadState } from './squadHud'
import './overview.css'

function townReport(f: Frame, s: Side, town: FrontierTown) {
  const j=f.basin?.journey,terms=relations(town,j)
  if(terms)return {
    label:join(cityStatus(town,j),terms.state==='neutral'&&say('Neutral','中立')),
    benefit:cityNews(f,town)??'',
    note:terms.state==='war'?say('A treaty can reopen trade.','议和后可恢复通商。'):
      say('Troops may stand by without declaring war.','可派部队驻足，不会宣战。'),
  }
  if (f.basin?.journey?.realms && visibility(f,s,town)!==2) return {
    label: join(townRank(town), town.population + say(' residents', ' 人')),
    benefit: cultureName(town),
    note: say('Last seen · Send scouts for news','上次探查 · 派斥候获取消息'),
  }
  const capture=!s?captureReadout(f,town,true):undefined
  const outpost = f.basin!.wilderness?.[town.wild]
  const other = otherTown(town,f.basin?.journey)
  const claim = other==='war'?say('Clear the defenders · F at the flag','击退守军 · 到旗帜旁按 F'):
    other==='peace'?say('At peace','和平共处'):!outpost ? objective(f, s, town.site) :
    outpost.claim >= 0 ? (outpost.claim === s ? say('Our claim ', '我方占领 ') : say('Enemy claim ', '敌方占领 ')) + pct(outpost.progress) :
    town.owner === s ? '' : join(
      outpost.guards > 0 && outpost.guards + say(' guards', ' 名守卫'),
      town.owner < 0 ? say('Hold for 2s', '驻留 2 秒') : say('Hold for 4s', '驻留 4 秒'),
    )
  return {
    label: join(townOwner(town,f.basin?.journey), townRank(town), town.population + say(' residents', ' 人')),
    benefit: join(cultureName(town), townRole(town) + say(' recruits', '增援'), townTrait(town)),
    note: f.basin?.journey && visibility(f,s,town)!==2 ? say('Last seen · Send scouts for news','上次探查 · 派斥候获取消息') :
      capture?join(capture.title,capture.note):
      claim || (town.danger ? say('Recruitment paused during battle', '交战时暂停征募') :
      town.recruits + say(' trained here', ' 人已在此受训')),
  }
}

const mapTitle = () => say('Exploration map', '探索地图')
const button = (name: string, label: string, key?: string) =>
  `<button type="button" class="ui-button" data-atlas="${name}">${key ? '<kbd class="ui-key">' + key + '</kbd>' : ''}<span>${label}</span></button>`
export function mapLauncher() {
  return `<button id="chart-tip" data-atlas="open" hidden aria-controls="overview">
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M9 9 12 0l3 9 9 3-9 3-3 9-3-9-9-3Z"/><path fill="#1b4051" d="m12 3 1.9 7 7 2h-9v9l-2-7-7-2h9Z"/></svg>
    <span><b>${say('Send scouts','派出侦察队')}</b><small>${say('Find the enemy camp','寻找敌方主营')}</small></span><kbd>M</kbd></button>
    <button id="open-map" data-atlas="open" aria-label="M · ${mapTitle()}" aria-controls="overview" aria-expanded="false"><kbd>M</kbd><span>${say('Map', '地图')}</span></button>`
}
export function overviewMarkup() {
  return `<section id="overview" aria-label="${mapTitle()}" hidden>
    <header class="chart-head">
      <h2><kbd class="ui-key">M</kbd><span class="chart-world">${mapTitle()}</span></h2>
      <div><strong class="chart-clock"></strong><span class="chart-camps"></span></div>
      ${button('hazard', '', '!')}
      ${button('close', say('Back to battle', '返回战斗'), 'Esc')}
    </header>
    <div class="chart-board">
      <div class="chart-field">
        <canvas tabindex="0" role="application" aria-label="${say('Battle map. Arrows change destination. Enter confirms.', '战场地图。方向键切换目标，回车确认。')}" aria-describedby="destination"></canvas>
        <div class="chart-key">
          <strong class="chart-progress"></strong>
          <span><b class="memory"></b>${say('Last seen', '曾探索')}</span>
          <span><b class="mine"></b><span class="chart-friend"></span></span>
          <span hidden><b class="partner"></b><span class="chart-partner"></span></span>
          <span><b class="theirs"></b><span class="chart-enemy"></span></span>
          <span><b class="contested"></b>${say('Contested', '争夺中')}</span>
        </div>
      </div>
      <div class="chart-nav">
        ${button('scout', say('Scout', '侦察'), 'R')}
        ${button('previous', say('Prev', '上一个'), '←')}
        ${button('next', say('Next', '下一个'), '→')}
        ${button('ground', say('Ground', '地面'), 'G')}
        ${button('lead', say('Suggested', '建议目标'))}
        ${button('pier', say('Ferry raid', '渡河突袭'))}
        ${button('more', say('More', '更多'))}
      </div>
      <div class="chart-squads" hidden>
        ${[1, 2, 3].map((i) => button('slot' + i, '', String(i))).join('')}
        ${button('add', say('Reinforce', '增援'))}
        ${button('recall', say('Recall', '召回'))}
      </div>
    </div>
    <aside class="chart-side">
      <div class="chart-peek" aria-hidden="true"></div>
      <div class="chart-fighter"><span></span><b></b></div>
      <div class="chart-detail" tabindex="0">
        <h3 id="destination"></h3>
        <p class="chart-control"></p>
        ${button('diplomacy',say('Diplomacy & trade','外交与通商'))}
        <p class="chart-effect"></p>
        <p class="chart-note"></p>
        <p class="chart-warning"></p>
        <p class="chart-recent"></p>
        <p class="chart-raids"></p>
      </div>
    </aside>
    <footer class="chart-order">
      <div class="chart-plan">
        <h3 class="chart-mission"></h3>
        <strong class="chart-manpower"></strong>
        <p class="chart-composition"></p>
        <p class="chart-ending"></p>
      </div>
      <div class="chart-route">
        <div>${button('walk', '')}${button('ferry', '')}</div>
        <strong class="chart-way"></strong>
        <p class="chart-stages"></p>
      </div>
      <div class="chart-commit">
        <div class="chart-share">${button('less', say('Fewer', '减少'), '−')}<strong></strong>${button('extra', say('More', '增加'), '+')}</div>
        ${button('send', '', 'Enter')}
        <p role="status" class="chart-status"></p>
      </div>
    </footer>
  </section>`
}

type Selection = {
  at: Vec
  slot?: number
  share: Share
  op: NonNullable<Assignment['op']>
  route?: MissionRoute
  inspect?: boolean
}

const set = (el: Element, value: string) => {
  if (el.textContent !== value) el.textContent = value
}
const reviewLabel = () => say('Review changes', '查看变更')

export class Overview {
  reports?:import('./fieldReports').FieldReports
  onDiplomacy?:(town:number)=>void
  private box: HTMLElement
  private map: CampaignMap
  private atlas = new RouteAtlas()
  private elements = new Map<string, HTMLElement>()
  private lastFrame?: Frame
  private selection?: Selection
  private reviewed?: MissionPreview
  private stale = false
  private resume = false
  private ground = false
  private scout = false
  private introduced = false
  private hazard?: { serial:number, index:number }
  private more = false
  private auto = false
  private drawn = -1
  private resize?: ResizeObserver
  private ticket = 0
  private issuing = false
  private feedback = ''
  private pointer?: { id: number; at: EventTarget | null; review: MissionPreview; releasedTouch?: boolean }
  constructor(
    private root: HTMLElement,
    private side: Side,
    private issue: (a: Assignment) => void,
  ) {
    this.box = root.querySelector('#overview')!
    this.map = new CampaignMap(this.box.querySelector('canvas')!, side)
    this.box.addEventListener('pointerdown', (e) => {
      this.pointer =
        e.button === 0 && this.reviewed
          ? { id: e.pointerId, review: this.reviewed, at: (e.target as Element).closest('button,canvas') }
          : undefined
    })
    this.box.addEventListener('pointerup', (e) => {
      // WebKit can follow a touch with a compatibility mouse click carrying
      // a different pointer ID. Only accept it after the original tap ends.
      const pointer = this.pointer
      if (pointer && e.isPrimary && e.pointerType === 'touch' && pointer.id === e.pointerId)
        pointer.releasedTouch = pointer.at === (e.target as Element).closest('button,canvas')
    })
    this.box.addEventListener('pointercancel', () => (this.pointer = undefined))
    this.box.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('button,canvas')
      const pointer = this.pointer
      this.pointer = undefined
      if (!this.open || !el || !this.lastFrame) return
      if (e.detail > 0) {
        if (!pointer || el !== pointer.at || this.reviewed !== pointer.review) return
        if ('pointerId' in e && e.pointerId !== pointer.id &&
            !(pointer.releasedTouch && e.pointerType === 'mouse')) return
      }
      if (el instanceof HTMLCanvasElement) {
        const point = this.map.locate(e, this.lastFrame)
        const h = this.lastFrame.heroes[this.side]
        if (sealAt(this.lastFrame.basin!.event,point)>=0)this.pick(point)
        else if (this.selection?.slot && h.hp && dist2(h, point) < 33 ** 2 && this.squad()) this.change('recall')
        else this.pick(point)
      } else if (el.dataset.atlas) this.press(el.dataset.atlas)
    })
  }
  get open() {
    return !this.box.hidden
  }
  private node(selector: string) {
    if (!this.elements.has(selector))
      this.elements.set(selector, this.box.querySelector<HTMLElement>(selector)!)
    return this.elements.get(selector)!
  }
  private btn(name: string) {
    return this.node('[data-atlas="' + name + '"]') as HTMLButtonElement
  }
  private write(name: string, value: string) {
    set(this.node('.chart-' + name), value)
  }
  private label(name: string, value: string) {
    set(this.btn(name).querySelector('span')!, value)
  }
  private squad() {
    return this.selection?.slot
      ? this.lastFrame!.basin!.teams[this.side].squads[this.selection.slot - 1]
      : null
  }
  private canvasFocus() {
    this.node('canvas').focus({ preventScroll: true })
  }
  private align = () => {
    if (!this.open) return
    const r = this.node('.chart-peek').getBoundingClientRect()
    const field = document.getElementById('field')!
    if (!r.width || !r.height) {
      field.style.removeProperty('transform')
      this.draw()
      return
    }
    field.style.transform =
      'translate(' +
      Math.round(r.x + r.width / 2 - innerWidth / 2) +
      'px,' +
      Math.round(r.y + r.height / 2 - innerHeight / 2) +
      'px)'
    this.draw()
  }
  launch() {
    const f = this.lastFrame
    if (!f?.basin || this.open || f.outcome !== null) return
    this.box.hidden = false
    this.box.scrollTop = 0
    this.introduced = true
    this.write('world', worldName(zh))
    this.root.classList.add('mapping')
    this.root.querySelector('#open-map')!.setAttribute('aria-expanded', 'true')
    this.resize = new ResizeObserver(this.align)
    this.resize.observe(this.node('.chart-peek'))
    this.resize.observe(this.box)
    this.resize.observe(this.node('canvas'))
    if(this.reports?.tracked){
      this.resume=this.scout=false
      this.selection=undefined
      this.more=!f.basin.teams[this.side].squads.includes(null)
      this.pick(this.reports.tracked.destination)
    } else if (!this.resume || !this.selection) {
      this.more = !f.basin.teams[this.side].squads.includes(null)
      this.selection = undefined
      this.pick(suggestedTarget(f, this.side))
    } else {
      this.resume = false
      this.stale = true
      this.canvasFocus()
    }
    this.align()
  }
  close(recover = false) {
    this.pointer = undefined
    this.resume = recover && this.open
    this.ground = this.scout = false
    this.feedback = ''
    if (!this.resume) this.selection = this.reviewed = undefined
    if (!this.open) return
    this.resize?.disconnect()
    this.resize = undefined
    this.box.hidden = true
    this.root.classList.remove('mapping')
    document.getElementById('field')!.style.removeProperty('transform')
    const opener = this.root.querySelector<HTMLButtonElement>('#open-map')!
    opener.setAttribute('aria-expanded', 'false')
    if (!document.hidden) opener.focus({ preventScroll: true })
  }
  private preview() {
    const c = this.selection!, f = this.lastFrame!, s = this.side
    const aiming = c.op === 'send' && !c.inspect
    // A public seal is an exact guard destination, even beyond the fog.
    // No other structures or units on its road are revealed by this order.
    if(aiming&&!this.scout&&sealAt(f.basin!.event,c.at)>=0)
      return previewMission(f,s,c.at,c.slot,c.share,c.op,c.route)
    if (aiming && (this.scout || !visibility(f, s, c.at))) return scoutPreview(f, s, c.at, c.slot)
    const p = previewMission(f, s, c.at, c.slot, c.share, c.op, c.route)
    if (aiming && hiddenGoal(f, s, p)) return scoutPreview(f, s, c.at, c.slot)
    return aiming ? revisit(f, s, p, c.share) : p
  }
  private resetReview() {
    this.reviewed = this.preview()
    this.stale = false
    this.feedback = ''
    this.node('.chart-detail').scrollTop = 0
    this.draw()
    this.canvasFocus()
  }
  private pick(at: Vec, keepGround = false) {
    const old = this.selection
    if(sealAt(this.lastFrame!.basin!.event,at)>=0)this.scout=false
    this.selection = { at: { x: at.x, y: at.y }, slot: old?.slot, op: 'send', share: old?.share ?? 15 }
    if (!keepGround) this.ground = false
    this.resetReview()
  }
  private chooseSlot(id: number) {
    const c = this.selection!,
      q = this.lastFrame!.basin!.teams[this.side].squads[id - 1]
    this.more = true
    this.ground = this.scout = false
    this.selection = { slot: id, at: q ? { x: q.x, y: q.y } : c.at, share: c.share, op: 'send', inspect: !!q }
    this.resetReview()
  }
  private change(op: 'recall' | 'reinforce') {
    const c = this.selection!,
      q = this.squad()
    if (!q) return
    this.scout = false
    this.selection = { ...c, op, inspect: false, at: { x: q.x, y: q.y }, route: undefined }
    this.resetReview()
  }
  private cycle(delta: number) {
    this.scout = false
    const targets = mapPoints(this.lastFrame!, this.side)
    if (!targets.length) return
    this.pick(targets[(nearestPoint(targets, this.selection!.at) + delta + targets.length) % targets.length])
  }
  private size(delta: number) {
    const c = this.selection!
    if (this.reviewed?.order.scout || c.op === 'recall' || (this.squad() && c.op !== 'reinforce')) return
    c.share = SHARES[clamp(SHARES.indexOf(c.share) + delta, 0, SHARES.length - 1)]
    c.route = undefined
    this.resetReview()
  }
  private crossing() {
    const f = this.lastFrame!,
      v = f.basin!,
      s = this.side
    if (!visibility(f, s, v.sites[FERRY_SITE])) return
    this.scout = false
    const bank = homeBank(s)
    const pier = dist2(this.selection!.at, PIERS[foe(bank)]) < 100 ** 2 ? foe(bank) : bank
    const plan = crossingPlan(v, s, f.armies[s], pier, undefined, false)
    const b = v.buildings[plan.post]
    if (v.sites[FERRY_SITE].owner !== s || !b || visibility(f,s,b) !== 2) {
      this.pick(v.sites[FERRY_SITE])
      return
    }
    // A guard already at this pier takes priority over every free slot.
    // Keep its original members and show a redirect, never a second squad.
    const reuse = v.teams[s].squads[plan.slot]
    this.ground = false
    this.selection = {
      slot: reuse ? plan.slot + 1 : undefined,
      at: { x: b.x, y: b.y },
      op: 'send',
      share: 15,
    }
    if (reuse) this.more = true
    this.resetReview()
  }
  private press(name: string) {
    if (!this.lastFrame || !this.selection || !this.open) return
    const c = this.selection,
      f = this.lastFrame
    if (name === 'close') {
      this.close()
      return
    }
    if (this.ticket) return
    if(name==='diplomacy'){
      const town=Number(this.btn(name).dataset.town)
      if(this.onDiplomacy&&Number.isInteger(town)){
        this.close()
        this.onDiplomacy(town)
      }
      return
    }
    if (name === 'next' || name === 'previous') this.cycle(name === 'next' ? 1 : -1)
    if (name === 'lead') {
      this.scout = false
      this.pick(suggestedTarget(f, this.side))
    }
    if (name === 'scout') {
      this.scout = !this.scout
      this.selection = undefined
      this.pick(this.scout && !visibility(f,this.side,c.at) ? c.at : this.scout ? frontier(f,this.side) : f.heroes[this.side])
    }
    if (name === 'ground') {
      this.ground = !this.ground
      this.draw()
      this.canvasFocus()
    }
    if (name === 'pier') this.crossing()
    if (name === 'hazard') {
      this.scout = false
      const event = f.basin!.event
      const fronts = event?.points
      if (event && fronts?.length) {
        const last = this.hazard
        const index = (last?.serial === event.serial ? last.index + 1 : this.side) % fronts.length
        this.hazard = { serial: event.serial, index }
        this.pick(fronts[index])
      }
      const warning = this.node('.chart-warning')
      const card = this.node('.chart-detail')
      card.scrollTop +=
        Math.min(0, warning.getBoundingClientRect().top - card.getBoundingClientRect().top - 8) +
        Math.max(0, warning.getBoundingClientRect().bottom - card.getBoundingClientRect().bottom + 8)
      if (!fronts?.length) this.btn('hazard').focus({ preventScroll: true })
    }
    if (name === 'more') {
      this.more = !this.more
      this.draw()
    }
    if (name.startsWith('slot')) this.chooseSlot(Number(name.at(-1)))
    if (name === 'add' || name === 'recall') this.change(name === 'add' ? 'reinforce' : 'recall')
    if (name === 'less' || name === 'extra') this.size(name === 'extra' ? 1 : -1)
    if (name === 'walk' || name === 'ferry') {
      if (this.stale) return
      c.route = name
      this.resetReview()
    }
    if (name === 'send') this.confirm()
  }
  key(key: string, repeat = false, backwards = false) {
    if (!this.open || !this.selection) return false
    if (key === 'Escape' || key === 'KeyM') {
      if (!repeat) this.close()
      return true
    }
    if (['KeyV', 'KeyL', 'KeyI', 'KeyT', 'KeyB', 'KeyZ', 'KeyF', 'KeyX'].includes(key)) {
      if (!repeat) this.close()
      return repeat
    }
    if (key === 'Tab') {
      if (repeat) return true
      const nodes = [
        ...this.box.querySelectorAll<HTMLElement>('canvas,button:not(:disabled),[tabindex="0"]'),
      ].filter((el) => el.offsetWidth > 0)
      const i = nodes.indexOf(document.activeElement as HTMLElement)
      nodes[(i + nodes.length + (backwards ? -1 : 1)) % nodes.length]?.focus({ preventScroll: true })
      return true
    }
    if (key === 'PageUp' || key === 'PageDown') {
      const card = this.node('.chart-detail')
      card.scrollTop += card.clientHeight * 0.8 * (key === 'PageUp' ? -1 : 1)
      return true
    }
    if (key === 'Enter' || key === 'NumpadEnter') {
      if (!repeat) {
        const focused = document.activeElement
        this.press(
          focused instanceof HTMLButtonElement && this.box.contains(focused)
            ? focused.dataset.atlas!
            : 'send',
        )
      }
      return true
    }
    if (this.ground && key.startsWith('Arrow')) {
      if (!repeat && !this.ticket) {
        const { x, y } = this.selection.at
        this.pick(
          {
            x: clamp(x + (key === 'ArrowLeft' ? -90 : key === 'ArrowRight' ? 90 : 0), 34, FIELD.width - 34),
            y: clamp(y + (key === 'ArrowUp' ? -90 : key === 'ArrowDown' ? 90 : 0), 34, FIELD.height - 34),
          },
          true,
        )
      }
      return true
    }
    const action: Record<string, string> = {
      KeyG: 'ground',
      KeyR: 'scout',
      ArrowRight: 'next',
      ArrowLeft: 'previous',
      ArrowUp: 'extra',
      ArrowDown: 'less',
      Equal: 'extra',
      Minus: 'less',
      NumpadAdd: 'extra',
      NumpadSubtract: 'less',
    }
    const operation = /^(?:Digit|Numpad)[123]$/.test(key) ? 'slot' + key.at(-1) : action[key]
    if (operation) {
      if (!repeat) this.press(operation)
      return true
    }
    return false
  }
  track(ticket: number) {
    if (this.issuing) this.ticket = ticket
  }
  private confirm() {
    if (!this.lastFrame || !this.selection || this.ticket || !this.reviewed) return
    if (this.stale) {
      const c = this.selection
      c.route = undefined
      if (this.squad() && this.reviewed.order.stamp !== this.squad()?.ordered) this.chooseSlot(c.slot!)
      else this.pick(c.at)
      return
    }
    if (this.selection.inspect) return
    const p = this.preview()
    if (!sameMission(this.reviewed, p) || p.order.scout !== this.reviewed.order.scout) {
      this.stale = true
      this.draw()
      return
    }
    if (p.blocked) {
      this.draw()
      return
    }
    if (p.order.plan) {
      const choice = this.atlas.compare(
        this.lastFrame.basin!,
        this.side,
        p.goal,
        p.units,
        p.passage,
        this.lastFrame.armies[foe(this.side)],
        this.lastFrame.tick,
      )
      if (
        (p.route === 'ferry' &&
          (!choice.ferry ||
            choice.ferry.gather.risk === 'blocked' ||
            choice.ferry.onward.risk === 'blocked')) ||
        (p.route !== 'ferry' && choice.walk.risk === 'blocked' && p.order.op !== 'recall')
      )
        return
    }
    // Do not let a stale pointerup or key repeat attach to a second send.
    this.pointer = undefined
    this.issuing = true
    try {
      this.issue(p.order)
    } finally {
      this.issuing = false
    }
    this.feedback = this.ticket ? say('Awaiting confirmation', '等待确认') : t('orderQueueFull')
    this.draw()
  }
  update(f: Frame, auto: boolean) {
    if (this.lastFrame && f.round !== this.lastFrame.round) {
      this.close()
      this.ticket = 0
      this.introduced = false
    }
    const tip = this.root.querySelector<HTMLElement>('#chart-tip')
    if (tip) tip.hidden = this.introduced || !f.basin || !hasCamp(f.basin, foe(this.side)) || f.tick > 90 * 60 || f.outcome !== null
    this.auto = auto
    this.lastFrame = f
    if (this.ticket && f.ack.last >= this.ticket) {
      const result = f.ack.recent.find((r) => r[0] === this.ticket)?.[2]
      this.ticket = 0
      // A boarding order returns its own positive notice. Leaving the
      // preview armed here would invite a second dispatch after launch.
      if (result === 'ok' || result === 'ferryGo') {
        this.close()
        return
      }
      this.stale = true
      this.feedback = result ? t(result) : say('Check orders before retrying', '请核对命令后再试')
    }
    if (this.open && (f.outcome !== null || !f.basin)) {
      this.close()
      return
    }
    if (this.open && (this.drawn < 0 || f.tick - this.drawn >= 5 || f.tick < this.drawn)) this.draw()
  }
  private draw() {
    if (!this.open || !this.lastFrame || !this.selection || !this.reviewed) return
    const s = this.side,
      f = this.lastFrame,
      v = f.basin!,
      team = v.teams[s],
      e = v.event,
      c = this.selection
    this.drawn = f.tick
    const p = this.preview(),
      q = this.squad()
    if (!sameMission(p, this.reviewed) || p.order.scout !== this.reviewed.order.scout) this.stale = true
    const ageChanged = this.stale
    const scout = !!p.order.scout
    const seen = visibility(f, s, p.goal)
    const seal=scout||p.goal.mission!=='guard'?-1:sealAt(e,p.goal)
    const storm=seal>=0?e!.storm![seal]:undefined
    const distant = !storm && seen < 2 && !scout && p.goal.mission !== 'return'
    const charted = !scout && !!p.order.plan && !distant
    const r = this.atlas.compare(v, s, p.goal, charted ? p.units : [], p.passage, f.armies[foe(s)], f.tick)
    const fire = p.goal.mission === 'return' ? -1 : chartFire(f,s,p.goal)
    const find=p.goal.mission==='return' ? -1 : wildAt(f,s,p.goal)
    const candidate=chartTown(v,p.goal.site,find)
    // A claim from beyond the fog identifies its sender, not its garrison.
    const town=candidate&&knownTown(f,candidate,s)?candidate:undefined
    const terms=town&&!storm?relations(town,v.journey):undefined
    const talk=this.btn('diplomacy')
    talk.hidden=!this.onDiplomacy||!terms?.known
    talk.disabled=!!this.ticket
    if(town&&!talk.hidden)talk.dataset.town=String(town.id)
    const report = storm?stormOrder(f,e!,seal):town ? townReport(f, s, town) : find>=0 ? wildReport(f,s,find) : fire >= 0 ? {
      label: lit(f,s,fire) ? say('Lit · Permanent vision', '已点燃 · 永久视野') : say('Unlit · +6 civilization points', '未点燃 · +6 文明点数'),
      benefit: say('Bring your commander or troops to the watchfire. Once lit, it keeps the surrounding land visible.', '统帅或部队靠近即可点燃烽火台，永久照亮周围区域。'),
      note: say('Both armies can light this beacon independently.', '双方均可独立点燃。')
    } : scout ? {
      label: say('Click anywhere to scout', '点击地图选择侦察地点'),
      benefit: say('Red rings mark danger. Scouts turn back under attack.', '红圈标记危险区。侦察队遇袭会撤退。'),
      note: say('Scout the edges. Purple lairs can wipe out an expedition.', '先侦察边缘。紫色巢穴足以覆灭一支远征军。')
    } : distant ? {
      label: seen ? say('Outside your vision', '当前视野外') : say('Uncharted', '尚未探索'),
      benefit: say('Send troops to secure this area, or scout first to check for enemies.', '派兵前往此地，或先侦察敌情。'),
      note: ''
    } : positionReport(f, s, p)
    const route = compareRoutes(f, p, r)
    const onBoat = p.route === 'ferry'
    const inspecting = !!(c.inspect && q)
    const free = !q || c.op === 'reinforce'
    const sending = p.order.op !== 'recall'
    const target = storm ? stormLink(f,storm) : town ? townName(town) : find>=0 ? wildName(wildPlaces(v)[find].kind) : fire >= 0 ? say('Watchfire', '烽火台') : scout ? (seen ? say('Scout the area', '侦察此地') : say('Uncharted land', '未知领土')) :
      !seen ? say('Uncharted land', '未知领土') : targetLabel(v, s, p.goal)
    const travel = sending && !inspecting && !!p.units.length && !ageChanged
    const failed = !!p.blocked || (charted && travel && !!route.risk)
    this.box.dataset.scout = String(scout)
    this.box.dataset.alert = danger(f, s) ? 'danger' : 'safe'
    this.box.dataset.advanced = String(this.more)
    this.write(
      'clock',
      join(
        (v.journey?.memory?say('Day ','第 ')+dayNumber(f.tick)+say(' · ',' 天 · '):say('World · ', '世界 · ')) + sky(v.stage),
        battleClock(f),
        say('Era ', '时代 ') + ['I', 'II', 'III', 'IV'][team.era],
      ),
    )
    this.write(
      'camps',
      join(
        !hasCamp(v,foe(s)) ? say('Rival defeated','敌国已败') :
          visibility(f,s,CAMPS[foe(s)]) ? say('Enemy camp located','已找到敌方主营') : say('Find the enemy camp','寻找敌方主营'),
        hasCamp(v, s) && say('Our camp ', '我方主营 ') + pct(f.camps[s] / CAMP_HP),
      ),
    )
    this.btn('hazard').hidden = !e
    this.box.dataset.storm=String(e?.name==='storm')
    set(this.node('[data-atlas="hazard"] kbd'),e?.name==='storm'?'ϟ':'!')
    if (e)
      this.label(
        'hazard',
        join(
          t(e.name),
          e.storm?stormTime(e):e.active && !v.journey?.afterlife?.moon ? say('Until cleared', '持续到解决') : Math.ceil(e.left) + t('sec'),
        ),
      )
    const raid = raidLocations(f, s)
    const threatened = raid && chartTown(v, raid.target, -1)
    const alert = raid && join(
      threatened ? townName(threatened) : siteName(v, raid.target),
      raid.stage === 'battle' ? say('Reinforce now', '立即增援') :
      raid.stage === 'muster' && raid.origin ? say('Stop the raid at the gold flag', '夺取金旗据点，阻止突袭') :
        say('Intercept the raiders before they arrive', '在敌军抵达前拦截'),
    )
    this.write('warning', join(alert, eventAdvice(f, s, c.at)))
    this.write('friend', f.partner ? (localSeat(f)+1)+'P · '+say('You ', '你 ')+(v.journey?.company?.length ?? 0) :
      say('Us ', '我方 ') + f.count[s])
    this.node('.chart-partner').parentElement!.hidden = !f.partner
    this.node('.chart-key').classList.toggle('duo', !!f.partner)
    if (f.partner) {
      const atWar = v.journey?.realms?.mode === 'war'
      this.write('partner', (partnerSeat(f)+1)+'P · '+(atWar ? say('× Rival','× 敌对') :
        v.journey?.realms ? say('Peace','和平') : say('Ally','队友')))
      this.node('.chart-key .partner').style.backgroundColor = playerColor(partnerSeat(f)).base
    }
    this.write('enemy', say('In sight ', '视野内敌军 ') + f.armies[foe(s)].filter(u=>u.hp && visibility(f,s,u)===2).length)
    this.node('.chart-key .mine').style.backgroundColor = armyColor(f,s)
    this.node('.chart-key .theirs').style.backgroundColor = armyColor(f,foe(s))
    this.write('fighter span', fighterText(f, s))
    this.write(
      'fighter b',
      danger(f, s) ? say('Danger', '危险') : this.auto ? say('Auto on', '自动开启') : say('Live', '实时'),
    )
    set(this.node('#destination'), target)
    this.write('control', report.label)
    this.write('effect', report.benefit)
    this.write('note', join(report.note, charted && travel && route.loading))
    this.write('recent', latestReport(f, s))
    const defender = v.buildings[p.goal.post]?.owner
    const last =
      defender !== undefined
        ? v.teams[defender].raids?.find(
            (x) => x.post === p.goal.post && x.serial === (v.buildings[x.post]?.serial ?? 0),
          )
        : undefined
    const shown = last && defender !== undefined ? raidText(f, defender, last) : ''
    this.write('raids', shown === this.node('.chart-recent').textContent ? '' : shown)
    const suggested = suggestedTarget(f,s)
    this.label(
      'lead',
      v.buildings.some((b) => b === suggested) ? say('Defend now', '紧急防守') : say('Suggested', '建议目标'),
    )
    this.btn('pier').hidden = !visibility(f,s,v.sites[FERRY_SITE])
    this.label('pier', v.sites[FERRY_SITE].owner === s ? say('Ferry raid', '渡河突袭') : t('ferry'))
    this.btn('scout').setAttribute('aria-pressed', String(this.scout))
    this.btn('scout').title = this.scout ? say('Return to troop orders', '返回小队指令') : say('Scout any destination', '侦察任意地点')
    this.btn('ground').setAttribute('aria-pressed', String(this.ground))
    this.btn('more').setAttribute('aria-expanded', String(this.more))
    this.label('more', this.more ? say('Less', '收起') : say('More', '更多'))
    this.node('.chart-squads').hidden = !this.more
    for (const [i, job] of team.squads.entries()) {
      const name = 'slot' + (i + 1)
      this.label(
        name,
        job
          ? join(String(job.left), team.sailing === i + 1 ? t('ferry') : job.scout && job.mission !== 'return' ? say('Scouts', '侦察队') : squadState(job.state))
          : say('Free', '空闲'),
      )
      this.btn(name).setAttribute('aria-pressed', String(c.slot === i + 1))
      this.btn(name).title = job ? assignmentStatus(f, s, i + 1, job) : say('Start a mission', '新建任务')
    }
    this.btn('add').disabled = !q || q.mission === 'return' || c.slot === team.sailing
    this.btn('recall').disabled = !q || q.mission === 'return'
    const mission =
      inspecting && q ? assignmentStatus(f, s, p.id, q) : join(scout ? say('Scouts', '侦察') : distant ? say('March', '行军') : commandName(p), t('squad') + ' ' + p.id)
    this.write('mission', mission)
    this.write('manpower', manpower(p))
    this.write('composition', squadComposition(p))
    this.write(
      'ending',
      inspecting
        ? say('Pick a new destination, reinforce or recall', '选择新目标、增援或召回')
        : storm?say('Hold 4s · Returns on reopening','驻守 4 秒 · 通路后自动返回'):
        terms&&!scout&&p.goal.mission==='guard'?say('Stand by · No attack','驻足 · 不主动攻击'):missionOutcome(p),
    )
    this.write('way', scout ? say('10% of free troops · Wide vision', '空闲士兵的 10% · 广阔视野') :
      distant ? say('Last known location','上次发现的位置') :
      travel ? route.way : inspecting ? say('Inspecting orders', '查看命令') : '')
    this.write('stages', scout ? say('Try a flank. Send a larger squad to clear a guarded site.', '尝试绕行。派大队人马清剿守卫。') :
      charted && travel ? route.stages : '')
    this.btn('walk').hidden = !charted || !travel
    this.btn('ferry').hidden = !charted || !travel || !r.ferry
    this.label('walk', route.walk)
    this.label('ferry', route.ferry)
    this.btn('walk').setAttribute('aria-pressed', String(!onBoat))
    this.btn('walk').disabled = !r.ferry
    this.btn('ferry').setAttribute('aria-pressed', String(onBoat))
    this.btn('ferry').disabled =
      !r.ferry || r.ferry.gather.risk === 'blocked' || r.ferry.onward.risk === 'blocked'
    this.node('.chart-share').hidden = !free || !sending || scout
    this.write('share strong', p.size + '%')
    this.btn('less').disabled = p.size === SHARES[0]
    this.btn('extra').disabled = p.size === SHARES.at(-1)
    this.label(
      'send',
      ageChanged ? reviewLabel() : inspecting ? say('Pick a target', '选择目标') :
        storm?say('Seal road','派兵封印'):scout ? say('Send scouts', '派出侦察队') : commitment(p),
    )
    this.btn('send').disabled = !!this.ticket || (!ageChanged && (failed || inspecting))
    this.box.dataset.issue = String(ageChanged || failed || p.needed > p.ground)
    this.write(
      'status',
      this.feedback ||
        (ageChanged
          ? say('Orders changed · Review first', '状态已变，请重新查看')
          : storm&&p.blocked==='empty'?say('No free ground troops. Go to the bolt yourself.','没有空闲地面兵，可亲自前往闪电处。'):blockage(p) ||
            (charted && travel && route.risk) ||
            (this.ground
              ? say('Arrows move marker', '方向键移动标记')
              : say('Click or ← → to aim', '点击或用 ← → 选目标'))),
    )
    const pctSeen = this.map.draw(f, p, r, ageChanged,this.reports?.marker)
    if (pctSeen !== undefined) this.write('progress', pctSeen + say('% explored', '% 已探索'))
  }
}
