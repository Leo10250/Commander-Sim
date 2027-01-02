import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { below, watches } from '../src/game/foundry'
import { Button, neutral, SIDES, type Kingdoms, type Side } from '../src/game/model'
import { passOrder, type PassOrder } from '../src/game/mountainPass'
import { damage, passTargets, SITES, type PassBattle } from '../src/game/passBattle'
import { passGear } from '../src/game/passGear'
import { protection } from '../src/game/talents'
import { pack, unpackExpedition } from '../src/game/wire'
import { passMarkerVisible } from '../src/view/passActor'
import { withEscorts } from './fieldParty'

function room(mode:Kingdoms='peace',choice:'friends'|'all'='friends'){
  const g=withEscorts(new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms:mode,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756,
  },true))
  const b=g.basin!,j=b.journey!,step=(n=1)=>{for(let i=0;i<n;i++)g.advance(true)}
  const pass=(seat:Side)=>g.asCaptain(seat,()=>j.pass!)
  const order=(seat:Side,op:PassOrder)=>g.asCaptain(seat,()=>passOrder(b,op))
  step(6)
  for(const seat of SIDES){
    g.asCaptain(seat,()=>{
      const town=b.frontier!.towns[seat?1:12]
      Object.assign(g.heroes[0],{x:town.x,y:town.y})
      assert.ok(j.found(-1))
      j.founded=true
    })
    step(6)
    Object.assign(g.captain(seat),pass(seat).gate)
    assert.ok(order(seat,'prepare')&&order(seat,choice))
  }
  step()
  const field=SIDES.map(id=>pass(id).expedition!)
  const descend=(seat:Side)=>{
    const p=field[seat]
    p.village=true
    p.siege!.mine=true
    Object.assign(p.hero,SITES.mine)
    const captain=watches(p)[0].leader.slot
    assert.ok(order(seat,'descent')&&order(seat,{captain}))
    return below(pass(seat))!
  }
  function change(mode:Kingdoms){
    const tick=g.tick
    assert.ok(g.setKingdoms(mode))
    assert.equal(g.tick,tick)
    // No intervening simulation step. The first packet sent after a host
    // decision must agree with both targeting lists and the marker legend.
    for(const seat of SIDES)g.asCaptain(seat,()=>{
      const frame=unpackExpedition(pack(g)),j=frame.basin!.journey!,p=j.pass!.expedition!
      assert.equal(j.realms!.mode,mode)
      assert.equal(p.companion?.rival,mode==='war')
      assert.equal(passMarkerVisible(p,{x:p.hero.x+820,y:p.hero.y}),mode==='peace')
      const room=below(j.pass!)
      if(room?.companion)assert.equal(room.companion.rival,mode==='war')
    })
  }
  return {g,field,step,change,order,descend}
}

function face(a:PassBattle,b:PassBattle,range=45){
  Object.assign(b.hero,{x:a.hero.x-range,y:a.hero.y,dir:0,invulnerable:0})
  a.hero.invulnerable=0
}

test('A truce releases an automatic lock during the swing. Reopening combat targets the other captain again',()=>{
  const {g,field:[a,b],step,change}=room()
  face(a,b)
  assert.ok(!passTargets(b).includes(a.hero))
  const before=a.hero.hp
  change('war')
  assert.ok(passTargets(b).includes(a.hero))
  g.asCaptain(1,()=>g.input(0,{...neutral(),aim:0,auto:true}))
  step()
  const s=b.hero.skills!
  assert.ok(s.guide?.target&&s.controls.target>=0)
  change('peace')
  assert.equal(s.controls.target,-1)
  assert.equal(s.guide,undefined)
  assert.ok(!passTargets(b).includes(a.hero))
  step(48)
  assert.equal(a.hero.hp,before)
  change('war')
  g.asCaptain(1,()=>g.input(0,{...neutral(),aim:0,press:Button.attack}))
  step(15)
  assert.ok(a.hero.hp<before)
})

