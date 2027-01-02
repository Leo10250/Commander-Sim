// Summarize one or more P2 JSONL runs, counting every side. Timing
// quantiles include only players reaching that rank. Report the denominator
// separately and include the ones who missed in opportunity fractions.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const round = (x) => Math.round(x * 10) / 10
function median(arr) {
  if (!arr.length) return null
  const a = arr.toSorted((a, b) => a - b),
    n = a.length
  return round((a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2)
}
const sum = (a) => a.reduce((n, v) => n + v, 0)
for (const file of process.argv.slice(2)) {
  const games = readFileSync(file, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((s) => JSON.parse(s))
  for (const mode of new Set(games.map((g) => g.sides[0].personal.mode))) {
    const rows = games.filter((g) => g.sides[0].personal.mode === mode)
    const sides = rows.flatMap((g) =>
      g.sides.map((q, s) => ({
        ...q.personal,
        won: g.winner === s,
        policy: s ? g.against : g.policy,
        seconds: g.seconds,
        renown: q.journey.renown,
        at: q.journey.promotions,
        other: g.sides[1 - s].journey.promotions,
        fights: q.fights,
        takeovers: q.journey.takeovers.length,
      })),
    )
    for (const s of sides) {
      assert.deepEqual(s.thresholds, sides[0].thresholds)
      assert.equal(s.at.length, s.promoted.length)
      assert(Math.abs(s.seconds - sum(s.secondsByRank)) < 0.13)
    }
    const counts = (fn) => sum(sides.map((q) => +fn(q)))
    const stats = (fn) =>
      Object.fromEntries(Object.keys(fn(sides[0])).map((k) => [k, counts((q) => fn(q)[k])]))
    const ranks = [0, 1, 2].map((i) => {
      const reached = sides.filter((q) => q.at[i] != null)
      const first = reached.filter((q) => q.other[i] == null || q.at[i] < q.other[i])
      const sources = reached.reduce((acc, q) => {
        const k = q.promoted[i].by
        acc[k] = (acc[k] || 0) + 1
        return acc
      }, {})
      return {
        reached: reached.length,
        median: median(reached.map((q) => q.at[i])),
        sources,
        first: first.length,
        firstWon: first.filter((q) => q.won).length,
        by60: counts((s) => s.at[i] <= 60),
        byHalf: counts((s) => s.at[i] < s.seconds / 2),
        remaining60: counts((s) => s.seconds - s.at[i] >= 60),
        commander60: counts((s) => sum(s.commanderByRank.slice(i + 1)) >= 60),
      }
    })
    const rushing = sides.filter((s) => s.policy === 'rush')
    console.log(
      JSON.stringify({
        file,
        mode,
        thresholds: sides[0].thresholds,
        n: sides.length,
        games: rows.length,
        duration: median(rows.map((g) => g.seconds)),
        min: Math.min(...rows.map((g) => g.seconds)),
        early: rows.filter((g) => g.seconds < 180).length,
        timeouts: rows.filter((g) => g.timeout).length,
        rush: [rushing.filter((s) => s.won).length, rushing.length],
        lost25: counts((s) => s.lowest >= rows[0].size * 0.25),
        recovered: counts((s) => s.recovered),
        recoveredWon: counts((s) => s.recovered && s.won),
        losses: counts((s) => s.losses),
        nearCampBefore90: counts((s) => s.campFirst !== null && s.campFirst < 90),
        repeated: counts((s) => s.fights >= 2),
        ranks,
        overlap: stats((q) => q.overlaps),
        parries: counts((q) => q.parries),
        evades: counts((q) => q.dodges),
        horns: counts((q) => q.calls),
        primers: stats((q) => q.primers),
        spent: stats((q) => q.spent),
        bashes: stats((q) => q.bashes),
        styleUsers: counts((q) => q.changed > 0),
        pushed: counts((q) => q.pushes > 0),
        pushes: counts((q) => q.pushes),
        extraUsers: counts((q) => q.extras > 0),
        extras: counts((q) => q.extras),
        firstTechnique: median(sides.flatMap((q) => (q.firstMove === null ? [] : [q.firstMove]))),
        responses: stats((q) => q.responses),
        controlled: counts((s) => s.takeovers > 0),
        victories: [0, 1, 'draw'].map((n) => rows.filter((g) => g.winner === n).length),
      }),
    )
  }
}
