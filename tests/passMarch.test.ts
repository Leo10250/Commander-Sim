import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES, type Kind } from '../src/game/content'
import { Button, CD, DASH, dist2, MARCH_SPEED, MOVES, neutral, RUN_SPEED, STAMINA } from '../src/game/model'
import { createPass, orderPass, passSpeed, stepPass, type PassBattle } from '../src/game/passBattle'
import { configureLeader, restoreLeader } from '../src/game/passSkills'
import { SKILLS } from '../src/game/skillRules'

function party(...kinds:Kind[]) {
  return createPass({ hp:400, max:400, stamina:100, cap:100, weapon:'sword' },
    kinds.map((kind,slot)=>({kind,slot,hp:TYPES[kind].hp,max:TYPES[kind].hp})))
}

function wait(p:PassBattle,n:number) {
  for(let i=0;i<n;i++) stepPass(p,neutral())
}

test('The same inputs produce the same actions, timing and stamina on the road and in the pass', () => {
  const g = new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const p = party(), h = g.heroes[0]
  p.hero.stamina = h.stamina
  p.hero.cap = h.stamina
  configureLeader(p,g.basin!)
  const seen = new Set<string>()
  const play = (ticks:number, press=0, held=0) => {
    for (let i=0; i<ticks; i++) {
      const input = {...neutral(), aim:0, press:i ? 0 : press, held}
      stepPass(p,input)
      g.input(0,input)
      g.advance()
      const a=p.hero.skills!
      seen.add(a.act)
      assert.deepEqual([a.act,a.time,a.chain,p.hero.stamina,a.dir,a.dash,a.bash,a.rush],
        [h.act,h.time,h.chain,h.stamina,h.dir,h.dash,h.bash,h.rush])
    }
  }
  play(4,Button.attack,Button.attack)
  play(24)
  play(30,Button.attack,Button.attack)
  play(54)
  play(20,Button.block,Button.block)
  play(20,Button.dash)
  play(22,Button.bash)
  play(75,Button.rush)
  for (const action of ['windup','light','heavy','block','dash','bash','rush']) assert.ok(seen.has(action))
})

test('The column trails a moving commander, then the rear guard catches up independently of aim', () => {
  const p = party('warrior','warrior','warrior','warrior','cavalry','archer','healer')
  const start = p.troops.map(u=>u.x)
  for(let i=0;i<120;i++) stepPass(p,{...neutral(),dx:1,aim:Math.PI})
  const progress = p.troops.slice(0,4).map((u,i)=>u.x-start[i])
  assert.ok(Math.max(...progress)-Math.min(...progress)>10)
  assert.ok(p.troops.slice(-2).every(u=>u.x < p.hero.x - 60))
  for(let i=0;i<300;i++) stepPass(p,{...neutral(),dx:1})
  const formation=p.troops.map(u=>u.x-p.hero.x)
  for(let i=0;i<60;i++) stepPass(p,{...neutral(),dx:1})
  assert.ok(p.troops.filter((u,i)=>Math.abs(u.x-p.hero.x-formation[i])>8).length>=3)
  assert.ok(p.troops[0].x<p.hero.x)
  const previous = p.troops.map(u=>u.x)
  wait(p,60*21)
  assert.ok(p.troops.some((u,i)=>u.x-previous[i]>40))
  assert.ok(p.troops.every(u=>dist2(u,p.hero)>23**2 && dist2(u,p.hero)<130**2))
  for(let i=0;i<90;i++) stepPass(p,{...neutral(),dx:-1,aim:0})
  wait(p,60*6)
  assert.ok(p.troops.slice(-2).every(u=>u.x>p.hero.x))
})

test('Soldiers keep their pace over a long recall. March lets even the slowest rank follow',()=>{
  for(const kind of ['cavalry','warrior','armored'] as const){
    const p=party(kind),u=p.troops[0]
    p.hero.x+=700
    const from={x:u.x,y:u.y}
    wait(p,60)
    assert.ok(Math.abs(Math.sqrt(dist2(u,from))-passSpeed(u))<.1)
    assert.ok(passSpeed(u)<RUN_SPEED)
  }
  const p=party('warrior','archer','knight'),start=p.hero.x
  p.troops[2].speed=50
  for(let i=0;i<60*10;i++)stepPass(p,{...neutral(),dx:MARCH_SPEED/RUN_SPEED})
  assert.ok(Math.abs(p.hero.x-start-450)<.1)
  assert.ok(p.troops.every(u=>dist2(u,p.hero)<175**2))
  orderPass(p,'hold','knight')
  const from=p.hero.x
  for(let i=0;i<60;i++)stepPass(p,{...neutral(),dx:MARCH_SPEED/RUN_SPEED})
  assert.ok(p.hero.x>from+55)
})

test('A frontal parry stops the attacker, a sustained block costs stamina and a rear hit lands', () => {
  const guard = (x:number, cooldown:number) => {
    const p=party(), h=p.hero, foe=p.foes[0]
    const home={x:h.x+x,y:h.y}
    Object.assign(foe,home,{home,cooldown})
    for(let i=0; i<=cooldown; i++) stepPass(p,{...neutral(),aim:0,held:Button.block,press:i?0:Button.block})
    return {h,foe}
  }
  const parry=guard(34,0), block=guard(34,15), rear=guard(-34,0)
  assert.ok(parry.foe.stun && parry.h.hp===parry.h.max)
  assert.equal(block.h.hp,block.h.max)
  assert.equal(block.h.stamina,block.h.cap-STAMINA.guard)
  assert.ok(rear.h.hp<rear.h.max && !rear.foe.stun)
})

