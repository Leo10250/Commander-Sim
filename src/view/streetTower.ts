import { plot } from '../game/streetMap'
import type { Street } from '../game/street'
import { oval, rect, type Brush } from './art'
import { ink, line } from './streetLand'
import { streetPerson } from './streetPeople'

const {sin,round,floor}=Math
const gold='#ffbe40', cream='#fff2b4', shadow='#563444', beam='#995033', honey='#ec9b4e'

export function emblem(g:Brush,x:number,y:number,w:number,h:number,t:number){
  for(let i=0;i<w;i++){
    const a=x+i,b=y+round(sin(i*.3-t*5)),v=h-round(4*(1-Math.abs(i/w*2-1)))
    rect(g,ink,a,b,1,v)
    if(i>0&&i<w-1)rect(g,gold,a,b+1,1,v-2)
    if(i>1&&i<w-2)rect(g,i<w/3?'#2167d2':'#183e9c',a,b+2,1,v-5)
  }
  const u=x+floor(w/2),v=y+floor(h*.38)+round(sin(w*.15-t*5))
  rect(g,gold,u-4,v,9,1)
  rect(g,gold,u,v-5,1,11)
  rect(g,gold,u-1,v-2,3,5)
  rect(g,cream,u,v-1,1,3)
}
export function post(g:Brush,x:number,y:number,t:number,banner=false){
  const h=banner?61:31
  rect(g,ink,x-2,y-h,5,h)
  rect(g,'#78403a',x-1,y-h,3,h)
  rect(g,honey,x-1,y-h,1,h)
  rect(g,ink,x-4,y-6,9,7)
  rect(g,'#7a6e76',x-3,y-5,7,4)
  rect(g,'#e1c69e',x-3,y-5,4,2)
  if(banner){
    rect(g,ink,x-14,y-h,29,4)
    rect(g,gold,x-12,y-h+1,25,1)
    emblem(g,x-10,y-h+3,21,33,t)
    for(let i=0;i<2;i++){
      rect(g,ink,x-11-i*3,y-8+4*i,23+i*6,6)
      rect(g,'#a69996',x-10-i*3,y-7+4*i,21+i*6,4)
      rect(g,'#eee3cc',x-10-i*3,y-7+4*i,16+i*6,2)
    }
  }else{
    oval(g,ink,x,y-h+7,6,8)
    rect(g,ink,x-5,y-h+2,11,11)
    rect(g,'#ed9330',x-4,y-h+3,9,9)
    rect(g,cream,x-3,y-h+4,7,6)
    rect(g,'#8f4234',x,y-h+3,1,9)
    rect(g,'#95603d',x-5,y-h+1,11,2)
    oval(g,'#ffb9281c',x,y-h+6,12,11)
  }
  oval(g,ink,x,y-h-2,3,3)
  oval(g,gold,x,y-h-3,2,2)
  rect(g,cream,x-1,y-h-4,2,2)
}
function timber(g:Brush,x:number,b:number,h:number){
  rect(g,ink,x-3,b-h,7,h)
  rect(g,beam,x-2,b-h+1,5,h-2)
  rect(g,honey,x-2,b-h+1,2,h-2)
  rect(g,'#ffd985',x-2,b-h+1,5,2)
  rect(g,shadow,x-2,b-h+6,5,3)
  rect(g,'#eece98',x-2,b-h+6,4,1)
}
function girder(g:Brush,x:number,y:number,w:number){
  rect(g,ink,x,y,w,6)
  rect(g,'#a95837',x+1,y+1,w-2,4)
  rect(g,'#f8ae5f',x+1,y+1,w-2,1)
  for(let i=4;i<w;i+=12)rect(g,'#402132',x+i,y+3,2,2)
}

function ashlar(g:Brush,half:number,y:number,row:number){
  rect(g,ink,-half,y,2*half+1,7)
  for(let x=-half+1;x<half;){
    const w=Math.min(half-x,x===-half+1&&row%2?5:11)
    const shade=x>half-13||x<-half+6
    rect(g,shade?'#847789':'#baaaaa',x,y+1,w,6)
    rect(g,shade?'#a69aa5':row%3===1?'#d6c6b4':'#e2d4c2',x,y+1,w-1,5)
    rect(g,shade?'#cfc1b6':'#fff1d6',x,y+1,w-1,1)
    if(w>5)rect(g,shade?'#7e7286':'#c4b39f',x+3,y+4,2,1)
    x+=w
  }
}

