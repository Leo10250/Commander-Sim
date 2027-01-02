import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { canSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { Button, facing, neutral } from '../src/game/model'
import { channelTime, recharge, runes, starOrder, type StarOrder } from '../src/game/starAge'
import { containStreet, fromStreet, streetWaypoint, toStreet, towerTicks } from '../src/game/starStreet'
import { bridge, field, homes, stall } from '../src/game/streetMap'
import { deployTrial } from '../src/game/warTrial'

function start(auto=false,street=false,consent=false){
  const scenario:Scenario={seed:351,growth:true,opening:true,adventure:true,plans:[defaultPlan(),defaultPlan()]}
  assert.equal(canSave(scenario,'starAge'),false)
  const game=new Battle(40,1,{...scenario,staged:true},true)
  const step=deployTrial(game,'starAge',undefined,{auto,street,consent})
  if(typeof step!=='function')throw new Error('Missing chapter')
  const b=game.basin!,v=b.starAge!,h=game.heroes[0]
  assert.ok(b.journey!.founded)
  assert.equal(v.era,1)
  const run=(n=1)=>{for(let i=0;i<n;i++){game.advance(true);step()}}
  const until=(done:()=>boolean,limit:number)=>{
    for(let i=0;i<limit&&!done();i++)run()
    assert.ok(done(),'Stopped at '+v.phase)
  }
  return {game,b,h,v,run,until,order:(o:StarOrder)=>starOrder(b,o)}
}

test('A royal expedition wins the actual core. Two flows alone cannot ratify advancement.',()=>{
  const {game,b,h,v,run,until,order}=start()
  order('ascend');order('seal');order('garden')
  assert.equal(v.priority,undefined)
  assert.equal(v.plan,undefined)
  run(48)
  order('ember')
  assert.equal(v.study,48)
  const q=v.quest
  for(let i=0;i<3000&&v.phase!=='craft';i++){
    const p=v.phase==='mentor'?q.mentor:q.carrier?v:q.drop??q.stone
    const aim=facing(h,p),fighting=p===q.stone
    game.input(0,{...neutral(),dx:Math.cos(aim),dy:Math.sin(aim),aim,held:fighting?Button.attack:0})
    if(fighting&&i%20===0)order('cast')
    run()
  }
  game.release(0)
  assert.equal(v.tech.find(r=>r!=='flow'&&r!=='seal'),'ember')
  assert.equal(v.mentorBy,'hero')
  assert.equal(v.coreBy,'hero')
  assert.ok(q.guardian!==undefined)
  assert.ok(!b.creatures.find(m=>m.id===q.guardian)?.hp)
  run(1300)
  assert.equal(v.tech.length,runes.length)
  assert.equal(v.phase,'craft')
  order('watch')
  until(()=>v.phase==='trial',30)
  order('ascend')
  assert.equal(v.era,1)
  until(()=>v.phase==='ready',channelTime*2+2)
  assert.equal(v.pulses,2)
  assert.ok(v.repelled>0)
  run(360)
  assert.equal(v.era,1)
  order('ascend')
  assert.equal(v.era,2)
  assert.equal(recharge(v),90)
  assert.ok(v.mage&&b.units(0).some(u=>u.hp&&u.kind==='mage'))
  const raised=v.raised
  order('dismiss');run();order('ascend')
  assert.equal(v.raised,raised)
  assert.equal(String(v.phase),'reign')
  order('garden')
  run(901)
  assert.ok(v.nectar+v.harvest>0)
})

test('The council sends a real party while the hero rides out, then irrigates and proclaims',()=>{
  const {v,h,game,run,until}=start(true,false,true)
  game.input(0,{...neutral(),dx:-1})
  run(240)
  game.release(0)
  assert.ok(h.x<v.x-350)
  assert.ok(v.quest.group?.slots.length)
  until(()=>v.phase==='festival',6000)
  assert.equal(v.era,2)
  assert.equal(v.plan,'garden')
  assert.equal(v.mentorBy,'group')
  assert.equal(v.coreBy,'group')
  assert.ok(v.captain)
  assert.ok(v.tech.includes('flow')&&v.tech.includes('seal'))
  assert.equal(v.nectar+v.harvest,2)
  assert.equal(v.quest.group,undefined)
  assert.equal(v.towerAt,undefined)
})

test('Moonwell scouts return with the core while the new tower shoots actual revenants',()=>{
  const {b,game,v,run,until}=start(true,true,true)
  until(()=>!!v.mentorBy,1500)
  assert.equal(v.mentorBy,'group')
  assert.equal(v.towerAt,game.tick)
  run(towerTicks-1)
  assert.equal(Boolean(v.bolt),false)
  run()
  const shot=v.bolt
  assert.ok(shot && shot.tick===game.tick)
  const target=b.creatures.find(m=>m.x===shot.x && m.y===shot.y)
  assert.ok(target && target.undead?.role==='revenant')
  const before=target.hp
  run(24)
  assert.ok(target.hp<before)
  until(()=>v.phase==='festival',6000)
  assert.equal(v.coreBy,'group')
  assert.equal(v.quest.group,undefined)
  assert.equal(v.era,2)
})

test('Moonwell allows a manual build and a bridge crossing but keeps the ruler off the hall',()=>{
  const {game,h,v,run,order}=start(false,true)
  order('tower')
  const placed=game.tick
  game.input(0,{...neutral(),dy:-1})
  run(80)
  assert.equal(Math.round(toStreet(v,h).y),homes[0].y+5)
  order('tower')
  assert.equal(v.towerAt,placed)
  Object.assign(h,fromStreet(v,{x:bridge.x-85,y:bridge.y}))
  game.input(0,{...neutral(),dx:1})
  run(110)
  assert.ok(toStreet(v,h).x>bridge.x+bridge.halfLength)
})

test('market counters and houses divert walkers in both ages, crop beds stay walkable',()=>{
  const {v}=start(false,true)
  for(const age of [1,2] as const){
    v.era=age
    for(const {x,y} of [stall,...homes]){
      const front=fromStreet(v,{x:x-12,y:y-1})
      assert.ok(containStreet(v,front))
      assert.equal(Math.round(toStreet(v,front).y),y+5)
      const dest=fromStreet(v,{x,y:y-85})
      const corner=streetWaypoint(v,front,dest)
      assert.ok(corner && Math.abs(toStreet(v,corner).x-x)>12)
    }
    const bed=fromStreet(v,{x:field.x,y:field.y-18})
    const before={...bed}
    assert.ok(containStreet(v,bed))
    assert.equal(Math.round(bed.y),Math.round(before.y))
    assert.equal(Math.round(bed.x),Math.round(before.x))
  }
})

test('Recalling and delegating preserve the guardian. Authority to advance is separate.',()=>{
  const {v,run,until,order}=start(true)
  assert.equal(v.consent,false)
  until(()=>v.quest.guardian!==undefined,1100)
  assert.ok(!v.tech.includes('flow'))
  const id=v.quest.guardian
  order('lead');run(50)
  assert.equal(v.quest.group,undefined)
  assert.equal(v.quest.guardian,id)
  order('realm')
  until(()=>v.phase==='ready',6500)
  run(310)
  assert.equal(v.era,1)
  order('ratify');run()
  assert.equal(v.era,2)
})

test('Personal fieldwork learns both canal runes immediately without spending council progress',()=>{
  const {v,h,run,order}=start(false,true,true)
  assert.ok(!v.auto&&v.consent)
  order('realm');order('lead')
  assert.ok(v.consent)
  order('hold')
  assert.ok(!v.auto&&!v.consent)
  order('ember')
  Object.assign(h,v.quest.mentor)
  run()
  assert.deepEqual(v.tech,['flow'])
  assert.equal(v.priority,'ember')
  assert.equal(v.study,1)
  v.quest.carrier='hero'
  Object.assign(h,{x:v.x,y:v.y+52})
  run()
  assert.deepEqual(v.tech,['flow','seal'])
  order('garden');run()
  assert.equal(v.phase,'trial')
  assert.equal(v.study,3)
  run(357)
  assert.deepEqual(v.tech,['flow','seal','ember'])
})
