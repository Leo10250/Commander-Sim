import assert from 'node:assert/strict'
import test from 'node:test'
import { guestOrder } from '../src/game/adventureOrders'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { TOOL_REACH } from '../src/game/estateRules'
import { estateOrder } from '../src/game/estates'
import { landmarks, obstaclesNear, type Landmark } from '../src/game/landscape'
import { pack, unpackSolo, unpackExpedition } from '../src/game/wire'
import { nearbyWork } from '../src/view/nearbyWork'
import type { FieldAction } from '../src/view/fieldActions'

function scene(expedition=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:expedition||undefined,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,o=j.opening!
  function approach(p:Landmark){
    const h=g.heroes[0]
    h.x=p.x-p.r-22
    h.y=p.y
    b.survey[0].refresh(b,0)
  }
  function choices(lead?:string){
    const f=(expedition?unpackExpedition:unpackSolo)(pack(g)),local:FieldAction[]=[]
    nearbyWork(f,local,lead)
    return local
  }
  function extract(p:Landmark){
    const id='extract/'+p.id,cmd=choices(id).find(x=>x.id===id)?.message
    assert.ok(cmd?.type==='estate'&&cmd.order.action==='extract')
    return cmd.order
  }
  return {g,b,j,o,approach,choices,extract}
}

test('F names one exact visible tree or rock, never a combat action or a neighbouring node',()=>{
  const {g,b,o,j,approach,choices,extract}=scene()
  const tree=landmarks().find(p=>p.kind==='tree')!
  const rock=landmarks().find(p=>p.kind==='rock')!
  approach(tree)
  const cmd=extract(tree)
  assert.ok(!estateOrder(b,{...cmd,kind:'rock'}))
  approach(rock)
  assert.ok(!estateOrder(b,cmd))
  approach(tree)
  assert.ok(estateOrder(b,cmd))
  assert.ok(!estateOrder(b,cmd))
  assert.ok(!obstaclesNear(g.heroes[0],TOOL_REACH).includes(tree))
  assert.ok(j.road!.timber)
  assert.equal(g.heroes[0].act,'idle')
  approach(rock)
  const mine=extract(rock)
  assert.ok(estateOrder(b,mine))
  assert.deepEqual(o.estate!.pack,{timber:1,steel:1})
  assert.ok(!choices().some(a=>a.id==='extract/'+rock.id))
  assert.ok(!estateOrder(b,{...mine,serial:2}))
  g.tick+=24*60
  assert.ok(estateOrder(b,extract(rock)))
  const next=landmarks().find(p=>p.kind==='tree')!
  approach(next)
  const cut=extract(next)
  o.estate!.pack={timber:80}
  assert.ok(choices().some(a=>a.id==='extract/'+next.id))
  assert.ok(estateOrder(b,cut))
  assert.equal(o.estate!.pack.timber,81)
  assert.ok(!landmarks().includes(next))
  assert.ok(!choices().some(a=>a.id==='pack'))
})

test('Guest collection is admitted only for a valid landmark and credited to the acting captain',()=>{
  const {g,b,o,approach,extract}=scene(true)
  const tree=landmarks().find(p=>p.kind==='tree')!
  const cmd=g.asCaptain(1,()=>{approach(tree);return extract(tree)})
  assert.ok(guestOrder({type:'estate',round:g.round,order:cmd},g))
  assert.ok(!guestOrder({type:'estate',round:g.round,order:{...cmd,id:1.5}},g))
  assert.ok(!guestOrder({type:'estate',round:g.round,order:{...cmd,kind:'rock'}},g))
  assert.ok(!estateOrder(b,cmd))
  g.asCaptain(1,()=>{
    assert.ok(estateOrder(b,cmd))
    assert.equal(o.estate!.pack.timber,1)
  })
  assert.deepEqual(o.estate!.pack,{})
  approach(tree)
  assert.ok(!estateOrder(b,cmd))
})
