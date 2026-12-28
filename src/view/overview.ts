import { duration, SHARES, type Assignment, type Share } from '../game/content'
import { FERRY_SITE, crossingPlan } from '../game/ferry'
import { PIERS } from '../game/map'
import { previewMission, sameMission, type MissionPreview, type MissionRoute } from '../game/mission'
import { CAMP_HP, FIELD, clamp, clock, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { RouteAtlas } from '../game/routes'
import { t } from '../i18n'
import { suggestedTarget } from '../tactics'
import { CampaignMap, mapPoints, nearestPoint, targetLabel } from './cartography'
import { raidText } from './disruption'
import { danger } from './guidance'
import { join, pct, say } from './insight'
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

const mapTitle = () => say('Territory & missions', '领土与任务')
const button = (name: string, label: string, key?: string) =>
  `<button type="button" data-atlas="${name}">${key ? '<kbd>' + key + '</kbd>' : ''}<span>${label}</span></button>`
export function mapLauncher() {
  return `<button id="open-map" data-atlas="open" aria-label="M · ${mapTitle()}" aria-controls="overview" aria-expanded="false"><kbd>M</kbd><span>${say('Map', '地图')}</span></button>`
}
export function overviewMarkup() {
  return `<section id="overview" aria-label="${mapTitle()}" hidden>
    <header class="chart-head">
      <h2><kbd>M</kbd>${mapTitle()}</h2>
      <div><strong class="chart-clock"></strong><span class="chart-camps"></span></div>
      ${button('hazard', '', '!')}
      ${button('close', say('Back to battle', '返回战斗'), 'Esc')}
    </header>
    <div class="chart-board">
      <div class="chart-field">
        <canvas tabindex="0" role="application" aria-label="${say('Battle map. Arrows change destination. Enter confirms.', '战场地图。方向键切换目标，回车确认。')}" aria-describedby="destination"></canvas>
        <div class="chart-key"><b class="mine"></b><span class="chart-friend"></span><b class="theirs"></b><span class="chart-enemy"></span><b class="contested"></b>${say('Contested', '争夺中')}<b class="marked"></b>${say('Yard', '集结场')}<b class="waterway"></b>${say('Pier', '码头')}</div>
      </div>
      <div class="chart-nav">
        ${button('previous', say('Previous', '上一个'), '←')}
        ${button('next', say('Next target', '下一目标'), '→')}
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
  private more = false
  private auto = false
  private drawn = -1
  private resize?: ResizeObserver
  private ticket = 0
  private issuing = false
  private feedback = ''
  private pointer?: { id: number; at: EventTarget | null; review: MissionPreview }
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
    this.box.addEventListener('pointercancel', () => (this.pointer = undefined))
    this.box.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLElement>('button,canvas')
      if (!this.open || !el || !this.lastFrame || (e.detail > 0 && el !== this.pointer?.at)) return
      if (
        e.detail > 0 &&
        (this.reviewed !== this.pointer?.review || ('pointerId' in e && e.pointerId !== this.pointer?.id))
      )
        return
      this.pointer = undefined
      if (el instanceof HTMLCanvasElement) {
        const point = this.map.locate(e, this.lastFrame)
        const h = this.lastFrame.heroes[this.side]
        if (this.selection?.slot && h.hp && dist2(h, point) < 33 ** 2 && this.squad()) this.change('recall')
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
    this.root.classList.add('mapping')
    this.root.querySelector('#open-map')!.setAttribute('aria-expanded', 'true')
    this.resize = new ResizeObserver(this.align)
    this.resize.observe(this.node('.chart-peek'))
    this.resize.observe(this.box)
    this.resize.observe(this.node('canvas'))
    if (!this.resume || !this.selection) {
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
    this.ground = false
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
    const c = this.selection!
    return previewMission(this.lastFrame!, this.side, c.at, c.slot, c.share, c.op, c.route)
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
    this.selection = { at: { x: at.x, y: at.y }, slot: old?.slot, op: 'send', share: old?.share ?? 15 }
    if (!keepGround) this.ground = false
    this.resetReview()
  }
  private chooseSlot(id: number) {
    const c = this.selection!,
      q = this.lastFrame!.basin!.teams[this.side].squads[id - 1]
    this.more = true
    this.ground = false
    this.selection = { slot: id, at: q ? { x: q.x, y: q.y } : c.at, share: c.share, op: 'send', inspect: !!q }
    this.resetReview()
  }
  private change(op: 'recall' | 'reinforce') {
    const c = this.selection!,
      q = this.squad()
    if (!q) return
    this.selection = { ...c, op, inspect: false, at: { x: q.x, y: q.y }, route: undefined }
    this.resetReview()
  }
  private cycle(delta: number) {
    const targets = mapPoints(this.lastFrame!.basin!, this.side)
    this.pick(targets[(nearestPoint(targets, this.selection!.at) + delta + targets.length) % targets.length])
  }
  private size(delta: number) {
    const c = this.selection!
    if (c.op === 'recall' || (this.squad() && c.op !== 'reinforce')) return
    c.share = SHARES[clamp(SHARES.indexOf(c.share) + delta, 0, SHARES.length - 1)]
    c.route = undefined
    this.resetReview()
  }
  private crossing() {
    const f = this.lastFrame!,
      v = f.basin!,
      s = this.side
    const pier = dist2(this.selection!.at, PIERS[foe(s)]) < 100 ** 2 ? foe(s) : s
    const plan = crossingPlan(v, s, f.armies[s], pier, undefined, false)
    const b = v.buildings[plan.post]
    if (v.sites[FERRY_SITE].owner !== s || !b) {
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
    if (name === 'next' || name === 'previous') this.cycle(name === 'next' ? 1 : -1)
    if (name === 'lead') this.pick(suggestedTarget(f, this.side))
    if (name === 'ground') {
      this.ground = !this.ground
      this.draw()
      this.canvasFocus()
    }
    if (name === 'pier') this.crossing()
    if (name === 'hazard') {
      const fronts = f.basin!.event?.points
      if (fronts?.length) {
        const i = fronts.findIndex((x) => dist2(x, c.at) < 1)
        this.pick(fronts[(i < 0 ? this.side : i + 1) % fronts.length])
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
    if (!sameMission(this.reviewed, p)) {
      this.stale = true
      this.draw()
      return
    }
    if (p.blocked) {
      this.draw()
      return
    }
    const choice = this.atlas.compare(
      this.lastFrame.basin!,
      this.side,
      p.goal,
      p.units,
      p.passage,
      this.lastFrame.armies[foe(this.side)],
    )
    if (
      (p.route === 'ferry' &&
        (!choice.ferry ||
          choice.ferry.gather.risk === 'blocked' ||
          choice.ferry.onward.risk === 'blocked')) ||
      (p.route !== 'ferry' && choice.walk.risk === 'blocked' && p.order.op !== 'recall')
    )
      return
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
    }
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
    if (!sameMission(p, this.reviewed)) this.stale = true
    const ageChanged = this.stale
    const r = this.atlas.compare(v, s, p.goal, p.units, p.passage, f.armies[foe(s)])
    const report = positionReport(f, s, p)
    const route = compareRoutes(f, p, r)
    const onBoat = p.route === 'ferry'
    const inspecting = !!(c.inspect && q)
    const free = !q || c.op === 'reinforce'
    const sending = p.order.op !== 'recall'
    const target = targetLabel(v, s, p.goal)
    const travel = sending && !inspecting && !!p.units.length && !ageChanged
    const failed = !!p.blocked || (travel && !!route.risk)
    this.box.dataset.alert = danger(f, s) ? 'danger' : 'safe'
    this.box.dataset.advanced = String(this.more)
    this.write(
      'clock',
      join(
        say('World · ', '世界 · ') + sky(v.stage),
        clock(Math.ceil(duration(f.size) - f.tick / 60)),
        say('Era ', '时代 ') + ['I', 'II', 'III', 'IV'][team.era],
      ),
    )
    this.write(
      'camps',
      join(
        say('Our camp ', '我方主营 ') + pct(f.camps[s] / CAMP_HP),
        say('Enemy ', '敌方 ') + pct(f.camps[foe(s)] / CAMP_HP),
      ),
    )
    this.btn('hazard').hidden = !e
    if (e)
      this.label(
        'hazard',
        join(
          e.active ? say('Active', '进行中') : say('Warning', '预警'),
          t(e.name),
          Math.ceil(e.left) + t('sec'),
        ),
      )
    this.write('warning', eventAdvice(f, s, c.at))
    this.write('friend', say('Us ', '我方 ') + f.count[s])
    this.write('enemy', say('Enemy ', '敌方 ') + f.count[foe(s)])
    this.node('.chart-friend').previousElementSibling!.setAttribute('data-side', String(s))
    this.node('.chart-enemy').previousElementSibling!.setAttribute('data-side', String(foe(s)))
    this.write('fighter span', fighterText(f, s))
    this.write(
      'fighter b',
      danger(f, s) ? say('Danger', '危险') : this.auto ? say('Auto on', '自动开启') : say('Live', '实时'),
    )
    set(this.node('#destination'), target)
    this.write('control', report.label)
    this.write('effect', report.benefit)
    this.write('note', join(report.note, travel && route.loading))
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
    const suggested = suggestedTarget(f, s)
    this.label(
      'lead',
      v.buildings.some((b) => b === suggested) ? say('Defend now', '紧急防守') : say('Suggested', '建议目标'),
    )
    this.label('pier', v.sites[FERRY_SITE].owner === s ? say('Ferry raid', '渡河突袭') : t('ferry'))
    this.btn('ground').setAttribute('aria-pressed', String(this.ground))
    this.btn('more').setAttribute('aria-expanded', String(this.more))
    this.label('more', this.more ? say('Less', '收起') : say('More', '更多'))
    this.node('.chart-squads').hidden = !this.more
    for (const [i, job] of team.squads.entries()) {
      const name = 'slot' + (i + 1)
      this.label(
        name,
        job
          ? join(String(job.left), team.sailing === i + 1 ? t('ferry') : squadState(job.state))
          : say('Free', '空闲'),
      )
      this.btn(name).setAttribute('aria-pressed', String(c.slot === i + 1))
      this.btn(name).title = job ? assignmentStatus(f, s, i + 1, job) : say('Start a mission', '新建任务')
    }
    this.btn('add').disabled = !q || q.mission === 'return' || c.slot === team.sailing
    this.btn('recall').disabled = !q || q.mission === 'return'
    const mission =
      inspecting && q ? assignmentStatus(f, s, p.id, q) : join(commandName(p), t('squad') + ' ' + p.id)
    this.write('mission', mission)
    this.write('manpower', manpower(p))
    this.write('composition', squadComposition(p))
    this.write(
      'ending',
      inspecting
        ? say('Pick a new destination, reinforce or recall', '选择新目标、增援或召回')
        : missionOutcome(p),
    )
    this.write('way', travel ? route.way : inspecting ? say('Inspecting orders', '查看命令') : '')
    this.write('stages', travel ? route.stages : '')
    this.btn('walk').hidden = !travel
    this.btn('ferry').hidden = !travel || !r.ferry
    this.label('walk', route.walk)
    this.label('ferry', route.ferry)
    this.btn('walk').setAttribute('aria-pressed', String(!onBoat))
    this.btn('walk').disabled = !r.ferry
    this.btn('ferry').setAttribute('aria-pressed', String(onBoat))
    this.btn('ferry').disabled =
      !r.ferry || r.ferry.gather.risk === 'blocked' || r.ferry.onward.risk === 'blocked'
    this.node('.chart-share').hidden = !free || !sending
    this.write('share strong', p.size + '%')
    this.btn('less').disabled = p.size === SHARES[0]
    this.btn('extra').disabled = p.size === SHARES.at(-1)
    this.label(
      'send',
      ageChanged ? reviewLabel() : inspecting ? say('Pick a target', '选择目标') : commitment(p),
    )
    this.btn('send').disabled = !!this.ticket || (!ageChanged && (failed || inspecting))
    this.box.dataset.issue = String(ageChanged || failed || p.needed > p.ground)
    this.write(
      'status',
      this.feedback ||
        (ageChanged
          ? say('Orders changed · Review first', '状态已变，请重新查看')
          : blockage(p) ||
            (travel && route.risk) ||
            (this.ground
              ? say('Arrows move marker', '方向键移动标记')
              : say('Click or ← → to aim', '点击或用 ← → 选目标'))),
    )
    this.map.draw(f, p, r, ageChanged || !travel)
  }
}
