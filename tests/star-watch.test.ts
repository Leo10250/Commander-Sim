import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { starOrder, type StarOrder } from '../src/game/starAge'
import { changePart, type TownFort } from '../src/game/starFort'
import { advanceGuard } from '../src/game/starGuard'
import { deployTrial } from '../src/game/warTrial'

function start(){
  const game=new Battle(40,1,{
    seed:351,growth:true,opening:true,adventure:true,staged:true,plans:[defaultPlan(),defaultPlan()],
  },true)
  const step=deployTrial(game,'starAge',undefined,{
    street:true,auto:false,consent:false,construction:true,defense:true,network:true,forts:true,
  })
  if(typeof step!=='function')throw Error('missing trial')
  const b=game.basin!,v=b.starAge!,w=v.works!,d=w.defense!
  const [seat,ash,forge]=v.forts!.towns
  const order=(command:StarOrder)=>starOrder(b,command)
  const run=(ticks=1)=>{for(let i=0;i<ticks;i++){game.advance(true);step()}}
  const dispatch=(t:TownFort)=>b.teams[0].squads[t.guard.id-1]!
  return {game,b,v,w,d,seat,ash,forge,order,run,dispatch}
}

test('the two local watches do not borrow the royal company or one another’s captain',()=>{
  const {b,v,d,seat,ash,forge,order,run}=start()
  assert.equal(seat.guard,d.guard)
  assert.equal(seat.guard.count,0)
  assert.notEqual(ash.guard.id,forge.guard.id)
  for(const town of [ash,forge]){
    const g=town.guard
    assert.equal(g.posted,2)
    assert.equal(g.captain,undefined)
    assert.equal(g.mode,'hold')
    const soldiers=g.slots.map(slot=>b.units(0)[slot])
    assert.deepEqual(soldiers.map(u=>u.kind),['shield','archer'])
    assert.ok(soldiers.every(u=>u.group===g.id && dist2(u,town)<500**2))
  }
  const homeCompany=seat.guard.available
  assert.ok(homeCompany>=4)
  order('fort:guard:1:captain')
  order('fort:guard:12:patrol')
  order('guard:2')
  assert.equal(seat.guard.count,2)
  assert.equal(ash.guard.mode,'hold')
  assert.ok(ash.guard.captain)
  assert.equal(forge.guard.mode,'patrol')
  assert.equal(forge.guard.captain,undefined)
  assert.equal(new Set(v.forts!.towns.flatMap(t=>t.guard.serials)).size,6)
  order('fort:guard:0:release')
  assert.equal(seat.guard.available,homeCompany)
  order('realm')
  run(2)
  const expedition=v.quest.group
  assert.ok(expedition)
  assert.ok(v.forts!.towns.every(t=>t.guard.serials.every(s=>!expedition.serials.includes(s))))
  // All three field orders are spoken for. A fourth cannot replace a watch.
  order('fort:guard:0:2')
  assert.equal(seat.guard.count,0)
  assert.equal(seat.guard.available,0)
  assert.equal(v.quest.group,expedition)
  order('fort:guard:1:release')
  assert.equal(ash.guard.count,0)
  assert.equal(ash.guard.captain,undefined)
  assert.equal(forge.guard.count,2)
})

test('an alarm redirects only the watch in the targeted town, including an angled wall',()=>{
  const {v,ash,forge,dispatch,order,run}=start()
  const part=forge.parts.find(p=>!p.gate && p.nx && p.ny)!
  const other={x:dispatch(ash).x,y:dispatch(ash).y}
  order(`fort:raid:${forge.id}:${part.index}`)
  run()
  assert.equal(v.forts!.focus,forge.id)
  assert.equal(dist2(other,dispatch(ash)),0)
  const q=dispatch(forge)
  const dx=q.x-part.x,dy=q.y-part.y
  assert.ok(dx*part.nx+dy*part.ny>0 && dist2(part,q)<110**2)
  assert.ok(Math.abs(dx*part.dx+dy*part.dy)<1)
  run(240)
  assert.equal(forge.guard.posted,2)
})

test('a captain rallies at the breach, holds there, then intercepts the intruder on patrol orders',()=>{
  const {b,v,w,d,ash,forge,game,order,run,dispatch}=start()
  const part=ash.parts.find(p=>p.gate&&p.built)!
  const watch=ash.guard
  changePart(b,v,ash,part,1)
  order('fort:guard:1:captain')
  order('fort:guard:12:captain')
  order(`fort:raid:${ash.id}:${part.index}`)
  for(let i=0;i<900&&!d.battle?.breach;i++)run()
  assert.ok(d.battle?.breach)
  const enemy=b.creatures.find(m=>w.raiders.includes(m.id)&&m.hp)!
  run()
  assert.equal(watch.rallyAt,game.tick)
  assert.equal(d.battle.rally,true)
  assert.equal(forge.guard.rallyAt,undefined)
  assert.equal(b.wild.free(enemy),false)
  enemy.x=part.x+part.nx*160
  enemy.y=part.y+part.ny*160
  advanceGuard(b,v)
  assert.ok(dist2(dispatch(ash),part)<110**2)
  assert.ok(dist2(dispatch(ash),enemy)>50**2)
  order('fort:guard:1:patrol')
  advanceGuard(b,v)
  assert.equal(dist2(dispatch(ash),enemy),0)
  assert.equal(w.log.filter(e=>e.event==='rally').length,1)
})
