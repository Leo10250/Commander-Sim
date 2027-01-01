import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { volunteer } from '../src/game/frontierRule'
import { trunk } from '../src/game/kingsRoad'
import { MID, type Side } from '../src/game/model'
import { openPass, passOrder } from '../src/game/mountainPass'
import { mountainRoad } from '../src/game/mountainRoad'
import { advanceVigil, protectedDelivery } from '../src/game/roadVigil'
import { pack, unpackExpedition } from '../src/game/wire'

function expedition(mode:'shared'|'peace'|'war'){
  const config:Scenario={seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:mode==='shared'?undefined:mode,plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,config,true),save=new CampaignSave(g,config)
  const b=g.basin!,j=b.journey!,f=b.frontier!
  const homes=f.towns.filter(t=>t.site>=0&&!t.orcs).slice(0,2)
  const bridge=trunk()!.bridge,post={x:MID.x,y:bridge,mission:'guard' as const,site:-1,post:-1}
  const at={x:MID.x+205,y:bridge}
  const army=(id:Side)=>b.units(0).filter(u=>u.hp&&u.captain===id)
  g.tick=120
  for(const id of [0,1] as const)g.asCaptain(id,()=>{
    const t=homes[id]
    b.land.occupy(t.site,0)
    b.realms?.occupiedSite(t.site,id)
    t.owner=0
    j.founded=true
    j.seat=t.id
    Object.assign(g.heroes[0],at)
    for(let i=0;i<6;i++)assert.ok(j.join(at,'shield'))
    for(const u of army(id))Object.assign(u,at)
    b.survey[0].refresh(b,0)
  })
  const issue=(id:Side,slots=army(id).map(u=>u.slot))=>g.asCaptain(id,()=>{
    assert.equal(sendFieldOrder(b,0,slots,post),1)
    return b.teams[0].squads[0]!
  })
  const frame=(id:Side)=>g.asCaptain(id,()=>unpackExpedition(pack(g)).basin!.journey!)
  function openRoad(commissioner:Side){
    for(let i=0;i<16;i++){
      const u=volunteer(b,{x:g.heroes[1].x,y:g.heroes[1].y,recruits:i},1,true)
      if(u)b.train(u,'shield')
    }
    g.asCaptain(1,()=>{
      j.legion.feat(army(1)[0],'giant')
      assert.ok(j.legion.view)
      openPass(b)
      const pass=j.pass!
      pass.forge={...at,town:j.seat,built:0,trained:0}
      pass.road=mountainRoad(b,pass)
      Object.assign(pass.road,{phase:'rest',trips:1,progress:15*60,deliveries:1,bannerSeat:commissioner})
    })
  }
  return {g,b,j,f,army,bridge,at,issue,frame,save,openRoad}
}

