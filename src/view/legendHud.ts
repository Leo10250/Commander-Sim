import { LEGEND_COOLDOWN, LEGEND_TROOP, type RelicOffer } from '../game/content'
import { details } from './legendDetails'
import type { Frame, Input, Side } from '../game/model'
import { t } from '../i18n'
import { miniFigure } from './basinArt'
import { say } from './insight'
import './legendHud.css'

// The same glyph follows the player from the choice to the hotbar. The large
// portraits in the choice are the actual troops wearing the player's colors.
const glyphs = {
  relic:
    '<path d="M8 1h8v3h4v4h2v7h-3v3h-3v3h-3v2h-2v-2H8v-3H5v-3H2V8h2V4h4z"/><path fill="#663046" d="M8 5h8v3h3v6h-3v3h-3v3h-2v-3H8v-3H5V8h3z"/><path fill="#fff4ad" d="M10 6h4v4h3v2h-3v3h-4v-3H7v-2h3z"/>',
  phoenix:
    '<path fill="#ff5f29" d="M10 1h4v4h3v5h3V7h2v11h-3v3h-4v2H9v-2H5v-3H2V9h3v3h2V7h3z"/><path d="M11 5h2v3h2v5h3v-2h2v6h-3v3H7v-3H4v-3h4v-2h2V9h1z"/><path fill="#fffbd1" d="M11 11h2v3h2v2h2v2h-3v2h-4v-2H8v-3h3z"/>',
  storm:
    '<path fill="#387eef" d="M8 2h8v2h4v3h3v7h-3v3H4v-3H1V8h3V5h4z"/><path d="M10 1h8v3h-2v3h-2v2h6v3h-3v3h-3v3h-3v3H8v2H5v-3h2v-4h2v-3H4v-3h2V7h2V4h2z"/><path fill="#ebffff" d="M11 3h4v2h-2v3h-2v3h5v1h-3v3h-2v2H9v-2h2v-3H7v-2h2V7h2z"/>',
  grave:
    '<path d="M2 1h2v3h3v2h3V3h4v3h3V4h3V1h2v11h-2v4h-3v5h-2v2H9v-2H7v-5H4v-4H2z"/><path fill="#3b1c57" d="M5 9h14v7h-4v4H9v-4H5z"/><path fill="#8dffcc" d="M6 10h2v1h3v3H6zm12 0h-2v1h-3v3h5zM11 15h2v2h-2z"/>',
  frost:
    '<path fill="#3d96ef" d="M9 1h6v4h5v4h3v6h-3v4h-5v4H9v-4H4v-4H1V9h3V5h5z"/><path d="M11 0h2v4h3v2h-3v4h3V8h3V6h3v3h-2v2h-3v2h3v2h2v3h-3v-2h-3v-2h-3v4h3v2h-3v4h-2v-4H8v-2h3v-4H8v2H5v2H2v-3h2v-2h3v-2H4V9H2V6h3v2h3v2h3V6H8V4h3z"/><path fill="#fff" d="M10 8h4v2h2v4h-2v2h-4v-2H8v-4h2z"/>',
}
function crest(id: keyof typeof glyphs) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" shape-rendering="crispEdges">${glyphs[id]}</svg>`
}

const cooldown = () => LEGEND_COOLDOWN / 60 + t('sec')
function choice(offer: RelicOffer, side: Side) {
  const source = {
    ruins: say('Ancient ruins', '远古遗迹'),
    battle: say('Spoils of war', '战场奇珍'),
    expedition: say('Expedition', '远征队'),
  }[offer.source]
  const paths = offer.choices.map((id, i) => {
    const { name, trait, power, effect } = details(id)
    const troop = LEGEND_TROOP[id]
    return `<button type="button" data-awaken="${id}" data-legend="${id}">
      <span class="legend-title">${crest(id)}<strong>${name}</strong></span>
      <span class="legend-unit">${miniFigure(troop, side)}<b>${t(troop)}</b><span>${trait}</span></span>
      <span class="legend-cast"><b>H · ${power}</b>${effect}</span>
      <span class="legend-commit"><kbd>${i ? 'U' : 'Y'}</kbd>${say('Awaken', '觉醒')} ›</span>
    </button>`
  })
  return `<header>${crest('relic')}<span>${source}<b>${say('Rare discovery', '稀有发现')}</b></span>
      <button type="button" data-relic="later">${say('Later', '稍后')} <kbd>H</kbd></button></header>
    <p>${say('Choose once this battle. Transform about 20% of your army. H recharges in ', '本局只能觉醒一次。约五分之一的军队将转化为专属兵种。H 技能冷却 ')}${cooldown()}${say('.', '。')}</p>
    ${paths.join('')}`
}