function roof(g:Brush,k:number,t:number){
  const h=round(29*k)
  for(let i=0;i<h;i++){
    const w=round(34-(i*1.11))
    const y=-78-i
    rect(g,ink,-w-1,y,2*w+3,1)
    rect(g,i%5===0?'#112f60':'#22519a',-w,y,w*2+1,1)
    rect(g,i%5===0?'#194187':i%5===1?'#2d6cc4':'#4295ed',-w+1,y,w*1.35,1)
    if(i%5>0)for(let a=-w+4+(i%5);a<w-1;a+=7)rect(g,'#1d458c',a,y,1,1)
    for(const a of [-1,1]){
      rect(g,'#652c34',a*round(w*.62)-2,y,4,1)
      rect(g,a>0?'#d88426':gold,a*round(w*.62)-1,y,2,1)
    }
  }
  if(k>=1){
    rect(g,ink,-2,-124,4,20)
    rect(g,gold,-1,-123,1,18)
    for(let i=0;i<18;i++){
      const y=-123+round(sin(i*.36-t*5)*1.4)
      rect(g,ink,i+1,y,1,11)
      rect(g,i<9?'#1968dc':'#1939a7',i+1,y+1,1,9)
      rect(g,gold,i+1,y+9,1,1)
    }
    const offset=round(sin(8*.36-t*5)*1.4)
    rect(g,cream,8,-121+offset,1,6)
    rect(g,cream,6,-119+offset,5,1)
    oval(g,'#592734',0,-107,5,3)
    rect(g,gold,-4,-109,9,3)
    rect(g,cream,-3,-109,4,1)
  }
}
export function tower(g:Brush,s:Pick<Street,'time'|'built'|'progress'|'finished'|'lastShot'|'fighting'>){
  g.save()
  g.translate(plot.x,plot.y)
  const p=s.progress
  if(!s.built){
    // Corner pegs and supplies mark the real footprint. The site is walkable.
    for(const x of [-27,27])for(const y of [0,-24]){
      timber(g,x,y,9)
      rect(g,gold,x-2,y-7,5,3)
    }
    for(let i=-24;i<26;i+=6)for(const y of [0,-24])rect(g,'#fff7a6',i,y-2,3,1)
    for(let i=0;i<4;i++)girder(g,12+i%2*2,7-i*4,22)
    g.restore()
    return
  }
  oval(g,'#4c374799',3,-6,35,12)
  oval(g,'#282037aa',1,-5,28,7)
  for(let j=0;j<3;j++)if(p>.05*j)ashlar(g,28-j*2,-6-j*6,j)
  const frame=Math.min(1,(p-.15)/.22)
  if(frame>0){
    const h=round(66*frame)
    rect(g,shadow,-22,-12-h,44,h)
    for(const a of [-20,20])timber(g,a,-9,h)
    girder(g,-26,-12-h,52)
    if(h>18){
      line(g,honey,-17,-17,15,-h-7,3)
      line(g,beam,-15,-h-6,14,-17,3)
    }
  }
  if(p>.34){
    for(let j=0;j<6&&j<(p-.34)*25;j++)ashlar(g,22,-22-j*6,j)
    for(const a of [-15,15])timber(g,a,-7,Math.min(43,round((p-.34)*180)))
    oval(g,ink,0,-24,9,9)
    rect(g,ink,-9,-24,19,19)
    oval(g,'#884531',0,-24,7,7)
    rect(g,'#965032',-7,-24,15,19)
    for(let i=-6;i<7;i+=4)rect(g,'#e5863c',i,-26,1,20)
    for(const y of [-23,-10])rect(g,ink,-7,y,15,2)
    rect(g,cream,3,-18,2,3)
    rect(g,ink,-11,-5,23,6)
    rect(g,'#c7b7b1',-10,-4,21,4)
    rect(g,'#fff2d3',-10,-4,20,1)
    if(p>.53)emblem(g,-8,-53,17,19,s.time)
  }
  if(p>=.59){
    for(const a of [-1,1]){
      line(g,ink,a*17,-38,a*28,-57,5)
      line(g,honey,a*17+1,-38,a*28+1,-56,2)
      timber(g,a*24,-51,36)
    }
    rect(g,'#3d2632',-21,-84,43,27)
    if(s.finished){
      const elapsed=s.time-s.lastShot
      const drawing=elapsed>.34&&elapsed<.79&&s.fighting
      streetPerson(g,'archer',5,-56,'right',0,drawing?(elapsed-.34)*1.16:s.time,drawing?'shoot':'idle')
    }
    girder(g,-31,-57,63)
    for(let i=-30;i<31;i+=10){
      rect(g,ink,i,-62,7,9)
      rect(g,'#d6c2a9',i+1,-61,5,7)
      rect(g,'#fff1cf',i+1,-61,5,2)
    }
    g.translate(0,-8)
    girder(g,-33,-79,67)
    if(p>.78)roof(g,Math.min(1,(p-.78)*5),s.time)
    g.translate(0,8)
  }
  if(p<.94){
    for(const a of [-31,31])timber(g,a,2,Math.min(73,14+round(p*104)))
    for(let j=1;j<=3;j++){
      if(p<.16*j)break
      const y=-21*j
      for(const x of [-31,2]){
        line(g,ink,x,y,x+27,y+20,4)
        line(g,'#ce864d',x+1,y,x+28,y+21,2)
      }
      girder(g,-35,y,71)
    }
  }
  g.restore()
}
