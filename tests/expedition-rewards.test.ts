import assert from 'node:assert/strict'
import test from 'node:test'
import { withEscorts } from './fieldParty'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { releaseBlades } from '../src/game/crown'
import { sendFieldOrder } from '../src/game/fieldCommand'
import { Button, dist2, neutral, type Side } from '../src/game/model'
import type { CitadelOrder } from '../src/game/walkingRealm'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'

function world(id:Side, expedition:boolean) {
  const g=new Battle(40,1,{
    seed:351,growth:true,adventure:true,opening:true,expedition:expedition||undefined,
    plans:[defaultPlan(),defaultPlan()],
  },true)
  if(expedition)withEscorts(g)
  const b=g.basin!,j=b.journey!,h=g.captain(id),other:Side=id?0:1
  const partner=expedition?g.captain(other):undefined
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const frame=(seat:Side)=>g.asCaptain(seat,()=>expedition?unpackExpedition(pack(g)):unpackSolo(pack(g)))
  const horn=(seat:Side)=>g.asCaptain(seat,()=>b.teams[0].horn)
  return {g,b,j,h,other,partner,step,frame,horn}
}

for(const [mode,id] of [['solo',0],['host',0],['guest',1]] as const){
  const expedition=mode!=='solo'

  test(mode+' can steal the drum, refill their own horn and call Old Mountain',()=>{
    const {g,b,h,partner,other,step,frame,horn}=world(id,expedition)
    const v=b.frontier!.horde!.view
    step(6)
    const drummer=b.creatures.find(m=>m.id===v.drum)!
    g.asCaptain(id,()=>b.wild.damage(drummer,9999,0,true,true))
    step(12)
    assert.ok(v.spoils)
    Object.assign(h,v.spoils,{horn:9,invuln:99})
    step(6)
    assert.equal(v.spoils,undefined)
    assert.ok(v.stolen)
    assert.equal(horn(id),100)
    assert.equal(h.horn,0)
    assert.ok(!frame(id).basin!.journey!.partnerDrum)
    if(partner){
      assert.equal(horn(other),0)
      assert.ok(frame(other).basin!.journey!.partnerDrum)
      g.asCaptain(other,()=>{
        b.teams[0].horn=100
        g.input(0,{...neutral(),press:Button.horn})
      })
      step(1)
      assert.ok(partner.horn>0)
      assert.equal(v.charge,undefined)
    }
    g.asCaptain(id,()=>g.input(0,{...neutral(),press:Button.horn}))
    step(1)
    assert.ok(h.horn>0)
    assert.deepEqual(v.charge,{x:h.x,y:h.y})
    step(6)
    assert.ok(horn(id)<100)
    h.horn=0
    step(6)
    assert.equal(horn(id),100)
  })

  test(mode+' wears the only Crown, earns the report and drops it on death',()=>{
    const {g,b,j,h,partner,other,step,frame}=world(id,expedition)
    const r=j.regalia,king=b.creatures.find(m=>m.id===r.mob)!
    Object.assign(h,{x:r.x+20,y:r.y,invuln:99})
    g.asCaptain(id,()=>b.wild.damage(king,9999,0,true,true))
    step(18)
    assert.equal(r.holder,'you')
    assert.ok(j.schools.includes('spellblade'))
    const local=frame(id).basin!
    assert.equal(local.teams[0].crown?.blades,3)
    assert.ok(local.journey!.reports!.some(e=>e.kind==='duel'&&e.relic==='blades'))
    if(partner){
      const remote=frame(other).basin!
      assert.equal(remote.teams[0].crown,undefined)
      assert.equal(remote.journey!.partnerCrown?.blades,3)
      assert.ok(!remote.journey!.reports!.some(e=>e.kind==='duel'&&e.relic==='blades'))
      partner.hp=0
    }
    h.x+=80
    step(6)
    assert.equal(r.holder,'you')
    assert.equal(dist2(r,h),0)
    g.asCaptain(id,()=>releaseBlades(b,h,true))
    assert.ok(frame(id).basin!.teams[0].crown?.volley)
    h.hp=0
    step(6)
    assert.equal(r.holder,'ground')
    assert.equal(dist2(r,h),0)
    assert.equal(frame(id).basin!.teams[0].crown,undefined)
  })

  test(mode+' carries the fallen standard until a soldier inherits it',()=>{
    const {g,b,j,h,partner,other,step,frame,horn}=world(id,expedition)
    if(partner)partner.x-=400
    else {
      j.join(h,'shield')
      j.join(h,'archer')
    }
    const [guard,heir]=b.units(0).filter(u=>u.hp&&(u.captain??0)===id)
    j.legion.feat(guard,'rush')
    const v=g.asCaptain(id,()=>j.legion.view!)
    if(partner)assert.equal(g.asCaptain(other,()=>j.legion.view),undefined)
    assert.equal(v.captain,guard.slot)
    g.fallen(Object.assign(guard,{hp:0}))
    Object.assign(h,{x:v.fallen!.x,y:v.fallen!.y})
    step(12)
    assert.ok(v.carried && v.fallen)
    assert.ok(!frame(id).basin!.journey!.partnerStandard)
    if(partner){
      const ally=frame(other).basin!.journey!
      assert.ok(ally.partnerLegion?.carried)
      assert.ok(!ally.partnerStandard&&!ally.carryingPartnerStandard)
      Object.assign(partner,{x:h.x,y:h.y})
    }
    h.x+=280
    step(6)
    assert.equal(dist2(h,v.fallen),0)
    Object.assign(heir,{x:h.x,y:h.y})
    step(36)
    assert.equal(v.captain,heir.slot)
    assert.equal(v.carried,undefined)
    assert.equal(horn(id),100)
    if(partner)assert.equal(horn(other),0)
  })

  test(mode+' earns horn charge escorting an orchard evacuation',()=>{
    const {g,b,h,partner,other,step,horn}=world(id,expedition)
    deployTrial(g,'orchard')
    const start=g.captain(0)
    Object.assign(h,{x:start.x,y:start.y})
    if(partner)Object.assign(partner,{x:h.x-880,y:h.y})
    step(12)
    const w=b.frontier!.wagons.find(w=>w.escort)!
    const before=h.hp
    for(let i=0;i<630 && !w.escort!.saved;i++){
      const d=Math.sqrt(dist2(h,w))
      g.asCaptain(id,()=>g.input(0,{...neutral(),dx:d>40?(w.x-h.x)/d:0,dy:d>40?(w.y-h.y)/d:0}))
      g.advance()
    }
    assert.ok(w.escort!.helped && h.hp>0 && h.hp<before)
    assert.equal(horn(id),100)
    if(partner)assert.equal(horn(other),0)
  })
}

