import { type Find, type FindOrder, type Creature, RECOVERY_TIME } from '../game/content'
import { MID, type Side, type Frame, dist2 } from '../game/model'
import { offers, recruits, salvageRole, techniques, type Offer } from '../game/discoveries'
import { detail, t } from '../i18n'
import { miniFigure } from './basinArt'
import { join, say } from './insight'

const wild: Record<Find, Creature> = {
  taming: 'drake',
  warband: 'chief',
  arsenal: 'saucer',
  earthbreak: 'overlord',
  bloodRite: 'caller',
  lostArts: 'guard',
}
export const findPortrait = (k: Find, s: Side) => {
  const troop = k !== 'bloodRite' && recruits[k]
  return troop ? miniFigure(troop, s, false, 2) : miniFigure(wild[k], s, true)
}
export function findInfo(k: Find) {
  switch (k) {
    case 'taming':
      return [
        say('Slay a dragon', '击败火龙或巨龙'),
        say('One fire drake until killed. Keeps the major slot free.', '1 名火翼龙，阵亡失效。不占主力名额。'),
        say('Shoot it with archers and leave the fire.', '用弓手集火，避开火场。'),
      ]
    case 'arsenal':
      return [
        say('Destroy a UFO', '击毁飞碟'),
        say('Next E adds one long, narrow beam.', '下次 E 额外发射一道远程窄光束。'),
        say('Sidestep during the ', '横移躲避 · 预警 ') +
          techniques.arsenal.wind +
          t('sec') +
          say(' tell.', '。'),
      ]
    case 'warband':
      return [
        say('Defeat the orc chief', '击败兽人酋长'),
        say('One fury axeman until killed. Excels at melee.', '1 名近战狂斧兵，阵亡失效。'),
        say('Keep a shield line between it and your archers.', '让盾兵在弓箭手前拦截。'),
      ]
    case 'lostArts':
      return [
        say('Secure ancient ruins', '首次占领遗迹'),
        say('One repair drone until destroyed. Favors machines.', '1 架维修无人机，优先修复机械，坠毁失效。'),
        say('Archers can bring it down.', '用弓手优先击落。'),
      ]
    case 'earthbreak':
      return [
        say('Defeat the world boss', '击败世界霸主'),
        say('Next E marks a single quake at the target.', '下次 E 在目标位置引发一次震地。'),
        say('Leave the circle within ', '离开圆圈 · 预警 ') + techniques.earthbreak.wind + t('sec'),
      ]
    case 'bloodRite':
      return [
        say('Survive a Blood Moon encounter', '参战并熬过血月'),
        say('Trade your remaining ward for one blast here.', '消耗剩余血月结界，在脚下引爆一次。'),
        say('Step out before the one-second warning ends.', '1 秒预警内离开圆圈。'),
      ]
  }
}
export const findButton = () =>
  `<button type="button" id="find-button" data-find="open" aria-controls="find-card" aria-expanded="false" hidden><kbd>V</kbd><span></span><b></b></button>`
