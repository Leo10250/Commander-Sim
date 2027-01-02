import { BASH_STYLES, type BashStyle, type TeamView } from '../game/content'
import { type Fighter, type Frame, type Input, type Side } from '../game/model'
import { SKILLS, styleBlock } from '../game/skillRules'
import { attackShape } from '../game/weapons'
import { t } from '../i18n'
import { join, say } from './insight'

export type SubmitStyle = (command: NonNullable<Input['style']>) => void

export const bashName = (style: BashStyle) =>
  style === 'sweep'
    ? say('Sweep', '横扫')
    : style === 'thrust'
      ? say('Thrust', '突刺')
      : say('Standard', '标准')
const advantage = (style: BashStyle) =>
  style === 'sweep'
    ? say('Shorter, wider arc for a crowd', '近身扇面更宽，适合推开包围的敌兵')
    : style === 'thrust'
      ? say('Longer, narrow arc to reach past the front', '距离更远，角度更窄，可触及后排')
      : say('Balanced reach and arc', '距离与角度均衡')

export const bashRange = (reach: number) => Number(reach.toFixed(1))
export const bashArc = (arc: number) => Math.round((arc * 180) / Math.PI) + '°'

// All three diagrams share an origin, heading and scale. They describe
// troop contact, never the structure hitbox or a screen-space radius.
export function footprints(h: Fighter) {
  const moves = BASH_STYLES.map((style) => ({ style, ...attackShape(h, 'bash', style) }))
  const scale = 84 / Math.max(...moves.map((move) => move.reach))
  return moves.map(({ style, reach, arc }) => {
    const r = reach * scale,
      x = r * Math.sin(arc / 2),
      y = 90 - r * Math.cos(arc / 2)
    const n = (v: number) => Number(v.toFixed(2))
    const path = `M66 90L${n(66 - x)} ${n(y)}A${n(r)} ${n(r)} 0 ${arc > Math.PI ? 1 : 0} 1 ${n(66 + x)} ${n(y)}Z`
    return { style, reach: bashRange(reach), arc: bashArc(arc), path }
  })
}
type Footprint = ReturnType<typeof footprints>[number]
function diagram(p: Footprint) {
  return `<svg viewBox="0 0 132 103" aria-hidden="true" shape-rendering="crispEdges">
  <path d="M5 27H127M5 48H127M5 69H127M66 5V88" fill="none" stroke="#95c9db" stroke-width="2" stroke-dasharray="3 7" opacity=".4"/>
  <path d="${p.path}" fill="currentColor" fill-opacity=".38" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
  <path d="M58 86h16v13H58z" fill="#071523" stroke="#071523" stroke-width="5"/>
  <path d="M62 82h8v4h5v10H57V86h5z" fill="#e4edf5"/><path d="M59 89h14v4H59z" fill="#182c4a"/>
  <path d="M64 79h5v18h-5z" fill="#ffbd53"/>
 </svg>`
}
const seconds = (n: number) => Math.ceil(n) + t('sec')
export function styleAction(h: Fighter, team: TeamView, tick: number, style: BashStyle): Input['style'] {
  if (style === (team.bashStyle ?? 'standard') || styleBlock(h, team, tick)) return
  return { life: h.life, style }
}
function orderPrompt(block: ReturnType<typeof styleBlock>, team: TeamView) {
  switch (block) {
    case 'commander':
      return say('Commander only', '仅限统帅')
    case 'rank':
      return team.adventurer ? say('Requires rank 4', '等级 4 解锁') : say('Requires rank III', '统帅 III 级解锁')
    case 'busy':
      return say('Finish your action', '等待当前动作结束')
    case 'combat':
      return say('Wait ', '脱战倒计时 ') + '<time></time>'
    default:
      return say('↑ ↓ Compare', '↑ ↓ 比较招式')
  }
}
function navigate(center: string) {
  return `<div class="bash-nav">
    <button data-bash="prev" type="button" aria-keyshortcuts="ArrowLeft" aria-label="${say('Previous skill', '上一技能')}">←</button>
    ${center}
    <button data-bash="next" type="button" aria-keyshortcuts="ArrowRight" aria-label="${say('Next skill', '下一技能')}">→</button>
  </div>`
}
function card(h: Fighter, team: TeamView, active: BashStyle, chosen: BashStyle, block: ReturnType<typeof styleBlock>) {
  const same = active === chosen
  return (
    navigate(
      `<div class="bash-head"><strong>${say('Using ', '当前 ')}${bashName(active)}</strong><span>${say('Reach · Arc', '距离 · 角度')}</span></div>`,
    ) +
    `<div class="bash-options" role="group" aria-label="${say('Compare Bash styles', '比较盾击招式')}">${footprints(
      h,
    )
      .map((p) => {
        const current = p.style === active,
          name = bashName(p.style)
        return `<button type="button" data-bash="${p.style}" aria-current="${current}" aria-pressed="${p.style === chosen}"
       aria-label="${join(name, current && say('In use', '当前使用'), say('Reach ', '距离 ') + p.reach, say('Arc ', '角度 ') + p.arc)}">
       <b>${name}</b>${diagram(p)}<span>${p.reach} · ${p.arc}</span></button>`
      })
      .join('')}</div>
  <div class="bash-advice">${advantage(chosen)}</div>
  <div class="bash-apply"><span>${orderPrompt(block, team)}</span><button type="button" data-bash="apply" aria-keyshortcuts="Enter"${same || block ? ' disabled' : ''}>
  ${same ? say('In use', '使用中') : '<kbd>Enter</kbd>' + say('Apply ', '应用 ') + bashName(chosen)}</button></div>
  <div class="bash-rule">${join(seconds(SKILLS.styleRest) + say(' out of combat', ' 脱战后可切换'), say('Q cooldown stays', 'Q 冷却保留'))}</div>
  <div class="bash-rule">${say('Same damage · Standard on structures', '伤害不变 · 攻击建筑仍用标准范围')}</div>`
  )
}

