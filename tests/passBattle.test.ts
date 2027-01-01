import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES, type Kind } from '../src/game/content'
import { Button, dist2, MARCH_SPEED, neutral, RUN_SPEED } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { createPass, migratePass, orderPass, passAction, passGoal, SITES, stepPass, type PassBattle } from '../src/game/passBattle'
import { INFIRMARY, RIVER } from '../src/game/passRegion'
import { deployTrial } from '../src/game/warTrial'

function expedition(kinds: Kind[]) {
  return createPass({ hp: 400, max: 400, stamina: 100, cap: 100, weapon: 'sword' },
    kinds.map((kind, slot) => ({ kind, slot, name: slot === 0 ? 'Mara' : undefined,
      hp: TYPES[kind].hp, max: TYPES[kind].hp })))
}

test('A field expedition rescues the village, breaches the citadel, brings survivors home and teaches an existing town to forge armor', () => {
  const g = new Battle(40, 1, { seed: 351, growth: true, adventure: true, opening: true,
    plans: [defaultPlan(), defaultPlan()] }, true)
  deployTrial(g, 'frosthaven')
  const b = g.basin!, j = b.journey!, pass = j.pass!, army = j.banners!
  const ashwick = () => army.posts.find(t => t.town === 1)!
  assert.ok(passOrder(b, 'prepare') && passOrder(b, 'field'))
  const p = pass.expedition!
  const initial = p.troops.length
  assert.ok(p.troops.some(t => t.name === 'Mara'))
  assert.ok(!p.troops.some(t => t.name === 'Aldric'))
  const home = ashwick().slots.filter(slot => !p.troops.some(t => t.slot === slot))
  assert.ok(home.length >= 2 && ashwick().captain === 'Aldric')

  // Use the same eight directions available on the keyboard. No setup
  // damage, teleporting, or skipping the F interactions at the landmarks.
  const siege=p.siege!
  for (let i = 0; i < 420*60 && !p.outcome; i++) {
    if (p.village && !p.sally) {
      assert.ok(passOrder(b, 'tova') && passOrder(b, 'sally'))
      assert.ok(p.foes.some(f => f.sortie))
    }
    if(p.sally?.won&&!siege.plan && dist2(p.hero,SITES.village)<330**2)
      assert.ok(passOrder(b,'tova')&&passOrder(b,'ram'))
    const site = passGoal(p)
    if(site==='line'&&!siege.ridge){
      assert.ok(passOrder(b,'route')&&passOrder(b,'mortar'))
      continue
    }
    let dest = site === 'boss' ? p.boss : site === 'west' || site === 'east' ? SITES[site] :
      p.foes.filter(f => f.hp && f.site === site).sort((a, b) => dist2(a,p.hero)-dist2(b,p.hero))[0] ?? SITES[site]
    if(site==='gate'){
      // Meet the first charge on the muster field before hunting Skadi.
      dest=p.tick-siege.started!<650?SITES.line:p.foes.find(q=>q.marshal&&q.hp)??SITES.gate
      if(p.support?.phase==='arrived'&&p.hero.hp<205&&!p.support.usedAt)passOrder(b,'medicine')
    }
    if (site === 'bridge' && p.ballista.hp) {
      // Enter on the road rather than running diagonally into the river.
      dest = p.hero.x < RIVER.x - RIVER.half && Math.abs(p.hero.y - RIVER.bridge) > 55
        ? { x: RIVER.x - RIVER.half - 25, y: RIVER.bridge } : { x:p.ballista.x+60, y:p.ballista.y }
    }
    if (p.sally?.won && !siege.plan) dest=SITES.village
    if (p.sally && !p.sally.won) {
      dest = p.foes.filter(f => f.hp && f.sortie && dist2(f, SITES.village) < 510**2)
        .sort((a,b) => dist2(a, p.hero) - dist2(b, p.hero))[0] ?? SITES.village
    }
    const cmd = neutral()
    if (!i) cmd.order = 'charge'
    if (dist2(p.hero, dest) > (site === 'boss' ? 84 : 39)**2) {
      const dx = dest.x - p.hero.x, dy = dest.y - p.hero.y
      cmd.dx = Math.abs(dx) > Math.abs(dy)*.5 ? Math.sign(dx) : 0
      cmd.dy = Math.abs(dy) > Math.abs(dx)*.5 ? Math.sign(dy) : 0
      // Move with the army into the fortress. Run across the ballista's
      // firing lane, then strike from behind while the column catches up.
      const exposed=site==='bridge'&&p.hero.x>=2780
      const traveling=!(p.sally&&!p.sally.won)&&dist2(p.hero,dest)>295**2
      const separated=p.troops.filter(u=>u.hp&&dist2(u,p.hero)<250**2).length<4
      if(site==='gate'||site==='boss'||(!exposed&&(traveling||separated))){
        const scale=MARCH_SPEED/RUN_SPEED/Math.hypot(cmd.dx,cmd.dy)
        cmd.dx*=scale
        cmd.dy*=scale
      }
    }
    cmd.auto = true
    const close = p.foes.filter(f=>f.hp && f.site===site && dist2(f,p.hero)<100**2)
      .sort((a,b)=>dist2(a,p.hero)-dist2(b,p.hero))[0]
    const aim = site==='boss'?p.boss : close ?? (site==='bridge' && p.ballista.hp ? p.ballista : dest)
    cmd.aim = Math.atan2(aim.y-p.hero.y,aim.x-p.hero.x)
    cmd.interact = !!passAction(p)
    if((site==='bridge'||site==='mine'||site==='ridge')&&close&&!p.hero.skills!.bash)cmd.press|=Button.bash
    // Draw a wide heavy cut against the clustered gate guard. On the
    // approach, parry the nearest attacker to prime Forgeheart.
    if((site==='gate'||site==='bridge')&&close){
      cmd.held=Button.attack
      if(p.tick%83===0)cmd.press=Button.block
    }
    if (p.warnings.some(w => w.impact - p.tick === 8 && (w.kind === 'sweep' || w.kind === 'slam'))) cmd.press = Button.block
    if ((close || site==='gate' || site==='boss') && !p.hero.skills!.horn) cmd.press |= Button.horn
    g.inputs[0] = cmd
    g.advance(true)
  }
  assert.ok(p.village && p.pen && p.bridge && p.outpost && p.boss.enraged,
    `${passGoal(p)} after ${Math.round(p.tick/60)}s. HP ${p.hero.hp}, party ${p.troops.filter(u=>u.hp).length}, relief ${p.support?.phase}.`)
  assert.ok(p.sally?.won && p.sally.won > p.sally.at)
  assert.equal(p.support?.phase, 'arrived')
  assert.equal(p.support?.town, 1)
  const regulars=p.troops.filter(t=>!t.local)
  assert.ok(p.support.crew.length && regulars.length === initial + p.support.crew.length)
  assert.equal(new Set(p.troops.map(u => u.slot)).size, p.troops.length)
  assert.ok(siege.mine&&siege.ridge&&siege.breach&&siege.fallen)
  assert.equal(siege.built,'ram')
  assert.equal(siege.heart,3)
  assert.ok(siege.fired!>siege.fallen)
  assert.equal(p.outcome, 'won')
  assert.ok(p.troops.some(u => u.hp && u.kills))
  const casualties = regulars.filter(u => !u.hp && !u.name)
  assert.ok(casualties.length > 0)
  const departed = pass.lineup!
  assert.ok(passOrder(b, 'return'))
  assert.ok(pass.charged && pass.log?.outcome === 'won')
  assert.ok(pass.log.veteran)
  assert.equal(pass.log.took,regulars.length)
  assert.equal(pass.log.siege?.locals,24)
  assert.equal(pass.log.returned, departed.length - casualties.length)
  assert.ok(pass.log.after.some(after =>
    after.population !== pass.log!.before.find(before => before.town === after.town)?.population))
  for (const [i, t] of regulars.entries()) {
    const u = b.units(0)[t.slot]
    assert.equal(u.serial, departed[i].serial)
    assert.equal(u.hp, t.name ? Math.max(1, t.hp) : t.hp)
    if (u.hp) assert.ok(dist2(u, g.heroes[0]) < 250**2)
  }
  assert.equal(ashwick().captain, 'Aldric')
  const sent = new Set(p.support.crew.map(u => u.slot))
  const eligible = ashwick().slots.map(i => b.units(0)[i]).filter(u =>
    u.hp && army.stationed(u) && !b.companion(u) && ['shield','pike','warrior','archer'].includes(u.kind))
  assert.ok(eligible.every(u => !sent.has(u.slot)))
  assert.ok(passOrder(b, { forge: 1 }))
  assert.ok(b.frontier!.towns[1].life!.residents.some(r => r.name === 'Tova'))
  assert.ok(dist2(g.heroes[0],pass.forge!)<145**2)
  assert.equal(pass.forge?.trained, Math.min(2, eligible.length))
  assert.ok(eligible.slice(0,2).every(u => u.kind === 'armored'))
  assert.ok(!passOrder(b, { forge: 0 }))
  g.advance(true)
  assert.equal(g.outcome, null)
})

