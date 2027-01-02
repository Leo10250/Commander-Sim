import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan, type WorldEvent} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo,unpackExpedition} from '../src/game/wire'
import {FieldIntel,visibility} from '../src/game/vision'
import {FieldReports, fieldReports} from '../src/view/fieldReports'
import {musterSize} from '../src/game/raidStrength'
import {coronationProgress} from '../src/view/coronation'

const plans=()=>[defaultPlan(),defaultPlan()] as [ReturnType<typeof defaultPlan>,ReturnType<typeof defaultPlan>]
function fronts(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:plans()},true)
  deployTrial(g,'fronts')
  const intel=new FieldIntel()
  const frame=()=>{
    const f=unpackSolo(pack(g))
    intel.project(f,0)
    return f
  }
  return {g,frame}
}

test('an unseen march warns about the town, then the witnessed battle goes live without a captain',()=>{
  const {g,frame}=fronts(),a=new FieldReports(),b=new FieldReports()
  const f=frame()
  assert.equal(a.update(f,false),undefined)
  assert.equal(a.alert?.town,1)
  assert.equal(a.alert?.origin,undefined)
  a.track(a.alert!.key)
  assert.equal(a.tracked?.town,1)
  let fight=f
  for(let i=0;i<200;i++){
    for(let k=0;k<6;k++)g.advance()
    fight=frame()
    if(a.update(fight,false))break
  }
  const live=a.current!
  assert.equal(live.town,1)
  assert.equal(visibility(fight,0,live.contact!),2)
  assert.equal(b.update(fight,true),undefined)
  assert.equal(b.changes[0].reason,'busy')
  assert.equal(b.update(fight,false)?.key,live.key)
  a.dismiss()
  assert.equal(a.update(fight,false),undefined)
  assert.equal(a.changes[0].reason,'dismissed')
  assert.equal(b.tracked,undefined)
  assert.equal(b.current?.key,live.key)
  a.track(live.key)
  assert.ok(a.update(fight,false))
  a.pin()
  fight.tick+=600
  assert.equal(a.update(fight,false)?.key,live.key)
  Object.assign(fight.heroes[0],{x:live.contact!.x,y:live.contact!.y})
  assert.equal(b.update(fight,false),undefined)
  assert.equal(b.changes[0].reason,'near')
  fight.basin!.frontier!.horde!.packs=[]
  fight.basin!.journey!.conquest!.fronts=[]
  a.update(fight,false)
  assert.equal(a.tracked,undefined)
  assert.equal(a.pinned,false)
})

test('a fight on the road does not consume the last warning at the square',()=>{
  const f=fronts().frame(),v=f.basin!.frontier!,town=v.towns[1]
  const onRoad={x:town.x+180,y:town.y}
  assert.equal(visibility(f,0,onRoad),2)
  const pack={...onRoad,from:2,to:town.id,count:6,progress:0,fighting:true,contact:onRoad}
  v.horde!.packs=[pack]
  const a=new FieldReports(),b=new FieldReports()
  assert.equal(a.update(f,false)?.town,1)
  b.update(f,false)
  b.dismiss()
  f.tick+=9*60
  assert.equal(a.update(f,false),undefined)
  pack.progress=.1
  assert.equal(a.update(f,false)?.contact,town)
  assert.equal(b.update(f,false),undefined)
  f.tick+=9*60
  assert.equal(a.update(f,false),undefined)
})

test('live camera holds the battlefield across hits, then pans as the line advances',()=>{
  const f=fronts().frame(),v=f.basin!.frontier!,town=v.towns[1]
  const onRoad={x:town.x+180,y:town.y}
  const party={...onRoad,from:2,to:1,count:6,progress:0,fighting:true,contact:{...onRoad}}
  v.horde!.packs=[party]
  const a=new FieldReports()
  a.update(f,false)
  assert.deepEqual(a.center,onRoad)
  for(let i=0;i<12;i++){
    f.tick+=3
    party.contact.x=town.x+(i%2?160:80)
    assert.equal(a.update(f,false)?.contact?.x,party.contact.x)
    assert.deepEqual(a.center,onRoad)
  }
  party.progress=.1
  f.tick+=3
  assert.equal(a.update(f,false)?.contact,town)
  assert.ok(a.center!.x<onRoad.x&&a.center!.x>=onRoad.x-15)
  const paused=a.center!.x
  a.update(f,false)
  assert.equal(a.center!.x,paused)
  a.dismiss()
  assert.equal(a.center,undefined)
  a.track('orc/1')
  assert.equal(a.update(f,false)?.contact,town)
  assert.deepEqual(a.center,{x:town.x,y:town.y})
})

