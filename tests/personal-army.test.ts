import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { BRACE, MID, SIDES, dist2, foe, neutral, type Side } from '../src/game/model'
import { CROSSINGS } from '../src/game/atlas'
import { raiseLandscape } from '../src/game/landscape'
import { disband, membersOf, sendSquad } from '../src/game/squads'
import { deployTrial } from '../src/game/warTrial'
import { fieldForce } from '../src/game/fieldRoles'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

for(const kingdoms of [undefined,'peace','war'] as const)
  test((kingdoms??'shared')+' · both captains start alone and the guest can recruit first',()=>{
    const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
      plans:[defaultPlan(),defaultPlan()]},true)
    const b=g.basin!,j=b.journey!,roster=()=>b.units(0).filter(u=>u.hp)
    const frame=(id:Side)=>g.asCaptain(id,()=>unpackExpedition(pack(g)))
    const march=(id:Side,slot:number)=>g.asCaptain(id,()=>{
      const h=g.heroes[0]
      return sendFieldOrder(b,0,[slot],{mission:'guard',site:-1,post:-1,x:h.x+240,y:h.y})
    })
    assert.equal(roster().length,0)
    for(let tick=0;tick<6;tick++)g.advance()
    for(const id of SIDES){
      const f=frame(id),v=f.basin!.journey!
      assert.equal(v.followers,0)
      assert.deepEqual(v.company,[])
      assert.deepEqual(v.partnerCompany,[])
      assert.deepEqual(fieldForce(f),[])
      assert.equal(march(id,0),'empty')
    }
    // The issuing player owns a recruit, even at the other captain's feet.
    assert.ok(g.asCaptain(1,()=>j.join(g.captain(0),'shield')))
    assert.equal(roster().length,1)
    const [guest]=roster()
    assert.equal(guest.captain,1)
    assert.deepEqual(fieldForce(frame(1)),[guest.slot])
    assert.deepEqual(fieldForce(frame(0)),[])
    assert.equal(frame(0).basin!.journey!.followers,0)
    assert.equal(march(0,guest.slot),'empty')
    assert.equal(march(1,guest.slot),1)
    assert.ok(g.asCaptain(0,()=>j.join(g.captain(1),'archer')))
    assert.equal(roster().length,2)
    const host=roster().find(u=>u.captain===0)!
    assert.equal(host.kind,'archer')
    assert.equal(march(1,host.slot),'empty')
    assert.equal(march(0,host.slot),1)
    assert.equal(guest.group,1)
    assert.notEqual(b.squadsFor(host)[0],b.squadsFor(guest)[0])
    for(const id of SIDES)assert.equal(frame(id).basin!.journey!.followers,1)
  })

function expedition() {
  const g=withEscorts(new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true))
  const b=g.basin!, j=b.journey!, army=j.banners!, units=b.units(0)
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const own=(id:Side)=>units.filter(u=>u.hp&&u.captain===id)
  const slots=(id:Side)=>own(id).map(u=>u.slot)
  const order=(id:Side,tactic:'follow'|'hold'|'charge')=>g.asCaptain(id,()=>{
    assert.equal(army.tactics.issue({tactic,whole:true,slots:slots(id)}),'tactic')
  })
  return {g,b,j,army,units,step,own,slots,order,h:g.captain(0),p:g.captain(1)}
}

test('the two field armies walk after their own captains and obey independent Hold, Charge and Follow',()=>{
  const {g,h,p,step,own,order}=expedition()
  for(const id of [0,1] as const)assert.deepEqual(own(id).map(u=>u.kind),['shield','archer'])
  g.input(0,{...neutral(),dx:-1})
  g.asCaptain(1,()=>g.input(0,{...neutral(),dx:1}))
  step(132)
  g.input(0,neutral())
  g.asCaptain(1,()=>g.input(0,neutral()))
  assert.ok(dist2(h,p)>600**2)
  for(const id of [0,1] as const)
    assert.ok(own(id).some(u=>dist2(u,g.captain(id))>180**2),'a running captain can leave the foot column behind')
  step(430)
  for(const id of [0,1] as const)for(const u of own(id))
    assert.ok(dist2(u,g.captain(id))<180**2,'troops regroup at their own captain after a halt')
  order(1,'hold')
  const post={x:p.x,y:p.y}
  p.y+=460
  order(0,'charge')
  const start=own(0)[0].x
  step(110)
  assert.equal(p.order,'hold')
  assert.equal(h.order,'charge')
  assert.ok(own(0)[0].x>start+40)
  for(const u of own(1))assert.ok(dist2(u,post)<100**2)
  order(1,'follow')
  step(530)
  assert.equal(h.order,'charge')
  for(const u of own(1))assert.ok(dist2(u,p)<150**2)
})

