import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { enableInitiative } from '../src/game/initiative'
import { RivalCampaign } from '../src/game/rivalCampaign'
import { rivalOptions } from '../src/game/rivalRelief'
import { deployTrial } from '../src/game/warTrial'

test('Vaska needs sightings of the garrison before and after it leaves to exploit a second front',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'westforge')
  const b=g.basin!,v=b.journey!.conquest!.rival!,state=enableInitiative(b)
  const [red,ash]=b.frontier!.towns,scout=g.heroes[1],campaign=new RivalCampaign(b)
  // Use the checkpoint for its roster, then apply the ordinary Solo clock,
  // invasion costs and rule against piling onto an existing attack.
  v.trial=false
  g.tick=3*DAY_SECONDS*60
  v.next=g.tick+3000
  ash.danger=true
  const guard=b.units(0).filter(u=>u.hp&&!u.group).slice(-12)
  const observe=()=>{
    b.survey[1].refresh(b,1)
    rivalOptions(b,v)
    return state.sightings?.[red.id]
  }
  const away={x:scout.x,y:scout.y},post={x:red.x+270,y:red.y}
  Object.assign(scout,post)
  assert.equal(observe()?.open,undefined)
  for(const u of guard)Object.assign(u,{x:red.x,y:red.y})
  assert.equal(observe()?.strength,guard.length)
  Object.assign(scout,away)
  for(const u of guard)Object.assign(u,{x:ash.x,y:ash.y})
  g.tick+=60
  assert.equal(observe()?.open,undefined)
  assert.equal(campaign.advance(),undefined)
  assert.ok(v.mobilize>0)
  Object.assign(scout,post)
  for(const u of guard.slice(0,9))Object.assign(u,{x:red.x,y:red.y})
  g.tick+=60
  assert.equal(observe()?.open,undefined)
  for(const u of guard.slice(5,9))Object.assign(u,{x:ash.x,y:ash.y})
  g.tick+=60
  assert.equal(observe()?.open,g.tick)
  const march=campaign.advance()
  assert.equal(march?.town,red.id)
  assert.equal(march?.stage,'muster')
  assert.ok(march!.count>0)
})
