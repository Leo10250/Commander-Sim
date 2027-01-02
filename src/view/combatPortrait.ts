import { foe, type Frame, type Side } from '../game/model'
import { t } from '../i18n'
import { readyJ, rallyWindow } from '../game/mastery'
import { ADVENTURE_RANKS, canRallyStrike } from '../game/skillRules'
import { pointsLeft } from '../game/talents'
import { miniFigure } from './basinArt'
import { join, say } from './insight'
import {
  bodyHint,
  bodyLock,
  dashEcho,
  deedCount,
  nextPerk,
  promotionLine,
  Promotions,
  rankLabel,
  rankProgress,
  timeLeft,
} from './combatCard'

export const portraitMarkup = `
  <div class="hero-badge"><button class="talent-key" hidden type="button" data-kit="talents"></button><span aria-hidden="true"></span><i></i><i></i><i></i><i></i></div>
  <div class="identity">
    <div class="myname"><b id="who"></b><strong class="buff"></strong><span id="body-return" hidden></span></div>
    <div class="deeds" hidden><b></b><span aria-hidden="true"></span></div>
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
  private round = -1
  private lastTick = -1
  private shown = 0
  private until = 0
  private result = ''
  private opening = 0
  private body = ''
  private badge: HTMLElement
  private skill: HTMLButtonElement
  private picture: HTMLElement
  private strip: HTMLElement
  private name: HTMLElement
  private buff: HTMLElement
  private back: HTMLElement
  private deeds: HTMLElement
  private count: HTMLElement
  private marks: HTMLElement
  private hint: HTMLElement
  private promotion: HTMLElement

  constructor(root: HTMLElement) {
    const el = (selector: string) => root.querySelector<HTMLElement>(selector)!
    this.badge = el('.hero-badge')
    this.skill = this.badge.querySelector('button')!
    this.picture = el('.hero-badge span')
    this.strip = el('.fighter')
    this.name = el('#who')
    this.buff = el('.buff')
    this.back = el('#body-return')
    this.deeds = el('.deeds')
    this.count = el('.deeds b')
    this.marks = el('.deeds span')
    this.hint = el('.next-action')
    this.promotion = el('.promotion')
  }

  update(f: Frame, me: Side, auto: boolean) {
    const h = f.heroes[me],
      team = f.basin?.teams[me]
    if (!team) return
    const waiting = h.back > 0 && !h.hp
    const body = h.back ? h.kind : team.plan.weapon
    const worn=!h.back && !me ? f.basin?.journey?.hoard.worn : undefined
    const key = [body, team.era, team.primary, team.path, team.phase, team.plan.armor, !!h.back, h.back ? 0 : team.mastery,worn?.armor,worn?.weapon,h.look].join('/')
    if (key !== this.body) {
      this.body = key
      this.picture.innerHTML = miniFigure(
        body ?? team.plan.weapon,
        me,
        false,
        team.era,
        !h.kind,
        h.kind ? undefined : team.plan,
        h.back ? 0 : team.mastery,
        team, worn, h.look,
      )
      this.badge.classList.toggle('waiting', waiting)
    }
    const mastery = String(h.back ? 0 : team.mastery)
    if (this.strip.dataset.rank !== mastery) this.strip.dataset.rank = mastery
    const adventure = !!team.adventurer && !h.back
    const visible=adventure&&!f.basin?.journey?.pass?.expedition
    if(this.skill.hidden===visible)this.skill.hidden=!visible
    if(visible){
      const left=pointsLeft(h)
      const label=say('Hero skills · Points ','英雄技能 · 技能点 ')+left+' · U'
      if(this.skill.title!==label){
        this.skill.title=label
        this.skill.setAttribute('aria-label',label)
        write(this.skill,left?'+'+left:'')
      }
    }
    if (this.deeds.hidden === adventure) {
      this.deeds.hidden = !adventure
      this.strip.toggleAttribute('data-adventurer', adventure)
    }
    // Keep this row visible even when a parry or free dash takes the cue line.
    if (adventure) {
      const count = deedCount(team)
      if (this.count.textContent !== count) {
        write(this.count, count)
        const goal = ADVENTURE_RANKS[team.mastery] ?? ADVENTURE_RANKS[ADVENTURE_RANKS.length - 1]
        const start=ADVENTURE_RANKS[Math.min(team.mastery,ADVENTURE_RANKS.length-1)-1]??0
        this.marks.innerHTML = Array.from({ length: goal-start }, (_, i) =>
          start+i < team.renown ? '<i class="earned"></i>' : '<i></i>',
        ).join('')
      }
    }
    const ready = readyJ(h, team, f.tick)
    const fresh = f.round !== this.round || f.tick < this.lastTick || f.tick - this.lastTick >= 90
    if (fresh || h.back) {
      this.round = f.round
      this.shown = this.until = this.opening = 0
    }
    this.lastTick = f.tick
    for (const r of f.releases) {
      if (r.side !== me || !r.technique || r.seq <= this.shown || r.serial !== h.life) continue
      this.shown = r.seq
      if (fresh || h.back) continue
      this.until = r.tick + 82
      this.result = r.secondary
        ? r.riposte
          ? say('Pushed · +1 hit', '击退 · 追加命中')
          : say('Rally · +1 hit', '集结一击 · 追加命中')
        : r.riposte
          ? say('Riposte · Pushed', '反击 · 已击退')
          : r.outcome === 'miss'
            ? say('J missed', '轻击未命中')
            : r.technique & 2
              ? say('Rally · No extra hit', '集结一击 · 未追加命中')
              : say('Riposte · No push', '反击 · 未击退')
    }
    const canRally = !f.basin?.journey?.pass?.expedition && !h.back && h.hp > 0 && !h.horn && canRallyStrike(team) && team.horn >= 100
    if (canRally && rallyWindow(h, f.armies[foe(me)])) this.opening = f.tick + 13
    const hint = canRally && this.opening > f.tick
    if (this.strip.hasAttribute('data-rally-aim') !== hint) this.strip.toggleAttribute('data-rally-aim', hint)
    // A parry can earn II and prime J on the very same tick. Show the
    // deadline, then the actual contact, then explain the promotion.
    const echo = dashEcho(h, f.tick)
    const canAnnounce = !h.back && h.hp > 0 && !ready && !echo && f.tick >= this.until
    const promotion = this.changes.sample(f.round, f.tick, team.mastery, canAnnounce)
    if (this.strip.dataset.readyJ !== String(ready)) this.strip.dataset.readyJ = String(ready)
    if (this.strip.dataset.promotion !== String(promotion)) this.strip.dataset.promotion = String(promotion)
    write(
      this.name,
      h.back
        ? waiting
          ? say('Fallen', '已阵亡')
          : t(h.kind ?? 'soldier')
        : join(f.basin?.journey ? f.basin.journey.founded ? say('Sovereign','君主') : f.basin.journey.seat>=0 ? say('Lord','领主') :
          f.basin.journey.opening && (f.basin.journey.followers || f.basin.frontier?.fellowship?.length) ?
            say('Captain','队长') : say('Adventurer','冒险者') : t('commander'), rankLabel(team.mastery)),
    )
    write(this.buff, h.buff > 0 && !h.back ? 'R ' + Math.ceil(h.buff) + t('sec') : '')
    if (this.back.hidden === !!h.back) this.back.hidden = !h.back
    if (h.back) {
      const left = Math.ceil(h.back) + t('sec')
      write(this.back, say('Hero in ' + left, '统帅 ' + left + '后回归'))
    }
    if (this.hint.hidden !== !!promotion) this.hint.hidden = !!promotion
    const exposed = team.major === h.slot ? (team.majorState.openUntil - f.tick) / 60 : 0
    const prompt = ready
      ? join(
          ready === 3
            ? say('J push +1', 'J 击退 + 追击')
            : ready === 1
              ? say('Riposte · J push', '反击 · J 击退')
              : say('Rally · J +1 target', '集结一击 · J 多击一人'),
          timeLeft(((ready & 1 ? team.riposte! : team.rallyStrike!) - f.tick) / 60),
        )
      : ''
    const opportunity = hint ? say('R → J · Group in reach', 'R 后轻击 · 前方有多名敌兵') : ''
    const outcome = this.until > f.tick ? this.result : ''
    const again = echo && h.act !== 'stagger' ? say('Space again · Free ', '再按空格 · 免费 ') + timeLeft(echo) : ''
    const progress = adventure
      ? join(!!ADVENTURE_RANKS[team.mastery] && say('Next', '下一级'), nextPerk(team))
      : rankProgress(team)
    // Keep short-lived combat cues visible. The next perk is also in the
    // character panel, so reveal its idle reminder on hover or keyboard focus.
    const idle=!!(adventure&&!h.back&&!again&&!prompt&&!outcome&&!opportunity)
    if(this.hint.classList.contains('idle-perk')!==idle)this.hint.classList.toggle('idle-perk',idle)
    write(
      this.hint,
      h.back
        ? waiting && !f.count[me] ? '' : bodyHint(h, auto, bodyLock(f, me), exposed)
        : again || prompt || outcome || opportunity || progress,
    )
    write(this.promotion, promotion ? promotionLine(promotion, team) : '')
  }
}
