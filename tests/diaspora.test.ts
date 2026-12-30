import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { sendFieldOrder } from '../src/game/fieldCommand'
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

test('The engineer can be diverted. Left alone, the real riders leave the garrison under one captain',()=>{
  const first=field('witness')
  first.w.act(true)
  assert.ok(first.v.wagons.some(a=>a.craft==='machine'&&a.guided))
  first.step(746)
  assert.ok(!first.v.houses.some(q=>q.expedition))
  const {w,v,step,towns,b,h}=field('witness')
  const q=v.houses.find(q=>q.unit==='skyaxe')!,t=towns[q.town]
  const rider=w.garrison(t)[0]
  assert.ok(!q.expedition&&rider)
  step(292)
  assert.equal(q.unit,'ironwing')
  assert.ok(!q.established)
  step(460)
  const raid=w.house(t.id)!.expedition!
  assert.ok(raid&&h.hp>0)
  assert.equal(b.frontier!.horde!.destination(rider),raid.to)
  const party=v.members.filter(k=>k.town===q.town&&k.march===raid.to)
  assert.deepEqual(party.map(k=>k.kind).sort(),['ironwing','skyaxe'])
  assert.ok(party.some(k=>k.officer===raid.name)&&!w.garrison(t).includes(rider))
  // Losing the stockade cuts reinforcements, without erasing the army on the road.
  b.wilderness[t.wild].owner=0
  step(28)
  assert.ok(w.body(party[0])===rider&&rider.hp)
  const wing=w.body(party.find(k=>k.kind==='ironwing')!)!
  assert.ok('id'in wing)
  b.wild.damage(wing,9999,0,true,true)
  step(4)
  assert.ok(b.journey!.harvest.wrecks.some(a=>a.design==='wyrm'&&dist2(a,wing)<10**2))
})

test('A veteran officer rallies a wounded detachment and brings its lost craft to a new square',()=>{
  const {w,b,step,towns,j}=field('wolves')
  const [leader,other]=b.units(0),k=w.member(leader)!,home=towns[k.town],dest=towns.find(t=>t.site===0)!
  for(let n=0;n<3;n++)w.lesson(k,leader)
  const flag=sendFieldOrder(b,0,[leader.slot,other.slot],{x:dest.x,y:dest.y,mission:'guard',site:dest.site,post:-1})
  other.hp=13
  step(14)
  assert.ok(k.officer&&k.rally&&w.member(other)!.shield)
  b.land.occupy(home.site,1)
  b.land.occupy(dest.site,0)
  Object.assign(leader,{x:dest.x,y:dest.y})
  Object.assign(other,{x:dest.x,y:dest.y+22})
  step(24)
  assert.ok(home.owner===1&&j.legion.view?.name===k.officer)
  assert.equal(leader.group,flag)
  assert.ok(w.member(leader)===k&&w.house(dest.id)?.legacy===k.officer)
  assert.ok(w.house(dest.id)?.crafts.includes('wolf'))
})

test('The seventh and eighth discoveries still reach the journal',()=>{
  const {j,v,step}=field()
  j.discoveries.push('blades','dragon','drum','walking','unliving','harvest')
  j.forgotten.discovered=true
  step(8)
  assert.ok(j.discoveries.includes('gods'))
  v.discovered=true
  step(8)
  assert.ok(j.discoveries.includes('army'))
})

test('A free forge produces an actual Warden before conquest. Only a challenge makes it hostile',()=>{
  const {b,w,v,j,h,towns,step}=field()
  // In this world refugees teach the western forge wolf craft at tick
  // 420, before its first stone guard leaves the workshop.
  const t=towns.find(t=>t.site===5)!
  w.receive(t,'stone')
  step(452)
  const k=v.members.find(k=>k.town===t.id&&k.resident)!
  assert.equal(k.kind,'warden')
  const guard=k.resident!
  assert.ok(guard&&!b.creatures.includes(guard)&&!w.guarded(t))
  assert.ok(j.stand.defenders(t.id).includes(guard))
  j.unliving.spawn('ghoul',{x:guard.x+85,y:guard.y},0)
  step(45)
  assert.ok(k.honors>0)
  guard.hp=81
  j.stand.raise(t,false,h,true)
  assert.equal(w.body(k)?.hp,81)
  assert.ok(w.guarded(t)&&!w.residents(t.id).length)
})

test('An ordinary world forms its own mixed expedition while the player stays at spawn',()=>{
  const {j,w,v,b,step}=field()
  const q=v.houses.find(q=>q.unit==='skyaxe')!
  const rider=w.garrison(b.frontier!.towns[q.town])[0]
  step(1980)
  const march=q.expedition!
  assert.ok(march&&q.crafts.includes('machine'))
  assert.equal(b.frontier!.horde!.destination(rider),march.to)
  assert.ok(v.members.some(k=>k.kind==='ironwing'&&k.march===march.to))
  assert.equal(j.followers,0)
  assert.ok(!q.known)
})
