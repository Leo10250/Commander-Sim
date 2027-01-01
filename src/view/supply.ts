import { resumeAt } from '../game/activity'
import { aidDetail } from './aid'
import { rankRows } from './merit'
import { raidText } from './disruption'
import { aftermathText } from './aftermath'
import { FULL_RECRUIT, rate, type Rear } from '../game/economy'
import { census, generation } from '../game/doctrine'
import { online } from '../game/map'
import { visibility } from '../game/vision'
import { CAMPS, clock, reserveSize, REPLACEMENT_DELAY, WAVE_PERIOD, type Frame, type Side, SIDES } from '../game/model'
import { rosterLimit, campLevy, FOUNDERS } from '../game/muster'
import { t } from '../i18n'
import { nextArrival, recruitmentHint } from './growth'
import { join, pct, perMinute, say, siteName, waveMax } from './insight'

export const supplyMarkup = (
  s: Side,
  me: Side,
) => `<button class="supply" aria-controls="supply-info" aria-expanded="false">
  <span class="store-line"><span>${s === me ? '<kbd>Z</kbd> ' : ''}${t('reserves')} <b class="remaining"></b><span class="store-cap"></span></span>
  <span class="rate"></span></span><span class="arrival-line"><span class="lost"></span><span class="eta"></span></span></button>`

function lane(value: Rear) {
  if (value === 'camp') return t('camp')
  if (value === 'rear') return say('Rear road', '后方道路')
  return say('Blocked · Wave waits', '无安全路线 · 暂缓增援')
}

const row = (a: string, b: string | number) => `<div><span>${a}</span><strong>${b}</strong></div>`
const seconds = (n: number) => Math.ceil(n) + t('sec')
const lastAt = (tick: number) => say('Last ', '上次 ') + clock(tick / 60)

function growthHeader(f: Frame, s: Side, yard: boolean, hint: string) {
  const team = f.basin!.teams[s], m = team.muster!
  const realms = !s && f.basin!.journey?.realms
  const base = rosterLimit(team.era, m, !!realms), bonus = team.cap - base
  const unused = rosterLimit(3, m, !!realms) - m.entered, unlocked = base - m.entered
  const name = realms ? (realms.captain + 1) + 'P' : t(s ? 'red' : 'blue')
  const summary = `<header class="growth-title" id="growth-title">${name} · ${t('growthTrial')}<kbd>Z / Esc</kbd></header>
    ${row(t('soldiersAlive') + ' ' + f.count[s] + ' / ' + team.cap, t('soldiersLost') + ' ' + m.losses)}`
  if (hint) return `${summary}
    ${row(t('firstArrivals') + ' +' + m.entered, say('Replacements +', '补员 +') + m.paid)}
    ${row(say('Unfielded ', '尚未入伍 ') + unused, say('Unlocked ', '已解锁 ') + unlocked)}
    <p>${hint}</p>`
  const campaign=!!f.basin?.journey?.memory
  const { batch, reduced, period }=campLevy(campaign)
  const maximum = yard ? batch : reduced
  const starting=f.basin?.journey && !s?0:FOUNDERS
  const due = !unlocked ? (unused ? say('Next era', '下个时代') : say('Complete', '扩军完毕'))
    : f.count[s] >= team.cap ? say('At cap', '达到上限')
    : team.supply.rear === 'blocked' ? say('No safe exit', '无安全出口')
    : say('Next in ', '下次 ') + nextArrival(f, s)
  const reason = m.blocked === 'limit' ? say('At cap', '达到上限')
    : m.blocked === 'yard' ? say('Yard down', '集结场停用')
    : m.blocked === 'danger' ? (m.sent ? say('Route limited', '路线受阻') : say('No safe exit', '无安全出口')) : ''
  // A single first batch can use both camp and rear pads. The receipt
  // records whether the rear was needed, not a per-lane breakdown.
  const last = join(
    m.sent > 0 && (m.origin === 'camp' ? lane('camp') : say('Home', '后方')) + ' +' + m.sent,
    m.sent > 0 && m.origin === 'rear' && say('Rear used', '经后路'),
    reason,
  )
  return `${summary}
    ${row(say('Base cap ', '基础上限 ') + base, t('training') + ' +' + bonus)}
    ${f.count[s] > team.cap ? '<p class="halt">' + say('Above cap · Troops stay, arrivals wait', '超过上限 · 保留现役，暂停扩军与补员') + '</p>' : ''}
    ${!yard ? '<p class="halt">' + say('Yard down · Both limits reduced', '集结场停用 · 扩军与补员上限降低') + '</p>' : ''}
    <header class="first-arrivals">${t('firstArrivals')}<span>${say('Start ', '开局 ') + starting + ' +' + (m.entered - starting)}</span></header>
    ${row(say('Unfielded ', '尚未入伍 ') + unused, join(say('Unlocked ', '已解锁 ') + unlocked, say('Staged ', '待发 ') + m.staged))}
    ${row(say('Free at home ≤', '主营扩军 ≤') + maximum + ' / ' + seconds(period / 60), due)}
    ${m.at ? row(lastAt(m.at), last) : ''}
    <header class="replacements">${t('replacements')}<span>${say('From reserves +', '累计 +') + m.paid}</span></header>`
}

