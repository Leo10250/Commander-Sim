import assert from 'node:assert/strict'
import test from 'node:test'
import {healAmount} from '../src/game/vitals'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import type { Kingdoms, Side, Vec } from '../src/game/model'
import { localStarfall, wildPlaces, type WildPlace } from '../src/game/wilderness'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function scene(kind:WildPlace['kind'], kingdoms:Kingdoms='peace') {
  const game = new Battle(40,1,{
    seed:351, growth:true, adventure:true, opening:true, expedition:true,
    plans:[defaultPlan(),defaultPlan()], kingdoms,
  },true)
  const b = game.basin!, realms = b.realms!, frontier = b.wild.frontier
  const i = wildPlaces().findIndex(p=>p.kind===kind), p = wildPlaces()[i]
  const move = (u:Vec,dx=0)=>Object.assign(u,{x:p.x+dx,y:p.y})
  const rank = (seat:Side)=>b.units(0).find(u=>u.captain===seat && u.hp)!
  for(const d of b.wilderness)d.guards=0
  b.creatures=[]
  const hold = (checks:number) => {
    game.army.refreshRoster(b)
    for(let n=0;n<checks;n++){
      game.tick+=6
      frontier.advance(b,()=>assert.fail('No guards in this fixture'))
    }
  }
  return {game,b,realms,i,p,frontier,move,rank,hold,guest:game.captain(1),host:game.captain(0)}
}

for(const mode of ['peace','war'] as const){
  test(mode+' · only the claimant and their troops heal at the spring',()=>{
    const {game,host,guest,move,rank,hold,realms,i}=scene('spring',mode)
    withEscorts(game)
    move(guest,40)
    hold(15)
    move(host)
    hold(5)
    assert.equal(realms.wildOwner(i),1)
    const mine=rank(1), other=rank(0)
    move(mine)
    move(other)
    host.hp=guest.hp=mine.hp=other.hp=10
    hold(5)
    assert.deepEqual([host.hp,guest.hp,other.hp,mine.hp],[10,10+healAmount(guest,28),10,18])
  })

  test(mode+' · a distant company secures relic, drake and starfall for its ruler',()=>{
    const {game,b,i,frontier,realms,host,guest,move,rank,hold}=scene('caldera',mode)
    withEscorts(game)
    move(rank(1))
    move(host,185)
    move(guest,340)
    hold(21)
    assert.equal(realms.wildOwner(i),1)
    assert.equal(realms.team(1).relic?.source,'battle')
    assert.equal(realms.team(0).relic,undefined)
    assert.ok(b.units(0).some(u=>u.captain===1 && u.hp && u.kind==='fireDrake'))
    const stars=(seat:Side)=>game.asCaptain(seat,()=>localStarfall(unpackExpedition(pack(game)).basin,0))
    assert.equal(stars(0),0)
    assert.equal(stars(1),3)
    move(game.heroes[1],90)
    frontier.starfall(b,host)
    assert.equal(b.zones.length,0)
    game.asCaptain(1,()=>frontier.starfall(b,guest))
    assert.ok(b.zones.some(z=>z.kind==='spell'))
    assert.equal(b.zones.some(z=>z.tx===host.x && z.ty===host.y),mode==='war')
  })
}

test('claiming a deserted den starts fresh and teaches just the new owner',()=>{
  const {game,b,i,realms,host,guest,move,hold}=scene('lair')
  move(host)
  hold(19)
  move(host,300)
  move(guest)
  hold(1)
  assert.equal(b.wilderness[i].owner,-1)
  hold(19)
  assert.equal(realms.wildOwner(i),1)
  assert.equal(b.journey!.founding?.deeds.wolfRider,undefined)
  assert.ok(game.asCaptain(1,()=>b.journey!.founding?.deeds.wolfRider))
})

test('an AI stockade captured by a detached company credits only its own kingdom',()=>{
  const {b,i,realms,host,guest,move,rank,hold}=scene('stockade')
  withEscorts(b.game)
  const town = b.frontier!.towns.find(t=>t.wild===i)!
  town.owner=b.wilderness[i].owner=1
  move(host,240)
  move(guest,510)
  move(rank(1))
  const before=realms.team(1).captures
  hold(40)
  assert.equal(realms.owner(town),1)
  assert.equal(realms.team(1).captures,before+1)
  assert.equal(realms.team(0).captures,0)
  move(b.game.heroes[1])
  hold(40)
  assert.equal(realms.owner(town),1)
})
