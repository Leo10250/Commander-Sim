import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { cityRelation, diplomacy, provokeCity } from '../src/game/cityStates'
import { advanceCityWatch } from '../src/game/cityWatch'
import { defaultPlan } from '../src/game/content'
import { fieldGoal, pursuit, sendFieldOrder } from '../src/game/fieldCommand'
import { planMission, previewMission } from '../src/game/mission'
import { SIDES } from '../src/game/model'
import { townDestination } from '../src/game/selection'
import { updateSquads } from '../src/game/squads'
import { pack, unpackExpedition } from '../src/game/wire'

test('Changing a shared treaty cannot send a co-ruler’s old orders into a new war or break a truce',()=>{
  const g=new Battle(40,1,{seed:351,opening:true,growth:true,adventure:true,expedition:true,
    borderlands:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,city=b.frontier!.towns.find(t=>t.city?.kind==='harbor')!
  const r=cityRelation(city,0)!
  r.known=true
  j.founded=true
  j.nations.crown.view.coins=100
  assert.ok(j.join(g.heroes[0],'shield'))
  const u=b.units(0).find(u=>u.captain===0&&u.hp)!
  const home={x:city.x-860,y:city.y,mission:'guard' as const,site:-1,post:-1}
  assert.equal(sendFieldOrder(b,0,[u.slot],home),1)
  const previous=b.teams[0].squads[0]
  for(const action of ['declare','truce'] as const){
    const old=townDestination(b,0,city)
    assert.ok(g.asCaptain(1,()=>diplomacy(b,{action,town:city.id,price:r.price,revision:r.revision})))
    assert.notEqual(townDestination(b,0,city).mission,old.mission)
    assert.equal(sendFieldOrder(b,0,[u.slot],old),'blocked')
    assert.equal(b.teams[0].squads[0],previous)
    assert.equal(u.group,1)
  }
})

for(const kind of ['harbor','citadel'] as const)
  test(kind+' · command markers, map orders and the host respect each ruler’s own treaty',()=>{
    const g=new Battle(40,1,{seed:351,opening:true,growth:true,adventure:true,expedition:true,
      kingdoms:'peace',borderlands:true,plans:[defaultPlan(),defaultPlan()]},true)
    const b=g.basin!,t=b.frontier!.towns.find(t=>t.city?.kind===kind)!
    for(const seat of SIDES)g.asCaptain(seat,()=>{
      const h=g.heroes[0]
      Object.assign(h,{x:t.x+140,y:t.y})
      cityRelation(t,seat)!.known=true
      assert.ok(b.journey!.join(t,'shield'))
      b.survey[0].refresh(b,0)
    })
    const check=(war=false)=>SIDES.forEach(seat=>g.asCaptain(seat,()=>{
      const f=unpackExpedition(pack(g)),v=f.basin!,flag=v.frontier!.towns[t.id]
      const mission=seat&&war?'attack':'guard'
      assert.equal(townDestination(v,0,flag).mission,mission)
      assert.equal(fieldGoal(f,0,flag).mission,mission)
      assert.equal(previewMission(f,0,flag).goal.mission,mission)
      assert.equal(planMission(b,0,t).goal.mission,mission)
    }))
    check()
    const standBy=townDestination(b,0,t)
    assert.ok(provokeCity(b,t.id,1))
    check()
    g.asCaptain(1,()=>{
      const r=cityRelation(t,1)!
      assert.ok(diplomacy(b,{action:'refuse',town:t.id,revision:r.revision,price:0}))
    })
    check(true)
    assert.equal(cityRelation(t,0)?.state,'neutral')
    assert.equal(cityRelation(t,1)?.state,'war')
    const ally=b.units(0).find(u=>u.captain===0&&u.hp)!
    assert.equal(sendFieldOrder(b,0,[ally.slot],{...standBy,mission:'attack'}),'blocked')
    assert.equal(ally.group,0)
    advanceCityWatch(b,t)
    g.asCaptain(1,()=>{
      const u=b.units(0).find(u=>u.captain===1&&u.hp)!
      assert.equal(sendFieldOrder(b,0,[u.slot],standBy),'blocked')
      assert.equal(u.group,0)
      const watch=b.cityGuards!.filter(m=>m.cityGuard===t.id)
      Object.assign(watch[0],{x:t.x,y:t.y})
      Object.assign(u,{x:t.x-20,y:t.y})
      g.heroes[0].x=t.x-520
      g.army.refreshRoster(b)
      assert.equal(sendFieldOrder(b,0,[u.slot],townDestination(b,0,t)),1)
      assert.ok(!pursuit.has(b.teams[0].squads[0]!))
      for(const m of watch)assert.ok(b.wild.damage(m,500,0,true,true))
      // The order must hold until the army itself finishes the occupation.
      for(let i=0;i<39;i++){
        g.tick+=6
        b.wild.advance()
        updateSquads(b,0)
      }
      assert.equal(t.owner,-1)
      assert.equal(u.group,1)
      assert.equal(b.teams[0].squads[0]?.mission,'attack')
      g.tick+=6
      b.wild.advance()
      assert.equal(b.realms!.owner(t),1)
      updateSquads(b,0)
      assert.notEqual(b.teams[0].squads[0]?.mission,'attack')
    })
  })