test('Lighting the beacon needs both a clear outpost and presence, and aid cannot bring back the fallen', () => {
  const p = expedition(['knight', 'archer'])
  Object.assign(p.hero, SITES.outpost)
  assert.equal(passAction(p), undefined)
  for (const f of p.foes) if (f.site === 'outpost') f.hp = 0
  assert.equal(passAction(p), 'outpost')
  p.hero.hp -= 170
  p.troops[0].hp = 1
  p.troops[1].hp = 0
  stepPass(p, { ...neutral(), interact: true })
  assert.equal(p.hero.hp, p.hero.max)
  assert.equal(p.troops[0].hp, p.troops[0].max)
  assert.equal(p.troops[1].hp, 0)
  assert.equal(passAction(p), undefined)
  assert.equal(passGoal(p), 'bridge')
  Object.assign(p.hero, SITES.boss)
  assert.equal(passAction(p), undefined)
  for (const t of p.towers) t.hp = 0
  assert.equal(passAction(p), 'boss')
})

test('A commander can hold the army back, then order a charge while covering the approach', () => {
  const p = expedition(['knight', 'archer'])
  stepPass(p, { ...neutral(), order: 'hold' })
  for (let i = 0; i < 320; i++) stepPass(p, { ...neutral(), dx: 1, dy: -1 })
  for (const u of p.troops) assert.ok(dist2(u, SITES.camp) < 125**2)
  stepPass(p, { ...neutral(), order: 'charge' })
  for (let i = 0; i < 60*23; i++) stepPass(p, neutral())
  assert.ok(p.foes.some(f => f.hp < f.max))
  assert.equal(p.hero.hp, p.hero.max)
  assert.ok(p.troops.every(u => dist2(u, SITES.camp) > 500**2))
})

