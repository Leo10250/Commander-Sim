import { test } from 'node:test'
import assert from 'node:assert/strict'
import { field } from './fixture'
import { type Destination } from '../src/game/content'
import {
  boardingQuorum,
  boardingRange,
  crossingPlan,
  FERRY_SITE,
  holdLimit,
  seats,
  updateCrossing,
} from '../src/game/ferry'
import { economicPoint, FROST, PIERS, stronghold } from '../src/game/map'
import { planMission } from '../src/game/mission'
import { dist2, FIELD, foe, MID, SIDES, sign, type Side } from '../src/game/model'
import { layout } from '../src/game/rampart'
import { passage, RouteAtlas, routeKey } from '../src/game/routes'
import { reserved, sendSquad } from '../src/game/squads'
import { pack, unpack } from '../src/game/wire'
import { waterRoute } from '../src/view/routeText'
import { language, zh } from '../src/i18n'

function shore(s: Side, size: 40 | 100 | 250 = 100, seed = 351) {
  const f = field(size, {}, undefined, seed)
  const { b } = f
  b.creatures = []
  b.sites[FERRY_SITE].owner = s
  const e = foe(s)
  const units = b.units(s)
  for (const [i, u] of units.entries()) {
    u.x = PIERS[s].x + ((i % 10) - 5) * 8
    u.y = PIERS[s].y + (Math.floor(i / 10) - 5) * 8
  }
  const post = b.buildings.findIndex((p) => p.kind === 'yard' && p.owner === e)
  const goal: Destination = { ...stronghold(e, 'yard'), post, mission: 'raid', site: -1 }
  // Keep the target in sight without changing who can board at the pier.
  Object.assign(f.game.heroes[s], { x: goal.x, y: goal.y - 180 })
  const plan = () => passage(b, s, units, goal, 1, 15, (u) => reserved(b, u), f.game.heroes[s].slot)
  return { ...f, s, e, units, goal, plan, atlas: new RouteAtlas() }
}

function iceApproach(s: Side, size: 40 | 100) {
  // Seed 28 gives both yards a shortcut over the ice and reachable ferry piers.
  const { b, game, plan, atlas, units, goal } = shore(s, size, 28)
  for (const u of units) Object.assign(u, { x: MID.x - sign(s) * 190, y: FROST })
  const p = plan()
  assert.equal(p.reason, null)
  const run = () => atlas.compare(b, s, goal, p.party, p)
  // Run the real encounter clock while keeping the travelers in place.
  const advance = (steps = 1) => {
    for (let i = 0; i < steps; i++) {
      game.tick += 2
      b.wild.advance()
    }
  }
  const clearIce = () => {
    b.wild.schedule('freeze', 0)
    advance()
    assert.equal(run().walk.risk, 'hostiles')
    for (const m of b.creatures) if (m.kind === 'raider') b.wild.damage(m, m.hp + 1, s, false, true)
    advance()
    assert.equal(b.event?.remaining, 0)
  }
  return { b, run, advance, clearIce }
}

