import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { chroniclePrompt } from '../src/game/chronicle'
import { defaultPlan, TYPES } from '../src/game/content'
import type { Kin } from '../src/game/diaspora'
import { baseLimit } from '../src/game/muster'
import { maxHealth } from '../src/game/vitals'
import { pack, unpackSolo } from '../src/game/wire'
import { fieldActions } from '../src/view/fieldActions'

function road(opening=true) {
  const g = new Battle(40, 1, {
    seed: 351, growth: true, adventure: true, opening:opening||undefined, plans: [defaultPlan(), defaultPlan()],
  }, true)
  const h = g.heroes[0], b = g.basin!, j = b.journey!, dead = j.unliving, c = dead.crown
  const { graves, allies } = dead.view
  graves.length = 0
  return { g, h, b, j, dead, c, graves, allies }
}

test('A battlefield restores the horn once and leaves the dead for a separate, earned rite', () => {
  const { g, h, b, j, dead, c, graves, allies } = road()
  const actions = () => fieldActions(unpackSolo(pack(g)))
  for (let i = 0; i < 5; i++) dead.remember(h, 'pike')
  j.chronicle.advance()
  const history = j.chronicle.view
  b.teams[0].horn=0
  assert.equal(chroniclePrompt(history, h, !!j.opening), 'salvage')
  assert.ok(actions().some(a => a.id === 'history:salvage'))
  assert.ok(!actions().some(a => a.id.startsWith('rite:')))
  b.teams[0].horn = 0
  assert.ok(j.chronicle.use())
  assert.equal(j.chronicle.use(), false)
  assert.equal(b.teams[0].horn, 100)
  assert.equal(j.reports.at(-1)?.kind, 'horn')
  assert.equal(dead.rite(false), false)
  assert.equal(allies.length, 0)
  assert.equal(graves.length, 5)

  const king = dead.hostiles.find(m => m.undead.role === 'king')!
  Object.assign(king, {x:h.x, y:h.y, hp:0})
  dead.death(king)
  dead.advance()
  assert.equal(c.view.stage, 1)
  assert.equal(j.reports.filter(r => r.kind === 'crown').length, 1)
  assert.deepEqual(actions().filter(a=>a.id.startsWith('rite:')).map(a=>a.id),['rite:throne:false','rite:throne:true'])
  assert.equal(dead.rite(false),false)
  assert.ok(dead.rite(false,'throne'))
  assert.ok(dead.rite(false))
  assert.equal(dead.view.allies.length, 1)
  assert.equal(graves.length, 4)
  assert.equal(dead.rite(false), false)
  assert.ok(!actions().some(a => a.id.startsWith('rite:')))
})

test('Grave Medic and Bell Knight assist heal first and share Crown limits on revival', () => {
  const { g, h, b, j, dead, c, graves, allies } = road()
  const t = b.frontier!.towns[0], s = j.guilds.sorties
  function recruit(kind:'mercy'|'relic') {
    assert.ok(j.join(h, kind === 'mercy' ? 'healer' : 'graveKnight'))
    const u = b.units(0)[b.teams[0].muster!.entered-1]
    const k:Kin = {town:t.id, kind, side:0, soldier:u.slot, serial:u.serial,
      born:0, ready:0, honors:0, veteran:false}
    j.diaspora.members.push(k)
    return () => {
      g.tick = Math.max(g.tick, k.ready)
      s.fight(k,u,t)
      assert.ok(k.cast)
      g.tick += k.cast.wind
      s.fight(k,u,t)
    }
  }
  const medic = recruit('mercy'), bell = recruit('relic')
  const captain = dead.remember(h, 'pike', {name:'Rowan', side:0})
  dead.remember(h, 'giant', {side:0})
  const soldier = dead.remember(h, 'pike', {side:0})
  h.hp = 150
  medic()
  assert.equal(h.hp, 167)
  dead.spawn('revenant', h, 0)
  bell()
  assert.equal(h.hp, 179)
  assert.equal(allies.length, 0)
  assert.equal(graves.length, 3)

  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  medic()
  assert.equal(allies[0].undead.memory?.id, soldier.id)
  assert.ok(graves.includes(captain))
  assert.equal(c.view.raised, 1)
  assert.equal(c.cast(false), false)
  assert.ok(c.view.cooldown > g.tick)
})

