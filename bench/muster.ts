import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import type { Infantry } from '../src/game/army'
import type { Battle } from '../src/game/battle'
import { FULL_RECRUIT, productionCeiling } from '../src/game/economy'
import { SIDES, REPLACEMENT_DELAY, reserveSize, type Side } from '../src/game/model'
import { FIRST_LIMIT, OPENING } from '../src/game/muster'

// The simulation keeps bounded totals. Keep the complete, auditable history
// in the observer instead of sending it to two clients for every frame.
export function observeMuster(g: Battle, key: string, file?: string) {
  const b = g.basin!
  assert(g.growth)
  const stock = reserveSize(OPENING)
  const fields = [
    'tick',
    'side',
    'id',
    'slot',
    'serial',
    'source',
    'reason',
    'x',
    'y',
    'blocked',
    'store',
    'cap',
  ]
  const state = SIDES.map(() => ({
    rows: [] as unknown[][],
    live: new Set<number>(),
    seen: new Set<number>(),
    last: 0,
    paid: 0,
    deaths: 0,
    first: 0,
    conversions: 0,
    jobs: 0,
    attempts: 0,
    blocked: 0,
    split: 0,
    simultaneous: 0,
    coArrivals: 0,
    maxBatch: 0,
    firstPaid: 0,
    firstEntry: 0,
    exhausted: 0,
    atZero: 0,
    belowTwo: 0,
    missedStock: 0,
    missedAge: 0,
    missedPads: 0,
    held: -1,
    cap: 0,
    age: Infinity,
    crews: new Map<object, number>(),
    minutes: [] as number[][],
  }))
  function row(s: Side, u: Infantry | null, source: string, reason: string, blocked = '') {
    if (!file) return
    const slot = u?.slot,
      id = u ? s + '-' + u.serial : null
    state[s].rows.push([
      g.tick,
      s,
      id,
      slot,
      u?.serial,
      source,
      reason,
      u && Math.round(u.x),
      u && Math.round(u.y),
      blocked,
      g.army.reserves[s],
      b.teams[s].cap,
    ])
  }
  for (const s of SIDES) {
    const q = state[s]
    for (const u of b.units(s))
      if (u.hp) {
        q.live.add(u.serial)
        q.seen.add(u.serial)
        row(s, u, 'opening', u.kind)
      }
    assert.equal(q.live.size, OPENING)
  }
  const join = (u: Infantry, source: 'first' | 'paid', reason: string) => {
    const q = state[u.side]
    assert(u.hp && !q.seen.has(u.serial))
    q.live.add(u.serial)
    q.seen.add(u.serial)
    if (source === 'first') {
      assert.equal(u.slot, OPENING + q.first++)
      if (u.slot === FIRST_LIMIT - 1) q.exhausted = g.tick
      q.firstEntry ||= g.tick
    } else {
      q.paid++
      q.firstPaid ||= g.tick
      assert(u.slot < OPENING + q.first || u.slot >= FIRST_LIMIT)
    }
    row(u.side, u, source, reason)
  }
  const enlist = b.enlist.bind(b),
    arrive = b.arrive.bind(b),
    lost = b.lost.bind(b),
    plan = b.supply.plan.bind(b.supply),
    train = b.train.bind(b)
  b.supply.plan = (s, n, ready) => {
    const points = plan(s, n, ready)
    if (!n) {
      const broke = !g.army.reserves[s]
      if (broke) state[s].missedStock++
      else state[s].missedAge++
      row(s, null, 'paid attempt', '0', broke ? 'stock' : 'age')
    } else if (points.length < n) {
      state[s].missedPads += n - points.length
      row(s, null, 'paid held', String(n - points.length), 'danger')
    }
    return points
  }
  b.enlist = (u, p) => {
    assert(!u.hp && !u.serial)
    enlist(u, p)
    join(u, 'first', 'era')
  }
  b.arrive = (u, i, p) => {
    const reason = u.serial ? 'casualty' : 'training'
    assert(!u.hp && u.vacantUntil !== undefined && u.vacantUntil <= g.tick)
    const q = state[u.side]
    q.age = Math.min(q.age, g.tick - u.vacantUntil + REPLACEMENT_DELAY * 60)
    arrive(u, i, p)
    join(u, 'paid', reason)
  }
  b.lost = (u) => {
    const q = state[u.side]
    assert(q.live.delete(u.serial), 'an inactive soldier died')
    q.deaths++
    row(u.side, u, 'death', b.bites.some((a) => a.slot === u.slot && a.side === u.side) ? 'bitten' : u.kind)
    lost(u)
  }
  b.train = (u, k) => {
    const before = u.kind
    train(u, k)
    if (u.kind !== before) {
      state[u.side].conversions++
      row(u.side, u, 'conversion', before + '-' + u.kind)
    }
  }
  return {
    update() {
      for (const s of SIDES) {
        const q = state[s],
          t = b.teams[s],
          m = t.muster!,
          r = t.supply,
          h = g.heroes[s]
        assert.equal(m.entered, OPENING + q.first)
        assert.equal(m.paid, q.paid)
        assert.equal(m.losses, q.deaths)
        assert.equal(q.live.size, m.entered + q.paid - q.deaths)
        assert.equal(g.army.reserves[s], stock + r.produced - q.paid)
        assert(r.produced * FULL_RECRUIT + r.progress <= productionCeiling(OPENING, g.tick))
        if (q.live.size < 2) q.belowTwo++
        if (!q.live.size) q.atZero++
        if (q.held !== h.slot) {
          q.held = h.slot
          row(
            s,
            h.slot >= 0 ? b.units(s)[h.slot] : null,
            'transfer',
            h.back ? (h.slot >= 0 ? 'held' : 'empty') : 'return',
          )
        }
        if (q.cap !== t.cap) {
          q.cap = t.cap
          row(s, null, 'capacity', String(t.cap))
        }
        const wave = g.tick === r.at,
          first = g.tick === m.at
        if (wave || first) {
          const n = (wave ? r.sent : 0) + (first ? m.sent : 0)
          q.maxBatch = Math.max(q.maxBatch, n)
          if (wave && first) {
            q.simultaneous++
            if (r.sent && m.sent) q.coArrivals++
          }
          if (first) {
            q.attempts++
            if (m.blocked) q.blocked++
            row(s, null, 'first attempt', m.origin + ' ' + m.sent, m.blocked)
          }
          if (wave) {
            if (r.forward && r.sent > r.forward) q.split++
            row(
              s,
              null,
              'paid attempt',
              r.origin + ' ' + r.sent + ' forward ' + r.forward,
              r.sent ? '' : 'danger',
            )
          }
        }
        if (g.tick % 2 === 0 || g.outcome !== null) {
          for (const a of b.buildings) {
            const crew = a.worker >= 0 && a.owner === s ? b.units(s)[a.worker] : null
            if ((q.crews.get(a) ?? 0) === (crew?.serial ?? 0)) continue
            if (crew) q.jobs++
            q.crews.set(a, crew?.serial ?? 0)
            row(s, crew, 'crew', a.kind + ' ' + a.serial)
          }
        }
        if (q.last !== q.live.size || wave || first || g.tick % 60 === 0 || g.outcome !== null) {
          const present = new Set<number>()
          for (const u of b.units(s))
            if (u.hp || (h.slot === u.slot && h.hp)) {
              assert(q.live.has(u.serial) && !present.has(u.serial))
              present.add(u.serial)
            }
          assert.equal(present.size, q.live.size)
          assert.equal(g.army.count(h), q.live.size)
          q.last = q.live.size
        }
        if (g.tick % 3600 === 0)
          q.minutes.push([
            g.tick / 3600,
            m.entered,
            q.paid,
            q.deaths,
            q.live.size,
            r.produced,
            g.army.reserves[s],
          ])
      }
    },
    result(s: Side) {
      const { rows, live, seen, held, crews, last, age, ...q } = state[s]
      if (file) appendFileSync(file, JSON.stringify({ key, s, fields, rows }) + '\n')
      return {
        ...q,
        stock: g.army.reserves[s],
        alive: live.size,
        entered: OPENING + q.first,
        minAge: Number.isFinite(age) ? age / 60 : null,
      }
    },
  }
}
