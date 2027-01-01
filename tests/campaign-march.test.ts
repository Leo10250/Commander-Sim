import assert from 'node:assert/strict'
import test from 'node:test'
import { CROSSINGS, travelFactor } from '../src/game/atlas'
import { Battle } from '../src/game/battle'
import { TYPES, defaultPlan } from '../src/game/content'
import { followContact, pursuit, sendFieldOrder } from '../src/game/fieldCommand'
import { raiseLandscape } from '../src/game/landscape'
import { CAMPS, MARCH_SPEED, MID, RUN_SPEED, SIDES, dist2, foe, neutral, type Side } from '../src/game/model'
import { reserved } from '../src/game/selection'
import { updateSquads } from '../src/game/squads'
import { withEscorts } from './fieldParty'

function campaign(kingdoms?:'peace'|'war',clear=true){
  const g=withEscorts(new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()]},true))
  const b=g.basin!,j=b.journey!,dead=j.unliving
  const origin={x:MID.x-1750,y:CROSSINGS[3]+215}
  // Measure free walking separately from collision, combat and pathfinding.
  if(clear)raiseLandscape([{...origin,r:1300}])
  b.creatures=[]
  for(const u of b.units(1))u.hp=0
  const troops=(id:Side)=>b.units(0).filter(u=>u.hp&&u.captain===id)
  for(const id of SIDES){
    Object.assign(g.captain(id),{x:origin.x,y:origin.y+id*640})
    for(const [i,u] of troops(id).entries())Object.assign(u,{x:origin.x-580,y:origin.y+id*640+100*i})
  }
  const step=(ticks:number)=>{for(let i=0;i<ticks;i++)g.advance()}
  const deadStep=(ticks:number)=>{for(let i=0;i<ticks;i++){g.tick+=2;dead.advance()}}
  return {g,b,j,origin,dead,troops,step,deadStep}
}

test('Follow, field dispatch and recall use each soldier’s actual speed on either seat',()=>{
  for(const id of SIDES){
    const {g,b,j,troops,step,origin}=campaign('peace')
    const h=g.captain(id),units=troops(id)
    Object.assign(h,origin)
    Object.assign(g.captain(foe(id)),{x:origin.x+700,y:origin.y})
    for(const [i,u] of units.entries())Object.assign(u,{x:h.x-580,y:h.y+100*i})
    for(const u of troops(foe(id)))Object.assign(u,{x:h.x+690,y:h.y+120})
    assert.deepEqual(units.map(u=>u.kind),['shield','archer'])
    const slots=units.map(u=>u.slot)
    for(const order of ['follow','send','recall']){
      g.asCaptain(id,()=>{
        if(order==='send'){
          assert.equal(sendFieldOrder(b,0,slots,{mission:'guard',site:-1,post:-1,x:h.x+330,y:h.y}),1)
        }else assert.equal(j.banners!.tactics.issue({tactic:'follow',whole:true,slots}),'tactic')
      })
      const traveled=units.map(()=>0)
      for(let tick=0;tick<30;tick++){
        const before=units.map(u=>({x:u.x,y:u.y,limit:u.base*TYPES[u.kind].speed*travelFactor(u)}))
        step(2)
        for(const [i,u] of units.entries()){
          const speed=Math.sqrt(dist2(before[i],u))*30
          assert.ok(speed<=before[i].limit+.01,`${id} ${u.kind} ${order} moved at ${speed}`)
          traveled[i]+=speed/before[i].limit
        }
      }
      // A soldier eases off briefly at a turn in the route.
      assert.ok(traveled.every(distance=>distance>26))
    }
  }
})

test('A captain can run ahead or use the Shift march to keep the column together',()=>{
  const {g,origin,troops,step}=campaign()
  const h=g.captain(0),units=troops(0)
  for(const [i,u] of units.entries())Object.assign(u,{x:origin.x-55,y:origin.y-30+i*60})
  g.input(0,{...neutral(),dx:MARCH_SPEED/RUN_SPEED})
  step(180)
  assert.ok(units.every(u=>u.hp&&dist2(u,h)<155**2))
  g.input(0,{...neutral(),dx:1})
  step(155)
  assert.ok(units.every(u=>dist2(u,h)>240**2))
})

