import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {bellDuration} from '../src/game/bellHouse'
import {defaultPlan} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {Button,dist2,HERO_HP,neutral} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'
import {bellHint} from '../src/view/bellText'

function start(){
  const g=new Battle(40,1,{growth:true,adventure:true,seed:351,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'bell')
  const b=g.basin!,j=b.journey!,h=g.heroes[0],bells=j.crossing.bells,house=bells.houses[0]
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const horn=()=>{g.input(0,{...neutral(),press:Button.horn});step(6)}
  step(120)
  return {g,b,j,h,bells,house,step,horn}
}

test('A runner carries the one pack from the bell to the wounded ruler. The protection stays on the road',()=>{
  const {g,j,h,house,step,horn}=start()
  const old=h.hp
  assert.ok(bellHint(unpackSolo(pack(g))))
  horn()
  assert.equal(house.stores,0)
  assert.equal(h.hp,old)
  assert.ok(house.runner&&dist2(house.runner,h)>300**2)
  step(108)
  const a=house.aid!
  assert.ok(h.hp>old&&a.healed>0&&!a.watch&&house.runner?.back)
  assert.equal(house.rescues,1)
  assert.equal(house.stage,3)
  assert.equal(j.stand.protect(h,100),30)
  const rival={...g.heroes[1],x:h.x,y:h.y}
  assert.equal(j.stand.protect(rival,100),100)
  h.x+=350
  assert.equal(j.stand.protect(h,100),100)
  h.x-=350
  step(bellDuration)
  assert.ok(!house.runner&&!house.stores)
  assert.equal(j.stand.protect(h,100),100)
})

test('Sending Mara instead spends that same pack on her actual watch, with no horn charge spent',()=>{
  const {g,b,j,h,house,step}=start()
  const before=h.hp
  assert.ok(j.patrol.dispatch())
  step(120)
  const w=j.patrol.view.watch!
  assert.ok(house.aid?.watch&&house.aid.healed>0)
  assert.equal(w.bellAt,house.aid.at)
  assert.equal(house.stores,0)
  assert.equal(h.hp,before)
  assert.equal(b.teams[0].horn,100)
  assert.equal(unpackSolo(pack(g)).basin!.journey!.posting!.watch!.notes.filter(e=>e.kind==='bell').length,1)
})

test('Recall cancels an outbound run. The unused pack comes back with its bearer',()=>{
  const {b,j,house,step}=start()
  assert.ok(j.patrol.dispatch())
  step(30)
  const id=j.patrol.view.watch!.id
  const troops=b.units(0).filter(u=>u.group===id).map(u=>u.slot)
  assert.ok(house.runner&&!house.runner.back&&dist2(house,house.runner)>70**2)
  sendFieldOrder(b,0,troops,{mission:'return',x:house.x,y:house.y,post:-1,site:-1})
  step(6)
  assert.ok(house.runner.back&&!house.stores&&!house.aid)
  step(54)
  assert.ok(!house.runner&&!house.aid)
  assert.equal(house.stores,1)
})

test('Ground relief cannot cross a severed bridge. An Ember courier can fly over to the actual patient',()=>{
  const {j,h,house,bells,step}=start()
  j.walking.breaches.push({y:house.bridge,at:120,until:900})
  const old=h.hp
  bells.horn()
  assert.equal(house.stores,1)
  assert.ok(!house.runner)
  j.heart.coronation={kind:'fireDrake',town:j.seat,at:120}
  bells.horn()
  step(110)
  assert.equal(house.aid?.kind,'ember')
  assert.ok(h.hp>old&&j.walking.breaches.length)
})

test('Cutting the bridge while the runner is still on the far side brings the unopened pack home',()=>{
  const {j,h,house,step,horn}=start()
  const before=h.hp
  horn()
  step(12)
  assert.ok(house.runner&&!house.runner.back&&!house.stores)
  j.walking.breaches.push({y:house.bridge,at:138,until:900})
  step(60)
  assert.ok(!house.runner&&!house.aid)
  assert.equal(house.stores,1)
  assert.equal(h.hp,before)
})

test('Wolf reaches the same wound first. Orchard restores full health in a wider circle',()=>{
  const relief=(kind:'wolfRider'|'healer')=>{
    const {j,h,bells,house,step}=start()
    j.heart.coronation={kind,town:j.seat,at:120}
    bells.horn()
    step(120)
    assert.ok(house.aid)
    return {aid:house.aid,hp:h.hp}
  }
  const wolf=relief('wolfRider'),orchard=relief('healer')
  assert.ok(wolf.aid.at<orchard.aid.at)
  assert.ok(orchard.aid.radius>wolf.aid.radius)
  assert.ok(wolf.hp<HERO_HP)
  assert.equal(orchard.hp,HERO_HP)
})

test('Settled families who escaped an ambush can answer a critical wound without the horn',()=>{
  const {b,h,house,bells,step}=start()
  h.hp=HERO_HP*.25
  b.teams[0].horn=0
  step(12)
  assert.equal(house.stores,1)
  bells.settle(house.bridge,4,true)
  step(120)
  assert.ok(house.aid?.fromFamilies&&!house.aid.watch&&h.hp>HERO_HP/2)
})

test('A returning ruler has a new life. A runner cannot spend a pack on the old one',()=>{
  const {h,house,step,horn}=start()
  horn()
  step(18)
  h.life++
  step(90)
  assert.ok(!house.runner&&!house.aid&&!house.rescues)
  assert.equal(house.stores,1)
})

test('A captured market silences the bell and a distant post gives no directions through the fog',()=>{
  const {g,j,h,bells,house,step}=start()
  j.wealth.princes.markets.push({x:house.x,y:house.bridge,rank:2,owner:1,voyages:2,quarters:[],built:g.tick,tribute:0})
  step(6)
  bells.horn()
  assert.ok(house.hostile&&!house.runner&&house.stores===1)
  assert.equal(bellHint(unpackSolo(pack(g))),undefined)
  h.x+=1800
  j.wealth.princes.markets[0].owner=0
  step(6)
  bells.horn()
  assert.equal(bellHint(unpackSolo(pack(g))),undefined)
  assert.ok(!house.runner)
})
