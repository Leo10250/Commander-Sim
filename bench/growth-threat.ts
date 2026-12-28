// node --import tsx bench/growth-threat.ts [comma-separated seeds] [warning seconds]
// Controlled W scenes. Both sides have spent the opening store in a long
// retreat. Only the setup is staged. The warning, combat, admissions and
// civilian return all run through Battle.advance with ordinary inputs.
import assert from 'node:assert/strict'
import { activity } from '../src/game/activity'
import { Battle } from '../src/game/battle'
import { defaultPlan, MILESTONES } from '../src/game/content'
import { doctrine } from '../src/game/doctrine'
import { economicPoint, eventPoints, online, opposite, waypoint } from '../src/game/map'
import { Button, CAMP_HP, MID, SIDES, dist2, facing, foe, neutral, sign, type Side } from '../src/game/model'
import { threatSize } from '../src/game/threat'
import { packSeats, unpack } from '../src/game/wire'

const survivors = 16
const warning = 12
const seconds = (ticks: number) => +(ticks / 60).toFixed(2)
const policies = ['ignore', 'intercept', 'protect', 'raid'] as const
type Policy = typeof policies[number]

function depleted(seed: number, at: number, route: number) {
  const game = new Battle(40, 1, { plans: [defaultPlan(), defaultPlan()], seed, growth: true })
  const b = game.basin!
  b.creatures = []
  // Replay just the economy and admission beats at whole seconds. Lose all
  // but the original survivors on a mirrored road. Align the graves with
  // the authored entry so each policy sees exactly the same two approaches.
  const entry = eventPoints('blood', route)
  for (let sec = 1; sec <= at; sec++) {
    game.tick = sec * 60
    for (const s of SIDES) {
      const t = b.teams[s]
      t.points = sec
      t.era = MILESTONES.findLastIndex(x => x <= sec)
      for (let i = 0; i < 30; i++) b.supply.tick(s)
      for (const u of b.units(s)) if (u.slot >= survivors && u.hp) {
        Object.assign(u, { x: entry[s].x, y: entry[s].y + (route ? -190 : 190), hp: 0 })
        game.fallen(u)
      }
      b.muster!.settle(s)
    }
    game.fx.length = 0
  }
  const posts = SIDES.map(s => {
    const village = b.sites[s], h = game.heroes[s]
    village.owner = s
    const post = b.land.add(s, s, 'barracks', economicPoint(village, 0, false, s), true)
    Object.assign(h, { x: opposite(1160, s), y: 994 })
    game.army.command(h, 'hold', game.tick)
    const line = b.units(s).filter(u => u.hp)
    assert.equal(line.length, survivors)
    let index = 0
    for (const [kind, n] of doctrine(b.teams[s], 0, line.length, false))
      for (let j = 0; j < n; j++) b.train(line[index++], kind)
    for (const [i, u] of line.entries()) {
      u.x = h.x + sign(s) * (43 - (i >> 2) * 24)
      u.y = h.y + (i % 4 - 1.5) * 22
    }
    return post
  })
  game.army.refreshRoster(b)
  b.wild.schedule('blood', warning, route)
  return { game, b, posts }
}