test('Undead keep their own gait instead of inheriting a moving captain’s speed',()=>{
  const {g,origin,dead,deadStep}=campaign('peace')
  const h=g.captain(1)
  h.moving=true
  const ranks=g.asCaptain(1,()=>[
    dead.spawn('ghoul',origin,0,true),
    dead.spawn('giant',origin,0,true),
    dead.spawn('knight',origin,0,true),
    dead.spawn('dragon',origin,0,true),
  ])
  const speeds=[68+Math.abs(ranks[0].id%11),62,114,167]
  for(let i=0;i<60;i++){
    h.x+=RUN_SPEED/30
    const before=ranks.map(({x,y})=>({x,y}))
    deadStep(1)
    for(const [k,m] of ranks.entries())assert.ok(Math.abs(Math.sqrt(dist2(m,before[k]))*30-speeds[k])<1e-5)
  }
  assert.ok(ranks.every(m=>dist2(m,h)>310**2))
})

test('A large raised column settles behind each captain with a clear path ahead, including the last rank',()=>{
  const {g,j,dead,deadStep}=campaign('peace')
  for(const id of SIDES)g.asCaptain(id,()=>{
    for(let i=0;i<75;i++)dead.spawn('ghoul',g.captain(id),0,true)
  })
  deadStep(200)
  for(const id of SIDES)g.asCaptain(id,()=>{
    const h=g.captain(id),dir=g.army.marchDirection(id)
    const units=dead.view.allies.filter(m=>m.undead.captain===id)
    assert.equal(units.length,75)
    for(const [i,m] of units.entries()){
      assert.ok(dist2(m,h)>74**2)
      assert.ok((m.x-h.x)*dir.x+(m.y-h.y)*dir.y<0)
      assert.ok(units.slice(i+1).every(n=>dist2(m,n)>17**2))
    }
    assert.equal(j.banners!.view!.marching,0)
  })
})

test('Woodland detours do not send obstructed ranks back onto the captain’s position',()=>{
  const {g,dead,deadStep}=campaign('peace',false),h=g.captain(0)
  for(let i=0;i<75;i++)dead.spawn('ghoul',h,0,true)
  deadStep(200)
  assert.ok(dead.view.allies.every(m=>dist2(m,h)>45**2))
})

test('A soldier in the pass cannot receive field orders, attacks or a delayed blast at the old position',()=>{
  const {g,b,origin,troops}=campaign('war')
  const [guest]=troops(1),[host]=troops(0)
  Object.assign(guest,{x:origin.x+22,y:origin.y,away:true,captive:true})
  Object.assign(host,origin)
  const hp=guest.hp
  const h=g.captain(0)
  h.dir=0
  assert.ok(reserved(b,guest))
  assert.equal(g.asCaptain(1,()=>sendFieldOrder(b,0,[guest.slot],{...origin,mission:'guard',site:-1,post:-1})),'empty')
  b.fight.strike(h,'heavy',55)
  assert.ok(b.fight.warn('volley',0,host,guest,100,.01,32))
  b.fight.update()
  b.fight.hurt(guest,99,host)
  assert.equal(guest.hp,hp)
  assert.equal(guest.stun,0)
  Object.assign(guest,CAMPS[1])
  b.units(1)[0].hp=50
  b.land.add(1,-1,'yard',{x:CAMPS[1].x-190,y:CAMPS[1].y},true)
  assert.equal(b.exposed(1),false,'a soldier in the pass cannot expose a distant camp')
  delete guest.away
  delete guest.captive
  assert.equal(b.exposed(1),true)
})

