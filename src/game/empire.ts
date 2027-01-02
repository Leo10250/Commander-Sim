import type { Basin } from './basin'
import { type EmpireReport, type Assignment, type RaidReport, type Dispatch, WORKSHOPS } from './content'
import { activity } from './activity'
import { settlementRank, hasAlarm } from './kingdom'
import { online, town } from './map'
import { CAMPS, dist2, type Vec } from './model'
import { planMission } from './mission'
import { rival } from './rivals'

const SLOT = 3, sec = 60
export const MUSTER_TIME = 12 * sec
const staging = (b: Basin, i: number) => {
  const v = b.sites[i]
  return v?.owner === 1 && !v.contested && settlementRank(v) >= 2 &&
    activity(v.evacuation, b.game.tick) === 'productive' &&
    b.buildings.some(p => !p.vacant && p.site === i && p.owner === 1 && online(p) &&
      WORKSHOPS.some(k => p.kind === k))
}
const destination = (b: Basin, i: number) => i < 0 ? CAMPS[0] : b.sites[i]
const recall = (q: Dispatch): Assignment => ({ slot: SLOT, stamp: q.ordered, op: 'recall', x: q.x, y: q.y })

// A detachment belongs to the ordinary army. Collect at a working settlement
// before picking a target. Losing that workshop or flag breaks the supply line.
export class Empire {
  readonly report: EmpireReport = { holds: 0, towns: 0 }
  private observations = new Map<number, number>()
  private post = -1
  private ready = 0
  private next = 0
  private sent = 0
  private arrived = 0
  private readonly dynasty: ReturnType<typeof rival>
  constructor(private b: Basin) {
    this.dynasty = rival(b.worldSeed)
  }

  // Both rulers hear about newly fortified towns. Unwalled flags and
  // capitals require eyes on the ground, as do individual workshops.
  observe() {
    const b = this.b, seen = b.survey[1]
    let holds = 0, towns = 0
    for (const [i, v] of b.sites.entries()) {
      if (!town(v)) continue
      if (v.owner === 1 || seen.live(v) || settlementRank(v) >= 2 || this.observations.get(i) === 1)
        this.observations.set(i, v.owner)
      if (v.owner !== 1) continue
      holds++
      if (settlementRank(v) >= 2) towns++
    }
    this.report.holds = holds
    this.report.towns = towns
    const r = this.report.raid
    if (r && this.post < 0 && b.game.tick - r.since >= 10 * sec) delete this.report.raid
  }

  // Revisit surveyed flags, even when the scout has already moved on.
  // Never send the commander back and forth in pursuit of a lost patrol.
  frontier(h: Vec) {
    const b = this.b
    let best = Infinity, goal
    for (const [i, owner] of this.observations) {
      const site = b.sites[i]
      if (owner === 1 || (owner === 0 && this.report.holds < 1)) continue
      if (this.report.raid?.target === i) continue
      const weight = dist2(h, site) * (owner === 0 ? 1.6 : 1)
      if (weight < best && weight < 2850 ** 2) { best = weight; goal = site }
    }
    return goal
  }

  private target(from: Vec) {
    const b = this.b
    let score = Infinity, at: number | undefined
    for (const [i, owner] of this.observations) {
      if (owner !== 0) continue
      const d = dist2(from, b.sites[i])
      if (d < score) { at = i; score = d }
    }
    return at ?? (b.survey[1].known(CAMPS[0]) ? -1 : undefined)
  }

  private finish(stage: RaidReport['stage'], q?: Dispatch | null) {
    const tick = this.b.game.tick, raid = this.report.raid
    if (raid) this.report.raid = { ...raid, stage, since: tick, count: q?.left ?? 0 }
    this.post = -1
    this.next = tick + (raid ? this.dynasty.raid : 15) * sec
    return q && q.mission !== 'return' ? recall(q) : undefined
  }

