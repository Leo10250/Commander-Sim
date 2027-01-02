import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync, gzipSync } from 'node:zlib'
import { settleVictory } from '../src/game/aftermath'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { fieldGoal, sendFieldOrder } from '../src/game/fieldCommand'
import { roadLength } from '../src/game/kingsRoad'
import { hasCamp } from '../src/game/map'
import { CAMPS, SIDES } from '../src/game/model'
import { shooter } from '../src/game/releases'
import { updateSquads } from '../src/game/squads'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

const world=(extra:Partial<Scenario>={})=>{
  const scenario:Scenario={plans:[defaultPlan(),defaultPlan()],seed:351,growth:true,adventure:true,opening:true,...extra}
  const g=new Battle(40,1,scenario,true)
  return {g,scenario,b:g.basin!,j:g.basin!.journey!}
}
function finish(g:Battle){
  for(let i=0;i<6;i++)g.advance()
  g.exposed[1]=true
  g.campHit(1,90000,CAMPS[1])
  g.advance()
  assert.equal(g.camps[1],0)
  assert.equal(g.outcome,null)
  const at=g.tick
  for(let i=0;i<100;i++)g.advance()
  assert.equal(g.tick,at+100)
  assert.equal(g.basin!.journey!.peaceAt,at)
  assert.equal(g.heroes[1].hp,0)
  assert.equal(g.army.reserves[1],0)
}

test('Victory keeps the world and only the defeated government disbands. Save and resume after victory.',async()=>{
  const {g,b,j,scenario}=world()
  const save=new CampaignSave(g,scenario)
  const frontier=b.frontier!, count=frontier.towns.length
  const market=frontier.towns.find(t=>t.site===1)!
  const wild=b.wilderness.length
  assert.equal(hasCamp(b,1),true)
  b.sites[0].owner=1
  b.sites[2].owner=0
  const {x,y}=b.sites[0]
  finish(g)
  assert.equal(b.sites[0].owner,-1)
  assert.deepEqual([b.sites[0].x,b.sites[0].y],[x,y])
  assert.equal(b.sites[2].owner,0)
  assert.equal(b.buildings.some(p=>p.owner===1 && p.hp>0),false)
  assert.equal(hasCamp(b,1),false)
  assert.equal(market.owner,-1)
  const t=frontier.towns[count]
  assert.ok(t.royalCamp&&t.life?.residents.length)
  assert.deepEqual({x:t.x,y:t.y},CAMPS[1])
  assert.deepEqual(wildPlaces(b)[wild],{...CAMPS[1],kind:'camp'})
  assert.equal(t.wild,wild)
  assert.equal(b.wilderness[wild].owner,0)
  assert.deepEqual(j.pledged,[t.id])
  assert.ok(j.opening!.construction.held(t))
  assert.equal(j.wealth.stores[t.id].town,t.id)
  assert.ok(roadLength(t.id,market.id))
  assert.ok(frontier.wagons.some(w=>w.from===t.id||w.to===t.id))
  assert.equal(b.teams[0].captures,1)
  const points=b.teams[0].points
  settleVictory(b)
  assert.equal(frontier.towns.length,count+1)
  assert.equal(b.teams[0].points,points)
  assert.equal(b.teams[0].captures,1)
  assert.ok(j.opening!.build('tower',t.id))
  const copy=(await CampaignSave.read(await save.write({intel:{},feed:{}}),true)).save.battle
  for(let i=0;i<380;i++)copy.advance()
  assert.equal(copy.outcome,null)
  const f=unpackSolo(pack(copy))
  assert.equal(f.basin!.journey!.reports!.filter(e=>e.kind==='victory').length,1)
  assert.equal(f.count[1],0)
  assert.equal(f.basin!.journey!.peaceAt,j.peaceAt)
  assert.equal(f.basin!.frontier!.towns.length,count+1)
  assert.equal(f.basin!.frontier!.towns[t.id].owner,0)
  const project=copy.basin!.journey!.opening!.project!
  assert.ok(project.town===t.id&&project.done<=copy.tick&&!project.paused)
  assert.equal(fieldGoal(f,0,CAMPS[1]).mission,'guard')
  // A new campaign with the same seed must still start with only the camp.
  const fresh=world()
  assert.equal(fresh.b.wilderness.length,wild)
  assert.equal(wildPlaces(fresh.b).length,wild)
  assert.equal(fresh.b.frontier!.towns.length,count)
})

