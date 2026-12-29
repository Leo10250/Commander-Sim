import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Kind } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack,unpackSolo } from '../src/game/wire'

function battle(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,h=g.heroes[0],l=j.legion
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  function add(k:Kind,x=0,y=0){
    const i=b.teams[0].muster!.entered
    assert.ok(j.join({x:h.x+x,y:h.y+y},k))
    return b.units(0)[i]
  }
  return {g,b,j,h,l,step,add}
}

test('A captain earns a standard, survives one last stand, then leaves it to an actual survivor',()=>{
  const {g,b,j,h,l,step}=battle()
  deployTrial(g,'line')
  step(164)
  const v=l.view!,u=b.units(0)[v.captain]
  assert.ok(u.hp && v.members.includes(u.slot))
  const name=v.name
  assert.equal(v.first,'iron')
  assert.ok(!v.fallen)
  b.fight.hurt(u,7000,h)
  assert.equal(u.hp,1)
  assert.ok(v.drills.includes('oath'))
  b.fight.hurt(u,7000,h)
  assert.equal(u.hp,0)
  assert.equal(v.captain,-1)
  const flag=unpackSolo(pack(g)).basin!.journey!.standard!.fallen!
  assert.ok(flag && !v.members.includes(u.slot))
  Object.assign(h,{x:flag.x,y:flag.y})
  step(54)
  assert.ok(v.captain>=0 && v.captain!==u.slot && b.units(0)[v.captain].hp)
  assert.notEqual(name,v.name)
  assert.equal(v.previous[0],name)
  assert.ok(!v.fallen && j.legion.knows(b.units(0)[v.captain],'iron'))
})

test('Move a lost banner out of a rout. A recruit can inherit it and the returning guard deals real damage',()=>{
  const {b,h,l,step,add}=battle()
  const a=add('shield'), second=add('pike',18)
  l.feat(a,'rush')
  const v=l.view!
  b.game.fallen(Object.assign(a,{hp:0}))
  b.game.fallen(Object.assign(second,{hp:0}))
  step(54)
  assert.ok(v.carried && v.fallen)
  h.x+=230
  step(6)
  assert.ok(Math.abs(v.fallen.x-h.x)<5)
  const successor=add('knight')
  step(6)
  assert.equal(v.captain,successor.slot)
  const foe=b.wild.roamer('invader',{x:h.x+75,y:h.y},750)
  assert.equal(b.horn(h),true)
  step(16)
  assert.ok(v.sparks.some(q=>q.kind==='rally'))
  assert.ok(foe.hp<=640)
  assert.equal(b.teams[0].horn,0)
})

test('A captain brings drills home. Local volunteers and a rebuilt garrison inherit them, unrelated replacements do not',()=>{
  const {b,h,l,step,add,j}=battle()
  const town=b.frontier!.towns.find(t=>t.site===5)!
  h.x=town.x;h.y=town.y
  const c=add('knight'),second=add('shield',29)
  l.feat(c,'giant')
  assert.ok(l.knows(second,'mountain'))
  j.win(town)
  assert.equal(j.found(),true)
  assert.ok(j.schools.includes('pike'))
  step(45)
  assert.ok(j.schools.includes('armored') && l.view!.towns.includes(town.id))
  const local=b.units(0)[b.teams[0].muster!.entered-1]
  assert.ok(local.hp && l.knows(local,'mountain'))
  j.stand.raise(town,true,h)
  assert.ok(l.knows(j.stand.guards(town.id)[0],'mountain'))
  second.group=1
  assert.ok(l.knows(second,'mountain'))
  b.game.fallen(Object.assign(second,{hp:0}))
  b.arrive(second,0,h)
  assert.equal(l.knows(second,'mountain'),false)
})

test('Founding deeds change the horn. A rescue shelters the hero and a wing strike calls a volley',()=>{
  for(const deed of ['sky','rescue'] as const){
    const {b,j,l,h,add,step}=battle()
    const c=add(deed==='sky'?'archer':'healer')
    add('pike',24)
    const target=b.wild.roamer('invader',{x:h.x+116,y:h.y},510)
    l.feat(c,deed)
    b.teams[0].horn=100
    assert.ok(b.horn(h))
    if(deed==='rescue'){
      assert.equal(j.stand.protect(h,60,target),0)
      assert.equal(j.stand.protect(h,60,target),60)
    }else{
      assert.equal(j.stand.cues.filter(q=>q.kind==='salvo').length,3)
      step(22)
      assert.ok(target.hp<510)
    }
  }
})