test('A march to a rival flag only ends after posted wardens and the rival army have left',()=>{
  for(const id of SIDES){
    const {g,b,dead,troops}=campaign('war')
    const other=foe(id),town=b.frontier!.towns.find(t=>t.wild>=0)!
    const [attacker]=troops(id),[defender]=troops(other)
    const at={x:town.x,y:town.y}
    g.asCaptain(other,()=>{
      b.wilderness[town.wild].owner=0
      b.realms!.occupiedWild(town.wild,other)
      b.frontier!.roadsfolk!.postWardens(town,town,1)
    })
    const outside={x:town.x+180,y:town.y}
    const [guard,...others]=b.frontier!.view.folk!.filter(v=>v.posted&&v.home===town.id)
    for(const v of others)v.hp=0
    Object.assign(guard,outside)
    Object.assign(g.captain(other),{x:town.x-650,y:town.y})
    for(const u of troops(other))Object.assign(u,{x:town.x-650,y:town.y})
    Object.assign(g.captain(id),at)
    Object.assign(attacker,at)
    g.tick=1
    g.army.refreshRoster(b)
    g.asCaptain(id,()=>{
      const goal={...at,site:-1,post:-1,mission:'attack' as const}
      assert.equal(sendFieldOrder(b,0,[attacker.slot],goal),1)
      const engaged=()=>{
        updateSquads(b,0)
        return b.teams[0].squads[0]?.mission==='attack'
      }
      assert.equal(engaged(),true,'a posted warden can still stop the transfer')
      guard.hp=0
      assert.equal(b.realms!.defenders(town),0)
      const raised=g.asCaptain(other,()=>dead.spawn('ghoul',outside,0,true))
      assert.equal(engaged(),true,'an enemy summon is still defending')
      raised.hp=0
      Object.assign(defender,outside)
      assert.equal(engaged(),true,'an enemy soldier is still defending')
      Object.assign(defender,at,{away:true,captive:true})
      assert.equal(engaged(),false,'a soldier in the pass cannot defend a distant settlement')
    })
  }
})

test('Raised soldiers keep a named enemy building as their target until ownership changes',()=>{
  for(const mode of ['peace','war'] as const){
    const {g,b,dead,deadStep}=campaign(mode)
    const site=1,t=b.sites[site],at={x:t.x,y:t.y}
    const barracks=g.asCaptain(1,()=>{
      b.land.occupy(site,0)
      b.realms!.occupiedSite(site,1)
      return b.land.add(0,site,'barracks',at,true)
    })
    const point={x:t.x+44,y:t.y}
    Object.assign(g.captain(0),point)
    const m=dead.spawn('giant',point,0,true)
    b.survey[0].refresh(b,0)
    const goal={...at,site:-1,post:b.buildings.indexOf(barracks),mission:'siege' as const}
    if(mode==='peace'){
      // A siege submitted after a truce must not displace the last order.
      assert.equal(sendFieldOrder(b,0,[],goal,[m.id]),'blocked')
      assert.equal(m.undead.command,undefined)
      assert.equal(sendFieldOrder(b,0,[],{...goal,mission:'guard'},[m.id]),0)
    }else assert.equal(sendFieldOrder(b,0,[],goal,[m.id]),0)
    const post=m.undead.command!.post!
    followContact(b,0,post)
    assert.equal(pursuit.get(post)===barracks,mode==='war')
    deadStep(48)
    assert.equal(barracks.hp<barracks.max,mode==='war')
    b.realms!.occupiedSite(site,0)
    followContact(b,0,post)
    assert.equal(pursuit.has(post),false)
  }
})

