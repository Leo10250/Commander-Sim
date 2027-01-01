import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, TYPES } from '../src/game/content'
import { fieldForce } from '../src/game/fieldRoles'
import { dist2, neutral } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { campaignTrial, startsTown } from '../src/game/worldTrial'

function checkpoint(trial:'titans'|'titanSiege'|'titanRelief'){
  assert.ok(campaignTrial(trial)&&!startsTown(trial))
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  return g
}

for(const trial of ['titans','titanSiege'] as const)test(trial+' stages two mixed armies and accepts ordinary orders',()=>{
  const g=checkpoint(trial)
  const b=g.basin!,hero=g.heroes[0],frame=unpackSolo(pack(g))
  assert.ok(fieldForce(frame).length>=100)
  for(const side of [0,1] as const){
    const line=b.units(side).filter(u=>u.hp&&dist2(hero,u)<700**2)
    assert.ok(line.length>=100)
    assert.equal(b.units(side)[b.teams[side].major].kind,'dragon')
    for(const kind of ['dragon','giant','frostColossus','fireDrake','archer','shield','cavalry','healer'])
      assert.ok(line.some(u=>u.kind===kind),kind)
  }
  const war=b.journey!.conquest!
  if(trial==='titans'){
    assert.equal(war.invasion?.stage,'march')
    assert.equal(war.rival?.marshal?.plan,'volley')
    assert.equal(war.invasion?.count,b.units(1).filter(u=>u.hp&&u.group===3).length)
  }else{
    assert.equal(b.teams[1].squads[2]?.mission,'guard')
    assert.ok(b.buildings.some(p=>p.owner===1&&p.kind==='gate'&&p.hp&&dist2(p,hero)<400**2))
  }
  g.input(0,{...neutral(),order:'charge'})
  for(let n=0;n<6;n++)g.advance()
  assert.equal(hero.order,'charge')
})

test('The relief wing marches from open ground into the fighting at Westforge',()=>{
  const g=checkpoint('titanRelief'),b=g.basin!,hero=g.heroes[0]
  const wing=b.units(0).filter(u=>u.hp&&u.group===1),flag=b.teams[0].squads[0]!
  const front=b.units(0).filter(u=>u.hp&&!u.group&&dist2(u,hero)<250**2)
  assert.equal(flag.mission,'guard')
  assert.equal(wing.length,9)
  assert.ok(front.length>=100&&front.some(u=>u.kind==='shield'))
  assert.ok(wing.every(u=>u.kind==='shield'&&u.x<hero.x-300&&dist2(u,flag)>400**2))
  for(let tick=0;tick<480&&!wing.every(u=>dist2(u,flag)<105**2);tick++)g.advance()
  assert.ok(wing.every(u=>u.hp&&dist2(u,flag)<105**2&&front.some(v=>v.hp&&dist2(u,v)<75**2)))
  assert.ok(b.units(1).some(u=>u.hp&&u.group===3&&u.hp<TYPES[u.kind].hp))
})