test('a draft, a selected order, and two squads at the same flag cannot take the other army',()=>{
  const {g,b,h,j,army,units,slots}=expedition()
  g.asCaptain(1,()=>assert.ok(j.join(h,'pike')))
  assert.deepEqual(slots(1),[2,3,4])
  const tactic=army.tactics
  assert.equal(tactic.issue({tactic:'hold',whole:false,slots:[0,3]}),'tactic')
  assert.equal(tactic.directive(units[3]),undefined)
  g.asCaptain(1,()=>{
    assert.equal(tactic.issue({tactic:'follow',whole:true,slots:slots(0)}),'empty')
    assert.equal(tactic.issue({tactic:'follow',whole:true,slots:slots(1)}),'tactic')
  })
  assert.equal(tactic.directive(units[0]),'hold')
  const goal={mission:'guard' as const,post:-1,site:-1,x:h.x+400,y:h.y}
  assert.equal(sendFieldOrder(b,0,[0,2],goal),1)
  assert.equal(units[2].group,0)
  g.asCaptain(1,()=>{
    assert.equal(sendFieldOrder(b,0,[0],goal),'empty')
    assert.equal(sendFieldOrder(b,0,[2],goal),1)
    b.recall(0)
  })
  assert.equal(units[0].group,1)
  assert.equal(units[2].group,0)
})

test('Co-rulers each march three banners, brace on their own posts and recall independently',()=>{
  const {g,b,j,step,own}=expedition()
  const at={x:MID.x-1750,y:CROSSINGS[3]+215}
  raiseLandscape([{...at,r:1300}])
  b.creatures=[]
  for(const u of b.units(1))u.hp=0
  const goal=(id:Side,i:number)=>({x:at.x+(id?320:-320),y:at.y+i*115,mission:'guard' as const,post:-1,site:-1})
  for(const id of SIDES)g.asCaptain(id,()=>{
    Object.assign(g.heroes[0],at,{y:at.y+id*60})
    assert.ok(j.join(at,'pike'))
    assert.ok(j.join(at,'warrior'))
    for(const [index,u] of own(id).entries())
      Object.assign(u,{x:at.x+(id?60:-60),y:at.y+115*index})
  })
  g.army.refreshRoster(b)
  const command=(id:Side,i:number,flag=i)=>g.asCaptain(id,()=>
    sendFieldOrder(b,0,[own(0)[i].slot,own(1)[i].slot],goal(id,flag)))
  for(let i=0;i<3;i++)for(const id of SIDES)assert.equal(command(id,i),i+1)
  for(const id of SIDES)assert.equal(command(id,3),'full')
  assert.equal(command(1,3,0),1)
  step(137)
  for(const id of SIDES)g.asCaptain(id,()=>{
    const frame=unpackExpedition(pack(g))
    assert.deepEqual(frame.basin!.teams[0].squads.map(q=>q?.x),[0,1,2].map(i=>goal(id,i).x))
    assert.deepEqual(own(id).map(u=>frame.armies[0][u.slot].group),[1,2,3,id?1:0])
    assert.ok(own(foe(id)).every(u=>!frame.armies[0][u.slot].group))
    assert.deepEqual(fieldForce(frame),own(id).map(u=>u.slot))
    for(let i=0;i<3;i++){
      const u=own(id)[i],q=b.teams[0].squads[i]!
      assert.equal(u.group,i+1)
      assert.equal(q.left,id===1&&i===0?2:1)
      assert.equal(q.x,goal(id,i).x)
      assert.ok((u.x-at.x)*(id?1:-1)>115,'the soldier must march toward its own banner')
      assert.equal(membersOf(b,0,i+1).length,q.left)
      assert.equal(b.squadsFor(own(foe(id))[i])[i]?.x,goal(foe(id),i).x)
    }
    const target=own(foe(id))[0],hp=target.hp
    Object.assign(target,{x:goal(foe(id),0).x,y:goal(foe(id),0).y})
    g.army.hitTroop(g,target,10)
    assert.equal(target.hp,hp-10*BRACE,'a hit on the inactive seat must respect its own guard order')
  })
  g.asCaptain(1,()=>{
    sendSquad(b,g.heroes[0],{op:'recall',slot:2,...at},0)
    assert.equal(b.teams[0].squads[1]?.mission,'return')
    assert.equal(b.teams[0].squadNews?.id,2)
    disband(b,0,3)
    assert.equal(own(1)[2].group,0)
  })
  assert.equal(b.teams[0].squads[1]?.mission,'guard')
  assert.equal(b.teams[0].squadNews?.id,3)
  assert.equal(b.teams[0].squads[2]?.left,1)
  assert.equal(command(0,3),'full','a free guest banner cannot serve the host')
  step(155)
  assert.deepEqual(own(0).map(u=>u.group),[1,2,3,0])
  assert.deepEqual(own(1).map(u=>u.group),[1,0,0,1])
  b.recall(0)
  assert.deepEqual(own(0).map(u=>u.group),[0,0,0,0])
  assert.deepEqual(own(1).map(u=>u.group),[1,0,0,1])
  g.asCaptain(1,()=>assert.equal(b.teams[0].squads[0]?.left,2))
})

