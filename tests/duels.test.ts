import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, HERO_HP, facing, neutral } from '../src/game/model'
import { inFan, reflection } from '../src/game/regalia'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { duelThreat } from '../src/view/duelCue'
import { fieldActions } from '../src/view/fieldActions'

function scene(id:'veyr'|'glass'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  deployTrial(g,id)
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  const frame=()=>unpackSolo(pack(g))
  const guard=(at:number,aim:number)=>{
    step(at-g.tick-6)
    g.input(0,{...neutral(),aim,held:Button.block,press:Button.block})
    step(6)
    g.input(0,{...neutral(),aim})
  }
  return {g,h,b,j,step,guard,frame}
}

function king(){
  const f=scene('veyr'),{b,h,j,step}=f,r=j.regalia
  const body=b.creatures.find(m=>m.id===r.mob)!
  Object.assign(h,{x:r.x-250,y:r.y,dir:0})
  step(6)
  const q=r.volley!
  assert.ok(q && inFan(h,q))
  return {...f,body,r,q}
}

test('A stunned Veyr still fires the marked lanes. Below half health the gaps become the next targets',()=>{
  const {h,g,b,body,r,q,step,frame}=king()
  body.hp=body.max/2
  step(q.at-g.tick-14)
  assert.equal(duelThreat(frame())?.at,q.at)
  b.wild.damage(body,10,0,true,true)
  step(14)
  assert.ok(h.hp>0 && h.hp<HERO_HP*.6)
  // On an unbroken cast the second fan fires at the original gaps.
  const next=king()
  next.body.hp=next.body.max/2
  const dir=next.q.dir+.115
  Object.assign(next.h,{x:next.q.x+Math.cos(dir)*250,y:next.q.y+Math.sin(dir)*250})
  assert.ok(!duelThreat(next.frame()))
  next.step(next.q.at-next.g.tick+18)
  assert.equal(next.h.hp,HERO_HP)
  assert.ok(next.r.volley?.returnFire)
  assert.equal(duelThreat(next.frame())?.at,next.r.volley.at)
  next.step(next.r.volley.at-next.g.tick)
  assert.ok(next.h.hp<HERO_HP)
  assert.ok(r.holder==='king')
})

test('A single timed parry stops both volleys and shields soldiers in their path',()=>{
  const {h,j,b,body,r,q,step,guard}=king()
  body.hp=body.max/2
  j.join({x:h.x+50,y:h.y},'archer')
  const ally=b.units(0)[0],life=ally.hp
  guard(q.at,0)
  assert.ok(inFan(ally,q))
  assert.equal(h.hp,HERO_HP)
  assert.equal(ally.hp,life)
  assert.equal(r.reflected?.at,q.at)
  assert.ok(body.hp<body.max/2-reflection) // The archer landed a shot too.
  step(18)
  assert.ok(!r.volley?.returnFire)
})

test('Solo reflections can defeat Veyr. The reward is earned by picking up the actual crown',()=>{
  const {h,g,j,r,step,guard}=king()
  for(let i=0;i<4;i++){
    for(let wait=0;wait<120 && (!r.volley||r.volley.at<=g.tick);wait++)step(1)
    const q=r.volley!
    assert.ok(q.at>g.tick && inFan(h,q))
    guard(q.at,facing(h,q))
  }
  assert.equal(r.holder,'ground')
  assert.ok(!j.reports.some(e=>e.kind==='duel'))
  Object.assign(h,{x:r.x,y:r.y})
  step(6)
  assert.ok(j.reports.some(e=>e.kind==='duel'&&e.relic==='blades'))
  assert.equal(h.hp,HERO_HP)
})

test('When Nyx wins the race, the stolen Crown is just as dangerous',()=>{
  const {b,r,step,g,body}=king()
  Object.assign(r.rivalPosition!,{x:r.x+20,y:r.y})
  b.wild.damage(body,body.hp,0,false,true)
  step(90)
  assert.equal(r.holder,'rival')
  const hunter=b.creatures.find(m=>m.id===r.mob)!
  hunter.hp=hunter.max/2
  step(48)
  const first=r.volley!
  assert.ok(first && !first.returnFire)
  step(first.at-g.tick+18)
  assert.ok(r.volley?.returnFire)
})

function glass(){
  const f=scene('glass'),{j,h,b,step}=f
  const s=j.forgotten.shrines.find(q=>q.kind==='mirror')!
  Object.assign(h,{x:s.x-50,y:s.y,dir:0})
  step(6)
  const prompt=fieldActions(f.frame()).find(a=>a.id==='gods:mirror')
  assert.match(prompt?.context??'',/K/)
  j.gods.act()
  const body=b.creatures.find(m=>m.id===s.id)!
  j.gods.strike('light')
  const echo=j.forgotten.signs.find(o=>o.kind==='echo')!
  return {...f,body,s,echo,at:echo.at+echo.wind}
}

test('A flurry commits one readable echo. Ignoring it costs health and sidestepping it clears the cue',()=>{
  for(const dodge of [false,true]){
    const {j,g,h,at,step,frame}=glass()
    j.gods.strike('heavy')
    assert.equal(j.forgotten.signs.filter(o=>o.kind==='echo').length,1)
    assert.equal(duelThreat(frame())?.at,at)
    if(dodge){
      h.y+=130
      assert.ok(!duelThreat(frame()))
    }
    step(at-g.tick+1)
    if(dodge)assert.equal(h.hp,HERO_HP)
    else assert.ok(h.hp<HERO_HP-150)
  }
})

test('A parry exposes the Mirror Knight to the party. The mantle comes from walking into the drop',()=>{
  const {b,j,h,body,echo,at,guard,g,s,step}=glass()
  j.join({x:h.x-120,y:h.y},'archer')
  const ally=b.units(0)[0]
  const before=body.hp
  b.wild.damage(body,100,0,false,false,ally)
  assert.equal(before-body.hp,36)
  guard(at,facing(h,echo))
  assert.ok(s.stagger!>g.tick)
  const exposed=body.hp
  b.wild.damage(body,100,0,false,false,ally)
  assert.equal(exposed-body.hp,175)
  h.x-=85
  b.wild.damage(body,body.max,0,false,false,ally)
  step(6)
  assert.ok(s.loot && !j.reports.some(e=>e.kind==='duel'))
  Object.assign(h,s.loot)
  step(6)
  assert.ok(j.reports.some(e=>e.kind==='duel'&&e.relic==='mirror'))
  j.gods.strike('heavy')
  assert.ok(j.forgotten.signs.some(q=>q.kind==='echo' && q.ally))
})

test('A solo adventurer can turn the knight’s own attacks against it',()=>{
  const {j,h,g,guard,step}=scene('glass')
  j.gods.act()
  const s=j.forgotten.shrines.find(q=>q.kind==='mirror')!
  for(let i=0;i<4;i++){
    const attack=()=>j.forgotten.signs.find(q=>q.kind==='echo'&&!q.ally&&q.at+q.wind>g.tick)
    for(let wait=0;!attack() && wait<140;wait++)step(1)
    const q=attack()!
    assert.ok(q)
    guard(q.at+q.wind,facing(h,q))
  }
  step(6)
  assert.equal(h.hp,HERO_HP)
  assert.ok(s.loot || s.earned)
})
