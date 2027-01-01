import { breachTarget } from '../game/breach'
import { TYPES } from '../game/content'
import type { Frame, Side } from '../game/model'
import { join, say } from './insight'

export class BreachHint {
  private button: HTMLButtonElement
  private last = ''
  constructor(root: HTMLElement) {
    const button = this.button = document.createElement('button')
    button.type = 'button'
    button.id = 'breach'
    button.className = 'plate'
    button.hidden = true
    button.addEventListener('click', () => root.querySelector<HTMLButtonElement>('[data-order=charge]')!.click())
    root.querySelector('.interactions')!.prepend(button)
  }
  update(f: Frame, s: Side) {
    const h = f.heroes[s], v = f.basin!
    const p = f.growth && h.hp && breachTarget(v, s, h)
    this.button.toggleAttribute('hidden', !p)
    if (!p) return
    const charging = h.order === 'charge'
    const bearing = Math.round(Math.atan2(p.y - h.y, p.x - h.x) * 4 / Math.PI)
    const dir = ['→','↘','↓','↙','←','↖','↑','↗'][(bearing + 8) % 8]
    const rams = f.armies[s].filter(u =>
      u.hp && u.kind && !u.guard && !u.group && !u.busy && TYPES[u.kind].attack === 'ram').length
    const target = p.kind === 'gate' ? say('Gate', '城门') : say('Wall', '城墙')
    const title = p.hp ? join(target + ' ' + dir, p.hp + ' / ' + p.max) : say('Breach open ', '缺口已打开 ') + dir
    const order = !p.hp ? (charging ? say('Ground troops advancing','地面部队正在突入') : say('Send troops through','派兵突入')) :
      join(charging ? say('Focus fire', '集火中') : say('Focus this section', '集火破城'),
        rams ? say('Rams ×', '冲车 ×') + rams : v.teams[s].era ? say('Bring rams','带上冲车') : say('Rams in II','时代 II 解锁冲车'))
    const html = '<kbd>3</kbd><span><b>' + title + '</b><small>' + order + '</small></span>' +
      '<i style="transform:scaleX(' + (p.hp ? p.hp / p.max : 1) + ')"></i>'
    if (html !== this.last) {
      this.button.dataset.open = String(!p.hp)
      this.button.innerHTML = this.last = html
    }
    if (!p.hp) return p.site < 0 ?
      say('Get ground troops inside the camp ring','让地面部队进入主营圈内') :
      say('Take the flag inside the walls','突入城内夺旗')
    return charging ? say('Double ram damage · 1 to regroup','冲车伤害翻倍 · 按 1 集结') :
      say('Move along the wall to choose where to strike','沿墙移动选择突破口')
  }
}
