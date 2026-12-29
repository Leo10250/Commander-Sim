import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { Button, dist2, neutral } from '../src/game/model'
import { deployTrial, type ArmyTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

function field(id?:ArmyTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const h=g.heroes[0],b=g.basin!,j=b.journey!,w=j.guilds,v=w.view,towns=b.frontier!.towns
  if(id)deployTrial(g,id)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const horn=()=>g.input(0,{...neutral(),press:Button.horn})
  return {g,b,j,h,v,w,towns,step,horn}
}

test('Independent masters travel before discovery. An earned relic sends one new teacher',()=>{
  const {v,j,step}=field()
  const pilots=v.wagons.find(a=>a.craft==='alien')!
  assert.ok(v.houses.some(q=>q.unit==='skyaxe'&&!q.known))
  step(160)
  assert.ok(!j.discoveries.includes('army'))
  assert.ok(v.houses.some(q=>q.town===pilots.to&&q.routes?.some(r=>r.wagon===pilots.id)))
  j.forgotten.shrines.find(s=>s.kind==='storm')!.earned=160
  step(36)
  assert.equal(v.wagons.filter(a=>a.craft==='storm').length,1)
})

test('A rescue can change destination. A ruined cart never teaches a town',()=>{
  const {v,w,j,h,towns,step}=field('road')
  const cart=v.wagons.find(a=>a.known)!
  w.act(false)
  assert.equal(cart.hp,130)
  w.act(true)
  assert.ok(cart.guided)
  const t=towns.find(t=>t.site===0)!
  Object.assign(h,{x:t.x,y:t.y})
  w.act(true)
  assert.equal(cart.to,t.id)
  assert.ok(!cart.guided)
  assert.ok(!w.house(t.id))
  Object.assign(cart,{x:t.x+32,y:t.y})
  step(26)
  assert.ok(w.house(t.id)?.routes?.some(r=>r.wagon===cart.id))
  assert.ok(!v.wagons.includes(cart))
  const lost=w.send({x:h.x-228,y:h.y},'stone',t.id)!
  lost.hp=1
  j.unliving.spawn('ghoul',lost,0)
  step(8)
  assert.ok(!v.wagons.includes(lost))
  assert.ok(!w.house(t.id)?.crafts.includes('stone'))
})

test('The storm caravan changes the workshop while both Ironwolves keep their lives and skills',()=>{
  const {v,w,b,step}=field('wolves')
  const old=v.members.filter(k=>k.kind==='ironwolf')
  assert.equal(old.length,2)
  const q=w.house(old[0].town)!
  w.act(false)
  step(190)
  assert.equal(q.unit,'thunder')
  assert.ok(!q.established&&q.taught?.includes('ironwolf'))
  step(390)
  assert.ok(q.established&&v.members.some(k=>k.side===0&&k.kind==='thunder'))
  for(const k of old){
    const u=b.units(0)[k.soldier!]
    assert.ok(u.hp&&u.serial===k.serial&&w.member(u)===k&&k.kind==='ironwolf')
  }
})

test('The last rider holds the square. Conquest passes its workshop to a fresh recruit',()=>{
  const {g,v,w,b,h,towns,step}=field('skyaxe')
  const q=v.houses.find(q=>q.unit==='skyaxe')!,t=towns[q.town]
  Object.assign(h,{x:t.x,y:t.y})
  step(55)
  const rider=b.creatures.find(m=>m.hybrid==='skyaxe')!
  assert.ok(v.salvos.some(s=>s.kind==='skyaxe'&&s.action==='spell'&&!s.ally))
  assert.equal(unpackSolo(pack(g)).basin!.creatures.find(m=>m.id===rider.id)?.hybrid,'skyaxe')
  const clear=()=>{
    for(const m of b.creatures)if(!m.hybrid&&m.hp&&dist2(m,t)<465**2)b.wild.damage(m,9999,0,false,true)
  }
  clear()
  step(60)
  assert.ok(w.guarded(t)&&!b.wilderness[t.wild].guards&&!b.wilderness[t.wild].progress)
  b.wild.damage(rider,9999,0,false,true)
  for(let i=0;i<13;i++){clear();step(32)}
  assert.ok(t.owner===0&&q.owner===0&&!w.guarded(t))
  assert.ok(v.members.some(k=>k.town===t.id&&k.side===0&&k.kind==='skyaxe'))
})

test('Rowan returns once from the actual grave and is remembered by the standard',()=>{
  const {j,v,step}=field('heirs')
  assert.ok(j.afterlife.graves.some(q=>q.name==='Rowan'))
  step(100)
  assert.equal(j.afterlife.allies.filter(m=>m.undead.memory?.name==='Rowan').length,1)
  assert.ok(!j.afterlife.graves.some(q=>q.name==='Rowan'))
  assert.ok(v.members.some(k=>k.kind==='mercy'&&k.revived))
  assert.ok(j.legion.view?.story.some(q=>q.kind==='returned'&&q.name==='Rowan'))
})

test('Ember receives steel and fires the mounted railgun from her own position',()=>{
  const {v,j,step,horn}=field('forgewing')
  step(24)
  assert.ok(v.armored&&v.houses.some(q=>q.unit==='ironwing'))
  const dragon={...j.dragon.ally!}
  horn()
  step(3)
  const beam=v.salvos.find(q=>q.kind==='ironwing'&&q.action==='link'&&!q.pair)
  assert.ok(beam&&dist2(beam,dragon)<30**2)
  assert.equal(v.links,2)
  assert.equal(v.united,undefined)
})

test('Nearby specialists assist each other between horn calls. Twelve answer as one against the forge',()=>{
  const {v,b,g,horn,step}=field('convergence')
  const count=()=>b.creatures.filter(m=>m.hp&&m.undead).length
  step(38)
  const before=count()
  horn()
  step(4)
  const strike=v.salvos.find(q=>q.action==='chorus')!
  assert.ok(strike&&strike.wind>0&&v.links===12)
  assert.equal(v.members.filter(k=>k.side===0&&k.shield!>g.tick).length,12)
  step(35)
  assert.ok(v.salvos.some(q=>q.kind==='thunder'&&q.pair==='ironwolf'))
  assert.ok(v.salvos.some(q=>q.kind==='ironwing'&&q.pair==='skyaxe'))
  step(44)
  assert.ok(g.tick>strike.at+strike.wind&&count()<before)
})
