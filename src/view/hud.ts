import {
  CAMPS,
  CAMP_HP,
  CD,
  FIELD,
  HERO_HP,
  ORDERS,
  SIDES,
  SOLDIER_HP,
  SIEGE_RADIUS,
  clamp,
  clock,
  dist2,
  foe,
  guardRadius,
  type Frame,
  type Side,
} from '../game/model'
import { t, detail, type Word } from '../i18n'
import { buildTime, techLevel, online, plannedBuilding } from '../game/map'
import { MILESTONES, ERAS, TYPES, BUILDINGS, PRIZES, duration, family } from '../game/content'
import { miniDetails, progressText, worldNames } from './basinFX'
import { icon, sigil, type Sigil } from './icons'
import { small } from '../menu'

const commands: [Sigil, Word, string][] = [
  ['attack', 'attackInfo', 'J'],
  ['block', 'blockInfo', 'K'],
  ['dash', 'dashInfo', 'space'],
  ['bash', 'bashInfo', 'Q'],
  ['rush', 'rushInfo', 'E'],
  ['horn', 'hornInfo', 'R'],
]
const digits = (n: number) => (n >= 1 ? String(Math.ceil(n)) : n.toFixed(1))
const team = (side: Side) => (side === 0 ? 'blue' : 'red')
const text = (el: HTMLElement, value: string) => {
  if (value !== el.textContent) el.textContent = value
}
function width(el: HTMLElement, pct: number) {
  el.style.transform = 'scaleX(' + clamp(pct, 0, 1).toFixed(3) + ')'
}

export class Hud {
  private root: HTMLElement
  private update: (f: Frame, ping: number, auto: boolean) => void = () => {}
  constructor(root: HTMLElement) {
    this.root = root
  }

