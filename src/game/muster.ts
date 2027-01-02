import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Kind } from './content'
import type { Rear } from './economy'
import { dist2, REPLACEMENT_DELAY, WAVE_PERIOD, type Side, type Vec } from './model'

// The room setting determines the initial cap, supply and casualty budget.
// Only the founders are deployed. Other identities stay unissued until enlisted.
export const OPENING = 40
export const FOUNDERS = 16
export const FIRST_LIMIT = 250
export const GROWTH_SLOTS = 300
// Era III can already use 30 paid positions. Reserve them for the whole
// campaign so no veteran can collide with a later first enlistment.
export const CAMPAIGN_LIMIT = GROWTH_SLOTS - 30
export const firstLimit = (m?: MusterView) => m?.expanded ? CAMPAIGN_LIMIT : FIRST_LIMIT
export const FIRST_BATCH = 3
export const FIRST_REDUCED = 2
export const FIRST_PERIOD = 900
export const PREPARE_TICKS = 300
// The longer campaign has a much smaller free camp levy. The towns
// provide most of a large army. Keep the existing paid replacement clock.
const campaignLevy = { batch:2, reduced:1, prepare:30*60, period:60*60 }
const standardLevy = { batch:FIRST_BATCH, reduced:FIRST_REDUCED, prepare:PREPARE_TICKS, period:FIRST_PERIOD }
export const campLevy = (campaign=false) => campaign ? campaignLevy : standardLevy
const LIMITS = [OPENING, 80, 150, FIRST_LIMIT] as const
export const baseLimit = (era: number): number => LIMITS[era]
export function rosterLimit(era: number, m?: MusterView, separate = false) {
  const limit = era === 3 ? firstLimit(m) : FIRST_LIMIT
  if (separate) return Math.min(baseLimit(era), limit / 2)
  return era === 3 ? limit : baseLimit(era)
}

export type MusterView = {
  /** Only new campaigns use the shifted boundary. Existing saves keep all IDs. */
  expanded?: true
  /** High-water mark of first lives, including the opening. */
  entered: number
  paid: number
  losses: number
  /** Eligible before stock, routing and the wave clock. */
  eligible: number
  /** Earliest unlocked casualty still recovering, or zero. */
  recoverAt: number
  /** Start of the recruitment clock. Zero before the first simulation step. */
  opened: number
  staged: number
  /** Last nonempty home attempt, independent of the paid wave receipt. */
  at: number
  sent: number
  origin: Rear
  blocked?: 'limit' | 'danger' | 'yard'
}

export const initialMuster = (): MusterView => ({
  entered: FOUNDERS,
  paid: 0,
  losses: 0,
  eligible: 0,
  recoverAt: 0,
  opened: 0,
  staged: 0,
  at: 0,
  sent: 0,
  origin: 'camp',
})

export function musterDue(m: MusterView, tick: number, campaign=false) {
  if (!m.opened || m.entered === firstLimit(m)) return 0
  const { period } = campLevy(campaign)
  return (period - ((tick - m.opened) % period)) / 60
}

/** Called once per host tick, after current ownership and combat have settled.
 * A missed beat keeps its queue, never a debt of additional arrivals. */
export function prepareBatch(m: MusterView, era: number, tick: number, campaign=false) {
  if (m.entered === firstLimit(m)) return false
  if (!m.opened) m.opened = tick
  const elapsed = tick - m.opened
  const { batch, prepare, period } = campLevy(campaign)
  if (!elapsed || elapsed % prepare) return false
  if (m.staged < batch && m.entered + m.staged < rosterLimit(era, m)) m.staged++
  return m.staged > 0 && elapsed % period === 0
}

/** Base slots that have never arrived belong exclusively to the first stream.
 * Losing training never evicts a living soldier, even a high-numbered one. */
export const paidSlot = (slot: number, entered: number, bonus: number, m?: MusterView) =>
  slot >= 0 && slot < GROWTH_SLOTS && (slot < entered || (slot >= firstLimit(m) && slot < firstLimit(m) + bonus))

export class MusterOffice {
  private waveAt = [0, 0]
  constructor(private b: Basin) {}

  // The place supplies the recruit itself, even before there is a treasury
  // of reserves. A downed companion's slot stays theirs until they recover.
  wildRecruit(origin: Vec, kind: Kind, index: number) {
    const b = this.b, t = b.teams[0], m = t.muster!, roster = b.units(0)
    const hero = b.game.heroes[0], cap = b.fieldLimit(0), base = rosterLimit(t.era, m)
    const wounded = b.frontier?.view.fellowship?.filter(c => !roster[c.index].hp && c.index !== hero.slot).length ?? 0
    if (b.journey?.unliving ? !b.journey.unliving.vacancies() : b.game.army.count(hero) + wounded >= cap) return
    const first = m.entered < base
    const u = first ? roster[m.entered] : roster.find(v =>
      !v.hp && v.slot !== hero.slot && !b.companion(v) && paidSlot(v.slot, m.entered, cap - base, m))
    if (!u || u.hp || (first && u.serial)) return

    // Start on alternating sides of the entrance and fan out around
    // any soldiers still standing in front of it.
    for (let i = 0; i < 16; i++) {
      const angle = Math.PI / 2 + (index % 2 ? .5 : -.5) + i * 2.4
      const radius = 31 + Math.floor(i / 5) * 13
      const p = { x: origin.x + Math.cos(angle) * radius, y: origin.y + Math.sin(angle) * radius }
      b.constrain(p, 0)
      if ((hero.hp && dist2(hero, p) < 18 ** 2) || b.game.army.closest(0, p, 18)) continue
      if (first) {
        m.entered++
        m.staged = Math.min(m.staged, base - m.entered)
        b.enlist(u, p)
      } else {
        // Credit and deploy the local replacement together. No home
        // reinforcement is spent or diverted out of a marching company.
        t.supply.produced++
        m.paid++
        b.arrive(u, 0, p)
      }
      if (b.game.partner) u.captain = b.game.claimant(origin)
      b.train(u, kind)
      return u
    }
  }

