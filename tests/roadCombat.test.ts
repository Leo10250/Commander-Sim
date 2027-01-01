import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Fellowship } from '../src/game/fellowship'
import { roadAhead } from '../src/game/kingsRoad'
import { HERO_HP, dist2, neutral, type Vec } from '../src/game/model'
import { recoverOnRoad } from '../src/game/roadCombat'
import { fieldHealth, maxHealth } from '../src/game/vitals'
import { ADVENTURE_RANKS } from '../src/game/skillRules'
import { pack, unpackSolo } from '../src/game/wire'
import { fieldActions } from '../src/view/fieldActions'

function adventure(opening = true, seed = 351) {
  const g = new Battle(40, 1, {
    seed, adventure: true, growth: true, opening: opening || undefined,
    plans: [defaultPlan(), defaultPlan()],
  }, true)
  const b = g.basin!, h = g.heroes[0]
  return { g, h, b, team: b.teams[0] }
}

test('The Hollow King and a distant wounded dragon leave the new adventurer to the scout', () => {
  for (const seed of [20,43]) {
    const { g,h,b }=adventure(true,seed)
    for (let i=0;i<300;i++) g.advance()
    assert.equal(h.hp,maxHealth(h))
    assert.equal(b.frontier!.view.rescue!.phase,'scout')
  }
})

function rescueCompany() {
  const game = adventure()
  const { g, h, b, team } = game
  const f = b.frontier!, j = b.journey!, road = f.roadsfolk!, rescue = f.view.rescue!
  const distance = (v: Vec) => Math.sqrt(dist2(h, v))
  const nearest = (a: Vec, c: Vec) => distance(a) - distance(c)
  const walk = (target: Vec, reach = 42) => {
    const d = distance(target)
    const heading = d > reach ? { dx: (target.x - h.x) / d, dy: (target.y - h.y) / d } : {}
    g.input(0, { ...neutral(), ...heading, auto: true })
    g.advance()
  }
  assert.equal(rescue.phase, 'scout')
  assert.equal(road.acceptEscort(), false)
  const phase = () => f.view.rescue!.phase
  for (let i = 0; i < 1200 && phase() !== 'waiting'; i++) {
    const foes = phase() === 'scout' ? [rescue.scout] : rescue.foes
    walk(b.creatures.filter(m => m.hp && foes.includes(m.id)).sort(nearest)[0] ?? rescue)
  }
  assert.equal(phase(), 'waiting')
  assert.ok(h.hp > 0 && h.hp < maxHealth(h))
  assert.equal(team.renown,1+Math.floor(h.battleMarks!/4))
  assert.equal(j.followers, 0)
  assert.ok(!f.view.folk!.some(u => u.inviteUntil))
  assert.ok(road.acceptEscort())
  assert.equal(road.acceptEscort(), false)
  assert.deepEqual(f.view.fellowship!.map(c => c.name), ['Aldric', 'Mara'])
  const invitation = j.reports.find(e => e.kind === 'guards')
  assert.deepEqual(invitation?.names, ['Aldric', 'Mara'])
  assert.equal(invitation?.gain, 0)
  assert.equal(team.mastery,1)
  assert.equal(team.renown,2)
  return { ...game, f, j, road, distance, nearest, walk }
}

