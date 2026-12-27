import { CAMP_HP, type Frame, type Side, type Input, CAMPS, dist2, foe, type Vec } from '../game/model'
import { FERRY_TIME, type Building } from '../game/content'
import { FERRY_SITE, crossingPlan, landingPost, leaving } from '../game/ferry'
import { destination, picks } from '../game/squads'
import {
  keyVillage,
  remotePlots,
  online,
  producer,
  editable,
  structuresAt,
  plotLimit,
  worksOrder,
} from '../game/map'
import { say, siteName, join, thresholdText, workText } from './insight'
import { catalog, own, upgrades, locations, localSite, roman, type Row, type Tab } from './worksList'
import { thumbnail } from './scenery'
import { t, detail } from '../i18n'

export type FieldCommand = Pick<Input, 'works' | 'project' | 'dispatch' | 'discover'>
const mark = `<svg viewBox="0 0 20 20" aria-hidden="true" shape-rendering="crispEdges"><path fill="#5c3526" d="M2 16h2v-2h2v-2h2v-2h2V8h3v4h-2v2H9v2H7v2H5v2H2z"/><path fill="#ffa850" d="M2 15h2v-2h2v-2h2V9h2V7h3v3h-2v2H9v2H7v2H5v2H2z"/><path fill="#91abb5" d="M3 4h2V2h6v2h3v2h2v2h3v4h-2v2h-4v-2h-2v-2H9V8H7V6H3z"/><path fill="#fff2c3" d="M2 4V2h2V1h7v2h3v2h-4V4H6v1H2zm11 6 4-4 2 2-4 4z"/></svg>`
const place = (label: string, act: string, attr = '', cls = '') =>
  `<button class="${cls}" type="button" data-office="${act}" ${attr}>${label}</button>`
const tabs: Tab[] = ['build', 'service', 'tech']
export const buildingTools = () => `<nav id="build-launch">
 ${place(`<kbd>B</kbd>${mark}<span>${say('Build', '建造')}</span>`, 'open', 'aria-expanded="false" aria-controls="office"')}
 ${place('', 'upgrade', 'hidden')}
</nav>
<aside id="office" hidden aria-label="${say('Construction', '领地建设')}">
 <header>${mark}<strong>${say('Construction', '领地建设')}</strong><span class="office-era"></span>${place('×', 'close', `aria-label="${say('Close', '关闭')}"`)}</header>
 <div class="work-sites"></div><div class="work-site"></div><div class="work-tabs"></div>
 <div class="work-banner"></div><div class="work-rows"></div>
 <div class="work-details"></div><div class="work-links"></div>
 <div class="work-feedback" role="status" hidden></div>
 <footer>${say('← → Site　 Tab Group　 ↑ ↓ Item　 Enter Select', '← → 据点　 Tab 分类　 ↑ ↓ 项目　 Enter 确认')}</footer>
</aside>`
const art = (id: string, era: number, s: number) =>
  `<i data-art="${id}" data-side="${s}" data-era="${era}"></i>`
type Task = FieldCommand | undefined
const available = (n: number) => say('Upgrade', '升级') + ' ↑ ' + n
const label = (k: Tab) =>
  k === 'build'
    ? say('Build', '建造')
    : k === 'tech'
      ? say('Civilization', '文明')
      : say('Upgrades', '升级与修复')
const siteTag = (f: Frame, i: number) => (i === -1 ? say('Camp', '主营') : siteName(f.basin!, i))
const jobKey = (job: Task) => (job ? JSON.stringify(job) : '')

