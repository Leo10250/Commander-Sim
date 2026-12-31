import { dist2, type Vec } from '../game/model'
import type { PassActor, PassBattle } from '../game/passBattle'
import { say } from '../i18n'
import { rect, stamp, type Brush } from './art'
import { sprite } from './basinArt'
import { marshal } from './citadelArt'
import { draftHorse, shaft, teamPose, wagon } from './frontierPeople'
import { flag, glow } from './passTerrain'

const ink='#241831',scarlet='#e03048',gold='#ffbe54',snow='#fff8d9'

// Crop the actual rider, crown and cloak used on the battlefield.
export function drawSkadiPortrait(g:Brush){
  g.save()
  g.beginPath()
  g.rect(0,0,64,64)
  g.clip()
  rect(g,'#491e40',0,0,64,64)
  glow(g,32,43,48,'#ff673eff')
  for(const [x,y] of [[7,9],[54,6],[54,40],[5,48],[57,50]])rect(g,gold,x,y,2,2)
  g.translate(44,113)
  g.scale(3,3)
  marshal(g,'idle',0,false)
  sprite(g,'wolfRider',1,'idle',false,false,1)
  marshal(g,'idle',0,true)
  g.restore()
}

// Match the allied relief wagon's stride and footprint. The citadel flag
// and three red-fletched bundles distinguish the load even at a distance.
export function ammoWagon(g:Brush,u:PassActor,t:number){
  const {hx,hy,view,stride,flip}=teamPose(u.dir,t*58,u.moving&&!!t)
  const cart=()=>{
    g.save()
    if(flip)g.scale(-1,1)
    flag(g,-14,-9,t,false)
    wagon(g,'trade',stride,view,false,'smith')
    const x=view?-10:-15
    g.translate(x,-13-Number(stride%4===2))
    const colors={k:ink,r:scarlet,g:gold,w:snow}
    for(let i=0;i<3;i++)stamp(g,[
      'k...k','krkrk','krwrk','krwrk','.kwk.','.kgk.','.kgk.','.kgk.',
    ],1+i*5,i===1?-17:-15,colors)
    stamp(g,[
      'kkkkkkkkkkkkkkkkk','kgggggggggggggggk','kgrrrrrrwrrrrrrgk','kgrrrrrwwwrrrrrgk',
      'kgrrrrwwwwwrrrrgk','kgrrrrrwwwrrrrrgk','kgrrrrrrwrrrrrrgk','kgggggggggggggggk',
      'kkkkkkkkkkkkkkkkk',
    ],0,-9,colors)
    g.restore()
  }
  shaft(g,0,-10,hx,hy,gold)
  if(hy>=0)cart()
  g.save()
  g.translate(Math.round(hx),Math.round(hy))
  if(flip)g.scale(-1,1)
  draftHorse(g,stride,view)
  g.restore()
  if(hy<0)cart()
  if(u.hurt>=6)glow(g,0,-18,36,'#ff593adb')
}

type OrderMark={at:Vec;lift:number;line:string;color:string;route:Vec[];wagon?:PassActor}

// Riders can leave from opposite wings or be joined by guards still at
// the gate. Mark each column separately until they converge.
export function skadiMarkers(p:PassBattle):OrderMark[]{
  const command=p.siege?.command
  if(!command)return []
  const {force,train}=command
  const marks:OrderMark[]=[]
  const columns:{at:Vec;n:number;top:number}[]=[]
  if(force)for(const f of p.foes)if(f.detached&&f.hp){
    const c=columns.find(c=>dist2(c.at,f)<320**2)
    if(!c)columns.push({at:{x:f.x,y:f.y},n:1,top:f.y})
    else{
      c.n++
      c.at.x+=(f.x-c.at.x)/c.n
      c.at.y+=(f.y-c.at.y)/c.n
      c.top=Math.min(c.top,f.y)
    }
  }
  let escort=0
  if(force)for(const {at,n,top} of columns){
    if(force.order==='guard'&&train?.phase==='moving'&&dist2(at,train)<320**2){
      escort+=n
      continue
    }
    const title=force.order==='recall'?say('Retreating','撤退中'):
      force.order==='guard'?say('Escorts','护卫队'):say('Skadi’s troops','斯卡蒂麾下')
    marks.push({at,lift:Math.min(155,at.y-top+53),line:title+' · '+n,color:'#ff8475',route:[force.goal]})
  }
  if(train?.phase==='moving'){
    const guards=escort?say(' · '+escort+(escort===1?' guard':' guards'),' · 护卫 '+escort):''
    marks.unshift({at:train,lift:107,line:say('Arrow wagon','箭车')+guards,color:gold,
      route:train.route.slice(train.next),wagon:train})
  }
  return marks
}

export function orderIcon(g:Brush,x:number,y:number,ammo:boolean){
  const colors={k:ink,r:scarlet,w:snow,g:gold}
  if(ammo)stamp(g,[
    '..kk.kk.kk..','..kgkgkgkk..','kkkkkkkkkkkk','kggggggggggk','kgrrrwwrrrgk',
    'kgrrwwwwrrgk','kgrrrwwrrrgk','kkkkkkkkkkkk','.kgk....kgk.','.kkk....kkk.',
  ],x-6,y-5,colors)
  else stamp(g,[
    'kkk.........','kgkkkkkkkkkk','kgkrrrrrrrk.','kgkrrwwrrk..','kgkrwwwwk...',
    'kgkrrwwrrk..','kgkrrrrrrrk.','kgkkkkkkkkkk','kgk.........','kgk.........','kkk.........',
  ],x-6,y-5,colors)
}

// Project once, on whole screen pixels, just like companion names.
export function drawSkadiOrders(g:Brush,p:PassBattle){
  const marks=skadiMarkers(p)
  if(!marks.length)return
  const m=g.getTransform()
  g.save()
  g.resetTransform()
  g.font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  const boxes:{x:number;y:number;half:number}[]=[]
  for(const {at,lift,line,wagon,color} of marks){
    const x=Math.round(at.x*m.a+m.e)
    let y=Math.round((at.y-lift)*m.d+m.f)-17
    const half=Math.ceil(g.measureText(line).width/2)+17
    while(boxes.some(b=>Math.abs(b.x-x)<b.half+half&&Math.abs(b.y-y)<31))y-=32
    boxes.push({x,y,half})
    rect(g,ink,x-half,y-11,half*2,wagon?27:22)
    orderIcon(g,x-half+12,y,!!wagon)
    g.fillStyle=color
    g.fillText(line,x+8,y+5)
    if(wagon){
      rect(g,'#913345',x-half+2,y+10,half*2-4,4)
      rect(g,gold,x-half+2,y+10,(half*2-4)*wagon.hp/wagon.max,4)
    }
  }
  g.restore()
}