test('Only an earned Crown reaches distant foes above and below, without waking a boss or breaking a siege gun', () => {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!
  function encounter(below:boolean) {
    const p=party()
    if (below) {
      p.foundry={pump:false,chain:false,ember:false}
      Object.assign(p.hero,{x:1800,y:1760,below:true})
    }
    const {x,y}=p.hero
    Object.assign(p.ballista,{x:x+170,y,cooldown:600})
    Object.assign(p.boss,{x:x+150,y})
    p.foes=p.foes.slice(0,2)
    p.foes.forEach((foe,i)=>Object.assign(foe,{x:x+220,y:y+154*i,stun:600,below}))
    configureLeader(p,b)
    return p
  }
  const shoot=(p:PassBattle)=>{
    for (let i=0;i<6;i++) stepPass(p,{...neutral(),auto:true,aim:0})
  }
  const unearned=encounter(false)
  shoot(unearned)
  assert.equal(unearned.foes[0].hp,unearned.foes[0].max)
  b.teams[0].crown={x:10,y:20,blades:3,at:g.tick}
  for (const below of [false,true]) {
    const p=encounter(below), [front,side]=p.foes
    shoot(p)
    assert.equal(front.hp,front.max-86)
    assert.equal(side.hp,side.max)
    const s=p.hero.skills!
    assert.equal(s.crown?.volley?.at,s.now)
    assert.equal(s.crown?.volley?.hits.length,1)
    wait(p,20)
    for (let i=0;i<55;i++) stepPass(p,{...neutral(),held:Button.attack,aim:0})
    assert.ok(s.crown?.volley?.heavy && !front.hp && !side.hp)
    assert.equal(p.ballista.hp,p.ballista.max)
    assert.equal(p.boss.hp,p.boss.max)
    assert.equal(b.teams[0].crown.volley,undefined)
  }
})

test('A healer holds when ordered, then crosses the formation to tend a separated fighter and stays through cooldown', () => {
  const p = party('pike','healer')
  const [patient,medic] = p.troops
  const {x,y} = p.hero
  p.orders.pike = { order:'hold', hold:{x:x+185,y} }
  Object.assign(patient,{x:x+236,y,hp:10})
  orderPass(p,'hold','healer')
  wait(p,140)
  assert.equal(patient.hp,10)
  orderPass(p,'follow','healer')
  wait(p,170)
  assert.equal(patient.hp,10+TYPES.healer.damage)
  assert.ok(medic.cooldown && medic.x>x+90 && dist2(patient,medic)<TYPES.healer.reach**2)
  // In combat the healer moves to the safe side of the patient.
  const foe = p.foes[0]
  Object.assign(foe,{x:x+216,y,home:{x:x+216,y},cooldown:240})
  wait(p,120)
  assert.ok(medic.x>patient.x)
})

test('Pass skills retain the learned dash, horn meter and active cooldowns across saves and the trip home', () => {
  const g = new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b = g.basin!, team = b.teams[0]
  team.adventurer = true
  team.mastery = 2
  const novice = party()
  configureLeader(novice,b)
  stepPass(novice,{...neutral(),press:Button.dash})
  assert.ok(!novice.hero.skills?.echo)

  team.mastery = 4
  team.horn = 100
  team.plan.specialty = 'warlord'
  const p = party('pike')
  const h = p.hero, x = h.x
  p.troops[0].hp = 1
  configureLeader(p,b)
  const skills = h.skills!
  stepPass(p,{...neutral(),press:Button.dash|Button.horn,dx:1})
  assert.equal(p.troops[0].hp,1+SKILLS.hornHeal)
  assert.equal(skills.charge,0)
  assert.ok(skills.buff && skills.horn && skills.echo)
  wait(p,Math.ceil(SKILLS.dodgeTime*60)-1)
  assert.ok(Math.abs(h.x-x-DASH)<.01 && p.effects.some(f=>f.skill==='whirlwind'))
  stepPass(p,{...neutral(),press:Button.dash,dx:1})
  assert.equal(h.stamina,h.cap-STAMINA.dash)
  assert.equal(skills.echo,0)
  wait(p,20)
  const foe = p.foes[0]
  Object.assign(foe,{x:h.x+50,y:h.y,home:{x:h.x+50,y:h.y},cooldown:300})
  stepPass(p,{...neutral(),press:Button.bash,aim:0})
  wait(p,Math.round(MOVES.bash.wind*60))
  assert.ok(foe.stun && foe.hp<foe.max && skills.bash)
  const from = h.x
  wait(p,20)
  stepPass(p,{...neutral(),press:Button.rush,aim:0})
  const saved:PassBattle = JSON.parse(JSON.stringify(p))
  configureLeader(saved,b)
  assert.equal(saved.hero.skills?.rush,CD.rush)
  wait(saved,Math.round(MOVES.rush.wind*60))
  assert.ok(saved.hero.skills!.charge>0 && saved.foes[0].hp<foe.hp)
  assert.equal(saved.hero.x-from,SKILLS.rushStep*SKILLS.rushSteps)
  restoreLeader(saved,b)
  assert.equal(team.horn,saved.hero.skills?.charge)
  assert.ok(g.heroes[0].horn && g.heroes[0].rush && g.heroes[0].bash && g.heroes[0].buff)
})
