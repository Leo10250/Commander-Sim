import assert from 'node:assert/strict'
import { expand } from '../src/game/dense'
import test from 'node:test'
import { field } from './fixture'
import { Button, CAMPS, MID, WAVE_PERIOD, dist2, neutral, type Summary } from '../src/game/model'
import { MILESTONES, TYPES, isProject, type BasinView } from '../src/game/content'
import { lineageOptions } from '../src/game/lineage'
import { choices, economicPoint, eventPoints, FROST, isWater, SAFE_SECONDS, worksOrder } from '../src/game/map'
import { validBasin } from '../src/game/validate'
import { cleanInput, pack, unpack } from '../src/game/wire'

test('three assignments and the main order stay independent through a round trip and short 1', () => {
  const { game,b,blue,hero,input,tick,left }=field(100)
  input({order:'hold'});tick(2)
  const guards=left.filter(u=>u.guard)
  assert.equal(guards.length,25)
  for(const [i,v] of [b.sites[3],b.sites[0],b.sites[2]].entries()){
    input({dispatch:{x:v.x,y:v.y,slot:i+1}})
    tick(2)
    assert.equal(hero.order,'hold')
    assert.equal(blue.squads[i]?.state,'march')
  }
  const before=left.map(u=>u.group)
  // Each order takes 15% of the remaining field column (75, 64, 54).
  const sizes=[11,10,8]
  assert.deepEqual(blue.squads.map(q=>q?.left),sizes)
  assert.deepEqual([1,2,3].map(id=>before.filter(group=>group===id).length),sizes)
  assert(guards.every(u=>u.guard && !u.group))
  input({order:'follow'});tick(2)
  assert.equal(hero.order,'follow')
  assert.deepEqual(left.map(u=>u.group),before)
  const frame=unpack(pack(game))
  assert.deepEqual(frame.armies[0].map(u=>u.group),before)
  assert.deepEqual(frame.basin!.teams[0].squads.map(q=>q?.site),[3,0,2])
  input({order:'follow',recallAll:true});tick(2)
  assert(blue.squads.every(q=>q===null))
  assert(!left.some(u=>u.group))
  assert(guards.every(u=>u.guard))
  assert.equal(cleanInput({...neutral(),dispatch:{slot:4,x:20,y:30}}),null)
  assert.equal(cleanInput({...neutral(),dispatch:true,order:'charge'}),null)
})

test('the same starting world has the same event rolls even after many extra combat rolls', () => {
  const a = field(40),
    c = field(40)
  for (let i = 0; i < 1300; i++) c.b.random()
  c.blue.points = 205
  for (const f of [a, c]) {
    for (let second = 20; second < 76 && !f.b.event; second++) {
      f.game.tick = second * 60 - 2
      f.tick(2)
    }
    assert(f.b.event)
    f.b.event.left = 0.01
    f.tick(2)
    assert(f.b.event.active)
  }
  assert.deepEqual(a.b.event, c.b.event)
  assert.notEqual(a.blue.era, c.blue.era)
})

test('a field order cannot spend the last soldier twice on the exact commander-return tick', () => {
  const { b, game, hero, left, blue, tick } = field(40)
  b.creatures = []
  for (const u of left) u.hp = 0
  left[0].hp = 48
  b.train(left[0], 'tank')
  blue.asset = 'salvage'
  blue.assetSlot = 0
  hero.hp = 0
  tick(2)
  assert.equal(hero.slot, 0)
  hero.back = 1 / 60
  hero.hp = 0
  tick()
  assert.equal(blue.assetSlot, -1)
  assert.equal(blue.major, -1)
  assert.equal(blue.asset, null)
  assert.equal(b.loot.length, 0)
  assert.equal(game.army.count(hero), 0)
  assert.equal(hero.back, 0)
  assert.equal(hero.slot, -1)
  assert.equal(game.outcome, null)
})

