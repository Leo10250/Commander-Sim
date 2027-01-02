import { Texture } from 'pixi.js'
import { TILT, type Fighter, type Frame } from '../game/model'
import type { StarAge } from '../game/starAge'
import { canvas } from './art'

// World coordinates of the plaza. Keep the same registration through all
// three rebuilds so that the meeting steps, western beds and east gate stay put.
export const districtWidth=1260
export const plazaY=84
const styles=['camp','grove','aether'] as const
type District=typeof styles[number]
const art=typeof location!=='undefined'?new URLSearchParams(location.search).get('art'):null
export const moonTown=art!=='classic'&&art!=='painted'
export const townWorks=moonTown&&art!=='5a'
export const townDefense=townWorks&&art!=='5b1'
export const townNetwork=townDefense&&art!=='5b2'
export const townForts=townNetwork&&art!=='5b3'
export const detailedTown=art==='painted'
const maps:Partial<Record<District,HTMLCanvasElement>>={}
let loading=false
const queen:Texture[]=[]
function load(name:string,ready:(im:HTMLImageElement)=>void){
  const im=new Image()
  im.onload=()=>ready(im)
  im.src=import.meta.env.BASE_URL+'star-age/'+name+'.png'
}

// A soft border lets the local terrain give way to the existing
// overworld. No resampling of the source art until the camera renders it.
function terrain(im:HTMLImageElement){
  const {naturalWidth:w,naturalHeight:h}=im,g=canvas(w,h)
  g.drawImage(im,0,0)
  g.globalCompositeOperation='destination-in'
  for(const horizontal of [true,false]){
    const grad=g.createLinearGradient(0,0,horizontal?w:0,horizontal?0:h)
    for(const i of [0,.025,.05,.08,.105,.895,.92,.95,.975,1]){
      const d=Math.min(i,1-i)
      grad.addColorStop(i,'rgba(255,255,255,'+Math.min(1,(d/.105)**1.25)+')')
    }
    g.fillStyle=grad
    g.fillRect(0,0,w,h)
  }
  return g.canvas
}

export function preloadDistrict(){
  if(loading||!detailedTown)return
  loading=true
  for(const k of styles)load(k,im=>{maps[k]=terrain(im)})
  load('queen',im=>sheet(im,4,queen))
  load('people',im=>sheet(im,4,people))
  load('props',im=>sheet(im,2,props))
}
export function districtMap(v:StarAge){
  if(!detailedTown)return
  preloadDistrict()
  const key=v.era===2?'aether':v.coreBy?'grove':'camp'
  return maps[key]??maps.camp
}

// The figure shares the live player's position, facing, hit flash and recoil.
// Register all animation frames at the feet, independent of the sprite bounds.
const people:Texture[]=[]
const props:Texture[]=[]
export const propSheets:HTMLCanvasElement[]=[]
export const peopleSheets:HTMLCanvasElement[]=[]
function sheet(im:HTMLImageElement,columns:number,list:Texture[]){
  const w=im.naturalWidth/columns,h=im.naturalHeight/2
  for(let i=0;i<columns*2;i++){
    const g=canvas(192*w/h,192)
    g.imageSmoothingEnabled=true
    g.imageSmoothingQuality='high'
    g.drawImage(im,i%columns*w,Math.floor(i/columns)*h,w,h,0,0,g.canvas.width,192)
    if(list===props)propSheets.push(g.canvas)
    if(list===people)peopleSheets.push(g.canvas)
    list.push(Texture.from(g.canvas))
  }
}
export const districtProp=(index:number)=>props[index]
export const districtPerson=(index:number)=>people[index]
export function starSoldier(gear?:string){
  switch(gear){
    case 'knight':return people[4]
    case 'archer':case 'fireBow':return people[5]
    case 'shield':case 'warrior':case 'armored':return people[6]
    case 'mage':return people[7]
    case 'healer':return people[2]
  }
}
export function starFigure(v:StarAge,h:Fighter,dir:number,tick:number,reduced:boolean){
  const running=!reduced&&h.moving
  const gait=running?Math.floor(tick/10)%2:0
  const frame=Math.abs(Math.cos(dir))>.54?1+gait:Math.sin(dir)>0?0:3
  return queen[frame+(v.era-1)*4]
}

