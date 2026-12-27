import type { Frame, Side } from '../game/model'
import { t } from '../i18n'
import { miniFigure } from './basinArt'
import { join, say } from './insight'
import { bodyHint, bodyLock, promotionLine, Promotions, rankLabel, rankProgress } from './combatCard'

export const portraitMarkup = `
  <div class="hero-badge" aria-hidden="true"><span></span><i></i><i></i><i></i></div>
  <div class="identity">
    <div class="myname"><b id="who"></b><strong class="buff"></strong><span id="body-return" hidden></span></div>
    <div class="next-action"></div>
    <span class="promotion" role="status" aria-atomic="true"></span>
  </div>`

const write = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text
}

/** Keep the identity in the same place through a takeover and return. The
 * portrait need only be redrawn when the body or the actual kit changes. */
export class CombatPortrait {
  private changes = new Promotions()
  private body = ''
  private badge: HTMLElement
  private picture: HTMLElement
  private strip: HTMLElement
  private name: HTMLElement
  private buff: HTMLElement
  private back: HTMLElement
  private hint: HTMLElement
  private promotion: HTMLElement

  constructor(root: HTMLElement) {
    const el = (selector: string) => root.querySelector<HTMLElement>(selector)!
    this.badge = el('.hero-badge')
    this.picture = el('.hero-badge span')
    this.strip = el('.fighter')
    this.name = el('#who')
    this.buff = el('.buff')
    this.back = el('#body-return')
    this.hint = el('.next-action')
    this.promotion = el('.promotion')
  }

  update(f: Frame, me: Side, auto: boolean) {
    const h = f.heroes[me],
      team = f.basin?.teams[me]
    if (!team) return
    const waiting = h.back > 0 && !h.hp
    const body = h.back ? h.kind : team.plan.weapon
    const key = [body, team.era, team.plan.armor, !!h.back].join('/')
    if (key !== this.body) {
      this.body = key
      this.picture.innerHTML = miniFigure(
        body ?? team.plan.weapon,
        me,
        false,
        team.era,
        !h.kind,
        h.kind ? undefined : team.plan,
      )
      this.badge.classList.toggle('waiting', waiting)
    }
    const mastery = String(h.back ? 0 : team.mastery)
    if (this.strip.dataset.rank !== mastery) this.strip.dataset.rank = mastery
    const promotion = this.changes.sample(f.round, f.tick, team.mastery, !h.back && h.hp > 0)
    if (this.strip.dataset.promotion !== String(promotion)) this.strip.dataset.promotion = String(promotion)
    write(
      this.name,
      h.back
        ? waiting
          ? say('No ground troops', '暂无地面兵')
          : t(h.kind ?? 'soldier')
        : join(t('commander'), rankLabel(team.mastery)),
    )
    write(this.buff, h.buff > 0 && !h.back ? 'R ' + Math.ceil(h.buff) + t('sec') : '')
    if (this.back.hidden === !!h.back) this.back.hidden = !h.back
    if (h.back) {
      const left = Math.ceil(h.back) + t('sec')
      write(this.back, say('Hero in ' + left, '统帅 ' + left + '后回归'))
    }
    if (this.hint.hidden !== !!promotion) this.hint.hidden = !!promotion
    const exposed = team.major === h.slot ? (team.majorState.openUntil - f.tick) / 60 : 0
    write(this.hint, h.back ? bodyHint(h, auto, bodyLock(f, me), exposed) : rankProgress(team))
    write(this.promotion, promotion ? promotionLine(promotion, team.mastery) : '')
  }
}