function vacancies(f: Frame, s: Side) {
  const m = f.basin!.teams[s].muster!
  const next = m.recoverAt > f.tick
    ? say('Next slot in ', '下个空位 ') + seconds((m.recoverAt - f.tick) / 60)
    : say(`${REPLACEMENT_DELAY}s after a loss`, `阵亡后等 ${REPLACEMENT_DELAY} 秒`)
  return row(say('Eligible slots ', '可用空位 ') + m.eligible, next)
}

export class SupplyCard {
  private showing?: Side
  private opening = false
  private el: HTMLElement
  private buttons: HTMLButtonElement[]
  constructor(
    root: HTMLElement,
    private me: Side,
  ) {
    this.el = root.querySelector('#supply-info')!
    this.buttons = [...root.querySelectorAll<HTMLButtonElement>('.team .supply')]
    for (const s of SIDES) this.buttons[s].onclick = () => this.toggle(s)
  }
  toggle(s: Side = this.me) {
    if (this.showing === s) return this.close()
    this.showing = s
    this.opening = true
    for (const side of SIDES) this.buttons[side].setAttribute('aria-expanded', String(side === s))
  }
  close() {
    if (this.showing === undefined) return false
    this.el.hidden = true
    this.showing = undefined
    for (const b of this.buttons) b.setAttribute('aria-expanded', 'false')
    return true
  }
  update(f: Frame) {
    const s = this.showing,
      v = f.basin
    if (s === undefined || !v) return
    // Losing current sight also closes a report opened while scouting.
    // An explored map cell alone does not authorize live troop updates.
    if (s !== this.me && (v.journey?.peaceAt !== undefined || visibility(f, this.me, CAMPS[s]) !== 2)) {
      this.close()
      this.cache = this.el.innerHTML = ''
      return
    }
    const team = v.teams[s],
      q = team.supply,
      pool = f.reserves[s]
    const max = reserveSize(f.size),
      speed = rate(f.size, q.active)
    const yard = v.buildings.some((b) => b.owner === s && b.kind === 'yard' && online(b))
    const cap = waveMax(f.size, yard)
    const growth = team.muster
    const wait =
      pool === max
        ? say('Full · Paused', '已满 · 暂停征兵')
        : join(
            pct(q.progress / FULL_RECRUIT),
            say('Next recruit in ', '下名新兵 ') +
              Math.ceil(((1 - q.progress / FULL_RECRUIT) * 60) / speed) +
              t('sec'),
          )
    const wave = f.wave[s]
      ? (growth ? say('Check in ', '下次 ') : t('nextWave') + ' ') + seconds(f.wave[s])
      : growth ? say('No slots to fill', '暂无补员空位') : say('No vacancies', '现役已满')
    const ceiling = growth ? say('Wave ≤', '每波 ≤') + cap + ' / ' + seconds(WAVE_PERIOD) : say('Wave cap', '每波上限') + ' ' + cap
    const routeCap = q.rear !== 'blocked' ? cap : team.waveSite >= 0 ? Math.ceil(cap / 2) : 0
    const route = growth && !routeCap ? say('Route', '路线') : growth && growth.eligible && pool
      ? say('If safe now ≤', '当前安全可补 ≤') + Math.min(routeCap, pool, growth.eligible)
      : say('If safe', '安全时')
    const target = join(
      team.waveSite >= 0 && siteName(v, team.waveSite) + ' ≤' + Math.ceil(cap / 2),
      q.rear === 'blocked' && team.waveSite >= 0 ? say('Home blocked', '主营受阻') : lane(q.rear),
    )
    const unsafe = team.rally >= 0 && team.waveSite < 0
    const clear = unsafe ? resumeAt(v.sites[team.rally]?.evacuation) : undefined
    const reset = clear && clear > f.tick && team.rally <= 1 ? Math.ceil((clear - f.tick) / 60) : 0
    const rerouted = q.detour
    const recruitSeconds = campLevy(!!v.journey?.memory).prepare / 60
    const last = join(
      q.forward > 0 && siteName(v, q.destination) + ' +' + q.forward,
      q.sent > q.forward + q.back && lane('camp') + ' +' + (q.sent - q.forward - q.back),
      q.back > 0 && lane('rear') + ' +' + q.back,
    )
    const waveReceipt = q.at
      ? row(growth ? lastAt(q.at) : say('Last wave', '上波增援'), last || say('No safe route', '无安全路线'))
      : ''
    const roll = census(f, s)
    const roster = [...roll.counts]
      .filter(([k]) => generation(k) > 0)
      .sort(([a, n], [b, m]) => generation(b) - generation(a) || m - n)
      .map(([k, n]) => `<span>${t(k)} <strong>${n}</strong></span>`)
      .join('')
    const title =
      team.path && team.phase >= 2
        ? t(team.path)
        : team.primary && team.phase
          ? t(team.primary)
          : say('Army', '军队')
    const progress =
      roll.stage < Math.min(2, team.phase)
        ? say('Training disrupted', '训练受阻')
        : roll.goal > roll.armed
          ? say('Training toward ', '转训目标 ') + roll.goal
          : say('Training target met', '已达转训目标')
    const hint = growth ? recruitmentHint(f, s) : ''
    const heading = growth ? growthHeader(f, s, yard, hint)
      : `<header>${t(s ? 'red' : 'blue')} · ${say('Recruitment & waves', '征兵与增援')}<kbd>Z / Esc</kbd></header>
      ${row(say('In the field', '现役兵力'), f.count[s] + ' / ' + team.cap)}`
    const reports = team.raids?.map(r => '<p>' + raidText(f, s, r) + '</p>').join('') ?? ''
    const history = aftermathText(f, s)
    const events = reports || history ? '<header>'+say('Production & events','生产与事件')+'</header>'+reports+(history?'<p>'+history+'</p>':'') : ''
    const recruitment = hint ? events : `
      ${row(t('reserves'), pool + ' / ' + max)}
      <div class="stock"><i style="width:${pct(pool / max)}"></i></div>
      ${row(say('Active training camps', '有效训练营'), q.active + ' · +' + speed + perMinute())}
      ${row(say('Recruited', '已征募') + ' ' + q.produced, wait)}
      ${growth ? vacancies(f, s) : `<p>${
        !pool
          ? say('Reserves empty · Build training camps to recruit faster', '预备兵耗尽 · 正在征募，增建训练营可加速')
          : say('Camp recruits slowly · Each camp adds less', '主营缓慢征兵 · 训练营收益逐座递减')
      }</p>`}
      ${row(ceiling, wave)}
      ${unsafe ? row(reset ? say('Return in ', '居民返回 ') + reset + t('sec') : say('Unsafe', '受阻'), siteName(v, team.rally)) : ''}
      ${row(unsafe ? say('Fallback', '改道至') : route, target)}
      ${unsafe && this.me === s ? '<p>' + say('B → Safe village or outpost → Rally here', 'B → 安全的村庄或哨所 → 设为集结地') + '</p>' : ''}
      ${waveReceipt}
      ${events}
      ${rerouted ? row(say('Last diversion', '上次改道') + ' · ' + siteName(v, rerouted.site), rerouted.count + say(' via home · ~+', ' 人从主营出发 · 约多走 ') + rerouted.seconds + t('sec')) : ''}
      ${growth ? '<p>' + say(
        `Camp stages a recruit every ${recruitSeconds}s. Reserves cover losses and training slots.`,
        `主营每 ${recruitSeconds} 秒集结一名扩军新兵。战损补员与训练营额外名额消耗预备兵。`,
      ) + '</p>' : `<p>${say('Waves every ', '缺员时每 ') + WAVE_PERIOD + t('sec') + say(' with vacancies · Loss delay ', ' 增援 · 阵亡等待 ') + REPLACEMENT_DELAY + t('sec')}</p>`}`
    const html = `${heading}${recruitment}
      <header>${title}<span>${say('Ordinary troops', '普通部队')}</span></header>
      ${v.journey&&!s&&!roll.total
        ? '<p>'+say('Recruit soldiers to see their training progress.','招募士兵后，可在这里查看转训进度。')+'</p>'
        : row(progress, roll.armed + ' / ' + roll.total + join(roll.branch > 0 && say(' · Branch ', ' · 分支 ') + roll.branch))}
      ${roster ? ' <section class="composition">' + roster + '</section>' : ''}
      ${row(say('On assignment', '执行任务中') + ' ' + roll.unavailable, say('Veterans', '老兵') + ' ' + roll.veterans)}
      ${rankRows()}
      ${s === this.me ? '<p>' + aidDetail(f, s) + '</p>' : ''}`
    if (html !== this.cache) {
      this.el.innerHTML = html
      this.cache = html
    }
    this.el.hidden = false
    if (this.opening) {
      this.el.scrollTop = 0
      this.el.tabIndex = -1
      if(growth)this.el.setAttribute('aria-labelledby', 'growth-title')
      else this.el.setAttribute('aria-label',say('Recruitment & waves','征兵与增援'))
      this.el.focus({ preventScroll: true })
    }
    this.opening = false
  }
  private cache = ''
}
