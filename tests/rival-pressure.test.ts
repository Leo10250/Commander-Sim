import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { DAY_SECONDS } from '../src/game/campaignTime'
import { defaultPlan } from '../src/game/content'
import { CAMPS, dist2, neutral } from '../src/game/model'
import { RivalCampaign } from '../src/game/rivalCampaign'
import { advanceRivalEconomy } from '../src/game/rivalEconomy'
import { RivalLevy } from '../src/game/rivalLevy'

function kingdom(count:number,shared=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,borderlands:true,
    expedition:shared?true:undefined,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  for(let n=0;n<6;n++)g.advance()
  const home=towns.find(t=>t.site===1)!
  const target=towns.find(t=>t.site===0)!
  b.land.occupy(home.site,1)
  b.land.occupy(target.site,0)
  home.owner=1
  target.owner=0
  j.founded=true
  j.foundedAt=g.tick
  j.beginCampaign()
  if(count)new RivalLevy(b).seed(count)
  g.tick=2*DAY_SECONDS*60
  advanceRivalEconomy(b)
  const war=j.conquest!,v=war.rival!,campaign=new RivalCampaign(b)
  const drive=()=>war.invasion=campaign.advance()
  return {b,g,v,home,target,drive}
}

test('a depleted king protects a threatened supplier and yields to a real home alarm',()=>{
  const {b,g,home}=kingdom(0)
  home.danger=true
  assert.equal(b.practice.order(neutral()),home)
  g.tick+=60
  b.teams[1].alarmUntil=g.tick+480
  assert.deepEqual(b.practice.order(neutral()),CAMPS[1])
})

for(const shared of [false,true])test((shared?'shared':'solo')+' · the king follows the paid column, not a second siege',()=>{
  const {b,g,v,drive}=kingdom(90,shared)
  const food=v.food,before=b.units(1).filter(u=>u.hp).map(u=>u.serial)
  const r=drive()!
  assert.equal(r.stage,'muster')
  assert.equal(food-v.food,Math.ceil(r.count/8))
  assert.deepEqual(b.units(1).filter(u=>u.hp).map(u=>u.serial),before)
  const q=b.teams[1].squads[2]!
  assert.equal(dist2(b.practice.order(neutral()),q),0)
  for(const u of b.units(1))if(u.group===3)Object.assign(u,{x:q.x,y:q.y})
  for(let i=0;i<180;i++){
    g.tick+=6
    drive()
  }
  assert.equal(r.stage,'march')
  assert.ok(dist2(q.center,q)>500**2)
  assert.equal(dist2(b.practice.order(neutral()),q.center),0)
})

test('a lost rally costs food, can regroup after two drafts and still needs a safe camp and supplies',()=>{
  const {b,g,v,drive,home}=kingdom(100)
  v.food=20
  const first=drive()!
  assert.equal(first.stage,'muster')
  const paid=v.food
  assert.ok(paid<20)
  home.owner=-1
  g.tick+=60
  assert.equal(drive()!.stage,'withdraw')
  assert.equal(v.food,paid)
  const retry=g.tick+2*v.period
  g.tick=retry-60
  assert.equal(drive(),undefined)
  g.tick=retry
  b.teams[1].alarmUntil=g.tick+60
  assert.equal(drive(),undefined)
  g.tick+=60
  v.food=0
  assert.equal(drive(),undefined)
  g.tick+=60
  v.food=12
  const second=drive()!
  assert.equal(second.stage,'muster')
  assert.equal(v.food,12-Math.ceil(second.count/8))
})