for(const kingdoms of [undefined,'peace','war'] as const)test('Both controllers still play after defeating the AI · '+(kingdoms??'shared'),()=>{
  const {g}=world({expedition:true,kingdoms})
  finish(g)
  for(const id of [0,1] as const)g.asCaptain(id,()=>{
    const frame=unpackExpedition(pack(g))
    assert.equal(frame.outcome,null)
    assert.equal(frame.basin!.journey!.reports!.filter(e=>e.kind==='victory').length,1)
    assert.ok(frame.partner?.hp)
    const j=frame.basin!.journey!,t=frame.basin!.frontier!.towns.find(t=>t.royalCamp)!
    assert.equal(j.realms?.mode,kingdoms)
    const victory=j.reports!.find(e=>e.kind==='victory')!
    assert.equal(victory.town,t.id)
    assert.equal(j.pledged.includes(t.id),!kingdoms||victory.captain===id)
    assert.equal(hasCamp(frame.basin,1),false)
  })
})

for(const kingdoms of [undefined,'peace','war'] as const)
  test((kingdoms??'shared')+' · both captains retain three orders and only the new rulers can set a royal watch',async()=>{
    const {g,b,j,scenario}=world({expedition:true,kingdoms,borderlands:true,look:981,otherLook:756})
    const save=new CampaignSave(g,scenario),army=j.banners!,keep=CAMPS[1]
    const squads=SIDES.map(seat=>g.asCaptain(seat,()=>{
      const h=g.heroes[0]
      Object.assign(h,{x:keep.x-310,y:keep.y+(seat?190:-190)})
      for(let n=0;n<5;n++)assert.ok(j.join({x:h.x-40,y:h.y+n*24},'shield'))
      const slots=b.units(0).filter(u=>u.hp&&u.captain===seat).map(u=>u.slot)
      for(let i=0;i<3;i++)assert.equal(sendFieldOrder(b,0,[slots[i]],{
        x:i===2?keep.x:keep.x-490-i*80,y:keep.y,site:-1,post:-1,mission:i===2?'attack':'guard',
      }),i+1)
      return slots.slice(0,3)
    }))
    g.exposed[1]=true
    g.campHit(1,90000,g.captain(1))
    g.advance()
    const t=b.frontier!.towns.find(t=>t.royalCamp)!
    assert.ok(t)
    for(const seat of SIDES)g.asCaptain(seat,()=>{
      // Only the attack on the fallen camp ends. The two other orders
      // must remain intact, even with identical destinations on both seats.
      assert.deepEqual(b.teams[0].squads.map(q=>q?.mission),['guard','guard','return'])
      const owned=!kingdoms||seat===1
      const frame=unpackExpedition(pack(g))
      const goal=fieldGoal(frame,0,t)
      assert.equal(goal.mission,kingdoms==='war'&&!owned?'attack':'guard')
      assert.equal(sendFieldOrder(b,0,[squads[seat][2]],goal),3)
      assert.equal(army.order({action:'garrison',town:t.id,count:seat+1}),owned)
      assert.equal(army.order({action:'reinforce',town:t.id,enabled:true}),owned)
    })
    const check=(game:Battle)=>SIDES.forEach(seat=>game.asCaptain(seat,()=>{
      const f=unpackExpedition(pack(game)),v=f.basin!
      assert.equal(v.teams[0].squads.filter(Boolean).length,3)
      assert.deepEqual(squads[seat].map(i=>f.armies[0][i].group),[1,2,3])
      assert.ok(squads[seat?0:1].every(i=>!f.armies[0][i].group))
      const post=v.journey!.banners?.posts.find(p=>p.town===t.id)
      if(kingdoms&&!seat)assert.equal(post,undefined)
      else {
        assert.equal(post?.minimum,seat+1)
        assert.equal(post?.guards,seat+1)
        assert.equal(post?.resting,false)
        assert.ok(post?.slots.every(i=>v.journey!.company!.includes(i)))
      }
    }))
    check(g)
    const bytes=await save.write({intel:{},feed:{}},'expedition')
    const resumed=(await CampaignSave.read(bytes,false,'expedition')).save.battle
    resumed.advance()
    check(resumed)
    assert.ok(resumed.asCaptain(1,()=>resumed.basin!.journey!.banners!.order({action:'all'})))
    assert.equal(resumed.basin!.teams[0].squads.filter(Boolean).length,3)
    assert.ok(resumed.asCaptain(1,()=>resumed.basin!.teams[0].squads.every(q=>!q)))
  })

