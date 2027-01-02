import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { SIDES, type Kingdoms, type Side } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition } from '../src/game/wire'
import { WatchTarget } from '../src/view/watchTarget'
import { withEscorts } from './fieldParty'

function expedition(kingdoms?:Kingdoms){
  const s:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,s,true),save=new CampaignSave(g,s)
  const b=g.basin!,j=b.journey!,army=j.banners!,towns=b.frontier!.towns,units=b.units(0)
  const town=(seat:Side)=>towns[kingdoms&&seat?12:1]
  const own=(seat:Side)=>units.filter(u=>u.hp&&u.captain===seat)
  const order=(seat:Side,enabled=true,id=town(seat).id)=>g.asCaptain(seat,()=>army.order({action:'reinforce',town:id,enabled}))
  const post=(seat:Side)=>g.asCaptain(seat,()=>army.commandPosts.find(p=>p.town===town(seat).id)!)
  const frame=(seat:Side)=>g.asCaptain(seat,()=>unpackExpedition(pack(g)).basin!.journey!.banners!)
  // Advance only the muster clock to inspect actual gates, never simulate
  // a march by teleporting soldiers to their commander.
  const seconds=(n:number)=>{for(let i=0;i<n;i++){g.tick+=60-g.tick%60;army.advance()}}
  function settle(){
    withEscorts(g)
    for(let i=0;i<6;i++)g.advance()
    for(const seat of SIDES)g.asCaptain(seat,()=>{
      const t=town(seat)
      if(kingdoms){
        Object.assign(g.heroes[0],{x:t.x,y:t.y})
        assert.ok(j.found(-1))
      }else{
        t.owner=b.sites[t.site].owner=0
        t.orcs=false
      }
      for(let i=0;i<4;i++)assert.ok(j.join(t,'shield'))
      for(const u of own(seat)){
        Object.assign(u,{x:t.x,y:t.y})
        army.post(u,t.id)
      }
      Object.assign(g.heroes[0],{x:t.x+400,y:t.y})
    })
    army.refresh()
  }
  return {g,b,j,save,army,town,own,units,order,post,frame,seconds,settle}
}

test('Two commanders at one post keep separate watches, clocks and columns across saves',async()=>{
  const {g,j,army,save,post,order,frame,settle,town,seconds,units}=expedition()
  settle()
  assert.ok(g.asCaptain(1,()=>army.order({action:'garrison',town:1,count:3})))
  assert.ok(order(1))
  assert.equal(post(0).resting,true)
  assert.equal(post(1).resting,false)
  assert.equal(post(0).guards,2)
  assert.equal(post(1).guards,3)
  assert.equal(post(1).departIn,12)
  assert.equal(frame(1).mode,undefined)
  seconds(5)
  const wait=post(1).departIn
  for(const seat of SIDES)assert.deepEqual(frame(seat),frame(seat))
  assert.equal(post(1).departIn,wait)
  const restored=(await CampaignSave.read(await save.write({intel:{},feed:{}},'expedition'),false,'expedition')).save.battle
  const loaded=restored.basin!.journey!.banners!
  assert.equal(restored.asCaptain(1,()=>loaded.view!.posts[0].departIn),wait)
  loaded.refresh()
  assert.equal(loaded.commandPosts[0].resting,true)
  assert.equal(restored.asCaptain(1,()=>loaded.commandPosts[0].departIn),wait)
  assert.ok(order(0))
  seconds(8)
  const column=frame(1).support!.columns[0]
  assert.ok(!j.reports.some(e=>e.kind==='reinforce'&&e.state==='march'))
  assert.ok(g.asCaptain(1,()=>j.reports.some(e=>e.kind==='reinforce'&&e.state==='march')))
  assert.equal(column.count,3)
  assert.ok(column.slots.every(i=>units[i].captain===1&&units[i].x===town(1).x))
  assert.equal(frame(0).support!.columns.length,0)
  assert.equal(post(1).stationed,3)
  assert.equal(post(0).stationed,6)
  assert.ok(order(1,false))
  assert.equal(frame(1).support!.columns[0].count,3,'the toggle does not recall a marching column')
  seconds(5)
  assert.equal(frame(0).support!.columns[0].count,4)
  assert.ok(column.medicine&&!frame(0).support!.columns[0].medicine,'the shared clinic can only pack once')
  assert.ok(army.order({action:'home'}))
  assert.equal(post(0).resting,true)
  assert.equal(post(0).stationed,6)
  assert.equal(post(1).marching,3)
})