test('Fight from the roadside to Redwake. Each recruit waits for a real invitation.', () => {
  const { g, h, b, f, j, road, distance, nearest, walk } = rescueCompany()

  const town = f.towns[0]
  for (let i = 0; i < 1500 && j.town !== town.id; i++) {
    const enemy = b.creatures.filter(m => m.hp && !m.militia?.friendly && distance(m) < 210).sort(nearest)[0]
    if (enemy) walk(enemy)
    else if (distance(town) <= 215) walk(town)
    else {
      const ahead = roadAhead(h, town, j.walking.breaches, 1)
      walk(b.navigation.roam(h, ahead && distance(ahead) > 4 ? ahead : town), 1)
    }
  }
  assert.equal(j.town, town.id)
  assert.equal(h.life,0)
  assert.ok(b.teams[0].mastery>=1)
  assert.ok(['battle','roadRescue'].includes(b.teams[0].promotions![0][2]))
  assert.equal(b.deeds!.available('stronghold',town.wild),false)
  assert.equal(j.nations.princes.view.merchants[2].hiring, undefined)
  assert.equal(f.view.fellowship!.length, 2)
  // A stronger party can finish at the gate before a traveller arrives.
  // Reproduce a shared victory with a fresh raider on the road.
  const traveller=f.view.folk!.find(u=>u.hp && u.role==='wanderer')!
  const raider=b.wild.roamer('raider',{x:h.x+16,y:h.y},600)
  Object.assign(traveller,{x:raider.x,y:raider.y,hit:g.tick-60})
  road.advance()
  assert.ok(raider.hp < raider.max && raider.hp > 0)
  assert.ok(b.wild.damage(raider,1000,0,false,true))
  road.advance()
  const frame = unpackSolo(pack(g))
  const visitor = frame.basin!.frontier!.folk!.find(u => u.inviteUntil)
  assert.ok(visitor && visitor.role === 'wanderer')
  const action = fieldActions(frame).find(a => a.message?.type === 'invite')
  assert.deepEqual(action?.message, { type: 'invite', round: g.round, actor: visitor.id })
  assert.ok(road.invite(visitor.id))
  assert.equal(road.invite(visitor.id), false)
  assert.equal(j.reports.find(e => e.kind === 'ally')?.name, visitor.name)
  assert.deepEqual(f.view.fellowship!.map(c => c.name), ['Aldric', 'Mara', visitor.name])
  assert.ok(!fieldActions(unpackSolo(pack(g))).some(a => a.message?.type === 'invite'))
})

test('Losing both guards leaves real shelter, a reachable pledge and one town volunteer', () => {
  const { g, h, b } = adventure()
  const f = b.frontier!, j = b.journey!, r = f.view.rescue!
  const [redwake, ashwick] = f.towns
  const advance = (n:number) => { for (let i=0; i<n; i++) g.advance() }
  advance(6)
  for (const person of f.view.folk!) if (person.role === 'guard') person.hp = 0
  for (const m of b.creatures) if (m.id === r.scout || r.foes.includes(m.id)) b.wild.clash(m, 5000)
  advance(12)
  assert.equal(r.phase, 'missed')
  assert.equal(j.opening!.view.rest, undefined)
  assert.equal(f.roadsfolk!.acceptEscort(), false)
  for (let i=0; i<900 && !j.heart.mira.arrived; i++) g.advance()
  assert.equal(j.escort, false)
  assert.equal(j.followers, 0)
  assert.deepEqual(j.reports.map(e => e.kind), ['missed'])
  assert.equal(j.opening!.view.rest, ashwick.id)
  Object.assign(h, { x:ashwick.x, y:ashwick.y, hp:fieldHealth(h) })
  recoverOnRoad(b, h)
  assert.ok(h.hp > fieldHealth(h))
  assert.ok(!j.offers.includes(redwake.id))
  // A separate party can finish the garrison after the rescue is missed.
  for (const m of b.wild.militia(redwake.wild)) b.wild.clash(m, 5000)
  Object.assign(h, { x:redwake.x, y:redwake.y })
  advance(12)
  assert.equal(j.town, redwake.id)
  assert.ok(j.found())
  advance(18)
  assert.ok(j.offers.includes(ashwick.id))
  assert.equal(j.followers, 1)
  assert.equal(j.reports.find(e => e.kind === 'volunteer')?.role, b.units(0)[0].kind)
})

