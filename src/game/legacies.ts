import type { Basin } from './basin'
import { LEGENDS, LEGEND_TROOP, TYPES, type Legend, type RelicOffer, type Scenario } from './content'
import { dist2, type Input, type Side } from './model'

// Separate stream from calendar, AI and combat. Both sides get a real choice
// and opponents draw different relics even if they choose the same civilization.
function draw(seed: number) {
  let state = Math.imul(seed ^ 0x71ec4a27, 0x9e3779b1)
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const deck: Legend[] = [...LEGENDS]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

export const SCOUTS_RETURN = 24 * 60

export class Legacies {
  private readonly deck: Legend[]
  constructor(
    private b: Basin,
    private scenario: Scenario,
  ) {
    this.deck = draw(scenario.seed)
  }

  offer(s: Side, source: RelicOffer['source']) {
    const t = this.b.teams[s]
    if (t.legend || t.relic) return
    t.relic = { choices: [this.deck[s * 2], this.deck[s * 2 + 1]], since: this.b.game.tick, source }
  }

  spoils(s: Side, id: number, giant: boolean) {
    // A shared kill has the same odds for both contributors. A blockade
    // giant always carries a relic. Ordinary champions have a 1 in 4 chance.
    const roll = Math.imul(this.scenario.seed ^ Math.imul(id, 0x85ebca6b), 0x9e3779b1) >>> 0
    if (giant || roll < 0x40000000) this.offer(s, 'battle')
  }

  choose(s: Side, id: Legend) {
    const b = this.b,
      t = b.teams[s]
    if (!t.relic?.choices.includes(id) || t.legend) return false
    const { x, y } = b.game.heroes[s]
    const since = b.game.tick
    t.legend = { id, since, ready: since, cast: 0, x, y }
    delete t.relic
    this.muster(s, id)
    return true
  }

  update(s: Side) {
    const t = this.b.teams[s],
      now = this.b.game.tick
    if (t.legend) {
      if (now % 30 === 0) this.muster(s, t.legend.id)
    } else if (!t.relic && this.scenario.crisis && now >= SCOUTS_RETURN) {
      // The featured match guarantees a first look without asking players
      // to abandon the river fight. Other scenarios require a field find.
      this.offer(s, 'expedition')
    }
  }

  // Only living, available soldiers can change. Reinforcements replenish
  // this contingent. Never consume a recovery crew, a bite, or the final
  // ground defender just to fill a flying unit quota.
  private muster(s: Side, id: Legend) {
    const b = this.b,
      h = b.game.heroes[s],
      k = LEGEND_TROOP[id]
    let total = 0,
      current = 0
    for (const u of b.units(s)) {
      if (!u.hp && !(h.hp && u.slot === h.slot)) continue
      total++
      if (u.kind === k) current++
    }
    let missing = Math.round(total / 5) - current
    if (missing <= 0) return
    if (TYPES[k].air) missing = Math.min(missing, b.onGround(s) - 1)
    if (missing <= 0) return
    const pool = b
      .units(s)
      .filter((u) => u.hp && u.kind !== k && !u.duty && u.retiring <= 0 && !u.swing && b.land.available(u))
    // Distribute the first wave across ranks, preferring fresh recruits.
    pool.sort((a, c) => Number(a.trained) - Number(c.trained) || (a.slot % 5) - (c.slot % 5))
    for (let i = 0; i < missing && i < pool.length; i++) b.train(pool[i], k)
  }

  practice(cmd: Input) {
    const b = this.b,
      t = b.teams[1],
      h = b.game.heroes[1],
      now = b.game.tick
    if (t.relic && now >= t.relic.since + 6 * 60) {
      cmd.awaken = t.relic.choices[0]
      return
    }
    if (!t.legend || now < t.legend.ready || h.back || !h.hp) return
    const range = t.legend.id === 'storm' ? 315 : 185
    const near = (v: { x: number; y: number; hp: number }) => v.hp > 0 && dist2(h, v) < range ** 2
    if (near(b.game.heroes[0]) || b.creatures.some(near) || b.game.army.closest(0, h, range))
      cmd.invoke = true
  }
}
