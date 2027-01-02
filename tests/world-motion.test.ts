import assert from 'node:assert/strict'
import test from 'node:test'
import { BURST_SPEED, FLIGHT_SPEED } from '../src/game/dragonRider'
import { neutral, RUN_SPEED, STEP, TILT, type Frame } from '../src/game/model'
import { dragonPose, wingMuzzle } from '../src/view/dragonPose'
import { followAxis } from '../src/view/frontierMotion'
import { GuestWalk } from '../src/view/guestWalk'
import { WorldClock, advanceWalk, continuousView, flightSurge, projectOrigin } from '../src/view/worldMotion'

const ms = STEP * 1000
const close = (actual:number, expected:number) => assert.ok(Math.abs(actual-expected)<1e-7, actual+' != '+expected)
function frame(tick:number, visiting=false) {
  const hero = {x:1000, y:1200, hp:500, dir:0, life:1, slot:-1}
  return {tick, round:1, visiting, outcome:null, heroes:[hero], basin:{worldSeed:3,
    journey:{dragon:{stage:'grown', mounted:true, changed:0, ally:{...hero}}}}} as unknown as Frame
}

test('Worker and visitor animation advance on every display frame, stop on loss, and reset on rejoin', () => {
  for (const cadence of [2,4]) for (const hz of [60,120,144]) {
    const clock = new WorldClock()
    const packet = (tick:number) => frame(tick,cadence===4)
    let f = packet(0)
    clock.accept(f,undefined,0)
    let last = clock.read(0).time
    for (let i=1; i<=hz*2; i++) {
      const now = i*1000/hz
      if (now+.001 >= (f.tick+cadence)*ms) {
        const prior = f
        f = packet(f.tick+cadence)
        clock.accept(f,prior,f.tick*ms)
      }
      const {time,alpha} = clock.read(now)
      close(time-last,1000/hz)
      if (f.tick) close(alpha,(now-f.tick*ms)/(cadence*ms))
      last=time
    }
    assert.equal(clock.read(4000).time,clock.read(5000).time)
    clock.accept(packet(0),undefined,5001)
    close(clock.read(5001).time,0)
  }
})

test('A coalesced delivery does not change the remote playback delay or rewind the clock', () => {
  const clock=new WorldClock(), first=frame(0,true), second=frame(4,true), late=frame(12,true)
  clock.accept(first,undefined,0)
  clock.read(0)
  clock.accept(second,first,4*ms)
  const old = clock.read(4*ms)
  clock.accept(late,second,12*ms)
  const now=clock.read(12*ms)
  assert.ok(now.time > old.time)
  close(now.alpha,.5)
  close(clock.read(14*ms).alpha,.75)
  clock.accept(frame(16,true),late,16*ms+14)
  assert.ok(clock.read(16*ms).time >= now.time)
})

test('Fractional zoom moves scenery by whole pixels without double rounding the moving rider', () => {
  for (const z of [.623,1.0590163934426229,1.1940376493775025,1.878]) {
    for (const speed of [RUN_SPEED,FLIGHT_SPEED,BURST_SPEED]) {
      let last: {x:number;y:number;gap:number}|undefined
      for (let i=0;i<240;i++) {
        const x=2450.5+i*speed*STEP, y=3507.4-i*speed*STEP
        const {ox,oy,residual}=projectOrigin(680-x*z,400-y*TILT*z,z)
        const land={x:ox-Math.round(800*z),y:oy-Math.round(430*z)}
        const prop=Math.round(ox+2351.1*z)
        if (last) {
          assert.ok(Number.isInteger(last.x-land.x) && Number.isInteger(last.y-land.y))
          assert.equal(prop-land.x,last.gap)
        }
        last={...land,gap:prop-land.x}
        close(ox+(x+residual.x)*z,680)
        close(oy+(y+residual.y)*TILT*z,400)
      }
    }
  }
})