test('Empty shared gates fill each ruler’s future watch before sending only the guest’s surplus',()=>{
  const {g,b,j,army,post,order,town,own,seconds,frame}=expedition()
  for(let i=0;i<6;i++)g.advance()
  const t=town(0)
  t.owner=b.sites[t.site].owner=0
  t.orcs=false
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    assert.equal(own(seat).length,0)
    Object.assign(g.heroes[0],{x:t.x+400,y:t.y})
    for(let i=0;i<2+seat;i++)assert.ok(army.order({action:'garrison',town:t.id,count:'more'}))
    assert.equal(post(seat).minimum,2+seat)
    assert.equal(post(seat).guards,0)
    assert.equal(post(seat).capacity,0)
  })
  assert.ok(order(1))
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    for(let i=0;i<2+seat;i++)assert.ok(j.join(t,'shield'))
  })
  seconds(1)
  for(const seat of SIDES){
    assert.equal(post(seat).guards,2+seat)
    assert.equal(post(seat).departIn,undefined)
    assert.ok(own(seat).every(u=>army.stationed(u)))
  }
  const first=own(1)
  g.asCaptain(1,()=>{
    for(let i=0;i<2;i++){
      assert.ok(j.join(t,'pike'))
      army.post(own(1).at(-1)!,t.id)
    }
  })
  seconds(13)
  assert.equal(post(0).resting,true)
  assert.equal(post(0).stationed,2)
  assert.equal(post(1).stationed,3)
  assert.ok(first.every(u=>army.stationed(u)))
  assert.deepEqual(frame(1).support!.columns[0].slots,own(1).slice(3).map(u=>u.slot))
  assert.ok(!frame(0).support?.columns.length)
})

test('A pre-dispatch co-op save shows both standing watches on its first paused frame without ticking either army',async()=>{
  const {g,army,save,settle,post}=expedition()
  settle()
  assert.ok(army.order({action:'garrison',town:1,count:4}))
  const slots=SIDES.map(seat=>post(seat).slots)
  for(const key of ['personal','otherPersonal'])Reflect.deleteProperty(army,key)
  const bytes=await save.write({intel:{},feed:{}},'expedition')
  const restored=(await CampaignSave.read(bytes,false,'expedition')).save.battle
  const loaded=restored.basin!.journey!.banners!
  for(const seat of SIDES)restored.asCaptain(seat,()=>{
    const gate=loaded.view!.posts[0]
    assert.deepEqual(gate.slots,slots[seat])
    assert.equal(gate.guards,seat?2:4)
    assert.equal(gate.resting,true)
    assert.equal(loaded.supply,undefined)
  })
  assert.equal(restored.tick,g.tick)
  assert.equal(Reflect.get(loaded,'assembling'),undefined)
})

test('A hold order delays only its own dispatch. An all-in muster cannot take the other captain or patrol',()=>{
  const {g,b,army,order,post,frame,settle,town,own,seconds}=expedition()
  settle()
  g.commandArmy(g.captain(0),'hold')
  const t=town(1)
  g.captain(1).x=t.x+900
  const enemy=b.wild.roamer('invader',{x:t.x+460,y:t.y},100)
  assert.ok(order(0))
  assert.ok(order(1))
  assert.equal(post(0).reason,'orders')
  assert.equal(post(1).reason,'blocked')
  assert.ok(!army.order({action:'patrol',town:1}))
  assert.ok(g.asCaptain(1,()=>army.order({action:'patrol',town:1})))
  const patrol=own(1).filter(u=>u.group)
  assert.ok(patrol.length)
  assert.equal(frame(1).support?.blocks[0].patrol,patrol.length)
  assert.ok(army.order({action:'all'}))
  assert.ok(patrol.every(u=>u.group))
  assert.ok(own(0).every(u=>!army.stationed(u)))
  assert.equal(post(1).guards,2)
  enemy.hp=0
  seconds(3)
  assert.ok(patrol.every(u=>!u.group))
  assert.equal(post(1).departIn,2)
  seconds(2)
  assert.ok(patrol.every(u=>frame(1).support?.columns[0].slots.includes(u.slot)))
  assert.equal(frame(0).support?.columns.length,0)
})

