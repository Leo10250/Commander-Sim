import assert from 'node:assert/strict'
import test from 'node:test'
import { neutral, STEP, RUN_SPEED } from '../src/game/model'
import { BURST_SPEED } from '../src/game/dragonRider'
import { GuestWalk, snapWalk } from '../src/view/guestWalk'
import { validAck } from '../src/game/delivery'

const ms=STEP*1000
function sample(tick:number,dx:number,dy=0) {
  return {round:1,tick,life:0,id:0,sample:tick+1,cmd:{...neutral(),dx,dy}}
}

test('the guest runs, stops and reverses without snapping to a delayed snapshot',()=>{
  const walk=new GuestWalk(),p={x:0,y:0},hero={x:0,y:0}
  const direction=(tick:number)=>tick<20?0:tick<60?1:tick<80?0:tick<102?-1:1
  const positions=[0]
  for(let i=0;i<130;i++)positions.push(positions[i]+direction(i)*RUN_SPEED*STEP)
  for(let tick=0;tick<130;tick++){
    const dx=direction(tick)
    if(tick%2===0)walk.record(sample(tick,dx),tick*ms)
    // Twelve ticks of round-trip delay, one missing frame at the first stop.
    if(tick>=12 && tick%4===0 && tick!==60){
      const input=tick-12
      hero.x=positions[input]
      walk.accept({sample:input+1,sampleTick:input+6,last:0,recent:[]},tick-6,tick*ms)
    }
    walk.step(p,hero,RUN_SPEED,(tick+1)*ms,STEP,dx*RUN_SPEED,0)
    assert.ok(Math.abs(p.x-positions[tick+1])<.01,'movement at tick '+tick)
  }
})

test('a delayed input receipt still allows smooth walking across a missed world update',()=>{
  const walk=new GuestWalk(),p={x:0,y:0},hero={x:0,y:0}
  const delay=18 // 300 ms round trip, snapshots arrive every eight ticks
  const start=24
  for(let tick=0;tick<120;tick++){
    const dx=tick<start?0:1
    if(tick%2===0)walk.record(sample(tick,dx),tick*ms)
    if(tick>=delay && tick%8===0){
      const input=tick-delay
      hero.x=Math.max(0,input-start)*RUN_SPEED*STEP
      walk.accept({sample:input+1,sampleTick:input+9,last:0,recent:[]},tick-9,tick*ms)
    }
    const before=p.x
    walk.step(p,hero,RUN_SPEED,(tick+1)*ms,STEP,dx*RUN_SPEED,0)
    assert.ok(Math.abs(p.x-before-dx*RUN_SPEED*STEP)<.01,'speed at tick '+tick)
  }
})

test('damage flashes allow guest walking while dashes, transfers and teleports still snap',()=>{
  const hero={x:0,y:0,act:'idle' as const,hp:500,hurt:.16,back:0}
  const p={x:40,y:0}
  assert.equal(snapWalk(hero,p,true),false)
  assert.equal(snapWalk(hero,p,false),false)
  assert.equal(snapWalk(hero,p,false,true),false)
  assert.equal(snapWalk({...hero,x:200},p,false),true)
  assert.equal(snapWalk({...hero,hp:0},p,false),true)
  assert.equal(snapWalk({...hero,act:'dash'},p,true),true)
  assert.equal(snapWalk({...hero,hp:0},p,true),true)
  assert.equal(snapWalk({...hero,back:2},p,true),true)
  assert.equal(snapWalk({...hero,x:200},p,true),true)
})

test('a boosted dragon cannot trigger its own teleport correction on a slow link',()=>{
  const walk=new GuestWalk(),p={x:0,y:0}
  const hero={x:0,y:0,act:'idle' as const,hp:500,hurt:0,back:0}
  walk.record(sample(0,1),0)
  walk.accept({sample:1,sampleTick:9,last:0,recent:[]},9,300)
  for(let i=1;i<=20;i++){
    walk.step(p,hero,BURST_SPEED,300+i*ms,STEP,BURST_SPEED,0)
    assert.equal(snapWalk(hero,p,true),false)
  }
  assert.ok(p.x>100)
})

