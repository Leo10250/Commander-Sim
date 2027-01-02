import assert from 'node:assert/strict'
import test from 'node:test'
import type { Bell, Grave } from '../src/game/afterlife'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { HERO_HP, STEP, dist2 } from '../src/game/model'

function court(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],j=b.journey!,dead=j.unliving,c=dead.crown,v=c.view
  const {graves,bells}=dead.view
  graves.length=0
  function fallen(n:number){
    for(let i=0;i<n;i++){
      const memory:Grave={x:h.x+16+6*i,y:h.y,at:g.tick,id:400+i,side:0,gear:1,kind:'pike'}
      graves.push(memory)
    }
  }
  function bell(state:Bell['state'],town=0){
    const t=b.frontier!.towns[town]
    t.owner=0
    if(t.site>=0)b.sites[t.site].owner=0
    else Object.assign(b.wilderness[t.wild],{owner:0,guards:0})
    const p:Bell={state,town,x:t.x,y:t.y,id:100+town,level:1,at:g.tick,known:true,bones:0,souls:0}
    bells.push(p)
    c.conquer(p)
    return p
  }
  return {g,b,h,j,c,v,fallen,graves,dead,bell}
}

test('Spending the same battlefield on the living and the dead leaves no bodies for another caller',()=>{
  const {h,c,v,dead,graves,fallen,b}=court()
  fallen(5)
  assert.ok(!c.cast(false))
  c.take(h)
  assert.ok(v.whisper)
  assert.equal(v.stage,1)
  assert.ok(c.cast(false))
  assert.equal(v.stage,2)
  assert.equal(graves.length,4)
  const risen=dead.view.allies[0]
  assert.equal(risen.undead.memory?.kind,'pike')
  assert.ok(!c.cast(true))
  v.cooldown=0
  risen.hp=1
  h.hp=180
  assert.ok(c.cast(true))
  assert.ok(h.hp>180 && risen.hp>1 && b.fight.ward(0,h))
  assert.equal(graves.length,0)
  assert.equal(v.stage,3)
  assert.equal(v.freed,4)
  assert.equal(v.raised,1)
  assert.equal(v.whisper,undefined)
})

test('The actual fallen captain returns by name and keeps the founding drill',()=>{
  const {b,g,h,j,c,v,dead,graves}=court()
  v.freed=5
  c.take(h)
  const slot=b.teams[0].muster!.entered
  assert.ok(j.join(h,'shield'))
  assert.ok(j.join({x:h.x+30,y:h.y},'pike'))
  const soldier=b.units(0)[slot]
  j.legion.feat(soldier,'rush')
  const name=j.legion.view!.name
  g.fallen(Object.assign(soldier,{hp:0}))
  assert.equal(graves[0].name,name)
  assert.ok(c.cast(false))
  const knight=dead.view.allies.find(m=>m.undead.memory?.name===name)!
  assert.equal(knight.undead.memory?.drill,'iron')
  assert.equal(graves.length,0)
  assert.equal(soldier.hp,0)
})

test('A Deathlord can raise a dragon and throw up a wall that strikes each attacker once',()=>{
  const {b,h,v,c,fallen,graves,dead}=court()
  v.raised=11
  c.take(h)
  dead.remember(h,'fireDrake',{vesper:true,name:'Vesper'})
  assert.ok(!c.cast(false))
  fallen(1)
  assert.ok(c.cast(false))
  assert.equal(v.stage,4)
  assert.ok(graves[0].vesper)
  v.cooldown=0
  fallen(1)
  h.dir=0
  assert.ok(c.cast(false))
  assert.ok(dead.view.allies.some(a=>a.undead.role==='dragon'))
  assert.ok(dead.view.allies.some(a=>a.undead.role==='knight'))
  assert.equal(graves.length,0)
  const w=v.wall!
  const enemy=b.wild.roamer('invader',{x:w.x+6,y:w.y},610)
  c.advance()
  const left=enemy.hp
  assert.ok(left<610 && enemy.x>=w.x+18)
  enemy.x=w.x+3
  c.advance()
  assert.equal(enemy.hp,left)
})

