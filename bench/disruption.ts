// node --import tsx bench/disruption.ts [127,377,...] [comma-separated policies] [0,1]
// Start with two established rally villages and a 32-body shock at fixed 100.
// Compare action at the same working barracks from either bank. The setup
// alone is staged. Subsequent moves and dispatches are ordinary host inputs.
import assert from 'node:assert/strict'
import { activity } from '../src/game/activity'
import type { RaidReceipt } from '../src/game/disruption'
import { producerImpact } from '../src/game/disruption'
import { FULL_RECRUIT } from '../src/game/economy'
import { economicPoint, online, opposite } from '../src/game/map'
import { Button, SIDES, dist2, facing, foe, reserveSize, type Side } from '../src/game/model'
import { packSeats, unpack } from '../src/game/wire'
import { field } from '../tests/fixture'

const policies = [
  'quiet',
  'column',
  'raid',
  'defend',
  'noRepair',
  'orcs',
  'screen',
  'intercept',
  'mixed',
] as const
type Policy = (typeof policies)[number]
const casualties = 32
const sec = (ticks: number) => +(ticks / 60).toFixed(2)
const equivalent = (n: number) => +(n / FULL_RECRUIT).toFixed(3)

function trial(seed: number, defender: Side, policy: Policy) {
  const { b, game, input } = field(100, {}, undefined, seed)
  const attacker = foe(defender),
    t = b.teams[defender]
  const world = policy === 'orcs' || policy === 'screen' || policy === 'intercept' || policy === 'mixed'
  const attempts =
    policy === 'column' ||
    policy === 'raid' ||
    policy === 'defend' ||
    policy === 'noRepair' ||
    policy === 'mixed'
  const defend = policy === 'defend' || policy === 'screen'
  // Keep the first comparison clear of a second active event.
  const horizon = world ? 72 : 110
  b.creatures = []
  const [west, east] = SIDES.map((s) => {
    const home = s === defender
    const village = b.sites[s],
      team = b.teams[s],
      h = game.heroes[s]
    village.owner = s
    team.rally = s
    const p = b.land.add(s, s, 'barracks', economicPoint(village, 0, false, s), true)
    b.supply.refresh(s)
    h.x = opposite(home ? 690 : 1430, s)
    h.y = home ? 1285 : 930
    game.army.command(h, 'hold', 0)
    for (const [i, u] of b.units(s).slice(0, game.size).entries()) {
      if (i >= game.size - casualties) {
        u.hp = 0
        game.fallen(u)
      } else {
        u.x = h.x + ((i % 9) - 4) * 17
        u.y = h.y + (Math.floor(i / 9) - 4) * 17
      }
    }
    return p
  })
  const post = defender ? east : west,
    slot = b.buildings.indexOf(post),
    serial = post.serial
  if (policy === 'noRepair') t.maintenance.auto = false
  game.fx.length = 0
  game.army.refreshRoster(b)
  b.wild.schedule(world ? 'orcs' : 'merchant', world ? 12 : 9, 0)
  const event = b.event!
  const orders: { s: Side; at: number; left: number; value: number }[] = []
  const episodes: RaidReceipt[] = []
  const stock = () => game.army.reserves[defender] * FULL_RECRUIT + t.supply.progress
  let active: RaidReceipt | undefined,
    restored = 0,
    audited = 0
  let enemyDamage = 0,
    worldDamage = 0,
    arrivals = 0,
    sentForward = 0,
    diverted = 0
  let detourSeconds = 0,
    offline = 0,
    workers = 0,
    lost = 0,
    visited = 0
  const hit = b.land.hit.bind(b.land)
  b.land.hit = (...args) => {
    const [p, , source] = args,
      hp = p.hp
    hit(...args)
    if (p !== post || p.owner !== defender) return
    if (source === -1) worldDamage += hp - p.hp
    else enemyDamage += hp - p.hp
  }
  // Keep local copies of every episode reference, including any events
  // older than the four recent entries visible to a rejoining player.
  const open = b.disruption.open.bind(b.disruption)
  b.disruption.open = (...args) => {
    open(...args)
    if (args[0] === post && post.owner === defender) {
      const r = t.raids![0]
      assert.equal(r.serial, serial)
      episodes.push(r)
    }
  }
  // Independent absolute balance, rather than the game's marginal meter.
  // One productive barracks at 100 grants 6/min = 600 per 30 Hz step.
  // Charge the same actual withdrawals. Compare every observed credit.
  const credit = b.supply.tick.bind(b.supply),
    admit = b.arrive.bind(b)
  b.supply.tick = (s) => {
    const row = s === defender ? episodes.at(-1) : undefined
    if (!row || row.ended !== undefined || post.serial !== serial || online(post)) return credit(s)
    if (row !== active) {
      active = row
      restored = stock()
    }
    credit(s)
    restored = Math.min(reserveSize(100) * FULL_RECRUIT, restored + 600)
    assert.equal(row.missed ?? 0, restored - stock())
    audited++
  }
  b.arrive = (...args) => {
    if (args[0].side === defender) {
      arrivals++
      if (active && active.ended === undefined) restored -= FULL_RECRUIT
    }
    admit(...args)
  }

  let retry = 60,
    peakBytes = 0
  while (game.outcome === null && game.tick < horizon * 60) {
    const assign = (s: Side) => {
      const x = producerImpact(b, game.size, game.army.reserves[defender], slot)
      const share = policy === 'column' || s === defender ? 30 : 15
      input({ dispatch: { x: post.x, y: post.y, slot: 1, share } }, s)
      orders.push({ s, at: sec(game.tick), left: 0, value: x?.score ?? 0 })
    }
    if (game.tick === 60 && defend) assign(defender)
    if (policy === 'intercept' && game.tick >= 60 && game.tick % 6 === 0) {
      const h = game.heroes[defender]
      const marker = event.points[defender]
      const local = b.creatures.filter((m) => m.hp && dist2(m, post) < 1100 ** 2)
      const target =
        local.find((m) => m.kind === 'chief') ?? local.sort((a, c) => dist2(a, post) - dist2(c, post))[0]
      const goal = target ?? (event.active ? post : { x: marker.x, y: marker.y + 315 })
      const aim = facing(h, goal),
        moving = dist2(h, goal) > (target ? 33 : 58) ** 2
      input(
        {
          ...(game.tick === 60 && { order: 'follow' as const }),
          dx: moving ? Math.cos(aim) : 0,
          dy: moving ? Math.sin(aim) : 0,
          auto: true,
          aim,
          press: target && !h.bash && dist2(h, goal) < 63 ** 2 ? Button.bash : 0,
        },
        defender,
      )
    }
    if (
      attempts &&
      game.tick >= retry &&
      game.tick % 30 === 0 &&
      post.owner === defender &&
      online(post) &&
      !b.teams[attacker].squads[0]
    ) {
      assign(attacker)
      retry = game.tick + 24 * 60
    }
    game.advance()
    game.fx.length = 0
    for (const order of orders)
      if (!order.left && b.teams[order.s].squads[0]) order.left = b.teams[order.s].squads[0]!.start
    if (post.owner !== defender || post.serial !== serial) lost++
    else {
      if (!online(post)) offline++
      if (post.worker >= 0) workers++
    }
    if (activity(b.sites[defender].evacuation, game.tick) !== 'productive') visited++
    if (t.supply.at === game.tick) sentForward += t.supply.forward
    if (t.supply.detour?.at === game.tick) {
      diverted += t.supply.detour.count
      detourSeconds += t.supply.detour.seconds * t.supply.detour.count
    }
    assert(!b.event?.active || b.event === event)
    if (game.tick % 300 === 0 || game.outcome !== null) {
      for (const buffer of packSeats(game)) {
        const frame = unpack(buffer)
        assert.deepEqual(frame.basin!.teams[defender].raids, t.raids)
        peakBytes = Math.max(peakBytes, buffer.byteLength)
      }
    }
  }
  const losses = b.record[defender].losses - casualties
  const living = game.army.count(game.heroes[defender]),
    closing = game.army.reserves[defender]
  assert.equal(living, 100 - casualties - losses + arrivals)
  assert.equal(closing, 50 + t.supply.produced - arrivals)
  const missed = episodes.reduce((sum, r) => sum + (r.missed ?? 0), 0)
  return {
    seed,
    defender,
    policy,
    seconds: sec(game.tick),
    camps: game.camps,
    orders,
    enemyDamage,
    worldDamage,
    losses,
    hostileLosses: b.record[attacker].losses - casualties,
    living,
    stock: 50,
    produced: t.supply.produced,
    withdrawals: arrivals,
    closing,
    progress: equivalent(t.supply.progress),
    sentForward,
    diverted,
    detourSeconds,
    offline: sec(offline),
    workers: sec(workers),
    lost: sec(lost),
    evacuated: sec(visited),
    missed: equivalent(missed),
    audited,
    peakBytes,
    episodes: episodes.map((r) => ({
      source: r.creature ?? (r.source === -1 ? 'world' : 'enemy'),
      squad: r.squad,
      at: sec(r.at),
      end: r.ended !== undefined ? sec(r.ended) : null,
      displaced: r.displaced,
      enemyFollowup: r.razedAt === undefined ? undefined : sec(r.razedAt),
      missed: equivalent(r.missed ?? 0),
    })),
  }
}

