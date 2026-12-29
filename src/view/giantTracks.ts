import { clamp, TILT } from '../game/model'
import { repairTicks } from '../game/walkingRealm'
import { canvas, rect, stamp } from './art'

const prints=new Map<number,HTMLCanvasElement>()
const deck=new Map<number,HTMLCanvasElement>()

export function footprint(dir:number){
  const angle=Math.round(dir*8/Math.PI)
  const saved=prints.get(angle)
  if(saved)return saved
  const g=canvas(40,32)
  g.translate(20,16)
  g.scale(1,TILT)
  g.rotate(angle*Math.PI/8)
  g.globalAlpha=.68
  const rim='#ffdb8e',soil='#704536',deep='#331e2b'
  for(const [x,w,h] of [[-13,7,7],[-4,10,9],[7,5,8]]){
    rect(g,rim,x-1,-h,w+2,h*2+3)
    rect(g,deep,x-1,-h-1,w+2,h*2+2)
    rect(g,soil,x,-h+2,w,h*2-2)
    if(x!==7)for(const dy of [-4,1,6])rect(g,deep,x,dy,w-2,1)
    else for(const dy of [-4,2])rect(g,deep,x-1,dy,w+2,2)
  }
  for(const d of [1,-1]){
    rect(g,soil,3,d*11,4,1);rect(g,deep,7,d*12,2,1)
    rect(g,soil,-12,d*10,3,2);rect(g,rim,-6,d*12,2,2)
  }
  prints.set(angle,g.canvas)
  return g.canvas
}

// Cache a small number of plank and hammer poses rather than uploading
// a new texture every frame. The final planks meet at the collision seam.
export function brokenSpan(age:number,quiet:boolean){
  const build=clamp(Math.floor(7*age/repairTicks),0,6)
  const beat=quiet?0:Math.floor(age/12)%2,key=2*build+beat
  const saved=deck.get(key)
  if(saved)return saved
  const g=canvas(72,84)
  g.translate(36,42)
  const water='#286d8b',foam='#7ddccc'
  rect(g,water,-17,-37,34,74)
  for(let i=0;i<21;i++)
    rect(g,i%3?foam:'#3684a3',-16+(i*13+beat*3)%24,-35+i*3.5,3+i%6,1)
  for(const side of [-1,1]){
    g.save()
    g.scale(side,1)
    for(let i=0;i<18;i++){
      const d=12+(i*7)%5
      rect(g,'#422938',d,-35+i*4,7,4)
      rect(g,'#99653b',d+1,-35+i*4,6,2)
    }
    for(let i=0;i<build;i++){
      const x=15-2*i
      rect(g,'#6d3b2d',x,-34,3,69);rect(g,'#edb463',x,-34,2,68)
      rect(g,'#ffd98c',x,-31,1,17)
    }
    const u=19-build*2
    stamp(g,['...kkk...','..kyyyk..','.kywywyk.','kbbbbbbbk','..kgwgk..','..kkkkk..','.kccgck..','.kykbkyk.','..kkkkk..','..kk.kk..'],u-4,-10,
      {k:'#1c1831',w:'#fff2a8',y:'#ffb532',g:'#e18b49',c:'#5ebccb',b:'#864339'})
    rect(g,'#4c2532',u-6,-5-beat*3,2,6)
    rect(g,'#211830',u-8,-6-beat*3,6,3)
    rect(g,'#fff4be',u-7,-6-beat*3,4,1)
    if(!beat)rect(g,'#fff5b9',u-9,-3,2,2)
    g.restore()
  }
  deck.set(key,g.canvas)
  return g.canvas
}
