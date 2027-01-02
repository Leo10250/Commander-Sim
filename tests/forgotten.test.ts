import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, dist2, neutral, type Vec } from '../src/game/model'
import { deployTrial, type GodTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import type { Divine, God } from '../src/game/forgotten'

function field(id?:GodTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const h=g.heroes[0],b=g.basin!,j=b.journey!,w=j.gods,v=w.view
  if(id)deployTrial(g,id)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const shrine=(k:God)=>v.shrines.find(s=>s.kind===k)!
  const mob=(k:Divine)=>b.creatures.find(m=>m.divinity===k&&m.hp)!
  const move=(to:Vec,dx=0)=>Object.assign(h,{x:to.x+dx,y:to.y})
  const press=(button:number)=>g.input(0,{...neutral(),aim:h.dir,press:button})
  return {g,b,j,h,v,w,step,shrine,mob,move,press}
}

test('The Mirror Knight remembers the worn kit and the actual Crown volley after an equipment swap',()=>{
  const {j,b,v,w,step,press}=field('glassblades')
  step(21)
  assert.equal(j.regalia.holder,'you')
  w.act()
  press(Button.attack)
  step(13)
  const first=v.signs.find(q=>q.kind==='echo')!
  assert.equal(first.blades,b.teams[0].crown!.volley!.blades)
  assert.equal(first.worn?.weapon,j.hoard.worn.weapon)
  assert.equal(first.worn?.armor,j.hoard.worn.armor)
  j.treasures.equip('weapon',null)
  j.treasures.equip('armor',null)
  step(92)
  const replay=v.signs.find(q=>q.kind==='echo'&&q!==first)!
  assert.deepEqual(replay.worn,first.worn)
  assert.equal(replay.blades,3)
  assert.equal(replay.move,'light')
})

test('A narrow reflected Crown volley leaves safe flanks while the outer heavy blade cuts across them',()=>{
  for(const move of ['light','heavy'] as const){
    const {h,v,w,step}=field('glassblades')
    step(22)
    w.act()
    w.strike(move)
    const shot=v.signs.find(q=>q.kind==='echo')!
    // The third outward heavy ray is well beyond a light volley's spread.
    const d=shot.dir!+(move==='light'?.41:3*.23)
    h.x=shot.x+Math.cos(d)*350
    h.y=shot.y+Math.sin(d)*350
    const hp=h.hp
    step(shot.wind+1)
    if(move==='light')assert.equal(h.hp,hp)
    else assert.ok(h.hp<hp)
  }
})

test('A pikeman braced in the strike zone can return lightning away from the gold rods',()=>{
  const {h,b,v,j,step}=field('lightning')
  step(120)
  assert.ok(v.rods.every(p=>dist2(p,h)>55**2))
  const slot=b.teams[0].muster!.entered
  j.join({x:h.x+17,y:h.y},'pike')
  const pike=b.units(0)[slot]
  j.stand.emit('brace',pike,pike,h,0,12,0,47,0)
  const hp=h.hp
  step(8)
  assert.ok(v.signs.some(q=>q.kind==='bolt'&&q.ally&&dist2(q,h)<99**2))
  assert.equal(h.hp,hp)
})

test('The Overlord borrows the Magus’s strings. The horn rescues the same living soldiers',()=>{
  const {b,v,step,press}=field('eclipse')
  step(71)
  const bound=v.puppets.map(p=>b.units(0)[p.slot])
  assert.ok(bound.length&&bound.every(p=>p.hp&&p.stun>0))
  press(Button.horn)
  step(5)
  assert.ok(!v.puppets.length&&bound.every(p=>p.hp&&p.stun<=0))
})

test('A regular adventure leaves the shrines asleep. Four real drops reveal the last seal',()=>{
  const {j,b,w,v,shrine,mob,move,step}=field()
  step(12)
  assert.ok(!j.discoveries.includes('gods'))
  assert.equal(v.shrines.length,5)
  const gate=shrine('overlord')
  assert.ok(!gate.seen)
  for(const k of ['storm','sorcerer','architect','mirror'] as const){
    const altar=shrine(k)
    move(altar,-138)
    step(8)
    assert.ok(altar.seen && !mob(k))
    w.act()
    const guardian=mob(k)
    assert.ok(guardian && !gate.seen)
    b.wild.damage(guardian,9000,0,false,true)
    step(4)
    assert.ok(altar.loot && altar.earned===undefined)
    move(altar.loot)
    step(4)
    assert.ok(!altar.loot && altar.earned!==undefined)
    if(k!=='mirror')assert.ok(v.guide && !gate.seen)
  }
  assert.ok(gate.seen && v.focus==='overlord')
  move(gate,-150)
  w.act()
  assert.ok(mob('overlord'))
  assert.ok(j.discoveries.includes('gods'))
})

test('A committed sword cut creates a parryable echo and shatters the Mirror Knight',()=>{
  const {g,h,v,w,step,shrine,mob,press}=field('glass')
  w.act()
  step(25)
  const mirror=mob('mirror')
  press(Button.attack)
  step(34)
  const echo=v.signs.find(q=>q.kind==='echo')!
  assert.ok(!echo.ally && echo.weapon===h.weapon && echo.move==='light')
  const hp=mirror.hp,before=h.hp
  g.input(0,{...neutral(),press:Button.block,held:Button.block,aim:h.dir})
  step(14)
  assert.ok(shrine('mirror').stagger!>g.tick && mirror.hp<hp)
  assert.equal(h.hp,before)
  assert.equal(unpackSolo(pack(g)).basin!.creatures.find(m=>m.id===mirror.id)?.divinity,'mirror')
})

test('The Architect takes real wall health or one salvage pile. Breaking its link interrupts healing',()=>{
  for(const action of ['drain','smash','salvage','bash'] as const){
    const {b,v,j,g,step,mob,shrine}=field('stone')
    const body=mob('architect')
    const wall=b.buildings.find(q=>q.kind==='wall'&&dist2(q,body)<260**2)!
    const initial=wall.hp
    step(106)
    if(action==='salvage')b.land.hit(wall,initial,0)
    b.wild.damage(body,240,0,false,true)
    step(39)
    const link=v.signs.find(q=>q.kind==='rebuild')!
    assert.equal(link.source,action==='salvage'?'ruin':'wall')
    assert.equal(dist2(link,wall),0)
    const hp=body.hp
    const pile=()=>j.harvest.wrecks.find(q=>dist2(q,wall)<4)
    if(action==='salvage')assert.ok(pile())
    if(action==='smash')b.land.hit(wall,initial,0)
    if(action==='bash')b.wild.damage(body,10,0,true,true)
    step(8)
    if(action==='smash'||action==='bash')
      assert.ok(!v.signs.includes(link)&&shrine('architect').stagger!>g.tick)
    step(87)
    if(action==='salvage')assert.ok(!pile()&&!wall.hp&&!wall.vacant&&body.hp>hp)
    if(action==='drain')assert.equal(body.hp-hp,initial-wall.hp)
    if(action==='bash')assert.equal(wall.hp,initial)
    if(action==='smash'||action==='bash')assert.ok(body.hp<=hp)
  }
})

test('Breaking the linked pillar starves the Architect mid-repair',()=>{
  const {b,v,g,w,step,shrine,mob,move}=field()
  move(shrine('architect'),-204)
  w.act()
  step(106)
  const body=mob('architect')
  b.wild.damage(body,240,0,false,true)
  step(39)
  const rebuild=v.signs.find(q=>q.kind==='rebuild')!
  const meal=b.creatures.find(m=>m.divinity==='pillar' && dist2(m,rebuild)<6**2)!
  const hp=body.hp
  b.wild.damage(meal,500,0,false,true)
  step(6)
  assert.ok(!v.signs.includes(rebuild) && shrine('architect').stagger!>g.tick)
  step(90)
  assert.ok(body.hp<=hp)
})

test('An armored company conducts a storm, but a grounded player can return the bolt',()=>{
  for(const grounded of [false,true]){
    const {g,h,v,step,mob,move,shrine}=field('lightning')
    step(93)
    const before=h.hp,body=mob('storm'),hp=body.hp
    if(grounded)move(v.rods[0])
    step(35)
    const bolts=v.signs.filter(s=>s.kind==='bolt'&&s.god==='storm')
    if(grounded){
      assert.ok(bolts.some(q=>q.ally)&&body.hp<hp-140 && shrine('storm').stagger!>g.tick)
      assert.equal(h.hp,before)
    }else assert.ok(bolts.length>1 && h.hp<before)
  }
})

test('The Magus uses living soldiers. Sounding the horn severs their strings',()=>{
  const {b,v,step,press}=field('veil')
  step(76)
  const taken=v.puppets.map(p=>b.units(0)[p.slot])
  const lives=taken.map(u=>u.serial)
  assert.ok(taken.length>0 && taken.every(u=>u.stun>0))
  assert.equal(b.creatures.filter(m=>m.divinity==='illusion').length,3)
  press(Button.horn)
  step(6)
  assert.ok(!v.puppets.length && taken.every((u,i)=>u.hp&&u.serial===lives[i]&&u.stun<=0))
})

test('Surviving in the ring turns the eclipse against the Overlord',()=>{
  const {v,step,move,h,g,shrine,mob}=field('eclipse')
  step(178)
  const sun=v.signs.find(q=>q.kind==='eclipse')!,body=mob('overlord')
  const hp=body.hp,before=h.hp
  move(sun,-155)
  step(10)
  assert.equal(h.hp,before)
  assert.ok(shrine('overlord').stagger!>g.tick && body.hp<hp-170)
})

test('All five relics work together against a live undead army',()=>{
  const {v,step,press,b}=field('ascension')
  const living=()=>b.creatures.filter(m=>m.hp&&m.undead).length
  const before=living()
  press(Button.dash)
  step(26)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='decoy'))
  press(Button.rush)
  step(52)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='echo'))
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='bolt'&&q.god==='storm'))
  press(Button.horn)
  step(6)
  assert.equal(v.towers.length,2)
  assert.ok(v.signs.some(q=>q.ally&&q.kind==='meteor'))
  step(90)
  assert.ok(living()<before)
})