  private muster() {
    const b = this.b, t = b.teams[1], tick = b.game.tick
    if (b.wandering(0)) return
    if (tick < this.next || t.squads[SLOT - 1] || b.strengths[1] < 24 || !t.era || hasAlarm(t, tick)) return
    const target = this.target(b.game.heroes[1])
    const focus = target === undefined ? b.game.heroes[1] : destination(b, target)
    let best = Infinity, post = -1
    for (const [i, v] of b.sites.entries()) {
      if (!staging(b, i)) continue
      const d = dist2(focus, v)
      if (d < best) { best = d; post = i }
    }
    if (post < 0) return
    // Long early marches need an escort to have a chance against wolves.
    // This commits half the free column, never guards, crews or new spawns.
    const share = target !== undefined && b.strengths[1] < 48 && best > 2500 ** 2 ? 50 : 30
    const guard = planMission(b, 1, b.sites[post], SLOT, share, 'create', 'land')
    if (guard.blocked || guard.ground < 3 || guard.goal.site !== post) return
    this.post = post
    this.ready = 0
    this.sent = 0
    this.arrived = 0
    delete this.report.raid
    return guard.order
  }

  order(): Assignment | undefined {
    // Coronation gives the third banner to the kingdom's field army.
    if(this.b.journey?.conquest)return
    const b = this.b, tick = b.game.tick, t = b.teams[1]
    if (this.post < 0) return b.game.heroes[1].hp ? this.muster() : undefined
    const q = t.squads[SLOT - 1], raid = this.report.raid
    if (!q) return this.finish('repelled')
    if (raid) raid.count = q.left
    if (!staging(b, this.post)) return this.finish('broken', q)
    if (hasAlarm(t, tick)) return this.finish('recalled', q)
    if (!raid || raid.stage === 'muster') {
      if (q.mission !== 'guard' || q.site !== this.post) return this.finish('recalled', q)
      const v = b.sites[this.post]
      const gathered = b.units(1).filter(u => u.hp && u.group === SLOT && dist2(u, v) < 180 ** 2).length
      if (gathered < Math.max(3, Math.ceil(q.left / 2))) {
        if (tick - q.ordered > 88 * sec || q.left < 3) return this.finish('repelled', q)
        return
      }
      const target = this.target(v)
      if (target === undefined) return
      if (!raid || raid.target !== target) {
        this.report.raid = { stage: 'muster', since: tick, source: this.post, target, count: q.left }
        this.ready = tick + MUSTER_TIME
        return
      }
      if (tick < this.ready) return
      const launch = planMission(b, 1, destination(b, target), SLOT, 30, 'retarget', 'land')
      if (launch.blocked) return this.finish('recalled', q)
      raid.stage = 'march'
      this.sent = raid.since = tick
      return launch.order
    }

    const site = b.sites[raid.target], aim = destination(b, raid.target)
    const news = t.squadNews
    if (site?.owner === 1 || (news?.id === SLOT && news.at >= this.sent && ['sacked', 'raided'].includes(news.event)))
      return this.finish('sacked', q)
    if (q.mission === 'return' || q.left <= Math.floor(.35 * q.start)) return this.finish('repelled', q)
    const close = b.units(1).some(u => u.hp && u.group === SLOT && dist2(u, aim) < 560 ** 2)
    if (close && !this.arrived) {
      raid.stage = 'battle'
      this.arrived = raid.since = tick
    }
    if (tick - this.sent > 148 * sec || (this.arrived && tick - this.arrived > 32 * sec))
      return this.finish('recalled', q)
    // Only switch from a remembered flag to a real workshop once a scout or
    // member of the column has eyes on it. Never hunt a hidden building.
    if (q.post < 0 && close) {
      const exposed = b.buildings.find(p => p.site === raid.target && p.owner === 0 && !p.vacant &&
        online(p) && ['training', 'smith', 'barracks'].includes(p.kind) && b.survey[1].live(p))
      if (exposed) {
        const hit = planMission(b, 1, exposed, SLOT, 30, 'retarget', 'land')
        if (!hit.blocked && hit.goal.mission === 'raid') return hit.order
      }
    }
  }
}