test('Ghost Bell horn and passive crew require an earned Crown and share its rank and cooldown', () => {
  const { g, h, j, c, dead, graves, allies } = road()
  j.citadel.trial('ossuary')
  j.citadel.horn()
  j.citadel.advance()
  assert.equal(allies.length, 0)
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  j.citadel.horn()
  assert.equal(allies.length, 1)
  j.citadel.advance()
  assert.equal(allies.length, 1)
  g.tick = 168
  j.citadel.advance()
  assert.equal(allies.length, 2)
  assert.equal(c.view.raised, 2)
  assert.ok(graves.some(g => g.kind === 'giant'))
  assert.equal(c.cast(false), false)
})

test('Assistants cannot take a hearse claim, reach a remote grave or spend a high-rank wall on an empty cast', () => {
  const { h, dead, c, graves, allies } = road()
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  c.view.stage = 4
  dead.remember({x:h.x+450, y:h.y}, 'knight')
  dead.remember(h, 'axe').claimed = 3
  assert.equal(c.assist(graves, 4, -1), false)
  assert.equal(c.view.cooldown, 0)
  assert.equal(c.view.wall, undefined)
  assert.equal(allies.length, 0)
  const giant = dead.remember(h, 'giant')
  assert.ok(c.assist(graves, 4, -1))
  assert.equal(allies[0].undead.memory?.id, giant.id)
  assert.equal(graves.length, 2)
  assert.equal(c.view.wall, undefined)
})

test('Hostile raising still works. A stolen captain requires Soulbinder to answer the horn', () => {
  const { g, h, dead, c, allies } = road()
  const fallen = dead.remember(h, 'pike', {name:'Rowan', side:0})
  const knight = dead.raise(fallen, h, false, 0)!
  knight.undead.broken = true
  assert.equal(dead.horn(), false)
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  assert.equal(dead.horn(), false)
  c.view.stage = 3
  c.view.cooldown = 10
  assert.equal(dead.horn(), false)
  g.tick = 10
  assert.ok(dead.horn())
  assert.equal(allies[0].undead.memory?.name, 'Rowan')
  assert.ok(c.view.cooldown > g.tick)
})

test('Allied callers choose a reachable grave and spend the same cooldown as the commander', () => {
  const { g, h, dead, c, graves } = road()
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  const caller = dead.spawn('caller', h, 0, true)
  const named = dead.remember(h, 'knight', {name:'Rowan'})
  dead.remember({x:h.x+40, y:h.y}, 'archer')
  dead.guard.act(caller, h)
  assert.ok(caller.undead.cast)
  g.tick = caller.undead.cast
  dead.guard.act(caller, h)
  assert.deepEqual(graves, [named])
  assert.equal(c.view.raised, 1)
  assert.ok(c.view.cooldown > g.tick)
})

test('Even the only available rite previews a named loss and can be declined without spending it',()=>{
  const {g,h,c,dead,graves}=road()
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  const captain=dead.remember(h,'pike',{name:'Rowan',side:0})
  const offers=()=>fieldActions(unpackSolo(pack(g))).filter(a=>a.message?.type==='rite')
  const [only,...others]=offers()
  assert.equal(others.length,0)
  assert.equal(only.id,'rite:crown:true')
  assert.equal(only.confirm,only.label)
  assert.match(only.context!,/Rowan.*III/)
  assert.match(only.context!,/decide later/i)
  assert.deepEqual(graves,[captain])
  const recruit=dead.remember(h,'pike')
  const [raise,release]=offers()
  assert.equal(raise.id,'rite:crown:false')
  assert.equal(release.id,'rite:crown:true')
  assert.doesNotMatch(raise.context!,/Rowan/)
  assert.match(release.context!,/Rowan/)
  assert.equal(c.view.cooldown,0)
  assert.ok(dead.rite(false,'crown'))
  assert.equal(dead.view.allies[0].undead.memory?.id,recruit.id)
  assert.deepEqual(graves,[captain])
  assert.equal(offers().length,0)
})

test('Bell previews show both rewards, keep the target and cost nothing until one is chosen',()=>{
  for(const free of [true,false]){
    const {g,b,h,c,dead,allies,j}=road()
    const town=b.frontier!.towns[1],bell=dead.parish.bell(town,town.id)
    bell.state='black'
    bell.known=true
    Object.assign(h,{x:town.x,y:town.y})
    const before=town.population
    const frame=unpackSolo(pack(g))
    const choices=fieldActions(frame).filter(a=>a.message?.type==='rite')
    assert.equal(choices.length,2)
    for(const [i,a] of choices.entries()){
      assert.deepEqual(a.message,{type:'rite',round:g.round,expect:bell.id,mercy:!!i,...(!i?{convert:true}:{})})
      assert.equal(a.confirm,a.label)
      assert.match(a.context!,/decide later/i)
      assert.match(a.detail!,i?/\+5/:/\+1/)
    }
    const team=frame.basin!.teams[0]
    team.muster!.entered=baseLimit(team.era)
    const freed=()=>fieldActions(frame).find(a=>a.id==='rite:'+bell.id+':true')!
    assert.match(freed().detail!,/Roster full|已满/)
    frame.basin!.journey!.afterlife!.bells.find(q=>q.id===bell.id)!.town=-1
    assert.doesNotMatch(freed().detail!,/Population|人口/)
    assert.equal(c.view.stage,0)
    assert.equal(town.population,before)
    assert.ok(dead.rite(free,bell.id,undefined,!free))
    assert.equal(dead.rite(!free,bell.id),false)
    assert.equal(town.population,before+(free?5:1))
    assert.equal(allies.length,free?0:4)
    assert.equal(c.view.freed+c.view.raised,3)
    assert.ok(j.schools.includes(free?'warder':'graveKnight'))
  }
})

