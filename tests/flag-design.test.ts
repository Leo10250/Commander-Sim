import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, kindIndex, type Scenario } from '../src/game/content'
import { defaultFlag, flagChoices, validFlag } from '../src/game/flagDesign'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { kingdomFlag } from '../src/view/playerColors'

const pattern={shape:2,pattern:1,emblem:4}
function start(expedition=false){
  const scenario:Scenario={growth:true,adventure:true,opening:true,seed:351,expedition:expedition||undefined,
    plans:[defaultPlan(),defaultPlan()]}
  const g=new Battle(40,1,scenario,true),j=g.basin!.journey!
  const save=expedition?undefined:new CampaignSave(g,scenario)
  deployTrial(g,'council')
  return {g,j,save}
}

test('Each design is a bounded choice. Neither the visitor nor a stale oath can override a colour or a flag',()=>{
  const {g,j}=start(true)
  const pledge={type:'pledge',round:g.round,town:j.seat,banner:kindIndex.healer}
  for(const seat of [0,1] as const)for(const shared of [false,true])assert.ok(validFlag(defaultFlag(seat,shared)))
  let total=0
  for(let shape=0;shape<flagChoices.shape;shape++)for(let pattern=0;pattern<flagChoices.pattern;pattern++)
    for(let emblem=0;emblem<flagChoices.emblem;emblem++){
      assert.ok(guestOrder({...pledge,flag:{shape,pattern,emblem}},g))
      total++
    }
  assert.equal(total,72)
  for(const flag of [null,{},[],{...pattern,shape:-1},{...pattern,emblem:6},{...pattern,pattern:4},
    {...pattern,shape:2.5},{...pattern,emblem:'1'},{...pattern,seat:1}]){
    assert.ok(!validFlag(flag))
    assert.ok(!guestOrder({...pledge,flag},g))
  }
  assert.ok(!guestOrder({...pledge,banner:-1,flag:pattern},g))
  assert.ok(!j.found(kindIndex.healer,{...pattern,emblem:6}))
  assert.ok(!j.found(-1,pattern))
  assert.equal(j.founding!.flag,undefined)
  const draft={...pattern}
  assert.ok(j.found(kindIndex.healer,draft))
  draft.shape=0
  assert.ok(!g.asCaptain(1,()=>j.found(kindIndex.healer,draft)))
  for(const seat of [0,1] as const){
    const f=g.asCaptain(seat,()=>unpackExpedition(pack(g)))
    assert.deepEqual(kingdomFlag(f.basin!.journey,seat),pattern)
  }
})

test('Solo heraldry survives a campaign save, reload and the next snapshot',async()=>{
  const {j,save}=start()
  assert.ok(j.found(kindIndex.orcHunter,pattern))
  const blob=await save!.write({intel:{},feed:{}})
  const next=(await CampaignSave.read(blob)).save.battle
  assert.deepEqual(kingdomFlag(unpackSolo(pack(next)).basin!.journey,0),pattern)
})
