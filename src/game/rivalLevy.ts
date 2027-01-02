import { activity } from './activity'
import type { Basin } from './basin'
import { MILESTONES, type Kind } from './content'
import { specialty, volunteer } from './frontierRule'
import { hasAlarm } from './kingdom'
import { baseLimit, FIRST_LIMIT } from './muster'
import { advanceRivalEconomy } from './rivalEconomy'

const interval = 6 * 60
const ranks: Kind[] = [
  'shield','knight','archer','pike','cavalry','healer','archer','shield',
  'horseBow','knight','ram','pike','archer','cavalry','catapult','shield',
]

// Keep the original short battle rehearsals at their authored scale.
// Campaign levies are raised by the kingdom's settlements instead.
export class RivalLevy {
  private next: number
  constructor(private b: Basin) {
    this.next = b.game.tick + interval
  }
  get target() {
    const g=this.b.game
    if(this.b.journey?.memory)return this.b.journey.conquest?.rival?.capacity??this.b.fieldLimit(1)
    // Staged drills rehearse the original matched battle, including
    // late losses that change how many replacements the drill provides.
    const strength=g.army.count(g.heroes[0])
    return Math.min(FIRST_LIMIT, Math.max(40, Math.ceil((strength + 2) / 5) * 5))
  }
  get rehearsalQuota(){
    const strength=this.b.strengths[0]
    return strength<32?0:Math.min(158,Math.max(28,Math.round(strength*.82)))
  }
  get reserve() { return this.b.journey?.conquest?.rival?.reserve ?? Math.ceil(this.target * .15) }

  private yard(count: number) {
    const b = this.b, t = b.teams[1], m = t.muster!, units = b.units(1)
    const room = Math.min(count, baseLimit(t.era) - m.entered, b.fieldLimit(1) - b.game.army.count(b.game.heroes[1]))
    if (room <= 0) return 0
    const { points, origin } = b.supply.firstBatch(1, room)
    for (const p of points) {
      const u = units[m.entered++]
      b.enlist(u, p)
      b.train(u, ranks[u.slot % ranks.length])
    }
    m.staged = Math.min(m.staged, baseLimit(t.era) - m.entered)
    m.at = b.game.tick
    m.origin = origin
    m.sent = points.length
    m.blocked = points.length < room ? 'danger' : undefined
    return points.length
  }
  private refresh() {
    const b = this.b, g = b.game
    b.strengths[1] = g.army.count(g.heroes[1])
    b.teams[1].ground = b.onGround(1)
    g.army.refreshRoster(b)
  }

  // Checkpoint only. Fill the rival's own assembly grounds, preserving
  // the founders and the same roster identities the campaign would use.
  seed(total: number) {
    const b = this.b, g = b.game, t = b.teams[1]
    while (t.era < 3 && baseLimit(t.era) < total) {
      t.era++
      t.points = Math.max(t.points, MILESTONES[t.era])
      t.advanceAt = g.tick
      if (t.era === 1) t.first = g.tick
    }
    t.cap = b.fieldLimit(1)
    this.yard(total - g.army.count(g.heroes[1]))
    this.refresh()
    this.next = g.tick + interval
  }

  advance() {
    const b = this.b, g = b.game, now = g.tick
    if (!g.camps[1] || g.outcome !== null) return
    if (b.journey?.memory) return advanceRivalEconomy(b)
    if (now < this.next || !b.journey?.opening || !b.journey.founded || b.kingsford) return
    this.next = now + interval
    const t = b.teams[1], m = t.muster!
    if (g.exposed[1] || hasAlarm(t, now) || activity(t.evacuation, now) !== 'productive') return
    const target = this.target, missing = target - g.army.count(g.heroes[1])
    if (missing <= 0) return
    const limit = baseLimit(t.era)
    // The last class at a crowded yard funds the next expansion. Let
    // Basin.develop open the new era before issuing its first recruit.
    if (target > limit && m.entered >= limit - 8)
      t.points = Math.max(t.points, MILESTONES[t.era + 1])
    let raised = this.yard(Math.min(missing, b.has(1, 'yard') ? 6 : 3))
    // Each secure town can send one local specialist. An army cannot
    // replenish at a just-captured square while fighting over it.
    for (const town of b.frontier!.towns) {
      if (raised >= Math.min(9, missing) || m.entered >= limit) break
      if (town.owner !== 1 || town.danger || town.population <= 6 || now - town.changed < 20 * 60) continue
      const u = volunteer(b, town, 1, true)
      if (!u) continue
      b.train(u, specialty[town.culture])
      town.population--
      town.recruits++
      town.enlisted = now
      raised++
    }
    if (raised) this.refresh()
  }
}
