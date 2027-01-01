import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { advanceCaptainRaid, orderCaptainRaid, recallCaptainRaid } from '../src/game/captainRaid'
import { defaultPlan, type Scenario } from '../src/game/content'
import { finishConvoy, planEscort, startConvoy } from '../src/game/convoy'
import { enableInitiative } from '../src/game/initiative'
import { advanceConvoys } from '../src/game/ironConvoy'
import type { Side, Vec } from '../src/game/model'
import { advanceRivalEconomy, convoyTrial } from '../src/game/rivalEconomy'
import { rematch, rememberRoad } from '../src/game/rivalry'
import { sendDetachment } from '../src/game/roadVigil'
import { stock, STORE_LIMIT } from '../src/game/wealth'
import { pack, unpackExpedition } from '../src/game/wire'
import { convoyCard, convoyResult } from '../src/view/convoyIntel'
import { withEscorts } from './fieldParty'

const move=(unit:Vec,p:Vec,dx=0)=>{unit.x=p.x+dx;unit.y=p.y}
const seats=[0,1] as const
function convoy(mode:'shared'|'peace'|'war'){
  const config:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:mode==='shared'?undefined:mode,plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,config,true),save=new CampaignSave(g,config)
  withEscorts(g)
  const b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const homes=towns.filter(t=>t.site>=0&&t.site!==4&&!t.orcs).slice(0,2)
  for(const id of seats)g.asCaptain(id,()=>{
    const t=homes[id]
    b.land.occupy(t.site,0)
    b.realms?.occupiedSite(t.site,id)
    t.owner=0
    j.founded=true
    j.seat=t.id
    for(let i=0;i<6;i++)assert.ok(j.join(g.heroes[0],'shield'))
  })
  j.beginCampaign()
  Object.assign(towns.find(t=>t.site===4)!,{owner:1,orcs:false,culture:'forge',changed:-3600,rank:1,population:25})
  // Start beside the host's town. A guest raid must still send its spoils
  // home across the map, regardless of which player's view ran this tick.
  const point={x:homes[0].x+270,y:homes[0].y}
  for(const id of seats)move(g.captain(id),point,1500)
  for(const u of b.units(0))if(u.hp)move(u,point,1200)
  convoyTrial(b,[point,{x:point.x+2100,y:point.y}],-1)
  const v=j.conquest!.rival!,c=v.convoys![0]
  v.captainTrial=true
  c.group=0
  c.guards=c.near=0
  const act=(id:Side)=>g.asCaptain(id,()=>{
    const fighters=b.units(0).filter(u=>u.hp&&u.captain===id)
    for(const u of fighters)move(u,c,id?20:90)
    j.legion.feat(fighters[0],'giant')
    assert.ok(orderCaptainRaid(b,c.id,false))
    assert.ok(v.raid!.ranks.every(s=>b.units(0)[s.slot].captain===id))
    return v.raid!
  })
  const steel=()=>homes.map(t=>stock(j.wealth!.stores[t.id],'steel'))
  const steps=(n:number)=>{for(let i=0;i<n;i++){g.tick+=6;advanceConvoys(b,v)}}
  return {g,b,j,c,v,save,homes,steel,steps,act}
}

test('a co-ruler can relieve a guest at the cart without duplicating the shipment or the public report',()=>{
  const {g,j,c,steel,steps}=convoy('shared')
  const before=steel()
  move(g.captain(1),c)
  steps(20)
  assert.equal(c.heldTicks,120)
  move(g.captain(1),c,2000)
  move(g.captain(0),c)
  steps(12)
  assert.equal(c.state,'captured')
  assert.deepEqual(steel(),[before[0]+1,before[1]])
  for(const id of seats)g.asCaptain(id,()=>{
    assert.equal(j.reports.filter(e=>e.kind==='ironConvoy'&&e.event==='captured').length,1)
  })
})

for(const mode of ['peace','war'] as const)test(mode+' kingdoms must hold the cart independently, paying only the claimant’s warehouse',()=>{
  const {g,j,c,v,homes,steel,steps}=convoy(mode)
  const before=steel()
  move(g.captain(0),c)
  steps(29)
  move(g.captain(0),c,2000)
  move(g.captain(1),c,80)
  steps(1)
  assert.equal(c.owner,1)
  assert.equal(c.heldTicks,6)
  move(g.captain(0),c)
  steps(28)
  assert.equal(c.state,'contested')
  assert.match(convoyCard(unpackExpedition(pack(g)),v,c),/Other kingdom|另一王国/)
  steps(2)
  assert.equal(c.state,'captured')
  assert.equal(c.owner,1)
  assert.equal(c.reward,homes[1].id)
  assert.deepEqual(steel(),[before[0],before[1]+1])
  assert.match(convoyResult(unpackExpedition(pack(g)),c),/Other kingdom|另一王国/)
  for(const id of seats)g.asCaptain(id,()=>{
    assert.equal(j.reports.filter(e=>e.kind==='ironConvoy'&&e.event==='captured').length,id)
  })
})

