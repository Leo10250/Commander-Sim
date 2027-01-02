import assert from 'node:assert/strict'
import test from 'node:test'
import { configureWorld } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, type Scenario } from '../src/game/content'
import { estateOrder } from '../src/game/estates'
import { linkRoad } from '../src/game/kingsRoad'
import { economicPoint, isWater } from '../src/game/map'
import { SIDES, dist2 } from '../src/game/model'
import { edgeOf, inside, layout, portal, sideOf } from '../src/game/rampart'
import { townPlots } from '../src/game/townLots'
import { plot, projectKinds } from '../src/game/townWorks'
import { pack, unpackExpedition } from '../src/game/wire'

function city(expedition=false){
  const s:Scenario={seed:351,plans:[defaultPlan(),defaultPlan()],growth:true,adventure:true,
    opening:true,expedition:expedition||undefined}
  const g=new Battle(40,1,s,true),b=g.basin!,f=b.frontier!,j=b.journey!,o=j.opening!
  const save=expedition?undefined:new CampaignSave(g,s)
  const t=f.towns.find(t=>t.site===0)!,ring=layout(t.site,0)!
  b.land.occupy(t.site,0)
  t.owner=0
  t.rank=4
  t.population=53
  j.seat=o.town=t.id
  j.founded=true
  b.land.add(0,t.site,'gate',ring.edges[0],true)
  b.land.add(0,t.site,'bastion',{x:t.x,y:t.y-118},true)
  b.navigation.refresh()
  j.wealth.stores[t.id].stock={steel:4,fruit:4,timber:4}
  return {g,b,j,o,t,f,ring,save}
}

test('A mature town has room for the farm, schools and local trades alongside the three commissions',()=>{
  const {g,b,j,o,t,f,ring}=city(true)
  for(const town of f.towns.filter(q=>q.site>=0)){
    const c=layout(town.site,0)!,old=layout(town.site,0,false)!
    assert.deepEqual(c.gates.map(e=>e.index),old.gates.map(e=>e.index))
    assert.equal(c.edges.length,old.edges.length)
    for(const e of c.edges){
      assert.ok(inside(c,e.a)&&!isWater(e.a,false)&&dist2(e.a,town)<390**2)
    }
    for(let i=0;i<5;i++)assert.ok(inside(c,economicPoint(town,i,false,0)))
    for(const pair of f.roads.filter(ids=>ids.includes(town.id))){
      const road=linkRoad(pair[0],pair[1])
      assert.ok(c.gates.some(e=>road.some(p=>dist2(p,e)===0)))
    }
  }
  for(const gate of ring.gates){
    const a=portal(gate,-1,48),z=portal(gate,1,48)
    assert.ok(!b.navigation.cuts(a,z,0)&&b.navigation.cuts(a,z,1))
  }
  for(const kind of ['healer','fireDrake'] as const)j.civilization.build(t,kind)
  for(const kind of ['harvest','refuge'] as const){
    const p=plot(b,t,[],false,[[342,-95]])!
    t.life!.projects.push({...p,kind,lead:t.life!.residents[0],start:0,seconds:0,total:10,
      reason:{why:'peace',count:1},uses:0})
  }
  for(const kind of projectKinds){
    const offer=o.offers.find(q=>q.kind===kind&&q.town===t.id)!
    assert.ok(o.build(kind,t.id))
    assert.equal(dist2(offer.site,o.works.at(-1)!),0)
    g.tick=o.works.at(-1)!.done
  }
  assert.ok(estateOrder(b,{action:'place',town:t.id,serial:0}))
  for(const kind of ['homes','orchard','sanctuary'] as const){
    const p=plot(b,t,o.works,false,[[490,-110]])!
    j.memory!.districts.push({...p,kind,start:g.tick})
  }
  const plots=townPlots(b,t)
  assert.equal(plots.length,11)
  for(const p of plots){
    assert.ok(ring.edges.every(e=>sideOf(e,p)>=52))
    assert.ok(Math.abs(t.y-p.y)>=90)
    assert.ok(plots.every(q=>q===p||dist2(p,q)>=99**2))
  }
  // A captain, his successor and the pass missions can all arrive later.
  for(let i=0;i<5;i++){
    const p=plot(b,t,plots,true)!
    assert.ok(ring.edges.every(e=>sideOf(e,p)>=52)&&plots.every(q=>dist2(p,q)>=74**2))
    plots.push(p)
  }
  const enemy=g.heroes[1],tower=o.works[0]
  Object.assign(enemy,{x:t.x+80,y:t.y-342})
  assert.ok(b.fight.blocked(tower,enemy,0))
  b.creatures=[]
  o.construction.advance()
  assert.ok(b.zones.some(z=>z.kind==='towerShot'&&!dist2(z,tower)&&z.tx===enemy.x))
  for(const seat of SIDES){
    const bytes=g.asCaptain(seat,()=>pack(g))
    configureWorld(351)
    const frame=unpackExpedition(bytes).basin!
    for(const p of frame.buildings.filter(p=>p.site===0&&p.span!==undefined))
      assert.ok(dist2(edgeOf(p)!,p)<1e-8)
    assert.deepEqual(frame.journey!.opening!.works.map(p=>[p.x,p.y]),o.works.map(p=>[p.x,p.y]))
  }
})

test('An older save moves real wall spans and work sites once without repairing breaches or losing jobs',async()=>{
  const {b,j,o,t,save}=city()
  const old=layout(t.site,0,false)!
  for(const p of b.buildings)if(p.site===0&&p.span!==undefined){
    const e=old.edges[p.span]
    p.x=e.x
    p.y=e.y
    if(p.span===2)p.hp=0
  }
  o.works.push({x:t.x+311,y:t.y-121,kind:'tower',town:t.id,start:0,done:4,
    job:{target:'tower',start:4,done:484}})
  o.estate={farms:[{x:t.x-300,y:t.y+173,town:t.id,kind:'farm',start:0,done:2,greens:3,eggs:2}],
    rocks:{},pack:{},serial:11}
  const home=j.civilization.build(t,'healer')
  Object.assign(home,{x:t.x+288,y:t.y+136})
  j.civilization.gardens.advance([home])
  const client={intel:{},feed:{}}
  const data=await save!.write(client)
  const file=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  delete file.expandedTowns
  const legacy=await new Response(new Blob([JSON.stringify(file)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
  const migrated=(await CampaignSave.read(legacy)).save
  const next=migrated.battle.basin!,opening=next.journey!.opening!
  const walls=next.buildings.filter(p=>p.site===0&&p.span!==undefined)
  assert.equal(walls.find(p=>p.span===2)!.hp,0)
  for(const p of walls)assert.equal(dist2(p,edgeOf(p)!),0)
  assert.deepEqual(opening.project!.job,o.project!.job)
  assert.equal(opening.estate!.farms[0].eggs,2)
  const plots=townPlots(next,t)
  assert.ok(plots.every(p=>inside(layout(t.site,0)!,p)))
  const garden=next.journey!.heart.gardens.gardens.find(q=>q.town===t.id)!
  assert.equal(dist2(garden,next.journey!.heart.homes.find(q=>q.town===t.id)!),0)
  const again=(await CampaignSave.read(await migrated.write(client))).save.battle.basin!
  assert.deepEqual(townPlots(again,t),plots)
})
