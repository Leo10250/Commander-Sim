import assert from 'node:assert/strict'
import test from 'node:test'
import { withEscorts } from './fieldParty'
import { BANK, CROSSINGS, travelFactor } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { isWater } from '../src/game/map'
import { besideRider } from '../src/game/mountedOrders'
import { Button, MID, dist2, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function ride(){
  const g=new Battle(40,1,{seed:351,staged:true,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'rider')
  const h=g.heroes[0],b=g.basin!,j=b.journey!,a=j.banners!,units=b.units(0).filter(u=>u.hp)
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance(true)}
  assert.ok(j.dragon.mounted)
  assert.equal(units.length,4)
  return {g,h,b,j,a,units,step}
}

test('Mounted Follow sends each infantryman over a real bridge at marching speed, even after a burst',()=>{
  const {g,h,b,a,units,step}=ride()
  const slots=units.map(u=>u.slot)
  const y=CROSSINGS[3]+215 // the central causeway is clear of the wild patrol
  Object.assign(h,{x:MID.x-420,y})
  for(const [i,u] of units.entries())Object.assign(u,{x:h.x-50,y:y-65+i*42})
  assert.equal(sendFieldOrder(b,0,slots,{x:h.x,y:h.y,site:-1,post:-1,mission:'guard'}),1)
  g.input(0,{...neutral(),dx:1,press:Button.dash})
  step(118)
  assert.ok(h.x>MID.x+BANK)
  const before=units.map(u=>[u.serial,u.x,u.y])
  assert.equal(a.tactics.issue({whole:true,slots,tactic:'follow'}),'tactic')
  assert.deepEqual(units.map(u=>[u.serial,u.x,u.y]),before)
  assert.ok(units.every(u=>u.group===0))
  const crossings=new Set<number>()
  for(let i=0;i<1100;i++){
    if(i===90){
      assert.ok(units.every(u=>!besideRider(u,h,b.freeze)))
      g.input(0,neutral())
    }
    const limits=units.map(u=>u.speed*travelFactor(u))
    step(2)
    for(const [index,u] of units.entries()){
      assert.ok(Math.hypot(u.vx,u.vy)<=limits[index]+1e-6)
      assert.ok(!isWater(u,b.freeze))
      if(Math.abs(u.x-MID.x)<BANK-4)crossings.add(u.slot)
    }
    if(i>90&&units.every(u=>besideRider(u,h,b.freeze)))break
  }
  assert.equal(crossings.size,4)
  assert.ok(units.every(u=>u.hp&&besideRider(u,h,b.freeze)))
  assert.equal(unpackSolo(pack(g)).heroes[0].order,'follow')
})

test('A banner does not count the opposite bank or a distant rider as joined',()=>{
  const {g,b,h,j,a,units,step}=ride()
  const t=b.frontier!.towns[1]
  b.sites[t.site].owner=t.owner=0
  const y=CROSSINGS[1]+245
  Object.assign(h,{x:MID.x+BANK+5,y})
  for(const u of units){
    Object.assign(u,{x:MID.x-BANK-5,y})
    a.post(u,t.id)
  }
  assert.ok(a.order({action:'all'}))
  assert.equal(a.joined,0)
  assert.equal(a.marching,4)
  step(360)
  assert.equal(a.joined,4)
  assert.ok(units.every(u=>u.x>MID.x&&u.hp))
  Object.assign(h,{x:h.x+1200})
  a.refresh()
  assert.equal(a.marching,4)
  assert.equal(a.joined,0)
  const frame=unpackSolo(pack(g))
  assert.equal(frame.basin!.journey!.banners!.marching,4)
  assert.ok(j.dragon.mounted)
})

test('A hovering dragon lets infantry wait on their own bank until the rider commits',()=>{
  const {b,h,units,step}=ride()
  const y=CROSSINGS[1]+245
  Object.assign(h,{x:MID.x+5,y})
  assert.ok(isWater(h,b.freeze))
  for(const u of units)Object.assign(u,{x:MID.x-BANK-180,y})
  step(370)
  assert.ok(units.every(u=>u.hp&&dist2(u,h)<210**2&&u.x<MID.x&&!isWater(u,b.freeze)))
})

test('The walking citadel can outpace its foot soldiers, who regroup when it stops',()=>{
  const {g,h,j,b,a,units,step}=ride()
  j.roost.rider.toggle()
  assert.ok(!j.dragon.mounted)
  const city=j.citadel.view
  Object.assign(city,{x:MID.x-1650,y:CROSSINGS[3]+215,ally:true,aboard:true,discovered:true})
  Object.assign(h,{x:city.x,y:city.y})
  for(const [i,u] of units.entries())Object.assign(u,{x:h.x-290,y:h.y-54+i*36})
  assert.equal(a.tactics.issue({whole:true,slots:units.map(u=>u.slot),tactic:'follow'}),'tactic')
  const start=h.x
  g.input(0,{...neutral(),dx:1})
  step(220)
  assert.ok(j.walking.aboard&&h.x>start+225)
  assert.ok(units.every(u=>!besideRider(u,h,b.freeze)))
  g.input(0,neutral())
  step(870)
  assert.ok(units.every(u=>u.hp&&besideRider(u,h,b.freeze)))
})

test('A guest flying Ember can summon only their own escorts',()=>{
  const g=withEscorts(new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms:'peace',
    plans:[defaultPlan(),defaultPlan()]},true))
  const b=g.basin!,j=b.journey!,a=j.banners!,wing=j.roost.view
  const host=g.captain(0),guest=g.captain(1)
  Object.assign(guest,wing.egg)
  j.roost.advance()
  wing.heat=1
  j.roost.advance()
  wing.growth=1
  j.roost.advance()
  const party=b.units(0).filter(u=>u.hp)
  b.creatures=[]
  Object.assign(guest,{x:MID.x-1650,y:CROSSINGS[3]+215})
  for(const u of party)if(u.captain)Object.assign(u,{x:guest.x-180,y:guest.y+u.slot*18})
  g.asCaptain(1,()=>{
    j.roost.rider.toggle()
    assert.ok(j.dragon.mounted)
    assert.equal(a.tactics.issue({whole:true,slots:party.map(u=>u.slot),tactic:'follow'}),'tactic')
    g.input(0,{...neutral(),dx:1})
  })
  assert.ok(!j.dragon.mounted)
  for(let tick=0;tick<165;tick++)g.advance()
  for(const u of party)assert.equal(besideRider(u,u.captain?guest:host,b.freeze),!u.captain)
  g.asCaptain(1,()=>g.input(0,neutral()))
  for(let tick=0;tick<1540&&!party.every(u=>besideRider(u,u.captain?guest:host,b.freeze));tick++)g.advance()
  for(const u of party)assert.ok(u.hp&&besideRider(u,u.captain?guest:host,b.freeze))
})
