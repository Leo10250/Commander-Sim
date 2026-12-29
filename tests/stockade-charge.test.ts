import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'
import { wildPlaces } from '../src/game/wilderness'
import type { WarCue } from '../src/game/war'
import { deployTrial } from '../src/game/warTrial'

function stockade() {
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!, h=g.heroes[0], j=b.journey!
  const index=wildPlaces().findLastIndex(p=>p.kind==='stockade')
  const site=wildPlaces()[index]
  const cues=new Set<WarCue>()
  function step(n:number) {
    for (let i=0;i<n;i++) {
      g.advance()
      for (const c of j.war.cues) cues.add(c)
    }
    return [...cues]
  }
  return {b,h,j,site,step}
}

test('The drum telegraphs a lane before a stockade guard throws a knight through the line',()=>{
  const {b,h,j,site,step}=stockade()
  Object.assign(h,{x:site.x-200,y:site.y})
  for (let n=1;n<=4;n++) j.join({x:h.x+35+(n%2)*43,y:h.y-95+n*42},'knight')
  const cues=step(100)
  const drum=cues.find(c=>c.kind==='orcDrum')
  const toss=cues.find(c=>c.kind==='orcToss')
  assert.ok(drum && toss)
  const rush=cues.find(c=>c.kind==='orcRush' && c.source===toss.source)
  assert.ok(rush && rush.at>=drum.at+drum.ticks && toss.at>rush.at)
  assert.ok(cues.some(c=>c.kind==='orcLine' && c.source===rush.source && c.at<rush.at))
  const landing=cues.find(c=>c.kind==='orcBreak' && c.source===toss.source)
  assert.ok(landing && dist2(landing,toss)>60**2)
  assert.equal(b.units(0)[toss.size].kind,'knight')
})

test('Giants leaving a captured stockade can call the same charge and toss an enemy guard',()=>{
  const {b,h,j,step}=stockade()
  const town=b.frontier!.towns.find(t=>t.orcs && t.rank>=2)!
  Object.assign(h,{x:town.x,y:town.y})
  for (const m of b.wild.muster(town.wild)) b.wild.damage(m,3000,0,true,true)
  assert.ok(j.found())
  step(96)
  const giants=b.units(0).filter(u=>u.hp && u.kind==='giant')
  assert.equal(giants.length,4)
  const next=wildPlaces().find((p,i)=>p.kind==='stockade' && i!==town.wild)!
  Object.assign(h,{x:next.x-220,y:next.y})
  for (const [i,u] of giants.entries()) Object.assign(u,{x:h.x+15+(i+1)%2*22,y:h.y-87+i*62})
  const cues=step(100).filter(c=>c.ally)
  assert.ok(cues.some(c=>c.kind==='orcDrum'))
  assert.ok(cues.some(c=>c.kind==='orcToss' && c.size<0 && giants.some(u=>u.slot===c.source)))
})

test('A giant can throw a defender onto a motor raider’s trap and trigger crossfire',()=>{
  const {b,step}=stockade()
  deployTrial(b.game,'company')
  const cues=step(145).filter(c=>c.ally)
  const toss=cues.find(c=>c.kind==='orcToss' && cues.some(q=>q.kind==='raidTeeth' &&
    q.at<=c.at && dist2(q,{x:c.tx,y:c.ty})<1))
  assert.ok(toss)
  const flare=cues.find(c=>c.kind==='raidFlare' && c.at>toss.at && dist2(c,{x:toss.tx,y:toss.ty})<1)
  assert.ok(flare)
  assert.ok(cues.some(c=>c.kind==='raidBullet' && c.at>flare.at && c.source!==flare.source))
})
