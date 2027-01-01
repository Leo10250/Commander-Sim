import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { SkyCue } from '../src/game/dragonFlight'
import { TILT, type Frame, type Vec } from '../src/game/model'
import type { Brush } from '../src/view/art'
import { dragonFX, mountedFire } from '../src/view/dragonFX'
import { dragonPassenger } from '../src/view/beastArt'

const shot:SkyCue={kind:'breath',source:-1,x:200,y:200,tx:450,ty:300,at:10,wind:0,live:8,linger:0,radius:43}

function record(beforeImpact=false){
  const pixels:number[][]=[], impacts:Vec[]=[]
  const g={
    globalAlpha:1,save(){},restore(){},scale(){},drawImage(){},
    createRadialGradient(){return {addColorStop(){}}},
    translate(x:number,y:number){impacts.push({x,y})},
    fillRect(...args:number[]){if(!beforeImpact||!impacts.length)pixels.push(args)},
  } as unknown as Brush
  return {g,pixels,impacts}
}

function sheets(t:TestContext,checkBounds=false){
  const document={createElement:()=>({
    width:0,height:0,
    getContext(){
      const canvas=this
      let ox=0,oy=0
      return {canvas,
        translate(x:number,y:number){ox+=x;oy+=y},
        fillRect(x:number,y:number,w:number,h:number){
          if(checkBounds)assert.ok(x+ox>=0 && y+oy>=0 && x+ox+w<=canvas.width && y+oy+h<=canvas.height)
        },
      }
    },
  })}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{value:document,configurable:true})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
}

test('Held dragon fire follows the firing vector between hits, leaving the burns on the ground', t=>{
  sheets(t)
  const next={...shot,x:270,y:220,tx:520,ty:320,at:16}
  const cues=[shot,next],before=structuredClone(cues)
  const draw=(dx:number,dy:number,tick:number,quiet=false)=>{
    const {g,pixels,impacts}=record(true)
    const at={x:next.tx-next.x-dx,y:(next.ty-next.y-dy)*TILT}
    mountedFire(g,{x:81,y:-88},at,tick,quiet,next.at,{x:next.x+dx,y:next.y+dy},cues)
    return {air:pixels,impacts}
  }
  const start=draw(0,0,16),moving=draw(12,3,16)
  assert.deepEqual(moving.air,start.air)
  assert.deepEqual(moving.impacts,[{x:168,y:77*TILT},{x:238,y:97*TILT}])
  assert.deepEqual(draw(24,6,18).impacts,[{x:226,y:94*TILT}])
  assert.notDeepEqual(draw(0,0,16.5).air,start.air)
  assert.deepEqual(draw(0,0,17,true),draw(0,0,18,true))
  assert.deepEqual(cues,before)
})

test('Passenger sprites fit each crown and lance, and reuse the same pixels at all mount scales', t=>{
  sheets(t,true)
  const sprites=new Set<HTMLCanvasElement>()
  let image:HTMLCanvasElement|undefined
  const g={save(){},restore(){},scale(){},drawImage(tile:HTMLCanvasElement){image=tile}} as unknown as Brush
  for(const role of ['hero','orc','knight'] as const)for(const side of [0,1] as const)
    for(const attack of [false,true])for(let frame=0;frame<8;frame++){
      dragonPassenger(g,side,frame,attack,1.91,role)
      const original=image
      assert.ok(original && !sprites.has(original))
      sprites.add(original)
      dragonPassenger(g,side,frame+8,attack,1.33,role)
      assert.equal(image,original)
    }
})

test('A surge wake advances on display frames between game snapshots and respects reduced motion',()=>{
  const soar={...shot,kind:'soar',tx:344,ty:200,live:12,linger:5}
  const f={tick:14,outcome:0,basin:{journey:{skyCues:[soar]}}} as unknown as Frame
  const draw=(tick:number,quiet=false)=>{
    const {g,pixels}=record()
    dragonFX(g,f,p=>p,1,quiet,tick)
    return pixels
  }
  assert.ok(draw(14).length>0)
  assert.ok(draw(14.5).length>draw(14).length)
  assert.deepEqual(draw(14.5,true),[])
})
