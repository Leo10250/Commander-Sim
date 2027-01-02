import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { validDisruption } from '../src/game/disruption'
import { traditions } from '../src/game/founding'
import { choices, online } from '../src/game/map'
import { Button, foe, neutral, SIDES, type Kingdoms, type Side, type Vec } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { raidText } from '../src/view/disruption'
import { kinHint, kinHorn, kinTrail } from '../src/view/kinBook'

function expedition(kingdoms?: Kingdoms) {
  const game = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, expedition: true, kingdoms,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = game.basin!, j = b.journey!, towns = b.frontier!.towns
  const tick = (frames: number) => {
    for (let i = 0; i < frames; i++) game.advance()
  }
  const frame = (id: Side) => game.asCaptain(id, () => unpackExpedition(pack(game)))
  const team = (id: Side) => frame(id).basin!.teams[0]
  const move = (id: Side, town: number) => {
    const { x, y } = towns[town]
    Object.assign(game.captain(id), { x, y })
  }
  const claim = (id: Side, town: number) => {
    move(id, town)
    assert(game.asCaptain(id, () => j.town === town && j.found(-1)))
  }
  const camp = (side: Side, site = -1) => {
    const plot = choices(b, side, false).find((p) => p.target === site && p.action === 'training')
    assert(plot)
    return b.land.add(side, site, 'training', plot, true)
  }
  // At this seed Ashwick and the two outposts are neutral. Claim a capital
  // with a training plot and a second town to unlock the council.
  const found = (id: Side) => {
    const [first, second] = id ? [1, 12] : [13, 3]
    if (towns[second].wild >= 0) b.wilderness[towns[second].wild].guards = 0
    claim(id, first)
    claim(id, second)
    move(id, first)
    const p = game.asCaptain(id, () => {
      assert(j.found(kindIndex[traditions(j.founding!)[0]]))
      return camp(0, towns[first].site)
    })
    assert.equal(b.realms!.buildingOwner(p), id)
    return p
  }
  const muster = (id: Side, town: typeof towns[number], target: Vec, count = 4) => game.asCaptain(id, () => {
    const company = ['mercy', 'relic', 'thunder', 'garden', 'warden'] as const
    for(const role of company)if(!j.guilds.observed().includes(role))j.guilds.observed().push(role)
    for (const [i, kind] of company.slice(0, count).entries()) {
      assert(j.join({ x: target.x - 485, y: target.y + (i - 2) * 22 }, 'shield'))
      const unit = b.units(0)[b.teams[0].muster!.entered - 1]
      assert.equal(unit.captain, id)
      assert(j.guilds.enlist(unit, town, true, kind))
    }
    Object.assign(game.heroes[0], { x: target.x - 185, y: target.y, dir: 0 })
    b.teams[0].horn = 100
  })
  const horn = (id: Side) => game.asCaptain(id, () => game.input(0, { ...neutral(), press: Button.horn }))
  // Keep the two companies well apart so each horn aims at its own invader.
  const defend = (id: Side, count: number) => {
    const town = towns[id ? 1 : 13]
    if (kingdoms) claim(id, town.id)
    else town.owner = b.sites[town.site].owner = 0
    assert(j.guilds.open(town))
    const mob = b.wild.roamer('invader', { x: town.x + 600, y: town.y }, 500)
    muster(id, town, mob, count)
    return mob
  }
  tick(6)
  b.creatures = []
  return { b, game, frame, team, tick, move, claim, camp, found, muster, horn, defend }
}

test('the guest can lose and recover a training camp before the host founds a kingdom', () => {
  const { b, game, frame, team, tick, found } = expedition('peace')
  const p = found(1), at = game.tick
  assert(b.wandering(0))
  const before = team(0)
  const source = { x: p.x, y: p.y, kind: 'invader', id: 314 }
  b.land.disable(p, 1, source)
  assert.equal(team(0).raids, undefined)
  assert.equal(team(0).note, before.note)
  const guest = team(1)
  assert.deepEqual([guest.note, guest.action], ['disabled', 'training'])
  assert.deepEqual(guest.raids, [{
    post: b.buildings.indexOf(p), serial: p.serial, site: p.site, kind: 'training',
    source: -1, creature: 'invader', at,
  }])
  tick(59)
  assert.equal(team(1).raids![0].ended, undefined)
  tick(1)
  assert(online(p))
  const restored = team(1).raids![0]
  assert.equal(restored.ended, at + 60)
  assert.equal(restored.displaced, undefined)
  b.land.hit(p, p.hp, 1)
  assert.equal(team(1).note, 'lost')
  assert.match(raidText(frame(1), 0), /Red raid/)
  assert.deepEqual(team(1).raids![1], restored)
  assert.equal(team(0).raids, undefined)
})