  private first(s: Side, m: MusterView, vacancies: number, reserved?: Vec[]) {
    const { batch, reduced } = campLevy(!!this.b.journey?.memory)
    const limit = this.b.has(s, 'yard') ? batch : reduced
    const due = Math.min(vacancies, m.staged, limit)
    const { points, origin } = this.b.supply.firstBatch(s, due)
    const normal = Math.min(vacancies, m.staged, batch)
    if (normal > due && points.length === due) {
      const base = this.b.supply.firstBatch(s, normal)
      reserved?.push(...base.points.slice(points.length))
      this.b.disruption.held(s, 'first', base.points.length - points.length)
    }
    m.at = this.b.game.tick
    m.origin = origin
    m.sent = points.length
    m.blocked =
      points.length < due
        ? 'danger'
        : vacancies < Math.min(limit, m.staged)
          ? 'limit'
          : m.staged > limit
            ? 'yard'
            : undefined
    for (const point of points) {
      const unit = this.b.units(s)[m.entered]
      if (unit.serial || unit.hp) throw new Error('Base position already used')
      m.entered++
      m.staged--
      this.b.enlist(unit, point)
      if (!s && this.b.game.partner) unit.captain = unit.slot % 2 ? 1 : 0
      if(!s)this.b.journey?.banners?.post(unit,-1)
    }
    return points.length
  }

  /** Only sort on a paid wave. Include every still-aging death in the
   * cap check, even when the individual who died was over the new cap.
   * A spare mature slot cannot stand in for that recent casualty. */
  private vacancies(s: Side, m: MusterView, space: number, wave?: { waiting: Infantry[]; reserved: Vec[]; ready: number }) {
    const { tick, heroes } = this.b.game
    const t = this.b.teams[s]
    const bonus = t.cap - rosterLimit(t.era, m)
    let open = 0,
      ready = 0,
      recent = 0
    m.recoverAt = 0
    for (const u of this.b.units(s)) {
      if (u.hp || u.slot === heroes[s].slot) continue
      if (!paidSlot(u.slot, m.entered, bonus, m)) {
        if (u.serial && (u.vacantUntil ?? 0) > tick) recent++
        continue
      }
      // A bonus slot starts aging when first unlocked. The timer keeps
      // running through future outages just like a real vacancy.
      u.vacantUntil ??= tick + REPLACEMENT_DELAY * 60
      open++
      if (tick < u.vacantUntil) {
        if (!m.recoverAt || u.vacantUntil < m.recoverAt) m.recoverAt = u.vacantUntil
        recent++
      } else {
        ready++
        wave?.waiting.push(u)
      }
    }
    m.eligible = Math.min(ready, Math.max(0, space - recent))
    if (wave) wave.ready = Math.min(ready, Math.max(0, space - recent - wave.reserved.length), this.b.game.army.reserves[s])
    return Math.min(open, space)
  }

  settle(s: Side) {
    if (this.b.wandering(s)) return 0
    const { game } = this.b
    const { army, tick, outcome } = game
    const t = this.b.teams[s],
      m = t.muster!
    t.cap = this.b.fieldLimit(s)
    let space = !s && this.b.journey?.unliving ? this.b.journey.unliving.vacancies() :
      Math.max(0, t.cap - army.count(game.heroes[s]))
    // Keep aging vacancies and earning replacement stock. The kingdom
    // now pays for home and local levies together on its own draft day.
    const rival = s === 1 && this.b.journey?.conquest?.rival
    if (rival) {
      this.vacancies(s, m, space)
      army.wave[s] = Math.max(0, rival.next - tick) / 60
      this.b.strengths[s] = m.entered + m.paid - m.losses
      return 0
    }
    const due = this.waveAt[s] && tick >= this.waveAt[s] && outcome === null
    const wave = due ? { waiting: [] as Infantry[], reserved: [] as Vec[], ready: 0 } : undefined
    const ready = outcome === null && prepareBatch(m, t.era, tick, !!this.b.journey?.memory)
    const held = !s && (ready || due) ? this.b.journey?.banners?.drill.reservedPlaces() ?? 0 : 0
    const enrolled = ready ? this.first(s, m, Math.max(0,space-held), wave?.reserved) : 0
    space -= enrolled
    let open = this.vacancies(s, m, space, wave)
    let sent = 0
    if (open && wave) {
      const { waiting } = wave
      waiting.sort((a, b) => a.vacantUntil! - b.vacantUntil! || a.slot - b.slot)
      const limit = Math.min(m.eligible, army.reserves[s], this.b.waveLimit(s), Math.max(0,space-held))
      // Newly enlisted soldiers are already visible to the placement test.
      const pads = this.b.supply.plan(s, limit, wave)
      for (const [index, point] of pads.entries()) {
        const u = waiting[index]
        army.reserves[s]--
        m.paid++
        this.b.arrive(u, index, point)
        if (!s && this.b.game.partner) u.captain ??= u.slot % 2 ? 1 : 0
        if(!s)this.b.journey?.banners?.post(u,-1)
      }
      sent = pads.length
      open -= sent
      m.eligible -= sent
    }
    if (!open) this.waveAt[s] = 0
    else if (!this.waveAt[s] || due) this.waveAt[s] = tick + WAVE_PERIOD * 60
    army.wave[s] = Math.max(0, this.waveAt[s] - tick) / 60
    this.b.strengths[s] = m.entered + m.paid - m.losses
    return enrolled + sent
  }
}
