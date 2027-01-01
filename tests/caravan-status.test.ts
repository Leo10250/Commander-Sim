import assert from 'node:assert/strict'
import test from 'node:test'
import type { Frame } from '../src/game/model'
import type { Merchant, PrincesView } from '../src/game/princes'
import { foreignCaravan, raidTarget } from '../src/view/caravanStatus'
import type { FieldAction } from '../src/view/fieldActions'
import { highwayChoices } from '../src/view/highwayChoices'

function road(distance=30){
  const w:Merchant={id:0,name:'Darya',from:0,to:1,x:900,y:400,dir:0,kind:'trade',load:1,
    good:'glass',tier:1,purse:5,sales:1,wait:0,guards:[86]}
  const princes:PrincesView={merchants:[w],markets:[]}
  const towns=[{id:0,site:0,owner:-1,culture:'orchard'},{id:1,site:-1,wild:0,owner:-1}]
  const hero={x:w.x+distance,y:w.y,hp:100,slot:-1}
  const f={tick:100,outcome:null,heroes:[hero],armies:[[],[]],basin:{
    sites:[{owner:-1}],wilderness:[{owner:-1}],frontier:{towns,wagons:[]},
    buildings:[],teams:[{explored:'_'.repeat(180)},{}],
    journey:{opening:{},founded:false,dragon:{},discoveries:[],wealth:{princes}},
  }} as unknown as Frame
  const offer=()=>{
    const actions:FieldAction[]=[]
    highwayChoices(f,actions)
    return actions.some(a=>a.id.startsWith('raid/'))
  }
  return {w,f,princes,offer}
}

test('The clasp is visible before interaction range and disappears in explored fog',()=>{
  const near=road(),far=road(300),hidden=road(900)
  assert.ok(raidTarget(near.f,near.w)&&near.offer())
  assert.ok(raidTarget(far.f,far.w)&&!far.offer())
  assert.ok(!foreignCaravan(hidden.f,hidden.w)&&!raidTarget(hidden.f,hidden.w))
})

test('Protected foreign loads keep the guild colours without a clasp or raid action',()=>{
  for(const state of [{contract:0},{traded:{sold:true}},{traded:{bought:true}},{hiring:true},
    {good:'quiver'},{grab:{id:1,at:80}},{challenged:true},{load:0},{requested:true}]){
    const {w,f,offer}=road()
    Object.assign(w,state)
    assert.ok(foreignCaravan(f,w))
    assert.ok(!raidTarget(f,w)&&!offer())
  }
})

test('Both physical flags and the current captain count before the town ledger catches up',()=>{
  const {w,f,princes,offer}=road()
  const b=f.basin!,j=b.journey!
  b.sites[0].owner=0
  assert.ok(!foreignCaravan(f,w)&&!offer())
  b.sites[0].owner=-1
  w.origin=1
  b.wilderness![0].owner=0
  assert.ok(!foreignCaravan(f,w)&&!offer())
  b.wilderness![0].owner=-1
  j.realms={captain:1,mode:'war',otherTowns:[0]} as typeof j.realms
  assert.ok(!foreignCaravan(f,w)&&!offer())
  j.realms!.otherTowns=[]
  princes.raids=[{id:3,merchant:1,captain:0,at:90,from:0,town:1,cargo:'fruit',guards:[]}]
  assert.ok(raidTarget(f,w)&&offer())
  princes.raids[0].captain=1
  assert.ok(!raidTarget(f,w)&&!offer())
})
