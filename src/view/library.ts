import {
  LEGEND_TROOP,
  isLegend,
  majorFor,
  type TeamView,
  FAMILIES,
  TECHNIQUES,
  isProject,
  TYPES,
  type Building,
  type Kind,
  type Path,
  type Creature,
  type SiteName,
  type Find,
} from '../game/content'
import { CAMPS, dist2, type Frame, type Side } from '../game/model'
import { PIERS, SITE_RADIUS } from '../game/map'
import { Memory, shelves, topics, volumes, section, type Topic, type Lens, type Shelf } from '../game/memory'
import { setting, save } from '../i18n'
import { figureStudy, miniFigure } from './basinArt'
import { thumbnail } from './scenery'
import { findPortrait } from './finds'
import { join, say } from './insight'
import { entry, eraName, topicTitle } from './reference'

const storage = 'chronicle'
const title = () => say('Chronicle', '战地图鉴')
const heading = (k: Shelf) =>
  ({
    troops: say('Troops', '兵种'),
    buildings: say('Buildings', '建筑'),
    places: say('Territory', '据点'),
    cultures: say('Civilizations', '文明'),
    creatures: say('Creatures', '生物'),
    discoveries: say('Discoveries', '战场发现'),
  })[k]
const unknown = () => say('Unknown', '尚未遇见')
const instruction = (k: Shelf) => {
  if (k === 'cultures')
    return say(
      'Choose a civilization, branch or technique as your army advances. Meet rivals to learn their choices.',
      '晋级时选择文明、分支和辅修科技，或在战场上遇见对手的文明。',
    )
  if (k === 'discoveries')
    return say('Awaken a relic or study battlefield loot with V.', '觉醒奇珍，或在战斗中按 V 研究战利品。')
  if (k === 'buildings')
    return say('Complete a structure or find one on the battlefield.', '建成一座建筑，或在战场上看见它。')
  if (k === 'troops')
    return say('Field this troop or encounter it in battle.', '派出这种士兵，或在战场上遇见它。')
  return say('Explore the battlefield to uncover this entry.', '探索战场，亲眼见到后即可解锁。')
}
function picture(k: Topic) {
  switch (section(k)) {
    case 'troops':
      return miniFigure(k as Kind)
    case 'buildings':
      return thumbnail(k as Building, 0, 2)
    case 'places':
      return thumbnail(k === 'camp' ? 'capital' : (k as SiteName), k === 'camp' ? 0 : -1, 1)
    case 'cultures': {
      if (isProject(k)) {
        const i = TECHNIQUES.findIndex(technique => technique === k)
        return miniFigure((['armored', 'tempest', 'furyAxe'] as const)[i])
      }
      const i = FAMILIES.findIndex(family => family === k)
      return miniFigure(i < 0 ? majorFor(k as Path) : (['knight', 'mage', 'orc'] as const)[i])
    }
    case 'creatures':
      return miniFigure(k as Creature, 0, true)
    case 'discoveries':
      return isLegend(k) ? miniFigure(LEGEND_TROOP[k]) : findPortrait(k as Find, 0)
  }
}
const command = (cmd: string, text: string, name = '', attr = '') =>
  `<button type="button" data-book="${cmd}" ${name ? 'aria-label="' + name + '"' : ''} ${attr}>${text}</button>`
