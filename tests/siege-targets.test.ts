import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { CAMPS, type Side } from '../src/game/model'
import { FieldIntel } from '../src/game/vision'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { beginFieldLabels, finishFieldLabels, labelFits } from '../src/view/fieldLabels'
import { captureInteraction } from '../src/view/capture'
import { siegeDefenders, siegeGuide, siegeHealth, shieldPost } from '../src/view/siegeTargets'

test('compact siege callouts stay out of the dodge, hero and action bar, even at the same point',()=>{
  const labels:string[]=[]
  const g={
    save(){},restore(){},beginPath(){},stroke(){},moveTo(){},lineTo(){},translate(){},rotate(){},fillRect(){},
    fillText(text:string){labels.push(text)},measureText(text:string){return {width:text.length*7}},
  } as unknown as CanvasRenderingContext2D
  const used=beginFieldLabels(g)
  used.push({left:385,right:460,top:110,bottom:202},
    {left:339,right:508,top:224,bottom:262},{left:250,right:594,top:280,bottom:390})
  const mark={at:{x:0,y:0},color:'#fc4338',priority:true,max:250,dy:-30}
  siegeHealth(g,[{...mark,name:'Bastion',hp:200},{...mark,name:'Tower',hp:250}],
    .48,{ox:422,oy:192,w:844,h:390})
  assert.deepEqual(labels,['Bastion  80%','Tower  100%'])
  assert.equal(used.length,5)
  for(let i=3;i<used.length;i++){
    const box=used[i]
    assert.ok(labelFits(used.slice(0,i),box))
    assert.ok(box.left>=0&&box.right<=844&&box.top>=0&&box.bottom<=390)
  }
  finishFieldLabels(g)
})

test('only visible, live camp posts power the shield and ground troops offer a second way in',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,'breach')
  const b=g.basin!,camp=CAMPS[1],intel=new FieldIntel()
  const frame=()=>{
    const f=unpackSolo(pack(g))
    intel.project(f,0)
    return f
  }
  assert.equal(siegeGuide(frame()),undefined)
  assert.equal(captureInteraction(frame()),undefined)
  const hero=g.heroes[0],start={x:hero.x,y:hero.y}
  Object.assign(hero,{x:camp.x-170,y:camp.y})
  b.survey[0].refresh(b,0)
  const poses=b.buildings.filter(p=>shieldPost(p,1))
  assert.equal(poses.length,2)
  const first=poses[0]
  assert.ok(shieldPost({...first,down:7},1))
  assert.ok(!shieldPost({...first,site:1},1))
  assert.ok(!shieldPost({...first,progress:.95},1))
  assert.ok(!shieldPost({...first,kind:'tower'},1))
  assert.ok(!shieldPost({...first,vacant:true},1))
  g.exposed[1]=b.exposed(1)
  assert.equal(g.exposed[1],false)
  assert.equal(siegeGuide(frame())?.targets.length,2)
  assert.match(captureInteraction(frame())!,/Press 3|按 3/)
  first.hp=0
  assert.equal(siegeGuide(frame())?.targets.length,1)
  assert.equal(b.exposed(1),false)
  Object.assign(hero,start)
  assert.equal(siegeGuide(frame()),undefined)
  Object.assign(hero,{x:camp.x-170,y:camp.y})
  const u=b.units(0).find(u=>u.hp&&u.kind==='shield')!
  Object.assign(u,{x:camp.x-101,y:camp.y})
  g.exposed[1]=b.exposed(1)
  assert.equal(g.exposed[1],true)
  assert.equal(siegeGuide(frame())?.targets.length,0)
  assert.match(captureInteraction(frame())!,/Attack the camp|攻击主营/)
})

for(const mode of ['war','peace'] as const)test(mode+' · a town watch and a rival volunteer keep independent hit points and ownership',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms:mode,plans:[defaultPlan(),defaultPlan()]},true)
  const b=game.basin!,land=b.frontier!,town=land.towns[1]
  const host=game.captain(0),guest=game.captain(1)
  const frame=(seat:Side)=>game.asCaptain(seat,()=>unpackExpedition(pack(game)))
  Object.assign(host,{x:town.x,y:town.y})
  assert.ok(b.journey!.found(-1))
  Object.assign(host,{x:town.x-780,y:town.y})
  Object.assign(guest,{x:town.x-40,y:town.y,dir:0,weapon:'sword'})
  for(const u of b.units(0))if(u.hp)Object.assign(u,{x:host.x,y:host.y})
  const volunteer=b.units(0).find(u=>u.hp&&!u.captain)!
  Object.assign(volunteer,{x:town.x,y:town.y,kind:'shield'})
  land.roadsfolk!.postWardens(town,town,2)
  const [guard,other]=land.view.folk!.filter(u=>u.posted&&u.home===town.id)
  Object.assign(guard,{x:town.x,y:town.y+6})
  // The second guard holds the flag but is beyond the first sword swing.
  Object.assign(other,{x:town.x+140,y:town.y-6})
  assert.equal(siegeDefenders(frame(0)).length,0)
  const before=siegeDefenders(frame(1))
  const blockers=()=>game.asCaptain(1,()=>b.realms!.defenders(town))
  assert.equal(before.length,mode==='war'?3:0)
  assert.equal(blockers(),3)
  const hp=guard.hp,life=volunteer.hp
  game.asCaptain(1,()=>b.fight.strike(guest,'light',30))
  assert.equal(guard.hp<hp,mode==='war')
  assert.equal(volunteer.hp<life,mode==='war')
  if(mode==='war'){
    const damaged=siegeDefenders(frame(1))
    assert.equal(damaged.length,3)
    assert.ok(damaged[0].hp<before[0].hp&&damaged[2].hp<before[2].hp)
    assert.equal(damaged[1].hp,before[1].hp)
    guard.hp=0
    assert.equal(blockers(),2)
    assert.equal(siegeDefenders(frame(1)).length,2)
    other.y=town.y+226
    assert.equal(blockers(),1)
    volunteer.x=town.x+230
    assert.equal(blockers(),0)
    assert.equal(siegeDefenders(frame(1)).length,0)
  }
})