test('a charge cannot cross a gate or a braced spear and cannot be canceled with bash', () => {
  for (const blocker of ['gate', 'pike'] as const) {
    const { b, left, right, tick } = field(40)
    b.creatures = []
    const tank = left[0]
    Object.assign(tank, { x: 1220, y: MID.y })
    b.train(tank, 'tank')
    const stop = { x: 1310, y: MID.y }
    if (blocker === 'gate') b.land.add(1, -1, 'gate', stop, true)
    else {
      Object.assign(right[0], stop, { dir: Math.PI, wait: 0 })
      b.train(right[0], 'pike')
    }
    tick(2) // Index both combatants in the live position grid.
    right[0].dir = Math.PI // Face the oncoming charge after deployment.
    const end = { x: 1390, y: MID.y }
    assert(b.fight.warn('charge', 0, tank, end, 26, 0.2, 40, tank))
    assert(b.zones[0].tx <= stop.x, blocker)
    b.fight.stop(tank, true)
    assert(b.fight.locked(tank))
    tick(12)
    assert(tank.x <= stop.x)
    assert(tank.retiring > 0)
    if (blocker === 'pike') assert(right[0].hp > TYPES.pike.hp * 0.5)
  }
})

test('a volley kill awards commander progress only once and names the surviving caller', () => {
  const { b, left, blue, rival, tick, game } = field()
  b.creatures = []
  rival.hp = 11
  b.train(left[0], 'archer')
  b.fight.warn('volley', 0, left[0], rival, 43, 0.1, 35, left[0])
  tick(9)
  assert.equal(rival.downs, 1)
  assert.equal(blue.gain, 'commanderDown')
  assert.equal(blue.points, 10)
  b.captain(0)
  assert.equal(blue.captain, 0)
  assert.equal(blue.captainKills, 1)
  b.award(0, 'commanderDown')
  assert.equal(blue.points, 10)
  assert.equal(unpack(pack(game)).basin!.teams[0].captainKills, 1)
})

test('a disabled workshop cannot pay a working-production reward or duplicate loot', () => {
  const { b, blue } = field()
  const p = b.land.add(1, -1, 'factory', { x: 2357, y: 998 }, true)
  b.land.disable(p, 20)
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 0)
  assert.equal(b.loot.length, 0)
  Object.assign(p, { hp: p.max, down: 0 })
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 15)
  assert.equal(b.loot.length, 1)
  Object.assign(p, { hp: p.max, down: 0 })
  b.land.hit(p, 1e5, 0)
  assert.equal(blue.points, 15)
  assert.equal(b.loot.length, 1)
})

test('an additional claim is blocked while the first is unfinished, with no free crew on redirection', () => {
  const { b, hero, blue, input, tick } = field()
  b.land.drop('device', hero)
  b.land.drop('egg', { x: hero.x + 120, y: hero.y })
  input({ interact: true })
  tick(6)
  assert.equal(b.loot[0].owner, 0)
  assert.equal(choices(b, 0).find((p) => p.action === 'egg')?.blocked, 'full')
  const crew = b.loot[0].worker
  assert(crew >= 0)
  const p = choices(b, 1).find((p) => p.action === 'cancelClaim')!
  b.land.act(1, p)
  assert.equal(blue.asset, null)
  assert.equal(b.units(0)[crew].duty, undefined)
  assert.equal(choices(b, 0).find((p) => p.action === 'egg')?.blocked, undefined)
})

test('after a Blood Moon, an escort moves an existing wave to an outpost and spends its one use', () => {
  const { game, b, left, blue, red, tick, hero } = field()
  b.creatures = []
  const site = b.sites[4]
  site.owner = 0
  // Start the replacement wave before the training camp opens eight extra slots.
  left[0].hp = 0
  game.fallen(left[0])
  tick(2)
  const pad = choices(b, 0).find(p => p.target === -1 && p.action === 'training')
  assert(pad)
  const training = b.land.add(0, -1, 'training', pad, true)
  b.wild.schedule('blood', 0)
  tick(2)
  const zombie = b.creatures.find(m => m.kind === 'zombie')!
  b.wild.damage(zombie, 5, 0)
  b.wild.damage(zombie, 5, 1)
  for (const m of b.creatures) if (m.kind === 'caller') b.wild.damage(m, 9999, 0)
  tick(120)
  assert(blue.ward > 0 && red.ward > 0)
  assert(blue.escort && !red.escort, 'only the side with a working training camp earns an escort')
  assert.equal(blue.cap, 48)
  assert.equal(game.army.count(hero), 39)
  assert.equal(game.army.reserves[0], 20)

  // Half the first six paid arrivals go forward, including the oldest vacancy.
  tick(WAVE_PERIOD * 60 - game.tick - 2)
  assert.equal(blue.supply.sent, 0)
  assert(blue.escort)
  tick(2)
  assert.equal(blue.supply.sent, 6)
  assert.equal(blue.supply.forward, 3)
  assert.equal(blue.supply.destination, 4)
  assert.equal(game.army.count(hero), 45)
  assert.equal(game.army.reserves[0], 14)
  assert(!blue.escort)
  assert(left[0].hp && dist2(left[0], site) < 140 ** 2)
  assert.equal(left.filter(u => u.hp && dist2(u, site) < 140 ** 2).length, 3)

  // The next wave fills the remaining slots at home without a second escort.
  const waiting = left.filter(u => !u.hp)
  assert.equal(waiting.length, 3)
  tick(WAVE_PERIOD * 60)
  assert.equal(blue.supply.sent, 3)
  assert.equal(blue.supply.forward, 0)
  assert.equal(blue.supply.destination, -1)
  assert.equal(game.army.count(hero), 48)
  assert.equal(game.army.reserves[0], 11)
  assert(waiting.every(u => u.hp && dist2(u, training) < 140 ** 2))
})