test('changing disaster priorities do not interrupt an active shot or block manual tracking',()=>{
  const f=fronts().frame(),v=f.basin!,town=v.frontier!.towns[1],a=new FieldReports()
  v.frontier!.horde!.packs=[{x:town.x,y:town.y,from:2,to:1,count:6,progress:0,fighting:true,contact:town}]
  town.danger=false
  assert.equal(a.update(f,false)?.key,'orc/1')
  v.event={name:'storm',stage:1,serial:107,startedAt:f.tick,active:true,left:60,route:0,warning:2,duration:60,
    points:[{x:town.x,y:town.y}]}
  town.danger=true
  f.tick+=6
  const storm=fieldReports(f)[0].key
  assert.ok(storm.startsWith('event/'))
  assert.equal(a.update(f,false)?.key,'orc/1')
  a.track(storm)
  assert.equal(a.update(f,false)?.key,storm)
  a.pin()
  town.danger=false
  assert.equal(a.update(f,false)?.key,storm)
  v.event.active=false
  assert.equal(a.update(f,false)?.key,'orc/1')
  assert.equal(a.pinned,false)
})

test('disasters ignore empty terrain and warn of a local injury ahead of an exposed supply road',()=>{
  const {frame}=fronts(),f=frame(),v=f.basin!,town=v.frontier!.towns[1]
  const e:WorldEvent=v.event={name:'storm',stage:1,serial:107,startedAt:f.tick,active:true,left:60,route:0,warning:2,duration:60,
    points:[{x:1,y:1},{x:town.x,y:town.y}]}
  const events=()=>fieldReports(f).filter(a=>a.key.startsWith('event/'))
  assert.equal(events().length,1)
  assert.equal(events()[0].town,1)
  e.points.unshift({x:f.heroes[0].x,y:f.heroes[0].y})
  e.storm=[{from:0,town:1,path:[],worked:[0,0]}]
  const unit=f.armies[0].find(u=>u.hp)!
  Object.assign(unit,{x:town.x,y:town.y,hurt:.1})
  town.danger=false
  assert.equal(events()[0].contact,unit)
  e.active=false
  assert.equal(events().length,0)
})

test('shared and separate rulers see their own progress and never inherit the other ruler’s raid',()=>{
  for(const kingdoms of [undefined,'peace','war'] as const){
    const g=new Battle(40,1,{seed:351,borderlands:true,growth:true,adventure:true,opening:true,expedition:true,kingdoms,plans:plans()},true)
    for(const seat of [0,1] as const)g.asCaptain(seat,()=>{
      const f=unpackExpedition(pack(g)),v=f.basin!,j=v.journey!,town=v.frontier!.towns[0]
      assert.equal(coronationProgress(j).stages.length,kingdoms?3:5)
      town.owner=0
      v.frontier!.horde!.packs=[{x:town.x,y:town.y,from:2,to:town.id,count:9,progress:0,fighting:false}]
      assert.ok(fieldReports(f).some(a=>a.key==='orc/0'))
      if(j.realms){
        j.realms.otherTowns.push(town.id)
        assert.ok(!fieldReports(f).some(a=>a.key==='orc/0'))
      }
    })
  }
})

test('a second stockade contributes actual raiders and an interception removes them from the warning',()=>{
  const g=new Battle(40,1,{seed:19,growth:true,adventure:true,opening:true,plans:plans()},true)
  const b=g.basin!,w=b.frontier!,town=w.towns[1],j=b.journey!,o=j.opening!
  const advance=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  advance(6)
  Object.assign(g.heroes[0],{x:town.x,y:town.y})
  j.win(town)
  assert.ok(j.found())
  advance(18)
  assert.ok(o.build('tower'))
  advance(366)
  const parties=w.horde!.packs.filter(a=>a.to===town.id)
  assert.equal(parties.length,2)
  assert.equal(new Set(parties.map(a=>a.from)).size,2)
  assert.ok(parties.every(a=>a.gathering&&w.towns[a.from].population>=3))
  const count=parties.reduce((n,p)=>n+p.count,0)
  assert.equal(o.raid?.count,count)
  const column=b.creatures.filter(m=>m.hp&&w.horde!.destination(m)===town.id)
  assert.equal(column.length,count)
  b.wild.damage(column[0],3000,0,true,true)
  advance(6)
  assert.equal(o.raid?.count,count-1)
  const seen={at:g.tick,guards:7,owner:town.owner}
  const base=musterSize(g.tick,town,2)
  assert.ok(musterSize(g.tick,town,2,seen)>base)
  assert.equal(musterSize(g.tick+181*60,town,2,seen),base)
  assert.equal(musterSize(g.tick,town,2,{...seen,owner:-1}),base)
})