test('a detached guest soldier can earn the evacuation horn from across the map',()=>{
  const {g,b,h,partner,step,horn}=world(1,true)
  deployTrial(g,'orchard')
  step(60)
  const front=b.frontier!,w=front.wagons.find(w=>w.escort)!,e=w.escort!
  const guard=b.units(0).find(u=>u.hp&&u.captain===1)!
  assert.ok(guard && e.hunters.length)
  for(const m of b.creatures.filter(m=>e.hunters.includes(m.id)))b.wild.damage(m,1200,0,true,false,guard)
  assert.ok(e.intercepted)
  const dest=front.towns[w.to]
  Object.assign(w,{x:dest.x,y:dest.y})
  assert.ok(dist2(h,w)>136**2 && dist2(partner!,w)>136**2)
  e.at-=180
  step(6)
  assert.ok(e.helped && !e.close && !e.guardTicks)
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
})

for(const [mode,id] of [['host',0],['guest',1]] as const){
  test(mode+' boards a kneeling Walking Citadel and retains exclusive command',()=>{
    const {g,b,j,h,partner,other,step,frame,horn}=world(id,true)
    const w=j.citadel,v=w.view,chain=b.creatures.find(m=>m.citadel==='left')!
    const act=(seat:Side,order:CitadelOrder)=>g.asCaptain(seat,()=>w.act(order==='patrol'||order==='recall',order))
    Object.assign(h,{x:v.x-65,y:v.y})
    Object.assign(partner!,{x:v.x+42,y:v.y})
    const guard=b.units(0).find(u=>u.hp&&u.captain===other)!
    b.wild.damage(chain,chain.hp,0,false,false,guard)
    step(2)
    assert.ok(v.knee && !v.ally)
    assert.ok(act(id,'board'))
    assert.equal(horn(id),100)
    assert.equal(horn(other),0)
    const mine=frame(id).basin!.journey!.walking!,theirs=frame(other).basin!.journey!.walking!
    assert.ok(mine.aboard && !mine.partnerOwned && !mine.partnerAboard)
    assert.ok(!theirs.aboard && theirs.partnerOwned && theirs.partnerAboard)
    assert.ok(!act(other,'leave') && !act(other,'patrol'))

    const x=v.x
    g.asCaptain(other,()=>{
      b.teams[0].horn=100
      g.input(0,{...neutral(),dx:-1,press:Button.horn})
    })
    step(2)
    assert.ok(partner!.horn>0 && !v.cues.some(c=>c.kind==='throw'))
    assert.equal(v.x,x)
    g.asCaptain(id,()=>g.input(0,{...neutral(),dx:1,press:Button.horn|Button.bash}))
    step(8)
    assert.ok(v.x>x+12 && dist2(h,v)<4 && v.cues.some(c=>c.kind==='throw'))
    assert.ok(v.cues.some(c=>c.kind==='stomp' && c.ally))
    assert.ok(act(id,'leave'))
    assert.ok(!act(other,'board') && !act(other,'patrol'))
    assert.ok(act(id,'patrol'))
    assert.ok(!act(other,'recall') && v.roaming)
    assert.ok(act(id,'recall') && act(id,'board'))
  })
}

