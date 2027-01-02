import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { skyId, type SkyCue } from '../src/game/dragonFlight'
import { dist2 } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'

function field(kind:'roost'|'caldera') {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],j=b.journey!,index=wildPlaces().findIndex(p=>p.kind===kind)
  const site=wildPlaces()[index],seen=new Set<SkyCue>()
  h.x=site.x-225
  h.y=site.y
  function step(ticks:number) {
    for(let n=0;n<ticks;n++){
      g.advance()
      for(const c of j.sky.cues)seen.add(c)
    }
    return [...seen]
  }
  return {b,h,j,site,index,step}
}

test('A pair crosses its fire lanes. A heavy strike grounds a drake and leaves it exposed.',()=>{
  const {b,j,step}=field('roost')
  const [a,c]=step(62).filter(q=>q.kind==='strafe')
  assert.ok(a && c && a.source!==c.source)
  assert.ok(c.at>a.at+a.wind)
  const d=b.creatures.find(m=>skyId(m)===c.source)!
  b.wild.damage(d,40,0,true,true)
  assert.ok(j.sky.cues.some(q=>q.source===c.source && q.kind==='stagger'))
  assert.ok(!j.sky.cues.includes(c))
  const at={x:d.x,y:d.y},hp=d.hp
  step(64)
  assert.ok(dist2(at,d)<1)
  b.wild.damage(d,40,0,false,true)
  assert.ok(hp-d.hp>40)
})

test('The matriarch lands, rains five stars and then sweeps her breath across the ground',()=>{
  const {b,step}=field('caldera')
  const slam=step(90).find(c=>c.kind==='slam')!
  assert.ok(slam)
  assert.equal(b.zones.filter(z=>z.kind==='spell').length,5)
  assert.ok(step(150).some(c=>c.source===slam.source && c.kind==='sweep'))
})

test('Clearing a roost brings two fire drakes that strafe and physically lift their prey',()=>{
  const {b,h,site,index,step}=field('roost')
  h.x=site.x
  for(const m of b.wild.muster(index))b.wild.damage(m,5000,0,true,true)
  step(230)
  const wings=b.units(0).filter(u=>u.hp && u.kind==='fireDrake')
  assert.equal(wings.length,2)
  const prey=b.wild.roamer('raider',{x:h.x+130,y:h.y},670)
  const cues=step(200).filter(c=>wings.some(w=>skyId(w)===c.source))
  const first=cues.find(c=>c.kind==='strafe')!
  const catchCue=cues.find(c=>c.kind==='snatch' && c.victim===skyId(prey))!
  assert.ok(first && catchCue && first.source!==catchCue.source)
  assert.ok(cues.some(c=>c.kind==='slam' && c.source===catchCue.source && c.at>catchCue.at))
  assert.ok(dist2(prey,catchCue)>100**2 && prey.hp<prey.max)
})
