import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, REWARDS } from '../src/game/content'
import { SETTLEMENTS } from '../src/game/kingdom'
import type { Kingdoms, Side } from '../src/game/model'
import { MEMORY_SECONDS } from '../src/game/townMemory'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function world(kingdoms?:Kingdoms,guards=false) {
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    kingdoms,plans:[defaultPlan(),defaultPlan()]},true)
  if(guards)withEscorts(game)
  for(let i=0;i<6;i++)game.advance()
  const b=game.basin!,j=b.journey!,f=b.frontier!,a=j.banners!,t=f.towns[1]
  const owner=kingdoms?1:0
  const move=(id:Side)=>Object.assign(game.captain(id),{x:t.x,y:t.y})
  move(owner)
  game.asCaptain(owner,()=>{
    if(kingdoms)assert.ok(j.found(-1))
    else t.owner=b.sites[t.site].owner=0
    assert.ok(f.roadsfolk!.fellowship.enlist(t,'Aldric'))
    const slot=f.view.fellowship!.find(c=>c.name==='Aldric')!.index
    assert.ok(a.order({action:'captain',town:t.id,slot}))
  })
  const hall=j.stewards![0]
  const frame=(id:Side)=>game.asCaptain(id,()=>unpackExpedition(pack(game)).basin!.journey!)
  return {game,b,j,f,a,t,hall,frame,move}
}

for(const mode of ['war','peace'] as const)test(`Guest town service follows its ruler in ${mode}`,()=>{
  const {game,b,j,f,t,hall,frame,move}=world(mode,true)
  const slot=hall.slot!
  assert.equal(b.units(0)[slot].captain,1)
  f.advanceTowns(b,false)
  assert.equal(hall.slot,slot)
  assert.equal(hall.state,'working')
  assert.equal(j.banners!.captainHome(b.units(0)[slot]),t)
  assert.equal(j.memory!.reason,undefined)
  // Count just the lodge's service ticks. Neither ruler can collect the
  // other's promotion or healing by standing on the same square.
  move(0)
  const host=game.captain(0),guest=game.captain(1)
  const guards=([0,1] as const).map(id=>b.units(0).find(u=>u.hp&&u.captain===id)!)
  for(const u of guards)Object.assign(u,{x:t.x,y:t.y,hp:u.hp-25})
  const [hostHealth,guestHealth]=guards.map(u=>u.hp)
  game.army.refreshRoster(b)
  host.hp-=65
  guest.hp-=65
  const hp=host.hp,before=guest.hp
  for(let step=1;step<MEMORY_SECONDS.lodge*10;step++){
    game.tick+=6
    j.stewardService!.advance()
  }
  assert.equal(hall.stage,1)
  assert.equal(j.memory!.seconds,MEMORY_SECONDS.lodge)
  assert.equal(host.hp,hp)
  assert.ok(guest.hp>before)
  assert.equal(guards[0].hp,hostHealth)
  assert.ok(guards[1].hp>guestHealth)
  const realms=b.realms!,points=realms.team(0).points
  const earned=realms.team(1).points
  t.rank=0
  t.safeSeconds=359
  t.prosperity=SETTLEMENTS[1]
  game.tick+=60
  f.advanceTowns(b,false)
  assert.equal(t.rank,1)
  assert.equal(realms.team(0).points,points)
  assert.equal(realms.team(1).points,earned+REWARDS.develop)
  const other=frame(0),own=frame(1)
  assert.equal(own.stewards![0].slot,slot)
  for(const kind of ['steward','townGrowth'] as const){
    assert.ok(own.reports!.some(r=>r.kind===kind&&r.town===t.id))
    assert.ok(!other.reports!.some(r=>r.kind===kind&&r.town===t.id))
  }
  assert.equal(game.seatId,0)
})

test('The same refuge serves its new ruler after capture and releases the former captain',()=>{
  const {game,b,f,t,a,hall,frame,move}=world('war')
  move(0)
  const slot=hall.slot!,host=game.captain(0),guest=game.captain(1)
  const life=t.life!
  life.projects.push({x:t.x,y:t.y,kind:'refuge',lead:life.residents[0],reason:{why:'wounded',count:3},
    start:0,total:1,seconds:1,done:60,uses:0})
  host.hp=guest.hp=100
  game.tick=7*60
  f.advanceTowns(b,false)
  assert.equal(host.hp,100)
  assert.ok(guest.hp>100)
  assert.ok(frame(1).reports!.some(r=>r.kind==='settlement'&&r.event==='served'&&r.town===t.id))
  assert.ok(!frame(0).reports!.some(r=>r.kind==='settlement'&&r.town===t.id))
  const hp=guest.hp
  b.realms!.occupiedSite(t.site,0)
  game.tick+=6*60
  f.advanceTowns(b,false)
  assert.equal(hall.slot,undefined)
  assert.equal(a.captainHome(b.units(0)[slot]),undefined)
  assert.equal(b.units(0)[slot].captain,1)
  assert.ok(host.hp>100)
  assert.equal(guest.hp,hp)
  assert.equal(life.projects[0].last,game.tick)
})

test('A shared town captain cannot replace the other player’s last guard',()=>{
  const {game,b,j,a,t,hall}=world()
  game.asCaptain(1,()=>{
    for(let i=0;i<5;i++)assert.ok(j.join(t,'shield'))
    const troops=b.units(0).filter(u=>u.hp&&u.captain===1)
    assert.equal(troops.length,5)
    for(const u of troops)a.post(u,t.id)
    assert.ok(a.order({action:'garrison',town:t.id,count:1}))
    assert.ok(a.order({action:'call',town:t.id}))
    assert.equal(troops.filter(u=>a.stationed(u)).length,1)
    assert.equal(a.view!.posts.find(p=>p.town===t.id)!.guards,1)
    assert.ok(a.order({action:'garrison',town:t.id,count:'auto'}))
    assert.equal(troops.filter(u=>a.stationed(u)).length,1)
  })
  assert.ok(a.stationed(b.units(0)[hall.slot!]))
})

test('A shared lodge treats both captains on its one service clock',()=>{
  const {game,j,hall,move}=world()
  move(1)
  const host=game.captain(0),guest=game.captain(1)
  host.hp=guest.hp=100
  for(let step=0;step<MEMORY_SECONDS.lodge*10;step++){
    game.tick+=6
    j.stewardService!.advance()
  }
  assert.ok(host.hp>100)
  assert.equal(host.hp,guest.hp)
  assert.equal(hall.healed,host.hp+guest.hp-200)
})