for(const kind of ['warrior','archer','ghoul'] as const)
  test(kind+' on Follow clears visible defenses at the captain’s flag without a second command',()=>{
    for(const objective of ['camp','town','rival'] as const){
      const {g,b,dead,troops,step}=campaign(objective==='rival'?'war':'peace')
      const site=objective==='camp'?-1:1,flag=site<0?CAMPS[1]:b.sites[site]
      const at={x:flag.x,y:flag.y}
      b.buildings.length=0
      for(const u of b.units(0))if(u.hp)Object.assign(u,{x:flag.x-800,y:flag.y+200})
      Object.assign(g.heroes[1],{x:1700,y:1700})
      Object.assign(g.captain(1),{x:flag.x-700,y:flag.y})
      Object.assign(g.captain(0),at,{invuln:999})
      const post=g.asCaptain(1,()=>{
        if(objective==='rival'){
          b.land.occupy(site,0)
          b.realms!.occupiedSite(site,1)
        }else if(site>=0)b.sites[site].owner=1
        return b.land.add(objective==='rival'?0:1,site,site<0&&kind!=='ghoul'?'yard':'bastion',{x:at.x,y:at.y+184},true)
      })
      if(site<0)post.down=30
      post.hp=4
      const unit=kind==='ghoul'?dead.spawn(kind,at,0,true):troops(0)[0]
      if(kind!=='ghoul')b.train(troops(0)[0],kind)
      for(const u of troops(0))if(u!==unit)u.hp=0
      Object.assign(unit,at,{hp:2000})
      b.teams[0].sightedAt=0
      b.navigation.refresh()
      g.army.refreshRoster(b)
      b.survey[0].refresh(b,0)
      g.commandArmy(g.captain(0),'follow')
      for(let i=0;i<370&&post.hp;i++)step(1)
      assert.equal(post.hp,0,objective+' outer defense remained standing')
      if(kind!=='archer')assert.ok(dist2(unit,at)>88**2,'melee units must walk into range')
      assert.equal(g.captain(0).order,'follow')
    }
  })

for(const kind of ['warrior','archer','ghoul'] as const)
  test(kind+' clears a posted warden and a rival soldier before the transfer',()=>{
    const {g,b,dead,troops,step}=campaign('war')
    const town=b.frontier!.towns.find(t=>t.site===1)!,at={x:town.x,y:town.y}
    b.buildings.length=0
    g.asCaptain(1,()=>{
      b.land.occupy(town.site,0)
      b.realms!.occupiedSite(town.site,1)
      b.frontier!.roadsfolk!.postWardens(town,town,1)
    })
    const [guard,...others]=b.frontier!.view.folk!.filter(v=>v.posted&&v.home===town.id)
    for(const v of others)v.hp=0
    Object.assign(guard,{x:at.x,y:at.y+176,hp:3})
    const rival=troops(1)[0]
    for(const u of troops(1))if(u!==rival)u.hp=0
    Object.assign(rival,{x:at.x+35,y:at.y+151,stun:999,hp:3})
    Object.assign(g.captain(1),{x:at.x-700,y:at.y})
    Object.assign(g.captain(0),at,{invuln:999})
    const unit=kind==='ghoul'?dead.spawn(kind,at,0,true):troops(0)[0]
    if(kind!=='ghoul')b.train(troops(0)[0],kind)
    for(const u of troops(0))if(u!==unit)u.hp=0
    Object.assign(unit,at,{hp:2000})
    g.army.refreshRoster(b)
    b.navigation.refresh()
    b.survey[0].refresh(b,0)
    g.commandArmy(g.captain(0),'follow')
    assert.equal(b.realms!.defenders(town),2)
    for(let i=0;i<670&&(guard.hp||rival.hp);i++)step(1)
    assert.equal(rival.hp,0)
    assert.equal(guard.hp,0)
    assert.equal(b.realms!.defenders(town),0)
  })

test('Hold and leaving an enemy flag both prevent an unattended siege',()=>{
  const {g,b,troops,step}=campaign('peace')
  const h=g.captain(0),[guard,archer]=troops(0),flag=b.sites[1],at={x:flag.x,y:flag.y}
  archer.hp=0
  Object.assign(h,at,{invuln:999})
  Object.assign(guard,at,{hp:2000})
  b.buildings.length=0
  flag.owner=1
  const post=b.land.add(1,1,'bastion',{x:at.x,y:at.y+190},true)
  b.navigation.refresh()
  g.army.refreshRoster(b)
  b.survey[0].refresh(b,0)
  g.commandArmy(h,'hold')
  step(210)
  assert.ok(dist2(guard,at)<110**2)
  assert.equal(post.hp,post.max)
  g.commandArmy(h,'follow')
  step(47)
  assert.ok(guard.y>at.y+32)
  h.y-=460
  step(260)
  assert.ok(guard.y<at.y-140)
  assert.equal(post.hp,post.max)
})

