import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { PLAN_TICKS, RAID_RETURN, SHARES, type Assignment, type MissionPlan } from '../src/game/content'
import { legalPayload, type Packet } from '../src/game/delivery'
import { FERRY_SITE, seats } from '../src/game/ferry'
import { choices, economicPoint, expectPlot, PIERS, worksOrder } from '../src/game/map'
import { planMission, previewMission, retreatAt, retreatWarning, sameMission } from '../src/game/mission'
import { SIDES, foe, neutral, type Side } from '../src/game/model'
import { recordPositions, reviewedDistance } from '../src/game/reviewPositions'
import { rosterDistance } from '../src/game/selection'
import { sendSquad, updateSquads } from '../src/game/squads'
import { cleanInput, pack, packSeats, unpack } from '../src/game/wire'
import { previewOrder } from '../src/tactics'
import { field } from './fixture'

function shore(s: Side = 0, size: 40 | 100 | 250 = 100) {
  const f = field(size)
  const { b, game } = f
  const team = b.teams[s],
    units = b.units(s)
  const flag = b.sites[FERRY_SITE]
  flag.owner = s
  const post = b.buildings.find((p) => p.owner === foe(s) && p.kind === 'yard')!
  const hero = game.heroes[s]
  const group = () => units.filter((u) => u.group === 1).map((u) => u.slot)
  const frame = () => unpack(pack(game, s))
  const plan = (route: MissionPlan['route'] = 'ferry') =>
    previewMission(frame(), s, post, 1, 15, 'send', route)
  const apply = (order: Assignment) => sendSquad(b, hero, order, 0)
  return { ...f, s, team, flag, units, post, hero, group, frame, plan, apply }
}

const packet = (order: Assignment, life: number, tick: number): Packet => ({
  id: 1,
  round: 1,
  tick,
  life,
  sample: 1,
  cmd: { ...neutral(), dispatch: order },
})
const admissible = (order: Assignment) => {
  const cmd = { ...neutral(), dispatch: order }
  return legalPayload(cmd, cleanInput(cmd), 1)
}

for (const s of SIDES) {
  for (const route of ['walk', 'ferry'] as const) {
    test('M admits the exact paired expedition once · ' + route + ' · bank ' + s, () => {
      const { game, team, b, hero, plan, post, tick, group, frame } = shore(s)
      const p = plan(route)
      assert(!p.blocked && p.passage && !p.passage.reason)
      const other = plan(route === 'walk' ? 'ferry' : 'walk')
      assert.equal(other.order.plan!.party, p.order.plan!.party)
      assert.deepEqual(p.order, planMission(b, s, post, 1, 15, 'send', route).order)
      assert.equal(previewMission(frame(), s, post).route, 'walk')
      const message = packet(p.order, hero.life, game.tick)
      const clean = cleanInput(message.cmd)
      assert(clean && legalPayload(message.cmd, clean, 1))
      assert(game.receive(s, message, clean))
      assert(!game.receive(s, { ...message, retry: true }, clean))
      tick()
      assert.deepEqual(game.seats[s].ack.recent, [[1, game.tick, route === 'walk' ? 'ok' : 'ferryGo']])
      assert.deepEqual(group(), p.passage.ids)
      const q = team.squads[0]!
      assert.equal(q.left, p.units.length)
      assert.equal(team.sailing, route === 'walk' ? 0 : 1)
      if (route === 'walk') {
        assert.equal(q.mission, 'raid')
        assert.equal(q.postSerial, post.serial)
      } else {
        assert.equal(q.mission, 'guard')
        assert.equal(q.x, PIERS[s].x)
        assert.equal(q.landingTarget, b.buildings.indexOf(post))
        const views = packSeats(game).map((data) => unpack(data).basin!.teams[s].squads[0]!)
        assert.equal(views[s].landingSerial, post.serial)
        assert.equal(views[foe(s)].landingSerial, undefined)
      }
    })
  }

  test('M retargets the complete eligible pier guard in place, never a different squad · ' + s, () => {
    const { b, hero, group, plan, team, frame, apply, post } = shore(s)
    sendSquad(b, hero, { ...PIERS[s], slot: 1, share: 15 }, 0)
    const ids = group()
    assert.equal(ids.length, 15)
    assert.equal(previewMission(frame(), s, post, 2).passage?.reason, 'party')
    const p = plan()
    assert(!p.blocked)
    assert.equal(p.order.op, 'retarget')
    assert.deepEqual(p.passage!.ids, ids)
    apply(p.order)
    assert.deepEqual(group(), ids)
    assert.equal(team.sailing, 1)
    assert.equal(team.squads.filter(Boolean).length, 1)
    const cancel = previewMission(frame(), s, hero, 1, 15, 'recall')
    assert.equal(cancel.order.op, 'recall')
    apply(cancel.order)
    assert.equal(team.sailing, 0)
    assert.equal(team.squads[0]?.mission, 'return')
  })
}