test('an archer possession can aim and fire but grants no commander experience or free soldiers', () => {
  const { b, game, left, right, blue, hero, input, tick } = field()
  b.creatures = []
  for (const u of left) u.hp = 0
  left[0].hp = TYPES.archer.hp
  left[0].kind = 'archer'
  hero.hp = 0
  tick(2)
  assert.equal(hero.kind, 'archer')
  Object.assign(right[0], { x: hero.x + 180, y: hero.y, hp: 8, stun: 3 })
  input({ aim: 0, press: Button.attack })
  tick(18)
  assert.equal(right[0].hp, 0)
  assert.equal(blue.renown, 0)
  assert.equal(game.army.count(hero), 1)
})

test('unsupported actions, non-numeric flags and invalid UI references are rejected before rendering', () => {
  const { game } = field()
  const source = pack(game)
  const length = new DataView(source).getUint16(0)
  const summary: Summary = JSON.parse(new TextDecoder().decode(new Uint8Array(source, 2, length)))
  const corrupt = (change: (s: Summary) => void) => {
    const candidate = structuredClone(summary)
    change(candidate)
    const meta = new TextEncoder().encode(JSON.stringify(candidate))
    const data = new ArrayBuffer(source.byteLength - length + meta.byteLength)
    new DataView(data).setUint16(0, meta.byteLength)
    new Uint8Array(data, 2, meta.length).set(meta)
    new Uint8Array(data, 2 + meta.length).set(new Uint8Array(source, 2 + length))
    assert.throws(() => unpack(data), /Bad frame/)
  }
  corrupt((s) => (s.heroes[0].act = 'unlisted' as never))
  corrupt((s) => (s.heroes[1].moving = 1 as never))
  corrupt((s) => (s.exposed[0] = 4 as never))
  corrupt((s) => (s.basin!.teams[0].captain = 600))
  corrupt((s) => (s.basin!.teams[1].gain = 'invalid' as never))
  corrupt((s) => (s.basin!.teams[0].squads[0] = { x: 3, y: 4, mission: 'INVALID', site: -1, left: 2 } as never))
  const state = expand(structuredClone(summary)).basin as BasinView
  assert(validBasin(state, 40))
  corrupt((s) => { (s.basin!.sites[1] as unknown as unknown[]).push(null,null,null,null,null,'extra') })
  corrupt((s) => { (s.basin!.sites[1] as unknown as unknown[])[6] = 'contested' })
  corrupt((s) => (s.basin!.teams[0].exploits = 'invalid' as never))
  corrupt((s) => (s.basin!.creatures[0].mark = 441))
  const unitType = length + 2 + 8
  new Uint8Array(source)[unitType] = 63
  assert.throws(() => unpack(source), /Bad soldier type/)
})