test('A dash stops at the river. The army can cross the ford while archers hold their bank', () => {
  const p = expedition(['archer','pike','shield','pike','knight','healer'])
  const bank = RIVER.x-RIVER.half
  Object.assign(p.hero, {x: bank-22, y: 2320})
  for (let i = 0; i < 20; i++) stepPass(p, {...neutral(), dx:1, press:i ? 0 : Button.dash})
  assert.equal(p.hero.x, bank)
  p.hero.y = RIVER.ford
  for (const [i,u] of p.troops.entries()) Object.assign(u,{x:bank-120,y:p.hero.y+i*38})
  orderPass(p,'hold','archer')
  orderPass(p,'charge','knight')
  for (let i = 0; i < 60*13; i++) {
    stepPass(p,{...neutral(),dx:i<250 ? 1 : 0})
    for (const u of [p.hero,...p.troops]) if (Math.abs(u.x-RIVER.x)<RIVER.half)
      assert.ok(Math.abs(u.y-RIVER.ford) <= RIVER.ice)
  }
  assert.ok(p.troops[0].x < RIVER.x)
  assert.ok(p.troops.slice(1).every(u => u.x > RIVER.x+RIVER.half))
  orderPass(p,'follow')
  assert.deepEqual(p.orders,{})
  for (let i = 0; i < 60*15; i++) stepPass(p, neutral())
  assert.ok(dist2(p.hero,p.troops[0]) < 100**2)
})

test('The bridge gun covers the road but exposes its gears to a rear attack. The ruins protect survivors', () => {
  const run = (east: boolean, ruins = false) => {
    const p = expedition([])
    p.foes = []
    p.ruins = ruins
    Object.assign(p.hero, {x: SITES.bridge.x + (east ? 60 : -60), y: SITES.bridge.y})
    stepPass(p,{...neutral(),press:Button.attack,aim:east?Math.PI:0})
    for(let i=1;i<6;i++)stepPass(p,neutral())
    const damage = p.ballista.max-p.ballista.hp
    assert.equal(p.warnings.length, east ? 0 : 2)
    assert.ok(p.warnings.every(w => w.kind === 'ballista' && w.source === 'bridge'))
    for (let i = 0; i < 108; i++) stepPass(p,neutral())
    return {damage, hurt:p.hero.max - p.hero.hp}
  }
  const flank=run(true), direct=run(false), protectedByRuins=run(false,true)
  assert.ok(flank.damage > 0)
  assert.equal(flank.damage,3*direct.damage)
  assert.equal(flank.hurt,0)
  assert.ok(protectedByRuins.hurt < direct.hurt)
})