const races: Record<string, (f: ReturnType<typeof shore>, chosen: number) => void> = {
  'replacement with the same role': ({ post }) => {
    post.serial!++
  },
  'owner change': ({ post }) => {
    post.owner = 0
  },
  'moved endpoint': ({ post }) => {
    post.x += 8
  },
  'upgrade retained the same serial': ({ post }) => {
    post.kind = 'training'
  },
  'production stopped': ({ post }) => {
    post.down = 4
  },
  'new nearer producer': ({ b }) => {
    b.sites[5].owner = 1
    b.land.add(1, 5, 'barracks', economicPoint(b.sites[5], 0, false, 1), true)
  },
  'pier recaptured': ({ flag }) => {
    flag.raisedAt = 1
  },
  'pier lost': ({ flag }) => {
    flag.owner = 1
  },
  'pier contested': ({ flag }) => {
    flag.contested = true
  },
  'ice changed': ({ b }) => {
    b.freeze = true
  },
  'breach changed': ({ b }) => {
    b.buildings.find((p) => p.kind === 'bastion')!.hp = 0
  },
  'crew selection': ({ team }, i) => {
    team.crew = i
  },
  'role changed': ({ units }, i) => {
    units[i].kind = 'cavalry'
  },
  'different available party of the same size': ({ units }, i) => {
    units[i].stun = 1
  },
  'expired route': ({ game }) => {
    game.tick = PLAN_TICKS + 1
  },
}

for (const [name, change] of Object.entries(races)) {
  test('M never silently substitutes a route or a soldier after ' + name, () => {
    for (const route of ['walk', 'ferry'] as const) {
      const f = shore()
      const p = f.plan(route)
      assert(!p.blocked)
      change(f, p.passage!.ids[0])
      f.apply(p.order)
      assert.equal(f.team.note, 'changedMission')
      assert.equal(f.team.sailing, 0)
      assert.deepEqual(f.group(), [])
      assert(!f.team.squads.some(Boolean))
    }
  })
}

test('M receipts enforce the age of the reviewed frame as well as packet freshness', () => {
  for (const age of [-1, PLAN_TICKS - 1, PLAN_TICKS + 1]) {
    const { game, plan, hero, group, tick } = shore()
    const { order } = plan()
    if (age < 0) order.plan!.at = 1
    else game.tick = age
    const p = packet(order, hero.life, game.tick)
    game.receive(0, p, cleanInput(p.cmd))
    tick()
    const expected = age === PLAN_TICKS - 1 ? 'ferryGo' : 'expiredOrder'
    assert.equal(game.seats[0].ack.recent[0][2], expected)
    assert.equal(group().length, expected === 'ferryGo' ? 15 : 0)
  }
})

test('M validates the nested command schema without accepting selectors, payloads or mixed decisions', () => {
  const { plan, apply, group } = shore()
  const { order } = plan()
  assert(admissible(order))
  const bad = (patch: object) => ({ ...order, plan: { ...order.plan!, ...patch } })
  for (const patch of [
    { at: -1 },
    { at: 72001 },
    { terrain: NaN },
    { terrain: 2 ** 32 },
    { endpoint: 0.25 },
    { posture: 1 << 14 },
    { landing: 72001 },
    { party: 'all!' },
    { party: 'a' },
    { party: '001'.repeat(301) },
    { party: [0, 1, 2] },
    { slots: [0, 1, 2] },
    { speed: 300 },
    { route: 'teleport' },
  ])
    assert(!admissible(bad(patch)))
  for (const patch of [
    { op: 'reinforce' },
    { op: 'recall' },
    { op: 'send' },
    { review: undefined },
    { slot: undefined },
    { stamp: 1 },
    { share: 30 },
    { share: undefined },
  ] as const)
    assert(!admissible({ ...order, ...patch }))
  assert.equal(cleanInput({ ...neutral(), pin: true, dispatch: order }), null)
  for (const patch of [{ party: '000' }, { endpoint: 0 }, { posture: 0 }]) {
    const forged = bad(patch)
    assert(admissible(forged))
    apply(forged)
    assert.deepEqual(group(), [])
  }
})

