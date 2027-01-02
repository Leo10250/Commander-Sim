import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { starDamage, starOrder, type StarOrder } from '../src/game/starAge'
import { fromStreet, toStreet, workSites } from '../src/game/starStreet'
import { containWalls, ramparts } from '../src/game/starWalls'
import { gateBlow, gateMax, gateSite, materialSeconds, nextWork, projects } from '../src/game/starWorks'
import { deployTrial } from '../src/game/warTrial'

function start(auto=false) {
  const game = new Battle(40,1,{
    seed:351, growth:true, opening:true, adventure:true, staged:true, plans:[defaultPlan(),defaultPlan()],
  },true)
  const step = deployTrial(game,'starAge',undefined,{street:true,auto,consent:auto,construction:true})
  if (typeof step !== 'function') throw Error('Missing chapter')
  const b = game.basin!, v = b.starAge!, w = v.works!, h = game.heroes[0]
  const run = (ticks=1) => { for (let i=0; i<ticks; i++) { game.advance(true); step() } }
  return {game,b,v,w,h,run,order:(o:StarOrder) => starOrder(b,o)}
}

test('even with quest delegation the crew waits for the building switch, then hands back control',()=>{
  const {v,w,run,order} = start(true)
  run(60)
  assert.equal(w.auto,false)
  assert.equal(w.kit,10)
  assert.equal(nextWork(v),undefined)
  order('works:auto')
  run()
  assert.equal(w.current?.kind,'farm')
  order('works:manual')
  run(projects.farm.seconds*60+1)
  assert.deepEqual(w.done,['farm'])
  assert.equal(w.current,undefined)
  assert.equal(nextWork(v),undefined)
  assert.equal(v.auto,true)
  assert.equal(v.consent,true)
})

test('each finished gate admits allies and bars hostile ground traffic from either side',()=>{
  const {v,b} = start()
  for(const [i,gate] of ramparts.entries()){
    const mid=(gate.gap[0]+gate.gap[1])/2
    const axis=gate.vertical?'x':'y'
    for(const sign of [-1,1]){
      const p=gate.vertical?{x:gate.line+sign,y:mid}:{x:mid,y:gate.line+sign}
      const feet=fromStreet(v,p)
      v.wallProgress=(i+.98)/4
      b.constrain(feet,1)
      assert.ok(Math.abs(toStreet(v,feet)[axis]-p[axis])<.001)
      v.wallProgress=(i+1)/4
      b.constrain(feet,0)
      assert.ok(Math.abs(toStreet(v,feet)[axis]-p[axis])<.001)
      b.constrain(feet,1)
      assert.ok((toStreet(v,feet)[axis]-gate.line)*sign>=8,gate.name)
    }
  }
})

test('one crew honors the edited queue, charges once, and reports actual gains when the ruler returns',()=>{
  const {v,w,h,run,order} = start()
  order('build:wall'); order('tower'); order('build:farm'); order('first:farm')
  order('cancel:tower'); order('build:wall')
  assert.deepEqual(w.queue,['farm','wall'])
  assert.equal(w.kit,10)
  run()
  assert.equal(w.current?.kind,'farm')
  assert.equal(w.kit,10-projects.farm.cost)
  order('works:auto')
  order('cancel:farm')
  order('build:farm')
  assert.equal(nextWork(v),'wall')
  assert.deepEqual(w.queue,['wall'])
  assert.equal(v.auto,false)
  Object.assign(h,v.quest.mentor)
  run(projects.farm.seconds*60)
  assert.deepEqual(w.done,['farm'])
  assert.equal(materialSeconds(w),4)
  assert.equal(w.population,2)
  assert.equal(w.current,undefined)
  Object.assign(h,{x:v.x,y:v.y+52})
  run()
  assert.deepEqual(w.recap?.built,['farm'])
  assert.equal(w.recap?.population,2)
  assert.equal(w.recap?.materials,1)
  order('works:read')
  assert.equal(w.recap,undefined)
  order('works:manual')
  order('cancel:wall')
  assert.equal(nextWork(v),undefined)
})

test('the raid sees the east ward on the exact tick it closes',()=>{
  const {w,v,game,run,order} = start()
  order('build:wall')
  run()
  const job=w.current!
  w.nextRaid=job.start+(job.end-job.start)/2
  run(w.nextRaid-game.tick-1)
  assert.ok(v.wallProgress! < .5)
  assert.equal(w.raiders.length,0)
  run()
  assert.equal(v.wallProgress,.5)
  assert.ok(w.sieger!==undefined)
  assert.deepEqual(w.raiders,[w.sieger])
})