test('The pen must open before liberation. The clinic heals nearby survivors after the flag changes', () => {
  const p = expedition(['archer','pike','knight'])
  p.foes = []
  Object.assign(p.hero,SITES.village)
  assert.equal(passAction(p),undefined)
  Object.assign(p.hero,SITES.pen)
  stepPass(p,{...neutral(),interact:true})
  assert.ok(p.pen && p.freedAt && !p.village)
  Object.assign(p.hero,SITES.village)
  stepPass(p,{...neutral(),interact:true})
  assert.ok(p.village && p.rescuedAt)
  Object.assign(p.hero,INFIRMARY,{hp:25})
  Object.assign(p.troops[0],INFIRMARY,{hp:5})
  p.troops[1].hp = 5
  p.troops[2].hp = 0
  for(let i = p.tick; i < 60; i++) stepPass(p,neutral())
  assert.ok(p.hero.hp>25 && p.troops[0].hp>5)
  assert.equal(p.troops[1].hp,5)
  assert.equal(p.troops[2].hp,0)
})

test('A recalled soldier can rejoin across a demolished tower', () => {
  const p = expedition(['shield'])
  p.foes = []
  p.towers[0].hp = 0
  const { x, y } = SITES.west
  Object.assign(p.hero, { x: x-51, y: y+338 })
  Object.assign(p.troops[0], { x, y: y-160 })
  for (let i = 0; i < 60*10; i++) stepPass(p, neutral())
  assert.ok(dist2(p.hero, p.troops[0]) < 60**2)
})

function hammerTime(): PassBattle {
  const p = expedition(['pike'])
  p.outpost = true
  for (const t of p.towers) t.hp = 0
  Object.assign(p.hero, SITES.boss, { y: SITES.boss.y+105 })
  Object.assign(p.troops[0], SITES.boss, { y: SITES.boss.y+110 })
  stepPass(p, { ...neutral(), interact: true })
  for (let i = 0; i < 200 && !p.warnings.length; i++) stepPass(p, neutral())
  const w = p.warnings[0]
  assert.equal(w.kind, 'sweep')
  while (p.tick < w.impact-8) stepPass(p, neutral())
  return p
}

test('8.1 migration preserves a live hammer swing, wounds and the liberated village', () => {
  const p=hammerTime()
  p.village=true
  p.troops[0].hp=9
  for(const u of [p.hero,p.boss,p.troops[0],...p.warnings]) {
    u.x+=3510-SITES.boss.x
    u.y+=640-SITES.boss.y
  }
  for(const t of p.towers) Object.assign(t,t.site==='west'?{x:2740,y:1040}:{x:3420,y:1500})
  p.foes=[]
  Reflect.deleteProperty(p,'ballista')
  migratePass(p)
  migratePass(p)
  assert.ok(p.bridge && p.pen && !p.ballista.hp)
  assert.equal(p.troops[0].hp,9)
  assert.equal(p.foes.filter(f=>f.site==='ruins').length,7)
  for(let i=0;i<8;i++) stepPass(p,{...neutral(),press:i ? 0 : Button.block})
  assert.ok(p.boss.open)
})

test('A perfect guard during the telegraph can save nearby troops and open the core, even after a save', () => {
  const before = hammerTime()
  const saved: PassBattle = JSON.parse(JSON.stringify(before))
  const missed = structuredClone(before)
  for (let i = 0; i < 8; i++) {
    const cmd = { ...neutral(), press: i ? 0 : Button.block }
    stepPass(before, cmd)
    stepPass(saved, cmd)
    stepPass(missed, neutral())
  }
  assert.deepEqual(saved, before)
  assert.equal(saved.hero.hp, saved.hero.max)
  assert.equal(saved.troops[0].hp, saved.troops[0].max)
  assert.ok(saved.boss.open && saved.boss.hp < missed.boss.hp)
  assert.ok(missed.hero.hp < missed.hero.max)
  assert.ok(missed.troops[0].hp < missed.troops[0].max)
  assert.equal(missed.boss.open, 0)
})

test('Dashing through the hammer uses stamina, while an unguarded lethal hit ends the expedition', () => {
  const p = hammerTime(), missed = structuredClone(p)
  p.hero.hp = missed.hero.hp = 12
  for (let i = 0; i < 8; i++) {
    stepPass(p, { ...neutral(), dx: 1, press: i ? 0 : Button.dash })
    stepPass(missed, neutral())
  }
  assert.equal(p.hero.hp, 12)
  assert.ok(p.hero.stamina < p.hero.cap)
  assert.equal(missed.outcome, 'lost')
})
