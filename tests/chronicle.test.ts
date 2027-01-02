import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {chroniclePrompt} from '../src/game/chronicle'
import {defaultPlan} from '../src/game/content'
import {dist2} from '../src/game/model'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function game(mode?:'bones'|'echoes'|'highway'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  if(mode)deployTrial(g,mode)
  const b=g.basin!,j=b.journey!,f=b.frontier!,h=g.heroes[0],c=j.chronicle,v=c.view
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  return {g,b,j,h,f,c,v,step}
}

test('A witness carries news of an old robbery without revealing the live thief',()=>{
  const {g,h,v,c,step,j}=game('echoes')
  const wreck=v.sites[0]
  assert.equal(wreck.kind,'wreck')
  assert.ok(wreck.tracks.length>3)
  assert.equal(v.heard.length,0)
  assert.equal(c.use(),false)
  step(144)
  const account=unpackSolo(pack(g)).basin!.journey!.history!.heard[0]
  assert.ok(account.heard>account.at&&account.source==='trade')
  assert.ok(dist2(account,wreck)<2)
  Object.assign(h,{x:wreck.x,y:wreck.y})
  assert.equal(chroniclePrompt(v,h),'cache')
  assert.ok(c.use())
  assert.ok(!c.use())
  assert.equal(j.hoard.worn.familiar,'magpie')
})

test('A stolen bow leaves a single frozen trail that only reaches the actual thief',()=>{
  const {h,v,j,step}=game('highway')
  h.x=h.y=1550
  step(366)
  const wrecks=v.sites.filter(a=>a.kind==='wreck')
  assert.equal(wrecks.length,1)
  const [a]=wrecks
  assert.equal(a.frozen,true)
  assert.equal(j.relic.bow.holder,'raider')
  assert.ok(a.tracks.length>2)
  assert.ok(dist2(a.tracks.at(-1)!,j.relic.bow)<80**2)
  assert.equal(v.heard.some(r=>r.en.includes('Rusk')),false)
})

test('The banner gathers only unclaimed, unnamed bodies and can only be lifted once',()=>{
  const {j,c,v,step,h}=game('bones')
  const field=v.sites[0]
  const list=j.afterlife.graves.filter(a=>dist2(a,field)<=212**2)
  list[0].claimed=120
  list[1].name='Thane'
  step(24)
  assert.equal(chroniclePrompt(v,h),'rally')
  assert.equal(c.use(),true)
  assert.equal(j.afterlife.allies.length,4)
  assert.ok(j.afterlife.graves.includes(list[0])&&j.afterlife.graves.includes(list[1]))
  for(const ally of j.afterlife.allies){
    const id=ally.undead.memory?.id
    assert.ok(list.some(g=>g.id===id)&&!j.afterlife.graves.some(g=>g.id===id))
  }
  assert.equal(chroniclePrompt(v,h),undefined)
  assert.equal(c.use(),false)
})

test('A conquered gate leaves an explorable ruin, even after liberation',()=>{
  const {j,c,f,v,h,g}=game()
  const town=f.towns.find(t=>t.site===4)!
  town.orcs=true
  c.advance()
  const ruin=v.sites.find(a=>a.kind==='ruin'&&a.town===town.id)!
  assert.ok(ruin&&dist2(ruin,h)>240**2)
  assert.equal(v.heard.length,0)
  town.orcs=false
  c.advance()
  assert.ok(v.sites.includes(ruin))
  j.civilization.build(town,'healer')
  j.heart.gardens.gardens.push({x:town.x,y:town.y,town:town.id,trees:[],doses:1,families:[],beds:0})
  g.tick=60*24
  c.advance()
  assert.equal(ruin.stage,'grove')
  Object.assign(h,{x:ruin.x,y:ruin.y,hp:1})
  g.tick+=60
  c.advance()
  assert.ok(h.hp>1)
  assert.equal(c.use(),false)
})
