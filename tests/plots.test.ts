import assert from 'node:assert/strict'
import test from 'node:test'
import { choices, economicPoint, nearEdit, online, plotLimit, structuresAt } from '../src/game/map'
import { CAMPS, neutral, type Vec } from '../src/game/model'
import { cleanInput, pack, unpack } from '../src/game/wire'
import { layout } from '../src/game/rampart'
import { field } from './fixture'

function plotGame(size:40|100|250=40) {
  const fx=field(size,{},'merchant')
  const {b,blue,hero,input,tick}=fx
  b.creatures=[]
  b.sites[0].owner=0
  const move=(p:Vec)=>{
    hero.x=p.x
    hero.y=p.y
    tick(6)
  }
  const confirm=()=>{
    const p=blue.focus
    assert(p)
    input({interact:true,expect:{action:p.action,target:p.target,replaces:p.replaces}})
    tick(6)
  }
  const mark=()=>{
    const id=nearEdit(b,0,hero)
    assert(id>=0)
    input({edit:id})
    tick(6)
    assert.equal(blue.editing,id)
    return id
  }
  return {...fx,move,confirm,mark}
}

for (const size of [40,100,250] as const) {
  test('a full village can replace or remove a building without a windfall at '+size,()=>{
    const {b,blue,game,move,confirm,mark,tick}=plotGame(size)
    const before=game.army.reserves[0], slots=b.buildings.length
    const choose=(action:string)=>{
      const plot=choices(b,0).find(v=>v.action===action && v.target===0)
      assert(plot,action)
      move(plot)
      assert.equal(blue.focus?.action,action)
      confirm()
      tick(60*17)
    }
    choose('barracks')
    const paid=before
    assert.equal(game.army.reserves[0],paid)
    assert.equal(blue.supply.active,1)
    assert(!choices(b,0).some(p=>p.target===0&&p.action==='range'))
    assert.equal(structuresAt(b,0,0).length,1)
    mark()
    choose('range')
    assert(b.has(0,'range'))
    assert.equal(game.army.reserves[0],paid)
    assert.equal(b.buildings.length,slots+1)
    assert.equal(blue.editing,-1)
    assert.equal(b.awards[0].size,1)
    mark()
    assert.equal(blue.focus?.action,'removePlot')
    confirm()
    assert.equal(structuresAt(b,0,0).length,0)
    assert.equal(b.has(0,'range'),false)
    choose('barracks')
    assert.equal(blue.supply.produced,0)
    assert.equal(game.army.reserves[0],paid)
    assert.equal(b.buildings.length,slots+1)
    assert.equal(b.awards[0].size,1)
    assert.equal(unpack(pack(game)).basin!.teams[0].supply.active,1)
  })
}
test('a replacement requires two explicit inputs, a local matching plot, a free worker and ownership',()=>{
  const {game,b,blue,hero,left,mark,move,tick,input,confirm}=plotGame()
  const range=b.land.add(0,0,'range',economicPoint(b.sites[0],1,false,0),true)
  const id=b.buildings.indexOf(range)
  Object.assign(hero,CAMPS[0])
  input({edit:id})
  tick(3)
  assert.equal(blue.editing,-1)
  move(range); mark()
  assert.equal(unpack(pack(game)).basin!.teams[0].editing,id)
  input({interact:true}) // no confirmation payload
  tick(3)
  assert(online(range))
  input({edit:-1})
  tick(3)
  assert.equal(blue.editing,-1)
  mark()
  move(economicPoint(b.sites[0],2,false,0))
  input({interact:true,expect:{action:'barracks',target:0,replaces:id}})
  tick(3)
  assert.equal(blue.note,'changedSite')
  assert(online(range))
  for(const u of left) u.hp=0
  tick(4)
  confirm()
  assert.equal(blue.note,'noCrew')
  assert(online(range))
  b.sites[0].owner=1
  tick(8)
  assert.equal(blue.editing,-1)
  assert(online(range))
  assert.equal(cleanInput({...neutral(),edit:NaN}),null)
  assert.equal(cleanInput({...neutral(),edit:1,interact:true}),null)
  assert.equal(cleanInput({...neutral(),interact:true,expect:{action:'removePlot',target:0,replaces:-1}}),null)
})
test('construction slots open independently of landmark decisions and a contested village cancels editing',()=>{
  const {b,blue,input,move,tick,mark,right}=plotGame()
  assert.deepEqual([0,1,2,3].map(era=>plotLimit(-1,era)),[3,3,3,3])
  for(const site of [0,1,2,4,5]) assert.deepEqual([0,1,2,3].map(era=>plotLimit(site,era)),[1,1,2,2])
  const post=b.land.add(0,0,'tower',economicPoint(b.sites[0],2,false,0),true)
  const can=(k:string)=>choices(b,0).some(p=>p.action===k&&p.target===0)
  blue.points=100
  tick(6)
  assert(can('foundry')&&!can('barracks'))
  input({project:{action:'sanctuary',target:0}})
  tick(110)
  assert(!can('foundry'))
  assert(!can('lodge'))
  assert.equal(blue.primary,'arcane')
  assert.equal(structuresAt(b,0,0).length,1)
  blue.points=162
  tick(6)
  assert(can('barracks'))
  const landmark=b.buildings.find(p=>p.kind==='sanctuary')!
  move(landmark)
  input({edit:b.buildings.indexOf(landmark)})
  tick(6)
  assert.equal(blue.editing,-1)
  move(post)
  mark()
  for(const u of right.slice(0,8)) Object.assign(u,{x:b.sites[0].x, y:b.sites[0].y})
  tick(12)
  assert(b.sites[0].contested)
  assert.equal(blue.editing,-1)
  assert(online(post))
})
test('a gate and its entire attached circuit leave no invisible walls or extra plots after removal',()=>{
  const {b,blue,tick,game,mark,confirm,move}=plotGame()
  blue.points=100
  tick(6)
  const gate=economicPoint(b.sites[0],5,false,0)
  const count=b.buildings.length, plan=layout(0,0)!
  for(let i=0;i<2;i++){
    move(gate)
    assert.equal(blue.focus?.action,'gate')
    confirm()
    tick(1000)
    assert.equal(b.buildings.length,count+plan.edges.length)
    assert.equal(b.buildings.filter(w=>w.kind==='wall'&&online(w)).length,plan.edges.length-plan.gates.length)
    assert.equal(structuresAt(b,0,0).length,1)
    mark();confirm()
    const v=unpack(pack(game)).basin!
    assert.equal(v.buildings.filter(w=>w.vacant).length,plan.edges.length)
    assert.equal(choices(v,0).filter(p=>p.action==='mend'&&p.x===gate.x).length,0)
    for(const delta of [0,63,-63]){
      const p={x:gate.x,y:gate.y+delta}
      const old={...p}
      b.constrain(p,1)
      assert.deepEqual(p,old)
    }
  }
})