test('M rejects a waiting crossing when a large guard or a crew member cannot fit', () => {
  const { b, hero, plan, group, units } = shore(0, 250)
  assert.equal(plan().units.length, seats)
  sendSquad(b, hero, { ...PIERS[0], slot: 1, share: 15 }, 0)
  const ids = group()
  assert(ids.length > seats)
  assert.equal(plan().blocked, 'crossing')
  for (const i of ids.slice(seats)) units[i].group = 0
  units[ids[0]].stun = 1
  assert.equal(plan().blocked, 'crossing')
})

test('M keeps a 300-member assignment within the room input limit', () => {
  const { b, team, hero, post, units } = shore(0, 250)
  // Synthetic worst case after repeated reinforcement. No simulation step.
  sendSquad(b, hero, { ...PIERS[0], slot: 1 }, 0)
  for (const u of units) {
    u.hp = 1
    u.group = 1
  }
  team.squads[0]!.start = team.squads[0]!.left = units.length
  const p = planMission(b, 0, post, 1, 50)
  assert(!p.blocked)
  assert.equal(p.units.length, 300)
  assert(admissible(p.order))
  const cmd = packet(p.order, 72000, 72000)
  const raw = JSON.stringify({
    type: 'input',
    ...cmd,
    sample: 2147483647,
    id: 2147483647,
    retry: true,
    cmd: {
      ...cmd.cmd,
      dx: Math.SQRT1_2,
      dy: -Math.SQRT1_2,
      ground: { x: 3000, y: 1250 },
      aim: -Math.PI,
      held: 3,
      press: 63,
    },
  })
  assert(Buffer.byteLength(raw) <= 1536, 'largest receipt is ' + Buffer.byteLength(raw) + ' bytes')
})

for (const size of [40, 100, 250] as const) {
  test('M and T preview the same ordinary shares, reserves and pinned rear line · ' + size, () => {
    for (const share of SHARES) {
      const { frame, units, team, apply, group, b } = shore(0, size)
      team.pin = { x: 550, y: 930 }
      team.crew = 5
      b.train(units[2], 'archer')
      units[7].stun = 2
      const f = frame(),
        point = b.sites[2]
      const p = previewMission(f, 0, point, 1, share)
      const t = previewOrder(f, 0, point, 1, share)
      assert(!p.blocked && !t.order.plan)
      assert.equal(p.goal.mission, 'capture')
      assert.equal(p.route, 'land')
      assert.deepEqual(p.units, t.units)
      assert.equal(p.remaining + p.units.length, size)
      const expected = p.units.map((u) => f.armies[0].indexOf(u)).sort((a, b) => a - b)
      apply(p.order)
      assert.deepEqual(group(), expected)
      for (const i of [2, 5, 7]) assert.equal(units[i].group, 0)
    }
  })
}

test('M tracks ground shortfall, capture, reinforcement, guard persistence and explicit return', () => {
  const { b, hero, game, team, frame, apply, group, units } = shore(0, 40)
  const site = b.sites[2]
  team.ground = 40
  for (const u of units.slice(0, 39)) u.stun = 1
  const p = previewMission(frame(), 0, site)
  assert.equal(p.needed, 3)
  assert.equal(p.ground, 1)
  apply(p.order)
  const q = team.squads[0]!
  const first = group()
  for (const u of units) u.stun = 0
  Object.assign(units[first[0]], { x: site.x, y: site.y })
  updateSquads(b, 0)
  assert.equal(q.state, 'short')
  const reinforce = previewMission(frame(), 0, site, 1, 30, 'reinforce')
  assert(reinforce.ground >= reinforce.needed)
  apply(reinforce.order)
  assert.equal(q.left, first.length + reinforce.units.length)
  const combined = group()
  apply(reinforce.order)
  assert.deepEqual(group(), combined)
  assert.equal(team.note, 'changedMission')
  site.owner = 0
  site.raisedAt = ++game.tick
  updateSquads(b, 0)
  assert.equal(q.mission, 'guard')
  assert(!sameMission(reinforce, previewMission(frame(), 0, site, 1, 30, 'reinforce')))
  for (const i of combined.slice(1)) units[i].hp = 0
  game.tick += RAID_RETURN.after + 1
  updateSquads(b, 0)
  assert.equal(q.mission, 'guard')
  assert.equal(q.left, 1)
  const recall = previewMission(frame(), 0, hero, 1, 15, 'recall')
  apply(recall.order)
  assert.equal(team.squads[0]?.mission, 'return')
  assert.equal(previewMission(frame(), 0, hero, 1, 15, 'reinforce').blocked, 'returning')
})