test('Full horn hides and preserves a one-time refill, and a partial refill shows the R effect',()=>{
  const {g,h,j,b,dead}=road()
  for(let i=0;i<5;i++)dead.remember(h,'pike')
  j.chronicle.advance()
  const salvage=()=>fieldActions(unpackSolo(pack(g))).find(a=>a.id==='history:salvage')!
  b.teams[0].horn=100
  assert.equal(salvage(),undefined)
  assert.equal(j.chronicle.use(),false)
  assert.equal(j.history.sites[0].searched,undefined)
  b.teams[0].horn=32
  assert.match(salvage().label,/Refill the horn|补满号角/)
  assert.equal(salvage().confirm,undefined)
  assert.match(salvage().detail!,/32% → 100%.*R.*6/)
})

for(const opening of [false,true])test('Nine released souls heal '+(opening?'converted':'living')+' troops and summoned undead once, up to their existing health caps', () => {
  const { g, h, b, j, c, dead, graves } = road(opening)
  assert.ok(j.join(h, 'titan'))
  for (let i = 0; i < 4; i++) g.advance()
  const soldier = b.units(0).find(u => u.hp && u.kind === 'titan')!
  const soldierCap = TYPES[soldier.kind].hp
  c.take(h)
  if(opening)assert.ok(dead.rite(false,'throne'))
  Object.assign(c.view, { stage: 4, raised: 15 })
  const giant = dead.raise(dead.remember(h, 'giant'), h, true, -1)!
  const wounded = dead.raise(dead.remember(h, 'pike'), h, true, -1)!
  const giantCap = giant.max, woundedCap = wounded.max
  soldier.hp = giant.hp = 10
  wounded.hp -= 5
  for (let i = 0; i < 9; i++) dead.remember(h, 'pike')
  assert.equal(graves.length, 9)
  assert.ok(dead.rite(true, 'crown'))
  const expected=[opening?soldierCap:145,298,woundedCap]
  assert.deepEqual([soldier.hp, giant.hp, wounded.hp], expected)
  assert.deepEqual([TYPES[soldier.kind].hp, giant.max, wounded.max], [soldierCap, giantCap, woundedCap])
  assert.equal(c.view.freed, 9)
  assert.equal(graves.length, 0)
  assert.equal(dead.rite(true, 'crown'), false)
  assert.deepEqual([soldier.hp, giant.hp, wounded.hp], expected)
})

test('The healing preview respects missing HP and the rank limit, then switches to wall-only orders',()=>{
  const {g,h,c,dead,graves}=road()
  c.take(h)
  assert.ok(dead.rite(false,'throne'))
  c.view.stage=2
  h.hp=maxHealth(h)-7
  for(let i=0;i<6;i++)dead.remember(h,'pike')
  const offers=()=>fieldActions(unpackSolo(pack(g))).filter(a=>a.message?.type==='rite')
  const release=offers()[1]
  const cap=maxHealth(h)
  assert.match(release.label,/heal once/i)
  assert.match(release.detail!,/recover 7 HP.*up to 60 HP.*undead up to 128/)
  assert.doesNotMatch(release.detail!,/\+\d|Max HP/i)
  assert.match(release.context!,/4.*2\.2/)
  assert.ok(dead.rite(true,'crown'))
  assert.equal(h.hp,cap)
  assert.equal(maxHealth(h),cap)
  assert.equal(graves.length,2)
  g.tick=c.view.cooldown
  assert.match(offers()[1].detail!,/at full HP/)
  graves.length=0
  c.view.stage=4
  g.tick=c.view.cooldown
  const orders=offers()
  assert.equal(orders.length,2)
  assert.ok(orders.every(a=>a.remote && a.detail?.includes('4') && a.context?.includes('5')))
  assert.ok(orders.every(a=>!a.context?.includes('+')))
})