test('a wall-first order lets travellers through but holds a siege giant outside until the ward breaks',()=>{
  const {w,v,h,b,run,order} = start()
  order('works:auto')
  order('build:wall')
  Object.assign(h,{x:v.x-880,y:v.y+500})
  run(14*60)
  assert.ok(v.wallProgress && v.wallProgress < 1)
  assert.equal(w.current?.kind,'wall')
  run(15*60)
  assert.equal(v.wallProgress,1)
  const west = ramparts.find(w => w.name === 'west')!
  let crossed = false
  for(let i=0;i<20*10;i++){
    run(6)
    const f = b.frontier!.view
    for(const traveller of [...f.wagons,...(f.folk??[]),...b.journey!.nations!.princes.view.merchants]){
      const p = toStreet(v,traveller)
      const at = {...p}
      containWalls(p,1)
      assert.ok(Math.hypot(p.x-at.x,p.y-at.y)<.001,'a traveller entered the finished masonry')
      if(Math.abs(p.x-west.line)<5 && Math.abs(p.y-(west.gap[0]+west.gap[1])/2)<4) crossed=true
    }
  }
  assert.ok(crossed,'the new gates must let visitors enter')
  assert.equal(w.done[0],'wall')
  assert.ok(w.log.some(line => line.event === 'siege'))
  assert.ok(w.repelled > 0)
  assert.equal(w.lost,0)
  assert.equal(v.auto,false)
  assert.equal(v.consent,false)
  const giant=b.creatures.find(m=>m.id===w.sieger)!
  assert.ok(giant.hp>0)
  assert.equal(w.gateHp,gateMax-gateBlow)
  const stages=new Set([w.gateHp])
  for(let i=0;i<11*60;i++){
    run()
    if(w.gateHp)assert.ok(toStreet(v,giant).x>gateSite.x)
    stages.add(w.gateHp)
  }
  assert.deepEqual([...stages],[80,60,40,20,0])
  assert.equal(w.breaches,1)
  assert.ok(w.lost>0)
  assert.equal(w.saved,0)
  run(13*60)
  assert.equal(w.gateHp,gateMax)
  assert.equal(w.sieger,undefined)
  assert.ok(w.log.some(line=>line.event==='restored'))
  Object.assign(h,v)
  run()
  assert.equal(w.recap?.breaches,1)
})

test('a tower supporting the east ward stops the giant before it can enter',()=>{
  const {w,v,h,run,order} = start()
  Object.assign(h,{x:v.x-880,y:v.y+500})
  w.kit+=projects.tower.cost
  order('build:wall')
  order('build:tower')
  run(53*60)
  assert.ok(w.gateHp>0 && w.gateHp<gateMax)
  assert.equal(w.breaches,0)
  assert.equal(w.saved,1)
  assert.equal(w.lost,0)
  assert.ok(w.repairAt)
  run(8*60)
  assert.equal(w.gateHp,gateMax)
})

test('two real thieves can take materials from the bridge, or die to the tower before reaching the crates',()=>{
  for (const tower of [false,true]) {
    const {b,v,w,h,run,order} = start()
    if (tower) order('tower')
    Object.assign(h,{x:v.x-880,y:v.y+500})
    run(42*60)
    assert.equal(w.raiders.length,2)
    for (const id of w.raiders) assert.ok(b.creatures.find(m => m.id === id)?.hp)
    run(6*60)
    assert.equal(w.kit,10 + w.materials - (tower ? projects.tower.cost : 2))
    assert.equal(w.saved,Number(tower))
    assert.equal(w.lost,tower ? 0 : 2)
    Object.assign(h,{x:v.x,y:v.y+52})
    run()
    assert.equal(w.recap?.saved,w.saved)
    assert.equal(w.recap?.lost,w.lost)
  }
})

test('the shrine reaches the west quarter',()=>{
  const {w,v,h,run,order} = start()
  order('build:shrine')
  run(18*60)
  const shrine = workSites.find(site => site.kind === 'shrine')!
  Object.assign(h,fromStreet(v,{x:shrine.x,y:shrine.y+20}),{hp:150})
  run()
  // Passive healing and the Leaf rune can also tick at the same instant.
  assert.ok(h.hp>=230)
  assert.ok(w.healed>=80)
})

test('a barracks recruit occupies a real army slot',()=>{
  const {w,b,run,order} = start()
  order('build:barracks')
  run(projects.barracks.seconds*60+1)
  assert.equal(w.trained,1)
  assert.ok(b.units(0).some(u => u.hp && u.kind === 'mage'))
})

test('the council can win the core without ordering a free tower over a manual construction plan',()=>{
  const {w,v,run,order} = start(true)
  order('build:academy')
  run(16*60)
  const before = starDamage(v)
  run()
  assert.equal(starDamage(v),before+100)
  assert.deepEqual(w.done,['academy'])
  run(52*60)
  assert.equal(v.towerAt,undefined)
  assert.equal(v.era,2)
  assert.equal(starDamage(v),600)
})