test('M retargets a march, keeps other squads, and refuses a stale order to a reused slot', () => {
  const { b, game, team, frame, apply, group } = shore()
  const point = { x: 718, y: 1216 }
  const first = previewMission(frame(), 0, point)
  assert.equal(first.goal.site, -1)
  assert.equal(first.goal.mission, 'guard')
  apply(first.order)
  const members = group()
  for (const i of [1, 2]) apply(previewMission(frame(), 0, b.sites[i]).order)
  assert.equal(previewMission(frame(), 0, b.sites[0]).blocked, 'slot')
  const change = previewMission(frame(), 0, b.sites[0], 1)
  const stale = previewMission(frame(), 0, point, 1, 15, 'recall')
  assert.equal(change.order.op, 'retarget')
  game.tick++
  apply(change.order)
  assert.deepEqual(group(), members)
  apply(stale.order)
  assert.equal(team.note, 'noSquad')
  assert.deepEqual(
    team.squads.map((q) => q?.site),
    [0, 1, 2],
  )
})

test('A raid signals retreat one loss before the threshold, waits three seconds and returns', () => {
  const { b, game, team, group, apply, plan, units } = shore()
  apply(plan('walk').order)
  const q = team.squads[0]!
  assert.equal(retreatAt(q), 4)
  assert(!retreatWarning(q, game.tick))
  const chosen = group()
  for (const i of chosen.slice(5)) units[i].hp = 0
  updateSquads(b, 0)
  assert(retreatWarning(q, game.tick))
  units[chosen[4]].hp = 0
  game.tick = q.ordered + RAID_RETURN.after
  updateSquads(b, 0)
  assert.equal(q.mission, 'raid')
  game.tick++
  updateSquads(b, 0)
  assert.equal(q.mission, 'return')
  assert.equal(q.state, 'returning')
  assert.equal(team.squadNews?.event, 'overrun')
  assert(!retreatWarning(q, game.tick))
  for (const i of group()) {
    units[i].x = game.heroes[0].x
    units[i].y = game.heroes[0].y
  }
  game.tick++
  updateSquads(b, 0)
  assert.equal(team.squads[0], null)
  assert.equal(team.squadNews?.event, 'overrun')
})

for (const s of SIDES) {
  for (const local of [false, true]) {
    test((local ? 'F' : 'B') + ' pins a producer or explicit landing guard before boarding · ' + s, () => {
      for (const change of ['new target', 'replacement', 'loss'] as const) {
        const { b, hero, flag, post, team, group } = shore(s)
        Object.assign(hero, PIERS[s])
        if (change === 'new target') post.hp = 0
        const reviewed = () => {
          const p = choices(b, s).find((p) => p.action === 'sail' && p.x === PIERS[s].x)!
          const cmd = local
            ? { ...neutral(), interact: true, expect: expectPlot(b, p) }
            : { ...neutral(), works: worksOrder(b, FERRY_SITE, 'sail') }
          const clean = cleanInput(cmd)
          assert(clean && legalPayload(cmd, clean, 1))
          return clean
        }
        const stale = reviewed()
        const target = change === 'new target' ? -1 : b.buildings.indexOf(post)
        assert.equal(stale.works?.slot ?? stale.expect?.landing, target)
        if (change === 'loss') post.hp = 0
        else if (change === 'new target') post.hp = post.max
        else post.serial!++
        b.command(hero, stale, 0)
        assert.equal(team.note, 'changedSite')
        assert.equal(team.sailing, 0)
        assert.deepEqual(group(), [])
        b.command(hero, reviewed(), 0)
        assert.equal(team.sailing, 1)
        assert.equal(team.squads[0]?.landingTarget, post.hp ? b.buildings.indexOf(post) : -1)
        assert.equal(team.squads[0]?.landingSerial, post.hp ? post.serial : undefined)
        assert.equal(flag.owner, s)
      }
    })
  }
  test('F at the ferry flag pins its home departure bank, even with an empty landing · ' + s, () => {
    const { b, hero, post, flag, team } = shore(s)
    post.hp = 0
    Object.assign(hero, { x: flag.x, y: flag.y })
    const plot = choices(b, s).find((p) => p.action === 'sail' && p.x === flag.x)!
    const expect = expectPlot(b, plot)
    assert.equal(expect.pier, s)
    assert.equal(expect.landing, -1)
    assert.equal(expect.serial, 0)
    const cmd = { ...neutral(), interact: true, expect }
    for (const patch of [{ landing: -2 }, { landing: 0 }, { serial: 1 }, { pier: 2 }, { pier: undefined }])
      assert(!cleanInput({ ...cmd, expect: { ...expect, ...patch } } as never))
    Object.assign(hero, PIERS[foe(s)])
    b.command(hero, cmd, 0)
    assert.equal(team.note, 'changedSite')
    assert.equal(team.sailing, 0)
  })
}

