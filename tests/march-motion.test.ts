import assert from 'node:assert/strict'
import test from 'node:test'
import { STEP, type Vec } from '../src/game/model'
import { MarchMotion } from '../src/view/marchMotion'

const beat=STEP*1000
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)

for(const gaps of [[3,1,3,1],[2,4,4,2,2],[4,4,6,4]]){
  test('A constant march stays put relative to the camera across tick gaps '+gaps.join('/'),()=>{
    const motion=new MarchMotion(),headings=new WeakMap<Vec,number>()
    const pos=(tick:number,offset:number)=>({x:380+offset+3*tick,y:220-2*tick,dir:0})
    let tick=0
    for(let i=0;i<30;i++){
      const gap=gaps[i%gaps.length],even=tick-tick%2
      const troop=Object.freeze(pos(even,20)),dead=Object.freeze(pos(even,0))
      motion.begin(tick,tick*beat,i>0)
      const a=motion.follow(-1,troop,true),b=motion.follow(1,dead,true)
      for(let k=0;k<gap;k++){
        const time=tick+k
        motion.draw(time*beat,k/gap,headings)
        if(i<4)continue
        const at=pos(time-2,0)
        close(a.x-at.x,20)
        close(b.x,at.x)
        close(b.y,at.y)
        close(a.y,b.y)
      }
      tick+=gap
    }
  })
}

test('An attack, turn, loss of sight, pause, or a new life never inherits a sprint',()=>{
  const motion=new MarchMotion(),headings=new WeakMap<Vec,number>()
  function step(tick:number,x:number,moving=true,continuous=true,y=0){
    motion.begin(tick,tick*beat,continuous)
    return motion.follow(-1,{x,y,dir:0},moving)
  }
  step(0,0,false,false)
  step(2,8)
  const steady=step(4,16)
  motion.draw(24*beat,1,headings)
  close(steady.x,32) // prediction ends after four ticks
  const reverse=step(6,8)
  motion.draw(15*beat,1,headings)
  close(reverse.x,8)
  const attack=step(8,0,false)
  motion.draw(17*beat,1,headings)
  close(attack.x,0)
  const paused=step(8,2,false)
  motion.draw(20*beat,1,headings)
  close(paused.x,2)
  const teleported=step(10,450)
  motion.draw(10*beat,0,headings)
  close(teleported.x,450)
  motion.begin(12,12*beat,true)
  const reappeared=step(14,465)
  motion.draw(14*beat,0,headings)
  close(reappeared.x,465)
  const nextRound=step(0,420,true,false)
  motion.draw(0,0,headings)
  close(nextRound.x,420)
})

test('Vertical marching ignores tiny sideways wobbles and applies the camera correction only once',()=>{
  const m=new MarchMotion(),headings=new WeakMap<Vec,number>()
  for(let i=0;i<7;i++){
    m.begin(i*2,i*2*beat,!!i)
    const raw={x:i%2?.25:0,y:8*i,dir:i%2?Math.PI:0}
    const shown=m.follow(5,raw,true)
    for(let paint=0;paint<2;paint++)m.draw((i*2+1)*beat,.5,headings,{x:1.5,y:-2})
    if(i){
      close(shown.y,8*i-6)
      close(shown.x,1.625)
      close(headings.get(shown)!,0)
    }
    close(raw.y,i*8)
  }
})
