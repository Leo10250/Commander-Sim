import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce } from '../src/game/fieldRoles'
import { dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'

// Both checkpoints send the rival to a guarded forge. On 352 its bastion
// stands alone. On 351 a ring of walls and gates also protects the flag.
const walledForge=351, openForge=352
function campaign(seed=walledForge){
  const g=new Battle(40,1,{seed,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'invasion')
  const b=g.basin!, j=b.journey!, war=j.conquest!, army=j.banners!, rival=b.teams[1]
  const scene=()=>unpackSolo(pack(g))
  const target=b.frontier!.towns[war.invasion!.town]
  const defenses=b.buildings.filter(p=>p.site===target.site&&p.hp)
  assert.equal(target.culture,'forge')
  assert.ok(defenses.some(p=>p.kind==='bastion'))
  assert.equal(defenses.some(p=>p.span!==undefined),seed===walledForge)
  assert.ok(army.posts.some(p=>p.town===target.id&&p.stationed>0))
  const attackers=()=>b.units(1).filter(u=>u.hp&&u.group===3)
  const advance=(seconds:number,until:()=>boolean)=>{
    for(let i=0;i<seconds*60&&!until();i++){g.advance();g.fx.length=0}
    assert.ok(until(),'Expected change after '+seconds+'s, got '+war.invasion?.stage)
  }
  const deploy=()=>sendFieldOrder(b,0,fieldForce(scene()),{x:target.x,y:target.y,site:target.site,
    mission:'guard',post:-1,defendTown:target.id})
  return {g,b,war,rival,army,scene,target,attackers,advance,deploy}
}

test('The rival musters existing troops and crosses the map to capture a real town if left alone',()=>{
  const {b,war,rival,army,scene,target,attackers,advance}=campaign(openForge)
  const r=war.invasion!
  assert.equal(r.stage,'muster')
  assert.equal(r.count,attackers().length)
  assert.ok(r.count>=100&&r.count<b.strengths[1])
  assert.equal(scene().basin!.journey!.conquest!.invasion!.count,r.count)
  assert.ok(attackers().every(u=>dist2(u,target)>2000**2))
  assert.ok(army.posts.some(p=>p.town===r.town))
  const q=rival.squads[2]!,base={x:q.x,y:q.y}
  advance(30,()=>r.stage==='march')
  assert.ok(attackers().filter(u=>dist2(u,base)<315**2).length>=r.count*.7)
  assert.equal(q.site,target.site)
  assert.equal(q.mission,'attack')
  assert.ok(r.center)
  const column=new Set(attackers().map(u=>u.serial))
  advance(35,()=>r.stage==='battle')
  assert.ok(attackers().every(u=>column.has(u.serial)))
  assert.equal(target.owner,0)
  advance(45,()=>r.stage==='captured')
  assert.equal(target.owner,1)
  assert.ok(war.lost.some(t=>t.town===r.town&&t.flag==='rival'))
  assert.ok(!army.posts.some(p=>p.town===r.town))
  assert.ok(b.units(1).some(u=>u.hp&&u.group===1&&dist2(u,target)<125**2))
  assert.equal(q.mission,'return')
})

test('Defend brings distant soldiers to the same open forge in time to save it',()=>{
  const {b,war,army,target,attackers,advance,deploy}=campaign(openForge)
  const nearby=()=>b.units(0).filter(u=>u.hp&&dist2(u,target)<500**2)
  const local=nearby().length
  assert.equal(deploy(),1)
  assert.ok(b.teams[0].squads[0]!.left>=100)
  // Track the deployed lives so new recruits and the original watch cannot
  // stand in for a relief column that never actually reached the town.
  const sent=new Set(b.units(0).filter(u=>u.hp&&u.group===1&&dist2(u,target)>=500**2).map(u=>u.serial))
  advance(50,()=>attackers().filter(u=>dist2(u,target)<600**2).length>=100)
  const arrived=nearby().filter(u=>sent.has(u.serial))
  assert.ok(arrived.length>local&&arrived.length*2>sent.size)
  advance(40,()=>war.invasion?.stage==='repelled')
  assert.equal(target.owner,0)
  assert.ok(!war.lost.some(t=>t.town===target.id))
  assert.ok(army.posts.some(p=>p.town===target.id))
  assert.equal(b.teams[1].squads[2]?.mission,'return')
})

test('The walled forge and its standing watch repel the rival without a relief order',()=>{
  const {b,war,army,target,attackers,advance}=campaign(walledForge)
  const r=war.invasion!
  assert.ok(r.count>=100&&r.count===attackers().length)
  advance(30,()=>r.stage==='march')
  advance(35,()=>r.stage==='battle')
  assert.equal(target.owner,0)
  advance(45,()=>r.stage==='repelled')
  assert.equal(target.owner,0)
  assert.ok(!war.lost.some(t=>t.town===target.id))
  assert.ok(army.posts.some(p=>p.town===target.id&&p.stationed>0))
  assert.equal(b.teams[1].squads[2]?.mission,'return')
})

test('Defend calls the banners once, preserves the watch, and lets the same town hold against the same invasion',()=>{
  const {b,war,army,target,attackers,advance,deploy}=campaign(walledForge)
  const ready=army.available
  const watch=army.posts.reduce((n,p)=>n+p.guards,0)
  const before=b.units(0).map(u=>[u.x,u.y,u.serial])
  assert.equal(deploy(),1)
  army.refresh()
  assert.equal(deploy(),'blocked')
  assert.deepEqual(b.units(0).map(u=>[u.x,u.y,u.serial]),before)
  assert.equal(army.homeSlots.length,watch)
  assert.ok(b.teams[0].squads[0]!.left>=ready&&ready>=100)
  advance(50,()=>attackers().filter(u=>dist2(u,target)<600**2).length>=100)
  assert.ok(b.units(0).filter(u=>u.hp&&dist2(u,target)<500**2).length>=100)
  advance(40,()=>war.invasion?.stage==='repelled')
  assert.equal(target.owner,0)
  assert.equal(war.lost.some(t=>t.town===target.id),false)
  assert.equal(b.teams[1].squads[2]?.mission,'return')
  advance(12,()=>!war.invasion)
})

test('Overrunning the assembly point breaks the muster before the expedition can march',()=>{
  const {b,war,rival,advance}=campaign()
  const q=rival.squads[2]!,home=b.frontier!.towns.find(t=>dist2(t,q)<1)!
  assert.equal(home.owner,1)
  b.land.occupy(home.site,0)
  advance(1,()=>war.invasion?.stage==='withdraw')
  assert.equal(q.mission,'return')
})