for (const s of SIDES) {
  test('walk and ferry must share a living ground party and production target, bank ' + s, () => {
    const { b, game, plan, units, goal, atlas, e } = shore(s)
    const p = plan()
    assert.equal(p.reason, null)
    assert.equal(p.slot, 1)
    // The default Home Guard leaves 75 available. A 15% expedition takes 11.
    assert.equal(units.filter((u) => u.hp && u.guard).length, 25)
    assert.equal(p.party.length, 11)
    assert(p.party.every((u) => !u.guard))
    assert.equal(p.quorum, 7)
    assert.deepEqual(p.party, crossingPlan(b, s, units, s, (u) => reserved(b, u)).party)
    assert.equal(p.serial, b.buildings[goal.post].serial)
    const frame = unpack(pack(game, s))
    const fromFrame = passage(frame.basin!, s, frame.armies[s], goal, 1, 15)
    assert.deepEqual(fromFrame.ids, p.ids)
    assert.equal(routeKey(frame.basin!), routeKey(b))
    const { ferry, walk } = atlas.compare(b, s, goal, p.party, p)
    assert(ferry && ferry.total !== undefined && walk.seconds !== undefined)
    assert.equal(ferry.waiting, p.party.length)
    assert.equal(ferry.gather.seconds, 0)
    assert.equal(ferry.board, 4)
    assert.deepEqual(ferry.landing, PIERS[e])
    // On the longer approach, the ferry saves only one second.
    const saving = walk.seconds - ferry.total
    assert(saving > 0)
    assert.equal(ferry.recommended, saving >= 2)
    assert.equal(passage(b, s, units, goal, 2, 15).reason, 'party')
    for (const share of [10, 30, 50] as const) {
      assert.equal(passage(b, s, units, goal, 1, share).reason, 'share')
    }
    const alt = p.party.slice(1).concat(units.find((u) => !p.party.includes(u))!)
    assert.equal(atlas.compare(b, s, goal, alt, p).ferry, undefined)
    const q = b.buildings[goal.post]
    q.serial = p.serial + 1
    assert.equal(atlas.compare(b, s, goal, p.party, p).ferry, undefined)
    q.serial = p.serial
    const id = 4 + e,
      site = b.sites[id]
    Object.assign(site, { owner: e, x: p.landing.x + sign(s) * 420, y: p.landing.y })
    const nearer = b.land.add(e, id, 'barracks', economicPoint(site, 0, false, e), true)
    assert(dist2(nearer, p.landing) < dist2(q, p.landing))
    assert.equal(plan().post, goal.post)
    Object.assign(units.find((u) => u.guard)!, { x: nearer.x, y: nearer.y })
    assert.equal(plan().reason, 'target')
    assert.equal(atlas.compare(b, s, goal, p.party, p).ferry, undefined)
  })

  test('a reused pier guard must fit the boat and be wholly eligible, bank ' + s, () => {
    const { b, game, plan, units } = shore(s, 250)
    assert.equal(plan().party.length, seats)
    sendSquad(b, game.heroes[s], { ...PIERS[s], slot: 1, share: 15 }, 0)
    assert.equal(plan().reason, 'capacity')
    const guard = units.filter((u) => u.group)
    for (const u of guard.slice(seats)) u.group = 0
    assert.equal(plan().reason, null)
    guard[0].stun = 2
    assert.equal(plan().reason, 'party')
    guard[0].stun = 0
    guard[0].hp = 0
    game.heroes[s].slot = guard[0].slot
    assert.equal(plan().reason, 'party')
  })

  test('an unoccupied pier does not imply an empty ship can sail, bank ' + s, () => {
    const { b, plan, atlas, units, goal } = shore(s, 40)
    const ferry = b.sites[FERRY_SITE]
    ferry.contested = true
    assert.equal(plan().reason, 'contested')
    ferry.contested = false
    ferry.owner = -1
    assert.equal(plan().reason, 'claim')
    ferry.owner = s
    for (const u of units) u.stun = 3
    assert.equal(plan().reason, 'empty')
    for (const u of units) {
      u.stun = 0
      u.y -= 2000
    }
    const p = plan()
    const c = atlas.compare(b, s, goal, p.party, p)
    assert.equal(c.ferry?.waiting, 0)
    assert.equal(p.party.length, 5)
    assert.equal(c.ferry?.quorum, 3)
    assert(c.ferry?.gather.seconds! >= 5)
    assert(!c.ferry?.recommended)
    assert.equal(atlas.compare(b, s, goal, p.party, p), c)
    for (const u of p.party.slice(0, p.quorum)) Object.assign(u, PIERS[s])
    const d = atlas.compare(b, s, goal, p.party, p)
    assert.notEqual(d, c)
    assert.equal(d.ferry?.waiting, p.quorum)
    assert.equal(d.ferry?.gather.seconds, 0)
    ferry.contested = true
    assert.equal(atlas.compare(b, s, goal, p.party, p).ferry, undefined)
  })

  test('the ferry panel and map agree when three of five can board, bank ' + s, () => {
    const { b, game, units, goal, plan, atlas } = shore(s, 40)
    for (const u of units) u.y -= 600
    const { party } = plan()
    assert.equal(party.length, 5)
    const pier = PIERS[s]
    for (const u of party.slice(0, 2)) Object.assign(u, pier)
    Object.assign(party[2], { x: pier.x, y: pier.y - boardingRange })
    const preview = () => {
      const f = unpack(pack(game, s))
      const panel = crossingPlan(f.basin!, s, f.armies[s])
      const p = passage(f.basin!, s, f.armies[s], goal, 1, 15)
      const { ferry } = atlas.compare(f.basin!, s, goal, p.party, p)
      assert(ferry)
      assert.equal(panel.reason, null)
      return { panel: panel.travel, map: ferry.gather.seconds, waiting: ferry.waiting }
    }
    const short = preview()
    assert.equal(short.waiting, 2)
    assert(short.panel! > 0 && short.map! > 0)
    party[2].y++
    assert.deepEqual(preview(), { panel: 0, map: 0, waiting: 3 })

    const review = planMission(b, s, goal, 1, 15, 'send', 'ferry')
    assert(!review.blocked)
    sendSquad(b, game.heroes[s], review.order, 0)
    game.tick += 2
    updateCrossing(b, s)
    assert(b.teams[s].ferry > 0)
  })

  test('bridge, safe ice, imminent thaw and dry alternative, bank ' + s, () => {
    const { b, run, clearIce, advance } = iceApproach(s, 40)
    const dry = run()
    assert.notEqual(dry.walk.crossing, FROST)
    assert(dry.walk.seconds)
    const road = routeKey(b)
    clearIce()
    assert.notEqual(routeKey(b), road)
    const now = run()
    assert.equal(now.walk.crossing, FROST)
    assert.equal(now.walk.frostLeft, 8)
    assert(now.walk.seconds! < dry.walk.seconds)
    advance(7 * 30)
    const later = run()
    assert.equal(later.walk.risk, 'thaw')
    assert.equal(later.walk.seconds, undefined)
    assert.equal(later.ferry?.recommended, false)
    advance(2 * 30)
    assert.equal(b.freeze, false)
    assert.equal(routeKey(b), road)
    assert.deepEqual(run(), dry)
  })

  test('breach uncertainty, cached gate costs and a legal return path, bank ' + s, () => {
    const { b, plan, atlas, goal, e } = shore(s)
    const p = plan()
    const road = routeKey(b)
    const barrier = b.land.add(e, -1, 'gate', layout(-1, e)!.edges[0], true)
    const sealed = routeKey(b)
    assert.notEqual(sealed, road)
    const run = () => atlas.compare(b, s, goal, p.party, p)
    const siege = run()
    assert.equal(siege.walk.risk, 'breach')
    assert.equal(siege.walk.seconds, undefined)
    assert.equal(siege.ferry?.onward.risk, 'breach')
    assert.equal(siege.ferry?.total, undefined)
    barrier.hp -= 8
    assert.equal(sealed, routeKey(b))
    assert.equal(siege, run())
    barrier.hp = 0.31 * barrier.max
    assert.notEqual(sealed, routeKey(b))
    assert.notEqual(siege, run())
    for (const wall of b.buildings) if (wall.owner === e && wall.span !== undefined) wall.hp = 0
    assert.equal(road, routeKey(b))
    assert(run().walk.seconds! > 0)
    assert.equal(run().walk.risk, undefined)
  })
}

