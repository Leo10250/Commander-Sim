import { setHudAttribute } from './hudAttributes'
import type { Site } from '../game/content'
import { GUARD_ORDERS } from '../game/content'
import { HOME_RADIUS, HOME_SHARE } from '../game/homeGuard'
import { hasAlarm, RECALL_CHANNEL, SETTLEMENTS, settlementRank } from '../game/kingdom'
import { CAMPS, dist2, type Frame, type Side } from '../game/model'
import { say } from './insight'

const policy = (i: number) => [
  say('Expedition','远征'), say('Balanced','均衡'), say('Fortify','固守')
][i]
export function settlementText(p:Site, detail = false) {
  const rank = settlementRank(p)
  const name = [
    say('Hamlet','聚落'), say('Village','村庄'), say('Town','城镇'),
    say('City','城市'), say('Citadel','要塞城')
  ][rank]
  if (!detail) return name
  if (rank === 4) return name + say(' · Heals soldiers',' · 治疗驻军')
  const next = SETTLEMENTS[rank + 1]
  const n = Math.floor(100 * ((p.prosperity ?? 0) - SETTLEMENTS[rank]) / (next - SETTLEMENTS[rank]))
  return name + ' ' + n + '% → ' + [say('Village','村庄'), say('Walls','筑墙'),say('Bastion','堡垒'),say('Healing','治疗')][rank]
}

export const guardMarkup = () => `<section class="garrison">
  <div class="rally-alarm" hidden>
    <strong role="status"></strong>
    <button type="button" data-guard="fortify">${say('Send help','派兵回防')}</button>
    <button type="button" data-guard="returnHome"></button>
  </div>
  <div class="guard-count"><kbd>G</kbd><b></b><span></span><i></i></div>
  <div class="guard-mode" role="group" aria-label="${say('Home guard share','留守比例')}">${GUARD_ORDERS.map((k,i) =>
    `<button type="button" data-guard="${k}" title="${say('Home guard','主营守军')} ${HOME_SHARE[i]}% · ${say('Soldiers march to their new posts','士兵将行军到新岗位')}">${policy(i)}<small>${HOME_SHARE[i]}%</small></button>`
  ).join('')}</div>
</section>`

function label(el: Element, value: string) {
  if (el.textContent !== value) el.textContent = value
}
export class KingdomPanel {
  private modes: HTMLButtonElement[]
  private row: HTMLElement
  private alarm: HTMLElement
  private help: HTMLButtonElement
  private back: HTMLButtonElement
  constructor(root: HTMLElement) {
    this.modes = [...root.querySelectorAll<HTMLButtonElement>('.guard-mode button')]
    this.row = root.querySelector('.guard-count')!
    this.alarm = root.querySelector('.rally-alarm')!
    this.help = this.alarm.querySelector('[data-guard="fortify"]')!
    this.back = this.alarm.querySelector('[data-guard="returnHome"]')!
  }
  update(f: Frame, s: Side) {
    const t = f.basin!.teams[s], h = f.heroes[s], mode = t.policy ?? 1
    let posted = 0, here = 0
    for (const u of f.armies[s]) if (u.hp && u.guard) {
      posted++
      if (dist2(u,CAMPS[s]) < HOME_RADIUS ** 2) here++
    }
    const away = posted - here
    label(this.row.children[1], say('Home ','驻守 ') + here + (away ? ' +'+away+'↗' : ''))
    const field = f.count[s] - posted
    const detached = t.squads.reduce((n,q) => n + (q?.left ?? 0), 0)
    label(this.row.children[2], f.soloGrowth ? say('Column ','主力 ') + Math.max(0, field - detached) :
      say('Field ','在外 ') + field)
    label(this.row.children[3], t.gear === 2 ? say('Masterwork','精良') : t.gear ? say('Steel','钢铁') : '')
    const disabled = !h.hp || t.editing >= 0
    for (const [i, button] of this.modes.entries()) {
      button.disabled = disabled
      setHudAttribute(button, 'aria-pressed', String(mode === i))
    }
    this.alarm.toggleAttribute('hidden', !hasAlarm(t, f.tick) && !t.returningAt)
    if (this.alarm.hidden) return
    const rest = Math.ceil(((t.returnReady ?? 0) - f.tick) / 60)
    const channel = Math.ceil(((t.returningAt ?? 0) - f.tick) / 60)
    const local = dist2(h,CAMPS[s]) < 550**2
    label(this.alarm.firstElementChild!, channel > 0 ?
      say('Hold still · Damage cancels ','保持静止 · 受击中断 ') + channel + 's' :
      say('Camp under attack','主营遇袭') + ' · ' + here + say(' defending',' 人守卫'))
    this.help.disabled = disabled || mode === 2
    label(this.help, mode === 2 ? say('Fortifying','固守中') : say('Send help','派兵回防'))
    this.back.disabled = disabled || rest > 0 || channel > 0 || local || !!h.back
    label(this.back, local ? say('At home','已在主营') : say('Return ','回城 ') + (rest > 0 ? rest : channel > 0 ? channel : RECALL_CHANNEL) + 's')
    this.back.title = say('Commander only. Stand still and avoid damage. 90s cooldown.','仅统帅回城。站定且不受击，冷却 90 秒。')
  }
}