  build(me: Side, size: number, solo: boolean) {
    const teamBar = (side: Side) => `<div class="team ${team(side)}">
      <div class="side-row"><b>${t(team(side))} · ${t(me === side ? 'you' : solo ? 'bot' : 'opponent')}</b>
        <span>${icon(size ? 'people' : 'heart')}<strong class="count"></strong>${size ? '<small class="capacity"></small>' : ''}</span></div>
      <div class="meter" title="${t(size ? 'camp' : 'hp')}"><i></i></div>
      ${size ? '<div class="era-row"><strong></strong><small></small><i></i></div>' : ''}
      ${size ? `<div class="supply"><span>${t('reserves')} <b class="remaining"></b></span><span class="eta"></span></div>` : ''}</div>`
    const hotkey = ([
      id,
      word,
      key,
    ]: (typeof commands)[number]) => `<button class="skill" data-skill="${id}" aria-label="${t(id)}" title="${t(word)}">
      ${sigil(id)}<span class="shade"></span><b></b><kbd>${key === 'space' ? t('space') : key}</kbd></button>`
    this.root.innerHTML = `<div class="scoreboard">
        ${teamBar(0)}<div class="timer" aria-label="${t('time')}">${size ? '20' : '10'}:00</div>${teamBar(1)}
      </div>
      <div class="hudtools">${small('pause', 'menu', 'menu')}<span class="ping" title="${t('lag')}"></span></div>
      <div class="player ${team(me)}">
        <div class="myname"><span>${icon('people')}<b id="who"></b></span><strong class="buff"></strong></div>
        <div class="resource health" title="${t('hp')}">${icon('heart')}<div class="meter"><i></i><b></b></div></div>
        <div class="resource energy" title="${t('stamina')}">${icon('bolt')}<div class="meter"><i></i><b></b></div></div>
      </div>
      <div class="hotbar">
        ${commands
          .slice(0, size ? 6 : 5)
          .map(hotkey)
          .join('')}
        <button class="skill auto" data-act="auto" title="${t('autoHelp')}">
          <span>${t('auto')}</span><strong></strong><kbd>F</kbd></button>
      </div>
      ${
        size
          ? `<div class="orders" role="group" aria-label="${t('orders')}">${ORDERS.map(
              (o, i) => `<button data-order="${o}" aria-label="${t(o)}" aria-describedby="${o}-hint">
        ${icon(o)}<span>${t(o)}</span><kbd>${i + 1}</kbd><span role="tooltip" class="order-hint" id="${o}-hint">${t(`${o}Info`)}</span></button>`,
            ).join('')}
        <button class="pin" data-act="pin" aria-pressed="false"><span class="bowmark">➹</span><span class="pin-name">${t('pin')}</span><kbd>4</kbd><span role="tooltip" class="order-hint">${t('pinTip')}</span></button>
        <div class="order-status"></div></div>
        <div class="era-panel"><b id="era-next"></b><span id="path"></span><span id="advantage"></span><span id="project"></span><span id="gain"></span></div>
        <div class="global" hidden><strong></strong><span></span></div>
        <div class="squad-tools"><button data-act="dispatch" title="${t('dispatchTip')}"><kbd>T</kbd><span></span></button></div>
        <button class="context" data-act="interact" hidden><kbd>G</kbd><span><b></b><small></small></span></button>
        <div class="mini" title="${t('mapHint')}"><canvas width="352" height="184" aria-label="${t('map')}"></canvas></div>`
          : ''
      }
      <div class="announcements"><div id="news" hidden></div><div id="return" hidden></div><div id="warning" hidden></div><div id="ordered" role="status" hidden></div></div>
      <div class="stick" aria-label="${t('touchMove')}"><span></span></div>`
    const find = (selector: string) => this.root.querySelector<HTMLElement>(selector)!
    this.root.classList.toggle('basin-hud', !!size)
    const timer = find('.timer')
    const bars = SIDES.map((s) => find('.team.' + team(s) + ' .meter i'))
    const counts = SIDES.map((s) => find('.team.' + team(s) + ' .count'))
    const supply = size
      ? SIDES.map((s) => ({
          remaining: find('.team.' + team(s) + ' .remaining'),
          capacity: find('.team.' + team(s) + ' .capacity'),
          eta: find('.team.' + team(s) + ' .eta'),
          last: -1,
          added: 0,
          until: 0,
        }))
      : null
    const skills = commands.slice(0, size ? 6 : 5).map(([id]) => {
      const el = find('[data-skill="' + id + '"]')
      return { id, el, shade: el.querySelector('span')!, number: el.querySelector('b')! }
    })
    const era = size
      ? SIDES.map((s) => {
          const el = find('.team.' + team(s) + ' .era-row')
          return {
            label: el.querySelector('strong')!,
            points: el.querySelector('small')!,
            bar: el.querySelector('i')!,
          }
        })
      : []
    const pin = find('.pin'),
      pinName = find('.pin-name'),
      dispatch = find('.squad-tools span')
    const news = find('#news'),
      next = find('#era-next'),
      route = find('#path'),
      advantage = find('#advantage'),
      project = find('#project')
    const gain = find('#gain')
    const event = find('.global'),
      title = find('.global strong'),
      desc = find('.global span')
    const context = find('.context'),
      action = find('.context b'),
      hint = find('.context small')
    const who = find('#who'),
      buff = find('.buff')
    const hp = find('.health i'),
      hpText = find('.health b')
    const stamina = find('.energy i'),
      staminaText = find('.energy b')
    const alert = find('#warning'),
      back = find('#return')
    const indicator = find('.ping')
    const autoButton = find('.auto'),
      autoText = find('.auto strong')
    const orders = [...this.root.querySelectorAll<HTMLElement>('[data-order]')]
    const status = find('.order-status'),
      confirmation = find('#ordered')
    let orderTick = -1
    const minimap = this.root.querySelector('canvas')?.getContext('2d')
    let lastTick = -10
    this.update = (f, ping, auto) => {
      const h = f.heroes[me],
        enemy = foe(me)
      const waiting = h.act === 'dead' && h.back > 0
      const max = h.kind ? TYPES[h.kind].hp : h.slot >= 0 ? SOLDIER_HP : HERO_HP
      const view = f.basin,
        local = view?.teams[me]
      text(timer, clock(Math.ceil(duration(f.size) - f.tick / 60)))
      for (const s of SIDES) {
        width(bars[s], size ? f.camps[s] / CAMP_HP : f.heroes[s].hp / HERO_HP)
        text(counts[s], String(size ? f.count[s] : Math.ceil(f.heroes[s].hp)))
        bars[s].classList.toggle('exposed', f.exposed[s])
        if (supply) {
          const bar = supply[s]
          const left = f.reserves[s]
          const cap = view?.teams[s].cap ?? size
          text(bar.capacity, cap !== size || f.count[s] > cap ? '/' + cap : '')
          const impaired = view && !view.buildings.some((v) => v.owner === s && v.kind === 'yard' && online(v))
          const limit = impaired ? ' · ≤' + Math.ceil(size / 10) : ''
          bar.eta.classList.toggle('impaired', !!impaired && !!left && !!f.wave[s])
          if (bar.last > left) {
            bar.added = bar.last - left
            bar.until = f.tick + 120
          }
          bar.last = left
          text(bar.remaining, String(left))
          const arrived = f.tick < bar.until
          bar.eta.classList.toggle('arrived', arrived)
          text(
            bar.eta,
            arrived
              ? t('reinforcements') + ' +' + bar.added
              : !left
                ? t('exhausted')
                : f.wave[s]
                  ? t('nextWave') + ' ' + Math.ceil(f.wave[s]) + t('sec') + limit
                  : '',
          )
        }
      }
      if (view && local) {
        for (const s of SIDES) {
          const state = view.teams[s],
            floor = MILESTONES[state.era],
            ceil = MILESTONES[state.era + 1]
          text(era[s].label, progressText(view, s))
          text(era[s].points, ceil ? state.points + ' / ' + ceil : '')
          width(era[s].bar, ceil ? (state.points - floor) / (ceil - floor) : 1)
        }
        const nextEra = ERAS[local.era + 1]
        text(next, t(worldNames[view.stage]) + '  ·  ' + (nextEra ? t('next') + '  ' + t(nextEra) : t('powers')))
        text(route, t(family(local.plan.path)) + ' → ' + t(local.plan.path) + '  +  ' + t(local.plan.secondary))
        const bonus = local.asset
          ? t(local.asset) + (local.assetSlot < 0 ? ' · ' + t('pressE') : '')
          : local.ward
            ? t('ward') + ' ' + Math.ceil(local.ward) + t('sec')
            : local.escort
              ? t('escorted')
              : ''
        text(
          advantage,
          [bonus, local.pin ? t('pinnedCount') + ' ' + local.pinned : ''].filter(Boolean).join(' · '),
        )
        text(gain, local.gain && f.tick - local.gainAt < 220 ? t(local.gain) : '')
        const building = view.buildings.find((b) => b.owner === me && b.hp && (b.progress < 1 || b.upgrade))
        const offline = view.buildings.find((b) => b.owner === me && techLevel(b.kind) && !online(b))
        text(
          project,
          building
            ? t(building.upgrade ?? building.kind) +
                ' · ' +
                (building.worker === -1
                  ? t('noWorkers')
                  : Math.floor((building.work ?? building.progress) * 100) + '%')
            : offline
              ? t(offline.kind) + ' · ' + t('powerLost')
              : '',
        )
        const p = local.focus
        context.hidden = !p || waiting
        if (p) {
          const project =
            BUILDINGS.find((k) => k === p.action) ??
            (p.action === 'mend' ? view.buildings[p.target]?.kind : undefined)
          const duration = project ? buildTime(project) : PRIZES.some((k) => k === p.action) ? 6 : 0
          const pending =
            project &&
            local.queued === p.target &&
            local.location === techLevel(project) &&
            project === plannedBuilding(local)
          text(
            action,
            t(p.action) +
              (pending
                ? ' · ' + t('underway')
                : duration && !p.blocked
                  ? ' · ' + t('crewCost') + ' · ' + duration + t('sec')
                  : ''),
          )
          text(hint, p.blocked ? t(p.blocked) : detail(p.action))
          context.classList.toggle('occupied', !!p.blocked)
        }
        pin.setAttribute('aria-pressed', String(!!local.pin))
        text(pinName, local.pin ? t('unpin') : t('pin'))
        const q = local.squad
        text(
          dispatch,
          q
            ? t('squad') +
                ' ' +
                q.left +
                ' · ' +
                (local.ferry
                  ? Math.ceil(local.ferry) + t('sec')
                  : q.order
                    ? t(q.order)
                    : q.site >= 0
                      ? t(view.sites[q.site].name)
                      : t('marching'))
            : t('dispatch'),
        )
        const ev = view.event
        event.hidden = !ev
        if (ev) {
          const location = [
            'blood',
            'orcs',
            'migration',
            'bandits',
            'wolves',
            'nest',
            'invasion',
            'giants',
          ].includes(ev.name)
            ? ' · ' + t(ev.route ? 'south' : 'north')
            : ''
          text(title, t(ev.name) + location + ' · ' + Math.ceil(ev.left) + t('sec'))
          text(desc, ev.name === 'freeze' && ev.active && ev.left <= 9 ? t('thaw') : detail(ev.name))
          event.classList.toggle('incoming', !ev.active)
        }
        news.hidden = !local.note || f.tick - local.noteAt > 170
        if (!news.hidden && local.note) {
          const extra =
            local.note === 'rankUp'
              ? t(local.mastery === 1 ? 'newWeapon' : local.mastery === 2 ? 'newArmor' : 'newSkill')
              : local.note === 'nextEra'
                ? t(ERAS[local.era])
                : local.action
                  ? t(local.action)
                  : ''
          text(news, t(local.note) + (extra ? ' · ' + extra : ''))
        }
      }
      text(
        who,
        t(waiting ? 'waitingReturn' : (h.kind ?? (h.back ? 'soldier' : 'commander'))) +
          (local && !h.back ? ' · ' + t('rank') + ' ' + (local.mastery + 1) : ''),
      )
      text(buff, h.buff > 0 ? t('horn') + ' ' + Math.ceil(h.buff) + t('sec') : '')
      width(hp, h.hp / max)
      width(stamina, h.stamina / 100)
      text(hpText, Math.ceil(h.hp) + ' / ' + max)
      text(staminaText, String(Math.floor(h.stamina)))
      text(indicator, ping ? ping + ' ' + t('ms') : '')
      indicator.classList.toggle('lag', ping > 160)
      for (const { id, el, number, shade } of skills) {
        const charging = id === 'horn' && local && local.horn < 100
        const locked = !!charging || waiting || (!!h.back && (id === 'rush' || id === 'horn'))
        const cd = id === 'attack' || id === 'block' ? 0 : h[id]
        const pct = id === 'attack' || id === 'block' ? 0 : cd / CD[id]
        el.toggleAttribute('disabled', locked)
        el.classList.toggle(
          'active',
          id === 'attack' ? ['light', 'windup', 'heavy'].includes(h.act) : h.act === id,
        )
        shade.style.transform = 'scaleY(' + pct.toFixed(2) + ')'
        text(number, charging && !h.back ? Math.floor(local.horn) + '%' : !locked && cd ? digits(cd) : '')
      }
      autoButton.setAttribute('aria-pressed', String(auto))
      text(autoText, t(auto ? 'on' : 'off'))
      if (size && orderTick !== h.orderTick) {
        orderTick = h.orderTick
        for (const el of orders) el.setAttribute('aria-pressed', String(h.order === el.dataset.order))
        text(
          confirmation,
          t(h.order === 'hold' ? 'flagPlaced' : h.order === 'follow' ? 'followSent' : 'chargeSent'),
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
        text(status, t(f.count[me] ? active : f.reserves[me] ? 'waveOrders' : 'outOfTroops'))
      }
      confirmation.hidden = !size || !f.count[me] || orderTick <= 0 || f.tick - orderTick >= 132
      back.hidden = !h.back
      if (h.back)
        text(back, (waiting ? t('waitingReturn') + ' · ' : '') + t('returns') + ' ' + Math.ceil(h.back) + t('sec'))
      const attacking = f.exposed[enemy] && dist2(CAMPS[enemy], h) < (SIEGE_RADIUS + 60) ** 2
      const notice =
        !size || waiting
          ? ''
          : attacking
            ? t('strike')
            : f.exposed[me] && f.count[me]
              ? t('warn')
              : !f.count[enemy]
                ? t('openCamp')
                : !f.count[me]
                  ? t('noGuard')
                  : f.exposed[enemy]
                    ? t('strike')
                    : dist2(CAMPS[enemy], h) < (SIEGE_RADIUS + 60) ** 2
                      ? t('bring')
                      : ''
      alert.hidden = !notice
      text(alert, notice)
      alert.classList.toggle('danger', notice === t('warn') || notice === t('noGuard'))
      if (minimap && f.tick - lastTick >= 5) {
        lastTick = f.tick
        drawMap(minimap, f, me)
      }
    }
  }
  render(f: Frame, ping: number, auto: boolean) {
    this.update(f, ping, auto)
  }
}

function drawMap(g: CanvasRenderingContext2D, f: Frame, me: Side) {
  const X = g.canvas.width / FIELD.width,
    Y = g.canvas.height / FIELD.height
  g.clearRect(0, 0, 352, 184)
  g.fillStyle = '#a7cc8755'
  g.fillRect(0, 0, 352, 184)
  g.fillStyle = '#f7d69055'
  g.fillRect(0, 82, 352, 20)
  if (f.basin) miniDetails(g, f.basin, X, Y, me)
  for (const s of SIDES) {
    g.fillStyle = s ? '#ff735d' : '#69bdff'
    for (const u of f.armies[s]) {
      if (u.hp) g.fillRect(Math.round(u.x * X) - 2, Math.round(u.y * Y) - 2, 4, 4)
    }
    const c = CAMPS[s]
    g.strokeStyle = f.exposed[s] ? '#ffe337' : '#101729'
    g.lineWidth = 3
    g.fillRect(c.x * X - 10, c.y * Y - 10, 20, 20)
    g.strokeRect(c.x * X - 10, c.y * Y - 10, 20, 20)
  }
  const post = f.heroes[me].post
  if (post) {
    const x = post.x * X,
      y = post.y * Y
    g.strokeStyle = '#ffe785'
    g.lineWidth = 3
    g.beginPath()
    g.arc(x, y, guardRadius(f.size) * X, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = '#131e30'
    g.fillRect(x - 3, y - 32, 7, 33)
    g.fillRect(x, y - 32, 23, 17)
    g.fillStyle = '#ffe36e'
    g.fillRect(x - 1, y - 30, 3, 30)
    g.fillRect(x + 1, y - 30, 20, 13)
  }
  for (const s of [foe(me), me]) {
    const h = f.heroes[s]
    if (!h.hp) continue
    const x = h.x * X,
      y = h.y * Y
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
}
