import { CAMPS, dist2, type Frame, type Side } from '../game/model'
import { hasCamp } from '../game/map'
import { visibility } from '../game/vision'
import { say, t, zh } from '../i18n'
import { hasRuinedFort, townName } from './frontierText'
import { siteName } from './insight'
import { locality } from './regions'
import { discontinuity } from './rewardChanges'

// The landing is picked on the return tick, sometimes after several retries.
// Name only a landmark actually near the newly arrived local hero.
function landing(f: Frame, me: Side) {
  const h = f.heroes[me], b = f.basin
  if (!b) return ''
  if (f.partner?.hp && !b.journey?.realms && dist2(f.partner, h) <= 110 ** 2)
    return say('Back beside your partner', '已在队友身边复活')
  if (b.ford) return me ? say('Back on the east bank', '已在东岸复活') : say('Back on the west bank', '已在西岸复活')
  const town = b.frontier?.towns.find(u => dist2(h, u) <= 200 ** 2 && visibility(f, me, u))
  const site = b.sites.findIndex(u => dist2(h, u) <= 200 ** 2 && visibility(f, me, u))
  const fort = b.journey && hasRuinedFort(b.journey) && dist2(h, b.journey.home) <= 220 ** 2
  const near = town ? townName(town) : site >= 0 ? siteName(b, site) :
    fort ? say('the old fort', '旧要塞') : hasCamp(b, me) && dist2(CAMPS[me], h) <= 220 ** 2 ? say('camp', '主营') : ''
  if (near) return say('Back near ' + near, '已在' + near + '附近复活')
  const region = locality(h, zh)
  return say('Back in ' + region, '已在' + region + '复活')
}

const takeoverTicks = 126
const returnTicks = 78
const fadeTicks = 15

type Notice = {
  kind: 'fallen' | 'returned' | 'reborn' | 'final'
  at: number
  impact?: boolean
  place?: string
  searching?: boolean
}

// Life also changes on swaps between soldiers and a normal return. Only
// downs counts a captain's death, including a same-tick Eternal Crown rebirth.
// In co-op both captains are blue, but heroes[me] always belongs to this seat.
export function fallState(f: Frame, me: Side, before?: Frame, state?: Notice): Notice | undefined {
  if (f.basin?.journey?.pass?.expedition) return // The pass owns its result card.
  const h = f.heroes[me]
  const old = before && !discontinuity(before, f) ? before.heroes[me] : undefined
  const fell = old && h.downs > old.downs
  if (f.outcome !== null) {
    if (fell || (!f.size && old?.hp && !h.hp)) return { kind: 'final', at: f.tick, impact: true }
    return
  }
  if (h.back > 0) {
    // A restored game already in recovery needs the clock, without another
    // impact. A subsequent body swap just changes the displayed role.
    if (!old || fell || !old.back || (!h.hp && old.hp && !state)) return { kind: 'fallen', at: f.tick, impact: !!fell }
    if (state?.kind !== 'fallen') return
    // A long wait without an available soldier continues in the portrait.
    if ((h.hp || h.back > 3) && f.tick - state.at >= takeoverTicks) return
    if (h.back > old.back && !state.searching) return { ...state, searching: true }
    return state
  }
  if (!old || !h.hp) return
  if (fell) return { kind: 'reborn', at: f.tick, impact: true, place: landing(f, me) }
  if (old.back) return { kind: 'returned', at: f.tick, place: landing(f, me) }
  if (state && f.tick - state.at < (state.kind === 'returned' ? returnTicks : takeoverTicks)) return state
}

export function fallText(state: Notice, f: Frame, me: Side) {
  const h = f.heroes[me]
  if (state.kind === 'returned') return [state.place || say('Back in battle', '已复活'), '']
  if (state.kind === 'reborn') {
    const crown = f.basin?.journey?.afterlife?.crown
    const bell = crown && crown.nextLife > state.at
    return [t('youDied'), bell ? say('Reborn at the bell', '已在丧钟旁重生') : state.place || say('Revived', '已复活')]
  }
  if (state.kind === 'final') return [t('youDied'), '']
  const soldier = h.hp && h.slot >= 0 ? t(h.kind ?? 'soldier') : ''
  const role = soldier ? say('Controlling ' + soldier, '正操控' + soldier) + ' · ' : ''
  const left = h.back > 3 ? Math.ceil(h.back) : (Math.ceil(h.back * 10) / 10).toFixed(1)
  const clock = state.searching ? say('Finding a safe spot', '正在寻找安全地点') :
    say('Respawn in ' + left + 's', left + ' 秒后复活')
  return [t('youDied'), role + clock]
}

export class FallNotice {
  private root = document.createElement('div')
  private title: HTMLElement
  private detail: HTMLElement
  private state?: Notice

  constructor(hud: HTMLElement) {
    const root = this.root
    root.id = 'fall-notice'
    root.hidden = true
    // Split the pixel blade at its fracture. The tip and hilt settle apart.
    root.innerHTML = `<div><svg aria-hidden="true" viewBox="0 0 32 32" shape-rendering="crispEdges">
      <g fill="#ffe7cb"><path d="M17 9h3V6h3V3h7v8h-3v3h-3v3h-3v-4h-4z"/>
        <path fill="#ff9d88" d="M21 13h3v-3h3V7h3v4h-3v3h-3v3h-3z"/></g>
      <g fill="#ffb09b"><path fill="#ffe7cb" d="M9 17h3v-3h4v4h4v2h-3v3h-4z"/>
        <path d="M6 13h3v3h3v3h3v3h3v3h3v3h-5v-3h-4v-3H9v-3H6zM6 23h3v3H6zM3 26h4v4H3z"/></g>
    </svg><div><strong role="status"></strong><span role="timer"></span></div></div>`
    this.title = root.querySelector('strong')!
    this.detail = root.querySelector('span')!
    hud.before(root)
  }

  update(f: Frame, me: Side, before?: Frame) {
    const next = fallState(f, me, before, this.state)
    if (!next) {
      if (this.state) this.reset()
      return
    }
    const root = this.root
    if (next !== this.state) {
      this.state = next
      root.hidden = false
      root.dataset.kind = next.kind
      root.toggleAttribute('data-impact', !!next.impact)
    }
    const [title, detail] = fallText(next, f, me)
    if (this.title.textContent !== title) this.title.textContent = title
    if (this.detail.textContent !== detail) this.detail.textContent = detail
    const duration = next.kind === 'returned' ? returnTicks : takeoverTicks
    const active = !!f.heroes[me].hp
    root.toggleAttribute('data-active', active)
    const short = active || f.heroes[me].back > 3
    root.toggleAttribute('data-out', short && next.kind !== 'final' && f.tick - next.at >= duration - fadeTicks)
  }

  reset() {
    this.state = undefined
    this.root.hidden = true
    this.title.textContent = this.detail.textContent = ''
  }
}
