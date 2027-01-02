import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { below, watches } from '../src/game/foundry'
import { Button, neutral } from '../src/game/model'
import { passOrder } from '../src/game/mountainPass'
import { stepPass, type PassBattle } from '../src/game/passBattle'
import { passGear } from '../src/game/passGear'
import { type Suit } from '../src/game/treasures'
import { deployTrial } from '../src/game/warTrial'

function depart(armor:Suit,relics=false) {
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  const save=new CampaignSave(g,scenario,'beneath')
  deployTrial(g,'beneath')
  const b=g.basin!,s=b.journey!.pass!,gear=b.journey!.treasures
  if(relics){
    for(const shrine of b.journey!.forgotten.shrines)shrine.earned=g.tick
    b.teams[0].crown={x:0,y:0,blades:3,at:g.tick-300}
    b.teams[0].horn=100
  }
  for(const item of ['glacier',armor,'moth'] as const)gear.award(item,g.heroes[0])
  assert.equal(gear.view.offer?.id,'glacier')
  assert.ok(gear.chooseWeapon({...gear.view.offer!,type:'weaponChoice',round:g.round,action:'equip'}))
  assert.ok(passOrder(b,'prepare')&&passOrder(b,'field'))
  const p=s.expedition!
  const slot=watches(p)[0].leader.slot
  return {save,p,descend(){
    assert.ok(passOrder(b,'descent')&&passOrder(b,{captain:slot}))
    return below(s)!
  }}
}

function cast(p:PassBattle,key:number,hold=1) {
  // Exercise the normal action windup and release on an empty stretch of road.
  p.foes=[]
  for(let i=0;i<90;i++){
    stepPass(p,{...neutral(),aim:0,press:i===0?key:0,held:i<hold?key:0})
    const c=p.hero.gear!.casts[0]
    if(c)return {tick:i+1,id:c.id,rays:c.to.length}
  }
  assert.fail('No equipment cast after button input')
}

test('A tap, held attack, bash, rush and both dash suits keep the same cast and timing below ground',()=>{
  for(const [key,hold,armor,expected] of [
    [Button.attack,1,'phoenix','glacier'],[Button.attack,50,'phoenix','glacier'],
    [Button.bash,1,'tide','tide'],[Button.rush,1,'gale','gale'],
    [Button.dash,1,'ghost','ghost'],[Button.dash,1,'mooncap','mooncap'],
  ] as const){
    const {p,descend}=depart(armor)
    const above=cast(structuredClone(p),key,hold)
    const underground=cast(descend(),key,hold)
    assert.equal(above.id,expected)
    if(expected==='glacier')assert.equal(above.rays,hold===1?1:3)
    assert.deepEqual(underground,above)
  }
})

test('Earned relics come through the pass, trigger from ordinary controls and return without stale targets',async()=>{
  assert.equal(depart('phoenix').p.hero.gear?.relics,undefined)
  const {save,p,descend}=depart('phoenix',true)
  assert.equal(p.hero.gear!.relics!.earned.length,5)
  const r=descend(),v=r.hero.gear!.relics!
  const enemy=r.foes[0]
  Object.assign(enemy,{x:r.hero.x,y:r.hero.y-241,hp:3200,max:3200,cooldown:200})
  const step=(press=0)=>stepPass(r,{...neutral(),press,aim:-Math.PI/2})
  step(Button.dash)
  assert.ok(v.signs.some(q=>q.kind==='decoy'))
  for(let i=0;i<26;i++)step()
  step(Button.rush)
  for(let i=0;i<52&&!v.signs.some(q=>q.kind==='echo');i++)step()
  assert.ok(v.signs.some(q=>q.kind==='bolt'&&q.god==='storm'))
  assert.ok(v.signs.some(q=>q.kind==='echo'&&q.weapon===r.hero.weapon))
  step(Button.horn)
  assert.equal(v.towers.length,2)
  assert.ok(v.signs.some(q=>q.kind==='meteor'))
  const before=enemy.hp
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const b=resumed.battle.basin!,s=b.journey!.pass!,room=below(s)!
  for(let i=0;i<48;i++)resumed.battle.advance(true)
  assert.ok(room.foes[0].hp<before)
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'ascend'))
  const gear=s.expedition!.hero.gear!
  assert.equal(gear.relics!.earned.length,5)
  assert.equal(gear.relics!.towers.length+gear.relics!.signs.length,0)
})

test('A saved Phoenix return keeps its remaining cooldown across the slower home clock',async()=>{
  const {save,descend}=depart('phoenix')
  const r=descend(),gear=passGear(r)!
  assert.equal(gear.struck(999),0)
  gear.strike('heavy')
  const {save:resumed}=await CampaignSave.read(await save.write({intel:{},feed:{}}))
  const b=resumed.battle.basin!,s=b.journey!.pass!,room=below(s)!
  assert.equal(passGear(room)!.struck(999),999)
  assert.equal(room.hero.gear!.casts.at(-1)!.to.length,3)
  assert.equal(room.hero.gear!.worn.familiar,'moth')
  for(let i=0;i<100;i++)resumed.battle.advance(true)
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'ascend'))
  assert.deepEqual(s.expedition!.hero.gear!.casts,[])
  assert.ok(passOrder(b,'withdraw')&&passOrder(b,'return'))
  const home=b.journey!.treasures
  assert.equal(home.view.rebirth,resumed.battle.tick+3500)
  assert.equal(home.struck(999),999)
})

test('A decorated soldier keeps a loaned weapon in the pass without copying it onto the leader',()=>{
  const scenario:Scenario={growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351}
  const g=new Battle(40,1,scenario,true)
  deployTrial(g,'beneath')
  const b=g.basin!,j=b.journey!,h=g.heroes[0]
  assert.ok(passOrder(b,'prepare'))
  j.treasures.award('conduit',h)
  const candidates=j.pass!.lineup!.filter(row=>row.field).map(row=>b.units(0)[row.slot])
  const u=candidates.find(candidate=>{
    Object.assign(candidate,{merit:10,x:h.x+30,y:h.y})
    j.relics.exchange('conduit',candidate.serial,'lend')
    return j.relic.loans?.some(r=>r.serial===candidate.serial)
  })
  assert.ok(u,JSON.stringify({found:j.hoard.found,officers:j.relic.officers,first:candidates[0]}))
  assert.ok(passOrder(b,'field'))
  const p=j.pass!.expedition!,troop=p.troops.find(v=>v.slot===u.slot)!
  assert.equal(troop.merit,10)
  assert.equal(troop.loan?.id,'conduit')
  assert.notEqual(p.hero.gear!.worn.weapon,'conduit')
  const foe=p.foes[0]
  Object.assign(foe,{hp:1000,max:1000,x:troop.x+64,y:troop.y,cooldown:100,site:'outpost'})
  p.tick=5
  troop.loan!.wait=0
  stepPass(p,neutral())
  assert.ok(p.hero.gear!.casts.some(c=>c.id==='conduit'))
  assert.ok(foe.hp<1000)
  assert.equal(troop.loan!.wait,120)
})
