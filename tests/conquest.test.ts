import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { CAMPS, CAMP_HP, dist2, type Vec } from '../src/game/model'
import { FieldIntel, visibility } from '../src/game/vision'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { TrailTracker } from '../src/view/trails'

function setup(trial:'fronts'|'breach'='fronts'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,war=j.conquest!,ash=b.frontier!.towns[1],team=b.teams[0]
  const intel=new FieldIntel(),tracker=new TrailTracker()
  const snap=()=>{
    const f=unpackSolo(pack(g))
    intel.project(f,0)
    tracker.update(f)
    return f
  }
  const move=(p:Vec)=>Object.assign(g.heroes[0],{x:p.x,y:p.y})
  const advance=(steps:number)=>{for(let i=0;i<steps;i++)g.advance()}
  const half=b.units(0).filter(u=>u.hp&&!u.guard&&!u.group&&!u.duty&&!u.recovering).filter((_,i)=>i%2===0).map(u=>u.slot)
  return {b,g,j,team,war,ash,snap,tracker,move,advance,half}
}

test('Two fronts · a real squad holds the trade road while the hero stays in Redwake',()=>{
  const {b,j,team,war,ash,advance,half,snap,tracker}=setup()
  const frame=snap()
  assert.equal(war.fronts[0].route,0)
  assert.equal(war.fronts[0].foe,'orc')
  const front=tracker.pages(frame).find(p=>p.kind==='front')!
  tracker.select(front)
  snap()
  assert.equal(tracker.tracked?.target,'defend/1/orc')
  assert.equal(sendFieldOrder(b,0,half,{x:ash.x,y:ash.y,site:ash.site,post:-1,mission:'guard'}),1)
  advance(30*60)
  assert.equal(ash.owner,0)
  assert.ok(team.squads[0]?.left)
  assert.ok(j.reports.some(e=>e.kind==='front'&&e.state==='held'&&e.town===ash.id&&e.squad===1))
  snap()
  assert.equal(tracker.tracked?.target,'conquest')
})

test('Ignoring the same march loses the actual square and trade. A new flag resolves the recovery trail',()=>{
  const {b,j,ash,war,snap,tracker,advance}=setup()
  snap()
  advance(31*60)
  assert.equal(ash.orcs,true)
  assert.equal(b.sites[ash.site].owner,-1)
  assert.ok(j.reports.some(e=>e.kind==='territory'&&e.home&&e.route===0&&e.flag==='orc'))
  const lost=snap()
  assert.equal(lost.basin!.sites[ash.site].owner,-1)
  assert.ok(lost.basin!.frontier!.towns[ash.id].orcs)
  assert.ok(tracker.pages(lost).some(p=>p.target==='reclaim/1'))
  for(const m of b.creatures)if(m.hp&&b.frontier!.horde?.destination(m)===ash.id)b.wild.damage(m,3000,0,true,true)
  b.land.occupy(ash.site,0)
  advance(18)
  assert.equal(ash.owner,0)
  assert.equal(war.lost.length,0)
  assert.ok(!tracker.pages(snap()).some(p=>p.target==='reclaim/1'))
})

test('Scouting updates a real detachment as terrain opens. Sight is required for a camp marker and current shield status',()=>{
  const {b,j,war,snap,tracker,advance,half,team,move}=setup()
  assert.equal(visibility(snap(),0,CAMPS[1]),0)
  assert.ok(tracker.tracked?.place&&dist2(tracker.tracked.place,CAMPS[1])>300**2)
  const first={...war.search!,site:-1,post:-1,mission:'guard' as const,searching:true as const}
  assert.equal(sendFieldOrder(b,0,half,first),1)
  move(first)
  advance(25)
  const q=team.squads[0]!
  assert.ok(q.searching&&dist2(q,first)>100**2)
  assert.equal(sendFieldOrder(b,0,half,first),'blocked')
  move(CAMPS[1])
  advance(25)
  const live=snap()
  assert.equal(visibility(live,0,CAMPS[1]),2)
  assert.equal(q.searching,undefined)
  assert.equal(q.mission,'guard')
  assert.ok(j.reports.some(e=>e.kind==='siege'&&e.state==='sighted'))
  assert.deepEqual(tracker.tracked?.place,CAMPS[1])
  assert.match(tracker.tracked!.title,/shield/)
  move(CAMPS[0])
  advance(30)
  const fog=snap()
  assert.equal(visibility(fog,0,CAMPS[1]),1)
  assert.match(tracker.tracked!.hint,/Last sighting/)
  assert.ok(!tracker.tracked!.hint.includes(String(CAMP_HP)))
})

test('The commander alone cannot breach a defended camp. A ground soldier opens the ring and either camp can fall',()=>{
  for(const side of [1,0] as const){
    const {g,b}=setup('breach')
    const enemy=side?0:1
    const unit=b.units(enemy).find(u=>u.hp&&u.kind==='shield')??b.units(enemy).find(u=>u.hp)!
    const camp=CAMPS[side]
    Object.assign(g.heroes[enemy],camp)
    g.army.updateCamps(g)
    assert.equal(g.exposed[side],false)
    g.campHit(side,20000,g.heroes[enemy])
    assert.equal(g.camps[side],CAMP_HP)
    Object.assign(unit,camp)
    g.army.updateCamps(g)
    assert.equal(g.exposed[side],true)
    g.campHit(side,20000,unit)
    g.advance()
    if(side===0)assert.equal(g.outcome,enemy)
    else {
      assert.equal(g.outcome,null)
      assert.equal(b.journey!.peaceAt,g.tick)
      const victory=g.tick
      for(let n=0;n<180;n++)g.advance()
      assert.equal(g.tick,victory+180)
      assert.equal(b.journey!.reports.filter(e=>e.kind==='victory').length,1)
      assert.equal(b.journey!.conquest!.invasion,undefined)
      assert.ok(!b.units(1).some(u=>u.hp))
    }
  }
})
