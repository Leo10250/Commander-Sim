import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Zone } from '../src/game/content'
import type { RoadRecord } from '../src/game/roadRecord'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { JournalExport } from '../src/view/journalExport'
import { RoadFeed } from '../src/view/roadFeed'

function world() {
  const game = new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()]},true)
  const f=unpackSolo(pack(game)), v=f.basin!, j=v.journey!, h=f.heroes[0]
  const zone:Zone={kind:'spell',trail:'wizard',owner:1,source:0,x:h.x+90,y:h.y,tx:h.x,ty:h.y,radius:70,left:1,total:1}
  v.zones=[zone]
  return {f,v,j,h,zone,log:new JournalExport()}
}

test('Journal export accepts only known codes and numbers, never free text or an entire record',()=>{
  const {f,v,j,h,zone,log}=world()
  const secret='PRIVATE-ROOM-IP-USER'
  const entries:RoadRecord[]=[
    {id:1,at:0,kind:'contract',name:secret,town:2,cargo:'fruit'},
    {id:2,at:1,kind:'gear',items:['fox',secret as 'moth'],stored:true,entrustedTo:secret},
    {id:3,at:2,kind:'envoy',town:1,from:0,state:'recalled'},
    {id:4,at:3,kind:'envoy',town:1,from:0,state:secret as 'sent'},
    {id:5,at:4,kind:secret as 'ally',name:secret},
  ]
  Object.assign(h,{weapon:secret,act:secret,order:secret,hp:{ip:secret}})
  Object.assign(v,{token:secret,worldSeed:secret})
  Object.assign(j.hoard.worn,{armor:secret,familiar:secret})
  Object.assign(zone,{trail:secret,source:-1})
  v.zones.push({...zone,kind:secret as 'slam'})
  log.observe(f)
  const result=JSON.parse(JSON.stringify(log.report(f,entries)))
  assert.ok(!JSON.stringify(result).includes(secret))
  assert.deepEqual(result.journal,[
    {tick:0,kind:'contract',town:2}, {tick:1,kind:'gear',items:['fox']},
    {tick:2,kind:'envoy',state:'recalled',town:1,from:0}, {tick:3,kind:'envoy',town:1,from:0},
    {tick:4,kind:'unknown'},
  ])
  assert.equal(result.nearby.length,1)
  assert.equal(result.multiplayer,undefined)
})

test('diplomacy and campaign outcomes export only known identifiers, never captain names or custom orders',()=>{
  const {f,log}=world()
  const secret='PRIVATE-CAPTAIN'
  const events:RoadRecord[]=[
    {id:1,at:5,kind:'diplomacy',action:'pay',actor:0,amount:8,town:5},
    {id:2,at:6,kind:'diplomacy',action:secret as 'truce',actor:1,amount:20,town:6},
    {id:3,at:7,kind:'company',event:'formed',town:3,color:1,name:secret,size:8},
    {id:4,at:8,kind:'memorial',event:'remembered',captain:secret,town:4,battle:7,color:1,count:2},
    {id:5,at:9,kind:'immortal',converted:false,troops:23},
  ]
  const records=log.report(f,events).journal
  assert.equal(JSON.stringify(records).includes(secret),false)
  assert.deepEqual(records.map(e=>[e.kind,e.state]),[
    ['diplomacy','pay'],['diplomacy',undefined],['company','formed'],['memorial','remembered'],['immortal','mercy'],
  ])
})

test('A warning survives disappearance and keeps distinct overlapping enemies, undead and equipment casts',()=>{
  const {f,v,h,j,zone,log}=world()
  const {x,y}=h
  v.zones.push({...zone,owner:0},{...zone,kind:'arrow'},{...zone,tx:x+900})
  j.afterlife!.cues=[{x,y,tx:x,ty:y,kind:'curse',at:0,wind:30,live:20,radius:120,ally:false}]
  j.hoard.casts=[{id:'drumling',at:0,from:{x,y},to:[],radius:180},{id:'phoenix',enemy:true,at:0,from:{x,y},to:[],radius:205}]
  h.x-=90
  log.observe(f)
  f.tick+=5
  for (const z of v.zones) z.left-=4/60
  h.x=x
  log.observe(f)
  j.hoard.casts=[]
  j.afterlife!.cues=[]
  v.zones=[]
  f.tick+=60
  log.observe(f)
  const events=log.report(f,[]).nearby
  assert.deepEqual(events.map(e=>[e.source,e.kind,e.faction]),[
    ['zone','spell','ai'],['zone','spell','local'],['undead','curse','hostile'],
    ['gear','drumling','local'],['gear','phoenix','hostile'],
  ])
  assert.ok(events[0].heroInRange)
  assert.equal(events[0].caster,'wizard')
  assert.equal(events[0].impactTick,60)
  f.tick+=90*60
  assert.deepEqual(log.report(f,[]).nearby,[])
})

test('Reports cap long histories, and a new match can reuse the same room round and tick',()=>{
  const {f,log,zone}=world()
  const feed=new RoadFeed()
  for (let i=1;i<=150;i++){
    f.tick+=10
    zone.tx++
    feed.update(1,f.tick,[{at:f.tick,id:i,kind:'missed'}],true)
    log.observe(f)
  }
  const data=log.report(f,feed.entries)
  assert.equal(data.journal.length,100)
  assert.equal(data.journal[0].tick,510)
  assert.equal(data.nearby.length,48)
  assert.equal(data.nearby[0].tick,1030)
  assert.equal(feed.entries.length,150)
  feed.reset()
  feed.update(1,f.tick,[{at:f.tick,id:1,kind:'crown'}],true)
  const fresh=new JournalExport().report(f,feed.entries)
  assert.deepEqual(fresh.nearby,[])
  assert.deepEqual(fresh.journal.map(e=>e.kind),['crown'])
})

test('Separate kingdoms identify the human attacker and actual local seat through expedition frames',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms:'war',
    plans:[defaultPlan(),defaultPlan()]},true)
  for (const seat of [0,1] as const) game.asCaptain(seat,()=>{
    const f=unpackExpedition(pack(game)), v=f.basin!, {x,y}=f.heroes[0], log=new JournalExport()
    v.zones=[{kind:'towerShot',owner:0,captain:seat ? 0 : 1,x,y,tx:x,ty:y,source:-1,radius:58,left:1,total:1}]
    log.observe(f)
    const data=log.report(f,[],13.1,{fps:57,updates:22})
    assert.equal(data.seat,seat+1)
    assert.equal(data.mode,'rival')
    assert.equal(data.nearby[0].faction,'rival')
    assert.equal(data.nearby[0].seat,2-seat)
    assert.equal(data.company.troops,v.journey!.company!.length)
    assert.deepEqual(data.multiplayer,{pingMs:13,fps:57,updatesPerSecond:22})
    v.journey!.realms!.mode='peace'
    const allied=new JournalExport()
    allied.observe(f)
    assert.equal(allied.report(f,[]).nearby[0].faction,'allied')
  })
})