test('a detached party restores a forward outpost, then a nearby worker can upgrade it twice', () => {
  const { b, game, input, tick, left, hero, blue } = field(100)
  b.creatures = []
  const point = b.sites[4]
  // March the field column into sight of the outpost, leaving sentries at home.
  const offset = { x: point.x - hero.x - 480, y: point.y - hero.y }
  for (const u of [hero, ...left.filter(u => u.hp && !u.guard)]) {
    u.x += offset.x
    u.y += offset.y
  }
  b.survey[0].refresh(b, 0)
  assert(b.survey[0].live(point))
  input({ dispatch: point })
  tick(2)
  assert.equal(blue.squads[0]?.site, 4)
  assert.equal(blue.squads[0]?.mission, 'capture')
  tick(60 * 25 - 2)
  assert.equal(point.owner, 0)
  assert.equal(blue.squads[0]?.mission, 'guard')
  const post = b.buildings.find((p) => p.site === 4 && p.kind === 'bastion')
  assert(post)
  assert(!choices(b, 0).some((p) => p.target === 4 && p.action === 'foundry'))
  assert.equal(lineageOptions(blue).length, 0)
  input({ order: 'follow', recallAll:true })
  tick(2)
  // Leave both upgrades and the later repair to the commander's F orders.
  input({ works: worksOrder(b, -1, 'pauseWork') })
  tick(2)
  assert(blue.maintenance.paused)
  blue.points = MILESTONES[1]
  tick(6)
  assert.equal(blue.era, 1)
  assert(lineageOptions(blue).includes('industry'))
  assert(!choices(b, 0).some((p) => isProject(p.action)))
  // Arrive at the river-facing wall. Use real F inputs and wait for work.
  Object.assign(hero, { x: post.x - 56, y: post.y })
  Object.assign(left[0], { x: post.x - 46, y: post.y })
  input({ interact: true })
  tick(4)
  assert.equal(post.upgrade, 'fort')
  assert.equal(left[post.worker]?.duty, post)
  tick(60 * 12)
  assert.equal(post.kind, 'fort')
  assert.equal(b.buildings.filter((p) => p.site === 4 && p.kind === 'wall').length, 2)
  assert(!choices(b, 0).some(p => p.target === b.buildings.indexOf(post) && p.action === 'castle'))
  blue.points = MILESTONES[2]
  tick(6)
  assert.equal(blue.era, 2)
  Object.assign(hero, { x: post.x - 57, y: post.y })
  input({ interact: true })
  tick(4)
  assert.equal(post.upgrade, 'castle')
  assert.equal(left[post.worker]?.duty, post)
  tick(60 * 20)
  assert.equal(post.kind, 'castle')
  b.land.hit(post, 500, 1)
  Object.assign(hero, { x: post.x - 68, y: post.y })
  input({ interact: true })
  tick(2)
  assert.equal(blue.note, 'unsafe')
  tick(60 * SAFE_SECONDS - 2)
  assert.equal(post.hp,post.max-500)
  assert.equal(post.worker,-1)
  Object.assign(hero, { x: post.x - 68, y: post.y })
  input({ interact: true })
  tick(2)
  assert.equal(left[post.worker]?.duty, post)
  tick(60 * 20 - 2)
  assert.equal(post.hp, post.max)
  // Forward defenses cannot substitute for either outer post at home.
  b.land.hit(b.buildings[0], 9000, 1)
  b.land.hit(b.buildings[1], 9000, 1)
  game.army.updateCamps(game)
  assert(game.exposed[0])
  assert.equal(game.outcome, null)
})

test('a civilization and its branch leave every local preview intact and the scaffold lands where shown', () => {
  const { b, blue, tick, hero, input } = field()
  b.creatures = []
  blue.points = 229
  tick(6)
  b.sites[0].owner = 0
  const options = () => choices(b, 0).filter((p) => p.target === 0)
  const prior = options()
  assert(!prior.some(p => isProject(p.action)))
  input({ lineage: 'industry' })
  tick()
  assert.equal(blue.phase, 1)
  input({ lineage: 'modern' })
  tick()
  assert.equal(blue.path, 'modern')
  assert.deepEqual(options(), prior)
  const next = prior.find((p) => p.action === 'barracks')
  assert(next)
  Object.assign(hero, { x: next.x, y: next.y })
  input({ interact: true })
  tick(102)
  const post = b.buildings.find((v) => v.owner === 0 && v.kind === 'barracks')
  assert(post)
  assert(dist2(post, next) < 1)
})

