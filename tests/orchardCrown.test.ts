import test from 'node:test'
import assert from 'node:assert/strict'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'
import {MID} from '../src/game/model'
import {trunk} from '../src/game/kingsRoad'

function start(id:'lantern'|'refuge'|'sanctuary'){
  const g=new Battle(40,1,{growth:true,adventure:true,seed:351,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!
  deployTrial(g,id)
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  const garden=j.heart.gardens.gardens.find(a=>a.town===j.seat)!
  const medic=j.heart.gardens.teams.find(a=>a.town===j.seat)!
  return {g,b,j,f,step,garden,medic}
}

test('Lantern Wolves carry the same soldier over the pine without moving the cargo',()=>{
  const {g,b,j,f,garden,medic,step}=start('lantern')
  const road=trunk()!,cart=f.wagons.find(v=>v.from===road.from&&v.to===road.to&&v.kind==='trade')!
  const casualty=j.afterlife.graves.find(a=>a.side===0)!
  const u=b.units(0).find(u=>u.serial===casualty.serial)!
  const identity=u.serial,merit=u.merit
  j.crossing.act()
  let crossed=false,returned=false
  for(let i=0;i<500;i++){
    step(1)
    if(Math.abs(medic.x-MID.x)<45){
      assert.ok(Math.abs(medic.y-j.road.log!)<11)
      if(medic.carrying===undefined)crossed=true
      else returned=true
    }
  }
  assert.ok(crossed&&returned&&garden.camp?.opened)
  assert.ok(u.hp&&u.serial===identity&&u.merit>=merit)
  assert.ok(cart.load&&cart.x>MID.x&&f.wagons.includes(cart))
  assert.ok(!j.afterlife.graves.includes(casualty))
  u.hp=0
  g.fallen(u)
  assert.ok(j.afterlife.graves.some(a=>a.side===0&&a.serial===identity))
})

test('The Unliving can beat rescuers to a body. Stranded settlers stay at the hospital',()=>{
  const {b,j,f,garden,step}=start('refuge')
  const casualty=j.afterlife.graves.find(a=>a.side===0)!
  const u=b.units(0).find(u=>u.serial===casualty.serial)!
  const settlers=f.wagons.find(v=>v.kind==='settlers'&&v.from===j.seat)!
  j.crossing.act()
  assert.ok(j.unliving.raise(casualty,casualty,false,0))
  step(510)
  assert.equal(u.hp,0)
  assert.equal(garden.camp?.families,settlers.load)
  assert.ok(!f.wagons.includes(settlers))
})

test('An orc family brings its craft to the sanctuary only on arrival',()=>{
  const {j,f,garden,step}=start('sanctuary')
  const refugees=f.wagons.find(v=>v.to===j.seat&&v.kind==='refugees'&&f.towns[v.from].culture==='orc')!
  assert.ok(refugees.load&&!garden.families.includes('orc'))
  step(465)
  assert.ok(!f.wagons.includes(refugees)&&garden.families.includes('orc'))
  assert.ok(j.guilds.house(j.seat)?.crafts.includes('giant'))
})

test('The same captain can reclaim an unclaimed banner from the infirmary',()=>{
  const {g,b,j,garden,step}=start('sanctuary')
  const slot=b.teams[0].muster!.entered
  j.join({x:garden.x+27,y:garden.y+18},'knight')
  j.join({x:garden.x+45,y:garden.y+16},'archer')
  const officer=b.units(0)[slot]
  j.legion.feat(officer,'rescue')
  const standard=j.legion.view!,name=standard.name
  officer.hp=0
  g.fallen(officer)
  assert.equal(standard.captain,-1)
  step(112)
  assert.ok(officer.hp&&standard.name===name&&standard.captain===slot&&!standard.fallen)
  assert.equal(standard.story.at(-1)?.kind,'returned')
})
