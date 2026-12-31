import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { fieldRoster, sendFieldOrder } from '../src/game/fieldCommand'
import { dist2 } from '../src/game/model'
import { pack, unpackSolo } from '../src/game/wire'

function settlement(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,h=g.heroes[0],f=b.frontier!,j=b.journey!,army=j.banners!,troops=b.units(0)
  Object.assign(f.view.rescue!,{phase:'waiting',x:h.x,y:h.y})
  assert.ok(f.roadsfolk!.acceptEscort())
  const [aldric,mara]=f.view.fellowship!,u=troops[aldric.index]
  function claim(id:number){
    const t=f.towns[id]
    if(t.site>=0)b.land.occupy(t.site,0)
    else b.wilderness[t.wild].owner=0
    Object.assign(t,{owner:0,orcs:0})
    return t
  }
  const t=claim(1)
  j.seat=t.id
  const appoint=(slot:number,town=t.id)=>army.order({action:'captain',town,slot})
  const add=()=>{
    assert.ok(j.join(t,'shield'))
    return troops[b.teams[0].muster!.entered-1]
  }
  return {g,b,j,h,f,t,army,troops,aldric,mara,u,claim,appoint,add}
}

test('The rescued companion rides to the hall and leaves the active party. Recall restores their earned rank',()=>{
  const {g,h,j,t,army,aldric,u,mara,appoint}=settlement()
  const serial=u.serial
  mara.rank=1
  Object.assign(u,{x:t.x,y:t.y+230})
  assert.equal(aldric.rank,0)
  assert.ok(appoint(aldric.index))
  assert.equal(aldric.rank,2)
  assert.equal(army.party,1)
  assert.equal(army.available,0)
  assert.equal(army.captainHome(u),t)
  assert.ok(!fieldRoster(unpackSolo(pack(g)),0).includes(u.slot))
  const hall=j.stewards![0],gap=dist2(hall,u)
  for(let n=0;n<240;n++){g.advance();g.fx.length=0}
  assert.equal(hall.state,'working')
  assert.ok(dist2(u,hall)<gap && dist2(u,t)<325**2)
  assert.equal(mara.rank,1)
  assert.equal(aldric.trained,0)
  assert.ok(appoint(-1))
  assert.equal(hall.state,'vacant')
  assert.equal(aldric.rank,0)
  assert.equal(army.target(u),undefined)
  assert.ok(fieldRoster(unpackSolo(pack(g)),0).includes(u.slot))
  const distance=dist2(u,h)
  for(let n=0;n<120;n++){g.advance();g.fx.length=0}
  assert.ok(dist2(h,u)<distance)
  assert.equal(u.serial,serial)
})

test('A normal call or map order leaves the captain in charge. All-in and stand-down change that same soldier’s orders',()=>{
  const {b,h,t,j,army,u,add,appoint}=settlement()
  for(let n=0;n<4;n++)army.post(add(),t.id)
  assert.ok(appoint(u.slot))
  const ready=army.available
  assert.ok(ready>0)
  assert.ok(army.order({action:'call'}))
  assert.equal(army.marching+army.joined,ready)
  assert.ok(army.stationed(u))
  const guard={x:h.x,y:h.y,mission:'guard' as const,site:-1,post:-1}
  assert.equal(sendFieldOrder(b,0,[u.slot],guard),'empty')
  assert.ok(army.order({action:'rally',point:h}))
  assert.ok(army.stationed(u))
  assert.ok(army.order({action:'all'}))
  j.stewardService!.advance()
  assert.equal(j.stewards![0].state,'away')
  assert.ok(!army.stationed(u))
  assert.equal(sendFieldOrder(b,0,[u.slot],guard),1)
  assert.ok(army.order({action:'home'}))
  assert.equal(u.group,0)
  assert.ok(army.stationed(u))
  assert.ok(army.target(u))
})

test('Direct transfers, replacements and occupation never leave a phantom appointment',()=>{
  const {t,army,j,aldric,mara,u,claim,appoint,add,troops}=settlement()
  const other=claim(0)
  aldric.rank=1
  assert.ok(appoint(u.slot))
  assert.equal(appoint(add().slot),false)
  assert.equal(army.captainHome(u),t)
  assert.ok(appoint(u.slot,other.id))
  assert.equal(army.captainHome(u),other)
  assert.equal(j.stewards![0].state,'vacant')
  assert.ok(appoint(mara.index,other.id))
  assert.equal(army.posted(u),false)
  assert.equal(aldric.rank,1)
  assert.equal(mara.rank,2)
  const archer=troops[mara.index]
  assert.equal(army.captainHome(archer),other)
  other.owner=1
  army.refresh()
  j.stewardService!.advance()
  assert.equal(army.posted(archer),false)
  assert.equal(mara.rank,0)
  assert.equal(j.stewards![1].state,'lost')
  assert.equal(appoint(u.slot,other.id),false)
})

test('A wounded captain recovers in their own settlement unless the player recalls them',()=>{
  const {b,g,j,h,t,army,u,f,aldric,appoint}=settlement()
  assert.ok(appoint(u.slot))
  const serial=u.serial
  for(const recall of [false,true]){
    b.fight.hurt(u,1000,h)
    f.roadsfolk!.advance()
    army.refresh()
    j.stewardService!.advance()
    assert.ok(aldric.down>g.tick)
    assert.equal(j.stewards![0].state,'wounded')
    assert.equal(army.posts.find(p=>p.town===t.id)?.captainSlot,u.slot)
    if(recall)assert.ok(appoint(-1))
    g.tick=aldric.down
    f.roadsfolk!.advance()
    army.refresh()
    assert.ok(u.hp && !aldric.down)
    assert.equal(u.serial,serial)
    assert.equal(army.stationed(u),!recall)
    assert.ok(dist2(u,recall?h:t)<100**2)
    u.coveredUntil=undefined
  }
})
