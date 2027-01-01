import { hasHenhouse, rank, type BuildingKind, type Farm, type Upgrade } from '../game/estateRules'
import type { Frame } from '../game/model'
import type { Tradition } from '../game/founding'
import { canvas, rect, oval, stamp, type Brush } from './art'
import { shaft } from './frontierPeople'
import type { BuildingTrim } from './townFlags'

// Keep the local profile, masonry and crest. Only the world layer wears
// the current ruler's colours. Menu samples show the traditional tiles.
type Colors={stone:string;edge:string;wood:string;roof:string;tile:string;light:string;trim:string;sign:string[]}
const ink='#16192c', fire='#ffb843', cream='#fff1bb'
const palettes:Record<Tradition,Colors>={
  graveKnight:{stone:'#c3c2dc',edge:'#75708e',wood:'#4d4565',roof:'#302347',tile:'#67477e',light:'#a28ccf',trim:'#8dffe1',
    sign:['g.g.g','ggggg','.ggg.','g.g.g','.ggg.']},
  pike:{stone:'#e8d7b6',edge:'#a88978',wood:'#84473e',roof:'#13376c',tile:'#296bce',light:'#88daff',trim:'#ffd268',
    sign:['g...g','gg.gg','ggggg','.ggg.','.ggg.']},
  orcHunter:{stone:'#ad9382',edge:'#645465',wood:'#67413c',roof:'#55192e',tile:'#ad3434',light:'#ff8460',trim:'#ffc765',
    sign:['g...g','gg.gg','.ggg.','gg.gg','g...g']},
  healer:{stone:'#fff1c9',edge:'#cc9c69',wood:'#845139',roof:'#125445',tile:'#299666',light:'#97ef85',trim:'#ffb7c4',
    sign:['..g..','ggggg','.ggg.','g.g.g','..g..']},
  wolfRider:{stone:'#c1d9e9',edge:'#677c96',wood:'#584159',roof:'#153a59',tile:'#367e95',light:'#94e0db',trim:'#edffff',
    sign:['g...g','gg.gg','g.g.g','.ggg.','..g..']},
  fireDrake:{stone:'#ae8dac',edge:'#664365',wood:'#51283f',roof:'#502047',tile:'#a63534',light:'#fb683c',trim:'#ffd45d',
    sign:['...g.','.g.gg','gg.gg','gggg.','.ggg.']},
}
export function homeland(f:Frame):Tradition {
  const j=f.basin!.journey!,oath=j.heart?.coronation?.kind
  if(j.founding?.undying)return 'graveKnight'
  if(oath&&Object.hasOwn(palettes,oath))return oath as Tradition
  const c=f.basin!.frontier!.towns[j.seat]?.culture
  return c==='orc'?'orcHunter':c==='orchard'?'healer':c==='raider'?'wolfRider':'pike'
}
const sprites=new Map<string,HTMLCanvasElement>()
const portraits=new Map<string,string>()
export const height=(kind:BuildingKind,level?:Upgrade)=>
  (kind==='tower'?49:kind==='farm'?33:39)+(rank(level)-1)*9