const seeds = (process.argv[2] ?? '127,377,1,17').split(',').map(Number)
const modes = (process.argv[3] ?? policies.join(',')).split(',')
const banks = (process.argv[4] ?? '0,1').split(',').map(Number)
assert(seeds.every(Number.isSafeInteger))
const summary = []
for (const mode of modes) {
  const policy = policies.find((p) => mode === p)
  assert(policy, 'Unknown policy')
  const results = seeds.flatMap((seed) =>
    banks.map((s) => {
      assert(s === 0 || s === 1)
      const row = trial(seed, s, policy)
      console.log(JSON.stringify(row))
      return row
    }),
  )
  const events = results.flatMap((r) => r.episodes)
  const average = (key: keyof (typeof results)[number]) =>
    +(results.reduce((sum, r) => sum + Number(r[key]), 0) / results.length).toFixed(2)
  summary.push({
    mode,
    runs: results.length,
    attacks: results.flatMap((r) => r.orders.filter((o) => o.s !== r.defender)).length,
    breaks: events.length,
    repeats: results.filter((r) => r.episodes.length > 1).length,
    restored: events.filter((e) => e.end !== null && !e.displaced).length,
    mixedCauses: events.filter((e) => e.enemyFollowup !== undefined).length,
    captures: results.filter((r) => r.lost > 0).length,
    offline: average('offline'),
    occupied: average('lost'),
    evac: average('evacuated'),
    missed: average('missed'),
    income: average('produced'),
    withdrawals: average('withdrawals'),
    reserve: average('closing'),
    redirected: average('diverted'),
    defenderLosses: average('losses'),
    opponentLosses: average('hostileLosses'),
    creditsChecked: results.reduce((n, r) => n + r.audited, 0),
    peakBytes: Math.max(...results.map((r) => r.peakBytes)),
  })
}
console.error(
  'Episode, capture, raid and audit counts are totals. Durations, income, losses and bodies are means.',
)
console.error(summary)
