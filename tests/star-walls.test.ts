import assert from 'node:assert/strict'
import test from 'node:test'
import { barGate, containWalls, ramparts, wallBetween, wallWaypoint } from '../src/game/starWalls'
import type { Vec } from '../src/game/model'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fromStreet } from '../src/game/starStreet'
import { deployTrial } from '../src/game/warTrial'

test('only finished masonry blocks feet, and all four gates remain open', () => {
  for (const [i, w] of ramparts.entries()) {
    const at = (along: number) => w.vertical ? {x:w.line, y:along} : {x:along, y:w.line}
    for (const u of [w.start+40, w.end-40]) {
      const p = at(u)
      containWalls(p, (i+.97)/4)
      assert.deepEqual(p, at(u))
      containWalls(p, (i+1)/4)
      assert.notDeepEqual(p, at(u))
      const once = {...p}
      containWalls(p, 1)
      assert.deepEqual(p, once)
    }
    const mid = (w.gap[0] + w.gap[1])/2
    const p = at(mid)
    containWalls(p, 1)
    assert.deepEqual(p, at(mid))
  }
})

test('hostile lines meet the completed curtain, only the breached east opening admits them', () => {
  for (const [i, w] of ramparts.entries()) {
    const mid = (w.gap[0] + w.gap[1]) / 2
    const at = (u:number,d:number) => w.vertical ? {x:w.line+d,y:u} : {x:u,y:w.line+d}
    for (const u of [mid,w.start+40,w.gap[0]+2,w.gap[1]-2]) {
      const a = at(u-15,-20), b = at(u+15,20)
      assert.equal(wallBetween(a,b,(i+.99)/4),false,w.name)
      assert.equal(wallBetween(a,b,(i+1)/4),true,w.name)
      assert.equal(wallBetween(b,a,1,true),w.name!=='east' || u!==mid,w.name)
      assert.equal(wallBetween(a,at(u+15,-1),1),false)
    }
    const feet = at(mid,1)
    barGate(feet,1,true)
    assert.equal((w.vertical ? feet.x : feet.y)===w.line+1,w.name==='east')
  }
  assert.ok(wallBetween({x:755,y:350},{x:150,y:350},1,true),'the far west ward still stops the shot')
})

function encounter() {
  const game = new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  deployTrial(game,'starAge',undefined,{street:true,auto:false,consent:false,construction:true})
  const b=game.basin!,v=b.starAge!,w=v.works!,h=game.heroes[0],u=b.units(0).find(u=>u.hp&&!u.away)!
  v.wallProgress=1
  const outside=fromStreet(v,{x:714,y:350}),inside=fromStreet(v,{x:694,y:350})
  Object.assign(h,inside,{invuln:0})
  Object.assign(u,inside)
  return {game,b,v,w,h,u,outside}
}

test('a ward stops hostile melee, arrows and casts without silencing defenders or protecting a breach',()=>{
  const {game,b,v,w,h,u,outside}=encounter()
  const hp=h.hp, troopHp=u.hp
  assert.ok(b.fight.blocked(outside,h,1))
  assert.ok(b.wild.sheltered(outside,h))
  assert.equal(b.fight.blocked(h,outside,0),false)
  assert.equal(game.hitHero(h,outside,40,8),'miss')
  assert.equal(game.hitHero(h,outside,40,8,'projectile'),'miss')
  b.fight.hurt(u,20,outside)
  assert.equal(h.hp,hp)
  assert.equal(u.hp,troopHp)
  assert.equal(b.fight.warn('towerShot',1,outside,h,42,.01,40),false)
  assert.equal(b.fight.warn('slam',-1,outside,h,42,.01,40),false)
  assert.ok(b.fight.warn('arrow',0,h,outside,0,.2,0))
  w.gateHp=0
  assert.equal(b.fight.starBlocked(outside,h),false)
  assert.equal(game.hitHero(h,outside,40,0,'projectile'),'hit')
  b.fight.hurt(u,20,outside)
  assert.ok(u.hp<troopHp && h.hp<hp)
  w.gateHp=1
  assert.ok(b.fight.starBlocked(outside,h))
  delete v.works
  assert.equal(b.fight.starBlocked(outside,h),false)
})

test('a blast on the far side and a shell in flight as the ward closes cannot hit people inside',()=>{
  for(const inFlight of [false,true]) {
    const {b,w,h,u,outside}=encounter()
    const hp=h.hp,troopHp=u.hp
    if(inFlight)w.gateHp=0
    assert.ok(b.fight.warn('shell',1,outside,inFlight?h:outside,105,.01,36))
    w.gateHp=1
    b.fight.update()
    assert.equal(h.hp,hp)
    assert.equal(u.hp,troopHp)
    assert.equal(b.zones.some(z=>z.kind==='shell'),false)
  }
})

test('a revenant archer can shoot through the breach only while it stays open',()=>{
  for(const repair of [false,true]){
    const {game,b,w,h,outside}=encounter()
    const j=b.journey!,hp=h.hp
    w.gateHp=0
    const m=j.unliving.spawn('revenant',outside,j.seat,false,{id:5291,kind:'archer',gear:0,side:1})
    Object.assign(m,outside)
    j.unliving.guard.act(m,h)
    assert.ok(m.undead.cast)
    if(repair)w.gateHp=1
    game.tick=m.undead.cast
    j.unliving.guard.act(m,h)
    assert.equal(h.hp<hp,!repair)
  }
})

test('walking orders clear the jambs both ways, including steep approaches', () => {
  function walk(start:Vec, to:Vec) {
    const p = {...start}
    for (let i=0;i<1400;i++) {
      if (Math.hypot(p.x-to.x,p.y-to.y)<1) return
      const goal = wallWaypoint(p,to,1)
      const dx=goal.x-p.x, dy=goal.y-p.y, d=Math.max(1,Math.hypot(dx,dy))
      p.x += dx/d
      p.y += dy/d
      const at={...p}
      containWalls(p,1)
      assert.deepEqual(p,at,'navigation should clear the solid wall')
    }
    assert.fail('stuck on way to '+JSON.stringify(to)+' at '+JSON.stringify(p))
  }
  const plaza = {x:518,y:334}
  for (const end of [{x:200,y:542},{x:640,y:546},{x:171,y:208},{x:732,y:418},
    {x:310,y:137},{x:673,y:132},{x:518,y:660},{x:800,y:350},{x:199,y:401}]) {
    walk(plaza,end)
    walk(end,plaza)
  }
})