test('a guest officer commands a separate squad and gets the only seizure, grudge and draft shortfall',()=>{
  const {g,b,j,c,v,act,steps}=convoy('war')
  const host=act(0),guest=act(1)
  assert.equal(host.group,guest.group)
  assert.notEqual(host.slot,guest.slot)
  const a=enableInitiative(b),watch=b.units(1)[0]
  watch.hp=40
  a.active.push({side:1,crisis:'convoy',home:c.from,town:c.from,wagon:c.id,slot:watch.slot,serial:watch.serial,
    name:'Rurik',role:watch.kind,group:3,ordered:g.tick,ranks:[],phase:'march',point:c,target:c,sent:1,left:1,seen:g.tick})
  steps(30)
  assert.equal(c.owner,1)
  assert.equal(c.raider?.owner,1)
  assert.equal(c.raider?.slot,guest.slot)
  for(const id of seats)g.asCaptain(id,()=>{
    rememberRoad(b,v)
    advanceCaptainRaid(b,v)
    assert.equal(v.raid,undefined)
    assert.equal(v.raidHistory?.victories,id)
    assert.equal(v.raidHistory?.iron,id*c.iron)
    if(!id)assert.ok(j.reports.some(e=>e.kind==='captainRaid'&&e.event==='claimed'))
  })
  assert.equal(a.experience?.length,1)
  assert.equal(a.experience![0].raiderSlot,guest.slot)
  assert.equal(a.rivalries?.length??0,0)
  assert.equal(g.asCaptain(1,()=>a.rivalries?.length),1)
  assert.equal(rematch(v,{...c,id:c.id+1}),undefined)
  g.asCaptain(1,()=>assert.equal(rematch(v,{...c,id:c.id+1})?.name,'Rurik'))
  a.active.length=0
  g.tick=c.due
  advanceRivalEconomy(b)
  assert.ok(v.last!.denied!>0)
  assert.equal(v.raidHistory!.denied,0)
  assert.equal(g.asCaptain(1,()=>v.raidHistory!.denied),v.last!.denied)
})

for(const reason of ['town','full'] as const)test('a guest with no storage does not send steel to the host · '+reason,()=>{
  const {g,j,c,homes,steps,steel}=convoy('peace')
  if(reason==='town')homes[1].owner=-1
  else j.wealth!.stores[homes[1].id].stock.steel=STORE_LIMIT
  const before=steel()
  move(g.captain(1),c)
  steps(31)
  assert.equal(c.state,'captured')
  assert.equal(c.reward,undefined)
  assert.equal(c.blocked,reason)
  assert.deepEqual(steel(),before)
  g.asCaptain(1,()=>{
    const result=convoyResult(unpackExpedition(pack(g)),c)
    assert.match(result,reason==='full'?/Warehouses full|仓库已满/:/Hold a town|先占领/)
    assert.ok(j.reports.some(e=>e.kind==='ironConvoy'&&e.event==='captured'&&e.blocked===reason))
  })
})

test('a responding officer also listed in the escort still guards the cart only once',()=>{
  const {g,b,c,steps}=convoy('shared')
  const a=enableInitiative(b),guard=b.units(1)[0]
  guard.hp=30
  move(guard,c)
  const escort=sendDetachment(b,1,3,[guard],c,guard.slot)
  b.teams[1].squads[2]!.ironConvoy=c.id
  c.group=3
  a.active.push({...escort,side:1,crisis:'convoy',home:c.from,town:c.from,wagon:c.id,slot:guard.slot,serial:guard.serial,
    name:'Rurik',role:guard.kind,phase:'battle',point:c,target:c,sent:1,left:1,seen:g.tick})
  move(g.captain(1),c)
  steps(36)
  assert.equal(c.near,1)
  assert.equal(c.guards,1)
  assert.equal(c.progress,0)
  guard.hp=0
  steps(30)
  assert.equal(c.state,'captured')
  assert.equal(c.owner,1)
})

test('shared relief counts as assistance to the guest captain, once, even across a save',async()=>{
  const {g,b,v,c,act,steps,save}=convoy('shared')
  move(g.captain(0),c)
  steps(10)
  const guest=act(1)
  for(let i=0;i<4;i++)g.asCaptain(1,()=>advanceCaptainRaid(b,v))
  assert.equal(g.asCaptain(1,()=>v.raid?.assisted),true)
  const data=await save.write({intel:{},feed:{}},'expedition')
  const loaded=(await CampaignSave.read(data,false,'expedition')).save.battle
  const world=loaded.basin!,r=world.journey!.conquest!.rival!
  assert.equal(r.raid,undefined)
  assert.equal(loaded.asCaptain(1,()=>r.raid?.slot),guest.slot)
  for(let i=0;i<24;i++){loaded.tick+=6;advanceConvoys(world,r)}
  assert.equal(r.convoys![0].raider?.assisted,true)
  assert.equal(r.convoys![0].raider?.owner,1)
  assert.equal(r.raidHistory,undefined)
  loaded.asCaptain(1,()=>{
    assert.equal(r.raidHistory?.assists,1)
    assert.equal(r.raidHistory?.victories,0)
    assert.equal(r.raidHistory?.iron,c.iron)
  })
})