function assemble(s: Side, size: 100 | 250 = 100) {
  const f = shore(s, size)
  const { b, game, goal, units } = f
  const review = planMission(b, s, goal, 1, 15, 'send', 'ferry')
  assert(!review.blocked)
  sendSquad(b, game.heroes[s], review.order, 0)
  const team = b.teams[s],
    q = team.squads[0]!
  assert.equal(team.sailing, 1)
  assert.equal(q.landingSerial, b.buildings[goal.post].serial)
  const party = units.filter((u) => u.group === 1)
  assert.deepEqual(
    party.map((u) => u.slot),
    review.passage!.ids,
  )
  // Isolate 30 Hz boarding checks. No walking between samples.
  const advance = (n = 1) => {
    for (let i = 0; i < n; i++) {
      game.tick += 2
      updateCrossing(b, s)
    }
  }
  return { ...f, team, q, party, advance }
}

for (const s of SIDES) {
  test('quorum starts loading, only eligible ground present at departure crosses, bank ' + s, () => {
    const { team, e, party, q, advance, game } = assemble(s)
    const commander = { ...game.heroes[s] }
    const need = boardingQuorum(party.length)
    for (const u of party.slice(need - 1)) u.y -= 240
    advance(10)
    assert.equal(team.ferry, 0)
    Object.assign(party[need - 1], PIERS[s])
    advance()
    assert(team.ferry > 0)
    // One soldier is incapacitated after loading starts. The stragglers
    // and this soldier keep the squad order but must travel by land.
    party[0].stun = 2
    advance(118)
    assert(team.ferry > 0)
    assert(party.every((u) => dist2(u, PIERS[e]) > boardingRange ** 2))
    advance()
    assert.equal(team.sailing, 0)
    assert.equal(q.mission, 'raid')
    assert.equal(q.left, party.length)
    assert.equal(party.filter((u) => dist2(u, PIERS[e]) < boardingRange ** 2).length, need - 1)
    assert(party.every((u) => u.group === 1))
    assert(dist2(party[0], PIERS[s]) < boardingRange ** 2)
    assert.deepEqual(game.heroes[s], commander)
  })

  test('twenty seats, changed producer after loading falls back to far-bank guard, bank ' + s, () => {
    const { team, units, party, e, b, q, advance, goal } = assemble(s, 250)
    assert.equal(party.length, seats)
    advance(30)
    const p = b.buildings[goal.post]
    b.buildings[goal.post] = { ...p, serial: p.serial! + 1 }
    advance(90)
    assert.equal(team.sailing, 0)
    assert.equal(q.post, -1)
    assert.equal(q.landingSerial, undefined)
    assert.equal(q.mission, 'guard')
    assert.equal(dist2(q, PIERS[e]), 0)
    assert.equal(units.filter((u) => dist2(u, PIERS[e]) < boardingRange ** 2).length, seats)
  })

  for (const fail of ['contested', 'lost', 'expired'] as const)
    test(fail + ' interrupts boarding and leaves everyone on the near bank ' + s, () => {
      const { b, q, team, advance, game, party } = assemble(s)
      advance(50)
      assert(team.ferry > 0)
      if (fail === 'contested') b.sites[FERRY_SITE].contested = true
      else if (fail === 'lost') b.sites[FERRY_SITE].owner = foe(s)
      else game.tick = q.ordered + holdLimit
      advance(70)
      assert.equal(team.sailing, 0)
      assert.equal(team.ferry, 0)
      assert.equal(q.mission, 'return')
      assert.equal(q.landingTarget, undefined)
      assert(party.every((u) => dist2(u, PIERS[s]) < boardingRange ** 2))
    })
}

