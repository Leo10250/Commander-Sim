import { Texture } from 'pixi.js'
import type { FlagDesign } from '../game/flagDesign'
import { canvas, rect, type Brush } from './art'
import { companyPaint } from './companyArt'
import { playerColor, type WagonBanner } from './playerColors'
import { flagKey, playerPennant } from './townFlags'

const ink='#151930', white='#fffef3'
type Cut='ordinary'|'tall'|'signal'
const sheets=new Map<string,HTMLCanvasElement>()
const textures=new WeakMap<HTMLCanvasElement,Texture>()

export const wagonFlagKey=(design?:FlagDesign,flip=false)=>design?flagKey(design)+Number(flip):''

// One broad white band for the first captain, two narrow ones for the
// second. A dark backing keeps them clear on the lightest cloth.
function bands(g:Brush,seat:WagonBanner,x:number,y:number,h:number){
  if(typeof seat!=='number')return
  const half=seat?5:3
  rect(g,ink,x-half,y,2*half+1,h)
  if(seat){
    rect(g,white,x-4,y,3,h)
    rect(g,white,x+2,y,3,h)
  }else rect(g,white,x-2,y,5,h)
}

// Pointed pennon and battlement-cut standard remain distinct in greyscale.
function standard(g:Brush,seat:WagonBanner,x:number,design?:FlagDesign,flip=false){
  const c=companyPaint(seat)
  // Step the staff out behind the eaves so cloth and roof read separately.
  for(let i=0;i<7;i++)rect(g,ink,x-i-1,-16-i,3,5)
  for(let i=0;i<7;i++)rect(g,'#ca7a3c',x-i,-15-i,1,3)
  x-=6
  rect(g,ink,x-1,-55,3,35)
  rect(g,'#de9743',x,-54,1,35)
  rect(g,ink,x-2,-57,5,4)
  rect(g,white,x-1,-56,3,2)
  if(seat==='shared'||design&&seat!=='enemy'){
    // The mast is at the back. Reverse the badge only if the wagon's
    // final heading won't already cancel the leftward cloth transform.
    g.save()
    g.translate(x-1,-52)
    g.scale(-1,1)
    playerPennant(g,0,0,seat==='shared'?0:seat,31,19,0,seat==='shared',design,!flip)
    g.restore()
    return
  }
  for(let i=0;i<17;i++){
    const end=seat==='enemy'?22:seat?(i<5||i>=12?24:20):24-Math.abs(i-8)
    const y=i-53
    rect(g,ink,x-end,y,end-1,1)
    if(i===0||i===16)continue
    rect(g,i===1?c.light:i>13?c.dark:c.base,x-end+2,y,end-4,1)
  }
  bands(g,seat,x-11,-50,11)
}

// Leave space for the full crest behind the mast. Both sheets use Pixi's
// (.5,.75) anchor at the axle, including when the team turns.
export function wagonCanvas(){
  const g=canvas(112,80)
  g.translate(56,60)
  return g
}

// The cloth moves with the wagon bed, independently of the wheels.
function fabric(seat:WagonBanner,view:number,cut:Cut,design?:FlagDesign,flip=false){
  const key=seat+'/'+Number(!!view)+'/'+cut+(cut==='signal'?'':wagonFlagKey(design,flip))
  const cached=sheets.get(key)
  if(cached)return cached
  const g=wagonCanvas(),c=companyPaint(seat),rim=view?11:16,r=rim+3
  const other=seat==='shared'?playerColor(1):c
  const top=cut==='tall'?-45:-41
  if(cut!=='signal')standard(g,seat,-rim,design,flip)
  for(const side of [-1,1]){
    const x=side*rim
    rect(g,ink,x-1,top+10,3,-top-22)
    const dye=side<0?c:other
    rect(g,dye.dark,x,top+11,1,-top-24)
    rect(g,dye.light,x,top+12,1,5)
  }
  // A rounded, high coach roof with a wide rolled hem. Leave the sides
  // open for cargo, passengers and the special mountain-road loads.
  for(let i=0;i<15;i++){
    const w=r-([7,5,3,2,1,1][i]??0)
    rect(g,ink,-w-1,top+i,2*w+3,1)
    if(i===0||i===14)continue
    rect(g,i===1?c.light:i>=11?c.dark:c.base,-w,top+i,2*w+1,1)
    if(seat==='shared')rect(g,i===1?other.light:i>=11?other.dark:other.base,0,top+i,w+1,1)
    if(i>1&&i<11){
      rect(g,c.dark,-w,top+i,3,1)
      rect(g,other.light,w-2,top+i,2,1)
    }
  }
  bands(g,seat,0,top+1,10)
  rect(g,c.base,-r,top+12,2*r+1,1)
  if(seat==='shared')rect(g,other.base,0,top+12,r+1,1)
  for(const side of [-1,1]){
    const dye=side<0?c:other
    rect(g,dye.light,side*(r-6)-1,top+3,3,1)
    rect(g,dye.dark,side*(r-5)-1,top+9,3,2)
    rect(g,dye.light,side*(r-5),top+12,2,1)
  }
  rect(g,ink,-rim,-14,2*rim+1,5)
  rect(g,c.base,1-rim,-13,2*rim-1,3)
  rect(g,c.light,1-rim,-13,2*rim-1,1)
  rect(g,ink,-5,-11,11,5)
  rect(g,c.dark,-4,-11,9,4)
  rect(g,c.base,-4,-11,9,3)
  sheets.set(key,g.canvas)
  return g.canvas
}

export function wagonCloth(g:Brush,seat:WagonBanner,view:number,cut:Cut='ordinary',design?:FlagDesign,flip=false){
  const sheet=fabric(seat,view,cut,design,flip)
  g.drawImage(sheet,-sheet.width/2,-sheet.height*.75)
}

export function wagonClothTexture(seat:WagonBanner,view:number,cut:Cut='ordinary',design?:FlagDesign,flip=false){
  const sheet=fabric(seat,view,cut,design,flip)
  let texture=textures.get(sheet)
  if(!texture){
    texture=Texture.from(sheet)
    texture.source.scaleMode='nearest'
    textures.set(sheet,texture)
  }
  return texture
}
