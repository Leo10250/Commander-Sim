import assert from 'node:assert/strict'
import test from 'node:test'
import { atlas, configureWorld, travelFactor } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { advanceWagon, installKingsRoad, linkRoad, placeWagon, roadLength, roadPoint, trunk } from '../src/game/kingsRoad'
import { obstaclesNear } from '../src/game/landscape'
import { isWater } from '../src/game/map'
import { MID, dist2 } from '../src/game/model'
import { layout } from '../src/game/rampart'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackSolo } from '../src/game/wire'

const newWorld=(seed:number)=>new Battle(40,1,{
  seed,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]
},true).basin!.frontier!

test('Same-seed campaigns and legacy adventures share roads but use their own walls on the worker and wire',()=>{
  const scenario:Scenario={seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]}
  const campaign=new Battle(40,1,{...scenario,opening:true},true)
  const road=trunk()!,outer=layout(0,0,true)!,inner=layout(0,0,false)!
  assert.equal(layout(0,0),outer)
  const campaignFrame=pack(campaign)
  const adventure=new Battle(40,1,scenario,true)
  assert.equal(layout(0,0),inner)
  assert.deepEqual(trunk(),road)
  const adventureFrame=pack(adventure)
  unpackSolo(campaignFrame)
  assert.equal(layout(0,0),outer)
  unpackSolo(adventureFrame)
  assert.equal(layout(0,0),inner)
})

test('The worker and renderer paint the same gate-to-gate wagon roads, including the new bridge',()=>{
  const f=newWorld(351)
  assert.ok(trunk())
  for(const [from,to] of f.roads){
    const road=linkRoad(from,to)
    for(const id of [from,to]){
      const t=f.towns[id]
      if(t.site>=0)assert.ok(layout(t.site,0)!.gates.some(g=>road.some(p=>!dist2(g,p))))
    }
    for(let i=0;i<roadLength(from,to)!;i+=23){
      const p=roadPoint(road,i)
      assert.ok(!isWater(p,false))
      assert.equal(travelFactor(p),1.16)
      assert.equal(obstaclesNear(p,6).length,0)
    }
  }
  const before=structuredClone(atlas.trails)
  configureWorld(3)
  configureWorld(351)
  wildPlaces()
  installKingsRoad(structuredClone(f.towns),structuredClone(f.roads))
  assert.deepEqual(atlas.trails,before)
})

test('A wagon already on the deck backs up to the fork and takes the high causeway from either bank',()=>{
  const f=newWorld(351)
  const {from,to,mid,length,bridge,alternate}=trunk()!
  const load=f.wagons.find(w=>w.from===from&&w.to===to)!
  for(const reverse of [false,true]){
    const w=reverse?{...load,from:to,to:from}:load
    placeWagon(w,(reverse?length-mid:mid)-55)
    const gaps=[{y:bridge}]
    let crossed=false
    for(let i=0;i<1200&&dist2(w,f.towns[w.to])>9**2;i++){
      const last={...w}
      assert.ok(advanceWagon(w,8.3,gaps))
      assert.ok(dist2(w,last)<8.31**2)
      if(!i)assert.ok(Math.abs(w.x-MID.x)>55)
      assert.ok(!isWater(w,false))
      assert.equal(travelFactor(w),1.16)
      if(Math.abs(w.x-MID.x)<10){
        assert.equal(w.y,alternate)
        crossed=true
      }
    }
    assert.ok(crossed&&dist2(w,f.towns[w.to])<=9**2)
  }
})