export const findMarkup =
  () => `<aside id="find-card" hidden aria-label="${say('Battle discoveries', '战场发现')}">
  <header><b>${say('Battle discovery', '战场发现')}</b><span></span><button data-find="close" aria-label="${say('Close', '关闭')}">×</button></header>
  <nav><button data-find="prev" aria-label="${say('Previous', '上一个')}">←</button><div></div><button data-find="next" aria-label="${say('Next', '下一个')}">→</button></nav>
  <div class="find-body"></div>
  <button data-find="study" type="button"></button>
  <small></small>
</aside>`
const set = (el: Element, txt: string) => {
  if (el.textContent !== txt) el.textContent = txt
}
export class Finds {
  private f?: Frame
  private selected = 0
  private list: Offer[] = []
  private panel: HTMLElement
  private button: HTMLElement
  private apply: HTMLButtonElement
  private info: HTMLElement
  private art: HTMLElement
  private last = ''
  constructor(
    private root: HTMLElement,
    private side: Side,
    private order: (p: FindOrder) => void,
  ) {
    this.panel = root.querySelector('#find-card')!
    this.button = root.querySelector('#find-button')!
    this.apply = this.panel.querySelector('[data-find=study]')!
    this.info = this.panel.querySelector('.find-body')!
    this.art = this.panel.querySelector('nav div')!
  }
  get open() {
    return !this.panel.hidden
  }
  close() {
    if (!this.open) return false
    this.panel.hidden = true
    this.selected = 0
    this.button.setAttribute('aria-expanded', 'false')
    this.root.classList.remove('studying')
    return true
  }
  key(code: string, repeat = false) {
    if (code === 'KeyV') {
      if (!repeat && !this.close()) this.press('open')
      return true
    }
    if (!this.open) return false
    if (code === 'Escape') {
      this.close()
      return true
    }
    if (['KeyB', 'KeyL', 'KeyF', 'KeyZ', 'KeyX', 'KeyI', 'KeyT'].includes(code)) {
      this.close()
      return false
    }
    const act =
      code === 'Enter' || code === 'NumpadEnter'
        ? 'study'
        : code === 'ArrowLeft' || code === 'ArrowUp'
          ? 'prev'
          : code === 'ArrowRight' || code === 'ArrowDown' || code === 'Tab'
            ? 'next'
            : ''
    if (!act) return false
    if (!repeat) this.press(act)
    return true
  }
  press(act: string) {
    if (!this.f) return
    if (act === 'close') {
      this.close()
      return
    }
    if (!this.list.length) return
    if (act === 'open') {
      this.selected = this.list[0].id
      this.panel.hidden = false
      this.root.classList.add('studying')
      this.button.setAttribute('aria-expanded', 'true')
    } else if (!this.open) return
    const at = this.list.findIndex((a) => a.id === this.selected)
    if (at < 0) {
      this.close()
      return
    }
    if (act === 'next' || act === 'prev')
      this.selected = this.list[(at + this.list.length + (act === 'next' ? 1 : -1)) % this.list.length].id
    if (act === 'study' && !this.apply.disabled) {
      const { kind, id } = this.list[at]
      this.order({ kind, id })
      this.close()
      return
    }
    this.draw()
  }
  update(f: Frame) {
    if (this.f?.tick === f.tick) return
    this.f = f
    const s = this.side,
      v = f.basin!,
      team = v.teams[s]
    const list = (this.list = offers(v, s, f.tick))
    if (!list.length) {
      this.button.hidden = true
      this.close()
      return
    }
    const h = f.heroes[s]
    list.sort(
      (a, b) => a.until - b.until || (a.item && b.item ? dist2(a.item, h) - dist2(b.item, h) : a.id - b.id),
    )
    const first = list[0]
    this.button.hidden = false
    set(this.button.children[1], t(first.kind) + (list.length > 1 ? ' +' + (list.length - 1) : ''))
    const label = join(say('Discoveries', '战场发现'), t(first.kind))
    if (this.button.getAttribute('aria-label') !== label) this.button.setAttribute('aria-label', label)
    set(this.button.children[2], Math.ceil((first.until - f.tick) / 60) + t('sec'))
    this.button.classList.toggle(
      'waiting',
      first.kind !== 'bloodRite' && !!(team.asset || v.loot.some((a) => a.owner === s)),
    )
    if (this.open) this.draw()
  }
  private draw() {
    const f = this.f!,
      v = f.basin!,
      s = this.side,
      team = v.teams[s],
      h = f.heroes[s]
    const at = this.list.findIndex((a) => a.id === this.selected)
    if (at < 0) {
      this.close()
      return
    }
    const { kind: k, item, until } = this.list[at]
    const blood = k === 'bloodRite'
    const no =
      !h.hp || (blood && !!h.back)
        ? t('waitingReturn')
        : team.editing >= 0
          ? say('Press X to cancel replacement', '先按 X 取消改建')
          : blood
            ? ''
            : team.asset || v.loot.some((a) => a.owner === s)
              ? say('Loot slot occupied', '战利品名额已用')
              : !team.available || (team.onlyHelper && item && team.onlyHelper===salvageRole(item,true))
                ? t('noCrew')
                : ''
    const left = Math.ceil((until - f.tick) / 60) + t('sec')
    set(this.panel.querySelector('header span')!, left)
    const count = this.list.length
    if (this.last !== k + '/' + at + '/' + count + '/' + this.selected) {
      this.last = k + '/' + at + '/' + count + '/' + this.selected
      for (const arrow of this.panel.querySelectorAll<HTMLButtonElement>('nav button')) arrow.hidden = count < 2
      this.art.innerHTML = `<i>${findPortrait(k, s)}</i><strong>${t(k)}</strong>${count > 1 ? '<span>' + (at + 1) + ' / ' + count + '</span>' : ''}`
      const [why, benefit, counter] = findInfo(k)
      const area =
        item &&
        join(
          item.x < MID.x ? say('West', '西岸') : say('East', '东岸'),
          item.y < MID.y ? say('North', '北部') : say('South', '南部'),
        )
      const cost = blood
        ? say('Ignore to keep the ward.', '忽略即可保留结界。')
        : join(
            t(item!.kind),
            say('1 worker', '1 名工人'),
            RECOVERY_TIME + t('sec') + say(' + travel', ' + 路程'),
          )
      const alt = item ? `<p>${say('Or F on site', '或到场按 F')} · ${detail(item.kind)}</p>` : ''
      this.info.innerHTML = `<small>${join(why, area)}</small><b>${benefit}</b>
          <span>${say('Counter', '反制')} · ${counter}</span><div>${cost}${alt}</div>`
      const foot = blood
        ? say('This battle only · Esc to skip', '本局一次 · Esc 略过')
        : say('Choose one · Once per type · Enemy F interrupts', '二选一 · 每种限一次 · 敌方按 F 可打断')
      set(this.panel.querySelector('small:last-child')!, foot)
    }
    this.apply.disabled = !!no
    set(this.apply, no || join('Enter', blood ? say('Trade ward', '献祭结界') : say('Send worker', '派人研究')))
  }
}
