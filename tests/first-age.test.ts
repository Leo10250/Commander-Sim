import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { canSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { ageOrder, ageSite, agePaths, awaitingPatient, gateWindow, type AgePath } from '../src/game/firstAge'
import { deployTrial } from '../src/game/warTrial'

function start(path:AgePath){
  const config:Scenario={seed:351,growth:true,opening:true,adventure:true,plans:[defaultPlan(),defaultPlan()]}
  assert.equal(canSave(config,'firstAge'),false)
  const game=new Battle(40,1,{...config,staged:true},true)
  const step=deployTrial(game,'firstAge',path)
  if(typeof step!=='function')throw new Error('Missing age rehearsal')
  const b=game.basin!,v=b.firstAge!,h=game.heroes[0]
  assert.ok(b.journey!.founded)
  assert.equal(v.era,1)
  assert.equal(v.path,path)
  const run=(n:number)=>{for(let k=0;k<n;k++){game.advance(true);step()}}
  const order=(id:Parameters<typeof ageOrder>[1])=>ageOrder(b,id)
  const trial=(where:'left'|'right')=>{
    Object.assign(h,ageSite(v,where))
    order(where)
    if(where==='left'&&path==='titan'){
      run(170)
      assert.equal(v.left,false)
      Object.assign(h,{x:v.x,y:v.y+64})
    }
    run(150)
    assert.ok(v[where])
  }
  const build=()=>{
    order('left')
    assert.equal(v.job,undefined,'a long-distance shortcut must not prove the craft')
    trial('right')
    if(path!=='titan')assert.ok(b.zones.some(z=>z.owner===0&&z.kind===(path==='clan'?'trap':'ward')))
    order('build')
    assert.equal(v.stage,'study')
    trial('left')
    run(80)
    assert.equal(v.stage,'study','a charter can wait')
    order('build')
    order('use')
    assert.equal(v.stage,'building')
    run(305)
    assert.equal(v.stage,'ready')
    assert.equal(v.era,1)
  }
  return {game,b,run,order,v,build,h}
}

test('a real water delivery or treatment is needed, and the arches still work in era II',()=>{
  const {b,run,order,v,build,h,game}=start('magic')
  build()
  order('switch')
  order('use')
  run(225)
  assert.ok(awaitingPatient(v,game.tick))
  assert.equal(v.era,1)
  order('switch')
  run(209)
  // The army can cross its own milestone while we wait. Compare on the
  // actual delivery tick instead of assuming it freezes after coronation.
  const army=b.teams[0].era
  run(1)
  assert.equal(b.teams[0].era,army)
  const first=v.ascended
  assert.ok(first)
  assert.equal(v.result?.good,'fruit')
  assert.equal(v.uses,1)
  order('switch')
  order('use')
  run(211)
  h.hp-=100
  const old=h.hp
  run(1)
  assert.ok(h.hp>old)
  assert.ok(v.result!.healed>0)
  assert.equal(v.uses,2)
  assert.equal(v.ascended,first)
  assert.equal(v.era,2)
})

test('the ox gate cannot close early, can miss, and rewards a single successful convoy',()=>{
  const {run,order,v,build,game,h}=start('clan')
  build()
  order('use')
  order('drop')
  assert.equal(v.stage,'running')
  run(470)
  assert.equal(v.stage,'failed')
  assert.equal(v.era,1)
  order('use')
  run(260)
  assert.equal(gateWindow(v,game.tick),'drop')
  order('drop')
  order('drop')
  assert.equal(v.era,2)
  assert.equal(v.uses,1)
  assert.equal(h.buff,10)
})

test('lead the mammoth to the worksite and choose what goes into the royal town',()=>{
  const {b,run,order,v,build}=start('titan')
  build()
  const store=b.journey!.nations.view.stores[v.town]
  const before=store.stock.steel!
  order('switch')
  order('use')
  run(215)
  assert.equal(v.era,2)
  assert.equal(store.stock.steel,before+2)
  assert.equal(v.result?.good,'steel')
})

for(const path of agePaths)test(path+' can be delegated once, with no grants after loss of the site',()=>{
  const {b,v,run,order}=start(path)
  const town=b.frontier!.towns[v.town]
  order('delegate')
  run(50)
  town.owner=1
  run(1)
  assert.equal(v.lost,true)
  assert.equal(v.job,undefined)
  order('delegate')
  assert.equal(v.auto,false)
  town.owner=0
  run(1)
  order('delegate')
  run(1290)
  assert.equal(v.left&&v.right,true)
  assert.equal(v.era,2)
  assert.equal(v.uses,1)
  assert.equal(v.auto,false)
  assert.equal(v.job,undefined)
})
