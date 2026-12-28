// node --import tsx bench/growth-threat.ts [comma-separated seeds] [warning seconds] [blood|all|event list] [hunters|kit]
// Controlled W scenes. Both sides have spent the opening store in a long
// retreat. Only the setup is staged. The warning, combat, admissions and
// civilian return all run through Battle.advance with ordinary inputs.
import assert from 'node:assert/strict'
import { activity } from '../src/game/activity'
import { Battle } from '../src/game/battle'
import { localEncounter } from '../src/game/calendar'
import { defaultPlan, EVENTS, MILESTONES, type EventName, type Loadout } from '../src/game/content'
import { doctrine } from '../src/game/doctrine'
import { economicPoint, eventPoints, online, opposite, waypoint } from '../src/game/map'
import {
  Button,
  CAMP_HP,
  MID,
  SIDES,
  TILT,
  bounds,
  clamp,
  dist2,
  facing,
  foe,
  neutral,
  sign,
  type Side,
  type Vec,
} from '../src/game/model'
import { threatSize } from '../src/game/threat'
import { packSeats, unpack } from '../src/game/wire'

const survivors = 16
const seconds = (ticks: number) => +(ticks / 60).toFixed(2)
const policies = ['ignore', 'intercept', 'protect', 'raid'] as const
const hunters = ['intercept', 'skirt', 'archer'] as const
const kit = ['intercept', 'plate', 'greatsword', 'spear', 'axes', 'heavy'] as const
type Policy = (typeof policies)[number] | (typeof hunters)[number] | (typeof kit)[number]

// Stationary, centered 1280 × 800 camera with the same edge clamps as
// World.follow. Excludes HUD, prediction, camera easing and shake. Track
// the actual building position, separate from a radius around the actor.
function outside(h: Vec, p: Vec, zoom: number) {
  const box = bounds(false),
    scale = (1280 / 1220) * zoom
  const x = clamp(
    h.x,
    box.x + (640 - 1280 * 0.22 - 64) / scale,
    box.right - (640 - 1280 * 0.194 - 115) / scale,
  )
  const y = clamp(h.y, box.y + (400 - 274) / scale / TILT, box.bottom - (400 - 287) / scale / TILT)
  return Math.abs(p.x - x) * scale > 640 || Math.abs(p.y - y) * TILT * scale > 400
}

function depleted(seed: number, at: number, route: number, name: EventName, warning: number, policy: Policy) {
  const plan = (): Loadout => {
    const gear = defaultPlan()
    if (policy === 'archer') gear.weapon = 'bow'
    if (policy === 'plate') gear.armor = 'plate'
    if (policy === 'greatsword' || policy === 'spear' || policy === 'axes') gear.weapon = policy
    return gear
  }
  const game = new Battle(40, 1, { plans: [plan(), plan()], seed, growth: true })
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
      t.era = MILESTONES.findLastIndex((x) => x <= sec)
      for (let i = 0; i < 30; i++) b.supply.tick(s)
      for (const u of b.units(s))
        if (u.slot >= survivors && u.hp) {
          Object.assign(u, { x: entry[s].x, y: entry[s].y + (route ? -190 : 190), hp: 0 })
          game.fallen(u)
        }
      b.muster!.settle(s)
    }
    game.fx.length = 0
  }
  const posts = SIDES.map((s) => {
    const village = b.sites[s],
      h = game.heroes[s]
    village.owner = s
    const post = b.land.add(s, s, 'barracks', economicPoint(village, 0, false, s), true)
    Object.assign(h, { x: opposite(1160, s), y: 994 })
    game.army.command(h, 'hold', game.tick)
    const line = b.units(s).filter((u) => u.hp)
    assert.equal(line.length, survivors)
    let index = 0
    for (const [kind, n] of doctrine(b.teams[s], 0, line.length, false))
      for (let j = 0; j < n; j++) b.train(line[index++], kind)
    for (const [i, u] of line.entries()) {
      u.x = h.x + sign(s) * (43 - (i >> 2) * 24)
      u.y = h.y + ((i % 4) - 1.5) * 22
    }
    return post
  })
  game.army.refreshRoster(b)
  b.wild.schedule(name, warning, route)
  return { game, b, posts }
}

