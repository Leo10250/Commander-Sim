// Each mode accepts one or more single-purpose JSONL files.
// node bench/strategy-report.mjs world events.jsonl
// node bench/strategy-report.mjs fronts fronts.jsonl
// node bench/strategy-report.mjs finish fixed100.jsonl ...
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const [mode, ...files] = process.argv.slice(2)
assert(files.length && ['world', 'fronts', 'finish'].includes(mode))
const rows = files.flatMap((file) => readFileSync(file, 'utf8').trim().split(/\r?\n/).map(JSON.parse))
const total = (a, field) =>
  a.reduce((n, x) => n + Number(typeof field === 'function' ? field(x) : x[field]), 0)
const mean = (a, field) => (a.length ? +(total(a, field) / a.length).toFixed(6) : null)
const median = (a) => {
  const b = [...a].sort((x, y) => x - y)
  return b.length ? +((b[b.length >> 1] + b[(b.length - 1) >> 1]) / 2).toFixed(2) : null
}
function split(a, get, reduce) {
  const groups = new Map()
  for (const x of a) {
    const key = get(x)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(x)
  }
  return Object.fromEntries([...groups].map(([k, v]) => [k, reduce(v)]))
}
function unique(a, id) {
  const seen = new Set()
  for (const x of a) {
    const k = id(x)
    assert(!seen.has(k), 'duplicate ' + k)
    seen.add(k)
  }
}
function worlds(a) {
  const id = (x) =>
    [
      x.seed,
      x.route,
      x.at,
      x.name,
      x.policy,
      x.policy === 'raid' ? (x.plan === 'raid' ? x.s : 1 - x.s) : '-',
    ].join('/')
  unique(a, (x) => id(x) + '/' + x.s)
  let packets = 0
  split(a, id, (pair) => {
    assert.equal(pair.length, 2)
    assert.equal(pair[0].packets, pair[1].packets)
    packets += pair[0].packets
    for (const r of pair) {
      assert.equal(r.survivors + r.first + r.paid - r.losses, r.left)
      assert(r.offscreen.every((n) => n >= 0 && n <= r.outages))
    }
  })
  const summary = (r) => {
    const alarms = r.filter((x) => x.firstAlarm >= 0)
    return {
      sides: r.length,
      deaths: mean(r, 'losses'),
      minimum: Math.min(...r.map((x) => x.left)),
      remaining: mean(r, 'left'),
      down: total(r, 'downed'),
      turned: mean(r, 'converted'),
      saved: mean(r, 'saved'),
      callers: mean(r, 'callers'),
      action: mean(
        r.filter((x) => x.action >= 0),
        'action',
      ),
      directHit: mean(
        r.filter((x) => x.heroHit >= 0),
        'heroHit',
      ),
      damage: mean(r, 'mobDamage'),
      zombies: mean(r, 'zombieDamage'),
      hitPosts: mean(r, 'npcDamage'),
      byRaid: mean(r, 'raidDamage'),
      alarms: alarms.length,
      restored: mean(
        alarms.filter((x) => x.restored >= 0),
        (x) => x.restored - x.firstAlarm,
      ),
      unresolved: alarms.filter((x) => x.restored < 0).length,
      offscreen: [0, 1, 2].map((i) => total(r, (x) => x.offscreen[i])),
      outages: total(r, 'outages'),
      village: mean(r, 'village'),
      barracks: mean(r, 'offline'),
      yard: mean(r, 'yard'),
    }
  }
  const grouped = (x) => split(x, (r) => (r.policy === r.plan ? r.plan : 'raided'), summary)
  return {
    battles: a.length / 2,
    packets,
    peak: Math.max(...a.map((x) => x.peak)),
    total: grouped(a),
    byDraw: split(a, (x) => x.name, grouped),
    byBand: split(a, (x) => x.size, grouped),
  }
}
function fronts(a) {
  unique(a, (x) => [x.seed, x.me, x.branch].join('/'))
  return split(
    a,
    (x) => x.branch,
    (b) => {
      const attempts = b.flatMap((x) => x.attempts)
      return {
        cases: b.length,
        captured: total(b, (x) => x.secured > 0),
        damage: mean(b, 'damage'),
        unavailable: mean(b, 'service'),
        losses: mean(b, 'dead'),
        otherLosses: mean(b, 'opposed'),
        otherDowntime: mean(b, 'farOff'),
        otherLost: mean(b, 'farLost'),
        output: mean(b, 'output'),
        otherOutput: mean(b, 'enemyOutput'),
        missed: mean(b, 'missed'),
        otherMissed: mean(b, 'enemyMissed'),
        guard: total(b, (x) => x.stayed > 0),
        withdraw: total(b, (x) => x.retreated > 0),
        orders: attempts.filter((q) => !q.waived).length,
        skipped: attempts.filter((q) => q.waived).length,
        army: attempts.filter((q) => q.risk === 'army').length,
        wrong: attempts.filter((q) => q.wrong || q.changed).length,
      }
    },
  )
}

