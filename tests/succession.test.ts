import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { residentFocus } from '../src/game/settlementTypes'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function campaign(trial?:'apprentices'|'ashwick'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(trial)deployTrial(g,trial)
  const b=g.basin!,f=b.frontier!,j=b.journey!,h=g.heroes[0],army=j.banners!
  const [red,ash]=f.towns
  const appoint=(slot:number)=>assert.ok(army.order({action:'captain',town:red.id,slot}))
  // Advance actual duty and resident clocks. Control outside events directly.
  const live=(seconds:number,towns=[red,ash])=>{
    for(let i=0;i<seconds*10;i++){
      g.tick+=6
      if(j.stewards!.length)j.stewardService!.advance()
      for(const t of towns)f.settlements[t.id].advance()
    }
  }
  return {g,b,f,h,j,red,ash,live,appoint,army}
}

test('A displaced scout learns from a healer. The relationship survives a siege, a new flag and a journey home',()=>{
  const {g,j,h,red,ash,live}=campaign('apprentices')
  const p=ash.life!.projects[0],v=p.line!
  assert.equal(v.heir.from,red.id)
  assert.equal(v.heir.craft,'watch')
  assert.equal(v.reason.why,'refugees')
  assert.equal(v.mentor,p.lead.name)
  assert.equal(residentFocus(ash,h).resident.name,v.heir.name)
  live(1)
  Object.assign(h,{x:red.x,y:red.y})
  ash.danger=true
  const taught=v.seconds
  live(50)
  assert.equal(v.seconds,taught)
  ash.danger=false
  ash.owner=1
  live(v.total-v.seconds)
  assert.ok(v.inherited)
  assert.equal(p.lead.name,v.mentor)
  assert.ok(!j.reports.some(e=>e.kind==='settlement'&&e.town===ash.id&&e.event==='inherited'))
  Object.assign(h,{x:ash.x,y:ash.y})
  ash.danger=true
  live(14)
  assert.ok(v.uses>=1)
  assert.equal(j.reports.filter(e=>e.kind==='settlement'&&e.event==='home'&&e.town===ash.id).length,1)
  const t=unpackSolo(pack(g)).basin!.frontier!.towns[ash.id]
  assert.equal(t.life!.projects[0].line!.mentor,v.mentor)
  assert.equal(t.life!.history.filter(e=>e.event==='inherited').length,1)
})

test('A captain can pause training. Once qualified, a healer keeps the archery yard firing even after recall',()=>{
  const {g,j,h,f,red,live,appoint}=campaign('apprentices')
  const v=j.stewards![0],line=v.line!,mara=f.view.fellowship!.find(c=>c.name==='Mara')!
  assert.equal(line.reason.why,'defenses')
  assert.equal(line.heir.craft,'refuge')
  const before=line.seconds
  appoint(-1)
  live(65)
  assert.equal(line.seconds,before)
  assert.equal(line.inherited,undefined)
  appoint(mara.index)
  live(line.total-line.seconds)
  assert.equal(v.stage,3)
  assert.ok(line.inherited)
  assert.equal(v.line,line)
  appoint(-1)
  const trained=v.trained
  Object.assign(h,{x:red.x,y:red.y,hp:150})
  const rival=g.heroes[1]
  Object.assign(rival,{x:red.x+80,y:red.y,hp:300})
  red.danger=true
  live(15)
  assert.ok(v.damage>0)
  assert.ok(h.hp>150&&line.uses>0)
  assert.equal(v.trained,trained)
  assert.equal(red.life!.history.filter(e=>e.event==='legacy'&&e.gift===v.gift).length,1)
  red.owner=1
  const damage=v.damage,uses=line.uses
  live(14)
  assert.equal(v.damage,damage)
  assert.equal(line.uses,uses)
})

