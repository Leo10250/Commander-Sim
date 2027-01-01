import { Texture } from 'pixi.js'
import type { MountainRoad } from '../game/mountainRoad'
import type { FlagDesign } from '../game/flagDesign'
import { TILT, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { draftHorse, seated, shaft, teamPose, wagon, wagonScale, type peopleAtlas } from './frontierPeople'
import { fieldLabels, labelFits, originalMasks } from './fieldLabels'
import type { Draw } from './frontierLife'
import { wagonCanvas, wagonCloth, wagonFlagKey } from './playerWagon'
import { playerColor } from './playerColors'
import { buildingTrim, type BuildingTrim } from './townFlags'
import { townName } from './frontierText'
import { goodColor, goodName } from './wealthNames'
import { vigilCaption, vigilObjective } from './roadVigilArt'

const ink='#211932', gold='#ffc645', white='#ffffe5', oak='#7f4032', amber='#dd8540'
const ice='#93feff'
const colors={k:ink,w:white,g:gold,i:'#d6e2e7',d:'#525263',b:'#929ba4',o:oak,t:amber}

// The little two-peak pennant marks the same wagon on both sides of
// the mountain and flies above the stall that receives its first load.
function peaks(g:Brush,x:number,y:number,dye:BuildingTrim=buildingTrim(-1)){
  shaft(g,x,y,0,-25,gold)
  stamp(g,[
    'kkkkkkkkkkkkk','kggggggggggk.','kbbbbbbbbbk..','kbbbwbwbbbk..','kbbwwwwwbbbk.',
    'kbwiwiwiwwbk.','kwiwiidiwiwk.','kbidddddidk..','kggggggggggk.','kkkkkkkkkkkkk',
  ],x+1,y-24,{...colors,b:dye.base,d:dye.dark,i:dye.light})
}

function steel(g:Brush,x:number,y:number){
  stamp(g,['..kkkkkkk.','.kwwwwwigk','kgiiiiiibk','kbbbbbbbdk','kkkkkkkkkk'],x,y,colors)
}

const supplies=(r:MountainRoad)=>r.phase==='return'||r.phase==='climb'
const passenger=(r:MountainRoad)=>!supplies(r)&&r.settled===undefined?r.guest:undefined
export function cargoName(road:MountainRoad){
  return !supplies(road)?goodName('steel'):road.cargo?goodName(road.cargo):say('Builders','工匠')
}

function drawLoad(g:Brush,road:MountainRoad,view:number,stride:number,seat?:Side,flag?:FlagDesign,flip=false){
  const x=view?-10:-15
  if(seat===undefined)peaks(g,x,-16)
  wagon(g,'trade',stride,view,false,'porter')
  g.translate(0,-Number(stride%4===2))
  if(seat!==undefined){
    wagonCloth(g,seat,view,'tall',flag,flip)
    peaks(g,-x+1,-16,playerColor(seat))
  }
  g.translate(x+1,-13)
  if(!supplies(road)){
    steel(g,0,-5)
    steel(g,7,-5)
    const guest=passenger(road)
    if(guest)seated(g,guest==='Runa'?'smith':'farmer',6,-4,stride,1/wagonScale)
    else steel(g,3,-9)
  }else if(road.cargo){
    stamp(g,[
      'kkkkkkkkkkkkk','kgggggggggggk','kowcccccccwok','kowcwwwwwcwok','kowcccccccwok',
      'kgggggggggggk','kkkkkkkkkkkkk',
    ],0,-7,{...colors,c:goodColor(road.cargo)})
  }else seated(g,'smith',5,0,stride,1/wagonScale)
}

// The overworld supplies its usual team and harness. Cache only the wagon
// bed, so changing headings never needs a new texture for every road bend.
const beds=new Map<string,Texture>()
export function mountainWagon(road:MountainRoad,view:number,stride:number,seat?:Side,flag?:FlagDesign,flip=false){
  const load=supplies(road)?road.cargo??'builders':passenger(road)??'ingots'
  const key=load+'/'+view+'/'+stride+'/'+seat+wagonFlagKey(flag,flip)
  let texture=beds.get(key)
  if(!texture){
    const g=wagonCanvas()
    drawLoad(g,road,view,stride,seat,flag,flip)
    texture=Texture.from(g.canvas)
    texture.source.scaleMode='nearest'
    beds.set(key,texture)
  }
  return texture
}

export function drawMountainCart(g:Brush,road:MountainRoad,dir:number,travel:number,quiet:boolean,seat?:Side,flag?:FlagDesign){
  const moving=!quiet&&!road.stopped&&road.phase!=='waiting'&&road.phase!=='rest'
  const {view,flip,stride,hx,hy}=teamPose(dir,travel/wagonScale,moving)
  function cargo(){
    g.save()
    if(flip)g.scale(-1,1)
    drawLoad(g,road,view,stride,seat,flag,flip)
    g.restore()
  }
  shaft(g,0,-10,hx,hy,gold)
  if(hy>=0)cargo()
  g.save()
  g.translate(Math.round(hx),Math.round(hy))
  if(flip)g.scale(-1,1)
  draftHorse(g,stride,view)
  g.restore()
  if(hy<0)cargo()
}

// The receiving town can change hands even while its wagon is stopped.
const stalls=new Map<BuildingTrim,Texture>()
export function paintTradeStall(g:Brush,trim=buildingTrim(-1)){
  oval(g,'#38244166',0,1,30,9)
  oval(g,'#da984f',0,1,28,7)
  peaks(g,-15,-19,trim)
  rect(g,ink,-18,-21,37,22)
  rect(g,oak,-16,-20,33,20)
  for(const dx of [-17,15])rect(g,amber,dx,-20,3,20)
  rect(g,ink,-19,-7,39,9)
  rect(g,amber,-18,-6,37,6)
  for(let i=-16;i<18;i+=5)rect(g,oak,i,-5,2,5)
  for(let i=-1;i<=1;i++)steel(g,i*10-5,-11)
  steel(g,-9,-15)
  rect(g,gold,-18,-7,37,1)
  for(let y=0;y<9;y++){
    const w=16+Math.round(y*.65)
    rect(g,ink,-w-1,y-27,2*w+3,4)
    for(let i=0;i<7;i++){
      const x=Math.round(w*(2*i/7-1))
      rect(g,i%2?white:y<3?trim.light:trim.base,x,y-26,Math.ceil(2*w/7),2)
    }
  }
  for(let i=0;i<7;i++){
    const x=i*6-20
    rect(g,ink,x-1,-17,8,5)
    rect(g,i%2?white:trim.dark,x,-17,6,4)
    rect(g,i%2?gold:trim.light,x,-17,6,1)
  }
}
function tradeStall(trim:BuildingTrim){
  const stall=stalls.get(trim)
  if(stall)return stall
  const g=canvas(64,64)
  g.translate(32,48)
  paintTradeStall(g,trim)
  const texture=Texture.from(g.canvas)
  texture.source.scaleMode='nearest'
  stalls.set(trim,texture)
  return texture
}

export function drawTradeStall(road:MountainRoad,tick:number,x:number,y:number,z:number,quiet:boolean,
  a:ReturnType<typeof peopleAtlas>,draw:Draw,trim:BuildingTrim){
  draw(tradeStall(trim),x,y,z*2)
  if(road.stopped&&road.stopped!=='raid'||z<.46)return
  const frame=quiet?0:Math.floor(tick/7)%8
  const migrant=road.settled!==undefined&&road.guest
  draw(a.actor(migrant==='Runa'?'smith':migrant==='Ivar'?'farmer':'grocer','greet',frame),x+24*z,y+12*z,z,1,true)
}

export function tradeLabels(g:Brush,f:Frame,me:Side,ox:number,oy:number,z:number,cart?:Vec){
  const pass=f.basin?.journey?.pass,road=pass?.road,vigil=pass?.vigil
  if(!road||(!cart&&!road.deliveries&&!vigil)||z<.46)return
  const dpr=g.getTransform().a,width=g.canvas.width/dpr,height=g.canvas.height/dpr
  const original=originalMasks(g)
  const reserved=fieldLabels(g)??[...original??[]]
  if(original)for(const h of f.heroes)if(h.hp){
    const x=ox+h.x*z,y=oy+h.y*TILT*z
    reserved.push({left:x-40,right:x+40,top:y-48*z-25,bottom:y+18*z})
  }
  g.save()
  g.font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.textBaseline='alphabetic'
  function tag(q:Vec,lift:number,below:number,title:string,accent=road?.stopped?gold:ice){
    let x=ox+q.x*z,base=oy+q.y*TILT*z
    if(original){x=Math.round(x);base=Math.round(base)}
    if(x<0||x>width||base<0||base>height||visibility(f,me,q)!==2)return
    const half=Math.ceil(g.measureText(title).width/2)+8
    const left=x-half,right=x+half
    if(left<3||right>width-3)return
    // Keep the moving cart's label when it pulls up to the stall. If the
    // pennant is beneath a panel, try a line below the wheels instead.
    for(const top of [base-Math.round(lift*z)-26,base+Math.round(below*z)+5]){
      const bottom=top+22
      const box={left,right,top,bottom}
      if(top<3||bottom>height-3||!labelFits(reserved,box))continue
      reserved.push(box)
      rect(g,'#0d2339f2',left,top,half*2,21)
      rect(g,accent,left,bottom-2,half*2,2)
      g.fillStyle=white
      g.fillText(title,Math.round(x),Math.round(top)+15)
      return
    }
  }
  const ambush=vigilObjective(f)
  if(ambush&&ambush.phase!=='offer')tag(ambush,112,26,vigilCaption(ambush),ambush.phase==='march'?gold:'#ff916b')
  if(cart){
    const guest=passenger(road)
    const target=supplies(road)?say('Frosthaven','霜港村'):townName(f.basin!.frontier!.towns[road.town])
    const load=(guest?guest+' · ':'')+cargoName(road)
    const blocked=road.stopped==='raid'
    tag(cart,78,46,load+(road.storm?say(' · Storm delay',' · 风暴暂缓'):blocked?say(' · Road blocked',' · 商路受阻'):
      road.stopped?say(' · Paused',' · 暂停'):' → '+target),blocked?'#ff916b':undefined)
  }
  if(road.deliveries){
    const resident=(!road.stopped||road.stopped==='raid')&&road.settled!==undefined&&road.guest
    tag(road.stall,92,18,(resident?resident+' · ':'')+say('Frosthaven stall','霜港货摊'))
    if(vigil?.keeper)tag({x:road.stall.x+75,y:road.stall.y},108,18,
      say(vigil.name+'’s standard',vigil.name+' 的战旗'),gold)
  }
  g.restore()
}