test('both co-rulers can raid with squad one, recall independently and retain the right captain on the guest wire',async()=>{
  const {g,b,c,v,act,steps,save}=convoy('shared')
  const first=act(0),second=act(1)
  assert.equal(first.group,1)
  assert.equal(second.group,1)
  const host=b.units(0)[first.slot],guest=b.units(0)[second.slot]
  assert.notEqual(b.squadsFor(host),b.squadsFor(guest))
  for(const id of seats)g.asCaptain(id,()=>{
    const f=unpackExpedition(pack(g))
    assert.equal(f.armies[0][host.slot].group,id?0:1)
    assert.equal(f.armies[0][guest.slot].group,id?1:0)
    assert.equal(f.basin!.journey!.conquest!.rival!.raid?.slot,id?second.slot:first.slot)
  })
  const file=await save.write({intel:{},feed:{}},'expedition')
  const resumed=(await CampaignSave.read(file,false,'expedition')).save.battle
  const world=resumed.basin!
  assert.equal(world.squadsFor(world.units(0)[host.slot])[0]?.captain,host.slot)
  assert.equal(world.squadsFor(world.units(0)[guest.slot])[0]?.captain,guest.slot)
  assert.ok(resumed.asCaptain(1,()=>recallCaptainRaid(world)))
  assert.equal(world.units(0)[guest.slot].group,0)
  assert.equal(world.units(0)[host.slot].group,1)
  assert.equal(world.journey!.conquest!.rival!.raid?.slot,host.slot)
  assert.ok(recallCaptainRaid(b))
  assert.ok(first.ranks.every(s=>!b.units(0)[s.slot].group))
  assert.ok(second.ranks.every(s=>b.units(0)[s.slot].group===1))
  assert.equal(b.squadsFor(guest)[0]?.captain,guest.slot)
  steps(30)
  assert.equal(c.raider?.slot,guest.slot)
  assert.equal(v.raidHistory?.victories,0)
  assert.equal(g.asCaptain(1,()=>v.raidHistory?.victories),1)
})

test('finishing a guest merchant escort from the world clock leaves the host’s identically numbered escort alone',()=>{
  const {g,b,j,homes}=convoy('shared')
  const trips=seats.map(id=>g.asCaptain(id,()=>{
    const leader=b.units(0).find(u=>u.hp&&u.captain===id)!
    j.legion.feat(leader,'giant')
    const plan=planEscort(b,leader)
    assert.ok(plan?.guards?.length)
    assert.ok(plan.guards.every(u=>u.captain===id))
    const cart=startConvoy(b,{from:homes[0].id,town:homes[1].id,cargo:'steel'},homes[0],plan)
    assert.equal(leader.group,1)
    return {leader,cart,q:b.squadsFor(leader)[0]!}
  }))
  assert.notEqual(trips[0].q,trips[1].q)
  finishConvoy(b,trips[1].cart,true)
  assert.equal(trips[1].q.mission,'return')
  assert.equal(trips[1].leader.escorts,1)
  assert.equal(trips[0].q.mission,'guard')
  assert.equal(trips[0].leader.escorts??0,0)
  g.asCaptain(1,()=>finishConvoy(b,trips[0].cart,true))
  assert.equal(trips[0].q.mission,'return')
  assert.equal(trips[0].leader.escorts,1)
})

test('the walking citadel follows its liberator’s first squad and ignores the other first squad',()=>{
  const {g,b,j}=convoy('shared'),city=j.citadel,v=city.view
  v.knee=1
  move(g.captain(1),v)
  g.asCaptain(1,()=>{
    assert.ok(city.act(false,'board'))
    assert.ok(city.act(false,'leave'))
  })
  g.tick+=6
  const commands=seats.map(id=>g.asCaptain(id,()=>{
    const troops=b.units(0).filter(u=>u.hp&&u.captain===id)
    for(const u of troops)move(u,v,id?190:-190)
    j.legion.feat(troops[0],'giant')
    sendDetachment(b,0,1,troops,v,troops[0].slot)
    return {q:b.squadsFor(troops[0])[0]!,name:j.legion.view!.name}
  }))
  city.advance()
  assert.equal(v.squad,1)
  assert.equal(v.captain,commands[1].name)
  commands[0].q.mission='return'
  g.tick+=2
  city.advance()
  assert.equal(v.squad,1)
  commands[0].q.mission='guard'
  commands[1].q.mission='return'
  g.tick+=2
  city.advance()
  assert.equal(v.squad,undefined)
})