test('Aldric also trains an ordinary local successor away from Mira’s town',()=>{
  const {j,red,h,b,f,live,appoint}=campaign('ashwick')
  const aldric=f.view.fellowship!.find(c=>c.name==='Aldric')!
  appoint(aldric.index)
  const hall=j.stewards![0]
  Object.assign(b.units(0)[aldric.index],{x:red.x,y:red.y})
  live(149)
  assert.equal(hall.line,undefined)
  live(2)
  const student=j.stewards![0].line!
  assert.ok(red.life!.residents.some(r=>r.name===student.heir.name))
  assert.equal(student.mentor,'Aldric')
  assert.equal(j.memory!.apprentice,undefined)
  live(120)
  appoint(-1)
  Object.assign(h,{x:red.x,y:red.y,hp:180})
  live(7)
  assert.ok(hall.healed>0&&h.hp>180)
  assert.equal(j.memory!.successor,undefined)
})

test('Independent towns pass a trade down. Time alone cannot replace the next teacher',()=>{
  const {ash,red,f,j,live}=campaign()
  const life=ash.life!,school=f.settlements[ash.id]
  assert.equal(ash.owner,-1)
  live(1050,[ash])
  const mill=life.projects[0],first=mill.line!
  assert.equal(mill.kind,'harvest')
  assert.equal(first.heir.craft,'forge')
  assert.ok(first.inherited)
  const store=j.wealth.stores[ash.id]
  store.stock.steel=0
  live(240,[ash])
  assert.ok(first.uses>0&&store.stock.steel>0)
  live(DAY_SECONDS*2,[ash])
  assert.equal(mill.line,first)
  school.arrival(red,5,true)
  live(95,[ash])
  const second=mill.line!
  assert.equal(second.generation,2)
  assert.equal(second.mentor,first.heir.name)
  assert.equal(second.previous,mill.lead.name)
  assert.equal(second.heir.from,red.id)
  assert.equal(second.reason.why,'refugees')
  assert.equal(second.inherited,undefined)
  live(180,[ash])
  assert.ok(second.inherited)
  assert.equal(life.history.filter(e=>e.event==='inherited'&&e.kind==='harvest').length,2)
  assert.equal(j.stewards!.length,0)
  assert.ok(!j.reports.some(e=>e.kind==='settlement'&&e.town===ash.id))
})

test('The same mill finds a different pupil when a family moves in. Later refugees cannot rewrite that story',()=>{
  const village=campaign(),other=campaign()
  for(const {live,ash} of [village,other]){
    for(let i=0;i<720&&ash.life!.projects[0]?.done===undefined;i++)live(1,[ash])
  }
  const {ash,red,f,live}=village
  const p=ash.life!.projects[0],unchanged=other.ash.life!.projects[0]
  assert.equal(p.lead.name,unchanged.lead.name)
  assert.equal(p.kind,'harvest')
  assert.ok(p.done&&!p.line)
  f.settlements[1].arrival(red,3,false)
  live(9,[ash])
  f.settlements[1].arrival(red,1,true)
  live(200,[ash])
  other.live(209,[other.ash])
  const pupil=ash.life!.projects[0].line!
  assert.notEqual(pupil.heir.name,unchanged.line!.heir.name)
  assert.equal(pupil.heir.from,red.id)
  assert.equal(pupil.reason.why,'settlers')
  assert.equal(pupil.reason.count,3)
})

test('All settlements can pass on a trade without the hero or a captain',()=>{
  const {f,j,live}=campaign()
  // Isolate peaceful local life, including independent, rival and orc towns.
  const towns=f.towns
  towns[0].owner=1
  for(const t of towns){
    t.danger=false
    t.population=Math.max(t.population,7)
  }
  live(1100,towns)
  assert.equal(j.stewards!.length,0)
  for(const t of towns){
    const project=t.life!.projects[0]
    assert.ok(project?.line?.inherited,'town '+t.id)
    assert.notEqual(project.line.heir.name,project.lead.name)
    assert.equal(project.line.generation,1)
  }
})
