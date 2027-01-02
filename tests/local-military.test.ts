import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex, WORKSHOPS } from '../src/game/content'
import { traditions } from '../src/game/founding'
import { choices, foreignPlot, worksOrder } from '../src/game/map'
import { type Side } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { ALL_SITES, catalog, kingdomCatalog, localMilitary, locations, maintenance } from '../src/view/worksList'

function kingdoms(mode: 'peace' | 'war') {
  const g = new Battle(40,1,{
    seed:351, growth:true, adventure:true, opening:true, expedition:true,
    kingdoms:mode, plans:[defaultPlan(),defaultPlan()],
  },true)
  for (let i=0;i<6;i++) g.advance()
  const b = g.basin!, j = b.journey!, towns = b.frontier!.towns
  b.creatures = []
  const move = (id: Side, town: number) => {
    const { x,y } = towns[town]
    Object.assign(g.captain(id),{x,y})
  }
  for (const id of [0,1] as const) {
    const [capital,second] = id ? [1,12] : [13,3]
    for (const town of [capital,second]) {
      const place = towns[town]
      if (place.wild >= 0) b.wilderness[place.wild].guards = 0
      move(id,town)
      assert(g.asCaptain(id,()=>j.found(-1)))
    }
    move(id,capital)
    assert(g.asCaptain(id,()=>j.found(kindIndex[traditions(j.founding!)[0]])))
  }
  const frame = (id:Side) => g.asCaptain(id,()=>unpackExpedition(pack(g)))
  return {g,b,towns,frame}
}

for(const mode of ['peace','war'] as const){
  test(mode+' · a second kingdom never presents another ruler’s camp, town or independent keep as a local build site',()=>{
    const {g,b,towns,frame} = kingdoms(mode)
    const keep = b.sites.findIndex(s=>s.name==='keep')
    b.sites[keep].owner = 0
    b.realms!.occupiedSite(keep,1)
    const tower = g.asCaptain(1,()=>b.land.add(0,keep,'tower',b.sites[keep],true))
    tower.hp--
    for(const id of [0,1] as const) {
      const f = frame(id), v = f.basin!, places = v.frontier!.towns
      const mine = places[id?1:13], theirs = places[id?13:1]
      assert(!locations(v,0).includes(-1))
      assert(!locations(v,0).includes(theirs.site))
      assert.equal(locations(v,0).includes(keep),id===1)
      assert.equal(g.asCaptain(id,()=>foreignPlot(b,0,keep)),id!==1)
      assert.equal(foreignPlot(v,0,keep),id!==1)
      assert.equal(maintenance(v,0).damaged,id)
      assert.deepEqual(catalog(f,0,-1,'build'),[])
      assert.deepEqual(localMilitary(f,theirs),[])
      assert.deepEqual(localMilitary(f,places[3]),[])
      const rows = localMilitary(f,mine)
      assert.deepEqual(rows.map(r=>r.key),WORKSHOPS)
      assert(rows.every(r=>r.site===mine.site && (!r.task||r.task.works.site===mine.site)))
      for(const r of kingdomCatalog(f,0)) {
        assert(!r.destinations?.includes(-1))
        assert(!r.destinations?.includes(theirs.site))
      }
      assert(!choices(v,0,false).some(p=>p.action==='smith'&&(p.target===theirs.site||p.target===-1)))
      const count=b.buildings.length
      g.asCaptain(id,()=>{
        b.land.request(0,worksOrder(b,-1,'smith'))
        b.land.request(0,worksOrder(b,theirs.site,'smith'))
        if(!id)b.land.request(0,worksOrder(b,keep,'removePlot',b.buildings.indexOf(tower)))
      })
      assert.equal(b.buildings.length,count)
      assert(!tower.vacant)
    }
    assert.equal(towns[3].site,-1)
  })
}

test('Co-op changes to a chosen footprint require a new explicit destination even if a second town can build',()=>{
  const {frame} = kingdoms('peace'), f = frame(1), v = f.basin!
  const town = v.frontier!.towns[1], site = town.site
  v.teams[0].available = true
  const chosen = {site,raised:v.sites[site].raisedAt??0}
  const job = kingdomCatalog(f,0,chosen).find(r=>r.key==='smith')!
  assert(job.task)
  assert.equal(job.task.works.site,site)
  assert.deepEqual(localMilitary(f,town).find(r=>r.key==='smith')!.task,job.task)
  assert(job.destinations!.length>=2)
  v.sites[site].raisedAt=chosen.raised+1
  const stale=kingdomCatalog(f,0,chosen).find(r=>r.key==='smith')!
  assert(!stale.task && !stale.point && !stale.swap && !stale.service)
  assert.equal(stale.site,ALL_SITES)
  assert.equal(stale.chooseSite,'build')
  assert(stale.destinations!.includes(site))
  v.sites[site].contested=true
  assert(!localMilitary(f,town).some(r=>r.task))
  assert(!kingdomCatalog(f,0,chosen).some(r=>r.task))
  assert(!kingdomCatalog(f,0,chosen).some(r=>r.destinations?.includes(site)))
})