function finishes(a) {
  const name = (x) => (x.growth ? 'growth' : String(x.size))
  const id = (x, rev = false) =>
    [name(x), x.seed, rev ? x.against : x.policy, rev ? x.policy : x.against].join('/')
  unique(a, (x) => id(x))
  const lookup = new Set(a.map((x) => id(x)))
  const guard = (x) => (['open', 'turtle'].includes(x.policy) ? 0 : 1)
  const side = (x, i) => x.sides[i].finish
  const held = (x) => side(x, guard(x))
  const timeout = (x) => x.timeout
  const intact = (x) => timeout(x) && x.sides.some((s) => s.finish.unbroken)
  const pressing = (x) => timeout(x) && x.sides.some((s) => s.finish.last30 > 0)
  for (const x of a) {
    assert(lookup.has(id(x, true)), 'missing reverse seat ' + id(x))
    assert(
      x.sides.every((s) => s.finish),
      'requires PACE_FINISH=1',
    )
    if (!timeout(x)) assert.equal(side(x, 1 - x.winner).hp, 0)
    if (timeout(x)) assert.equal(x.seconds, 1200)
  }
  const summary = (b) => ({
    games: b.length,
    won: total(b, (x) => x.winner === guard(x)),
    timeouts: total(b, timeout),
    sealedTimeouts: total(b, intact),
    pressuredTimeouts: total(b, pressing),
    noFlagWins: total(b, (x) => x.sides.some((s) => s.finish.winningWithNoFlags)),
    complete: total(b, (x) => held(x).raised > 0),
    broken: total(b, (x) => held(x).broken > 0),
    engine: total(b, (x) => held(x).siege > 0),
    suffered: total(b, (x) => held(x).firstCamp > 0),
    medianSeconds: median(b.map((x) => x.seconds)),
    finalPvP: median(b.map((x) => x.sides[0].journey.final120)),
    finalAssault: median(b.map((x) => Math.max(...x.sides.map((s) => s.finish.pressure)))),
    canAct: median(b.flatMap((x) => x.sides.map((s) => s.finish.canAct))),
    repeats: total(b, (x) => x.sides.filter((s) => s.fights >= 2).length),
    maxPacket: Math.max(...b.map((x) => x.peak)),
  })
  const label = (x) => [name(x), guard(x) ? x.against : x.policy].join('/')
  return {
    total: split(a, label, summary),
    matchup: split(a, (x) => label(x) + '/' + (guard(x) ? x.policy : x.against), summary),
    clocks: a.filter(timeout).map((x) => ({
      name: id(x),
      winner: x.winner,
      pvp: x.sides[0].journey.final120,
      sides: x.sides.map((s) => [
        s.finish.hp,
        s.finish.unbroken,
        s.finish.pressure,
        s.finish.last30,
        s.finish.canAct,
        s.journey.closingLiving,
      ]),
    })),
  }
}
const report = { world: worlds, fronts, finish: finishes }[mode](rows)
console.log(JSON.stringify(report, null, 2))
