import assert from 'node:assert/strict'
import test from 'node:test'
import { ECONOMY, MILESTONES } from '../src/game/content'
import { SETTLEMENTS } from '../src/game/kingdom'
import { choices, economicPoint, expectPlot, nearEdit, online, plotLimit, structuresAt, worksOrder } from '../src/game/map'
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
    input({interact:true,expect:expectPlot(b,p)})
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
    const {b,blue,game,left,move,confirm,mark,tick}=plotGame(size)
    const before=game.army.reserves[0], slots=b.buildings.length
    // A local worker keeps the construction check independent of the distance from camp.
    const worker=left.find(u=>b.land.available(u))
    assert(worker)
    Object.assign(worker,{x:b.sites[0].x,y:b.sites[0].y})
    const choose=(action:'training'|'barracks')=>{
      const plot=choices(b,0).find(v=>v.action===action && v.target===0)
      assert(plot,action)
      move(plot)
      assert.equal(blue.focus?.action,action)
      confirm()
      const [post]=structuresAt(b,0,0)
      assert.equal(post.kind,action)
      assert(post.worker>=0)
      for(let i=0;i<60*17 && !online(post);i++)tick()
      assert(online(post))
      assert.equal(game.army.reserves[0],before)
      assert.equal(b.buildings.length,slots+1)
      // Survey and town growth have their own rewards, separate from the plot's lifetime credit.
      assert.deepEqual([...b.awards[0]].filter(k=>k.startsWith('build')),['build'+slots])
      assert.equal(left.reduce((sum,u)=>sum+u.merit,0),1)
    }
    choose('training')
    assert.equal(blue.supply.active,1)
    assert(!choices(b,0).some(p=>p.target===0&&p.action==='barracks'))
    assert.equal(structuresAt(b,0,0).length,1)
    assert.equal(mark(),slots)
    choose('barracks')
    assert(b.has(0,'barracks'))
    assert(b.arms.sheltered(0,b.sites[0]))
    assert.equal(blue.supply.active,0)
    assert.equal(blue.editing,-1)
    assert.equal(mark(),slots)
    assert.equal(blue.focus?.action,'removePlot')
    confirm()
    assert.equal(structuresAt(b,0,0).length,0)
    assert.equal(b.has(0,'barracks'),false)
    assert(!b.arms.sheltered(0,b.sites[0]))
    choose('training')
    assert.equal(blue.supply.produced,0)
    assert.equal(unpack(pack(game)).basin!.teams[0].supply.active,1)
  })
}
test('a replacement requires two explicit inputs, a local matching plot, a free worker and ownership',()=>{
  const {game,b,blue,hero,left,mark,move,tick,input,confirm}=plotGame()
  const smith=b.land.add(0,0,'smith',economicPoint(b.sites[0],ECONOMY.indexOf('smith'),false,0),true)
  const id=b.buildings.indexOf(smith)
  Object.assign(hero,CAMPS[0])
  input({edit:id})
  tick(3)
  assert.equal(blue.editing,-1)
  move(smith); mark()
  assert.equal(unpack(pack(game)).basin!.teams[0].editing,id)
  input({interact:true}) // no confirmation payload
  tick(3)
  assert(online(smith))
  input({edit:-1})
  tick(3)
  assert.equal(blue.editing,-1)
  mark()
  move(economicPoint(b.sites[0],ECONOMY.indexOf('tower'),false,0))
  input({interact:true,expect:{action:'barracks',target:0,replaces:id}})
  tick(3)
  assert.equal(blue.note,'changedSite')
  assert(online(smith))
  for(const u of left) u.hp=0
  tick(4)
  confirm()
  assert.equal(blue.note,'noCrew')
  assert(online(smith))
  b.sites[0].owner=1
  tick(8)
  assert.equal(blue.editing,-1)
  assert(online(smith))
  assert.equal(cleanInput({...neutral(),edit:NaN}),null)
  assert.equal(cleanInput({...neutral(),edit:1,interact:true}),null)
  assert.equal(cleanInput({...neutral(),interact:true,expect:{action:'removePlot',target:0,replaces:-1}}),null)
})
test('construction slots open independently of civilization decisions and a contested village cancels editing',()=>{
  const {b,blue,input,move,tick,mark,right}=plotGame()
  assert.deepEqual([0,1,2,3].map(era=>plotLimit(-1,era)),[3,3,3,3])
  for(const site of [0,1,2,4,5]) assert.deepEqual([0,1,2,3].map(era=>plotLimit(site,era)),[1,1,2,2])
  const post=b.land.add(0,0,'tower',economicPoint(b.sites[0],ECONOMY.indexOf('tower'),false,0),true)
  const can=(k:string)=>choices(b,0).some(p=>p.action===k&&p.target===0)
  blue.points=MILESTONES[1]
  tick(6)
  assert.equal(blue.era,1)
  assert(!can('foundry')&&!can('barracks'))
  input({lineage:'arcane'})
  tick(110)
  assert(!can('foundry'))
  assert(!can('lodge'))
  assert.equal(blue.primary,'arcane')
  assert.equal(structuresAt(b,0,0).length,1)
  blue.points=MILESTONES[2]
  tick(6)
  assert.equal(blue.era,2)
  assert(can('barracks'))
  assert(!b.buildings.some(p=>p.kind==='sanctuary'))
  input({lineage:'magic'})
  tick(2)
  assert.equal(blue.path,'magic')
  assert(can('barracks'))
  move(post)
  mark()
  for(const u of right.slice(0,8)) Object.assign(u,{x:b.sites[0].x, y:b.sites[0].y})
  tick(12)
  assert(b.sites[0].contested)
  assert.equal(blue.editing,-1)
  assert(online(post))
})
test('a gate and its entire attached circuit leave no invisible walls or extra plots after removal',()=>{
  const {b,red,tick,game}=plotGame()
  const site=b.sites[1], plan=layout(1,1)!, count=b.buildings.length
  Object.assign(site,{owner:1,prosperity:SETTLEMENTS[2]})
  const pad=economicPoint(site,ECONOMY.indexOf('tower'),false,1)
  for(let i=0;i<2;i++){
    // A mature town gets an automatic circuit, independent of its one workshop slot.
    const tower=b.land.add(1,1,'tower',pad,true)
    tick(60)
    assert.equal(b.buildings.length,count+1+plan.edges.length)
    const ring=b.buildings.filter(p=>p.site===1&&p.span!==undefined)
    assert.equal(ring.filter(w=>w.kind==='wall'&&online(w)).length,plan.edges.length-plan.gates.length)
    assert.equal(ring.filter(w=>w.kind==='gate'&&online(w)).length,plan.gates.length)
    assert.deepEqual(structuresAt(b,1,1),[tower])
    const gate=ring.find(w=>w.span===0)!
    assert.equal(nearEdit(b,1,gate),-1)
    b.land.request(1,worksOrder(b,1,'removePlot',b.buildings.indexOf(gate)))
    assert.equal(red.note,'changedSite')
    b.land.request(1,worksOrder(b,1,'removePlot',b.buildings.indexOf(tower)))
    assert.equal(structuresAt(b,1,1).length,0)
    assert(ring.every(online))
    for(const {x,y} of plan.edges){
      const p={x,y}
      b.constrain(p,0)
      assert.notDeepEqual(p,{x,y})
    }
    // The defeated army's surrender removes every section, including its other gates.
    b.land.surrender()
    const v=unpack(pack(game,1)).basin!
    assert.equal(v.buildings.filter(w=>w.site===1&&w.span!==undefined&&w.vacant).length,plan.edges.length)
    assert(!choices(v,1).some(p=>p.action==='mend'&&v.buildings[p.target].site===1))
    for(const {x,y} of plan.edges){
      const p={x,y}
      b.constrain(p,0)
      assert.deepEqual(p,{x,y})
    }
  }
})