test('A shared appointee can only be dismissed or moved by their own commander',()=>{
  const {g,army,units}=expedition()
  deployTrial(g,'banners')
  const slot=army.commandPosts.find(p=>p.town===0)!.captainSlot!
  assert.equal(units[slot].captain,0)
  g.asCaptain(1,()=>{
    assert.ok(!army.order({action:'captain',town:0,slot:-1}))
    assert.ok(!army.order({action:'captain',town:1,slot}))
    assert.ok(army.order({action:'all'}))
  })
  assert.equal(army.commandPosts.find(p=>p.town===0)?.captainSlot,slot)
  assert.ok(army.stationed(units[slot]))
})

test('A guest pursuit ends on the world tick and restores their old guard without touching the host',()=>{
  const {g,b,army,settle,town,own}=expedition()
  settle()
  const t=town(0),guard={mission:'guard' as const,x:t.x+200,y:t.y,post:-1,site:-1}
  const [a,c]=[own(0)[0],own(1)[0]],slots=[a.slot,c.slot]
  assert.equal(sendFieldOrder(b,0,slots,guard),1)
  const host=b.teams[0].squads[0]
  const previous=g.asCaptain(1,()=>{
    assert.equal(sendFieldOrder(b,0,slots,guard),1)
    const previous=b.teams[0].squads[0]
    assert.notEqual(previous,host)
    assert.equal(sendFieldOrder(b,0,slots,{...guard,x:guard.x+500,mission:'attack'}),1)
    return previous
  })
  const pursuit=b.squadsFor(c)[0]!
  assert.notEqual(pursuit,previous)
  army.finishOrder(pursuit)
  assert.equal(g.seatId,0)
  assert.equal(a.group,1)
  assert.equal(c.group,1)
  assert.equal(b.teams[0].squads[0],host)
  assert.equal(b.squadsFor(c)[0],previous)
})

test('Co-rulers keep six simultaneous orders through a save, a guest muster and a second expedition frame',async()=>{
  const {g,b,army,save,settle,town,own}=expedition()
  settle()
  const t=town(0),units=SIDES.map(seat=>own(seat).slice(0,4))
  const x=(seat:Side,i:number)=>t.x+(seat?1:-1)*(170+i*80)
  for(const seat of SIDES)g.asCaptain(seat,()=>{
    for(const [i,u] of units[seat].entries()){
      const result=sendFieldOrder(b,0,[u.slot],{mission:'guard',x:x(seat,i),y:t.y,site:-1,post:-1})
      assert.equal(result,i<3?i+1:'full')
    }
  })
  army.refresh()
  const check=(game:Battle,seat:Side,called=false)=>game.asCaptain(seat,()=>{
    const f=unpackExpedition(pack(game))
    const squads=f.basin!.teams[0].squads
    assert.equal(squads.filter(Boolean).length,called?0:3)
    for(const [i,u] of units[seat].slice(0,3).entries()){
      assert.equal(f.armies[0][u.slot].group??0,called?0:i+1)
      assert.equal(f.armies[0][units[seat?0:1][i].slot].group??0,0)
      if(!called){
        assert.equal(squads[i]?.x,x(seat,i))
        assert.equal(WatchTarget.squad(f,i+1)?.slot,u.slot)
      }
    }
  })
  for(const seat of SIDES)check(g,seat)
  const data=await save.write({intel:{},feed:{}},'expedition')
  const loaded=(await CampaignSave.read(data,false,'expedition')).save.battle
  for(let n=0;n<12;n++)loaded.advance()
  for(const seat of SIDES)check(loaded,seat)
  assert.ok(loaded.asCaptain(1,()=>loaded.basin!.journey!.banners!.order({action:'all'})))
  check(loaded,1,true)
  check(loaded,0)
})

