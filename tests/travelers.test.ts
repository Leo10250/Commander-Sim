import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {pack,unpackSolo} from '../src/game/wire'
import {deployTrial} from '../src/game/warTrial'

function field(mode?:'exileRoad'|'order'|'freeport'|'secondCrown',seed=351){
  const g=new Battle(40,1,{seed,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,f=b.frontier!,v=j.wanderers,h=g.heroes[0]
  if(mode)j.travelers.trial(mode)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const [yara,garrick]=v.parties
  return {g,b,j,f,v,h,yara,garrick,step}
}

test('The Free March grows in a normal adventure while the hero stays behind',()=>{
  const {g,j,f,v,yara,step}=field()
  const w=f.wagons.find(a=>a.kind==='refugees'&&a.to===yara.home)!
  assert.ok(w?.load)
  assert.equal(v.marches.length,0)
  step(490)
  assert.ok(!f.wagons.includes(w))
  const march=v.marches.find(m=>m.founder==='Yara')!
  assert.equal(march?.families,w.load)
  assert.equal(march.town,w.to)
  assert.ok(f.towns[march.town].sanctuary)
  assert.ok(j.heart.wolves.lodges.some(l=>l.town===march.town))
  assert.equal(unpackSolo(pack(g)).basin!.journey!.wanderers!.marches[0].founder,'Yara')
})

test('An intercepted caravan cannot establish a lodge from afar',()=>{
  const {j,f,yara,step}=field('exileRoad')
  const w=f.wagons.find(a=>a.kind==='refugees'&&a.to===yara.home)!
  step(38)
  f.wagons.splice(f.wagons.indexOf(w),1)
  step(330)
  assert.equal(yara.saved,0)
  assert.ok(!j.heart.homes.some(h=>h.mentor==='Yara'))
})

test('The pact transfers one escort only and the independent captain goes on to build',()=>{
  const {j,yara,step,b}=field('exileRoad')
  const n=yara.escort.length
  assert.ok(j.travelers.use())
  assert.equal(yara.escort.length,n-1)
  assert.equal(b.units(0).find(u=>u.hp)?.kind,'wolfRider')
  assert.equal(j.travelers.use(),false)
  step(315)
  assert.ok(yara.raised)
  assert.ok(j.history.heard.some(entry=>entry.en.includes('Yara')))
})

test('The Last Shield physically reaches a wounded hero before saving them and raising a hall',()=>{
  const {v,h,garrick,j,step}=field('order')
  const hurt=h.hp
  step(34)
  assert.equal(h.hp,hurt)
  assert.equal(garrick.duty,'help')
  step(108)
  assert.ok(h.hp>hurt)
  assert.ok(j.travelers.use())
  assert.ok(garrick.gift)
  step(390)
  assert.ok(garrick.kills>0)
  assert.ok(v.marches.some(m=>m.founder===garrick.name))
  assert.ok(j.heart.homes.some(a=>a.mentor===garrick.name&&a.kind==='armored'))
})

test('The Bandit Crown needs two thefts, then gives a paying merchant a guard and falls with its garrison',()=>{
  const {b,j,v,f,step}=field('freeport')
  const p=v.ports[0],home=f.towns[p.town],w=j.wealth.princes.merchants
  step(240)
  assert.ok(w[0].thief)
  assert.equal(p.thefts,1)
  assert.equal(p.raised,undefined)
  step(360)
  assert.equal(p.thefts,2)
  assert.ok(j.travelers.protects(p.town))
  assert.equal(j.wealth.stores[p.town].stock.timber,undefined)
  assert.equal(p.tolls,1)
  assert.ok(w[1].guards.length)
  for(const m of b.wild.militia(home.wild))b.wild.clash(m,m.hp)
  step(36)
  assert.ok(p.fallen)
  assert.ok(!j.travelers.protects(p.town))
})

test('A second crown requires the banner to arrive and falls when its home changes hands',()=>{
  const {j,b,f,v,step}=field('secondCrown')
  const c=v.crown!,start=c.standard!.x
  step(120)
  assert.notEqual(c.standard?.x,start)
  assert.equal(c.raised,undefined)
  step(260)
  assert.ok(c.raised)
  assert.ok(j.travelers.protects(c.other))
  assert.equal(j.founded,false)
  const home=f.towns[c.home]
  assert.equal(home.owner,-1)
  b.land.occupy(home.site,0)
  step(22)
  assert.ok(c.fallen)
  assert.ok(!j.travelers.protects(c.other))
})

test('From the lodge, the player can witness both the coronation and the succession',()=>{
  const {g,j,v,step}=field(undefined,903)
  deployTrial(g,'succession')
  step(1860)
  assert.ok(v.crown?.raised)
  assert.equal(v.crown.fallen,undefined)
  const reports=j.history.heard.map(a=>a.en)
  assert.ok(reports.some(line=>line.includes('crowned Yara')))
  assert.ok(reports.some(line=>line.includes('Roan')&&line.includes('Dune')&&line.includes('Yara')))
})

test('Yara keeps the crown when the wolf master flees and the apprentice inherits the lodge',()=>{
  const {j,v,f,step}=field(undefined,903)
  step(1600)
  const crown=v.crown!
  assert.ok(crown.raised)
  const march=v.marches.find(m=>m.founder==='Yara')!
  const lodge=j.heart.homes.find(h=>h.town===march.town&&h.mentor==='Yara')!
  const {name,student}=lodge
  assert.ok(student)
  step(90)
  assert.ok(j.heart.travelers.some(t=>t.name===name&&t.from===march.town))
  assert.equal(lodge.name,student)
  assert.equal(march.master,student)
  assert.ok(march.inherited)
  assert.equal(march.ruined,false)
  assert.equal(crown.fallen,undefined)
  assert.ok(j.travelers.protects(crown.other))

  // Losing the founding lodge still matters, even if another takes its place.
  j.heart.homes.splice(j.heart.homes.indexOf(lodge),1)
  j.civilization.build(f.towns[march.town],'wolfRider').mentor='Yara'
  step(42)
  assert.ok(march.ruined&&crown.fallen)
  assert.ok(!j.travelers.protects(crown.other))
})
