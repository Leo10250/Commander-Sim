import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {trunk} from '../src/game/kingsRoad'
import {MID,dist2} from '../src/game/model'
import {pack,unpackSolo} from '../src/game/wire'

function road(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,v=j.road,h=g.heroes[0],r=trunk()!
  const p={x:MID.x,y:r.bridge}
  const cart=f.wagons.find(w=>w.from===r.from&&w.to===r.to)!
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  function until(done:()=>boolean,n:number){
    for(let i=0;i<n&&!done();i++)g.advance()
    assert.ok(done())
  }
  function raid(){
    Object.assign(h,{x:p.x+530,y:p.y})
    assert.ok(j.crossing.patrol(p.y,true))
    until(()=>!!v.watch?.thief,180)
    const band=v.watch!,home=f.towns[band.from]
    const thief=b.creatures.find(m=>m.id===band.thief)!
    assert.ok(thief.hp&&cart.stopped&&!cart.load)
    return {thief,home}
  }
  return {g,b,j,v,h,p,cart,step,until,raid}
}

test('The watch carries the stolen load back before the driver leaves and the road reopens',()=>{
  const {g,b,j,v,cart,step,until,raid,p}=road()
  const load=cart.load,{thief,home}=raid()
  step(204)
  b.wild.damage(thief,thief.hp+500,0,true,true)
  step(15)
  const scene=unpackSolo(pack(g)).basin!.journey!.road!,chest=scene.cargo!
  assert.equal(chest.thief,thief.id)
  assert.equal(chest.load,load)
  assert.equal(chest.good,cart.cargo)
  assert.ok(dist2(chest,thief)<2)
  assert.ok(chest.cart&&dist2(chest.cart,cart)<2)
  assert.equal(cart.load,0)
  assert.ok(cart.stopped&&!scene.peace&&!scene.outcome)
  const spot={x:chest.x+20,y:chest.y+4}
  assert.ok(j.join(spot,'shield'))
  const soldier=b.units(0).find(u=>u.hp&&u.kind==='shield')!
  sendFieldOrder(b,0,[soldier.slot],{...p,post:-1,site:-1,mission:'guard'})
  const renown=b.teams[0].renown
  until(()=>v.cargo?.carrier===soldier.slot,18)
  const carried=unpackSolo(pack(g)).basin!.journey!.road!.cargo!
  assert.equal(carried.carrier,soldier.slot)
  assert.ok(dist2(carried,soldier)<10**2&&dist2(carried,cart)>72**2)
  assert.ok(cart.stopped&&!cart.load)
  assert.equal(!!v.outcome||!!v.peace,false)
  assert.equal(b.teams[0].renown,renown)
  until(()=>!v.cargo,132)
  assert.equal(b.teams[0].renown,renown+load)
  assert.equal(cart.load,load)
  assert.equal(cart.stopped,false)
  assert.equal(v.outcome?.kind,'recovered')
  assert.equal(v.outcome?.slot,soldier.slot)
  const stamp=v.outcome!.at
  assert.ok(v.watch)
  assert.equal(!!v.peace,false)
  until(()=>!v.watch,720)
  assert.equal(v.outcome!.survivors,2)
  assert.equal(b.wild.militia(home.wild).length,3)
  assert.equal(v.peace?.visits,0)
  assert.ok(!j.crossing.patrol(p.y))
  until(()=>!!v.peace?.visits,1350)
  assert.equal(v.peace?.visits,1)
  assert.equal(v.outcome!.at,stamp)
  assert.equal(v.cargo,undefined)
})

for(const loss of ['death','replacement'])test('A carrier’s '+loss+' drops the load for a second bearer',()=>{
  const {b,j,v,p,h,cart,step,until,raid}=road()
  const load=cart.load,{thief}=raid()
  step(204)
  b.wild.damage(thief,thief.hp+500,0,true,true)
  until(()=>!!v.cargo,12)
  const chest=v.cargo!
  assert.ok(j.join({x:chest.x,y:chest.y},'shield'))
  const u=b.units(0).find(a=>a.hp&&a.kind==='shield')!
  sendFieldOrder(b,0,[u.slot],{...p,post:-1,site:-1,mission:'guard'})
  until(()=>chest.carrier===u.slot,18)
  const last={x:chest.x,y:chest.y},renown=b.teams[0].renown
  if(loss==='death')u.hp=0
  else Object.assign(u,{x:cart.x,y:cart.y,serial:u.serial+1})
  step(12)
  assert.ok(v.cargo&&v.cargo.carrier===undefined&&dist2(v.cargo,last)<2)
  assert.ok(cart.stopped&&!cart.load)
  assert.equal(!!v.outcome||!!v.peace,false)
  assert.equal(b.teams[0].renown,renown)
  Object.assign(h,last)
  until(()=>chest.carrier===-1,12)
  assert.ok(cart.stopped&&!cart.load)
  Object.assign(h,{x:cart.x,y:cart.y})
  step(12)
  assert.equal(v.cargo,undefined)
  assert.equal(v.outcome?.slot,-1)
  assert.ok(!cart.stopped&&cart.load===load)
  assert.equal(b.teams[0].renown,renown+load)
})

test('A thief that outruns the watch joins the garrison with the goods and denies a peaceful crossing',()=>{
  const {b,j,v,cart,until,raid}=road()
  const {thief,home}=raid()
  const hp=thief.hp
  until(()=>!v.watch,960)
  assert.ok(thief.hp&&thief.hp<=hp&&b.wild.militia(home.wild).includes(thief))
  assert.equal(v.outcome?.kind,'escaped')
  assert.equal(v.outcome?.thief,thief.id)
  assert.equal(v.outcome?.survivors,3)
  assert.equal(j.wanderers.ports.find(t=>t.town===home.id)?.thefts,1)
  assert.equal(cart.load,0)
  assert.ok(!cart.stopped&&!v.cargo&&!v.peace)
})

test('A later guard order can draw on surviving camps after the original market ambush',()=>{
  const {b,j,v,p,until}=road()
  until(()=>!!v.watch,390)
  const original=v.watch!.men
  for(const m of b.creatures)if(original.includes(m.id))b.wild.damage(m,m.hp+500,0,true,true)
  until(()=>!v.watch,12)
  assert.ok(v.stops.some(s=>s.y===p.y&&s.visits))
  assert.ok(j.crossing.patrol(p.y))
  const band=v.watch!.men
  assert.ok(band.length&&band.every(id=>!original.includes(id)))
  assert.ok(j.crossing.patrol(p.y))
  assert.equal(v.watch!.men,band)
})

test('A late patrol can join an ongoing pursuit and the ruler can recover the load in person',()=>{
  const {b,j,v,p,cart,h,step,until}=road()
  j.crossing.trial('crossing')
  const load=cart.load
  until(()=>!!v.watch?.thief,540)
  const thief=b.creatures.find(m=>m.id===v.watch!.thief)!
  assert.ok(j.crossing.patrol(p.y))
  assert.equal(v.watch!.thief,thief.id)
  assert.ok(cart.stopped&&!cart.load)
  Object.assign(h,{x:p.x+700,y:p.y})
  b.wild.damage(thief,thief.hp+500,0,true,true)
  step(18)
  assert.ok(v.cargo&&!cart.load)
  Object.assign(h,{x:v.cargo.x,y:v.cargo.y})
  step(12)
  assert.equal(v.cargo,undefined)
  assert.equal(v.outcome?.kind,'recovered')
  assert.equal(v.outcome?.slot,-1)
  assert.ok(!cart.stopped&&cart.load===load)
})