function trial(seed: number, at: number, route: number, name: EventName, policy: Policy, attacker: Side = 0) {
  const warning = localEncounter(name) ? 8 : 12
  const { game, b, posts } = depleted(seed, at, route, name, warning, policy)
  const event = b.event!,
    size = threatSize(game, event)
  const watch = structuredClone(event)
  let packets = 0
  const start = game.tick,
    elapsed = () => seconds(game.tick - start)
  const seats = SIDES.map((s) => ({
    s,
    plan: policy === 'raid' && s !== attacker ? 'intercept' : policy,
    before: { ...b.teams[s].muster! },
    stock: game.army.reserves[s],
    converted: 0,
    maxBites: 0,
    downed: false,
    retreat: false,
    shelters: 0,
    outages: 0,
    alarmsAway: 0,
    firstAlarm: -1,
    restored: -1,
    heroLow: game.heroes[s].hp,
    peakFoes: 0,
    offscreen: [0, 0, 0],
    firstDown: -1,
    mobHits: 0,
    mobDamage: 0,
    zombieDamage: 0,
    callerDamage: 0,
    hurtBy: '',
    dodged: 0,
    pushed: 0,
    action: -1,
    heroHit: -1,
    callerKill: -1,
    callers: 0,
    stationed: false,
    npcDamage: 0,
    raidDamage: 0,
    villageTicks: 0,
    homeTicks: 0,
    offlineTicks: 0,
    yardTicks: 0,
  }))
  const open = b.disruption.open.bind(b.disruption)
  b.disruption.open = (...args) => {
    const [p, by] = args
    const before = b.teams[p.owner].raids?.[0]
    open(...args)
    const after = b.teams[p.owner].raids?.[0]
    if (by === -1 && event.active && b.event === event && after && before !== after) {
      seats[p.owner].outages++
      if (dist2(game.heroes[p.owner], p) > 580 ** 2) seats[p.owner].alarmsAway++
      for (const [j, zoom] of [0.58, 0.95, 1.88].entries())
        if (outside(game.heroes[p.owner], p, zoom)) seats[p.owner].offscreen[j]++
    }
  }
  const hurt = game.hitHero.bind(game)
  game.hitHero = (...args) => {
    const [h, from] = args,
      hp = h.hp,
      controlled = !h.back
    const result = hurt(...args)
    if (controlled && hp > h.hp) {
      const d = seats[h.side],
        kind = 'kind' in from ? String(from.kind) : 'other'
      if (!h.hp && d.firstDown < 0) {
        d.firstDown = elapsed()
        d.hurtBy = kind
      }
      if ('id' in from) {
        d.mobHits++
        d.mobDamage += hp - h.hp
        if (kind === 'zombie') d.zombieDamage += hp - h.hp
        if (kind === 'caller') d.callerDamage += hp - h.hp
      }
    }
    if (h.act === 'dash' && result === 'miss') seats[h.side].dodged++
    return result
  }
  const loss = b.wild.loss.bind(b.wild),
    strike = b.wild.damage.bind(b.wild),
    hit = b.land.hit.bind(b.land)
  b.wild.loss = (u) => {
    const before = b.creatures.length
    loss(u)
    seats[u.side].converted += b.creatures.length - before
  }
  b.wild.damage = (...args) => {
    const [mob, , s, , hero] = args,
      seat = seats[s]
    const before = mob.hp,
      killed = strike(...args)
    if (hero && before > mob.hp && seat.heroHit < 0) seat.heroHit = elapsed()
    if (killed && mob.kind === 'caller') {
      seat.callers++
      if (seat.callerKill < 0) seat.callerKill = elapsed()
    }
    return killed
  }
  b.land.hit = (...args) => {
    const [post, , by] = args,
      hp = post.hp
    hit(...args)
    if (post === posts[post.owner] || post.kind === 'yard')
      seats[post.owner][by === -1 ? 'npcDamage' : 'raidDamage'] += hp - post.hp
  }

  function respond(d: (typeof seats)[number]) {
    const { s } = d,
      h = game.heroes[s],
      post = posts[s]
    const plan = kit.some((k) => k === d.plan) ? 'intercept' : d.plan
    if (plan === 'ignore' || game.tick < start + 60) return
    const cmd = neutral()
    if (b.event !== event || !h.hp) return game.input(s, cmd)
    if (d.action < 0) {
      d.action = elapsed()
      if (plan === 'protect' || (name !== 'blood' && plan === 'intercept')) cmd.order = 'follow'
    }
    if (plan === 'protect' && !d.stationed && dist2(h, post) < 80 ** 2) {
      cmd.order = 'hold'
      d.stationed = true
    }
    const marker = event.points[s] ?? event.points[0] ?? post
    if (plan === 'raid' && !online(posts[foe(s)])) d.retreat = true
    const local = b.creatures.filter((m) => m.hp && (m.kind === 'overlord' || (MID.x - m.x) * sign(s) > 0))
    if (plan === 'skirt' || plan === 'archer') {
      // Approach from the back of a horde. Dodge through its front, then
      // turn toward its caller and attack by hand. No extra era, troops,
      // equipment, stamina or immunity. A takeover retains its actual kit.
      const caller = local.filter((m) => m.kind === 'caller').sort((a, c) => dist2(h, a) - dist2(h, c))[0]
      const target =
        caller ??
        (event.active
          ? post
          : {
              x: marker.x - 150 * sign(s),
              y: marker.y + (marker.y < MID.y ? -95 : 95),
            })
      const ranged = !!caller && h.weapon === 'bow' && !h.back
      const dist = Math.sqrt(dist2(h, target))
      let angle = facing(h, waypoint(h, target, b.freeze))
      let walk = dist > (caller ? (ranged ? 211 : 31) : event.active ? 65 : 18)
      const mob = local.filter((m) => m.kind === 'zombie' && dist2(h, m) < 86 ** 2)
      if (ranged && dist < 163) {
        angle += Math.PI
        walk = true
      }
      const threat = b.zones.find(
        (z) => z.owner === -1 && z.left < 0.25 && Math.hypot(h.x - z.tx, h.y - z.ty) < z.radius + 10,
      )
      if (threat || mob.length >= 4) {
        const toward = mob.reduce((a, m) => ({ x: a.x + m.x - h.x, y: a.y + m.y - h.y }), { x: 0, y: 0 })
        const sideways =
          angle + ((toward.x * Math.sin(angle) > toward.y * Math.cos(angle) ? 1 : -1) * Math.PI) / 2
        if (dist < 110 || ranged) angle = sideways
        walk = true
        if (!h.dash && h.stamina > 40) cmd.press = Button.dash
      } else if (dist > 420 && !h.dash && h.stamina > 80) cmd.press = Button.dash
      if (walk) {
        cmd.dx = Math.cos(angle)
        cmd.dy = Math.sin(angle)
      }
      cmd.aim = facing(h, target)
      cmd.auto = !caller || !!h.back
      if (caller && !cmd.press && h.act === 'idle' && !h.back) {
        if (!h.bash && dist < 69) {
          cmd.press = Button.bash
          d.pushed++
        } else if (dist < (ranged ? 258 : 57)) cmd.press = Button.attack
      }
      return game.input(s, cmd)
    }
    const target =
      plan === 'raid'
        ? d.retreat
          ? undefined
          : posts[foe(s)]
        : local
            .filter((m) =>
              plan === 'intercept' ? name !== 'blood' || m.kind === 'caller' : dist2(post, m) < 250 ** 2,
            )
            .sort((a, c) => dist2(h, a) - dist2(h, c))[0]
    let goal =
      target ??
      (plan === 'intercept' && !event.active
        ? { x: marker.x - 55 * sign(s), y: marker.y + (route ? 40 : -40) }
        : post)
    // Stay clear of a fixed vent. A moving storm needs a fresh decision
    // every warning. A merchant has goods, and no attackers to intercept.
    if (plan === 'intercept' && name === 'merchant') goal = marker
    if (plan === 'intercept' && name === 'eruption') goal = post
    if (plan === 'intercept' && name === 'storm') {
      const danger = b.zones.find((z) => z.owner === -1 && Math.hypot(h.x - z.tx, h.y - z.ty) < z.radius + 95)
      if (danger) goal = { x: h.x + (h.x > danger.tx ? 140 : -140), y: h.y + (h.y > danger.ty ? 120 : -120) }
      else goal = post
    }
    const move = facing(h, waypoint(h, goal, b.freeze)),
      distance = Math.sqrt(dist2(h, goal))
    if (distance > (plan === 'raid' || (!target && goal === post) ? 61 : target ? 34 : 12)) {
      cmd.dx = Math.cos(move)
      cmd.dy = Math.sin(move)
    }
    cmd.aim = facing(h, goal)
    cmd.auto = true
    if (plan === 'raid' && target && distance < 92) cmd.held = Button.attack
    else if (
      d.plan === 'heavy' &&
      target &&
      distance < 86 &&
      !h.back &&
      (h.stamina >= 25 || h.act === 'windup')
    )
      cmd.held = Button.attack
    else if (target && distance < 64 && !h.bash) cmd.press = Button.bash
    else if (distance > 260 && !h.dash && h.stamina > 65) cmd.press = Button.dash
    game.input(s, cmd)
  }

  // A common horizon even when the callers die early. The next event's
  // 12s quiet and minimum 7s warning must not spill into this comparison.
  let finish = 0,
    peak = 0
  while (game.outcome === null && game.tick < start + (warning + event.duration + 18) * 60) {
    if (game.tick % 6 === 0) for (const d of seats) respond(d)
    game.advance()
    if (!finish && b.event !== event) finish = game.tick
    assert(!b.event?.active || b.event === event)
    if (game.tick % 60 === 0 || game.tick === finish) {
      const pair = packSeats(game)
      for (const packet of pair) {
        const v = unpack(packet).basin!
        packets++
        if (!finish) {
          assert.equal(v.event!.name, watch.name)
          assert.equal(v.event!.serial, watch.serial)
          assert.equal(v.event!.stage, watch.stage)
          assert.deepEqual(v.event!.points, watch.points)
          assert.equal(v.event!.active, event.active)
        } else for (const i of SIDES) assert.deepEqual(v.teams[i].aftermath, b.teams[i].aftermath)
        peak = Math.max(peak, packet.byteLength)
      }
    }
    game.fx.length = 0
    for (const d of seats) {
      const s = d.s
      d.maxBites = Math.max(d.maxBites, b.bites.filter((q) => q.side === s).length)
      if (activity(b.sites[s].evacuation, game.tick) !== 'productive') d.villageTicks++
      if (activity(b.teams[s].evacuation, game.tick) !== 'productive') d.homeTicks++
      if (!online(posts[s])) d.offlineTicks++
      if (!b.has(s, 'yard')) d.yardTicks++
      if (game.heroes[s].back) d.downed = true
      d.heroLow = Math.min(d.heroLow, game.heroes[s].slot < 0 ? game.heroes[s].hp : 0)
      if (!finish && event.active) {
        const started = start + warning * 60
        if ((b.teams[s].evacuation?.start ?? -1) >= started) d.shelters |= 1
        for (const [i, p] of b.sites.entries())
          if (p.owner === s && (p.evacuation?.start ?? -1) >= started) d.shelters |= 2 << i
        if (d.shelters && d.firstAlarm < 0) d.firstAlarm = elapsed()
        if (game.tick % 30 === 0) d.peakFoes = Math.max(d.peakFoes, b.creatures.filter((m) => m.hp).length)
      }
      if (d.firstAlarm >= 0) {
        if (b.teams[s].evacuation || b.sites.some((p) => p.owner === s && p.evacuation)) d.restored = -1
        else if (d.restored < 0) d.restored = elapsed()
      }
    }
  }
  for (const d of seats) {
    const { s, before, villageTicks, homeTicks, offlineTicks, yardTicks, ...stats } = d
    const m = b.teams[s].muster!,
      left = game.army.count(game.heroes[s])
    assert.equal(left, m.entered + m.paid - m.losses)
    assert.equal(game.camps[s], CAMP_HP)
    const report = b.teams[s].aftermath!
    assert.equal(report.name, name)
    assert.equal(report.at, finish)
    assert.equal(report.turned, d.converted)
    assert.equal(report.outages, d.outages)
    assert.equal(report.shelters, d.shelters)
    console.log(
      JSON.stringify({
        seed,
        at,
        size,
        route,
        name,
        warning,
        policy,
        s,
        elapsed: elapsed(),
        clear: seconds(finish - start),
        peak,
        packets,
        saved: report.saved,
        ...stats,
        survivors,
        losses: m.losses - before.losses,
        left,
        first: m.entered - before.entered,
        paid: m.paid - before.paid,
        village: seconds(villageTicks),
        home: seconds(homeTicks),
        offline: seconds(offlineTicks),
        yard: seconds(yardTicks),
        stillOut: !!(b.sites[s].evacuation || b.teams[s].evacuation),
      }),
    )
  }
}

const draws = process.argv[4] === 'all' ? EVENTS : ((process.argv[4] ?? 'blood').split(',') as EventName[])
const group = process.argv[5]
assert(group === undefined || ((group === 'hunters' || group === 'kit') && draws.join() === 'blood'))
for (const name of draws) assert(EVENTS.includes(name))
for (const name of draws)
  for (const [i, seed] of (process.argv[2] ?? '127,377').split(',').map(Number).entries())
    for (const at of (process.argv[3] ?? '155,335,565').split(',').map(Number))
      for (const policy of group === 'hunters' ? hunters : group === 'kit' ? kit : policies) {
        trial(seed, at, i % 2, name, policy)
        if (policy === 'raid') trial(seed, at, i % 2, name, policy, 1)
      }