test('Raised infantry must see the exposed camp, walk into reach and still have orders at impact',()=>{
  const {g,b,dead,deadStep}=campaign('war'),camp=CAMPS[1]
  b.buildings.length=0
  b.navigation.refresh()
  Object.assign(g.heroes[1],{x:2200,y:2200})
  const m=dead.spawn('ghoul',{x:camp.x-280,y:camp.y},0,true)
  const order=(mission:'attack'|'guard')=>
    assert.equal(sendFieldOrder(b,0,[],{...camp,mission,site:-1,post:-1},[m.id]),0)
  const start=g.camps[1]
  g.exposed[1]=true
  b.teams[0].sightedAt=0
  order('attack')
  deadStep(36)
  assert.equal(g.camps[1],start,'the order cannot damage the core from afar')
  const front={x:camp.x-72,y:camp.y}
  Object.assign(m,front)
  g.exposed[1]=false
  deadStep(20)
  assert.equal(g.camps[1],start)
  g.exposed[1]=true
  delete b.teams[0].sightedAt
  deadStep(20)
  assert.equal(g.camps[1],start)
  b.teams[0].sightedAt=g.tick
  Object.assign(m,front)
  deadStep(1)
  assert.ok(m.undead.cast)
  g.exposed[1]=false
  deadStep(14)
  assert.equal(g.camps[1],start,'the core was protected again before the blow landed')
  g.exposed[1]=true
  order('guard')
  deadStep(50)
  assert.equal(g.camps[1],start)
  order('attack')
  Object.assign(m,front)
  deadStep(14)
  assert.equal(start-g.camps[1],5,'a melee blow goes through ordinary camp defenses')
})

test('A guest’s following revenant fires on the exposed core while an airborne summon cannot',()=>{
  const {g,b,dead,deadStep}=campaign('war'),camp=CAMPS[1]
  b.buildings.length=0
  b.navigation.refresh()
  Object.assign(g.heroes[1],{x:2200,y:2200})
  const start=g.camps[1]
  g.exposed[1]=true
  const archer=g.asCaptain(1,()=>{
    b.teams[0].sightedAt=0
    Object.assign(g.heroes[0],{x:camp.x-60,y:camp.y})
    g.commandArmy(g.heroes[0],'follow')
    const m=dead.spawn('revenant',{x:camp.x-215,y:camp.y},0,true)
    m.undead.memory={id:1,kind:'archer',gear:0,side:0}
    dead.spawn('dragon',{x:camp.x-45,y:camp.y},0,true)
    return m
  })
  deadStep(16)
  assert.equal(start-g.camps[1],3)
  assert.ok(dist2(archer,camp)>190**2)
  archer.hp=0
  deadStep(70)
  assert.equal(start-g.camps[1],3)
})

for(const mode of ['war','peace'] as const)test(mode+' only enables attacks against hostile raised troops',()=>{
  for(const id of SIDES){
    const {g,b,dead,origin,troops,step}=campaign(mode)
    const h=g.captain(id)
    const {x,y}=origin,here={x:x+19,y}
    Object.assign(g.captain(foe(id)),{x:x+900,y})
    const own=g.asCaptain(id,()=>dead.spawn('giant',here,0,true))
    const other=g.asCaptain(foe(id),()=>dead.spawn('giant',here,0,true))
    const [shield,archer]=troops(id)
    Object.assign(shield,{x,y,wait:0})
    step(2)
    assert.equal(other.hp<other.max,mode==='war')
    const afterSoldier=other.hp
    Object.assign(h,{x,y,dir:0,weapon:'sword'})
    g.asCaptain(id,()=>b.fight.strike(h,'light',25))
    assert.equal(other.hp<afterSoldier,mode==='war')
    const afterHero=other.hp
    assert.ok(b.fight.warn('volley',0,archer,own,100,.01,20))
    archer.hp=0
    g.asCaptain(foe(id),()=>b.fight.update())
    assert.equal(other.hp<afterHero,mode==='war')
    assert.equal(own.hp,own.max)
  }
})
