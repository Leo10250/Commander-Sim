import assert from 'node:assert/strict'
import test from 'node:test'
import { atlas, configureWorld, inWoods, travelFactor } from '../src/game/atlas'
import { CAMPS, FIELD, MID, SIDES, dist2, sign } from '../src/game/model'
import { CROSSINGS, PIERS, economicPoint, isWater, makeSites, stronghold, waypoint } from '../src/game/map'
import { inside, layout } from '../src/game/rampart'
import { ECONOMY } from '../src/game/content'
import { householdDoor } from '../src/view/homestead'
import { wagonRoad } from '../src/view/wagonRoads'

test('recreating the same seed preserves the full landscape and produces fresh neutral sites',()=>{
  const survey=(seed:number)=>{
    const sites = makeSites(seed)
    const record = JSON.stringify([CAMPS,MID,sites,atlas.trails,atlas.groves,PIERS,CROSSINGS])
    sites[0].owner=1
    assert.equal(atlas.sites[0].owner,-1)
    return record
  }
  const original=survey(0xfba24591)
  assert.notEqual(survey(1),original)
  assert.equal(survey(0xfba24591), original)
})

test('procedural homelands have dry build sites, reachable crossings and unclaimed relics',()=>{
  const types = new Set<string>()
  for(let seed=0;seed<90;seed++){
    configureWorld(seed)
    types.add(atlas.biome)
    assert(dist2(CAMPS[0],CAMPS[1])>4850**2)
    assert(CROSSINGS.includes(MID.y))
    const towns = [-1,0,1,2,4,5]
    for(const s of SIDES){
      assert(atlas.sites.some(p=>(p.x<MID.x)===(s===0) && ['shrine','ruins'].includes(p.name)))
      const c=CAMPS[s]
      assert.equal(travelFactor(c),1.16)
      assert(!inWoods({x:c.x+sign(s)*170,y:c.y}))
      for(const name of ['yard','bastion'] as const) assert(inside(layout(-1,s)!,stronghold(s,name)))
      for(const id of towns){
        const center = id===-1 ? c : atlas.sites[id]
        const circuit = layout(id,s)!
        assert(inside(circuit,center))
        for(const section of circuit.edges){
          assert(section.a.x>34 && section.a.x<FIELD.width-34 && section.a.y>34 && section.a.y<FIELD.height-34)
          assert(!isWater(section,false))
        }
        for(const [i,k] of ECONOMY.entries()) {
          if(id===2&&k!=='gate'&&k!=='tower')continue
          const p=economicPoint(center,i,id===-1,s)
          if(k==='gate')assert.equal(dist2(circuit.edges[0],p),0)
          else assert(inside(circuit,p),seed+' '+id+' '+k)
          assert(!isWater(p,false))
        }
      }
    }
    for(const p of atlas.sites){
      assert(!isWater(p,false))
      if(p.name==='wagon') for(const s of SIDES){
        const route=wagonRoad(p).home[s]
        assert.equal(dist2(route.stops.at(-1)!,householdDoor(s)),0)
        for(const q of route.stops)assert(!isWater(q,false))
      }
    }
    const at={...CAMPS[0]}, target=CAMPS[1]
    for(let j=0;j<1800&&dist2(at,target)>49;j++) {
      const t=waypoint(at,target,false), k=Math.min(1,7/Math.sqrt(dist2(at,t)))
      at.x+=k*(t.x-at.x)
      at.y+=k*(t.y-at.y)
      assert(!isWater(at,false))
    }
    assert(dist2(at,target)<=49)
  }
  assert.equal(types.size,3)
})
