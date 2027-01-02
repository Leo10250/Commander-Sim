import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { fieldForce } from '../src/game/fieldRoles'
import { CAMPS, dist2, neutral, SIDES, type Side } from '../src/game/model'
import { RivalLevy } from '../src/game/rivalLevy'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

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

test('Defend plants a storm banner at the open forge while distant troops fight through the road',()=>{
  const {b,war,army,target,attackers,advance,deploy}=campaign(openForge)
  const nearby=()=>b.units(0).filter(u=>u.hp&&dist2(u,target)<500**2)
  const local=new Set(nearby().map(u=>u.serial))
  assert.equal(deploy(),1)
  const squad=b.teams[0].squads[0]!
  assert.ok(squad.left>=100)
  // This long route crosses a black bell and a saucer nest. With normal
  // marching speeds it is the flag and its first bearers that buy time.
  const sent=new Set(b.units(0).filter(u=>u.hp&&u.group===1&&dist2(u,target)>=500**2).map(u=>u.serial))
  advance(50,()=>attackers().filter(u=>dist2(u,target)<600**2).length>=100)
  assert.ok(squad.banner?.planted)
  assert.ok(nearby().some(u=>u.group===1&&local.has(u.serial)))
  advance(40,()=>war.invasion?.stage==='repelled')
  assert.ok(squad.banner?.strike?.chain.length)
  assert.ok(b.buildings.some(p=>p.site===target.site&&p.kind==='bastion'&&p.hp))
  advance(15,()=>nearby().some(u=>sent.has(u.serial)))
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
  const nearby=()=>b.units(0).filter(u=>u.hp&&dist2(u,target)<500**2)
  const local=nearby().length
  assert.equal(deploy(),1)
  // This shorter road lets the relief column arrive ahead of the enemy.
  // Count only the original departing lives, never recruits or the watch.
  const sent=new Set(b.units(0).filter(u=>u.hp&&u.group===1&&dist2(u,target)>=500**2).map(u=>u.serial))
  army.refresh()
  assert.equal(deploy(),'blocked')
  assert.deepEqual(b.units(0).map(u=>[u.x,u.y,u.serial]),before)
  assert.equal(army.homeSlots.length,watch)
  assert.ok(b.teams[0].squads[0]!.left>=ready&&ready>=100)
  advance(50,()=>attackers().filter(u=>dist2(u,target)<600**2).length>=100)
  assert.ok(nearby().length>=100)
  const arrived=nearby().filter(u=>sent.has(u.serial))
  assert.ok(arrived.length>local&&arrived.length*2>sent.size)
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

for(const kingdoms of ['peace','war'] as const)test(kingdoms+' · a guest coronation starts one invasion clock and warns only the defending realm',()=>{
  for(const both of [false,true]){
    const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
      plans:[defaultPlan(),defaultPlan()]},true)
    const b=g.basin!,j=b.journey!
    for(let i=0;i<6;i++)g.advance()
    const sites=b.frontier!.towns.filter(t=>t.site>=0&&!t.orcs)
      .sort((a,c)=>dist2(CAMPS[1],a)-dist2(CAMPS[1],c))
    const homes=[sites[0],sites.at(-1)!]
    for(const seat of SIDES)g.asCaptain(seat,()=>{
      const t=homes[seat]
      b.land.occupy(t.site,0)
      b.realms!.occupiedSite(t.site,seat)
      t.danger=false
      j.seat=t.id
    })
    const crown=()=>{j.founded=true;j.foundedAt=g.tick;j.beginCampaign()}
    g.asCaptain(1,crown)
    if(both)crown()
    new RivalLevy(b).seed(100)
    g.tick=2*DAY_SECONDS*60
    j.advance()
    // The nearer host's town becomes a valid objective only once crowned.
    const defender=both?0:1,other=both?1:0
    const chart=(seat:Side)=>g.asCaptain(seat,()=>unpackExpedition(pack(g)).basin!.journey!.conquest)
    const raid=chart(defender)!.invasion!
    assert.equal(raid.town,homes[defender].id)
    assert.equal(raid.defender,defender)
    assert.equal(raid.stage,'muster')
    assert.equal(j.rivalInvasion?.town,raid.town)
    assert.equal(dist2(b.practice.order(neutral()),b.teams[1].squads[2]!),0)
    assert.equal(raid.count,b.units(1).filter(u=>u.hp&&u.group===3).length)
    if(!both)crown()
    g.tick+=6
    j.advance()
    assert.equal(chart(other)?.invasion,undefined)
    assert.ok(!chart(other)?.fronts.some(q=>q.town===raid.town))
    assert.ok(chart(defender)?.fronts.some(q=>q.town===raid.town))
    assert.equal(chart(defender)?.invasion?.since,raid.since)
    assert.equal(g.seatId,0)
  }
})