test('An assault on the other ruler’s new capital resumes the previous post once the defenders leave',()=>{
  const {g,b,j}=world({expedition:true,kingdoms:'war',borderlands:true})
  g.exposed[1]=true
  g.campHit(1,90000,g.captain(1))
  g.advance()
  const town=b.frontier!.towns.find(t=>t.royalCamp)!
  const post={x:town.x-380,y:town.y,site:-1,post:-1,mission:'guard' as const}
  assert.ok(j.join(post,'shield'))
  const soldier=b.units(0).find(u=>u.hp&&u.captain===0)!
  assert.equal(sendFieldOrder(b,0,[soldier.slot],post),1)
  const patrol=b.teams[0].squads[0]!
  Object.assign(soldier,{x:town.x-42,y:town.y})
  Object.assign(g.captain(1),{x:town.x-200,y:town.y})
  b.survey[0].refresh(b,0)
  const goal=fieldGoal(unpackExpedition(pack(g)),0,town)
  assert.equal(goal.mission,'attack')
  assert.equal(sendFieldOrder(b,0,[soldier.slot],goal),1)
  updateSquads(b,0)
  assert.equal(b.teams[0].squads[0]?.mission,'attack')
  for(const u of [g.captain(1),...b.units(0).filter(u=>u.hp&&u.captain===1)])u.x=town.x-530
  updateSquads(b,0)
  assert.equal(b.teams[0].squads[0],patrol)
  assert.equal(soldier.group,1)
})

test('Campaign defeat and regular PvP still have an ending',()=>{
  const {g}=world()
  g.camps[0]=0
  g.advance()
  assert.equal(g.outcome,1)
  const duel=new Battle(40,1,{plans:[defaultPlan(),defaultPlan()],seed:351,growth:true})
  duel.camps[1]=0
  duel.advance()
  assert.equal(duel.outcome,0)
})

