import { CAMP_HP, homeBank, type Frame, type Side, type Input, CAMPS, dist2, type Vec } from '../game/model'
import { FERRY_TIME, WORKSHOPS, type Building, type WorksOrder } from '../game/content'
import type { WorksReply } from '../game/runner'
import { FERRY_SITE, crossingPlan, landingPost, leaving } from '../game/ferry'
import { sameObjective, tactics } from '../tactics'
import {
  assignment,
  assignmentLine,
  comparison,
  detourText,
  isLead,
  leads,
  localActivity,
  objective,
  reward,
} from './expedition'
import {
  canBuild,
  online,
  structuresAt,
  producer,
  editable,
  worksOrder,
  buildTime,
  structureHealth,
  shotRange,
  wallOffsets,
  SAFE_SECONDS,
  PRODUCER_SECONDS,
} from '../game/map'
import { say, siteName, join, pct } from './insight'
import {
  ALL_SITES,
  catalog,
  kingdomCatalog,
  localMilitary,
  locate,
  militaryName,
  own,
  upgrades,
  locations,
  localSite,
  occupied,
  type Destination,
  type Row,
  type Tab,
} from './worksList'
import {
  art,
  commonRepair,
  destinations,
  eraLabel,
  leadCards,
  lineFor,
  off,
  place,
  queues,
  rowCard,
  siteLine,
  sites,
  tabsFor,
} from './workCards'
import { forecast } from './workForecast'
import { raidLocations } from './raidMap'
import { showKingdom, worksThumbnail } from './construction'
import { t } from '../i18n'

export { buildingTools } from './workCards'
export type FieldCommand = Pick<Input, 'works' | 'dispatch' | 'discover'>
type Task = FieldCommand | undefined
type Mode = 'normal' | 'protect' | 'manage' | 'upgrade' | 'explore'
type ConstructionDesk = { element: HTMLElement; leave: () => void }
type TownReport = (frame: Frame, message: string, pending: boolean) => void
const available = (n: number) => say('Upgrade', '升级') + ' ↑ ' + n
const jobKey = (job: Task) => (job ? JSON.stringify(job) : '')
const siteTag = (f: Frame, i: number) => siteName(f.basin!, i)
const policy = [
  'sweep',
  'pauseWork',
  'resumeWork',
  'cancelWork',
  'repairOn',
  'repairOff',
  'upgradeOff',
]
const regions = [
  '.work-policies, .work-count',
  '.work-sites',
  '.work-tabs',
  '.work-banner',
  '.work-rows',
  '.work-destinations',
  '.work-bottom',
  '.work-site',
  'header > button',
]

export class Office {
  planning?: (open: boolean) => void
  constructionDesk?: (site: number) => ConstructionDesk | undefined
  private desk?: ConstructionDesk
  private destination?: Destination
  private townReport?: TownReport
  private box: HTMLElement
  private hub: HTMLElement
  private nodes = new Map<string, HTMLElement>()
  private f?: Frame
  private site = ALL_SITES
  private tab: Tab = 'build'
  private mode: Mode = 'normal'
  private needsReview = false
  private ferryTarget?: string
  private shortcut = ''
  private swap = -1
  private swapSerial = 0
  private siteRevision = 0
  private subject = ''
  private rows: Row[] = []
  private current?: Row
  private task: Task
  private confirm = ''
  private actionKey = ''
  private confirmationUntil = 0
  private seenTick = -100
  private lastFeedback = ''
  private feedbackUntil = 0
  private leftToRight: number[] = []
  // Live commands use the ordinary input sequence. Paused solo works get
  // a separate receipt so a delayed movement packet cannot clear the lock.
  private ticket: number | { id: number; order: WorksOrder } = 0
  private issuing = false
  private marked?: Vec
  private location?: Vec
  private resume = false
  private closedAt = -1
  private last?: {
    mode: Mode
    site: number
    tab: Tab
    key: string
    raised: number
    owner: number
    slot?: number
    serial?: number
  }