const wrap = (n: number, total: number) => (n + total) % total
export class Library {
  readonly record = new Memory(setting(storage, ''))
  private current: Topic = 'warrior'
  private viewed = -100
  private panel?: HTMLElement
  private trigger?: HTMLElement
  private page: Topic[] = []
  private shelf: Shelf = 'troops'
  private nearby?: Topic
  private sticky = false
  private committed = false
  private load() {
    this.record.merge(setting(storage, ''))
  }
  begin() {
    this.close()
    this.load()
    this.record.begin()
    this.viewed = -100
    this.nearby = undefined
    this.sticky = false
    this.exitMenu()
  }
  // Read only a painted frame. There is no simulation-side unlock state.
  observe(f: Frame, s: Side, lens: Lens) {
    if (!f.basin || f.tick < this.viewed + 4 || document.hidden) return
    this.viewed = f.tick
    const h = f.heroes[s]
    let topic: Topic | undefined
    if (h.hp) {
      const site = f.basin.sites.find((q) => dist2(h, q) < SITE_RADIUS ** 2)
      const works = f.basin.buildings.find(
        (q) => !q.vacant && q.hp && q.progress === 1 && dist2(h, q) < 74 ** 2,
      )
      topic =
        site?.name ??
        (works && !isProject(works.kind) ? works.kind : undefined) ??
        (PIERS.some((p) => dist2(h, p) < 105 ** 2)
          ? 'ferry'
          : CAMPS.some((p) => dist2(h, p) < 110 ** 2)
            ? 'camp'
            : undefined)
    }
    if (this.nearby !== topic) this.sticky = false
    this.nearby = topic
    if (this.record.known.size === topics.length) return
    if (!this.record.record(f, s, lens)) return
    this.load()
    save(storage, this.record.pack())
    if (this.open) this.draw()
  }
  get open() {
    return !!this.panel && !this.panel.hidden
  }
  mount(root: HTMLElement) {
    this.close()
    this.panel = root.querySelector<HTMLElement>('#field-book') ?? undefined
    this.trigger = root.querySelector<HTMLElement>('#book-key') ?? undefined
  }
  get acquired() {
    return this.record.acquired
  }
  menu(team?: TeamView) {
    this.load()
    const highlight = team?.legend?.id ?? (team?.native && team.path ? majorFor(team.path) : null)
    if (!this.committed)
      this.select(
        team
          ? highlight && this.record.known.has(highlight)
            ? highlight
            : 'camp'
          : (this.record.recent ?? [...this.record.known].at(-1) ?? 'warrior'),
      )
    this.committed = true
    // The most recent encounter may be several rows down, including after a language change.
    queueMicrotask(this.revealSelection)
    window.addEventListener('resize', this.revealSelection)
    return `<section class="library reading ui-sheet" aria-label="${title()}" role="dialog" aria-modal="true">${this.html(false)}</section>`
  }
  exitMenu() {
    window.removeEventListener('resize', this.revealSelection)
    this.committed = false
  }
  private revealSelection = () => {
    const el = document.querySelector<HTMLElement>('#veil .library')
    if (el) this.reveal(el, el.querySelector('.book-grid')?.scrollTop ?? 0)
  }
  private select(k: Topic) {
    this.current = k
    this.shelf = section(k)
    this.setPage()
  }
  private setPage() {
    const ids = [...shelves[this.shelf]]
    const seen = (k: Topic) => Number(this.record.known.has(k))
    this.page = ids.sort((a, b) => seen(b) - seen(a))
  }
  launch() {
    if (!this.panel || this.open) return
    this.load()
    if (!this.sticky)
      this.select(
        this.nearby && this.record.known.has(this.nearby) ? this.nearby : (this.record.recent ?? 'warrior'),
      )
    else this.setPage()
    this.panel.hidden = false
    this.panel.parentElement!.classList.add('reading-now')
    this.trigger?.setAttribute('aria-expanded', 'true')
    this.draw()
  }
  close() {
    if (!this.open) return false
    this.panel!.hidden = true
    this.panel!.parentElement?.classList.remove('reading-now')
    this.trigger?.setAttribute('aria-expanded', 'false')
    this.panel!.replaceChildren()
    return true
  }
  private movement(code: string) {
    if (code === 'ArrowLeft') return 'prev'
    if (code === 'ArrowRight') return 'next'
    if (code === 'ArrowDown') return 'below'
    if (code === 'ArrowUp') return 'above'
    if (code === 'PageDown') return 'more'
    if (code === 'PageUp') return 'less'
    return ''
  }
  key(code: string, repeat = false, menu = false) {
    if (!menu) {
      if (code === 'KeyL') {
        if (!repeat && !this.close()) this.launch()
        return true
      }
      if (!this.open) return false
      if (code === 'Escape') return this.close()
      if (['KeyB', 'KeyV', 'KeyF', 'KeyX', 'KeyT', 'KeyZ', 'KeyI'].includes(code)) {
        this.close()
        return false
      }
    }
    const action = this.movement(code)
    if (!action) return false
    this.press(action, menu)
    return true
  }
  press(cmd: string, menu = false) {
    if (!menu && !this.open) return
    if (cmd === 'close') {
      this.close()
      return
    }
    const [prop, num] = cmd.split('-')
    const index = volumes.indexOf(this.shelf)
    if (cmd === 'above' || cmd === 'below' || prop === 'group') {
      this.shelf =
        volumes[prop === 'group' ? Number(num) : wrap(index + (cmd === 'above' ? -1 : 1), volumes.length)]
      this.setPage()
      this.current = this.page[0]
    } else {
      const i = this.page.indexOf(this.current)
      const d = cmd === 'prev' ? -1 : cmd === 'more' ? 5 : cmd === 'less' ? -5 : 1
      this.current = this.page[prop === 'topic' ? Number(num) : wrap(i + d, this.page.length)]
    }
    if (!menu) this.sticky = true
    this.draw(menu)
  }
  private draw(menu = false) {
    const el = menu ? document.querySelector<HTMLElement>('#veil .library') : this.panel
    if (!el) return
    const old = el.querySelector('.book-grid')?.scrollTop ?? 0
    const focused = el.contains(document.activeElement)
    el.innerHTML = this.html(!menu)
    this.reveal(el, old, focused)
  }
  private reveal(el: HTMLElement, scroll: number, focus = false) {
    const grid = el.querySelector<HTMLElement>('.book-grid')!
    const selected = grid.querySelector<HTMLElement>('button[aria-pressed=true]')!
    grid.scrollTop = scroll
    if (selected.offsetTop < grid.scrollTop) grid.scrollTop = selected.offsetTop
    if (selected.offsetTop + selected.offsetHeight > grid.scrollTop + grid.clientHeight)
      grid.scrollTop = selected.offsetTop + selected.offsetHeight - grid.clientHeight
    if (focus) selected.focus({ preventScroll: true })
  }
  private html(live: boolean) {
    const known = this.record.known
    const k = this.current,
      tab = this.shelf,
      selected = this.page.indexOf(k)
    const count = (cat: Shelf) => shelves[cat].filter((i) => known.has(i)).length + ' / ' + shelves[cat].length
    const label = heading(tab)
    const category = say('Category', '分类')
    const groups = live
      ? `<div class="book-cat">
          ${command('above', '↑', say('Previous category', '上一类'))}
          ${command('below', '↓', say('Next category', '下一类'))}
          <div><strong>${label}</strong><small>${count(tab)}</small></div>
          ${command('prev', '←', say('Previous', '上一个'))}
          ${command('next', '→', say('Next', '下一个'))}
        </div>`
      : `<nav class="book-nav" aria-label="${category}">${volumes.map((v, i) => command(
          'group-' + i,
          `<span>${heading(v)}</span><small>${count(v)}</small>`,
          '',
          `aria-pressed="${v === tab}"`,
        )).join('')}</nav>`
    const start = live ? Math.floor(selected / 5) * 5 : 0
    const cards = this.page
      .slice(start, live ? start + 5 : undefined)
      .map((id, i) => {
        const seen = known.has(id)
        const name = seen ? topicTitle(id) : unknown()
        return command(
          'topic-' + (i + start),
          `<i>${picture(id)}</i>${seen && !live ? '<span>' + name + '</span>' : ''}`,
          name,
          `class="${seen ? 'known' : 'mystery'}" aria-pressed="${id === k}"`,
        )
      })
      .join('')
    const grid = `<div class="book-grid ${tab}" role="group" aria-label="${label}">${cards}</div>`
    const opened = known.has(k)
    const portrait = opened && (tab === 'troops' || tab === 'creatures')
      ? `<span class="figure-study"><img alt="" draggable="false" src="${figureStudy(k as Kind | Creature,tab==='creatures')}"></span>`
      : picture(k)
    const top = `<div class="book-heading ${tab} ${opened ? 'known' : 'mystery'}"><i>${portrait}</i>
      <div><h3>${opened ? topicTitle(k) : unknown()}</h3>`
    let leaf = ''
    if (opened) {
      const a = entry(k)
      const stats = tab === 'troops' ? TYPES[k as Kind] : null
      const base = stats
        ? `<div class="book-numbers">${say('HP', '生命')} <b>${stats.hp}</b> ${say('Reach', '距离')} <b>${stats.reach}</b></div>`
        : ''
      const access = tab === 'creatures'
        ? say('Encounter', '遇见')
        : tab === 'places' ? say('Action', '行动') : say('Obtain', '获取')
      leaf = `${top}<span>${join(eraName(a.era), a.source)}</span>${base}</div></div>
        <p>${a.effect}</p>
        <dl><dt>${say('Counter', '反制')}</dt><dd>${a.response}</dd>
        <dt>${access}</dt><dd>${a.obtain}${a.extra ? '<small>' + a.extra + '</small>' : ''}</dd></dl>`
    } else leaf = top + `</div></div><p>${instruction(tab)}</p>`
    const close = say('Close', '关闭')
    const tips = live
      ? `<span class="book-live">${say('Live battle', '战斗继续')}</span>
         <span>${selected + 1} / ${this.page.length}</span>
         <span class="book-keys"><kbd>L</kbd><kbd>Esc</kbd> ${close}</span>`
      : `<span class="book-keys"><kbd>↑</kbd><kbd>↓</kbd> ${category}</span>
         <span class="book-keys"><kbd>←</kbd><kbd>→</kbd> ${say('Entry', '条目')}</span>
         <span class="book-keys"><kbd>Esc</kbd> ${close}</span>
         <span>${say('Saved in this browser', '记录仅保存在此浏览器')}</span>`
    return `<header><h2>${title()}</h2><span>${known.size} / ${topics.length}</span>${command('close', '×', close)}</header>
      <div class="book-content">${groups}${grid}<article class="page-copy" aria-live="polite" tabindex="0">${leaf}</article></div>
      <footer>${tips}</footer>`
  }
}
export const library = new Library()
export const libraryTitle = title
