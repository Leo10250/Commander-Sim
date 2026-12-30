import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { coachTarget, hireTarget, previewLesson, receivingSquad, teacherRoute, teacherTarget, workshopYard, WORKSHOP_TICKS } from '../src/game/workshop'

function field() {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening: true, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, hero = g.heroes[0], j = b.journey!, o = j.opening!, guilds = j.guilds
  const { towns, horde } = b.frontier!, home = towns[0], forge = towns.find(t => t.site === 4)!
  const advance = (n: number) => { for (let i = 0; i < n; i++) g.advance() }
  const square = (t: typeof home) => Object.assign(hero, {x:t.x,y:t.y})
  const step = (n: number) => {
    for (let i = 0; i < n; i++) {
      g.tick += 2
      guilds.advance()
    }
  }
  return { g, b, hero, j, o, guilds, towns, horde, home, forge, advance, square, step }
}

test('A real defense offers a teacher. Her wagon must reach the forge before the first deliberate hire.', () => {
  const { b, hero, j, o, guilds, towns, horde, home, advance, square } = field()
  advance(6)
  square(home)
  for (const m of b.wild.militia(home.wild)) b.wild.damage(m, 3000, 0, true, true)
  j.win(home)
  assert.ok(j.found())
  advance(18)
  assert.ok(o.build('tower'))
  advance(360)
  for (const m of b.creatures) if (m.hp && horde!.destination(m) === home.id) b.wild.damage(m, 3000, 0, true, true)
  advance(130)
  assert.equal(o.result, 'saved')
  const cart = guilds.view.wagons.find(w => w.waiting)!
  const dest = towns[cart.to]
  assert.ok(dist2(hero, cart) < 132**2)
  assert.equal(cart.leader, 'Suri')
  assert.equal(dest.culture, 'forge')
  const lesson = previewLesson(dest, cart.craft, guilds.house(dest.id))
  assert.equal(lesson.role, 'ironwing')
  assert.ok(!lesson.known && !lesson.hostile)
  guilds.act(false, teacherTarget(cart, dest, guilds.house(dest.id)))
  assert.ok(!cart.waiting && !cart.guided && cart.rescued)
  assert.ok(!guilds.house(dest.id)?.crafts.includes('dragon'))
  for (let i = 0; i < 15 && guilds.view.wagons.includes(cart); i++) advance(100)
  assert.ok(!guilds.view.wagons.includes(cart))
  const q = guilds.house(dest.id)!
  assert.equal(q.unit, 'ironwing')
  assert.ok(!q.established && q.routes?.some(r => r.wagon === cart.id && r.leader === 'Suri'))
  assert.ok(q.unload && dist2(cart,q.unload) === 0)
  // Blackthorn can come under attack while the teacher is on her way.
  square(dest)
  advance(28)
  for (const m of b.creatures) if (m.hp && dist2(m, dest) < 410**2) b.wild.damage(m, 3000, 0, true, true)
  advance(150)
  assert.equal(j.town, dest.id)
  assert.ok(j.found())
  advance(WORKSHOP_TICKS + 10)
  assert.ok(q.established && !q.unload)
  assert.ok(!guilds.view.members.some(k => k.side === 0 && k.kind === 'ironwing'))
  guilds.act(false, hireTarget(q, 0))
  const k = guilds.view.members.find(k => k.side === 0 && k.kind === 'ironwing')!
  assert.equal(k.leader, cart.leader)
  assert.equal(k.craft, 'dragon')
  assert.ok(dist2(guilds.body(k)!, workshopYard(dest)) < 64**2)
  const results = j.reports.flatMap(e => e.kind === 'lesson' && e.wagon === cart.id ? [e.step] : [])
  assert.deepEqual(results, ['offered','arrived','ready'])
  assert.ok(j.reports.some(e => e.kind === 'hire' && e.name === cart.leader && !e.auto && e.role === 'ironwing' && !e.squad))
})

test('Spontaneous duplicate arrivals retain both trips. A different craft invalidates a teacher offer.', () => {
  const { b, guilds, j, forge, towns, square, step } = field()
  square(forge)
  b.land.occupy(forge.site, 0)
  forge.owner = 0
  const first = guilds.send(forge, 'dragon', forge.id, undefined, 'Anya')!
  step(2)
  const q = guilds.house(forge.id)!
  const start = q.arrived
  const second = guilds.send(forge, 'dragon', forge.id, undefined, 'Bram')!
  step(2)
  assert.equal(q.arrived, start)
  assert.deepEqual(q.routes?.map(r => r.wagon), [first.id,second.id])
  assert.equal(q.legacy, first.leader)
  assert.ok(j.reports.some(e => e.kind === 'lesson' && e.step === 'arrived' && e.name === second.leader && e.known))
  q.established = 1
  const offer = () => {
    const to = teacherRoute(towns, guilds.view.houses, forge, q.crafts[0], t => j.unliving.occupied(t))!
    return coachTarget(q,to,guilds.house(to.id))
  }
  const old = offer()
  guilds.receive(forge, 'wolf', 'Cora')
  assert.equal(q.unit, 'ironwing')
  guilds.act(true, old)
  assert.ok(!guilds.view.wagons.some(w => w.guided))
  guilds.act(true, offer())
  const coach = guilds.view.wagons.find(w => w.guided)!
  assert.equal(coach.craft, 'wolf')
  assert.equal(coach.leader, 'Cora')
})

