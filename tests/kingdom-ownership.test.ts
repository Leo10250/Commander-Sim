import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { dist2, type Kingdoms, type Side, type Vec } from '../src/game/model'
import { guestOrder } from '../src/game/adventureOrders'
import { hireTarget, trainingOptions, trainingTarget } from '../src/game/workshop'
import { wildPlaces } from '../src/game/wilderness'
import { pack, unpackExpedition } from '../src/game/wire'
import { withEscorts } from './fieldParty'

function world(kingdoms: Kingdoms = 'peace') {
  const g = new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],kingdoms},true)
  const b = g.basin!, j = b.journey!
  const tick = (n:number) => { for (let i=0;i<n;i++) g.advance(true) }
  tick(6)
  const frame = (id:Side) => g.asCaptain(id,()=>unpackExpedition(pack(g)).basin!.journey!)
  const move = (id:Side,p:Vec,dx=0) => Object.assign(g.captain(id),{x:p.x+dx,y:p.y})
  const troop = (id:Side) => b.units(0).filter(u=>u.hp && u.captain===id)
  return {g,b,j,tick,frame,move,troop}
}

for (const id of [0,1] as const) {
  const other = id ? 0 : 1
  test(`captain ${id} alone can hire at their workshop even with both rulers in town`,()=>{
    const {g,b,j,move,troop} = world()
    const town = b.frontier!.towns[id ? 12 : 1]
    move(id,town)
    assert.ok(g.asCaptain(id,()=>j.found(-1)))
    move(other,town)
    const house = j.guilds.receive(town,'machine')!
    j.guilds.observed(id).push(house.unit)
    house.established = 1
    const before = troop(id).length, theirs = troop(other).length
    g.asCaptain(other,()=>j.guilds.act(false))
    assert.equal(house.made,0)
    assert.equal(troop(other).length,theirs)
    g.asCaptain(id,()=>j.guilds.act(false))
    assert.equal(house.made,1)
    assert.equal(troop(id).length,before+1)
    assert.equal(troop(other).length,theirs)
  })

  test(`captain ${id} owns the bell, crown progress and following dead`,()=>{
    const {g,b,j,move,frame,tick} = world()
    const town = b.frontier!.towns[1]
    const dead = j.unliving, bell = dead.parish.bell(town,town.id)
    bell.state = 'black'
    b.creatures = b.creatures.filter(m=>dist2(m,bell)>300**2)
    move(id,bell)
    move(other,bell,-410)
    assert.ok(g.asCaptain(id,()=>dead.rite(false,bell.id,undefined,true)))
    assert.equal(bell.captain,id)
    assert.equal(frame(id).afterlife!.crown.raised,3)
    assert.equal(frame(other).afterlife!.crown.raised,0)
    const allies = dead.view.allies.filter(a=>a.undead.home===bell.id)
    assert.equal(allies.length,4)
    assert.ok(allies.every(a=>a.undead.captain===id))
    move(id,bell,390)
    const start = allies.reduce((n,a)=>n+a.x,0)
    tick(90)
    assert.ok(allies.reduce((n,a)=>n+a.x,0)>start+40)
  })

  test(`captain ${id} keeps a shrine power when the other player stands on the drop`,()=>{
    const {g,b,j,move,frame} = world()
    const gods = j.gods, shrine = gods.view.shrines.find(s=>s.kind==='architect')!
    move(id,shrine)
    g.asCaptain(id,()=>gods.act())
    const boss = b.creatures.find(m=>m.id===shrine.id)!
    boss.hp=0
    gods.death(boss)
    move(other,shrine.loot!)
    move(id,shrine.loot!,200)
    gods.advance()
    assert.ok(shrine.loot)
    move(id,shrine.loot)
    gods.advance()
    assert.equal(shrine.earned,g.tick)
    assert.equal(frame(other).forgotten!.shrines.find(s=>s.kind==='architect')!.partnerOwned,true)
    g.asCaptain(other,()=>gods.horn())
    assert.equal(gods.view.towers.length,0)
    g.asCaptain(id,()=>gods.horn())
    assert.equal(gods.view.towers.length,2)
    assert.ok(gods.view.towers.every(t=>t.captain===id))
  })

  test(`captain ${id} gets unique equipment, their soldier's finds and the later rush recruit`,()=>{
    const {g,j,move,troop} = world()
    assert.ok(g.asCaptain(id,()=>j.join(g.heroes[0],'shield')))
    const h=g.captain(other), bag=j.treasures, rush=j.nations.rush
    move(id,h)
    const site={x:h.x,y:h.y,id:91,at:g.tick,kind:'dragon' as const,stage:0 as const,
      claimed:false,known:true,stock:9,cut:0,sold:0,changed:g.tick}
    rush.view.sites.push(site)
    g.asCaptain(id,()=>{
      assert.ok(rush.act())
      assert.ok(bag.award('sunfall',h))
    })
    j.relics.advance()
    for(const item of ['sunfall','phoenix'] as const){
      assert.equal(j.relics.bearer(item),g.captain(id))
      assert.ok(bag.forSeat(id).found.includes(item))
      assert.ok(!bag.forSeat(other).found.includes(item))
    }
    g.asCaptain(other,()=>{bag.equip('weapon','sunfall');bag.equip('armor','phoenix')})
    assert.equal(bag.forSeat(id).offer?.id,'sunfall')
    assert.equal(bag.forSeat(id).worn.weapon,undefined)
    assert.ok(g.asCaptain(id,()=>bag.chooseWeapon({...bag.forSeat(id).offer!,type:'weaponChoice',round:g.round,action:'equip'})))
    assert.equal(bag.forSeat(id).worn.weapon,'sunfall')
    assert.equal(bag.forSeat(id).worn.armor,'phoenix')
    assert.notEqual(bag.forSeat(other).worn.weapon,'sunfall')
    assert.notEqual(bag.forSeat(other).worn.armor,'phoenix')
    const i=wildPlaces().findIndex((p,i)=>p.kind==='cache'&&bag.cache(i).some(k=>k!=='glacier'))
    const find=bag.cache(i).find(k=>k!=='glacier')!
    bag.open(wildPlaces()[i],troop(id)[0])
    assert.ok(bag.forSeat(id).found.includes(find))
    assert.ok(!bag.forSeat(other).found.includes(find))
    Object.assign(site,{stage:2})
    const before=troop(id).length
    assert.equal(g.asCaptain(other,()=>rush.act()),false)
    assert.equal(g.asCaptain(id,()=>rush.act()),true)
    assert.equal(troop(id).length,before+1)
  })

  test(`only captain ${id} can use their Eternal Crown, even beside the same grave`,()=>{
    const {g,j,move,frame}=world()
    const dead=j.unliving,h=g.captain(id)
    dead.view.relic={x:h.x,y:h.y}
    move(other,h,190)
    dead.advance()
    assert.equal(frame(id).afterlife!.crown.stage,1)
    assert.equal(frame(other).afterlife!.crown.stage,0)
    assert.equal(g.asCaptain(other,()=>dead.rite(false,'throne')),false)
    assert.ok(g.asCaptain(id,()=>dead.rite(false,'throne')))
    move(other,h)
    const grave=dead.remember(h,'shield')
    assert.equal(g.asCaptain(other,()=>dead.rite(false,'crown')),false)
    assert.equal(dead.view.allies.length,0)
    assert.equal(g.asCaptain(id,()=>dead.rite(false,'crown')),true)
    assert.ok(!dead.view.graves.includes(grave))
    assert.equal(dead.view.allies[0].undead.captain,id)
  })

  test(`captain ${id}'s followers defend against a wolf biting behind the line despite a closer decoy`,()=>{
    const {g,b,troop,move} = world()
    withEscorts(g)
    const h=g.captain(id)
    move(id,h,400)
    const band=troop(id)
    assert.ok(band.length>=2)
    for (const u of band) Object.assign(u,{x:h.x+15,y:h.y,wait:0})
    const wolf=b.wild.roamer('wolf',{x:h.x-8,y:h.y},200)
    const decoy=b.wild.roamer('guard',{x:h.x+22,y:h.y},500)
    g.commandArmy(h,'follow')
    g.army.update(g)
    assert.ok(wolf.hp<wolf.max)
    assert.equal(decoy.hp,decoy.max)
  })

  test(`captain ${id}'s escort fights a real wolf pack while the player is idle`,()=>{
    const {g,b,j,move,troop,tick}=world()
    const den=wildPlaces().find(p=>p.kind==='lair')!
    const h=move(id,den,-150)
    h.invuln=0
    g.asCaptain(id,()=>{
      for(let i=0;i<18;i++)assert.ok(j.join(h,i%3?'shield':'archer'))
    })
    const band=troop(id)
    band.forEach((u,i)=>Object.assign(u,{x:h.x+24*Math.cos(i),y:h.y+24*Math.sin(i)}))
    g.commandArmy(h,'follow')
    const hp=h.hp
    tick(12) // The wilderness spawns the pack when we enter the den.
    const wolves=b.creatures.filter(m=>m.kind==='wolf' && dist2(m,h)<400**2)
    assert.ok(wolves.length)
    tick(228)
    // The pack takes turns lunging, so damage can be spread across all five.
    assert.ok(wolves.reduce((damage,m)=>damage+m.max-m.hp,0)>=wolves[0].max)
    assert.ok(band.some(u=>u.actionAt))
    assert.equal(h.hp,hp)
  })
}