test('A truce ends only PvP arrow trails. Old target references cannot hurt allied soldiers',()=>{
  const {field:[a,b],step,change}=room('war','all')
  face(a,b,145)
  for(const u of [...a.troops,...b.troops])u.cooldown=400
  const archer=b.troops.find(u=>u.kind==='archer')!,guard=a.troops[0]
  Object.assign(archer,{x:b.hero.x+35,y:b.hero.y,cooldown:0})
  Object.assign(guard,{x:b.hero.x+95,y:b.hero.y})
  const start=guard.hp
  step()
  assert.ok(guard.hp<start)
  assert.ok(a.effects.some(f=>f.duel&&f.kind==='arrow'))
  const npc={kind:'arrow' as const,x:0,y:0,to:{x:40,y:0},radius:4,enemy:true,at:a.tick,until:a.tick+8}
  a.effects.push(npc)
  const hp=guard.hp
  change('peace')
  assert.equal(a.effects,b.effects)
  assert.deepEqual(a.effects.filter(f=>f.kind==='arrow'),[npc])
  damage(b,archer,guard,999)
  archer.cooldown=0
  step(4)
  assert.equal(guard.hp,hp)
  assert.equal(archer.cooldown,0)
  change('war')
  step()
  assert.ok(guard.hp<hp)
})

for(const truce of [true,false])test('A delayed meteor checks the treaty on impact and uses combatant damage · '+(truce?'truce':'war'),()=>{
  const {field:[a,b],step,change}=room('war')
  face(a,b,145)
  const gear=b.hero.gear!
  gear.relics={earned:['overlord'],signs:[],towers:[]}
  passGear(b)!.castRelic('horn')
  const meteor=gear.relics.signs.find(q=>q.kind==='meteor')!
  assert.ok(meteor)
  assert.deepEqual(meteor.to,{x:a.hero.x,y:a.hero.y})
  const hp=a.hero.hp,s=a.hero.skills!
  step(meteor.wind-1)
  assert.equal(a.hero.hp,hp)
  if(truce)change('peace')
  step()
  assert.equal(a.hero.hp,truce?hp:hp-Math.round(185*s.armor*protection(s,hp)))
})

test('Surface sentries and both miners switch together, without exposing an absent hero to the wrong floor',()=>{
  const {field:[a,b],step,change,order,descend}=room('peace','all')
  const downA=descend(0),minePeer=()=>downA.companion
  change('war')
  assert.equal(b.companion?.hero,undefined)
  assert.equal(minePeer(),undefined)
  assert.ok(passTargets(b).includes(a.troops[0]))
  assert.ok(!passTargets(b).includes(a.hero))
  const downB=descend(1)
  change('peace')
  assert.equal(minePeer()?.hero,downB.hero)
  assert.ok(!passTargets(a).includes(b.troops[0]))
  assert.ok(!passTargets(downB).includes(downA.hero))
  face(downA,downB)
  change('war')
  assert.ok(passTargets(downB).includes(downA.hero))
  assert.ok(passTargets(a).includes(b.troops[0]))
  assert.ok(!passTargets(a).includes(b.hero))
  step(2)
  assert.ok(order(1,'withdraw')&&order(1,'ascend'))
  change('peace')
  assert.equal(minePeer(),undefined)
  assert.equal(a.companion?.hero,b.hero)
  assert.equal(b.companion?.hero,undefined)
  assert.ok(!passTargets(a).includes(b.hero))
})

test('Reopening a war never rearms a meteor already in flight during a truce',()=>{
  const {field:[a,b],step,change}=room('war')
  face(a,b,145)
  const gear=b.hero.gear!
  gear.relics={earned:['overlord'],signs:[],towers:[]}
  passGear(b)!.castRelic('horn')
  const q=gear.relics.signs.find(q=>q.kind==='meteor')!
  assert.ok(q)
  const hp=a.hero.hp
  step(2)
  change('peace')
  change('war')
  step(q.wind)
  assert.equal(a.hero.hp,hp)
})