test('Guiding preserves the planned road. A change of rulers stops a dispatched teacher until new orders.', () => {
  const { guilds, j, forge, hero, square, towns, step } = field()
  const w = guilds.send(hero, 'spirit', forge.id, undefined, 'Edda')!
  guilds.act(true, 'guilds:lead:' + w.id)
  assert.ok(w.guided)
  const planned = teacherTarget(w, forge)
  const orchard = towns[1]
  square(orchard)
  // The original destination remains selectable in another town.
  guilds.act(true, planned)
  assert.ok(!w.guided && w.to === forge.id)
  forge.orcs = true
  Object.assign(w, {x:forge.x-130, y:forge.y})
  step(12)
  assert.ok(w.held && !guilds.house(forge.id))
  assert.equal(j.reports.filter(e => e.kind === 'lesson' && e.step === 'held').length, 1)
  square(forge)
  Object.assign(hero, {x:w.x, y:w.y})
  guilds.act(false, planned)
  assert.ok(w.held)
  assert.equal(j.reports.at(-1)?.kind, 'changed')
  guilds.act(true, 'guilds:lead:' + w.id)
  square(orchard)
  guilds.act(true, teacherTarget(w, orchard))
  assert.equal(w.to, orchard.id)
  assert.ok(!guilds.house(orchard.id))
  Object.assign(w, {x:orchard.x, y:orchard.y})
  step(12)
  assert.equal(guilds.house(orchard.id)?.unit, 'mercy')
  assert.ok(!guilds.house(forge.id))
})

test('A hostile lesson needs a fresh confirmation. Losing the wagon loses the lesson.', () => {
  const { guilds, j, g, hero, forge, step } = field()
  const w = guilds.send(hero, 'mirror', forge.id, undefined, 'Uma')!
  const safe = teacherTarget(w, forge)
  forge.orcs = true
  guilds.act(false, safe)
  assert.equal(j.reports.at(-1)?.kind, 'changed')
  assert.ok(!w.rescued)
  guilds.act(false, teacherTarget(w, forge))
  assert.ok(w.rescued)
  g.tick = 28
  j.unliving.spawn('ghoul', w, 0, true)
  step(1)
  assert.equal(w.hp, 130)
  const foe = j.unliving.spawn('ghoul', w, 0)
  for (let i=0; i<10; i++) {
    Object.assign(foe, {x:w.x,y:w.y})
    g.tick += 28
    step(1)
  }
  assert.ok(!guilds.view.wagons.includes(w))
  assert.ok(!guilds.house(forge.id))
  assert.deepEqual(j.reports.flatMap(e => e.kind === 'lesson' && e.wagon === w.id ? [e.step] : []), ['ambushed','lost'])
})

test('A squad order invalidates an old hire preview. Only the confirmed workshop consumes stock.', () => {
  const { b, j, guilds, forge, square } = field()
  square(forge)
  b.land.occupy(forge.site, 0)
  forge.owner = 0
  const q = guilds.receive(forge, 'spirit', 'Mara')
  q.established = -100
  q.made = 2
  const supply = j.nations.view.stores[forge.id].stock
  supply.fruit = 1
  const old = hireTarget(q, 0)
  const w = guilds.send(forge, 'wolf', 1)!
  guilds.act(true, 'guilds:lead:' + w.id)
  assert.ok(j.join(forge, 'archer'))
  const squad = sendFieldOrder(b, 0, [0], {x:forge.x,y:forge.y,mission:'guard',site:forge.site,post:-1})
  assert.equal(squad, 1)
  const group = receivingSquad(forge, b.teams[0].squads)
  assert.equal(group, squad)
  guilds.act(false, old)
  assert.ok(!guilds.view.members.some(k => k.kind === 'mercy'))
  assert.equal(supply.fruit, 1)
  guilds.act(false, hireTarget(q, group))
  assert.ok(!supply.fruit && w.guided)
  const k = guilds.view.members.find(k => k.kind === 'mercy')!
  assert.equal(b.units(0)[k.soldier!].group, group)
  const hire = j.reports.at(-1)
  assert.ok(hire?.kind === 'hire' && hire.squad === group && hire.cost === 'fruit')
})

test('First piercing fire reports actual targets once and retains the original teacher', () => {
  const { g, b, j, guilds, forge, square } = field()
  square(forge)
  b.land.occupy(forge.site, 0)
  forge.owner = 0
  const q = guilds.receive(forge, 'dragon', 'Suri')
  q.established = -100
  guilds.receive(forge, 'wolf', 'Edda')
  guilds.receive(forge, 'storm', 'Nora')
  assert.equal(q.unit, 'ironwing')
  guilds.act(false, hireTarget(q, 0))
  const u = b.units(0)[0], k = guilds.member(u)!
  assert.equal(k.leader, 'Suri')
  const foes = [130, 220].map(dx => j.unliving.spawn('revenant', {x:u.x+dx, y:u.y}, 0))
  for (let i=0; i<2; i++) {
    g.tick = k.ready
    guilds.sorties.fight(k, u, forge)
    assert.ok(k.cast)
    g.tick += k.cast.wind
    guilds.sorties.fight(k, u, forge)
  }
  assert.ok(foes.every(m => m.hp < m.max))
  const hits = j.reports.filter(e => e.kind === 'piercing')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].hits, 2)
  assert.equal(hits[0].name, 'Suri')
})
