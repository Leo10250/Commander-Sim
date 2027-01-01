import { Texture } from 'pixi.js'
import { FIELD, type Frame, type Vec } from '../game/model'
import type { RoadVigil } from '../game/roadVigil'
import type { CaptainRaid } from '../game/captainRaid'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'

const ink='#171730',gold='#ffc44d',light='#fff0a3',white='#ffffed',deep='#182f64',blue='#2760ad'
const red='#ff8165',brass='#bd6635',wood='#863d32'
const palette={k:ink,g:gold,l:light,w:white,d:deep,b:blue,a:brass,o:wood,r:red}

// The star above Frosthaven's peaks travels from the letter to the soldier's
// own flag, then hangs in the market. Use one design for SVG and pixel art.
const device=[
  [ink,'M0 0h20v18l-10 6-10-6z'],
  [gold,'M1 1h18v16l-9 6-9-6z'],
  [deep,'M3 3h14v13l-7 5-7-5z'],
  [blue,'M4 3h2v12H4zM14 3h2v12h-2z'],
  [gold,'M3 14l4-5 3 3 3-3 4 5v2l-4-4-3 4-3-4-4 4z'],
  [white,'M9 4h2v2h2v1h-2v2H9V7H7V6h2zM1 1h18v1H1z'],
]
export const vigilSeal='<svg aria-hidden="true" viewBox="0 0 20 24" width="20" height="24" shape-rendering="crispEdges">'+
  device.map(([fill,d])=>'<path fill="'+fill+'" d="'+d+'"/>').join('')+'</svg>'

let badge:HTMLCanvasElement|undefined
export function vigilBadge(){
  if(!badge){
    const g=canvas(20,24)
    for(const [color,d] of device){
      g.fillStyle=color
      g.fill(new Path2D(d))
    }
    badge=g.canvas
  }
  return badge
}

export function bearsSeal(v:RoadVigil){
  return !!v.point&&(v.keeper||v.phase==='offer'||v.order==='delegate'&&(v.phase==='march'||v.phase==='battle'))
}

export function roadCaptain(f:Frame,group:number){
  const v=f.basin?.journey?.pass?.vigil
  const q=f.basin?.teams[0].squads[group-1]
  if(v?.watch?.group===group&&q?.captain===v.slot&&q.ordered===v.watch.ordered&&
    v.phase!=='lost'&&v.phase!=='held'&&v.tactic!=='withdraw')return v
}

// A squad slot can be reused as soon as the player changes an order.
// Never move the captain's camera or insignia to its replacement.
export function raidingCaptain(f:Frame,group?:number){
  const raid=f.basin?.journey?.conquest?.rival?.raid
  if(!raid||f.outcome!==null||(group!==undefined&&group!==raid.group))return
  const q=f.basin!.teams[0].squads[raid.group-1]
  if(q?.captain===raid.slot&&q.ordered===raid.ordered)return raid
}

export function waitingCaptain(f:Frame,group:number){
  const v=f.basin?.journey?.conquest?.rival,stage=v?.stagedRaid
  const q=f.basin?.teams[0].squads[group-1]
  if(stage?.group===group&&q?.ordered===stage.ordered&&q.captain===v?.raider?.slot)return v?.raider
}

export function raidAction(r:CaptainRaid){
  if(r.handoff!==undefined)return say('Banner down','军旗倒下')
  switch(r.phase){
    case 'march':return say('Intercepting','拦截中')
    case 'ambush':return say('In ambush','埋伏中')
    case 'battle':return say('Raiding','劫车中')
    case 'watch':return say('Watching road','监视商路')
    case 'return':return say('Regrouping','重新集结')
  }
}

