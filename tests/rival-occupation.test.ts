import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Destination, type Kind } from '../src/game/content'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { CAMPS, dist2 } from '../src/game/model'
import { deployTrial } from '../src/game/warTrial'

// Exercise the last approach with real soldiers. Keep the player army just
// west of town until the flag changes, then march it back against survivors.
function invasion(id:number) {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'banners')
  const b=g.basin!,j=b.journey!,town=b.frontier!.towns[id],hero=g.heroes[0]
  assert.equal(town.owner,0)
  j.banners!.order({action:'all'})
  Object.assign(hero,{x:town.x-765,y:town.y})
  g.army.command(hero,'hold',g.tick)
  for(const u of b.units(0))if(u.hp) {
    u.x=hero.x+20*(u.slot%13)
    u.y=hero.y+22*Math.floor(u.slot/13)
  }
  const gate=b.buildings.find(p=>p.site===town.site&&p.kind==='gate'&&p.owner===0)
  const enemy=b.teams[1],muster=enemy.muster!
  enemy.era=3
  enemy.cap=b.fieldLimit(1)
  while(muster.entered<(gate?22:115))b.enlist(b.units(1)[muster.entered++],CAMPS[1])
  const ranks:Kind[]=gate?['shield','knight','ram','armored','healer','ram']:
    ['shield','knight','armored','archer','healer','cavalry']
  const column=b.units(1).filter(u=>u.hp&&!u.group&&!u.duty)
  const at=gate?{x:gate.x+26,y:gate.y}:{x:town.x+190,y:town.y}
  for(const [i,u] of column.entries()){
    u.guard=false
    u.group=3
    b.train(u,ranks[i%ranks.length])
    u.x=at.x+Math.floor(i/13)*20
    u.y=at.y+(i%13-6)*20
  }
  const goal:Destination={x:town.x,y:town.y,site:town.site,post:-1,mission:gate?'attack':'guard'}
  enemy.squads[2]={...goal,start:column.length,left:column.length,center:at,
    state:'march',changed:g.tick,ordered:g.tick}
  g.army.refreshRoster(b)
  const near=()=>column.some(u=>u.hp&&dist2(u,town)<118**2)
  function advance(seconds:number,until?:()=>boolean){
    for(let i=0;i<seconds*60&&!until?.();i++){g.advance();g.fx.length=0}
  }
  function takeAndRecover(){
    advance(24,()=>town.owner===1)
    assert.equal(town.owner,1)
    assert.ok(near())
    assert.ok(j.conquest!.lost.some(t=>t.town===id&&t.flag==='rival'))
    assert.ok(!j.banners!.posts.some(p=>p.town===id))
    const slots=b.units(0).filter(u=>u.hp&&!u.duty).map(u=>u.slot)
    assert.equal(sendFieldOrder(b,0,slots,goal),1)
    advance(30,()=>town.owner===0)
    assert.equal(town.owner,0)
    assert.ok(!j.conquest!.lost.some(t=>t.town===id))
    assert.ok(j.banners!.posts.some(p=>p.town===id))
  }
  return {b,town,gate,column,near,advance,takeAndRecover}
}

test('Rival troops must break into Ashwick and occupy its square. A field army can retake it',()=>{
  const {b,town,gate,advance,takeAndRecover}=invasion(1)
  assert.ok(gate?.hp)
  advance(3)
  assert.ok(gate.hp>0&&gate.hp<gate.max)
  assert.equal(b.sites[town.site].progress,0)
  assert.equal(town.owner,0)
  advance(15,()=>!gate.hp)
  assert.equal(gate.hp,0)
  assert.equal(town.owner,0)
  takeAndRecover()
})

test('A rival column can take Redwake and lose it again without a construction site',()=>{
  const {b,town,column,near,takeAndRecover}=invasion(0)
  assert.equal(town.site,-1)
  assert.ok(column.length>100)
  assert.ok(!near())
  takeAndRecover()
  assert.equal(b.wilderness[town.wild].owner,0)
})