test('a guest who breaks both chains keeps the Citadel when the host reuses their squad slot',()=>{
  const {g,b,j,h,partner,step,horn}=world(1,true)
  const v=j.citadel.view
  Object.assign(h,{x:v.x-69,y:v.y})
  Object.assign(partner!,{x:v.x+35,y:v.y})
  for(const m of b.creatures.filter(m=>m.citadel==='left'||m.citadel==='right'))
    g.asCaptain(1,()=>b.wild.damage(m,m.hp,0,false,true))
  step(6)
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
  const order=(id:Side,mission:'guard'|'return')=>g.asCaptain(id,()=>{
    const slots=b.units(0).filter(u=>u.hp&&u.captain===id).map(u=>u.slot)
    return sendFieldOrder(b,0,slots,{mission,x:v.x+330,y:v.y,site:-1,post:-1})
  })
  assert.equal(order(1,'guard'),1)
  step(6)
  assert.equal(v.squad,1)
  assert.equal(order(1,'return'),0)
  assert.equal(order(0,'guard'),1)
  step(6)
  assert.equal(v.squad,undefined)
})

test('a stray arrow from the idle host’s army cannot steal the guest’s Citadel on the final hit',()=>{
  const {g,b,j,h,partner,step,horn}=world(1,true)
  const v=j.citadel.view
  Object.assign(partner!,{x:v.x+30,y:v.y})
  Object.assign(h,{x:v.x-115,y:v.y})
  const archer=b.units(0).find(u=>u.hp && u.captain===0 && u.kind==='archer')!
  const left=b.creatures.find(m=>m.citadel==='left')!,right=b.creatures.find(m=>m.citadel==='right')!
  g.asCaptain(1,()=>{
    b.wild.damage(left,left.hp,0,false,true)
    b.wild.damage(right,right.hp-1,0,false,true)
  })
  b.wild.damage(right,999,0,false,false,archer)
  step(6)
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
  assert.ok(!j.citadel.act(false,'board'))
  assert.ok(g.asCaptain(1,()=>j.citadel.act(false,'board')))
})

test('a guest soldier wins an equal split by breaking the final chain and the surviving crew stays with the guest',()=>{
  const {b,j,h,partner,step,frame,horn}=world(1,true)
  const v=j.citadel.view
  Object.assign(partner!,{x:v.x+30,y:v.y})
  Object.assign(h,{x:v.x-355,y:v.y})
  const before=dist2(h,v)
  // Both chains break before cleanup, in the opposite order to the mob list.
  for(const [leg,id] of [['right',0],['left',1]] as const){
    const chain=b.creatures.find(m=>m.citadel===leg)!
    const guard=b.units(0).find(u=>u.hp&&u.captain===id)!
    b.wild.damage(chain,chain.hp,0,false,false,guard)
  }
  step(8)
  assert.ok(v.ally && !v.aboard && dist2(h,v)<before)
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
  assert.ok(frame(0).basin!.journey!.walking!.partnerOwned)
  assert.ok(!j.citadel.act(false,'board'))

  const start=b.teams[0].muster!.entered
  v.hp=1
  b.wild.roamer('invader',{x:v.x+42,y:v.y},300)
  step(2)
  assert.ok(v.fall!==undefined)
  const survivors=b.units(0).slice(start,b.teams[0].muster!.entered)
  assert.ok(survivors.length && survivors.every(u=>u.captain===1))
})

test('breaking a named knight’s black standard refills the attacker’s horn',()=>{
  const {g,b,j,h,partner,step,horn}=world(1,true)
  const dead=j.unliving
  const knight=dead.spawn('knight',h,0,false,{id:1,kind:'knight',gear:1,side:0,name:'Rowan'})
  const flag=dead.hostiles.find(m=>m.undead.leader===knight.id)!
  Object.assign(partner!,{x:flag.x,y:flag.y})
  g.asCaptain(1,()=>b.wild.damage(flag,flag.hp,0,true,true))
  step(2)
  assert.ok(knight.undead.broken)
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
})

test('a Citadel freed by other factions waits for a captain to board',()=>{
  const {g,b,j,h,step,horn}=world(1,true)
  const v=j.citadel.view
  for(const m of b.creatures.filter(m=>m.citadel==='left'||m.citadel==='right'))b.wild.clash(m,m.hp)
  step(330)
  Object.assign(h,{x:v.x-65,y:v.y})
  step(2)
  assert.ok(v.knee && !v.ally)
  assert.ok(g.asCaptain(1,()=>j.citadel.act(false,'board')))
  assert.equal(horn(1),100)
  assert.equal(horn(0),0)
})