export class Office {
  private box: HTMLElement
  private hub: HTMLElement
  private nodes = new Map<string, HTMLElement>()
  private f?: Frame
  private site = -1
  private tab: Tab = 'build'
  private shortcut = ''
  private protect = false
  private swap = -1
  private swapSerial = 0
  private subject = ''
  private rows: Row[] = []
  private current?: Row
  private task: Task
  private waiting = 0
  private confirm = ''
  private confirmationUntil = 0
  private shownAt = 0
  private seenTick = -100
  private lastFeedback = ''
  private delivery = 0
  private feedbackUntil = 0
  private leftToRight: number[] = []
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
  get marker(): Vec | undefined {
    const f = this.f,
      v = f?.basin
    if (!this.open || !v) return
    const slot = this.current?.existing
    if (slot !== undefined && this.site === v.buildings[slot]?.site) return v.buildings[slot]
    return this.site < 0 ? CAMPS[this.s] : v.sites[this.site]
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
      p.innerHTML = thumbnail(p.dataset.art as Building, Number(p.dataset.side), Number(p.dataset.era))
    }
    if (top) el.scrollTop = top
  }
  private reset() {
    this.protect = false
    this.confirm = ''
    this.shortcut = ''
    this.swap = -1
    this.subject = ''
    this.node('work-rows').scrollTop = 0
  }
  close() {
    if (!this.open) return false
    this.box.hidden = true
    this.hub.firstElementChild!.setAttribute('aria-expanded', 'false')
    this.root.classList.remove('constructing')
    this.reset()
    return true
  }
  private go(i: number, tab: Tab = 'build') {
    if (!this.f) return
    this.reset()
    this.site = i
    this.tab = tab
    this.box.dataset.section = tab
    this.box.hidden = false
    this.root.classList.add('constructing')
    this.hub.firstElementChild!.setAttribute('aria-expanded', 'true')
    this.shownAt = this.f.tick
    this.feedbackUntil = 0
    this.draw()
  }
  show(i?: number, tab?: Tab) {
    if (!this.f) return
    this.go(i ?? localSite(this.f, this.s), tab)
  }
  // A map tap previews an action, so an idle click no longer silently
  // spends 15 percent of the army. T continues to aim over the entire map.
  map(p: Vec) {
    const f = this.f
    if (!f) return false
    const i = locations(f.basin!, this.s).find(
      (i) => dist2(i < 0 ? CAMPS[this.s] : f.basin!.sites[i], p) < 122 ** 2,
    )
    if (i === undefined) return false
    this.go(i)
    return true
  }
  key(code: string, repeat = false) {
    if (code === 'KeyB') {
      if (!repeat && !this.close()) this.show()
      return true
    }
    if (!this.open || !this.f) return false
    if (code === 'Escape') {
      if (this.confirm) {
        this.confirm = ''
        this.draw()
      } else if (this.swap >= 0) this.go(this.site)
      else this.close()
      return true
    }
    if (['KeyF', 'KeyI', 'KeyT', 'KeyX', 'KeyZ', 'KeyL'].includes(code)) {
      this.close()
      return false
    }
    if (code === 'Enter' || code === 'NumpadEnter') {
      if (!repeat) this.press(this.shortcut || 'submit')
      return true
    }
    if (repeat && ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Tab'].includes(code)) return true
    if (code === 'Tab') {
      if (this.protect) {
        this.go(-1, 'service')
        return true
      }
      const actions = ['squad', 'rally', 'replace'].filter((k) =>
        this.box.querySelector('[data-office="' + k + '"]:enabled'),
      )
      const cycle = [...(!this.node('work-tabs').hidden ? tabs : ['build']), ...actions]
      const next = cycle[(cycle.indexOf(this.shortcut || this.tab) + 1) % cycle.length]
      if (next === 'squad' || next === 'rally' || next === 'replace') {
        this.shortcut = next
        this.draw()
        this.box.querySelector('.selected-aux')?.scrollIntoView({ block: 'nearest' })
      } else this.go(this.site, next as Tab | undefined)
    } else if (code === 'ArrowLeft' || code === 'ArrowRight') {
      const all = this.leftToRight
      this.go(
        all[(all.indexOf(this.site) + (code === 'ArrowLeft' ? -1 : 1) + all.length) % all.length],
        this.tab,
      )
    } else if (code === 'ArrowUp' || code === 'ArrowDown') {
      if (this.rows.length) {
        const n = this.rows.findIndex((a) => a.key === this.subject),
          j = (n + (code === 'ArrowUp' ? -1 : 1) + this.rows.length) % this.rows.length
        this.shortcut = ''
        this.press('pick/' + this.rows[j].key)
      }
    } else return false
    return true
  }
  private launch(cmd: Task, message: string) {
    const f = this.f!
    if (!cmd || f.tick < this.waiting) return
    this.send(cmd)
    this.waiting = f.tick + 11
    this.delivery = f.tick
    this.feedbackUntil = f.tick + 140
    this.lastFeedback = message
    this.confirm = ''
    this.draw()
  }
  private duty() {
    const f = this.f!,
      v = f.basin!,
      t1 = v.teams[this.s],
      i = this.site,
      p = i < 0 ? CAMPS[this.s] : v.sites[i]
    const assigned = t1.squads.findIndex(
      (q) => q && q.mission !== 'return' && ((i >= 0 && q.site === i) || (i === -1 && dist2(q, p) < 65 ** 2)),
    )
    const slot = assigned >= 0 ? assigned : t1.squads.indexOf(null)
    const count = assigned >= 0 ? t1.squads[assigned]!.left : 0
    const fighters =
      !count && slot >= 0
        ? picks(f.armies[this.s], t1, destination(v, this.s, f.heroes[this.s], f.armies[foe(this.s)], p), 15)
            .length
        : 0
    const job: Task =
      slot < 0 || !(fighters || count)
        ? undefined
        : {
            dispatch: {
              x: p.x,
              y: p.y,
              slot: slot + 1,
              share: 15,
              op: count ? 'recall' : 'create',
              ...(count ? { stamp: t1.squads[slot]!.ordered } : {}),
            },
          }
    const caption =
      slot < 0
        ? say('No free squad', '无空闲小队')
        : count
          ? say('Recall ', '召回 ') + count
          : !fighters
            ? say('No free troops', '暂无闲兵')
            : own(v, this.s, i)
              ? say('Guard · ', '派队防守 · ') + fighters
              : say('Capture · ', '派队占领 · ') + fighters
    return { job, caption, count, state: assigned >= 0 ? t1.squads[assigned]?.state : undefined }
  }
  press(act: string) {
    const f = this.f
    if (!f) return
    const [what, key] = act.split('/'),
      s = this.s,
      v = f.basin!,
      i = this.site
    if (what === 'protect') {
      this.show(-1)
      this.protect = true
      this.draw()
      return
    }
    if (what === 'near') {
      this.show(Number(key), act.endsWith('/service') ? 'service' : 'build')
      return
    }
    if (what === 'open') {
      this.show()
      return
    }
    if (what === 'upgrade') {
      const spot = upgrades(v, s)[0]
      this.show(spot ? v.buildings[spot.target].site : -1, 'service')
      return
    }
    if (what === 'tech') {
      const here = localSite(f, s)
      const target =
        here === -1 || v.sites[here]?.name === 'outpost' || keyVillage(v.sites[here])
          ? here
          : (remotePlots(v, s, f.heroes[s])[0]?.target ?? -1)
      this.show(target, 'tech')
      return
    }
    if (what === 'risk') {
      const hit = v.buildings[v.teams[s].signals.risk]
      this.show(hit?.site ?? -1, 'service')
      return
    }
    if (!this.open) return
    if (what === 'close') {
      this.close()
      return
    }
    if (what === 'site') {
      this.go(Number(key), this.tab)
      return
    }
    if (what === 'tab') {
      this.go(i, key as Tab)
      return
    }
    if (what === 'workers') {
      this.go(i, 'service')
      return
    }
    if (what === 'replace') {
      const slot = this.current?.existing
      if (slot !== undefined && editable(v, s, slot) && v.teams[s].editing < 0 && f.heroes[s].hp)
        this.replace(slot)
      return
    }
    if (what === 'squad') {
      const duty = this.duty()
      if (this.protect && duty.count) return
      this.shortcut = ''
      this.launch(duty.job, duty.caption)
      return
    }
    if (what === 'rally') {
      this.shortcut = ''
      this.launch({ works: worksOrder(v, i, 'rally') }, say('Rally requested', '已请求集结'))
      return
    }
    if (what === 'pick') {
      this.confirm = ''
      this.shortcut = ''
      this.subject = key
      this.draw()
      this.box.querySelector('.work-rows [aria-pressed=true]')?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (what !== 'submit' || f.tick < this.waiting) return
    if (!this.task && this.current?.existing !== undefined) {
      const id = this.current.existing
      if (this.tab === 'build' && this.current.swap) {
        this.replace(id)
      } else if (this.tab === 'build') {
        this.go(i, 'service')
        this.subject = 'p' + id
        this.draw()
      }
      return
    }
    if (!this.task) return
    const job = this.task
    if (this.swap >= 0 && this.confirm !== jobKey(job)) {
      this.confirm = jobKey(job)
      this.confirmationUntil = f.tick + 240
      this.draw()
      return
    }
    const swapped = this.swap >= 0
    this.launch(job, say('Order sent', '命令已发送'))
    if (swapped) {
      this.reset()
      this.draw()
    }
  }
  private replace(id: number) {
    this.reset()
    this.tab = 'build'
    this.box.dataset.section = this.tab
    this.swap = id
    this.swapSerial = this.f!.basin!.buildings[id].serial ?? 0
    this.draw()
  }
  update(f: Frame) {
    this.f = f
    const v = f.basin!,
      s = this.s
    if (this.seenTick <= f.tick && f.tick - this.seenTick < 6) return
    this.seenTick = f.tick
    const n = upgrades(v, s).length,
      btn = this.hub.querySelector('[data-office=upgrade]') as HTMLButtonElement
    btn.hidden = !n
    if (n && btn.textContent !== available(n)) btn.textContent = available(n)
    if (this.open) this.draw()
  }
  private draw() {
    const f = this.f!,
      s = this.s,
      i = this.site,
      v = f.basin!,
      team = v.teams[s],
      site = v.sites[i],
      era = team.era
    const ours = own(v, s, i),
      ferry = i === FERRY_SITE
    const used = structuresAt(v, s, i).length,
      limit = plotLimit(i, era),
      posts = upgrades(v, s)
    if (this.swap >= 0 && (!editable(v, s, this.swap) || v.buildings[this.swap].serial !== this.swapSerial))
      this.reset()
    if (f.tick >= this.confirmationUntil) this.confirm = ''
    this.leftToRight = locations(v, s)
    this.patch('office-era', say('Era ', '时代 ') + roman[era])
    this.patch(
      'work-sites',
      this.leftToRight
        .map((j) => {
          const here = j < 0 ? s : v.sites[j].owner
          const hot = v.teams[s].signals.risk >= 0 && v.buildings[v.teams[s].signals.risk]?.site === j
          const up = posts.some((p) => v.buildings[p.target].site === j)
          const icon = j < 0 ? 'capital' : v.sites[j].name
          const short =
            j === 4
              ? say('West post', '西哨所')
              : j === 5
                ? say('East post', '东哨所')
                : j === 3
                  ? say('Ferry', '渡口')
                  : j === 2
                    ? say('Keep', '王冠堡')
                    : siteTag(f, j)
          return place(
            art(icon, here === s ? era : 0, here) +
              `<span>${short}</span>${hot ? '<b>!</b>' : up ? '<b>↑</b>' : ''}`,
            'site/' + j,
            `aria-pressed="${j === i}" title="${siteTag(f, j)}"`,
            here < 0 ? 'neutral' : here === s ? 'ally' : 'rival',
          )
        })
        .join(''),
    )
    const state = !ours
      ? site.owner === foe(s)
        ? say('Enemy', '敌占')
        : say('Neutral', '中立')
      : site?.contested
        ? say('Under attack', '争夺中')
        : ferry
          ? say('Secured', '已占领')
          : join(say('Slots ', '建筑位 ') + used + '/' + limit, used === limit && say('Full', '已满'))
    const duty = this.duty()
    this.patch(
      'work-site',
      `<b>${siteTag(f, i)}</b><span>${state}</span>` +
        (ours && !this.protect ? place(duty.caption, 'squad', duty.job ? '' : 'disabled') : ''),
    )
    const canBuild = ours && !ferry
    const count = posts.filter((p) => v.buildings[p.target].site === i).length
    this.patch(
      'work-tabs',
      canBuild
        ? tabs
            .map((k) =>
              place(
                label(k) + (k === 'service' && count ? ' ↑' + count : ''),
                'tab/' + k,
                `aria-pressed="${!this.protect && this.tab === k}"`,
              ),
            )
            .join('')
        : '',
    )
    if (this.protect) {
      // A warning can never silently become a construction or recall hotkey.
      this.rows = []
      this.current = undefined
      this.task = undefined
      const canSend = !!duty.job && !duty.count && f.tick >= this.waiting && !!f.heroes[s].hp
      this.shortcut = canSend ? 'squad' : ''
      const hp = Math.ceil((f.camps[s] / CAMP_HP) * 100) + '%'
      const guard = duty.state === 'march' ? say('Returning ', '回防中 ') : say('Guards ', '守军 ')
      const order = t(f.heroes[s].order)
      this.patch('work-banner', join(say('Defend camp', '保卫主营'), hp))
      this.patch('work-rows', '')
      const message = duty.count
        ? guard + duty.count
        : !f.heroes[s].hp
          ? t('waitingReturn')
          : duty.job
            ? say('Send a guard squad', '派小队回防')
            : duty.caption
      const detached = team.squads.some((q) => q && q.mission !== 'return')
      this.patch(
        'work-details',
        `<b>${message}</b><span>${join(say('Main order stays', '主力维持') + ' ' + order, detached && say('Hold 1 to recall all', '长按 1 召回全部'))}</span>` +
          (duty.job && !duty.count
            ? place(duty.caption, 'squad', canSend ? '' : 'disabled', canSend ? 'selected-aux' : '')
            : ''),
      )
      this.patch('work-links', place(say('Tab · Review defenses', 'Tab · 查看城防'), 'tab/service'))
      this.patch('work-feedback', '')
      return
    }
    const list = (this.rows = canBuild ? catalog(f, s, i, this.tab, this.swap) : [])
    const chosen = (this.current =
      list.find((r) => r.key === this.subject) ?? list.find((r) => !!r.task) ?? list[0])
    this.task = chosen?.task
    this.subject = chosen?.key ?? ''
    const swap = v.buildings[this.swap]
    const note = !canBuild
      ? ''
      : swap
        ? join(say('Replace ', '改建 ') + t(swap.kind), say('Esc cancels', 'Esc 取消'))
        : this.tab === 'tech'
          ? join(
              say('Separate slot', '不占普通建筑位'),
              say('II Family → III Branch → IV Technique', 'II 主系 → III 分支 → IV 辅修'),
            )
          : this.tab === 'service'
            ? list.some(
                (row) =>
                  row.existing !== undefined &&
                  ['bastion', 'fort', 'castle'].includes(v.buildings[row.existing].kind),
              )
              ? say('I Bastion → II Fort → III Castle', 'I 堡垒 → II 要塞 → III 城堡')
              : say('Select a structure to check repairs', '选择建筑查看耐久与修复')
            : used === limit
              ? join(
                  i >= 0 && era < 2 && say('+1 slot at III', '时代 III 增加 1 个名额'),
                  say('Select a built site to replace', '选已建建筑可改建'),
                )
              : i >= 0 && era < 2
                ? say('Choose one · Second slot at III', '选建一座 · 时代 III 开放第二个名额')
                : say(
                    'One worker per project · Work continues as you fight',
                    '每项派出 1 人施工，统帅可继续作战',
                  )
    this.patch(
      'work-banner',
      join(note, this.tab === 'service' && list.length > 5 && list.indexOf(chosen) + 1 + ' / ' + list.length),
    )
    this.patch(
      'work-rows',
      list
        .map((row) =>
          place(
            art(row.art, era, s) + `<span>${row.title}</span><small>${row.badge}</small>`,
            'pick/' + row.key,
            `aria-pressed="${row === chosen}"`,
            row.state,
          ),
        )
        .join(''),
    )
    let desc = '',
      submit = '',
      enabled = false
    if (!ours) {
      const goal =
        site.name === 'ferry'
          ? say('Cross in 4s and raid enemy production', '4 秒渡河，突袭敌方产兵点')
          : detail(site.name)
      desc = `<b>${goal}</b><span>${join(site.guarded && say('Defeat guards', '清除守卫'), thresholdText(f, s, i), say('Hold 6s', '驻守 6 秒'))}</span>`
      submit = duty.caption
      this.task = duty.job
      enabled = !!this.task
    } else if (ferry) {
      const q = team.squads[team.sailing - 1]
      const plan = crossingPlan(v, s, f.armies[s], q ? leaving(q) : s)
      const target = q ? landingPost(v, s, q) : v.buildings[plan.post]
      const pier = q ? leaving(q) : s
      const landing =
        pier === 0 ? say('West → East pier', '西岸 → 东岸码头') : say('East → West pier', '东岸 → 西岸码头')
      const goal =
        target && producer(target.kind) && online(target) && target.owner !== s && !target.vacant
          ? target
          : null
      const n = plan.party.length
      const trip = team.ferry
        ? say('Boarding ', '登船 ') + Math.ceil(team.ferry) + t('sec')
        : q
          ? say('Gathering at pier', '正在码头集结')
          : join(
              plan.travel ? say('Gather ~', '集结约 ') + plan.travel + t('sec') : say('Gather', '集结'),
              FERRY_TIME + t('sec') + say(' crossing', '渡河'),
            )
      const raid = say('Ferry raid', '渡河突袭')
      const targetName = goal ? t(goal.kind) : say('Guard', '守住落点')
      const route = `<div class="sail-route"><div>${art('ferry', era, s)}${landing}</div><b>→</b><div>${art(goal?.kind ?? 'outpost', 0, goal?.owner ?? s)}${targetName}</div></div>`
      const action = goal
        ? say('Raid ', '突袭') + siteTag(f, goal.site) + ' · ' + targetName
        : say('Defend the far bank', '登陆后守住对岸')
      desc = `<b>${join(raid, n > 0 && (q ? say('Party ', '小队 ') : say('Est. party ', '预计小队 ')) + n)}</b>${route}<span>${join(action, !q && trip)}</span><span>${say('Hold the ferry until boarding ends', '登船结束前须守住渡口')}</span>`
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
                  : raid
      enabled = !plan.reason && !!f.heroes[s].hp && team.editing < 0
      if (enabled) this.task = { works: worksOrder(v, i, 'sail') }
    } else if (chosen) {
      desc = `<b>${chosen.benefit}</b><span>${chosen.hint}</span>`
      submit = this.confirm ? say('Confirm · ', '确认 · ') + chosen.button : chosen.button
      enabled =
        !!chosen.task ||
        (this.tab === 'build' && chosen.existing !== undefined && (!!chosen.swap || !!chosen.service))
    } else {
      this.task = undefined
      desc =
        this.tab === 'tech'
          ? `<b>${say('Development complete', '文明发展已完成')}</b><span>${[team.primary, team.path, team.secondary].map((k) => (k ? t(k) : '')).join(' · ')}</span>`
          : `<b>${say('No buildings here', '此处尚无建筑')}</b>`
    }
    if (this.confirm && this.confirm !== jobKey(this.task)) this.confirm = ''
    this.patch(
      'work-details',
      desc +
        (submit
          ? place(
              submit,
              ours ? 'submit' : 'squad',
              enabled && f.tick >= this.waiting ? '' : 'disabled',
              this.confirm ? 'confirm' : '',
            )
          : ''),
    )
    const replace =
      chosen?.existing !== undefined &&
      !chosen.swap &&
      this.swap < 0 &&
      editable(v, s, chosen.existing) &&
      team.editing < 0 &&
      f.heroes[s].hp
    const rally = ours && site && (keyVillage(site) || site.name === 'outpost')
    const underway = v.buildings.find(
      (p) => p.owner === s && p.site === i && p.hp && !p.vacant && (p.progress < 1 || p.upgrade),
    )
    this.patch(
      'work-links',
      (replace
        ? place(say('Replace or remove', '改建或拆除'), 'replace')
        : underway
          ? place(workText(f, underway), 'workers')
          : '') +
        (rally
          ? place(
              team.rally === i ? say('Forward rally', '当前集结地') : say('Rally here', '设为集结地'),
              'rally',
              team.rally === i || site.contested ? 'disabled' : '',
            )
          : ''),
    )
    for (const el of this.box.querySelectorAll<HTMLButtonElement>(
      '[data-office="squad"],[data-office="rally"],[data-office="replace"]',
    ))
      el.classList.toggle('selected-aux', el.dataset.office === this.shortcut && !el.disabled)
    if (
      team.note &&
      team.noteAt >= this.delivery &&
      team.noteAt > this.shownAt &&
      [
        'changedSite',
        'working',
        'queued',
        'removed',
        'noCrew',
        'noSquad',
        'ferryGo',
        'ferryStopped',
        'sailingNow',
        'ferryLanded',
        'repaired',
        'bonus',
        'choiceLocked',
        'raised',
      ].includes(team.note)
    ) {
      this.lastFeedback = join(t(team.note), (team.action && t(team.action)) || '')
      this.feedbackUntil = team.noteAt + 185
    }
    this.patch(
      'work-feedback',
      f.tick < this.feedbackUntil && !(ferry && team.sailing) && !(underway && team.note === 'working')
        ? this.lastFeedback
        : '',
    )
  }
}