test('The camera keeps its inertia at uneven refresh and cuts across transfers, teleports and maps', () => {
  let camera=0,x=0
  for (const seconds of [.009,.023,.032,.008]) {
    x+=BURST_SPEED*seconds
    camera=followAxis(camera,x,BURST_SPEED*seconds,seconds,.55)
  }
  close(camera,followAxis(0,x,x,.072,.55))
  assert.ok(camera<x && x-camera<20)
  const first=frame(12), next=frame(16)
  next.heroes[0].x+=BURST_SPEED*4*STEP
  assert.ok(continuousView(next,first,0))
  next.heroes[0].x+=600
  assert.ok(!continuousView(next,first,0))
  next.heroes[0].x=first.heroes[0].x
  next.heroes[0].life++
  assert.ok(!continuousView(next,first,0))
  next.heroes[0].life--
  next.basin!.worldSeed=4
  assert.ok(!continuousView(next,first,0))
  assert.ok(!continuousView(frame(1),first,0))
})

test('Solo and guest boosts retain their bearing during fire, then return to normal flight within a packet', () => {
  const f=frame(103), h=f.heroes[0], wing=f.basin!.journey!.dragon
  h.dir=Math.PI/2
  wing.jet={x:h.x,y:h.y+135,at:103}
  wing.boost=106
  const surge=flightSurge(f,{...h,x:h.x-12})!
  close(surge.vx,BURST_SPEED)
  close(surge.vy,0)
  close(surge.remaining,2*STEP)
  const guest=new GuestWalk()
  guest.record({round:1,tick:f.tick,life:1,sample:1,id:0,cmd:{...neutral(),dy:.5}},0)
  guest.accept({sample:1,sampleTick:f.tick,last:0,recent:[]},f.tick,0)
  const solo={x:h.x,y:h.y}, visitor={...solo}
  for (let i=1;i<=6;i++) {
    advanceWalk(solo,h,STEP,i*STEP,0,FLIGHT_SPEED,surge)
    guest.step(visitor,h,FLIGHT_SPEED,i*ms,STEP,0,FLIGHT_SPEED,true,surge)
    for (const p of [solo,visitor]) {
      close(p.x,h.x+Math.min(2,i)*BURST_SPEED*STEP)
      close(p.y,h.y+Math.max(0,i-2)*FLIGHT_SPEED*STEP)
    }
  }
  assert.equal(h.x,1000)
  assert.equal(h.y,1200)
})

test('A surge eases its lift, beats through 36 bounded wing poses and keeps the tilted muzzle attached', () => {
  const f=frame(100)
  f.basin!.journey!.dragon.boost=126
  const poses=Array.from({length:36},(_,i)=>dragonPose(f,-1,false,100+i))
  assert.equal(new Set(poses.map(p=>p.frame)).size,36)
  assert.ok(poses.every(p=>p.frame>=0&&p.frame<12))
  for (const [i,p] of poses.entries()) {
    if(i)assert.ok(Math.abs(p.height-poses[i-1].height)<5)
    const z=1.194
    for (const flip of [-1,1]) {
      const jaw=wingMuzzle({x:490.5,y:320.9},flip,z,p)
      const dx=jaw.x-491,dy=jaw.y-Math.round(320.9-p.height*z)
      close((dx*Math.cos(p.tilt)+dy*Math.sin(p.tilt))/z,flip*43*p.scale)
      close((dy*Math.cos(p.tilt)-dx*Math.sin(p.tilt))/z,-28*p.scale)
    }
  }
  assert.deepEqual(dragonPose(f,-1,true,115),dragonPose(f,-1,true,135))
})

test('A fast co-op guest interpolates a moving partner on every draw, even after a missed packet',()=>{
  const clock=new WorldClock()
  let last=frame(0,true)
  clock.accept(last,undefined,0)
  clock.read(0)
  for(const tick of [2,4,6,10,12,14]){
    const next=frame(tick,true),gap=tick-last.tick
    clock.accept(next,last,tick*ms)
    close(clock.read(tick*ms).alpha,1-2/gap)
    close(clock.read((tick+1)*ms).alpha,1-1/gap)
    last=next
  }
})

test('Quantized display timestamps do not skip a mounted wing frame on a 60 Hz display',()=>{
  for(const cadence of [2,4]){
    const clock=new WorldClock()
    let last=frame(0,true)
    clock.accept(last,undefined,0)
    for(let i=0;i<300;i++){
      const now=Math.round(i*ms*10)/10
      if(i&&i%cadence===0){
        const next=frame(i,true)
        clock.accept(next,last,now)
        last=next
      }
      const pose=dragonPose(last,-1,false,clock.read(now).time*.06)
      close(pose.frame*3,i%36)
    }
  }
})
