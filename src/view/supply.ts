import { resumeAt } from '../game/activity'
import { aidDetail } from './aid'
import { FULL_RECRUIT, rate, type Rear } from '../game/economy'
import { census, generation } from '../game/doctrine'
import { online } from '../game/map'
import { reserveSize, REPLACEMENT_DELAY, WAVE_PERIOD, type Frame, type Side, SIDES } from '../game/model'
import { t } from '../i18n'
import { join, pct, perMinute, say, siteName, waveMax } from './insight'

export const supplyMarkup = (
  s: Side,
  me: Side,
) => `<button class="supply" aria-controls="supply-info" aria-expanded="false">
  <span>${s === me ? '<kbd>Z</kbd> ' : ''}${t('reserves')} <b class="remaining"></b><span class="store-cap"></span></span>
  <span class="rate"></span><span class="eta"></span></button>`

function lane(value: Rear) {
  if (value === 'camp') return t('camp')
  if (value === 'rear') return say('Rear road', '后方道路')
  return say('Blocked · Wave waits', '无安全路线 · 暂缓增援')
}

export class SupplyCard {
  private showing?: Side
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
    const team = v.teams[s],
      q = team.supply,
      pool = f.reserves[s]
    const max = reserveSize(f.size),
      speed = rate(f.size, q.active)
    const cap = waveMax(
      f.size,
      v.buildings.some((b) => b.owner === s && b.kind === 'yard' && online(b)),
    )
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
      ? t('nextWave') + ' ' + Math.ceil(f.wave[s]) + t('sec')
      : say('No vacancies', '现役已满')
    const target = join(
      team.waveSite >= 0 && siteName(v, team.waveSite) + ' ≤' + Math.ceil(cap / 2),
      q.rear === 'blocked' && team.waveSite >= 0 ? say('Home blocked', '主营受阻') : lane(q.rear),
    )
    const unsafe = team.rally >= 0 && team.waveSite < 0
    const clear = unsafe ? resumeAt(v.sites[team.rally]?.evacuation) : undefined
    const reset = clear && clear > f.tick && team.rally <= 1 ? Math.ceil((clear - f.tick) / 60) : 0
    const rerouted = q.detour
    const last = join(
      q.forward > 0 && siteName(v, q.destination) + ' +' + q.forward,
      q.sent > q.forward + q.back && lane('camp') + ' +' + (q.sent - q.forward - q.back),
      q.back > 0 && lane('rear') + ' +' + q.back,
    )
    const row = (a: string, b: string | number) => `<div><span>${a}</span><strong>${b}</strong></div>`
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
          ? say('Training toward ', '换装目标 ') + roll.goal
          : say('Equipped', '已换装')
    const html = `<header>${t(s ? 'red' : 'blue')} · ${say('Recruitment & waves', '征兵与增援')}<kbd>Z / Esc</kbd></header>
      ${row(say('In the field', '现役兵力'), f.count[s] + ' / ' + team.cap)}
      ${row(t('reserves'), pool + ' / ' + max)}
      <div class="stock"><i style="width:${pct(pool / max)}"></i></div>
      ${row(say('Active barracks', '有效兵营'), q.active + ' · +' + speed + perMinute())}
      ${row(say('Recruited', '已征募') + ' ' + q.produced, wait)}
      <p>${
        !pool
          ? say('Reserves empty · Build barracks to recruit faster', '预备兵耗尽 · 正在征募，增建兵营可加速')
          : say('Camp recruits slowly · Each barracks adds less', '主营缓慢征兵 · 兵营收益逐座递减')
      }</p>
      ${row(say('Wave cap', '每波上限') + ' ' + cap, wave)}
      ${unsafe ? row(reset ? say('Return in ', '居民返回 ') + reset + t('sec') : say('Unsafe', '受阻'), siteName(v, team.rally)) : ''}
      ${row(unsafe ? say('Fallback', '改道至') : say('If safe', '安全时'), target)}
      ${unsafe && this.me === s ? '<p>' + say('B → Safe village or outpost → Rally here', 'B → 安全的村庄或哨所 → 设为集结地') + '</p>' : ''}
      ${q.at ? row(say('Last wave', '上波增援'), last || say('No safe route', '无安全路线')) : ''}
      ${rerouted ? row(say('Last diversion', '上次改道') + ' · ' + siteName(v, rerouted.site), rerouted.count + say(' via home · ~+', ' 人从主营出发 · 约多走 ') + rerouted.seconds + t('sec')) : ''}
      <p>${say('Waves every ', '缺员时每 ') + WAVE_PERIOD + t('sec') + say(' with vacancies · Loss delay ', ' 增援 · 阵亡等待 ') + REPLACEMENT_DELAY + t('sec')}</p>
      <header>${title}<span>${say('Ordinary troops', '普通部队')}</span></header>
      ${row(progress, roll.armed + ' / ' + roll.total + join(roll.branch > 0 && say(' · Branch ', ' · 分支 ') + roll.branch))}
      ${roster ? ' <section class="composition">' + roster + '</section>' : ''}
      ${row(say('On assignment', '执行任务中') + ' ' + roll.unavailable, say('Veterans', '老兵') + ' ' + roll.veterans)}
      <p>${say('Merit · 4 veteran / 10 elite · No combat bonus', '战功 · 4 点晋升老兵 / 10 点晋升精锐 · 无战力加成')}</p>
      ${s === this.me ? '<p>' + aidDetail(f, s) + '</p>' : ''}`
    if (html !== this.cache) {
      this.el.innerHTML = html
      this.cache = html
    }
    this.el.hidden = false
  }
  private cache = ''
}