test('neutral beams disable siege equipment and defenses for a short window without destroying them', () => {
  const { b, left, game, tick } = field()
  b.creatures = []
  const post = b.buildings[1]
  const ram = left[0]
  b.train(ram, 'ram')
  Object.assign(ram, { x: post.x + 81, y: post.y })
  const original = ram.hp
  assert(b.fight.warn('beam', -1, { x: post.x - 38, y: post.y }, { x: post.x + 184, y: post.y }, 30, 0.1, 80))
  tick(10)
  assert(post.down > 7)
  assert.equal(post.hp, post.max)
  assert.equal(ram.hp, original)
  assert(ram.stun > 5)
  assert(unpack(pack(game)).armies[0][0].offline)
  tick(60 * 9)
  assert.equal(post.down, 0)
  assert(ram.stun <= 0)
  assert(!unpack(pack(game)).armies[0][0].offline)
})

test('a pending recovery reserves the major slot so automatic training cannot steal it', () => {
  const { b, blue, hero, input, left, tick } = field(100)
  b.creatures = []
  blue.era = 3
  blue.phase = 2
  blue.primary='industry'
  blue.path='modern'
  blue.points = 230
  b.land.drop('egg', hero)
  input({ interact: true })
  tick(90)
  assert.equal(blue.major, -1)
  assert.equal(b.loot[0].owner, 0)
  tick(60 * 9)
  assert.equal(blue.asset, 'egg')
  assert.equal(blue.major, blue.assetSlot)
  assert.equal(left[blue.major].kind, 'dragon')
  assert.equal(left.filter((u) => u.hp && TYPES[u.kind].major).length, 1)
})

test('an aerial escort cannot make a single remaining ground soldier ineligible to capture', () => {
  const { b, left, game, hero, tick } = field()
  const town = b.sites[0]
  b.creatures = []
  for (const u of left.slice(1)) b.train(u, 'scout')
  Object.assign(left[0], { x: town.x, y: town.y })
  Object.assign(hero, { x: town.x - 5, y: town.y })
  game.army.command(hero, 'hold', 1)
  tick(385)
  assert.equal(town.owner, 0)
})

test('a 250-per-side outbreak bounds simultaneous zombies and pending conversions', () => {
  const { b, tick, game } = field(250)
  b.creatures = []
  b.wild.schedule('blood', 0)
  tick(2)
  const zombies = b.creatures.filter((m) => m.kind === 'zombie')
  for (const side of [0, 1] as const) for (const u of b.units(side)) b.wild.bite(u, zombies.find(z=>(z.x<MID.x)===(side===0))!)
  assert.equal(zombies.length, 200)
  assert.equal(b.bites.length + zombies.length, 260)
  const frame = pack(game)
  assert(frame.byteLength < 60 * 1024)
  assert.equal(unpack(frame).basin!.bites.length, b.bites.length)
})

test('a ranged ground unit closes to unlock a guarded camp, including a direct squad order from the map', () => {
  for (const squad of [false, true]) {
    const { b, game, hero, rival, left, right, input, tick } = field()
    b.creatures = []
    const camp = CAMPS[1]
    const bow = left[0]
    for (const u of [rival, ...right]) u.x -= 900
    for (const p of b.buildings) if (p.owner === 1 && p.kind === 'bastion') b.land.hit(p, 1e5, 0)
    for (const u of left.slice(1)) u.hp = 0
    b.train(bow, 'archer')
    Object.assign(bow, { x: camp.x - 213, y: camp.y - 96 })
    input(squad ? { dispatch: camp } : { order: 'charge' })
    tick(2)
    if (squad) {
      assert.equal(bow.group, 1)
      assert.equal(hero.order, 'follow')
    }
    assert.equal(game.exposed[1], false)
    const hp = game.camps[1]
    tick(60 * 3)
    assert.equal(game.exposed[1], true)
    assert(game.camps[1] < hp)
    // Missing slots are not casualties. Both orders retain their siege.
    tick(60 * 3)
    assert.equal(game.exposed[1], true)
  }
})