test('At Redwake a starting party can win the fight the lone hero loses. A promotion leaves a margin.', () => {
  const fight = (promoted:boolean, company:boolean, pursue:boolean) => {
    const { g, h, b, team } = adventure()
    const f = b.frontier!, town = f.towns[0]
    for (let i=0; i<6; i++) g.advance()
    // Stage the same approach to the four real guards in each case.
    const guards = b.wild.militia(town.wild)
    Object.assign(h, { x:town.x-107, y:town.y+8, dir:0, invuln:0 })
    if (company) {
      Object.assign(f.view.rescue!, { phase:'waiting', x:h.x, y:h.y })
      assert.ok(f.roadsfolk!.acceptEscort())
      for (const u of b.units(0).filter(u => u.hp)) Object.assign(u, { x:h.x-36, y:h.y+(u.slot ? 32 : -32) })
      g.army.command(h, 'charge', g.tick)
    }
    if (promoted) {
      b.deeds!.achieve('roadRescue',0)
      b.deeds!.achieve('tradeRun','0-1')
      assert.equal(team.mastery,1)
    }
    for (let i=0; i<720 && h.hp && guards.some(m => m.hp); i++) {
      const foe = guards.filter(m => m.hp).sort((a,c) => dist2(a,h) - dist2(c,h))[0]
      const d = Math.sqrt(dist2(foe,h))
      const movement = pursue && d > 42 ? { dx:(foe.x-h.x)/d, dy:(foe.y-h.y)/d } : {}
      g.input(0, { ...neutral(), ...movement, auto:true })
      g.advance()
    }
    return { hp:h.hp, cleared:guards.every(m => !m.hp), tick:g.tick }
  }
  assert.equal(fight(true, true, false).cleared, false)
  const starter = fight(false, false, true)
  const party = fight(false, true, true)
  const promoted = fight(true, true, true)
  assert.ok(!starter.cleared && party.cleared && promoted.cleared)
  assert.ok(party.hp > 0 && promoted.hp > party.hp)
  assert.ok(promoted.tick<party.tick)
})

test('The company can draw defenders out of Redwake on a paid trade run, even when the gate closes', () => {
  const { g, b, j, f, walk, distance } = rescueCompany()
  const market = j.nations.princes.view, m = market.merchants.find(w => w.hiring)!
  const home = f.towns[0], guards = b.wilderness[home.wild]
  for (let i=0; i<24; i++) walk(m)
  assert.equal(m.good, 'fruit')
  assert.equal(m.stopped, true)
  assert.ok(fieldActions(unpackSolo(pack(g))).some(a=>a.id==='barter:escort:'+m.id))
  j.nations.act()
  assert.equal(m.contract, g.tick)
  for (let i=0; i<425; i++) walk(m)
  // Other travellers can kill a guard at home while we are away.
  const attackers=b.creatures.filter(u=>u.hp && b.wild.post(u)===home.wild && distance(u)<350)
  assert.equal(attackers.length,2)
  assert.ok(guards.guards<=2)
  assert.ok(distance(m)<160)
  assert.ok(m.ambushed)
  for (let i=0; i<1800 && m.contract!==undefined; i++) {
    // Close the gap to fight off the two thieves. The companions now
    // march at their own pace and can still be catching up to the cart.
    f.towns[m.to].danger=true
    walk(m,m.ambushed?25:42)
  }
  assert.equal(m.contract,undefined)
  assert.equal(market.news?.kind,'turned')
  assert.equal(market.news?.find,'moth')
  assert.equal(m.sales,0)
  assert.equal(m.good,'fruit')
})

test('An invitation cannot enlist a distant wanderer or outlive the meeting', () => {
  const { g, h, b } = adventure()
  const f = b.frontier!, visitor = f.view.folk!.find(u => u.role === 'wanderer')!
  visitor.inviteUntil = 600
  Object.assign(visitor, { x: h.x + 250, y: h.y })
  assert.equal(f.roadsfolk!.invite(visitor.id), false)
  visitor.x = h.x
  g.tick = visitor.inviteUntil
  assert.equal(f.roadsfolk!.invite(visitor.id), false)
  assert.equal(b.journey!.followers, 0)
})