export function buildingSprite(kind:BuildingKind,level:Upgrade|undefined,culture:Tradition,dye?:BuildingTrim){
  const key=kind+'/'+(level??'I')+'/'+culture+(dye?dye.base+dye.dark+dye.light:'')
  const known=sprites.get(key)
  if(known)return known
  const g=canvas(96,84),tier=rank(level)
  const c=dye?{...palettes[culture],roof:dye.dark,tile:dye.base,light:dye.light}:palettes[culture]
  g.translate(48,71)
  const box=(x:number,y:number,w:number,h:number,color:string)=>rect(g,color,x,y,w,h)
  const frame=(x:number,y:number,w:number,h:number,color:string)=>{
    box(x-1,y-1,w+2,h+2,ink)
    box(x,y,w,h,color)
  }
  const line=(x:number,y:number,dx:number,dy:number,color:string)=>shaft(g,x,y,dx,dy,color)
  function wall(x:number,y:number,w:number,h:number) {
    frame(x-w,y-h,w*2+1,h+1,c.edge)
    box(x-w,y-h,w*2-3,h-2,c.stone)
    for(let j=3;j<h-1;j+=4){
      for(let i=-w+((j%8)?2:5);i<w-5;i+=9)
        box(x+i,y-j,3,1,j%8===3?c.edge:'#fff7e166')
    }
    for(const side of [-1,1]){
      const sx=x+side*(w-1)
      box(sx-1,y-h,3,h+1,c.wood)
      if(tier>1)for(let j=0;j<h;j+=5)box(sx-2,y-j-2,5,3,j%2?c.edge:c.stone)
      box(sx-2,y-1,5,2,c.wood)
    }
    frame(x-w-1,y,w*2+3,2,c.edge)
    box(x-w,y,w*2-3,1,c.stone)
  }
  function windowAt(x:number,y:number) {
    frame(x-2,y-6,5,7,c.wood)
    box(x-1,y-6,3,5,fire)
    box(x-1,y-6,2,3,cream)
    box(x-3,y,7,1,c.trim)
  }
  function gate(x:number,y:number) {
    frame(x-5,y-9,11,10,c.wood)
    frame(x-3,y-11,7,3,c.wood)
    box(x-4,y-9,9,9,'#432a3e')
    for(const i of [-3,-1,1,3])box(x+i,y-9,1,9,'#99543d')
    for(const j of [2,7])box(x-4,y-j,9,1,ink)
    box(x+1,y-5,2,2,c.trim)
    box(x-6,y+1,13,2,c.stone)
  }
  function roof(x:number,y:number,w:number,h:number) {
    const steep=culture==='wolfRider', dome=culture==='healer',horns=culture==='orcHunter',wings=culture==='fireDrake'
    const rows=h+(steep?3:0)
    for(let i=0;i<=rows;i++){
      const slope=dome?1-Math.sqrt(1-(i/rows)**2):i/rows
      const half=Math.max(2,w-Math.round((w-(horns?6:3))*slope))
      const yy=y-i
      box(x-half-1,yy-1,2*half+3,2,ink)
      box(x-half,yy,2*half+1,1,i%4===0?c.roof:c.tile)
      box(x+Math.floor(half*.32),yy,Math.ceil(half*.68),1,c.roof)
      if(i%4===3)for(let j=1;j<half*1.3;j+=4)box(x-half+j,yy,3,1,c.light)
      if(steep&&i>rows/2)box(x-half,yy,2*half,1,i%3?c.trim:c.light)
    }
    frame(x-w,y+1,w*2+1,1,c.wood)
    box(x-w+1,y,2*w-1,1,c.trim)
    for(const s of [-1,1]){
      if(horns||wings){
        line(x+s*(w-5),y-1,s*6,-4,wings?fire:cream)
        line(x+s*(w+1),y-5,s*2,wings?-4:-6,wings?c.trim:cream)
      }
      if(dome)for(const [dx,dy] of [[1,0],[-3,1],[-5,-2]]){
        oval(g,c.roof,x+s*(w+dx-1),y+dy,3,2)
        box(x+s*(w+dx-1),y+dy-1,2,2,c.trim)
      }
    }
    frame(x-3,y-rows-1,7,2,c.trim)
    if(wings||steep)line(x,y-rows-1,0,-4,c.trim)
  }
  function crest(x:number,y:number) {
    frame(x-4,y-4,9,9,c.roof)
    box(x-3,y+5,7,1,ink)
    stamp(g,c.sign,x-2,y-2,{g:c.trim})
  }
  function turret(x:number,y:number,h:number,w:number) {
    wall(x,y,w,h)
    windowAt(x,y-4)
    roof(x,y-h,w+3,9)
  }
  function banner(x:number,y:number,dir:number) {
    line(x,y,0,-17,c.wood)
    frame(x-1,y-18,3,3,c.trim)
    for(let i=0;i<9;i++){
      box(x+dir*(i+1),y-14+Math.floor(i/5),1,7-Math.floor(i/3),c.tile)
      box(x+dir*(i+1),y-14+Math.floor(i/5),1,1,c.light)
    }
    box(x+dir*3-1,y-12,3,2,c.trim)
  }
  function battlement(x:number,y:number,w:number) {
    frame(x-w,y,2*w+1,5,c.edge)
    box(x-w,y,2*w,2,c.stone)
    for(let i=-w+2;i<=w-2;i+=7)frame(x+i-2,y-4,4,4,c.stone)
    box(x-w,y+4,2*w+1,1,c.trim)
  }
  function medic(x:number,y:number) {
    oval(g,ink,x,y,7,7)
    oval(g,'#128475',x,y,6,6)
    box(x-4,y-1,9,3,'#fffbea')
    box(x-1,y-4,3,9,'#fffbea')
  }
  oval(g,'#121a3044',2,3,kind==='tower'?15+tier*4:24+tier*4,6)
  if(kind==='tower'){
    const w=9+tier*2,h=26+tier*6
    wall(0,0,w,h)
    if(tier===1){
      line(-9,-1,18,-16,c.wood)
      line(9,-1,-18,-16,c.wood)
    }else{
      for(const s of [-1,1]){
        frame(s*(w+1)-3,-15,7,16,c.edge)
        box(s*(w+1)-2,-15,3,15,c.stone)
        box(s*(w+1)-4,-13,9,2,c.trim)
      }
      gate(0,0)
    }
    frame(-w-3,-h,2*w+7,10,c.wood)
    for(const x of [-w+1,0,w-1])windowAt(x,-h+8)
    battlement(0,-h+10,w+5)
    roof(0,-h-1,w+7,tier===3?12:10)
    crest(0,-h+17)
    if(level==='marksman'){
      // A single brass siege bow with a rail, sight and long steel bolt.
      frame(-6,-h-14,12,6,c.wood)
      line(-13,-h-11,30,-9,c.trim)
      line(-10,-h-10,27,-8,'#ae6845')
      line(7,-h-22,8,3,cream)
      line(15,-h-19,-2,10,cream)
      line(13,-h-18,10,-3,cream)
      frame(21,-h-23,4,3,c.light)
      windowAt(-5,-h+28);windowAt(5,-h+28)
    }else if(level==='volley'){
      for(const s of [-1,1]){
        turret(s*22,0,22,6)
        line(s*18,-28,s*12,-7,c.trim)
        line(s*27,-35,0,8,cream)
      }
      for(const x of [-6,0,6])line(x,-h-10,x,-9,cream)
    }else if(tier===2)banner(-w,-h,1)
  }else if(kind==='farm'){
    const w=14+2*tier
    if(level==='hatchery')turret(21,-3,22,9)
    if(level==='orchard')for(const s of [-1,1]){
      frame(s*29-2,-22,4,21,c.wood)
      for(const [i,j] of [[-5,0],[5,0],[0,-8]]){
        oval(g,ink,s*29+i,-23+j,8,8);oval(g,'#32954f',s*29+i,-24+j,7,7)
        oval(g,'#8ccc52',s*29+i-1,-26+j,6,4);oval(g,'#fb6656',s*29+i,-23+j,2,2)
      }
    }
    wall(-4,-6,w,12+tier*4)
    roof(-4,-18-tier*4,w+4,8+tier*2)
    gate(-6,-6);windowAt(5,-10)
    if(tier>1){
      frame(-24,-29,10,25,c.wood)
      roof(-19,-29,8,8)
      const x=-19,y=-28
      for(const [a,b] of [[1,1],[-1,1],[1,-1],[-1,-1]]){
        line(x,y,a*11,b*11,c.wood)
        for(let i=5;i<12;i++)box(x+a*i-1,y+b*i-1,4,3,cream)
      }
      oval(g,c.trim,x,y,2,2)
    }
    if(level==='hatchery')for(const x of [16,22,28])oval(g,cream,x,-9,2,3)
    frame(-25,-2,32,10,'#74412f')
    for(let i=-23;i<7;i+=6)box(i,-2,3,10,'#b97642')
    for(const y of [0,6])frame(10,y,18,1,'#e4ad62')
    for(const x of [11,19,27])frame(x,-3,2,11,c.wood)
  }else{
    const heal=kind==='infirmary',w=tier===1?18:21,h=17+tier*3
    if(tier>1){
      if(heal)turret(-15,-7,29,7)
      else for(const s of [-1,1])banner(s*15,-26,s)
    }
    wall(0,0,w,h)
    for(const x of [-w+6,w-6])windowAt(x,-6)
    gate(0,0)
    roof(0,-h,w+4,11+tier)
    if(level==='bastion'){
      for(const s of [-1,1]){
        wall(s*25,0,7,30)
        battlement(s*25,-31,9)
        windowAt(s*25,-16)
        crest(s*25,-7)
      }
      battlement(0,-18,18)
    }else if(level==='muster'){
      for(const s of [-1,1]){
        turret(s*26,0,15,7)
        banner(s*27,-21,s)
        line(s*12,-16,s*5,-22,c.trim)
      }
      banner(0,-37,1)
    }else if(level==='hospice'){
      for(const s of [-1,1]){
        turret(s*25,0,18,9);medic(s*25,-19)
      }
      banner(9,-37,1)
    }else if(level==='rescue'){
      turret(18,-6,32,9);medic(18,-38)
      for(const x of [-28,-20,-12]){frame(x,-9,7,10,'#d24a42');box(x,-9,3,10,cream)}
      frame(-27,-1,19,2,c.wood)
    }
    if(heal)medic(0,-h)
    else{
      line(-8,-h+5,16,-13,cream)
      line(8,-h+5,-16,-13,cream)
      crest(0,-h)
    }
  }
  sprites.set(key,g.canvas)
  return g.canvas
}