for (const s of SIDES) {
  for (const via of ['walk', 'ferry'] as const) {
    test('A delayed ' + via + ' command keeps the exact reviewed members after movement · ' + s, () => {
      const { game, hero, units, frame, group, plan, team, tick } = shore(s)
      const p = plan(via),
        ids = p.passage!.ids
      const near = units[ids[0]],
        far = units.find((u) => u.hp && !ids.includes(u.slot))!
      const x = near.x,
        y = near.y
      near.x = far.x
      near.y = far.y
      far.x = x
      far.y = y
      game.tick += 6
      assert.notDeepEqual(plan(via).passage!.ids, ids)
      const raw = packet(p.order, hero.life, 0)
      assert(game.receive(s, raw, cleanInput(raw.cmd)))
      tick()
      assert.deepEqual(group(), ids)
      assert.equal(team.sailing, via === 'ferry' ? 1 : 0)
      assert.deepEqual(
        frame().armies[s].flatMap((u, i) => (u.group ? [i] : [])),
        ids,
      )
    })
  }
}

test('Historical ordering never restores eligibility or a lost pier, regardless of packet delay', () => {
  const changes: Record<string, (f: ReturnType<typeof shore>, i: number) => void> = {
    ...races,
    'wrong bank': ({ units }, i) => {
      units[i].x = PIERS[1].x
    },
    'air role': ({ units }, i) => {
      units[i].kind = 'fireDrake'
    },
    'no longer alive': ({ units }, i) => {
      units[i].hp = 0
    },
    'assigned elsewhere': ({ units }, i) => {
      units[i].group = 2
    },
  }
  for (const [label, change] of Object.entries(changes)) {
    const f = shore(),
      p = f.plan()
    f.game.tick += 6
    change(f, p.passage!.ids[0])
    f.apply(p.order)
    assert.equal(f.team.note, 'changedMission', label)
    assert.equal(f.team.sailing, 0, label)
    assert.deepEqual(f.group(), [], label)
  }
})

test('Review history belongs to one battle, retains at most 121 rows and never changes packet contents', () => {
  const { game, left } = field(250)
  const a = pack(game),
    b = pack(game)
  assert.deepEqual(a, b)
  const rows = new Set<Uint16Array>()
  for (let i = 0; i < 3 * (PLAN_TICKS + 1); i++) {
    game.tick = i
    rows.add(recordPositions(game)!)
  }
  assert.equal(rows.size, PLAN_TICKS + 1)
  assert.equal(
    [...rows].reduce((n, row) => n + row.byteLength, 0),
    290400,
  )
  const at = game.tick
  packSeats(game)
  const original = rosterDistance(left[0], PIERS[0])
  left[0].x += 70
  game.tick += PLAN_TICKS
  assert.equal(reviewedDistance(game, 0, at)(left[0], PIERS[0]), original)
  const next = field(250).game
  next.tick = game.tick
  assert(!rows.has(recordPositions(next)!))
  const live = rosterDistance(left[0], PIERS[0])
  assert.notEqual(original, live)
  assert.equal(reviewedDistance(next, 0, at)(left[0], PIERS[0]), live)
  game.tick++
  packSeats(game)
  assert.equal(reviewedDistance(game, 0, at)(left[0], PIERS[0]), live)
  assert.equal(recordPositions(new Battle(0)), undefined)
})