for (const mode of ['peace', 'war'] as const)
  test(mode + ' keeps simultaneous raids private to the two defending rulers', () => {
    const { b, game, frame, team, tick, found } = expedition(mode)
    const camps = SIDES.map(found)
    tick(2)
    for (const id of SIDES) {
      const p = camps[id]
      // Delayed hits resolve outside either player's input handler.
      b.land.hit(p, p.hp, 0, game.captain(foe(id)))
      if (mode === 'peace') {
        assert(online(p))
        b.land.hit(p, p.hp, 1)
      }
    }
    assert(validDisruption(b, 0, game.size, game.tick))
    for (const id of SIDES) {
      const f = frame(id), v = f.basin!, t = v.teams[0]
      assert.deepEqual([t.note, t.action], ['lost', 'training'])
      assert.deepEqual(t.raids!.map((r) => r.post), [b.buildings.indexOf(camps[id])])
      assert.equal(t.raids![0].source, mode === 'war' ? 0 : 1)
      assert.match(raidText(f, 0), mode === 'peace' ? /Red raid/ : id ? /1P raid/ : /2P raid/)
      assert(validDisruption(v, 0, f.size, f.tick))
      t.raids![0].source = 0
      v.journey!.realms!.mode = 'peace'
      assert(!validDisruption(v, 0, f.size, f.tick))
      // Extra frame fields cannot override the mode in the kingdom view.
      Object.assign(v, { game: { kingdoms: 'war' } })
      assert(!validDisruption(v, 0, f.size, f.tick))
    }
    tick(2)
    for (const id of SIDES) assert.equal(team(id).raids![0].missed, undefined)
  })

test('a rival finishing a disabled camp updates the original receipt only for its ruler', () => {
  const { b, game, frame, team, tick, found } = expedition('war')
  const p = found(1)
  b.land.disable(p, 1)
  tick(10)
  b.land.hit(p, p.hp, 0, game.captain(0))
  const f = frame(1), v = f.basin!, rows = v.teams[0].raids!
  assert.equal(rows.length, 1)
  assert.deepEqual([rows[0].source, rows[0].razedAt, rows[0].razedBy], [-1, game.tick, 0])
  assert.match(raidText(f, 0), /World.*1P raid/)
  assert(validDisruption(v, 0, f.size, f.tick))
  delete rows[0].razedAt
  assert(!validDisruption(v, 0, f.size, f.tick))
  assert.equal(team(0).raids, undefined)
})

test('capturing a disabled training camp closes the old receipt even if its post serial survives', () => {
  const { b, game, team, tick, move, claim, found } = expedition('war')
  const p = found(1), serial = p.serial
  b.land.disable(p, 1)
  move(1, 12)
  const { x, y } = game.captain(1)
  for (const u of b.units(0)) if (u.captain === 1 && u.hp) Object.assign(u, { x, y })
  claim(0, 1)
  assert.equal(b.realms!.buildingOwner(p), 0)
  assert.equal(p.serial, serial)
  tick(1)
  const previous = team(1).raids![0]
  assert.deepEqual([previous.displaced, previous.ended], [true, game.tick])
  assert.equal(team(0).raids, undefined)
  tick(59)
  assert(online(p))
  b.land.hit(p, p.hp, 1)
  assert.equal(team(0).raids![0].at, game.tick)
  assert.deepEqual(team(1).raids, [previous])
})

test('shared captains still see the same outages and income losses for both armies', () => {
  const { b, game, tick, frame, camp } = expedition()
  b.journey!.founded = true
  const camps = SIDES.map((s) => camp(s))
  game.army.reserves[1] = 0
  for (const p of camps) b.land.disable(p, 1)
  const before = frame(0).basin!
  assert(validDisruption(before, 0, game.size, game.tick))
  before.teams[0].raids![0].source = 0
  assert(!validDisruption(before, 0, game.size, game.tick))
  tick(60)
  for (const id of SIDES) {
    const v = frame(id).basin!
    for (const s of SIDES) {
      const [r] = v.teams[s].raids!
      assert.equal(r.post, b.buildings.indexOf(camps[s]))
      assert.equal(r.ended, game.tick)
      assert.equal(r.missed, 30 * 160)
    }
  }
})