test('The sword and dash grow with promotions. Incoming damage stays constant without talents.', () => {
  const { g, h, b, team } = adventure()
  h.invuln = 0
  const boss = b.wild.roamer('chief', h, 9000)
  const damage = (attack: () => void) => {
    const before = boss.hp
    attack()
    return before - boss.hp
  }
  const results = [0, ...ADVENTURE_RANKS].map(at => {
    while(team.renown<at)b.deeds!.achieve('hunt',team.renown)
    const hp = h.hp
    g.hitHero(h, boss, 40, 0, 'special')
    return [
      damage(() => b.interactStrike(h, 'light', 54)),
      damage(() => b.interactStrike(h, 'heavy', 126)),
      damage(() => b.fight.dashSlash(h)),
      hp - h.hp,
    ]
  })
  assert.deepEqual(results[0], [30,69,0,40])
  for (let i=1;i<results.length;i++) {
    const [light,heavy,dash,incoming] = results[i], [prevLight,prevHeavy,prevDash] = results[i-1]
    assert.ok(light>prevLight && heavy>prevHeavy && dash>prevDash)
    assert.equal(incoming,40)
  }
  assert.deepEqual(results.at(-1),[89,207,125,40])
  const rival = g.heroes[1]
  g.hitHero(rival, boss, 40, 0, 'special')
  assert.equal(rival.hp, HERO_HP - 40)
})

test('A freezing fan still catches a mob but cannot keep a boss staggered on every tap', () => {
  const { h, b } = adventure()
  const boss = b.wild.roamer('chief', h, 900)
  const stray = b.wild.roamer('wolf', h, 90)
  b.journey!.treasures.award('glacier', h)
  b.journey!.treasures.strike('light')
  assert.equal(boss.hp, 896)
  assert.ok(b.wild.free(boss))
  assert.equal(stray.hp, 86)
  assert.ok(!b.wild.free(stray))
  b.interactStrike(h, 'bash', 26)
  assert.ok(!b.wild.free(boss))
})

test('Ashwick offers shelter after the wagon arrives. A threatened town cannot restore full health.', () => {
  const { h, b } = adventure()
  const f = b.frontier!, ashwick = f.towns.find(t => t.site === 0)!
  Object.assign(h, { x: ashwick.x, y: ashwick.y, hp: fieldHealth(h) - 1 })
  b.journey!.escort = true
  const rest = () => { for (let i = 0; i < 360; i++) recoverOnRoad(b, h) }
  rest()
  assert.equal(h.hp, fieldHealth(h))
  const wagon = f.wagons.find(w => w.flight)!
  Object.assign(wagon, { x: ashwick.x, y: ashwick.y })
  b.journey!.civilization.mira.arrive(wagon, ashwick)
  rest()
  assert.equal(h.hp, maxHealth(h))
  ashwick.danger = true
  h.hp -= 100
  rest()
  assert.equal(h.hp, maxHealth(h) - 100)
  ashwick.danger = false
  b.journey!.escort = false
  ashwick.owner = 0
  rest()
  assert.equal(h.hp, maxHealth(h))
})

test('Aldric helps when hurt, but does not erase every scratch on the road', () => {
  const { g, h, b } = adventure()
  const party = new Fellowship(b, { ...b.frontier!.view })
  assert.ok(party.enlist(h, 'Aldric'))
  h.hp -= 100
  party.advance()
  assert.equal(h.hp, maxHealth(h) - 100)
  h.hp = 130
  party.advance()
  assert.equal(h.hp, 149)
  g.tick += 479
  party.advance()
  assert.equal(h.hp, 149)
  g.tick++
  party.advance()
  assert.equal(h.hp, fieldHealth(h))
})

test('Falling before founding returns the adventurer nearby without a free full heal', () => {
  const { g, h } = adventure()
  h.hp = 0
  g.advance()
  assert.equal(h.act, 'dead')
  for (let i = 0; i < 155 && !h.hp; i++) g.advance()
  assert.equal(h.hp, fieldHealth(h))
  assert.equal(h.slot, -1)
  assert.ok(h.invuln > 0)
})

test('Existing adventure trials still use the full starter sword and normal incoming damage', () => {
  const { g, h, b } = adventure(false)
  h.invuln = 0
  const foe = b.wild.roamer('invader', h, 110)
  g.hitHero(h, foe, 32, 0, 'special')
  b.interactStrike(h, 'light', 54)
  assert.equal(foe.hp, 56)
  assert.equal(h.hp, HERO_HP - 32)
})
