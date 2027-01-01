import type {Tradition} from '../game/founding'
import {canvas,oval,random,rect,stamp} from './art'
import {arms} from './royalArms'

const views=new Map<Tradition,string>()
const colors={
  graveKnight:['#1c203f','#91fadd','#486680','#493469','#16122d'],
  orcHunter:['#632e52','#ff8950','#a14744','#582f43','#251f39'],
  healer:['#365285','#ffbb9a','#bf647d','#714162','#23254b'],
  wolfRider:['#1b285b','#92f4ed','#347daa','#294274','#141c3e'],
  fireDrake:['#531638','#ffbf4d','#be3731','#701e34','#331731'],
  pike:['#385da1','#f8e2aa','#619f99','#355c77','#1a2849']
}

// A small, cached landscape behind the actual recruit sprite. Standards
// use the same cloth and embroidery as the player’s towns after the oath.
export function councilScene(kind:Tradition){
  const known=views.get(kind)
  if(known)return known
  const g=canvas(208,52),r=random(371),[sky,light,far,near,ink]=colors[kind]
  const [cloth,trim,pattern]=arms[kind]
  const bloom=kind==='healer',pine=kind==='wolfRider',roost=kind==='fireDrake'
  const gradient=g.createLinearGradient(0,0,0,36)
  gradient.addColorStop(0,sky);gradient.addColorStop(1,light)
  g.fillStyle=gradient;g.fillRect(0,0,208,52)
  oval(g,'#ffedb538',144,22,20,20)
  oval(g,'#fff3c0',144,22,13,13)
  for(let i=0;i<49;i++)rect(g,'#fff2ce45',r()*208,r()*31,r()*26+3,1)
  for(let x=0;x<208;x++){
    const y=31+4*Math.sin(x/12)-Math.abs(Math.sin(x/17))*9+r()*2
    rect(g,far,x,y,1,40)
    rect(g,near,x,37+4*Math.cos(x/16)-Math.abs(Math.sin(x/10))*5,1,27)
  }
  // Castellated hall, distant lights and a gate on the ridge.
  for(let x=50;x<117;x+=4)rect(g,near,x,29+(r()*7),4,15)
  for(const x of [66,83,100]){
    const top=(x===83?17:24)-(roost?6:0)
    rect(g,ink,x-6,top,13,26)
    if(kind==='orcHunter'||kind==='pike'){
      rect(g,ink,x-8,top,17,4)
      for(let i=-8;i<9;i+=5)rect(g,ink,x+i,top-3,2,4)
    }else{
      for(let i=0;i<10;i++)rect(g,ink,x-10+i,top-i,21-2*i,1)
    }
    for(const dx of [-3,2])rect(g,light,x+dx,top+4,2,4)
    if(x===83){
      rect(g,ink,x,top-15,1,16);rect(g,trim,x+1,top-15,9,4)
      rect(g,far,x-3,top+12,7,9);oval(g,light,x,top+12,3,3)
    }
  }
  for(let x=0;x<208;x++){
    const y=40+Math.cos(x/21)*3+r()*3
    rect(g,ink,x,y,1,15)
  }
  for(const x of [0,8,18,42,56,112,120,193,202,209]){
    const top=13+r()*17
    rect(g,ink,x-1,top,3,36)
    if(bloom){
      for(let i=0;i<12;i++){
        const px=x+r()*14-7,py=top+r()*9
        oval(g,near,px,py,7,6);oval(g,far,px,py-3,7,5);oval(g,'#ff9ea9',px-1,py-6,6,3)
      }
    }else{
      for(let i=0;i<21;i++){
        const d=(i%7)*.75+i*.16
        rect(g,ink,x-d,top+i-(pine?9:0),d*2+1,2)
      }
    }
  }
  for(let i=0;i<57;i++)rect(g,bloom?'#ffdddb':'#ffdf98',r()*208,4+r()*44,1,1)
  const pole='#1b182a',gold='#ffdd88'
  rect(g,pole,25,1,4,51);rect(g,gold,26,1,1,51)
  rect(g,pole,9,4,36,4);rect(g,gold,10,5,34,1)
  for(let x=-13;x<=13;x++){
    const len=35-Math.abs(x)*.62
    rect(g,pole,27+x,7,1,len+2)
    rect(g,trim,27+x,7,1,len)
    if(Math.abs(x)!==13)rect(g,cloth,27+x,8,1,len-4)
  }
  g.save();g.translate(17,13);g.scale(3,3)
  stamp(g,[...pattern],0,0,{'#':'#fff4c6'})
  g.restore()
  const url=g.canvas.toDataURL()
  views.set(kind,url)
  return url
}