for(const mode of ['shared','peace','war'] as const){
  test(mode+' · Mara keeps the guest’s crossing and uses one bell pack for its actual guards',()=>{
    const {g,b,j,f,army,bridge,at,issue,frame}=expedition(mode)
    g.asCaptain(1,()=>{
      assert.ok(f.roadsfolk!.fellowship.enlist(at,'Mara'))
      f.view.fellowship!.find(c=>c.name==='Mara')!.rank=2
    })
    const p=j.patrol
    p.advance()
    assert.equal(frame(0).posting?.offer,undefined)
    assert.ok(frame(1).posting?.offer)
    assert.equal(p.dispatch(),false)
    assert.ok(g.asCaptain(1,()=>p.dispatch()))
    const w=p.view.watch!,guest=g.partnerSquads![0]!
    assert.equal(w.owner,1)
    assert.equal(guest.captain,w.captain)
    const host=issue(0)
    assert.equal(host.captain,undefined)
    const ally=army(0)[0],guard=b.units(0)[w.captain]
    assert.equal(p.onDuty(ally,bridge),undefined)
    assert.equal(p.onDuty(guard,bridge),w)
    p.advance()
    assert.equal(w.ended,undefined)
    const bells=j.crossing.bells
    if(b.realms)j.founded=false
    bells.delivery(bridge)
    bells.settle(bridge,4,false)
    const house=bells.houses[0]
    ally.hp=1
    bells.advance()
    assert.equal(house.stores,1)
    assert.equal(house.runner,undefined)
    guard.hp=1
    bells.advance()
    assert.equal(house.stores,0)
    assert.ok(house.runner)
    for(let i=0;i<50&&!house.aid;i++){g.tick+=6;bells.advance()}
    assert.equal(house.rescues,1)
    assert.ok(guard.hp>1)
    assert.equal(w.bellAt,house.aid!.at)
    ally.hp=0
    p.advance()
    assert.equal(w.casualties,undefined)
    assert.equal(frame(0).posting?.watch,undefined)
    assert.equal(frame(1).posting?.watch?.captain,w.captain)
  })

  test(mode+' · an officer only rallies their own soldiers under the same banner number',()=>{
    const {g,b,j,army,at,issue}=expedition(mode)
    issue(0)
    const guest=issue(1)
    const [officer,shield]=army(1)
    Object.assign(j.relic.bow,{holder:'captain',serial:officer.serial,name:'Mara'})
    g.captain(1).x-=900
    b.fight.warn('volley',-1,{x:at.x+350,y:at.y},at,185,.48,17)
    j.officer.advance()
    assert.equal(officer.stands,1)
    assert.ok(shield.inspiredUntil!>g.tick)
    assert.ok(army(0).every(u=>!u.inspiredUntil))
    assert.equal(g.partnerSquads![0],guest)
  })
  test(mode+' · a guest officer commands the pass while the other squad one holds a bridge',async()=>{
    const {g,b,j,army,frame,issue,save,openRoad}=expedition(mode)
    if(mode==='shared'){
      j.legion.feat(army(0)[0],'giant')
      assert.ok(j.legion.view)
    }
    const host=issue(0)
    openRoad(1)
    g.advance()
    const v=g.asCaptain(1,()=>j.pass!.vigil!)
    assert.equal(v.owner,1)
    assert.equal(frame(0).pass?.vigil,undefined)
    assert.equal(frame(1).pass?.vigil?.phase,'offer')
    assert.equal(passOrder(b,'council'),false)
    assert.equal(v.phase,'offer')
    assert.equal(v.available,army(1).length)
    assert.ok(g.asCaptain(1,()=>passOrder(b,'council')&&passOrder(b,'delegate')))
    assert.equal(v.watch?.group,1)
    assert.equal(v.watch?.ordered,host.ordered+1)
    assert.ok(v.watch!.ranks.every(s=>b.units(0)[s.slot].captain===1))
    assert.equal(b.teams[0].squads[0],host)
    assert.equal(b.teams[1].squads.filter(q=>q?.ordered===host.ordered&&q.mission==='guard').length,1)
    assert.equal(g.asCaptain(1,()=>j.pass!.road!.progress),15*60+1)
    const file=await save.write({intel:{},feed:{}},'expedition')
    const game=(await CampaignSave.read(file,false,'expedition')).save.battle
    const world=game.basin!,journey=world.journey!,order=world.teams[0].squads[0]!
    const active=game.asCaptain(1,()=>journey.pass!.vigil!)
    if(mode==='shared')assert.equal(journey.pass!.vigil,active)
    for(const s of active.raid.ranks)world.units(1)[s.slot].hp=0
    game.asCaptain(mode==='shared'?0:1,()=>{
      advanceVigil(world,journey.pass!)
      protectedDelivery(world,2)
      protectedDelivery(world,3)
    })
    assert.equal(active.phase,'held')
    assert.equal(active.delivery,2)
    assert.equal(game.partnerSquads![0],null)
    assert.equal(world.teams[0].squads[0],order)
    assert.deepEqual([order.x,order.y,order.ordered],[host.x,host.y,host.ordered])
    for(const id of [0,1] as const)game.asCaptain(id,()=>{
      const events=journey.reports.filter(r=>r.kind==='vigil').map(e=>e.event)
      assert.deepEqual(events,mode==='shared'||id?['sent','held','delivery']:[])
    })
  })
}

test('the pass survivor can volunteer for the co-ruler’s shipment without spawning a second raid',()=>{
  const {g,b,j,army,frame,openRoad}=expedition('shared')
  j.legion.feat(army(0)[0],'giant')
  assert.ok(j.legion.view)
  openRoad(0)
  g.asCaptain(1,()=>{
    const flag=j.legion.view!,u=b.units(0)[flag.captain]
    j.pass!.log={started:0,before:[],after:[],outcome:'won',took:6,returned:6,village:true,
      veteran:{name:flag.name,kind:u.kind,slot:u.slot,serial:u.serial,kills:5}}
  })
  g.advance()
  const v=j.pass!.vigil!
  assert.equal(v.owner,1)
  assert.equal(v.deed,'pass')
  assert.equal(v.kills,5)
  assert.equal(frame(0).pass?.vigil,undefined)
  assert.equal(frame(1).pass?.vigil?.slot,v.slot)
  assert.equal(g.asCaptain(1,()=>j.pass!.vigil),v)
  assert.equal(b.units(1).filter(u=>u.hp&&u.group===v.raid.group).length,v.startFoes)
  assert.equal(passOrder(b,'council'),false)
  assert.ok(g.asCaptain(1,()=>passOrder(b,'council')&&passOrder(b,'stay')))
  assert.equal(v.order,'stay')
})