function monument(g:Brush,keeper:boolean,frame:number){
  oval(g,'#2c183f66',0,1,17,5)
  rect(g,ink,-2,-47,5,45)
  rect(g,wood,-1,-46,3,44)
  rect(g,brass,0,-45,1,43)
  stamp(g,[
    '.......k.......','......klk......','.....klwgk.....','......kgk......',
    '.kkkkkkkkkkkkk.','kgggggggggggggk','.kkkkkkkkkkkkk.',
  ],-7,-52,palette)
  for(const side of [-1,1]){
    const x=side*13
    rect(g,ink,x-2,-47,5,14)
    rect(g,gold,x-1,-46,3,11)
    rect(g,brass,x-1,-39,3,3)
    rect(g,ink,x-3,-48,7,5)
    rect(g,gold,x-2,-47,5,3)
    rect(g,light,x-2,-47,5,1)
  }
  rect(g,ink,-14,-47,29,5)
  rect(g,gold,-13,-46,27,3)
  rect(g,light,-13,-46,27,1)
  if(keeper)g.drawImage(vigilBadge(),-10,-44)
  else stamp(g,[
    'kgggggggggggggk','klbbbbbbbbbbblk','klbbbbbbbbbbblk','klbbbbbbbbbbblk',
    'klbbbwbbbwbbblk','klbbwwwbwwwbblk','klbwwbwwwbwwblk','klwwbdwwwdbwwlk',
    'klwbdddwdddbwlk','kldddddddddddlk','kgggggggggggggk','.kkkkkkkkkkkkk.',
  ],-7,-44,palette)
  stamp(g,[
    '...kkkkkkkkkkkkk...','..kwwwwwwwwwwwwwk..','..ksssssssssssssk..',
    '...kddgggggggddk...','...kddgbbbbbbddk...','...kddgggggggddk...',
    '.kkkkkkkkkkkkkkkkk.','kswwwwwwwwwwwwwwwsk','kdddddddddddddddddk','kkkkkkkkkkkkkkkkkkk',
  ],-9,-8,{...palette,s:'#95c0d4',b:brass})
  if(!keeper)return
  for(const side of [-1,1]){
    const x=side*12
    rect(g,ink,x-2,-6,5,7)
    rect(g,light,x-1,-5,3,5)
    rect(g,gold,x-1,-2,3,2)
    const flicker=(frame+(side+1))%4
    oval(g,'#ff933346',x,-8,4+flicker,5+flicker)
    rect(g,gold,x-1,-9-flicker,3,4+flicker)
    rect(g,white,x,-9,1,3)
  }
}

// Smashed wagon boards, an axle and a torn red flag leave the center of
// the crossing open so the fighting and the returning wagon stay visible.
function barricade(g:Brush,occupied:boolean,frame:number){
  oval(g,'#33172db0',0,1,28,7)
  rect(g,ink,-3,-41,5,40)
  rect(g,wood,-2,-40,3,38)
  rect(g,brass,-2,-36,1,31)
  const shift=[0,1,2,1][frame]
  stamp(g,[
    'kkkkkkkkkkkkkkkk','krrrrrrrrrrrrrk.','keeeeeeeeeeeek..','keewweeeeewwek..',
    'keeewweeewweeeek','keeeewwwweeeekk.','keeeeewweeeek...','keeeewwwweeeek..',
    'keeewweeewweeek.','keewweeeeewweek.','krrrrrrrrrkkkekk','kkkkkkkkkk...kk.',
  ],0,-39+shift,{...palette,e:'#bc2542'})
  for(const x of [-18,-8,2,13,19]){
    const y=-14-(x+18)%5
    rect(g,ink,x-3,y,7,-y)
    rect(g,wood,x-2,y,5,-y-1)
    rect(g,brass,x-2,y,2,-y-1)
    stamp(g,['...k...','..klk..','.kllgk.','kllgggk','kkkkkkk'],x-3,y-4,palette)
  }
  for(let i=0;i<44;i++){
    const y=-10+Math.round(i*.11)
    rect(g,ink,i-21,y,1,6)
    rect(g,i%9===0?gold:brass,i-21,y+1,1,2)
    rect(g,wood,i-21,y+3,1,2)
  }
  stamp(g,[
    '...kkkkkkk...','.kkoaaaaaokk.','.koooklkoook.','kookklkkkkoak',
    'kaokklkkkkaak','kaakkkkkkkaak','kaalllglllaak','koakkkkkkkook',
    'kaakklkkkkaok','kookklkkkkook','.kooklkooook.','.kkkoaaookkk.','...kkkkkkk...',
  ],-22,-10,palette)
  if(occupied)for(const x of [8,15,21]){
    const h=7+(frame+x)%4
    oval(g,'#ff743246',x,-h,7,9)
    stamp(g,['...r..','..rr..','..rgr.','.rrgr.','rgglgr','rgwlgr','rggggr'],x-3,-h,palette)
    rect(g,gold,x+frame-2,-h-frame*3-2,1,2)
  }
}