export class LegendHud {
  private panel: HTMLElement
  private skill: HTMLButtonElement
  private notice: HTMLElement
  private timer: HTMLElement
  private offer?: RelicOffer
  private expanded = false

  constructor(
    root: HTMLElement,
    private side: Side,
    private send: (cmd: Pick<Input, 'awaken' | 'invoke'>) => void,
  ) {
    this.panel = document.createElement('section')
    this.panel.id = 'legend-choice'
    this.panel.hidden = true
    this.panel.setAttribute('aria-label', say('Rare discovery', '稀有发现'))
    root.append(this.panel)
    this.notice = document.createElement('div')
    this.notice.id = 'legend-notice'
    this.notice.hidden = true
    this.notice.setAttribute('role', 'status')
    root.querySelector('.scoreboard')!.after(this.notice)
    this.skill = document.createElement('button')
    this.skill.id = 'legend-skill'
    this.skill.type = 'button'
    this.skill.dataset.relic = 'skill'
    this.skill.hidden = true
    this.timer = document.createElement('b')
    root.querySelector('[data-act=inspect]')!.before(this.skill)
  }

  close() {
    this.expanded = false
    this.panel.hidden = true
    this.skill.setAttribute('aria-expanded', 'false')
  }
  key(code: string, repeat = false) {
    if (this.skill.hidden) return false
    if (code === 'KeyH') {
      if (!repeat) this.skill.click()
      return true
    }
    if (this.panel.hidden) return false
    if (code === 'Escape') this.close()
    else if (code === 'KeyY' || code === 'KeyU') {
      if (!repeat) this.choose(this.offer?.choices[code === 'KeyY' ? 0 : 1])
    } else return false
    return true
  }
  choose(id?: string) {
    const awaken = this.offer?.choices.find((k) => k === id)
    if (!this.panel.hidden && awaken) this.send({ awaken })
  }
  press() {
    if (this.offer) {
      this.expanded = this.panel.hidden
      if (!this.expanded) this.close()
    } else if (this.skill.dataset.ready === 'true') this.send({ invoke: true })
  }
  update(frame: Frame, busy: boolean) {
    const { relic, legend } = frame.basin!.teams[this.side]
    if (!legend && !relic) return
    if (relic) {
      if (this.offer?.since !== relic.since) {
        this.offer = relic
        this.expanded = true
        this.panel.innerHTML = choice(relic, this.side)
        this.skill.hidden = false
        this.skill.innerHTML = `${crest('relic')}<span>${say('Relic', '奇珍')}</span><kbd>H</kbd>`
        this.skill.title = say('Choose your civilization', '选择觉醒文明')
        this.skill.setAttribute('aria-controls', this.panel.id)
      }
      const reveal = this.expanded && !busy
      if (this.panel.hidden === reveal) {
        this.panel.hidden = !reveal
        this.skill.setAttribute('aria-expanded', String(reveal))
      }
      return
    }
    if (!legend) return
    const { id, since, ready } = legend
    const skill = this.skill
    if (skill.dataset.legend !== id) {
      this.offer = undefined
      this.panel.hidden = true
      const { name, short, power, effect } = details(id)
      skill.hidden = false
      skill.dataset.legend = this.notice.dataset.legend = id
      skill.removeAttribute('aria-expanded')
      skill.removeAttribute('aria-controls')
      skill.setAttribute('aria-label', `${name} · H · ${power}`)
      skill.removeAttribute('title')
      skill.innerHTML = `${crest(id)}<span>${short}</span><kbd>H</kbd>
        <span role="tooltip"><b>${name} · ${t(LEGEND_TROOP[id])}</b>
        <strong>H · ${power} · ${cooldown()}</strong>${effect}</span>`
      skill.append(this.timer)
      this.notice.innerHTML = `${crest(id)}<b>${name}</b>
        <span>${t(LEGEND_TROOP[id])} · H · ${power}</span>`
    }
    const hero = frame.heroes[this.side]
    const left = Math.ceil((ready - frame.tick) / 60)
    const disabled = !!hero.back || !hero.hp || hero.slot !== -1
    const timer = disabled ? '—' : left > 0 ? String(left) : ''
    if (this.timer.textContent !== timer) this.timer.textContent = timer
    if (skill.dataset.ready !== String(!timer)) {
      skill.dataset.ready = String(!timer)
      skill.setAttribute('aria-disabled', String(!!timer))
    }
    this.notice.hidden = frame.tick - since > 250
  }
}