// The visible review is deliberately short-lived. A new fighter, an
// authoritative change, closing I or leaving Q discards it. An order
// disarms the preview immediately. Only a host frame changes "Using".
export class BashPicker {
  private side: Side = 0
  private frame?: Frame
  private actor = ''
  private key = ''
  private active?: BashStyle
  private chosen?: BashStyle
  private block?: ReturnType<typeof styleBlock>
  private onQ = false
  constructor(
    private box: HTMLElement,
    private go: (to: 'prev' | 'next' | 'open') => void,
    private send: SubmitStyle,
  ) {
    box.addEventListener('click', (e) => {
      const button = (e.target as Element).closest<HTMLButtonElement>('button[data-bash]')
      if (!button || button.disabled || !this.frame || !box.contains(button)) return
      button.blur()
      const name = button.dataset.bash
      if (name === 'open' || name === 'prev' || name === 'next') {
        this.go(name)
        return
      }
      if (!this.onQ) return
      const style = BASH_STYLES.find((k) => k === name)
      if (style) this.choose(style)
      if (name === 'apply') this.apply()
    })
  }
  keydown(code: string) {
    if (!this.frame || !this.onQ || !this.chosen) return false
    if (code === 'Enter' || code === 'NumpadEnter') {
      // Tab may have reached a browse button. Enter must follow focus,
      // never submit a different, previously previewed choice.
      const button = this.box.querySelector<HTMLButtonElement>('button[data-bash]:focus')
      if (button) button.click()
      else if (this.box.ownerDocument.activeElement?.matches('button,a[href],[role=button]')) return false
      else this.apply()
    } else if (code === 'ArrowUp' || code === 'ArrowDown') {
      const step = code === 'ArrowDown' ? 1 : -1
      this.choose(
        BASH_STYLES[(BASH_STYLES.indexOf(this.chosen) + step + BASH_STYLES.length) % BASH_STYLES.length],
      )
      this.box.querySelector<HTMLButtonElement>('[data-bash=apply]:enabled')?.focus({ preventScroll: true })
    } else return false
    return true
  }
  clear() {
    this.frame = undefined
    this.actor = ''
    this.active = this.chosen = undefined
    this.block = undefined
    this.key = ''
    this.onQ = false
    this.box.hidden = true
    if (this.box.childElementCount) this.box.replaceChildren()
  }
  show(f: Frame, s: Side, onQ: boolean) {
    const team = f.basin?.teams[s],
      h = f.heroes[s]
    if (!team || !h.hp || h.back || h.slot >= 0 || f.outcome !== null) return this.clear()
    const active = team.bashStyle ?? 'standard'
    const actor = [f.round, s, h.life].join('/')
    if (this.actor !== actor || active !== this.active || !onQ) {
      this.chosen = active
    }
    this.actor = actor
    this.side = s
    this.frame = f
    this.active = active
    this.onQ = onQ
    const block = styleBlock(h, team, f.tick)
    const key = [actor, onQ, bashName(active), this.chosen, !onQ && block === 'rank'].join('/')
    this.box.hidden = false
    if (key !== this.key) {
      this.key = key
      this.block = block
      this.box.innerHTML = onQ
        ? card(h, team, active, this.chosen!, block)
        : navigate(
            `<button type="button" data-bash="open">${join(say('Q style', 'Q 招式'), bashName(active), block === 'rank' && (team.adventurer ? say('Rank 4', '等级 4') : say('Rank III', '统帅 III 级')))} ›</button>`,
          )
    } else if (onQ && this.block !== block) {
      // Auto may alternate between swinging and recovering several times
      // a second. Keep the preview buttons stable beneath a held pointer.
      this.block = block
      this.box.querySelector('.bash-apply span')!.innerHTML = orderPrompt(block, team)
      this.box.querySelector<HTMLButtonElement>('[data-bash=apply]')!.disabled =
        this.chosen === active || !!block
    }
    if (onQ && block === 'combat') {
      const time = this.box.querySelector('time')!
      const label = seconds(Math.max(0, (team.styleAt ?? f.tick) - f.tick) / 60)
      if (time.textContent !== label) time.textContent = label
    }
  }
  private choose(style: BashStyle) {
    this.chosen = style
    this.show(this.frame!, this.side, true)
    this.box.parentElement!.scrollTop = 0
  }
  private apply() {
    const f = this.frame!,
      s = this.side
    const h = f.heroes[s],
      team = f.basin?.teams[s]
    if (
      !team ||
      [f.round, s, h.life].join('/') !== this.actor ||
      (team.bashStyle ?? 'standard') !== this.active ||
      f.outcome !== null
    ) {
      this.show(f, s, true)
      return
    }
    const order = styleAction(h, team, f.tick, this.chosen!)
    if (!order) return
    this.chosen = this.active
    this.show(f, s, true)
    this.send(order)
  }
}
