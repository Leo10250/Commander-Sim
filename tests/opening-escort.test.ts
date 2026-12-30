import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { placeWagon, roadLength } from '../src/game/kingsRoad'
import { RANKS } from '../src/game/skillRules'

function offer() {
  const g = new Battle(40, 1, {
    seed:351, growth:true, adventure:true, opening:true, plans:[defaultPlan(), defaultPlan()],
  }, true)
  const b=g.basin!, h=g.heroes[0], j=b.journey!, f=b.frontier!, p=j.nations.princes
  const w=p.view.merchants.find(m => m.hiring)!
  Object.assign(f.view.rescue!, { phase:'company', joined:g.tick })
  const follow = () => {
    h.x=w.x
    h.y=w.y
    g.tick+=2
    p.advance()
  }
  follow()
  const arrive = () => {
    placeWagon(w, roadLength(w.from,w.to)! - 1)
    follow()
  }
  return { b,h,j,p,w,follow,arrive, town:f.towns[w.to], team:b.teams[0] }
}

test('Miko signs only the nearby offer with the chosen destination and cargo', () => {
  const { h,j,p,w,town,follow }=offer()
  assert.equal(w.good,'fruit')
  assert.deepEqual(w.quote,{price:6, gift:'moth'})
  town.danger=true
  follow()
  assert.equal(w.quote?.price,3)
  assert.equal(p.sign(-1,town.id,w.good),false)
  assert.equal(p.sign(w.id,w.from,w.good),false)
  assert.equal(p.sign(w.id,town.id,'steel'),false)
  h.x=w.x+200
  assert.equal(p.sign(w.id,town.id,w.good),false)
  assert.equal(w.contract,undefined)
  assert.equal(j.reports.length,0)
  h.x=w.x
  assert.ok(p.sign(w.id,town.id,w.good))
  assert.equal(p.sign(w.id,town.id,w.good),false)
  assert.deepEqual(j.reports.map(e => e.kind),['contract'])
})

for (const closed of [false,true]) test(`Miko pays for protection at a ${closed?'closed':'trading'} gate and credits the promotion once`, () => {
  const { b,h,j,p,w,town,team,follow,arrive }=offer()
  b.earn(h,RANKS[0]-1)
  const { renown,points }=team
  assert.ok(p.sign(w.id,town.id,w.good))
  // Run the protection checks on the road, then skip to the last step at the gate.
  for (let i=0; i<51; i++) follow()
  assert.equal(w.quote,undefined)
  town.danger=closed
  j.nations.view.stores[town.id].stock.fruit=1 // Demand has changed since the quote.
  arrive()
  const pay=closed ? 3 : 5
  assert.equal(w.contract,undefined)
  assert.equal(w.sales,closed ? 0 : 1)
  assert.equal(w.good,closed ? 'fruit' : undefined)
  assert.equal(w.purse+w.guards.length*3,closed ? 0 : pay)
  assert.equal(team.renown-renown,pay)
  assert.equal(team.points-points,pay)
  assert.equal(team.mastery,1)
  const promotions=j.reports.filter(e => e.kind==='promotion')
  assert.deepEqual(promotions.map(e => [e.source,e.gain]),[['escort',pay]])
  const receipts=j.reports.filter(e => e.kind==='escort')
  assert.equal(receipts[0].banked,true)
  assert.deepEqual(receipts.map(e => [e.name,e.town,e.closed,e.price,e.renown,e.gift,e.equipped]),
    [['Miko',town.id,closed,pay,pay,'moth',true]])
  assert.equal(j.hoard.worn.familiar,'moth')
  assert.ok(!j.reports.some(e => e.kind==='gear'))
})

test('Joining only at the gate cannot collect the escort fee or gift', () => {
  const { j,p,w,town,team,arrive }=offer()
  assert.ok(p.sign(w.id,town.id,w.good))
  arrive()
  assert.equal(w.sales,1)
  assert.equal(w.contract,undefined)
  assert.equal(team.renown,0)
  assert.equal(j.reports.find(e => e.kind==='failed')?.reason,'distance')
  assert.ok(!j.hoard.found.includes('moth'))
})

test('A player who kept pace but fell in the last fight gets the actual failure reason', () => {
  const { h,j,p,w,town,follow,arrive }=offer()
  assert.ok(p.sign(w.id,town.id,w.good))
  for(let i=0;i<51;i++)follow()
  h.hp=0
  arrive()
  assert.equal(j.reports.find(e=>e.kind==='failed')?.reason,'fallen')
})