for (const mode of ['peace', 'war'] as const) for (const captain of SIDES)
  test(`${mode} awards a delayed horn strike against an AI camp only to ${captain + 1}P`, () => {
    const { b, game, frame, team, tick, camp, found, muster, horn } = expedition(mode)
    const red = camp(1), capital = found(captain), guilds = b.journey!.guilds
    const town = b.frontier!.towns.find((t) => t.site === capital.site)!
    // Four nearby specialties unlock the horn's delayed attack. The red
    // commander draws it into range of the damaged training camp.
    red.hp = 150
    Object.assign(game.heroes[1], { x: red.x, y: red.y - 68 })
    muster(captain, town, red)
    horn(captain)
    tick(2)
    const strike = guilds.view.salvos.find((s) => s.action === 'chorus')
    assert(strike)
    tick(strike.at + strike.wind - game.tick - 1)
    assert.equal(red.hp, 150)
    const before = SIDES.map((id) => team(id).points)
    const gate = { contributors: 0 }
    const guard = b.wild.guardRoad(strike.to, 'raider', gate)
    tick(1)
    assert.equal(red.hp, 0)
    assert.equal(b.wild.lastAttacker(guard), captain)
    assert.equal(gate.contributors, 1 << captain)
    const v = frame(captain).basin!
    assert.equal(v.teams[1].raids![0].post, b.buildings.indexOf(red))
    assert.equal(v.teams[0].gain, 'production')
    tick(2)
    assert.equal(team(captain).points, before[captain] + 15)
    assert.equal(team(foe(captain)).points, before[foe(captain)])
  })

for (const mode of [undefined, 'peace', 'war'] as const) {
  test(`${mode ?? 'shared'} shows each captain their own nearby specialties and journal roster`, () => {
    const { b, game, frame, tick, defend } = expedition(mode)
    defend(0, 4)
    defend(1, 5)
    tick(6)
    for (const id of SIDES) {
      const f = frame(id), v = f.basin!.journey!.diaspora!
      // Keep all nine field sprites. The book only lists this captain's troops.
      assert.equal(v.members.filter((k) => k.side === 0).length, 9)
      assert.equal(kinTrail(f, 'company/warden').target, id ? 'company/warden' : undefined)
      assert.match(kinTrail(f, 'company/mercy').hint, /\b1\b/)
      assert.equal(v.nearby, id ? 5 : 4)
      assert.match(kinHorn(f)![1], id ? /\b5\b/ : /\b4\b/)
    }
    // An out-of-range Warden still belongs to the guest, even beside the host.
    const warden = b.journey!.guilds.view.members.find((k) => k.side === 0 && k.kind === 'warden')!
    const { x, y } = game.captain(0)
    Object.assign(b.units(0)[warden.soldier!], { x, y })
    tick(2)
    assert.deepEqual(SIDES.map((id) => frame(id).basin!.journey!.diaspora!.nearby), [4, 4])
    assert.equal(kinTrail(frame(1), 'company/warden').target, 'company/warden')
  })

  test(`${mode ?? 'shared'} resolves overlapping horn strikes at each captain's original strength`, () => {
    const { b, game, frame, tick, horn, defend } = expedition(mode)
    const host = defend(0, 4)
    horn(0)
    tick(6)
    const waiting = frame(1).basin!.journey!.diaspora!
    assert.deepEqual([waiting.links, waiting.chorus, waiting.united], [0, undefined, undefined])
    assert.notEqual(waiting.last?.what, 'chorus')
    const targets = [host, defend(1, 5)]
    horn(1)
    tick(6)
    const strikes = b.journey!.guilds.view.salvos.filter((s) => s.action === 'chorus')
    assert.equal(strikes.length, 2)
    for (const id of SIDES) {
      const f = frame(id), v = f.basin!.journey!.diaspora!
      assert.equal(v.salvos.filter((s) => s.action === 'chorus').length, 2)
      assert.deepEqual([v.links, v.chorus, v.united], [id ? 5 : 4, strikes[id].at, strikes[id].at])
      assert.equal(v.last?.what, 'chorus')
      assert.equal(v.last?.at, strikes[id].at)
      assert.match(kinHint(f)![1], id ? /\b5\b/ : /\b4\b/)
    }
    const damage = () => targets.map((m) => m.max - m.hp)
    tick(strikes[0].at + strikes[0].wind - game.tick - 1)
    assert.deepEqual(damage(), [0, 0])
    tick(1)
    assert.deepEqual(damage(), [178, 0])
    tick(strikes[1].at + strikes[1].wind - game.tick)
    assert.deepEqual(damage(), [178, 200])
    assert.deepEqual(targets.map((m) => b.wild.lastAttacker(m)), [0, 1])
  })
}

test('a two-specialty horn cannot weaken a guest strike already in flight', () => {
  const { b, game, frame, tick, horn, defend } = expedition()
  const target = defend(1, 4)
  horn(1)
  tick(6)
  defend(0, 2)
  horn(0)
  tick(6)
  const view = b.journey!.guilds.view
  assert.equal(view.links, 2)
  const strikes = view.salvos.filter((s) => s.action === 'chorus')
  assert.equal(strikes.length, 1)
  assert.equal(frame(0).basin!.journey!.diaspora!.united, undefined)
  assert.equal(frame(1).basin!.journey!.diaspora!.links, 4)
  tick(strikes[0].at + strikes[0].wind - game.tick)
  assert.equal(target.max - target.hp, 178)
  assert.equal(b.wild.lastAttacker(target), 1)
})