test('a defender can contest a tank wreck at a repairable factory or destroy the claimed hull', () => {
  const { b, hero, rival, blue, left, input, tick } = field()
  const pos = { x: 1250, y: 870 }
  const p = b.land.add(1, -1, 'factory', pos, true)
  b.land.hit(p, 1e5, 0)
  p.down = 0
  Object.assign(hero, { x: pos.x - 40, y: pos.y })
  Object.assign(rival, { x: pos.x + 40, y: pos.y, dir: Math.PI })
  Object.assign(left[0], pos)
  input({ interact: true })
  tick(6)
  assert.equal(b.loot[0].owner, 0)
  input({ interact: true }, 1)
  tick(4)
  assert.equal(p.upgrade, null)
  assert.equal(b.loot[0].owner, -1)
  input({ interact: true })
  tick(4)
  assert.equal(b.loot[0].owner, 0)
  const crew = b.loot[0].worker
  assert(crew >= 0)
  Object.assign(rival, { dir: Math.PI })
  b.fight.strike(rival, 'light', 42)
  assert.equal(b.loot.length, 1)
  b.fight.strike(rival, 'heavy', 99)
  tick(2)
  assert.equal(b.loot.length, 0)
  assert.equal(left[crew].duty, undefined)
  assert.equal(blue.asset, null)
  assert(choices(b, 1).some((x) => x.action === 'mend'))
})

test('each paired slot starts at the same offset from its own camp, then follows local terrain', () => {
  const { b, input, left, right, tick } = field(100)
  b.creatures = []
  for (let n = 0; n < left.length; n++) {
    assert.equal(left[n].y-CAMPS[0].y, right[n].y-CAMPS[1].y)
    assert(Math.abs(left[n].x + right[n].x - CAMPS[0].x - CAMPS[1].x) < .01)
    assert.equal(left[n].kind, right[n].kind)
    assert.equal(left[n].speed, right[n].speed)
    assert.equal(left[n].formation.y, right[n].formation.y)
    // Compress ranks to force several simultaneous contacts.
    left[n].x = CAMPS[0].x + (left[n].x - CAMPS[0].x) * 0.63
    right[n].x = CAMPS[0].x + CAMPS[1].x - left[n].x
  }
  for (const s of [0, 1] as const) input({ order: 'hold' }, s)
  tick(140)
  for (let n = 0; n < left.length; n++) {
    assert(dist2(left[n], CAMPS[0]) < 500**2)
    assert(dist2(right[n], CAMPS[1]) < 500**2)
    assert(!isWater(left[n], false) && !isWater(right[n], false))
  }
})

test('there is space to repair a tower after both wings of an adjacent gate go up', () => {
  const { b } = field()
  for (const side of [0, 1] as const)
    for (const site of [CAMPS[side], ...b.sites.slice(0, 3), ...b.sites.slice(4, 6)]) {
      const home = site === CAMPS[side]
      const tower = economicPoint(site, 2, home, side)
      const gate = economicPoint(site, 5, home, side)
      for (const offset of [-63, 0, 63]) {
        const p = { x: gate.x, y: gate.y + offset }
        assert(dist2(p, tower) > 80 ** 2)
        assert(!isWater(p, false))
      }
    }
})

test('a gate physically intercepts an orc raid on a working factory', () => {
  const { b, tick } = field()
  b.creatures = []
  b.wild.schedule('orcs', 0)
  tick(2)
  const chief = b.creatures.find((m) => m.kind === 'chief' && m.x < MID.x)!
  assert(chief)
  b.creatures = [chief]
  const gate = b.land.add(0, -1, 'gate', { x: chief.x + 48, y: chief.y }, true)
  const factory = b.land.add(0, -1, 'factory', { x: chief.x + 158, y: chief.y }, true)
  tick(60 * 4)
  assert(gate.hp < gate.max)
  assert.equal(factory.down, 0)
  assert.equal(factory.hp, factory.max)
  b.land.hit(gate, 1e5, 1)
  tick(60 * 6)
  assert(factory.down > 0)
})

test('fixed event warnings identify the actual road, merchant, ice crossing or boss location', () => {
  for (const name of ['orcs', 'merchant', 'boss', 'freeze', 'storm', 'eruption'] as const) {
    const { b, tick } = field()
    b.creatures = []
    b.wild.schedule(name, 0.25, 1)
    const points = eventPoints(name, b.event!.route)
    tick(18)
    if (name === 'merchant') for (const p of points) assert(b.loot.some((item) => dist2(item, p) < 1))
    else if (name === 'boss' || name === 'orcs')
      for (const p of points) assert(b.creatures.some((m) => dist2(m, p) < 15 ** 2))
    else if (name === 'freeze') {
      assert(b.freeze)
      assert.deepEqual(points, [{ x: MID.x, y: FROST }])
    } else {
      assert.equal(points.length, 2)
      assert.deepEqual(b.event!.points, points)
      assert.deepEqual(b.event!.hold, [0, 0])
    }
  }
})