test('an enemy outside the defended area does not pull a guest shield line out of Hold',()=>{
  const {g,b,p,step,own,j,order}=expedition()
  g.asCaptain(1,()=>j.join({x:p.x+70,y:p.y+40},'shield'))
  order(1,'hold')
  const post={x:p.x,y:p.y}
  p.y+=420
  b.wild.roamer('invader',{x:post.x+210,y:post.y+30},900)
  step(156)
  assert.equal(own(1).length,3)
  for(const u of own(1))assert.ok(dist2(u,post)<100**2)
})

test('national garrisons answer only the calling captain, even when both summon them',()=>{
  const {g,j,army,units,h,p}=expedition()
  j.founded=true
  p.y+=500
  army.post(units[0],-1)
  army.post(units[2],-1)
  army.refresh()
  assert.deepEqual(army.view!.homeSlots,[0])
  g.asCaptain(1,()=>{
    assert.deepEqual(army.view!.homeSlots,[2])
    assert.ok(army.order({action:'all'}))
  })
  assert.ok(army.stationed(units[0]))
  assert.ok(!army.stationed(units[2]))
  assert.ok(army.order({action:'all'}))
  assert.ok(!army.stationed(units[0]))
  assert.ok(army.order({action:'home'}))
  assert.ok(army.stationed(units[0]))
  assert.ok(!army.stationed(units[2]))
  assert.equal(g.armyLeader(0,units[2]),p)
  assert.equal(g.armyLeader(0,units[0]),h)
})

test('after founding, a crowded garrison goes home, stays on station during field orders and can be called back',()=>{
  const {g,b,h,army,units,step}=expedition()
  deployTrial(g,'banners')
  const roster=()=>fieldForce(unpackExpedition(pack(g)))
  const slots=army.view!.posts.find(p=>p.town===0)!.slots
  assert.ok(slots.length>=20)
  assert.ok(army.order({action:'all'}))
  for(const [i,slot] of slots.entries())Object.assign(units[slot],{x:h.x+(i%6)*30,y:h.y+Math.floor(i/6)*30})
  step(6)
  const summoned=roster()
  assert.ok(slots.every(s=>summoned.includes(s)))
  assert.ok(army.order({action:'home'}))
  const field=roster()
  assert.ok(!slots.some(s=>field.includes(s)))
  assert.equal(army.tactics.issue({slots:field,tactic:'follow',whole:true}),'tactic')
  const town=b.frontier!.towns[0]
  const before=slots.map(s=>dist2(units[s],town))
  step(114)
  assert.ok(slots.every((s,i)=>dist2(units[s],town)<before[i]))
  assert.ok(slots.every(s=>army.stationed(units[s])))
  assert.equal(army.tactics.issue({slots:slots.slice(0,3),tactic:'follow',whole:false}),'tactic')
  assert.ok(slots.slice(0,3).every(s=>roster().includes(s)))
  assert.ok(slots.slice(3).every(s=>army.stationed(units[s])))
  assert.ok(army.order({action:'all'}))
  const after=roster()
  assert.ok(slots.every(s=>after.includes(s)))
  step(114)
  assert.ok(slots.filter(s=>dist2(units[s],h)<280**2).length>slots.length*.8)
})