export function projectArt(kind:BuildingKind,level?:Upgrade,culture:Tradition='pike'){
  const key=kind+'/'+(level??'I')+'/'+culture
  let tag=portraits.get(key)
  if(!tag){
    tag='<img alt="" data-sprite="'+key+'" src="'+buildingSprite(kind,level,culture).toDataURL()+'">'
    portraits.set(key,tag)
  }
  return tag
}

// Only the living layer changes while a crop grows. Keep it out of the
// static building cache so animation never allocates a new texture.
export function garden(g:Brush,p:Farm,tick:number){
  if(p.crop){
    const stage=p.crop.left<=p.crop.total*.2?3:p.crop.left<=p.crop.total/2?2:1
    for(const y of [1,6])for(const x of [-22,-16,-10,-4,2]){
      rect(g,'#81c950',x,y-stage,2,stage)
      if(stage>=2)rect(g,'#b6e675',x-2,y-3,5,2)
      if(stage===3)oval(g,p.crop.plant==='greens'?'#f69732':'#ff5266',x,y-2,2,2)
    }
  }
  if(hasHenhouse(p)){
    for(const x of [9,16,23,30])rect(g,'#99603c',x,-4,2,8)
    rect(g,'#dfa35c',9,-2,23,2)
  }
  if(p.hen||p.coop){
    const x=18+Math.round(4*Math.sin(tick/55)),y=Math.floor(tick/18)%2
    const bird=p.hen?'#fff3ce':'#ffe66b'
    oval(g,ink,x,y,5,4);oval(g,bird,x,y,4,3)
    rect(g,ink,x+1,y-7,5,7);rect(g,bird,x+2,y-6,3,5)
    rect(g,ink,x+4,y-5,1,1);rect(g,fire,x+5,y-4,2,2)
    if(p.hen)rect(g,'#ec4842',x+1,y-8,4,2)
    if(p.eggs||p.coop?.left===0)oval(g,cream,13,4,2,3)
  }
}