export function districtFX(g:CanvasRenderingContext2D,f:Frame,z:number,quiet:boolean){
  const v=f.basin!.starAge!
  if(quiet||z<.4)return
  const t=f.tick/60,later=v.era===2
  g.save()
  g.translate(v.x,v.y*TILT+plazaY)
  g.scale(districtWidth/1536,districtWidth/1536)
  g.translate(-768,-512)
  const star=(x:number,y:number,r:number,c:string)=>{
    g.fillStyle=c
    g.fillRect(Math.round(x)-1,Math.round(y-r),2,2*r)
    g.fillRect(Math.round(x-r),Math.round(y)-1,2*r,2)
  }
  if(v.tech.includes('leaf')){
    for(let i=0;i<15;i++){
      const u=(t*.42+i*.12)%1
      g.globalAlpha=Math.sin(u*Math.PI)
      star(393+(i*47)%220+Math.cos(u*5)*6,(later?617:726)-u*58,3,'#e5ff94')
    }
  }
  if(v.tech.includes('bell')){
    const u=t%4
    if(u<1){
      g.globalAlpha=(1-u)*.8
      g.lineWidth=2;g.strokeStyle='#ffe7a4'
      g.beginPath();g.arc(768,185,8+45*u,0,2*Math.PI);g.stroke()
    }
  }
  if(v.tech.includes('flow')&&!later){
    for(let i=0;i<40;i++){
      const u=(t*.36+i/40)%1
      g.globalAlpha=Math.sin(Math.PI*u)*.8
      star(1275-330*u,413-159*Math.sin(u*Math.PI)+Math.cos(i*11)*7,2+i%3,'#9afaff')
    }
  }
  if(v.tech.includes('seal')&&!later){
    for(let i=0;i<12;i++){
      g.globalAlpha=.67+.23*Math.cos(t*3+i)
      star(770+91*Math.cos(i*Math.PI/6),511+45*Math.sin(i*Math.PI/6),4,'#ffef98')
    }
  }
  // Surface glints follow the river on each bank and stay off the bridge.
  for(let i=0;i<64;i++){
    const y=204+(i*43+t*22)%681
    if(y>490&&y<669)continue
    const x=(later?1400:1340)-(y-300)*.12+Math.sin(i*93)*48
    g.globalAlpha=.45+.45*Math.sin(i*7+t*3)
    g.fillStyle='#e2ffff'
    g.fillRect(x,y,4+i%9,1.8)
    if(i%6===0)star(x,y,5,'#bdfdff')
  }
  // Research gradually lights the paths. Water and ward remain tied to
  // the selected end of the canal after the proclamation.
  if(v.tech.includes('ember')){
    for(const [x,y] of [[680,375],[859,374],[733,287],[818,287]]){
      g.globalAlpha=.36+.13*Math.sin(t*4+x)
      const light=g.createRadialGradient(x,y,1,x,y,40)
      light.addColorStop(0,'#fff39c')
      light.addColorStop(1,'#ffac3400')
      g.fillStyle=light
      g.fillRect(x-40,y-40,80,80)
    }
  }
  if(v.tech.includes('wind')||later){
    for(let i=0;i<30;i++){
      const u=(t*.067+i*.31)%1
      g.globalAlpha=Math.sin(u*Math.PI)*.94
      g.fillStyle=i%3?'#f2c4ff':'#fff2de'
      g.fillRect(320+(i*73)%890+u*80+Math.cos(u*19+i)*13,135+u*620,4,2)
    }
  }
  if(v.live||v.phase==='trial'){
    const west=v.plan==='garden'
    for(let i=0;i<72;i++){
      const u=(t*.5+i*.071)%1,j=i%3-1
      g.globalAlpha=Math.sin(u*Math.PI)*.86
      const x=west?485+j*110*u:1010+u*190
      const y=west?622+u*42-100*Math.sin(u*Math.PI):541-134*Math.sin(u*Math.PI)+j*7
      star(x,y,i%4?2:5,i%2?'#99fffe':'#ecffff')
    }
  }
  if(later){
    for(let i=0;i<48;i++){
      const u=(t*.18+i*.103)%1
      g.globalAlpha=.9*Math.sin(u*Math.PI)
      star(1119+322*u,161-123*u+Math.cos(i*6)*9,2+i%5,'#f0ffff')
    }
  }
  g.restore()
}