test('Only the guest can spend their own town supplies while ordering from afar',()=>{
  const {g,b,j,frame,move,troop}=world('war')
  const town=b.frontier!.towns[12]
  move(1,town)
  assert.ok(g.asCaptain(1,()=>j.found(-1)))
  const q=j.guilds.house(town.id)!
  assert.ok(q.established)
  assert.equal(trainingOptions(town,q).length,11)
  assert.equal(frame(1).diaspora!.houses.find(h=>h.town===town.id)?.unit,q.unit)
  move(1,town,680)
  q.made=2
  const store=j.wealth.stores[town.id].stock
  store.storm=2
  const prior=q.unit,before=troop(1).length
  const train=trainingTarget(q,'thunder')
  j.guilds.observed(1).push('thunder')
  const valid=(target:string,lead=false)=>guestOrder({type:'guilds',round:g.round,lead,target},g)
  assert.equal(valid('guilds:lead:1',true),false)
  assert.equal(valid('guilds:send:1'),false)
  assert.equal(valid(train),true)
  j.guilds.act(false,train)
  assert.equal(q.unit,prior)
  g.asCaptain(1,()=>j.guilds.act(false,train))
  assert.equal(q.unit,'thunder')
  const hire=hireTarget(q,0)
  assert.ok(valid(hire))
  j.guilds.act(false,hire)
  assert.equal(store.storm,2)
  g.asCaptain(1,()=>{
    j.guilds.act(false,hire)
    j.guilds.act(false,hire)
  })
  assert.equal(store.storm,1)
  assert.equal(troop(1).length,before+1)
  const unit=troop(1).find(u=>j.guilds.member(u)?.town===town.id)!
  assert.ok(unit&&dist2(unit,town)<280**2)
  assert.equal(j.guilds.member(unit)?.kind,'thunder')
})

