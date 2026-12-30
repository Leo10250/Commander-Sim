import test from 'node:test'
import assert from 'node:assert/strict'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {sendFieldOrder} from '../src/game/fieldCommand'
import {placeWagon,trunk} from '../src/game/kingsRoad'
import type {FrontierWagon} from '../src/game/frontier'
import {dist2,neutral} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function crossing(mode:'away'|'pursuit',delay=120){
  const g=new Battle(40,1,{growth:true,adventure:true,seed:351,plans:[{...defaultPlan(),armor:'lightArmor'},defaultPlan()]},true)
  deployTrial(g,mode)
  const b=g.basin!,j=b.journey!,p=j.patrol,road=j.road,team=b.teams[0]
  for(let i=0;i<delay;i++)g.advance()
  const start=p.view.offer!.count
  const send=()=>{
    assert.ok(p.dispatch())
    assert.ok(!p.dispatch())
    const w=p.view.watch!,q=team.squads[w.id-1]!
    assert.equal(w.start,start)
    assert.equal(q.captain,w.captain)
    assert.equal(b.frontier!.view.fellowship!.find(c=>c.index===w.captain)?.name,'Mara')
    const slots=b.units(0).filter(u=>u.group===w.id).map(u=>u.slot)
    assert.equal(slots.length,w.start)
    assert.ok(slots.every(i=>i===w.captain||!b.frontier!.view.comrades?.[i]))
    return {w,q,slots}
  }
  function travel(n:number){
    for(let i=0;i<n;i++){
      if(i%6===0)g.input(0,{...neutral(),auto:true,dx:i>25&&i<325?1:0})
      g.advance()
      if(i%6===0)assert.ok(!team.squads[0]?.banner?.strike)
    }
    const w=unpackSolo(pack(g)).basin!.journey!.posting!.watch!
    assert.ok(dist2(g.heroes[0],w)>800**2)
    return w
  }
  return {b,g,j,team,p,road,send,travel}
}

test('At King’s Crossing, Mara sees the theft but shelters four civilians while the ruler leaves',()=>{
  const {b,road,send,travel}=crossing('away')
  const {w}=send()
  assert.equal(w.duty,'escort')
  const report=travel(60*17)
  assert.ok(report.notes.some(n=>n.kind==='witness'))
  assert.ok(!report.notes.some(n=>n.kind==='chase'))
  assert.equal(report.conclusion,'escaped')
  assert.equal(report.families,4)
  assert.ok(b.frontier!.towns[trunk()!.from].sanctuary)
  assert.ok(report.survivors)
  assert.ok(!road.peace)
})

test('With no civilians to escort, the same company can deliver a stolen chest and reopen trade',()=>{
  const {road,send,travel}=crossing('pursuit')
  const {slots}=send()
  const report=travel(60*29)
  const events=report.notes.slice().reverse().map(n=>n.kind)
  assert.deepEqual(events.filter(k=>['chase','recover','carry','recovered','peace','trade'].includes(k)),
    ['chase','recover','carry','recovered','peace','trade'])
  assert.ok(slots.includes(road.outcome!.slot!))
  assert.ok(!report.families)
  assert.equal(report.conclusion,'recovered')
  assert.equal(report.survivors,2)
  assert.equal(report.visits,1)
})

test('An ordinary evacuation crossing the same ambush changes the order without a rescue script',()=>{
  const {b,send,travel}=crossing('pursuit')
  const r=trunk()!,f=b.frontier!
  const civilians:FrontierWagon={x:0,y:0,from:r.to,to:r.from,kind:'refugees',load:3,dir:0}
  placeWagon(civilians,r.length-r.mid-30)
  f.wagons.push(civilians)
  assert.equal(send().w.duty,'escort')
  assert.ok(civilians.escort?.hunters.length)
  assert.ok(!civilians.escort.helped&&!f.towns[r.from].sanctuary)
  const report=travel(60*16)
  assert.equal(report.families,3)
  assert.ok(f.towns[r.from].sanctuary)
  assert.ok(report.notes.some(n=>n.kind==='witness'))
})

test('Direct field orders respect reassignment and ordinary soldiers never inherit Mara’s decisions',()=>{
  const {b,g,p,team}=crossing('pursuit')
  const post=p.view.offer!,goal={x:post.x,y:post.y,site:-1,post:-1,mission:'guard' as const}
  assert.equal(sendFieldOrder(b,0,[4,6],goal),1)
  assert.equal(p.view.watch,undefined)
  const mara=b.frontier!.view.fellowship!.find(c=>c.name==='Mara')!.index
  assert.equal(sendFieldOrder(b,0,[mara],goal),1)
  const watch=p.view.watch!
  assert.equal(watch.captain,mara)
  assert.equal(watch.start,3)
  const dest={...goal,x:goal.x+850}
  assert.equal(sendFieldOrder(b,0,[mara,4,6],dest),1)
  for(let i=0;i<30;i++)g.advance()
  assert.equal(watch.duty,'relieved')
  assert.equal(watch.men,0)
  assert.equal(team.squads[0]!.x,dest.x)
  assert.equal(team.squads[0]!.captain,undefined)
})

test('A wounded captain recovers beside the ruler without reclaiming the old banner',()=>{
  const {b,g,p,send}=crossing('away')
  const {w}=send(),m=b.units(0)[w.captain]
  m.hp=0
  for(let i=0;i<720;i++)g.advance()
  assert.ok(w.wounded)
  assert.ok(w.returned)
  assert.ok(m.hp&&m.group===0)
  assert.ok(p.view.watch!.notes.some(n=>n.kind==='returned'))
})
