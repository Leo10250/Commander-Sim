import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { WatchTarget } from '../src/view/watchTarget'

function start(){
  const game=new Battle(40,1,{growth:true,adventure:true,opening:true,plans:[defaultPlan(),defaultPlan()],seed:351},true)
  deployTrial(game,'eyes')
  const j=game.basin!.journey!,siege=j.conquest!.rival!.siege!
  assert.ok(j.banners!.order({action:'siege',town:siege.target!,wait:false}))
  const frame=(ready=()=>true)=>{
    for(let i=0;i<1250&&!ready();i++){game.advance(true);game.fx.length=0}
    assert.ok(ready())
    return unpackSolo(pack(game))
  }
  return {siege,frame}
}

test('Watch company stays with the banner, while Watch Noll stays where he fell',()=>{
  const {siege,frame}=start()
  const march=frame(),guard=WatchTarget.squad(march,siege.active!.group)!
  const noll=WatchTarget.unit(march,guard.slot!)!
  assert.equal(guard.person,undefined)
  assert.equal(noll.name,'Noll')
  assert.equal(guard.name,'Noll')
  assert.ok(WatchTarget.options(march).some(w=>w.name==='Iris'))
  const second=frame(()=>siege.active?.phase==='capture')
  guard.update(second)
  noll.update(second)
  assert.equal(guard.name,'Noll')
  const down=frame(()=>siege.active?.handoff!==undefined)
  const late=WatchTarget.squad(down,siege.active!.group)!
  guard.update(down)
  noll.update(down)
  assert.ok(guard.fallen&&noll.fallen)
  assert.equal(guard.heir?.name,'Cedric')
  const last=noll.point
  const end=frame(()=>!siege.active)
  late.update(end)
  assert.equal(late.name,'Cedric')
  assert.ok(late.transfer.includes('Noll'))
  guard.update(end)
  noll.update(end)
  assert.equal(guard.name,'Cedric')
  assert.equal(guard.result?.name,'Cedric')
  assert.ok(guard.transfer.includes('Noll')&&guard.transfer.includes('Cedric'))
  assert.equal(guard.slot,guard.leader!.slot)
  assert.equal(noll.name,'Noll')
  assert.equal(noll.slot,undefined)
  assert.equal(noll.leader?.name,'Cedric')
  assert.deepEqual(noll.point,last)
  const later=frame()
  later.tick+=600
  guard.update(later)
  assert.equal(guard.result,undefined)
  assert.equal(guard.name,'Cedric')
  assert.equal(guard.transfer,'')
})

test('Watching a soldier cannot transfer to a replacement or an enemy',()=>{
  const f=start().frame()
  const guard=WatchTarget.options(f).find(w=>w.name==='Noll')!
  const rank=guard.company!.members.find(m=>m.name==='Otto')!
  const target=WatchTarget.unit(f,rank.slot)!
  assert.equal(target.name,'Otto')
  assert.equal(target.color,guard.color)
  const last=target.point
  f.friendlyLives![rank.slot]++
  f.armies[0][rank.slot].x+=500
  target.update(f)
  assert.ok(target.fallen)
  assert.equal(target.slot,undefined)
  assert.deepEqual(target.point,last)
  assert.equal(WatchTarget.unit(f,-1),undefined)
  assert.equal(WatchTarget.options(f).some(w=>w.name==='Rurik'),false)
})

test('A co-ruler can watch an ally without inheriting their orders, separate kingdoms cannot follow them',()=>{
  const f=start().frame(),j=f.basin!.journey!
  const guard=WatchTarget.options(f).find(w=>w.name==='Noll')!
  const ally=guard.company!.members.find(m=>m.name==='Otto')!.slot
  const own=guard.slot!
  j.company=[own]
  j.partnerCompany=[ally]
  // Model the same number on two different captains' field maps.
  const group=f.armies[0][own].group!
  f.armies[0][ally].group=group
  const friend=WatchTarget.unit(f,ally)!
  assert.ok(friend.partner)
  assert.equal(friend.group,0)
  assert.ok(!WatchTarget.squad(f,group)!.partner)
  for(const mode of ['peace','war'] as const){
    j.realms={mode,captain:0,otherTowns:[],otherWild:[],otherPosts:[],otherFounded:false,
      otherSeat:-1,limit:20,population:1,entered:1,canRecruit:true,paid:0}
    assert.equal(WatchTarget.unit(f,ally),undefined)
    assert.ok(WatchTarget.unit(f,own))
    assert.ok(!WatchTarget.options(f).some(w=>w.slot===ally))
    const last=friend.point
    f.armies[0][ally].x+=500
    friend.update(f)
    assert.equal(friend.slot,undefined)
    assert.deepEqual(friend.point,last)
  }
})