for (const s of SIDES) {
  test('a home-bank producer requires a departure on the other bank, side ' + s, () => {
    const { b, e, game, units } = shore(s)
    const i = s + 4,
      site = b.sites[i]
    site.owner = e
    const post = b.land.add(e, i, 'barracks', economicPoint(site, 0, false, e), true)
    Object.assign(game.heroes[s], { x: post.x, y: post.y - 180 })
    assert.equal(planMission(b, s, post, 1, 15, 'send', 'ferry').passage?.reason, 'empty')
    for (const u of units) Object.assign(u, PIERS[e])
    const preview = planMission(b, s, post, 1, 15, 'send', 'ferry')
    assert(!preview.blocked)
    assert.equal(preview.passage?.pier, e)
    assert.deepEqual(preview.passage?.landing, PIERS[s])
    sendSquad(b, game.heroes[s], preview.order, 0)
    const q = b.teams[s].squads[0]!
    assert.equal(dist2(q, PIERS[e]), 0)
    for (let n = 0; n < 120; n++) updateCrossing(b, s)
    assert.equal(q.postSerial, post.serial)
    assert.equal(q.mission, 'raid')
    assert(preview.units.every((u) => dist2(u, PIERS[s]) < boardingRange ** 2))
  })

  test('a long cross-map march to the pier cannot fit the loading limit, bank ' + s, () => {
    const { b, game, goal, plan, units, atlas } = shore(s)
    sendSquad(b, game.heroes[s], { ...PIERS[s], slot: 1, share: 15 }, 0)
    for (const u of units)
      if (u.group) {
        u.x = s ? 40 : FIELD.width - 40
        u.y = 65
        u.kind = 'catapult'
      }
    const p = plan()
    assert.equal(p.reason, null)
    const { ferry } = atlas.compare(b, s, goal, p.party, p)
    assert(ferry)
    assert.equal(ferry.gather.risk, 'blocked')
    assert.equal(ferry.total, undefined)
    assert.equal(ferry.recommended, false)
  })

  test('a friendly fortress dirties the route and forces a walking detour, bank ' + s, () => {
    const { b, goal, units, atlas, plan } = shore(s)
    const approach = (distance: number) => ({ x: PIERS[s].x - sign(s) * distance, y: PIERS[s].y })
    for (const u of units) Object.assign(u, approach(600))
    const p = plan()
    const run = () => atlas.compare(b, s, goal, p.party, p).ferry!.gather
    const first = run()
    assert.equal(first.detour, false)
    const tower = b.land.add(s, -1, 'bastion', approach(350), true)
    const next = run()
    assert(next.detour)
    assert(next.range)
    assert(next.points.length > 2)
    assert(next.seconds! >= first.seconds!)
    tower.hp = 0
    assert.deepEqual(run(), first)
  })

  test('party excludes active crews, possession, air, pinned support and stunned troops, bank ' + s, () => {
    const { b, units, plan } = shore(s)
    const t = b.teams[s],
      first = plan().ids
    t.crew = first[0]
    t.assetSlot = first[1]
    t.major = first[2]
    units[first[3]].stun = 3
    units[first[4]].kind = 'scout'
    units[first[5]].kind = 'archer'
    units[first[6]].hp = 0
    t.pin = { ...PIERS[s] }
    const next = plan()
    assert.equal(next.reason, null)
    assert(first.slice(0, 7).every((i) => !next.ids.includes(i)))
  })
}