test('guest prediction honors diagonal input, clamps a stalled feed and resets on rejoin',()=>{
  const walk=new GuestWalk(),p={x:0,y:0},hero={x:0,y:0}
  const ack={sample:1,sampleTick:0,last:0,recent:[]}
  walk.record(sample(0,1,1),0)
  walk.accept(ack,0,0)
  const v=RUN_SPEED/Math.SQRT2
  for(let i=1;i<=60;i++)walk.step(p,hero,RUN_SPEED,i*ms,STEP,v,v)
  assert.ok(Math.abs(Math.hypot(p.x,p.y)-RUN_SPEED*.18)<.01)
  assert.equal(p.x,p.y)
  assert.deepEqual(hero,{x:0,y:0})
  walk.reset()
  walk.accept(ack,60,1000)
  const fresh={x:0,y:0}
  walk.step(fresh,hero,RUN_SPEED,1000+ms,STEP,0,0)
  assert.deepEqual(fresh,hero)
  assert.equal(validAck({...ack,sampleTick:61},60),false)
})

test('a slow world cadence bridges the next 250 ms gap but never extrapolates forever',()=>{
  const walk=new GuestWalk(), p={x:0,y:0}
  const ack={sample:1,sampleTick:0,last:0,recent:[]}
  walk.record(sample(0,1),0)
  walk.accept(ack,0,0)
  const hero={x:RUN_SPEED*.25,y:0}
  p.x=hero.x
  walk.accept(ack,15,250)
  for(let i=1;i<=15;i++)walk.step(p,hero,RUN_SPEED,250+i*ms,STEP,RUN_SPEED,0)
  assert.ok(Math.abs(p.x-RUN_SPEED*.5)<.01)
  for(let i=16;i<=60;i++)walk.step(p,hero,RUN_SPEED,250+i*ms,STEP,RUN_SPEED,0)
  assert.ok(Math.abs(p.x-RUN_SPEED*.55)<.01)
  assert.equal(hero.x,RUN_SPEED*.25)
})

test('Uneven LAN input receipts do not repeatedly accelerate a dragon flying straight',()=>{
  const walk=new GuestWalk(),p={x:0,y:0},h={x:0,y:0}
  const speed=365,changes=[0,1,0,1,2,0]
  for(let tick=0;tick<240;tick++){
    if(tick%2===0)walk.record(sample(tick,1),tick*ms)
    if(tick>=6&&tick%2===0){
      const at=tick-6,phase=changes[(tick/2)%changes.length]
      h.x=(tick-3)*STEP*speed
      walk.accept({sample:at+1,sampleTick:at+2+phase,last:0,recent:[]},tick-3,tick*ms)
    }
    const before=p.x
    walk.step(p,h,speed,(tick+1)*ms,STEP,speed,0,true)
    if(tick>90)assert.ok(Math.abs(p.x-before-speed*STEP)<.11,'steady speed at '+tick)
  }
})

test('A boosted rider can bridge one delayed packet without a teleport or an unbounded lead',()=>{
  const walk=new GuestWalk(),p={x:0,y:0}
  const h={x:0,y:0,hp:400,act:'idle' as const,hurt:0,back:0}
  walk.record(sample(0,1),0)
  walk.accept({sample:1,sampleTick:0,last:0,recent:[]},0,0)
  const boost={vx:BURST_SPEED,vy:0,remaining:25*STEP}
  for(let i=1;i<=60;i++){
    walk.step(p,h,365,i*ms,STEP,365,0,true,boost)
    assert.equal(snapWalk(h,p,true,true),false)
    assert.ok(Math.abs(p.x-BURST_SPEED*Math.min(i*STEP,.25))<.01)
  }
  assert.ok(snapWalk(h,{x:400,y:0},true,true))
})
