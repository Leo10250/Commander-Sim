import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {trunk} from '../src/game/kingsRoad'
import {isWater} from '../src/game/map'
import {MID} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {stock,type WealthTrial} from '../src/game/wealth'
import {pack,unpackSolo} from '../src/game/wire'

function field(mode?:WealthTrial){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,n=j.nations
  if(mode)deployTrial(g,mode)
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  return {g,b,j,h:g.heroes[0],n,f,v:n.view,r:trunk()!,step}
}

test('Teaching keeps Winterglass, spends one crystal and launches a single shipment in an ordinary world',()=>{
  const {h,j,n,f,v,r}=field(),a=f.towns[r.to],q=v.stores[a.id]
  h.x=a.x;h.y=a.y
  n.act()
  assert.equal(q.teacher,undefined)
  j.treasures.award('glacier',h)
  n.act();n.act()
  assert.equal(q.teacher,0)
  assert.equal(stock(q,'glass'),0)
  assert.equal(j.hoard.worn.weapon,'glacier')
  assert.equal(f.wagons.filter(w=>w.cargo==='quiver').length,1)
  assert.equal(f.wagons.find(w=>w.blue)?.to,r.from)
  n.decree('wonder',r.to)
  assert.equal(v.crown.gate,undefined)
})

test('The ice road takes the quiver, ferries real population across the ice and melts',()=>{
  const {n,f,v,r,step,g,j}=field('ice')
  const p={x:MID.x,y:j.road.log!},pop=f.towns[r.from].population
  assert.ok(isWater(p,false))
  n.act();n.act()
  assert.ok(!isWater(p,false))
  assert.ok(!f.wagons.some(w=>w.blue))
  const w=f.wagons.find(w=>w.ford===p.y)!
  assert.ok(w.load>0)
  assert.equal(f.towns[r.from].population,pop-w.load)
  const before=w.x
  step(134)
  assert.ok((before-MID.x)*(w.x-MID.x)<0&&Math.abs(w.y-p.y)<12)
  assert.equal(unpackSolo(pack(g)).basin!.journey!.wealth!.frost.ice!.saved,w.load)
  g.tick=v.frost.ice!.until
  n.frost.advance()
  assert.ok(isWater(p,false))
})

test('A driver waits for stolen arrows. Catch the thief and the convoy resumes with that load',()=>{
  const {b,f,v,step}=field('arrow'),w=f.wagons.find(w=>w.blue)!
  step(336)
  assert.ok(w.stopped&&v.frost.convoy?.stolen)
  const thief=b.creatures.find(m=>m.id===b.journey!.road.watch?.thief)!
  b.wild.damage(thief,thief.hp+10,0,true,true)
  step(18)
  assert.ok(!w.stopped&&w.load&&!v.frost.convoy?.stolen)
  assert.equal(v.frost.stores.length,0)
})

test('The same quiver arms the bandits after a successful robbery',()=>{
  const {n,f,b,g,v,step,h}=field('arrow')
  step(930)
  const q=v.frost.stores[0]
  assert.ok(q?.thief)
  assert.ok(!f.wagons.some(w=>w.blue&&w.load))
  const m=b.creatures.find(m=>m.id===q.thief)??f.towns[q.town]
  h.x=m.x-12;h.y=m.y
  g.tick=936
  n.frost.advance()
  assert.ok(v.frost.salvo?.enemy)
  assert.equal(v.frost.stores.length,0)
})

test('A thief fleeing a captured camp takes the stolen quiver to another garrison exactly once',()=>{
  const {b,f,j,g,v,step}=field('arrow')
  const w=f.wagons.find(w=>w.blue)!,watch=j.road.watch!,home=f.towns[watch.from]
  for(let i=0;i<320&&!watch.thief;i++)g.advance()
  const thief=b.creatures.find(m=>m.id===watch.thief)!
  assert.ok(thief?.hp&&w.stopped&&!w.load)
  for(const m of b.wild.militia(home.wild))b.wild.clash(m,m.hp)
  b.wilderness[home.wild].owner=home.owner=0
  const renown=b.teams[0].renown
  step(12)
  assert.equal(watch.thief,thief.id)
  assert.equal(w.load,0)
  assert.equal(b.teams[0].renown,renown)
  assert.equal(v.frost.stores.length,0)
  for(let i=0;i<1200&&watch.thief;i++)g.advance()
  const [cache]=v.frost.stores
  assert.equal(v.frost.stores.length,1)
  assert.equal(cache.thief,thief.id)
  assert.notEqual(cache.town,home.id)
  assert.ok(b.wild.militia(f.towns[cache.town].wild).includes(thief))
  assert.ok(!w.stopped&&!w.load)
  assert.equal(watch.thief,undefined)
})

test('One delivered salvo stops the siege and leaves no spare ammunition',()=>{
  const {v,step}=field('bastion')
  step(300)
  assert.equal(v.frost.salvo?.enemy,false)
  assert.ok(v.frost.salvo!.targets.length>=4)
  assert.equal(v.frost.stores.length,0)
})

test('An embargo turns a real wagon around and an imported part pays for one specialist',()=>{
  const {n,f,v,r}=field('empire')
  const w=f.wagons.find(w=>w.from===r.from&&w.to===r.to)!,z=v.stores[w.from]
  n.decree('embargo',w.to)
  assert.equal(n.take(w.from,w.to),undefined)
  assert.equal(n.arrive(w,f.towns[w.to],true),false)
  assert.equal(w.to,r.from)
  assert.equal(n.arrive(w,f.towns[w.to],true),true)
  assert.equal(w.load,0)
  assert.equal(stock(z,'steel'),5)
  assert.equal(n.outfit(r.from,'ironwing'),false)
  n.deliver(r.from,'scrap',r.to)
  assert.ok(n.outfit(r.from,'ironwing'))
  assert.equal(stock(z,'scrap'),0)
})

test('The Sun Gate waits for the final import, reserves it and fires on invaders',()=>{
  const {v,j,n,step}=field('empire'),q=v.stores[j.seat]
  delete q.stock.timber
  n.decree('wonder',j.seat)
  n.decree('charter',j.seat)
  n.decree('guard',j.seat)
  step(18)
  assert.equal(v.crown.gate!.lit,undefined)
  assert.equal(v.crown.patrol?.town,j.seat)
  n.deliver(j.seat,'timber',1)
  assert.ok(!n.canOutfit(j.seat,'warden'))
  step(103)
  assert.equal(stock(q,'timber'),0)
  assert.ok(v.crown.gate!.fire?.targets.length)
  assert.ok(v.crown.coins>=9)
})