for (const s of SIDES) {
  test('active raiders suppress a clean ice ETA until the route clears, bank ' + s, () => {
    const { b, run, clearIce } = iceApproach(s, 100)
    clearIce()
    const clean = run()
    assert.equal(clean.walk.crossing, FROST)
    assert(clean.walk.seconds && clean.ferry?.total)
    const mob = {
      kind: 'raider' as const,
      x: MID.x,
      y: FROST,
      id: 1,
      hp: 70,
      max: 70,
      dir: 0,
      hit: 0,
      mark: -1,
    }
    b.creatures.push(mob)
    const interrupted = run()
    assert.equal(interrupted.walk.risk, 'hostiles')
    assert.equal(interrupted.walk.seconds, undefined)
    assert.equal(interrupted.walk.points, clean.walk.points)
    assert.equal(interrupted.ferry, clean.ferry)
    mob.x++
    assert.equal(run(), interrupted)
    Object.assign(mob, PIERS[s])
    const here = run()
    assert.equal(here.walk, clean.walk)
    assert.equal(here.ferry?.gather.risk, 'hostiles')
    assert.equal(here.ferry?.total, undefined)
    assert.equal(here.ferry?.recommended, false)
    Object.assign(mob, PIERS[foe(s)])
    const there = run()
    assert.equal(there.ferry?.onward.risk, 'hostiles')
    assert.equal(there.ferry?.total, undefined)
    mob.hp = 0
    assert.equal(run(), clean)
    b.creatures.push({ ...mob, kind: 'guard', hp: 70 })
    const guarded = run()
    assert.equal(guarded.ferry?.onward.risk, 'hostiles')
    assert(guarded.ferry?.range)
    assert.equal(guarded.ferry.total, clean.ferry?.total)
    assert(guarded.ferry.range[1] > guarded.ferry.total!)
  })

  test('a blocking army changes the trip advice but never the booked identities, bank ' + s, (ctx) => {
    const { b, e, goal, plan, atlas } = shore(s)
    const p = plan()
    const rival = b.units(e).slice(0, p.party.length)
    const read = () => atlas.compare(b, s, goal, p.party, p, rival)
    const free = atlas.compare(b, s, goal, p.party, p)
    assert(free.walk.crossing !== undefined)
    for (const u of rival) Object.assign(u, { x: MID.x, y: free.walk.crossing })
    assert.equal(read().walk.risk, 'army')
    assert.equal(read().walk.seconds, undefined)
    // Troops covering the bridge cannot touch a sailing party.
    assert.equal(read().ferry, free.ferry)
    rival[0].hp = 0
    assert.equal(read(), free)
    rival[0].hp = 10
    for (const u of rival) {
      u.x = PIERS[e].x
      u.y = PIERS[e].y
    }
    const landing = read()
    assert.equal(landing.ferry?.onward.risk, 'army')
    assert.equal(landing.ferry?.total, undefined)
    assert.equal(landing.ferry?.recommended, false)
    assert.equal(landing.ferry?.gather, free.ferry?.gather)
    const prior = zh
    Object.defineProperty(globalThis, 'document', { value: { documentElement: {} }, configurable: true })
    ctx.after(() => {
      language(prior)
      Reflect.deleteProperty(globalThis, 'document')
    })
    const { gather, onward } = landing.ferry!
    language(false)
    assert.match(waterRoute(gather, onward), /^By water.*After landing.*Enemy army/)
    assert.match(waterRoute(onward, gather), /^By water.*To pier.*Enemy army/)
    assert.match(waterRoute(onward, onward), /Both banks/)
    language(true)
    assert.match(waterRoute(gather, onward), /^水路.*登陆后.*敌军/)
    assert.match(waterRoute({ ...gather, risk: 'hostiles' }, onward), /^水路.*登船前.*有敌情.*登陆后.*敌军/)
    assert.deepEqual(plan().party, p.party)
  })

  test('creatures do not intercept an all-flying group, bank ' + s, () => {
    const { b, units, goal, atlas } = shore(s)
    const party = units.slice(0, 5)
    for (const u of party) u.kind = 'scout'
    b.creatures.push({ kind: 'invader', ...PIERS[s], id: 3, hp: 70, max: 70, dir: 0, hit: 0, mark: -1 })
    const choice = atlas.compare(b, s, goal, party)
    assert(choice.walk.seconds)
    assert.equal(choice.walk.risk, undefined)
    assert.equal(choice.walk.crossing, undefined)
    assert.equal(choice.ferry, undefined)
  })

  test('a hostile opening shows a travel window, closed again requires a breach, bank ' + s, () => {
    const { b, goal, atlas, e, plan } = shore(s)
    const p = plan()
    b.land.add(e, -1, 'gate', layout(-1, e)!.edges[0], true)
    // The approaches face different sides of the two strongholds.
    const gate = b.buildings
      .filter((q) => q.owner === e && q.site === -1 && q.kind === 'gate')
      .sort((a, c) => dist2(a, p.landing) - dist2(c, p.landing))[0]
    b.land.hit(gate, gate.max, s)
    const run = () => atlas.compare(b, s, goal, p.party, p)
    const opened = run()
    assert(opened.walk.range && opened.ferry?.range)
    assert(opened.walk.range[1] >= opened.walk.seconds! + 10)
    assert(opened.ferry.range[1] >= opened.ferry.total! + 10)
    assert.equal(opened.ferry.recommended, false)
    gate.hp = gate.max
    const closed = run()
    assert.equal(closed.walk.risk, 'breach')
    assert.equal(closed.ferry?.onward.risk, 'breach')
    assert.equal(closed.walk.seconds, undefined)
  })
}
