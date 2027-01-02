import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { compact, expand } from '../src/game/dense'
import { canRestore, choices } from '../src/game/map'
import { dist2, type Summary } from '../src/game/model'
import { intersects, layout, portal, WALL_BODY } from '../src/game/rampart'
import { fortOrder, fortQuote, fortTown, maintainForts } from '../src/game/starFort'
import { roadRoute } from '../src/game/starRoads'
import { refreshParts, villageParts, writePart } from '../src/game/starSpans'
import { deployTrial } from '../src/game/warTrial'

function setup(forts=true){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{
    street:true,auto:false,consent:false,construction:true,defense:true,network:true,forts,
  })
  if(typeof step!=='function')throw Error('trial unavailable')
  const b=game.basin!,v=b.starAge!,towns=v.network!.towns
  const site=(id:number)=>b.frontier!.towns[id].site
  const post=(id:number,index:number)=>b.buildings.find(s=>s.site===site(id)&&s.span===index)!
  return {b,v,towns,game,step,site,post}
}

test('both towns use real campaign circuits, with owner gates on the freight roads',()=>{
  const {b,v,towns,site,post,game}=setup()
  const serials=new Set<number>()
  assert.deepEqual(villageParts(b,towns[0]),[])
  for(const t of towns.slice(1)){
    const {parts}=fortTown(v,t.id)
    assert.equal(parts.length,11)
    assert.deepEqual(parts.filter(p=>p.gate).map(p=>p.side),['east','west'])
    for(const p of parts){
      const s=post(t.id,p.index)
      serials.add(s.serial!)
      assert.equal(s.kind,p.gate?'gate':'wall')
      assert.equal(dist2(s,p),0)
      assert.ok(s.districtRepair&&p.built&&p.max===s.max&&p.hp===s.hp&&p.hp===p.max)
      assert.equal(b.navigation.cuts(portal(p,1),portal(p,-1),0),!p.gate)
      assert.ok(b.navigation.cuts(portal(p,1),portal(p,-1),1))
    }
    assert.deepEqual(villageParts(b,t),parts)
    assert.equal(b.buildings.filter(s=>s.site===site(t.id)&&s.span!==undefined).length,11)
    for(const a of towns)for(const z of towns)if(a!==z){
      const route=roadRoute(b,v,a.id,z.id)
      for(let i=1;i<route.length;i++)
        assert.ok(!parts.some(p=>!p.gate&&intersects(p,route[i-1],route[i],WALL_BODY)))
    }
  }
  assert.equal(serials.size,22)
  const encoded=compact(game.summary())
  assert.ok('rows' in encoded&&encoded.rows===2)
  const decoded=expand(JSON.parse(JSON.stringify(encoded)) as Summary)
  assert.equal(decoded.basin!.buildings.filter(s=>s.districtRepair).length,22)
})

test('native strikes, trial damage and repairs share HP and open the same physical breach',()=>{
  const {b,v,towns,post}=setup()
  for(const t of towns.slice(1)){
    const {parts}=fortTown(v,t.id)
    for(const p of parts){
      const s=post(t.id,p.index),outside=portal(p,-1),inside=portal(p,1)
      b.land.hit(s,203,-1)
      refreshParts(b,t,parts)
      assert.equal(p.hp,s.max-203)
      assert.ok(b.navigation.separated(inside,outside,1))
      writePart(b,t,p,-10)
      assert.ok(p.built)
      assert.equal(p.hp,0)
      assert.equal(s.hp,0)
      assert.ok(!b.navigation.separated(inside,outside,1)&&!b.navigation.cuts(inside,outside,1))
      const feet={x:p.x,y:p.y}
      b.constrain(feet,1)
      assert.equal(dist2(feet,p),0)
      writePart(b,t,p,p.max+50)
      assert.equal(post(t.id,p.index),s)
      assert.equal(s.hp,s.max)
      assert.equal(s.down,0)
      assert.ok(b.navigation.cuts(inside,outside,1)&&b.navigation.separated(inside,outside,1))
      b.constrain(feet,1)
      assert.ok(dist2(feet,p)>(WALL_BODY-.01)**2)
    }
  }
})

test('a district breach outlasts campaign maintenance and closes only after a paid job',()=>{
  const {b,v,towns,post,step,game}=setup()
  const t=towns[1],fort=fortTown(v,t.id),p=fort.parts[0],s=post(t.id,p.index)
  writePart(b,t,p,0)
  for(let i=0;i<15*60;i++){game.advance(true);step()}
  assert.ok(!s.down&&!s.clear&&b.teams[0].maintenance.auto)
  assert.equal(b.teams[0].maintenance.queue[b.buildings.indexOf(s)],undefined)
  assert.ok(!canRestore(s)&&!b.land.restoreStrongpoint(s))
  assert.ok(!choices(b,0).some(a=>a.action==='mend'&&a.target===b.buildings.indexOf(s)))
  assert.equal(s.hp,0)
  const before=t.kit,{cost}=fortQuote(v,fort,p)
  fortOrder(b,v,`fort:repair:${t.id}:${p.index}`)
  assert.equal(t.kit,before-cost)
  game.tick=fort.repair!.end-1
  maintainForts(b,v)
  assert.equal(s.hp,0)
  game.tick++
  maintainForts(b,v)
  assert.equal(s.hp,s.max)
  assert.equal(p.hp,s.max)
})

test('5B-3 keeps native repair and occupation rules',()=>{
  const {b,v,game,towns,site}=setup(false)
  assert.equal(v.forts,undefined)
  assert.ok(!b.buildings.some(s=>s.districtRepair))
  const i=site(towns[1].id)
  const s=b.land.add(0,i,'gate',layout(i,0)!.edges[0],true)
  s.hp-=100
  game.tick+=20*60
  b.land.safety.update()
  assert.ok(canRestore(s)&&b.land.restoreStrongpoint(s))
  assert.equal(s.hp,s.max)
})