function trial(seed: number, at: number, route: number, policy: Policy, attacker: Side = 0) {
  const { game, b, posts } = depleted(seed, at, route)
  const event = b.event!, size = threatSize(game, event)
  const start = game.tick, elapsed = () => seconds(game.tick - start)
  const seats = SIDES.map(s => ({
    s, plan: policy === 'raid' && s !== attacker ? 'intercept' : policy,
    before: { ...b.teams[s].muster! }, stock: game.army.reserves[s],
    converted: 0, maxBites: 0, downed: false, retreat: false,
    action: -1, heroHit: -1, callerKill: -1, callers: 0, stationed: false,
    npcDamage: 0, raidDamage: 0, villageTicks: 0, homeTicks: 0, offlineTicks: 0, yardTicks: 0,
  }))
  const loss = b.wild.loss.bind(b.wild), strike = b.wild.damage.bind(b.wild), hit = b.land.hit.bind(b.land)
  b.wild.loss = u => {
    const before = b.creatures.length
    loss(u)
    seats[u.side].converted += b.creatures.length - before
  }
  b.wild.damage = (...args) => {
    const [mob, , s, , hero] = args, seat = seats[s]
    const before = mob.hp, killed = strike(...args)
    if (hero && before > mob.hp && seat.heroHit < 0) seat.heroHit = elapsed()
    if (killed && mob.kind === 'caller') {
      seat.callers++
      if (seat.callerKill < 0) seat.callerKill = elapsed()
    }
    return killed
  }
  b.land.hit = (...args) => {
    const [post, , by] = args, hp = post.hp
    hit(...args)
    if (post === posts[post.owner] || post.kind === 'yard')
      seats[post.owner][by === -1 ? 'npcDamage' : 'raidDamage'] += hp - post.hp
  }

  function respond(d: typeof seats[number]) {
    const { s, plan } = d, h = game.heroes[s], post = posts[s]
    if (plan === 'ignore' || game.tick < start + 60) return
    const cmd = neutral()
    if (b.event !== event || !h.hp) return game.input(s, cmd)
    if (d.action < 0) {
      d.action = elapsed()
      if (plan === 'protect') cmd.order = 'follow'
    }
    if (plan === 'protect' && !d.stationed && dist2(h, post) < 80 ** 2) {
      cmd.order = 'hold'
      d.stationed = true
    }
    const marker = event.points[s]
    if (plan === 'raid' && !online(posts[foe(s)])) d.retreat = true
    const local = b.creatures.filter(m => m.hp && (MID.x - m.x) * sign(s) > 0)
    const target = plan === 'raid' ? (d.retreat ? undefined : posts[foe(s)]) :
      local.filter(m => plan === 'intercept' ? m.kind === 'caller' : dist2(post, m) < 250 ** 2)
        .sort((a, c) => dist2(h, a) - dist2(h, c))[0]
    const goal = target ?? (plan === 'intercept' && !event.active ?
      { x: marker.x - 55 * sign(s), y: marker.y + (route ? 40 : -40) } : post)
    const move = facing(h, waypoint(h, goal, b.freeze)), distance = Math.sqrt(dist2(h, goal))
    if (distance > (plan === 'raid' || !target && goal === post ? 61 : target ? 34 : 12)) {
      cmd.dx = Math.cos(move)
      cmd.dy = Math.sin(move)
    }
    cmd.aim = facing(h, goal)
    cmd.auto = true
    if (plan === 'raid' && target && distance < 92) cmd.held = Button.attack
    else if (target && distance < 64 && !h.bash) cmd.press = Button.bash
    else if (distance > 260 && !h.dash && h.stamina > 65) cmd.press = Button.dash
    game.input(s, cmd)
  }

  // A common horizon even when the callers die early. The next event's
  // 12s quiet and minimum 7s warning must not spill into this comparison.
  let finish = 0, peak = 0
  while (game.outcome === null && game.tick < start + (warning + event.duration + 18) * 60) {
    if (game.tick % 6 === 0) for (const d of seats) respond(d)
    game.advance()
    if (!finish && b.event !== event) finish = game.tick
    assert(!b.event?.active || b.event === event)
    if (game.tick % 60 === 0) {
      const pair = packSeats(game)
      for (const packet of pair) {
        unpack(packet)
        peak = Math.max(peak, packet.byteLength)
      }
    }
    game.fx.length = 0
    for (const d of seats) {
      const s = d.s
      d.maxBites = Math.max(d.maxBites, b.bites.filter(q => q.side === s).length)
      if (activity(b.sites[s].evacuation, game.tick) !== 'productive') d.villageTicks++
      if (activity(b.teams[s].evacuation, game.tick) !== 'productive') d.homeTicks++
      if (!online(posts[s])) d.offlineTicks++
      if (!b.has(s, 'yard')) d.yardTicks++
      if (game.heroes[s].back) d.downed = true
    }
  }
  for (const d of seats) {
    const { s, before, villageTicks, homeTicks, offlineTicks, yardTicks, ...stats } = d
    const m = b.teams[s].muster!, left = game.army.count(game.heroes[s])
    assert.equal(left, m.entered + m.paid - m.losses)
    assert.equal(game.camps[s], CAMP_HP)
    console.log(JSON.stringify({
      seed, at, size, route, policy, s, elapsed: elapsed(), clear: seconds(finish - start), peak,
      ...stats, survivors, losses: m.losses - before.losses, left,
      first: m.entered - before.entered, paid: m.paid - before.paid,
      village: seconds(villageTicks), home: seconds(homeTicks), offline: seconds(offlineTicks), yard: seconds(yardTicks),
      stillOut: !!(b.sites[s].evacuation || b.teams[s].evacuation),
    }))
  }
}

for (const [i, seed] of (process.argv[2] ?? '127,377').split(',').map(Number).entries())
  for (const at of (process.argv[3] ?? '155,335,565').split(',').map(Number))
    for (const policy of policies) {
      trial(seed, at, i % 2, policy)
      if (policy === 'raid') trial(seed, at, i % 2, policy, 1)
    }