for(const kingdoms of ['peace','war'] as const)for(const source of ['captain','company','shell'] as const)
  test(kingdoms+' · the guest wins the keep with a '+source+' even beside the host',()=>{
    const {g,b,j}=world({expedition:true,kingdoms})
    const guest=g.captain(1)
    Object.assign(g.captain(0),CAMPS[1])
    g.exposed[1]=true
    g.camps[1]=1
    if(source==='captain')g.campHit(1,100,guest)
    else {
      assert.ok(g.asCaptain(1,()=>j.join(CAMPS[1],source==='shell'?'artillery':'shield')))
      const soldier=b.units(0).find(u=>u.hp&&u.captain===1)!
      if(source==='shell'){
        // The guest has handed back the artillery by the time the shot lands.
        Object.assign(guest,{kind:'artillery',slot:soldier.slot})
        assert.ok(b.fight.warn('shell',0,guest,CAMPS[1],55,1/30,15,undefined,shooter(guest,soldier.serial)))
        guest.slot=-1
        delete guest.kind
        g.tick+=2
        b.fight.update()
      }else g.campHit(1,100,soldier)
    }
    g.campHit(1,100,g.captain(0))
    g.advance()
    const town=b.frontier!.towns.find(t=>t.royalCamp)!
    assert.equal(b.realms!.owner(town),1)
    for(const id of [0,1] as const)g.asCaptain(id,()=>{
      const view=unpackExpedition(pack(g)).basin!.journey!
      assert.equal(view.reports!.find(e=>e.kind==='victory')?.captain,1)
      assert.equal(view.pledged.includes(town.id),id===1)
      assert.equal(view.realms!.otherTowns.includes(town.id),id===0)
      assert.equal(b.teams[0].captures,id)
      assert.equal(j.opening!.build('tower',town.id),id===1)
    })
  })

for(const kingdoms of [undefined,'peace','war'] as const)
  test((kingdoms??'solo')+' · the last ordinary red town changes hands without ending the siege',()=>{
    const {g,b,j}=world(kingdoms?{expedition:true,kingdoms}:{})
    const market=b.frontier!.towns.find(t=>t.site===1)!,owner=kingdoms?1:0
    g.asCaptain(owner,()=>{
      j.founded=true
      assert.ok(j.join(CAMPS[0],'shield'))
    })
    const soldier=b.units(0).find(u=>u.hp&&(!kingdoms||u.captain===owner))!
    Object.assign(soldier,{x:market.x,y:market.y})
    g.army.refreshRoster(b)
    for(let i=0;i<60;i++){
      g.tick+=6
      b.land.update()
    }
    b.frontier!.advance(b)
    assert.equal(market.owner,0)
    assert.ok(g.asCaptain(owner,()=>j.opening!.construction.held(market)))
    assert.equal(j.peaceAt,undefined)
    assert.ok(g.camps[1]&&hasCamp(b,1))
    assert.ok(!j.reports.some(e=>e.kind==='victory'))
    g.exposed[1]=true
    g.campHit(1,90000,soldier)
    g.advance()
    assert.equal(j.reports.find(e=>e.kind==='victory')?.freed,0)
    assert.ok(g.asCaptain(owner,()=>j.pledged.includes(market.id)))
  })

test('a v2 victory gains the missing town on load with no new reward or second report',async()=>{
  const {g,b,j,scenario}=world()
  // Recreate the old seeded layout before numbering objects in the graph.
  Reflect.deleteProperty(b.frontier!,'royalHouseholds')
  const save=new CampaignSave(g,scenario)
  g.tick=120
  g.camps[1]=0
  j.peaceAt=80
  j.report({kind:'victory',freed:1})
  const bytes=await save.write({intel:{},feed:{}})
  const file=JSON.parse(gunzipSync(new Uint8Array(bytes)).toString())
  file.version=2
  const loaded=(await CampaignSave.read(new Uint8Array(gzipSync(JSON.stringify(file))).buffer,true)).save
  const copy=loaded.battle.basin!,t=copy.frontier!.towns.find(t=>t.royalCamp)!
  assert.equal(t.changed,80)
  assert.equal(copy.teams[0].points,b.teams[0].points)
  assert.deepEqual(copy.journey!.reports,j.reports)
  assert.ok(copy.journey!.opening!.build('tower',t.id))
  const next=(await CampaignSave.read(await loaded.write({intel:{},feed:{}}))).save.battle.basin!
  assert.equal(next.frontier!.towns.filter(t=>t.royalCamp).length,1)
  assert.equal(next.frontier!.settlements[t.id].town,next.frontier!.towns[t.id])
  assert.equal(next.journey!.opening!.project?.town,t.id)
})