const sites=new Map<string,Texture>()
export function vigilSite(v:RoadVigil,tick:number,quiet:boolean){
  const post=v.phase==='held'||v.phase==='march'
  const frame=quiet||post&&!v.keeper?0:Math.floor(tick/8)%4
  const key=(post?v.keeper?'keeper':'post':v.phase)+frame
  let texture=sites.get(key)
  if(!texture){
    const g=canvas(64,72)
    g.translate(32,54)
    if(post)monument(g,!!v.keeper,frame)
    else barricade(g,v.phase==='lost',frame)
    texture=Texture.from(g.canvas)
    texture.source.scaleMode='nearest'
    sites.set(key,texture)
  }
  return texture
}

export function vigilObjective(f:Frame){
  const v=f.basin?.journey?.pass?.vigil
  if(v&&f.outcome===null&&v.phase!=='held'&&v.cleared===undefined)return v
}

export function vigilCaption(v:RoadVigil){
  return v.phase==='lost'?say('Road seized','商路失守'):
    v.phase==='battle'?say('Road battle','商路激战'):say('Frosthaven road','霜港商路')
}

export function vigilPin({x,y}:Vec){
  return {x:x-10,y:y+(y<38?10:-34),w:20,h:24}
}

export function raidMarks(g:Brush,r:CaptainRaid,w:number,h:number){
  const loc=(p:Vec)=>({x:Math.round(p.x*w/FIELD.width),y:Math.round(p.y*h/FIELD.height)})
  const a=loc(r.point),b=loc(r.target),pin=vigilPin(a)
  g.save()
  g.imageSmoothingEnabled=false
  // The diamond keeps the chosen site's color on both maps.
  // The crest follows the soldier even if the wagon has already moved on.
  if(Math.hypot(b.x-a.x,b.y-a.y)>20){
    const color=r.bend==='downstream'?'#75fff0':gold
    g.beginPath()
    g.moveTo(a.x,a.y)
    g.lineTo(b.x,b.y)
    g.strokeStyle=ink;g.lineWidth=5;g.stroke()
    g.setLineDash([5,4])
    g.strokeStyle=color;g.lineWidth=2;g.stroke()
    g.setLineDash([])
    g.save()
    g.translate(b.x,b.y)
    g.rotate(Math.PI/4)
    g.strokeStyle=ink;g.lineWidth=6;g.strokeRect(-6,-6,12,12)
    g.strokeStyle=color;g.lineWidth=3;g.strokeRect(-6,-6,12,12)
    g.restore()
  }
  rect(g,ink,a.x-2,pin.y<a.y?a.y-12:a.y,5,12)
  rect(g,gold,a.x-1,pin.y<a.y?a.y-12:a.y,2,12)
  g.drawImage(vigilBadge(),pin.x,pin.y)
  g.restore()
}

// The reported objective stays on the map even in fog. Only observers
// close enough to see the rivals can report their actual position.
export function vigilMarks(g:Brush,f:Frame,w:number,h:number){
  const raid=raidingCaptain(f)
  if(raid)raidMarks(g,raid,w,h)
  const v=vigilObjective(f)
  if(!v)return
  const x=(p:Vec)=>Math.round(p.x*w/FIELD.width),y=(p:Vec)=>Math.round(p.y*h/FIELD.height)
  const px=x(v),py=y(v),alert=v.phase==='lost'||v.phase==='battle'
  g.save()
  g.imageSmoothingEnabled=false
  g.beginPath()
  g.arc(px,py,16,0,Math.PI*2)
  g.strokeStyle=ink;g.lineWidth=6;g.stroke()
  g.strokeStyle=alert?red:gold;g.lineWidth=3;g.stroke()
  const danger=[
    'kkkkkkkkkkkkk','krrrrrrrrrrrk','krwwrrrrrwwrk','krrwwrrrwwrrk','krrrwwwwwrrrk',
    'krrrrwwwrrrrk','krrrwwwwwrrrk','krrwwrrrwwrrk','krwwrrrrrwwrk','krrrrrrrrrrrk','kkkkkkkkkkkkk',
  ]
  if(alert)stamp(g,danger,px-6,py-5,palette)
  else{
    rect(g,ink,px-4,py-9,9,18)
    rect(g,gold,px-2,py-7,5,8)
    rect(g,gold,px-2,py+3,5,4)
  }
  const q=v.column
  if(q&&visibility(f,0,q)===2&&Math.hypot(x(q)-px,y(q)-py)>26){
    stamp(g,danger,x(q)-6,y(q)-5,palette)
  }
  if(v.point&&bearsSeal(v)){
    const pin=vigilPin({x:x(v.point),y:y(v.point)})
    g.drawImage(vigilBadge(),pin.x,pin.y)
  }
  g.restore()
}