test('In a shared kingdom a simultaneous hire goes to the first requester, even from afar',()=>{
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,town=b.frontier!.towns[12]
  b.land.occupy(town.site,0)
  town.owner=0
  const q=j.guilds.open(town)!
  j.guilds.view.observed=[q.unit]
  Object.assign(g.captain(0),{x:town.x,y:town.y})
  Object.assign(g.captain(1),{x:town.x+700,y:town.y})
  const order=hireTarget(q,0)
  g.asCaptain(1,()=>j.guilds.act(false,order))
  g.asCaptain(0,()=>j.guilds.act(false,order))
  const recruits=j.guilds.view.members.filter(k=>k.town===town.id&&k.side===0)
  assert.equal(recruits.length,1)
  assert.equal(b.units(0)[recruits[0].soldier!].captain,1)
  assert.equal(q.made,1)
})

test('defending the guest capital during a Blood Moon grants her kingdom the ward',()=>{
  const {g,b,j,move}=world()
  const town=b.frontier!.towns[12]
  move(1,town)
  g.asCaptain(1,()=>{
    assert.ok(j.found(-1))
    j.founded=true
  })
  const dead=j.unliving
  dead.moon(0,town.id)
  dead.eclipse.advance()
  const moon=dead.view.moon!
  assert.ok(moon.remaining)
  g.tick=moon.ends
  dead.eclipse.advance()
  assert.equal(b.realms!.team(1).ward,15)
  assert.equal(b.realms!.team(0).ward,0)
})

test('a guest who qualifies for boss spoils retains credit if the rival AI finishes the fight',()=>{
  const {g,b,tick}=world()
  b.wild.schedule('boss',0)
  tick(4)
  const boss=b.creatures.find(m=>m.kind==='overlord'&&!m.divinity)!
  assert.ok(boss)
  const host=b.realms!.team(0),guest=b.realms!.team(1)
  const before=[host.points,guest.points]
  g.asCaptain(1,()=>b.wild.damage(boss,boss.hp*.4,0,false,true))
  assert.ok(b.wild.damage(boss,boss.hp,1,false,true))
  assert.ok(guest.points>before[1])
  assert.equal(host.points,before[0])
})

test('the other player cannot collect a guild gift at the guest’s port',()=>{
  const {g,j,move}=world()
  const princes=j.nations.princes,h=g.captain(1)
  move(0,h)
  princes.view.markets.push({x:h.x,y:h.y,rank:2,owner:-1,quarters:[],built:g.tick,tribute:0,voyages:2})
  const port=princes.view.markets.at(-1)!
  g.asCaptain(1,()=>{
    j.founded=true
    assert.ok(princes.act())
  })
  assert.equal(port.captain,1)
  port.rank=3
  assert.equal(princes.act(),false)
  assert.equal(port.gift,undefined)
  assert.ok(g.asCaptain(1,()=>princes.act()))
  assert.equal(j.treasures.forSeat(1).worn.armor,'tide')
  assert.ok(!j.treasures.forSeat(0).found.includes('tide'))
})