  constructor(
    private root: HTMLElement,
    private s: Side,
    private send: (cmd: FieldCommand) => void,
  ) {
    this.box = root.querySelector('#office')!
    this.hub = root.querySelector('#build-launch')!
  }
  get open() {
    return !this.box.hidden
  }
  get embedded() {
    return !!this.desk
  }
  // Both views of the construction desk use the same live or paused ticket.
  // A direct local order keeps the city open without mounting the other view.
  get deskOrder() {
    return this.embedded || (this.issuing && !!this.townReport)
  }
  orderAtTown(id: number, reviewed: Row, report: TownReport) {
    const f = this.f
    if (!f || this.open) return
    if (this.ticket) return report(f, say('Wait for the previous order.', '请等待上一条命令确认。'), false)
    const town = f.basin!.frontier?.towns[id]
    const current = town && localMilitary(f,town).find(r => r.site === reviewed.site && r.key === reviewed.key)
    if (!current || current.existing !== reviewed.existing || jobKey(current.task) !== jobKey(reviewed.task))
      return report(f, t('changedSite'), false)
    if (!current.task) {
      // Opening maintenance or the replacement preview spends nothing.
      if (current.service) this.go(current.site, 'service', 'p' + current.existing)
      else if (current.swap) {
        this.go(current.site, 'build', current.key)
        this.press('replace')
      }
      else report(f, current.button, false)
      return
    }
    this.townReport = report
    this.launch(current.task)
    this.notifyTown()
  }
  private notifyTown() {
    const report = this.townReport
    if (!this.ticket) this.townReport = undefined
    if (report && this.f) report(this.f, this.lastFeedback, !!this.ticket)
  }
  kingdom(site?: number) {
    if (!this.f || this.open) return
    this.go(ALL_SITES, 'build')
    if (site !== undefined && site >= 0 && own(this.f.basin!, this.s, site)) {
      this.destination = { site, raised: this.f.basin!.sites[site].raisedAt ?? 0 }
      this.draw()
    }
  }
  get marker(): Vec | undefined {
    if (!this.open || !this.f) return
    if (this.marked) return this.marked
    if (this.current?.point) return this.current.point
    const i = this.current?.site ?? this.site
    return i === ALL_SITES ? undefined : i < 0 ? CAMPS[this.s] : this.f.basin!.sites[i]
  }
  get locating() {
    return !!this.marked
  }
  takeLocation() {
    const at = this.location
    this.location = undefined
    return at
  }
  private follow() {
    this.marked = this.location = undefined
  }
  imminent() {
    if (this.open) {
      this.close()
      this.resume = true
      this.hub.querySelector('button[data-office=open] span')!.textContent = say('Resume', '继续建设')
    }
  }
  // Capture only a mutation sent synchronously by this panel. Keep inputs
  // live, but never offer another project until this exact ticket resolves.
  track(id: number, order?: WorksOrder) {
    if (this.issuing) this.ticket = order ? { id, order } : id
  }
  receipt({ id, result }: WorksReply) {
    const ticket = this.ticket
    if (typeof ticket === 'number' || ticket.id !== id || !this.f) return
    this.ticket = 0
    const { site, action } = ticket.order
    const kind = WORKSHOPS.find(k => k === action)
    this.lastFeedback = result === 'working' && kind
      ? join(siteTag(this.f, site), militaryName(this.f.basin!, kind), t(result))
      : result === 'ok' ? say('Order received', '已收到命令') : t(result)
    this.feedbackUntil = this.f.tick + 145
    // The worker sent the updated snapshot before this receipt, on the
    // same paused tick. Refresh even though the usual six ticks haven't run.
    this.seenTick = -100
    this.update(this.f)
    this.notifyTown()
  }
  private node(name: string) {
    let el = this.nodes.get(name)
    if (!el) {
      el = this.box.querySelector<HTMLElement>('.' + name)!
      this.nodes.set(name, el)
    }
    return el
  }
  private patch(name: string, html: string) {
    const el = this.node(name)
    if (el.dataset.html === html) return
    el.dataset.html = html
    el.hidden = !html
    const top = el.scrollTop
    el.innerHTML = html
    for (const p of el.querySelectorAll<HTMLElement>('[data-art]')) {
      const owner = p.dataset.ownerSeat === undefined ? undefined : Number(p.dataset.ownerSeat) as Side
      p.innerHTML = worksThumbnail(this.f!,p.dataset.art as Building,Number(p.dataset.side),Number(p.dataset.era),owner)
    }
    if (top) el.scrollTop = top
  }
  private reset() {
    this.follow()
    this.destination = undefined
    this.mode = 'normal'
    this.needsReview = false
    this.ferryTarget = undefined
    this.confirm = this.shortcut = this.subject = ''
    this.swap = -1
    this.current = this.task = undefined
    this.node('work-rows').scrollTop = 0
    if (this.embedded) this.box.scrollTop = 0
  }
  close() {
    if (!this.open) return false
    const v = this.f!.basin!,
      site = v.sites[this.site]
    const slot = this.swap >= 0 ? this.swap : this.current?.existing
    if (this.mode === 'normal' || this.mode === 'protect' || this.mode === 'explore') {
      this.last = {
        mode: this.mode,
        site: this.site,
        tab: this.tab,
        key: this.swap >= 0 ? v.buildings[this.swap].kind : this.subject,
        raised: this.siteRevision,
        owner: site?.owner ?? this.s,
        slot,
        serial: slot === undefined ? undefined : v.buildings[slot]?.serial,
      }
    }
    this.closedAt = this.f!.tick
    this.box.hidden = true
    this.hub.firstElementChild!.setAttribute('aria-expanded', 'false')
    this.root.classList.remove('constructing')
    this.reset()
    if (this.desk) {
      showKingdom(this.desk.element, false)
      this.desk = undefined
      this.root.append(this.box)
    } else this.planning?.(false)
    return true
  }
  private go(i: number, tab: Tab = i === ALL_SITES && this.f?.soloGrowth ? 'service' : 'build', subject = '', mode: Mode = 'normal') {
    if (!this.f || (i >= 0 && !this.f.basin!.sites[i])) return
    this.reset()
    this.site = i
    this.siteRevision = this.f.basin!.sites[i]?.raisedAt ?? 0
    this.tab = tab
    this.subject = subject
    this.mode = isLead(this.f.basin!.sites[i])
      ? 'explore'
      : i >= 0 && !own(this.f.basin!, this.s, i)
        ? 'protect'
        : mode
    if (mode === 'protect') this.shortcut = 'squad'
    // Owned plots and repairs opened from the field use the same desk as B.
    // The desk owns the pause. This Office keeps its existing receipt ticket.
    if (!this.open && this.mode === 'normal' && this.f.basin!.journey?.opening) {
      this.desk = this.constructionDesk?.(i)
      if (this.desk) {
        showKingdom(this.desk.element, true)
        this.desk.element.append(this.box)
      }
    }
    this.box.hidden = false
    this.resume = false
    this.hub.querySelector('button[data-office=open] span')!.textContent = say('Build', this.f.soloGrowth ? '建设' : '建造')
    this.root.classList.add('constructing')
    this.hub.firstElementChild!.setAttribute('aria-expanded', 'true')
    this.draw()
    this.reveal()
    if (!this.embedded && (!this.ticket || typeof this.ticket !== 'number')) this.planning?.(true)
  }
  show(i?: number, tab?: Tab) {
    if (!this.f) return
    if (i !== undefined) return this.go(i, tab)
    if (this.f.soloGrowth) return this.go(ALL_SITES, tab ?? 'build')
    const v = this.f.basin!,
      a = v.teams[this.s].signals,
      prev = this.last
    const crisis = Math.max(a.attack, a.warned, a.critical) > this.closedAt
    if (prev && (this.resume || !crisis)) {
      const site = v.sites[prev.site]
      const building = prev.slot === undefined ? undefined : v.buildings[prev.slot]
      if (
        (site?.raisedAt ?? 0) === prev.raised &&
        (site?.owner ?? this.s) === prev.owner &&
        (!building || (!building.vacant && building.serial === prev.serial && building.owner === this.s))
      ) {
        this.go(prev.site, prev.tab, prev.key, prev.mode)
        return
      }
    }
    // B leads straight to a useful build list. Only urgent repairs interrupt it.
    this.go(prev && crisis ? ALL_SITES : localSite(this.f, this.s))
  }
  // A map tap previews an action, so an idle click no longer silently
  // spends 15 percent of the army. T continues to aim over the entire map.
  map(p: Vec) {
    const f = this.f
    if (!f) return false
    const i = [...locations(f.basin!, this.s), ...leads(f.basin!, this.s)].find(
      (i) => dist2(i < 0 ? CAMPS[this.s] : f.basin!.sites[i], p) < 122 ** 2,
    )
    if (i === undefined) return false
    this.go(i)
    return true
  }
  private control(act: string) {
    return this.box.querySelector<HTMLButtonElement>('[data-office="' + act + '"]')
  }
  private reveal() {
    const picked = this.node('work-rows').querySelector<HTMLElement>('[aria-pressed=true]')
    if (picked) picked.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  private focus(action: string) {
    this.box.querySelector('.selected-aux')?.classList.remove('selected-aux')
    const control = this.control(action)
    this.shortcut = control && !control.disabled ? action : ''
    if (
      !this.shortcut &&
      this.box.contains(document.activeElement) &&
      !this.node('work-details').contains(document.activeElement) &&
      document.activeElement instanceof HTMLElement
    )
      document.activeElement.blur()
    if (this.shortcut && control) {
      control.classList.add('selected-aux')
      control.focus({ preventScroll: true })
      control.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }
  private navigate(horizontal: number) {
    const groups = regions
      .map((query) =>
        Array.from(this.box.querySelectorAll<HTMLElement>(query))
          .flatMap((el) =>
            el.matches('button:enabled')
              ? [el]
              : Array.from(el.querySelectorAll<HTMLElement>('button:enabled')),
          )
          .filter((el) => el.offsetParent !== null),
      )
      .filter((group) => group.length)
    const current = groups.findIndex((group) => group.some((el) => el.dataset.office === this.shortcut))
    if (horizontal && current < 0) return false
    const next = horizontal ? groups[current] : groups[(current + 1) % groups.length]
    if (!next) return false
    const from = next.findIndex((el) => el.dataset.office === this.shortcut)
    const el = horizontal
      ? next[(from + horizontal + next.length) % next.length]
      : (next.find((el) => el.getAttribute('aria-pressed') === 'true') ?? next[0])
    const act = el.dataset.office!
    if (act.startsWith('pick/') || act.startsWith('lead/')) this.press(act)
    this.focus(act)
    return true
  }
  key(code: string, repeat = false) {
    if (code === 'KeyB') {
      if (!repeat && !this.close()) this.show()
      return true
    }
    if (!this.open || !this.f) return false
    if (this.embedded && this.locating) {
      if (!repeat && ['Escape', 'Enter', 'NumpadEnter'].includes(code)) this.press('locate')
      return true
    }
    if (code === 'Escape') {
      if (this.locating) this.close()
      else if (this.confirm) {
        this.confirm = ''
        this.draw()
      } else if (this.swap >= 0) this.go(this.site)
      else if (this.mode === 'upgrade' || this.mode === 'manage') this.go(ALL_SITES)
      else this.close()
      return true
    }
    if (['KeyF', 'KeyI', 'KeyT', 'KeyX', 'KeyZ', 'KeyL', 'KeyM'].includes(code)) {
      if (this.embedded) return true
      this.close()
      return false
    }
    if (
      ![
        'Enter',
        'NumpadEnter',
        'Tab',
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'PageDown',
        'PageUp',
      ].includes(code)
    )
      return false
    if (repeat) return true
    if (code === 'Enter' || code === 'NumpadEnter') {
      const button = this.shortcut
        ? this.control(this.shortcut)
        : this.node('work-details').querySelector<HTMLButtonElement>('button')
      const act = button?.dataset.office
      if (act && button && !button.disabled) this.press(act)
    } else if (code === 'Tab') this.navigate(0)
    else if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const d = code === 'ArrowLeft' ? -1 : 1
      if (!this.navigate(d)) {
        const options = this.current?.destinations
        if (options?.length) {
          const index = options.indexOf(this.current!.site)
          this.press('place/' + options[index < 0 ? (d > 0 ? 0 : options.length - 1) : (index + d + options.length) % options.length])
          return true
        }
        const all = [ALL_SITES, ...this.leftToRight]
        this.go(all[(all.indexOf(this.site) + d + all.length) % all.length], this.tab)
      }
    } else if (code === 'PageUp' || code === 'PageDown') {
      const description = this.embedded ? this.box : this.node('work-details').firstElementChild
      if (description)
        description.scrollTop += (code === 'PageUp' ? -1 : 1) * Math.max(16, description.clientHeight - 18)
    } else if (this.mode === 'explore') {
      const options = leads(this.f.basin!, this.s)
      const step = code === 'ArrowUp' ? -1 : 1
      this.go(options[(options.indexOf(this.site) + step + options.length) % options.length])
    } else if (this.rows.length) {
      const n = this.rows.findIndex((a) => a.key === this.subject)
      this.press(
        'pick/' + this.rows[(n + (code === 'ArrowUp' ? -1 : 1) + this.rows.length) % this.rows.length].key,
      )
    }
    return true
  }
  private launch(cmd: Task) {
    if (!cmd || this.ticket) return false
    this.issuing = true
    try {
      this.send(cmd)
    } finally {
      this.issuing = false
    }
    this.confirm = this.shortcut = ''
    this.lastFeedback = this.ticket ? say('Awaiting order receipt…', '等待确认…') : t('orderQueueFull')
    this.feedbackUntil = this.f!.tick + 140
    if (this.open) this.draw()
    return !!this.ticket
  }
  press(act: string) {
    const f = this.f
    if (!f) return
    const [what, key, section, targetId] = act.split('/'),
      s = this.s,
      v = f.basin!,
      team = v.teams[s],
      i = this.site
    if (what === 'open') return this.show()
    if (what === 'protect') return this.go(key === undefined ? -1 : Number(key), 'service', '', 'protect')
    if (what === 'upgrade') {
      const spot = upgrades(v, s)[0]
      return spot === undefined ? this.go(ALL_SITES) : this.go(v.buildings[spot].site, 'service', 'u' + spot)
    }
    if (what === 'risk') {
      const slot = team.signals.risk
      return this.go(v.buildings[slot]?.site ?? ALL_SITES, 'service', 'p' + slot)
    }
    if (what === 'near') {
      const site = Number(key),
        service = section === 'service'
      const announced = targetId === undefined ? team.signals.risk : Number(targetId)
      const p = v.buildings[announced]
      const slot = !service
        ? -1
        : p && p.owner === s && p.site === site && !p.vacant
          ? announced
          : v.buildings.findIndex(
              (p) =>
                p.owner === s && p.site === site && !p.vacant && (p.hp < p.max || p.down > 0 || occupied(p)),
            )
      return this.go(site, service ? 'service' : 'build', slot < 0 ? '' : 'p' + slot)
    }
    if (!this.open) return
    if (what === 'close') return void this.close()
    if (what === 'all' || what === 'reviewBack') return this.go(ALL_SITES)
    if (what === 'kingdom') return this.go(ALL_SITES, 'build')
    if (what === 'local') {
      const selected = this.current?.site ?? ALL_SITES
      const local = selected === ALL_SITES ? localSite(f, s) : selected
      const site = local === ALL_SITES ? locations(v,s).find(i => own(v,s,i)) : local
      return this.go(site ?? ALL_SITES, site === undefined ? 'service' : 'build', this.subject)
    }
    if (what === 'place' && this.current?.destinations?.includes(Number(key))) {
      this.destination = { site: Number(key), raised: v.sites[Number(key)]?.raisedAt ?? 0 }
      this.follow()
      this.shortcut = ''
      this.draw()
      return
    }
    if (what === 'back') {
      this.confirm = ''
      this.draw()
      return
    }
    if (what === 'site')
      return this.go(Number(key), i === ALL_SITES || this.mode === 'explore' ? 'build' : this.tab)
    if (what === 'explore') {
      const options = leads(v, s)
      const lead = options.find((j) => !v.sites[j].spent && v.sites[j].owner !== s) ?? options[0]
      if (lead !== undefined) this.go(lead)
      return
    }
    if (what === 'lead') return this.go(Number(key))
    if (what === 'reviewSite') return this.go(i, this.tab, '', this.mode)
    if (what === 'tab' && (key === 'build' || key === 'service')) {
      const target = !f.soloGrowth && i === ALL_SITES && key !== 'service' ? -1 : i
      const tier =
        key === 'service'
          ? upgrades(v, s).find((slot) => target === ALL_SITES || v.buildings[slot].site === target)
          : undefined
      return this.go(target, key, tier === undefined ? '' : 'u' + tier)
    }
    if (what === 'queue')
      return this.go(ALL_SITES, 'service', '', this.mode === 'manage' ? 'normal' : 'manage')
    if (what === 'upgradeOn') return this.go(ALL_SITES, 'service', '', 'upgrade')
    const picked = this.current,
      slot = picked?.existing
    if (
      what === 'locate' ||
      (what === 'submit' &&
        !this.task &&
        this.mode !== 'protect' &&
        picked &&
        !picked.swap &&
        !picked.service)
    ) {
      if (this.locating) this.follow()
      else if (this.marker) this.marked = this.location = { x: this.marker.x, y: this.marker.y }
      this.confirm = this.shortcut = ''
      this.draw()
      return
    }
    if (what === 'pick') {
      if (!this.rows.some((r) => r.key === key)) return
      this.follow()
      this.confirm = this.shortcut = ''
      this.subject = key
      this.draw()
      const desc = this.node('work-details').firstElementChild
      if (desc) desc.scrollTop = 0
      this.reveal()
      return
    }
    if (what === 'workers') {
      const worker = v.buildings.findIndex((p) => p.owner === s && p.site === i && !p.vacant && occupied(p))
      return this.go(i, 'service', worker < 0 ? '' : 'p' + worker)
    }
    if (what === 'replace' || (what === 'submit' && picked?.swap)) {
      if (slot === undefined || !editable(v, s, slot) || team.editing >= 0 || !f.heroes[s].hp) return
      this.reset()
      this.site = v.buildings[slot].site
      this.siteRevision = v.sites[this.site]?.raisedAt ?? 0
      this.tab = 'build'
      this.swap = slot
      this.swapSerial = v.buildings[slot].serial ?? 0
      this.draw()
      return
    }
    if (this.ticket) return
    if (what === 'squad' || what === 'recall' || what === 'moreSquads') {
      if (i === ALL_SITES || team.editing >= 0 || (this.mode !== 'protect' && this.mode !== 'explore')) return
      const duty = assignment(f, s, i)
      if (what === 'moreSquads') {
        if (this.desk) this.desk.leave()
        else this.close()
        tactics.inspect(duty.point, duty.id || undefined)
        return
      }
      if (what === 'recall') {
        if (duty.squad?.ordered === Number(section) && duty.id === Number(key) && duty.job?.op === 'recall')
          this.launch({ dispatch: duty.job })
        return
      }
      const reviewed = this.task?.dispatch
      if (!duty.job || duty.count || !reviewed || reviewed === true || !sameObjective(reviewed, duty.job)) {
        this.needsReview = true
        this.shortcut = ''
        this.draw()
        return
      }
      this.launch({ dispatch: reviewed })
      return
    }
    if (!f.heroes[s].hp) return
    if (policy.includes(what)) {
      this.launch({ works: worksOrder(v, -1, what as WorksOrder['action']) })
      return
    }
    if (what === 'prioritize' || what === 'skipWork') {
      if (slot !== undefined && picked?.priority)
        this.launch({ works: worksOrder(v, picked.site, what, slot) })
      return
    }
    if (what === 'rally') {
      this.launch({ works: worksOrder(v, i, 'rally') })
      return
    }
    if (what !== 'submit') return
    if (!this.task) {
      if (picked?.service && slot !== undefined) this.go(picked.site, 'service', 'p' + slot)
      return
    }
    const job = this.task
    if (this.swap >= 0 && this.confirm !== jobKey(job)) {
      this.confirm = jobKey(job)
      this.confirmationUntil = f.tick + 240
      this.draw()
      return
    }
    const swap = this.swap >= 0,
      optIn = this.mode === 'upgrade'
    if (this.launch(job) && this.open && (swap || optIn)) {
      this.go(swap ? i : ALL_SITES)
    }
  }
  update(f: Frame) {
    const prev = this.f
    if (prev && prev.round !== f.round) {
      this.close()
      this.last = undefined
      this.ticket = this.feedbackUntil = 0
      this.townReport = undefined
      this.resume = false
    }
    // The minimap, context buttons and hotkeys all use this snapshot.
    // Withhold it until the office exists, including while a lord owns land.
    this.hub.toggleAttribute('hidden', !canBuild(f.basin!, this.s))
    if (this.hub.hidden) {
      this.close()
      this.townReport = undefined
      this.ticket = 0
      this.f = undefined
      return
    }
    this.f = f
    const v = f.basin!,
      s = this.s
    if (typeof this.ticket === 'number' && this.ticket && f.ack.last >= this.ticket) {
      const result = f.ack.recent.find((r) => r[0] === this.ticket)?.[2]
      this.ticket = 0
      this.lastFeedback = result && result !== 'ok' ? t(result) : say('Order received', '已收到命令')
      this.feedbackUntil = f.tick + 145
      this.notifyTown()
      if (this.open && !this.embedded) this.planning?.(true)
    } else if (!(this.open && this.planning) && this.seenTick <= f.tick && f.tick - this.seenTick < 6) return
    this.seenTick = f.tick
    const n = v.teams[s].maintenance.improve ? 0 : upgrades(v, s).length
    const btn = this.hub.querySelector<HTMLButtonElement>('[data-office=upgrade]')!
    btn.hidden = !n || !!v.journey?.opening
    if (n && btn.textContent !== available(n)) btn.textContent = available(n)
    if (f.soloGrowth) {
      const label = this.hub.querySelector('button[data-office=open] span')!
      const title = say('Build', '建设')
      if (label.textContent !== title) label.textContent = title
    }
    if (this.open) this.draw()
  }
  private feedback() {
    const locating = this.locating
    const message = locating
      ? this.embedded
        ? place(say('Back to construction', '返回建设') + ' <kbd>Esc</kbd>', 'locate')
        : say('Esc · Follow your fighter', 'Esc · 回到角色')
      : this.ticket || this.f!.tick < this.feedbackUntil
        ? this.lastFeedback
        : ''
    this.patch('work-feedback', message)
    this.box.querySelector('footer')!.hidden = !!message
  }
  private detail(desc: string, caption: string, enabled: boolean, links = '', action = 'submit') {
    const submit = caption
      ? place(caption, action, off(!enabled || !!this.ticket), this.confirm ? 'confirm' : '')
      : ''
    // Live descriptions can change between pointer down and pointer up.
    // Keep the button for an unchanged order, but never reuse it for a new target.
    this.patch('work-insight', desc)
    const key = JSON.stringify([this.site, this.siteRevision, this.tab, this.mode, this.subject,
      this.swap, this.swapSerial, this.task, this.confirm, submit])
    if (key !== this.actionKey) {
      this.actionKey = key
      const insight = this.node('work-insight')
      insight.nextElementSibling?.remove()
      if (submit) insight.insertAdjacentHTML('afterend', submit)
    }
    this.patch('work-links', links)
    this.feedback()
    this.focus(this.shortcut)
  }
  private draw(): void {
    const f = this.f!,
      v = f.basin!,
      s = this.s,
      i = this.site,
      all = i === ALL_SITES,
      kingdom = !!f.soloGrowth && all && this.tab === 'build' && this.mode === 'normal'
    const team = v.teams[s],
      site = v.sites[i],
      era = team.era
    const ours = own(v, s, i),
      ferry = i === FERRY_SITE,
      busy = !!this.ticket
    const expedition = this.mode === 'explore' || this.mode === 'protect'
    if (expedition && (site?.raisedAt ?? 0) !== this.siteRevision) {
      this.siteRevision = site?.raisedAt ?? 0
      this.needsReview = true
      this.shortcut = ''
    }
    if (
      (site?.raisedAt ?? 0) !== this.siteRevision ||
      (this.swap >= 0 && (!editable(v, s, this.swap) || v.buildings[this.swap].serial !== this.swapSerial))
    ) {
      this.lastFeedback = t('changedSite')
      this.feedbackUntil = f.tick + 145
      return this.go(ALL_SITES)
    }
    if (f.tick >= this.confirmationUntil) this.confirm = ''
    const towns = locations(v, s)
    this.leftToRight = [...towns, ...leads(v, s)]
    const posts = upgrades(v, s),
      managing = this.mode === 'manage'
    const { count, policies, support } = queues(f, s, all && !managing, managing, busy)
    const clock = this.embedded && f.partner ? say('Live · ', '实时 · ') :
      this.planning && !f.partner && (!busy || typeof this.ticket !== 'number') ? say('Paused · ', '已暂停 · ') : ''
    this.patch('office-era', clock + eraLabel(era))
    this.patch('work-count', count)
    this.patch('work-policies', kingdom ? '' : policies)
    this.patch('work-sites', kingdom ? '' : sites(f, s, i, towns, posts))
    if (!kingdom) this.patch('work-destinations', '')
    const guard =
      ours && this.mode === 'normal'
        ? place(say('Defend', '防守'), 'protect/' + i)
        : ours && this.mode === 'protect' && !ferry
          ? place(say('Defenses', '查看城防'), 'tab/service')
          : ''
    this.patch('work-site', all ? '' : siteLine(f, s, i, guard, busy))
    const canBuild = (all || (ours && !ferry)) && this.mode === 'normal'
    this.patch('work-tabs', canBuild ? tabsFor(v, i, all && !kingdom ? 'service' : this.tab, posts, f.soloGrowth ? s : undefined) : '')
    this.box.dataset.section = this.mode === 'explore' ? 'explore' : all && !kingdom ? 'all' : this.tab
    this.box.classList.toggle('kingdom-build', kingdom)
    this.box.dataset.mode = this.mode
    const previousIndex = this.rows.findIndex((row) => row.key === this.subject)
    this.current = this.task = undefined
    this.rows = []
    if (this.mode !== 'normal') {
      this.patch('work-rows', this.mode === 'explore' ? leadCards(f, s, i) : '')
      this.patch(
        'work-banner',
        this.mode === 'explore'
          ? v.journey
            ? say('Production pauses while contested', '争夺时暂停产出')
            : site.spent
              ? say('Flag control · Reward already claimed', '仍可争夺旗帜 · 奖励已领取')
              : say('First capture gets the reward', '首次占领可领取奖励')
          : '',
      )
      if (expedition) return this.expedition()
      return this.management(support)
    }
    if (kingdom && this.embedded) this.destination ??= { site: ALL_SITES, raised: 0 }
    const list = (this.rows = kingdom ? kingdomCatalog(f, s, this.destination) :
      canBuild ? catalog(f, s, i, this.tab, this.swap) : [])
    // An upgrade's preview becomes a live project at the same slot.
    // Retain it through a resort, even with many damaged wall sections.
    const started = this.subject.startsWith('u')
      ? list.find((r) => r.active && r.key === 'p' + this.subject.slice(1))
      : undefined
    const chosen = (this.current =
      list.find((r) => r.key === this.subject) ??
      started ??
      (all && !kingdom ? list[0] : list.find((r) => !!r.task)) ??
      list[0])
    const changed = this.subject !== (chosen?.key ?? '')
    this.task = chosen?.task
    this.subject = chosen?.key ?? ''
    if (this.confirm && this.confirm !== jobKey(this.task)) this.confirm = ''
    const hint = all
      ? team.maintenance.paused
        ? say('Queue paused · Use the count to resume', '队列已暂停 · 点击上方计数恢复')
        : list.some((r) => r.manual)
          ? say('Restart unfinished work separately', '未完工的项目需单独重启')
          : list.some((r) => r.state === 'alert')
            ? say('Repair all · One shared soldier', '一键修复 · 共用一名士兵')
            : list.some((r) => r.active)
              ? say('Work continues as you fight', '施工中 · 可继续作战')
              : posts.length
                ? say('Upgrade here or switch on safe upgrades', '可单独升级或开启自动升级')
                : say('No damage · Pick a site to build', '设施完好 · 选择据点建造')
      : canBuild
        ? lineFor(f, s, i, this.tab, this.swap)
        : ''
    const repairs = this.embedded && !all && this.tab === 'service' && commonRepair(list)
    this.patch('work-banner', kingdom ? say('Choose a building', '选择建筑') : repairs || hint)
    this.patch('work-rows', list.map((row) => rowCard(f, s, row, row === chosen, all && !kingdom, !!repairs)).join(''))
    if (kingdom) this.patch('work-destinations', chosen ? destinations(f, s, chosen) : '')
    if (ferry) this.ferry()
    else if (chosen) this.card(chosen)
    else {
      const text = kingdom ? say('Claim a military site to build here.', '占领有军用地块的据点后即可建造。') :
        all ? say('Nothing needs work', '所有工作已完成') : say('No buildings here', '此处尚无建筑')
      this.detail(
        '<b>' + text + '</b> ' + art(all ? 'capital' : 'outpost', era, s),
        say('Choose a building', '选择建筑'),
        !kingdom,
        '',
        'tab/build',
      )
    }
    if (changed || previousIndex !== list.indexOf(chosen)) this.reveal()
  }
  private locator() {
    return place(this.locating ? say('Follow', '跟随') : locate(), 'locate')
  }
  private card(row: Row) {
    const f = this.f!,
      s = this.s,
      v = f.basin!,
      team = v.teams[s],
      all = this.site === ALL_SITES
    const { active, priority, existing: slot } = row
    const busy = !!this.ticket || !f.heroes[s].hp || team.editing >= 0
    const canReplace =
      !all && slot !== undefined && !row.swap && this.swap < 0 && editable(v, s, slot) && !busy
    const actions: string[] = []
    if (priority && priority !== 'first')
      actions.push(
        place(
          team.maintenance.paused ? say('First + resume', '优先并恢复') : say('Queue first', '优先排队'),
          'prioritize',
          off(busy) + ' title="' + say('Queue first, even if paused', '优先排队，同时恢复队列') + '"',
        ),
      )
    // On an editable site retain the destructive preview alongside the
    // repair and priority actions. All sites always offers per-job Skip.
    if (priority && priority !== 'eligible' && (!canReplace || priority === 'first'))
      actions.push(
        place(
          say('Skip', '跳过'),
          'skipWork',
          off(busy) +
            ' title="' +
            say('Skip this job. Queue first restores it.', '跳过此项，优先排队可恢复') +
            '"',
        ),
      )
    if (canReplace && actions.length < 2)
      actions.push(place(v.sites[row.site]?.name === 'keep' ? t('removePlot') : say('Replace', '改建'), 'replace'))
    const worker =
      this.site !== ALL_SITES &&
      v.buildings.find((p) => p.owner === s && p.site === this.site && !p.vacant && occupied(p))
    if (!actions.length && worker)
      actions.push(
        place(t(worker.upgrade ?? worker.kind) + ' ' + pct(worker.work ?? worker.progress), 'workers'),
      )
    const locateHere = !!row.point && !this.task && !row.service && !row.swap && row.button === locate()
    if (actions.length < 3 && row.point && !locateHere && !this.confirm) actions.push(this.locator())
    if (this.confirm) {
      actions.length = 0
      actions.push(place(say('Cancel', '取消'), 'back'))
    }
    const title = join(all && !row.chooseSite ? siteName(v, row.site) : row.category, row.title)
    const progress = active ? Math.round(100 * (active.work ?? active.progress)) : 0
    const time =
      row.duration && row.point
        ? forecast(f, s, row.point, row.duration, active, v.buildings[this.swap])
        : row.duration
          ? join(
              t('crewCost'),
              buildTime(row.duration) + t('sec') + say(' + travel', '另计路程'),
              say('No charge', '免费'),
            )
          : ''
    const header = this.confirm
      ? say('Permanently remove ', '永久拆除') + militaryName(v, v.buildings[this.swap].kind)
      : title
    const desc =
      `<strong>${header}</strong>` +
      (active ? `<div class="work-meter"><i style="width:${progress}%"></i></div>` : '') +
      `<b>${row.benefit}</b>` +
      (row.hint ? `<span>${row.hint}</span>` : '') +
      (time ? `<small>${time}</small>` : '')
    const caption = this.confirm
      ? say('Confirm · ', '确认 · ') + row.button
      : locateHere && this.locating
        ? say('Follow fighter', '跟随角色')
        : row.button
    this.detail(desc, caption, !!(this.task || row.swap || row.service || locateHere), actions.join(''))
  }
  private management(support: number) {
    const f = this.f!,
      s = this.s,
      v = f.basin!,
      team = v.teams[s],
      { paused } = team.maintenance
    const allow = !!f.heroes[s].hp,
      editing = team.editing >= 0
    const cancel = place(say('Back', '返回'), 'reviewBack')
    if (this.mode === 'upgrade') {
      this.task = { works: worksOrder(v, -1, 'upgradeOn') }
      const tier = (k: 'fort' | 'castle') =>
        join(
          (k === 'fort' ? 'II ' : 'III ') + t(k),
          say('HP ', '耐久 ') + structureHealth(k),
          say('Range ', '射程 ') + shotRange(k),
          k === 'fort' && say(`+${wallOffsets.length} wall wings`, `增加 ${wallOffsets.length} 段城墙`),
        )
      const desc = `<b>${say('Upgrade safe posts this round?', '本局自动升级安全的防御据点？')}</b>
        <span>${say('1 shared soldier · Repairs first · No charge', '共用一名士兵 · 优先修复 · 免费')}</span>
        <span>${tier('fort')}</span><span>${tier('castle')}</span>
        <span>${paused ? say('Queue paused. Resume to start.', '队列已暂停，恢复后才会开工。') : say('Off stops new jobs. Current work continues.', '关闭后不再安排新升级，已开工的继续。')}</span>`
      this.detail(desc, say('Turn upgrades on', '开启自动升级'), allow && !editing, cancel)
      return
    }
    const disabled = !allow || !!this.ticket
    const pause = paused ? 'resumeWork' : 'pauseWork'
    const skipped = Object.values(team.maintenance.queue).filter((q) => q === 'skip').length
    const desc = `<b>${join(say('Work queue', '施工队列'), support + (paused ? say(' paused', ' 暂停') : say(' waiting', ' 等候')), skipped + say(' skipped', ' 跳过'))}</b>
      <span>${say('Repair all runs once. One soldier travels. The last guard stays.', '一键修复只排队一次，一名士兵往返施工。最后一人留守。')}</span>
      <span>${say(`Wait ${SAFE_SECONDS}s clear and ${PRODUCER_SECONDS}s after a producer falls.`, `安全保持 ${SAFE_SECONDS} 秒。生产设施被毁后等 ${PRODUCER_SECONDS} 秒。`)}</span>
      <span>${say('Pause keeps the queue. Cancel skips it. Current work continues.', '暂停会保留队列，取消会跳过等候项。已开工的继续。')}</span>
      ${skipped ? '<span>' + say('Use Queue first to restore a skipped job.', '选择优先排队可恢复跳过的项目。') + '</span>' : ''}`
    this.detail(
      desc,
      paused ? say('Resume queue', '恢复队列') : say('Pause queue', '暂停队列'),
      allow && (!paused || !editing),
      place(say('Cancel waiting', '清空等候'), 'cancelWork', off(disabled || !support)) + cancel,
      pause,
    )
  }
  private expedition() {
    const f = this.f!,
      s = this.s,
      i = this.site,
      v = f.basin!,
      team = v.teams[s]
    const duty = assignment(f, s, i)
    const { benefit, facts, record, production } = reward(f, s, i)
    const state = objective(f, s, i)
    const locked = !!this.ticket || team.editing >= 0
    const camp = i < 0
    const heading = camp
      ? join(say('Defend camp', '保卫主营'), Math.ceil((f.camps[s] / CAMP_HP) * 100) + '%')
      : state
    const history = join(localActivity(f, s, i), detourText(team, i))
    const main = camp
      ? join(
          join(say('Main force', '主力命令'), t(f.heroes[s].order)),
          duty.count > 0 && say('Hold 1 to recall all', '长按 1 召回全部'),
        )
      : ''
    const raid = raidLocations(f, s)
    const underRaid = raid?.target === i
    const risk = underRaid && structuresAt(v, s, i).filter(online).map(p => t(p.kind)).join(' · ')
    const brief = underRaid ?
      '<b>' + join(raid.count + say(' raiders', ' 名突袭兵'),
        raid.origin && say('From ', '来自') + siteTag(f, raid.source)) + '</b>' +
      '<span>' + (risk ? say('At risk · ', '威胁目标 · ') + risk : heading || siteTag(f, i)) + '</span>' +
      '<span>' + (raid.origin ? say('Or take the gold flag on M to force a retreat', '也可夺取 M 地图上的金旗据点，迫使敌军撤退') :
        say('M · Intercept before they reach the flag', 'M · 在突袭兵抵达前拦截')) + '</span>' :
      (heading ? '<b>' + heading + '</b>' : '') +
      '<span class="expedition-benefit">' +
      benefit +
      '</span>' +
      [production, history, facts, record, comparison(v, s, i), main]
        .filter(Boolean)
        .map((line) => '<span>' + line + '</span>')
        .join('')
    const desc = brief + '<b>' + assignmentLine(duty) + '</b>'
    const recall = duty.squad
      ? place(duty.caption, 'recall/' + duty.id + '/' + duty.squad.ordered, off(locked), 'recall')
      : ''
    const more = place(say('More', '更多'), 'moreSquads', off(locked))
    const links = recall + more + this.locator()
    if (this.needsReview && !duty.squad) {
      this.detail(desc, say('Changed · Review', '情况有变 · 查看'), true, links, 'reviewSite')
      return
    }
    const reason = team.editing >= 0 ? say('Cancel X first', '先按 X 取消改建') : ''
    if (!duty.squad && duty.job && !locked) this.task = { dispatch: duty.job }
    this.detail(desc, duty.squad ? '' : reason || duty.caption, !!this.task, links, 'squad')
  }
  private ferry() {
    const f = this.f!,
      s = this.s,
      i = this.site,
      v = f.basin!,
      team = v.teams[s],
      era = team.era
    let submit = '',
      desc = '',
      enabled = false
    const q = team.squads[team.sailing - 1]
    const plan = crossingPlan(v, s, f.armies[s], q ? leaving(q) : homeBank(s))
    const target = q ? landingPost(v, s, q) : v.buildings[plan.post]
    const pier = q ? leaving(q) : homeBank(s)
    const landing =
      pier === 0 ? say('West → East pier', '西岸 → 东岸码头') : say('East → West pier', '东岸 → 西岸码头')
    const goal =
      target && producer(target.kind) && online(target) && target.owner !== s && !target.vacant
        ? target
        : null
    const n = q?.left ?? plan.party.length
    const trip = team.ferry
      ? say('Boarding ', '登船 ') + Math.ceil(team.ferry) + t('sec')
      : q
        ? say('Gathering at pier', '正在码头集结')
        : join(
            plan.travel === 0 && !plan.reason
              ? say('Ready to board', '可以登船')
              : plan.travel ? say('Gather ~', '集结约 ') + plan.travel + t('sec') : say('Gather', '集结'),
            FERRY_TIME + t('sec') + say(' crossing', '渡河'),
          )
    const order = goal ? say('Ferry raid', '渡河突袭') : say('Guard landing', '驻守对岸')
    const targetName = goal ? t(goal.kind) : say('Guard', '守住落点')
    const route = `<div class="sail-route"><div>${art('ferry', era, s)}${landing}</div><b>→</b><div>${art(goal?.kind ?? 'outpost', 0, goal?.owner ?? s)}${targetName}</div></div>`
    const action = goal
      ? say('Raid ', '突袭') + siteTag(f, goal.site) + ' · ' + targetName
      : say('Defend the far bank', '登陆后守住对岸')
    const note = goal
      ? say('Hold the ferry and keep the target in sight until departure', '出发前守住渡口并保持目标在视野内')
      : say('Hold the ferry until boarding ends', '登船结束前须守住渡口')
    desc = `<b>${join(order, n > 0 && (q ? say('Party ', '小队 ') : say('Est. party ', '预计小队 ')) + n)}</b>${route}<span>${join(action, !q && trip)}</span><span>${note}</span>`
    submit = !f.heroes[s].hp
      ? t('waitingReturn')
      : team.editing >= 0
        ? say('Cancel X first', '先按 X 取消改建')
        : plan.reason === 'contested'
          ? say('Contested', '争夺中')
          : plan.reason === 'busy'
            ? trip
            : plan.reason === 'slots'
              ? say('Recall a squad first', '请先召回一队')
              : plan.reason
                ? say('No free ground troops on this bank', '本岸没有可用的地面士兵')
                : order
    const reviewed = q ? undefined : plan.post + '/' + (goal?.serial ?? 0)
    if (reviewed !== undefined && this.ferryTarget !== undefined && reviewed !== this.ferryTarget)
      this.needsReview = true
    this.ferryTarget = reviewed
    if (!q && this.needsReview) {
      this.shortcut = ''
      this.detail(desc, say('Target changed · Review', '目标有变 · 查看'), true, this.locator(), 'reviewSite')
      return
    }
    enabled = !plan.reason && !!f.heroes[s].hp && team.editing < 0
    if (enabled) this.task = { works: worksOrder(v, i, 'sail') }
    this.detail(desc, submit, enabled, this.locator())
  }
}