test('Two traditions can coexist. Losing one sanctuary leaves the sovereign a real place to return to',()=>{
  const {g,h,b,j,c,v,bell}=court()
  v.raised=14
  const refuge=bell('free')
  c.conquer(refuge)
  assert.equal(v.freed,3)
  assert.ok(b.frontier!.towns[0].sanctuary)
  assert.equal(v.stage,4)
  bell('bound',1)
  assert.equal(v.stage,5)
  assert.ok(j.schools.includes('warder') && j.schools.includes('graveKnight'))
  b.frontier!.towns[1].owner=1
  h.hp=0
  const life=h.life
  g.advance()
  assert.equal(h.hp,HERO_HP)
  assert.equal(h.life,life+1)
  assert.ok(!h.back && h.slot===-1 && dist2(h,refuge)<125**2)
  assert.equal(h.x,refuge.x)
  assert.equal(h.y,refuge.y+72)
  assert.equal(h.invuln,3)
  assert.equal(v.nextLife,g.tick+3600)
  assert.equal(v.sanctuary,refuge.id)
  h.hp=0
  assert.ok(!c.rebirth(h))
  v.nextLife=0
  refuge.state='black'
  assert.ok(!c.rebirth(h))
})

test('The crown keeps the same bell but skirts a patrol covering the usual landing',()=>{
  const {g,b,h,v,bell,dead}=court()
  v.raised=17
  const home=bell('bound',1)
  const enemy=b.wild.roamer('invader',{x:home.x,y:home.y+250},610)
  h.hp=0
  g.advance()
  assert.ok(h.hp && !h.back && dist2(h,home)<=145**2)
  assert.ok(dist2(h,enemy)>=226**2 && b.supply.clear(0,h))
  const cue=dead.view.cues.find(q=>q.kind==='return')!
  assert.equal(cue.tx,h.x)
  assert.equal(cue.ty,h.y)
})

test('A surrounded sanctuary sends the sovereign to another held bell before an ordinary retreat',()=>{
  const {g,h,v,bell}=court()
  v.raised=14
  const refuge=bell('free')
  const home=bell('bound',1)
  Object.assign(g.heroes[1],{x:home.x,y:home.y})
  h.hp=0
  g.advance()
  assert.ok(!h.back && h.hp===HERO_HP && h.invuln===3)
  assert.equal(h.x,refuge.x)
  assert.equal(h.y,refuge.y+72)
})

test('A town flag alone cannot bypass its guards when every bell is under siege',()=>{
  const {g,b,h,v,bell}=court()
  v.raised=14
  const guarded=bell('free')
  Object.assign(b.wilderness[b.frontier!.towns[guarded.town].wild],{owner:-1,guards:4})
  const home=bell('bound',1)
  const enemy=b.wild.roamer('invader',home,610)
  h.hp=0
  g.advance()
  assert.ok(!h.back && h.slot===-1 && h.hp===HERO_HP && h.invuln===3)
  assert.ok(dist2(h,guarded)>=240**2 && dist2(h,enemy)>=226**2 && b.supply.clear(0,h))
  assert.equal(v.nextLife,g.tick+3600)
})

test('An exhausted search falls back to the ordinary wait without spending a crown charge',()=>{
  const {g,b,h,v,bell,dead}=court()
  v.raised=17
  bell('free')
  const clear=b.supply.clear
  b.supply.clear=()=>false
  h.hp=0
  g.advance()
  const life=h.life
  h.back=STEP
  g.advance()
  assert.ok(!h.hp && h.back>0)
  assert.equal(h.life,life)
  assert.equal(v.nextLife,0)
  assert.ok(!dead.view.cues.some(q=>q.kind==='return'))
  b.supply.clear=clear
  h.back=STEP
  g.advance()
  assert.ok(h.hp && !h.back && b.supply.clear(0,h))
  assert.equal(v.nextLife,0)
})