test('Separate rulers never inherit an automatic order, shipment or watch when the same flag changes hands',()=>{
  const {g,b,army,settle,town,order,post,seconds}=expedition('war')
  settle()
  const t=town(0)
  assert.ok(army.order({action:'garrison',town:t.id,count:3}))
  assert.ok(order(0))
  seconds(13)
  assert.equal(army.support?.columns.length,1)
  b.realms!.occupiedSite(t.site,1)
  assert.equal(post(0),undefined)
  assert.equal(army.support?.columns.length,0)
  g.asCaptain(1,()=>{
    const gate=army.commandPosts.find(p=>p.town===t.id)!
    assert.equal(gate.resting,true)
    assert.equal(gate.manual,false)
    assert.ok(!army.support?.columns.length)
  })
  b.realms!.occupiedSite(t.site,0)
  assert.equal(post(0).resting,true)
  assert.equal(post(0).manual,false)
  assert.equal(g.seatId,0)
})

for(const mode of ['peace','war'] as const)test(mode+' · both realms keep their own gates and same-numbered squads',()=>{
  const {g,b,army,post,order,settle,own,town,seconds}=expedition(mode)
  settle()
  assert.ok(!order(1,true,town(0).id))
  assert.ok(!order(0,true,town(1).id))
  for(const seat of SIDES){
    const u=own(seat)[0],t=town(seat)
    const guard={mission:'guard' as const,post:-1,site:-1,x:t.x+50,y:t.y}
    assert.equal(g.asCaptain(seat,()=>sendFieldOrder(b,0,[u.slot],guard)),1)
    assert.ok(order(seat))
    assert.equal(post(seat).resting,false)
    assert.equal(g.asCaptain(seat,()=>army.commandPosts.length),1)
  }
  seconds(13)
  assert.ok(post(0).marching)
  assert.equal(post(1).reason,'danger')
  assert.equal(post(1).marching,0)
  for(const pack of b.frontier!.horde?.packs??[])if(pack.to===town(1).id)pack.count=0
  seconds(13)
  assert.ok(post(1).marching)
  assert.equal(own(0)[0].group,1)
  assert.equal(own(1)[0].group,1)
  assert.ok(g.asCaptain(1,()=>army.order({action:'all'})))
  assert.equal(own(1)[0].group,0)
  assert.equal(own(0)[0].group,1)
  assert.ok(post(0).stationed&&post(0).marching)
  assert.equal(post(0).resting,false)
})

test('A gate checks threats in its own kingdom’s sight, even when the other ruler is issuing orders',()=>{
  const {g,b,army,post,settle,order,town}=expedition('peace')
  settle()
  const t=town(1)
  for(const pack of b.frontier!.horde?.packs??[])if(pack.to===t.id)pack.count=0
  assert.ok(order(1))
  assert.equal(post(1).reason,'gathering')
  Object.assign(g.heroes[1],{hp:100,x:t.x+40,y:t.y})
  b.survey[0].refresh(b,0)
  assert.ok(!b.survey[0].live(t))
  assert.ok(g.asCaptain(1,()=>b.survey[0].live(t)))
  army.refresh()
  assert.equal(post(1).reason,'danger')
  assert.ok(order(0))
  assert.equal(post(1).reason,'danger')
  assert.equal(post(0).reason,'gathering')
})

test('Guest dispatches accept only valid posts and consistent temporary objectives',()=>{
  const {g}=expedition()
  const valid=(order:unknown)=>guestOrder({type:'field',round:g.round,order},g)
  const toggle=(town:unknown,enabled:unknown)=>valid({banners:{action:'reinforce',town,enabled}})
  assert.ok(toggle(1,true)&&toggle(1,false))
  assert.ok(valid({banners:{action:'tide',town:-1,regroup:false}}),'ride with me recalls the support company')
  assert.ok(!valid({banners:{action:'tide',town:-1,regroup:true}}))
  assert.ok(!toggle(-1,true)&&!toggle(1,1)&&!toggle(1.2,true)&&!toggle(999,true))
  const field=(extra:object)=>valid({slots:[0],goal:{x:100,y:100,site:-1,post:-1,mission:'guard',...extra}})
  assert.ok(field({reliefTown:1})&&field({defendTown:-1,reliefTown:-1})&&field({reclaimTown:1}))
  assert.ok(!field({reclaimTown:-1})&&!field({reliefTown:999})&&!field({reliefTown:1,defendTown:2}))
  assert.ok(!field({reclaimTown:1,defendTown:2})&&!field({searching:true,reliefTown:1}))
})
