import { echoWidth, reflectedFan, type ForgottenView, type God, type Omen, type Shrine } from '../game/forgotten'
import type { Mob } from '../game/content'
import { clamp, dist2, STEP, TILT, type Frame, type Vec } from '../game/model'
import { attackShape } from '../game/weapons'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { sprite } from './basinArt'
import { drawGod, godSize } from './godFigures'
import { godColor, godName, relicName } from './godNames'
import { bladeLane, swingTell } from './swingTell'
import { dangerRim } from './groundRing'

const {sin,cos,PI,round,abs,min,max}=Math,tau=PI*2
const ink='#160f2a',deep='#30284e',white='#fffdda',gold='#ffce48',red='#ff583a',ice='#70ffde',violet='#ce6eff'
const dark:Record<God,string>={mirror:'#9a317e',architect:'#287668',storm:'#245ece',sorcerer:'#6436b0',overlord:'#a52b43'}
const sat=(t:number)=>clamp(t,0,1)
const sides=[-1,1]

function ray(g:Brush,x:number,y:number,u:number,v:number,c:string,w=1){
  g.beginPath();g.moveTo(round(x),round(y));g.lineTo(round(u),round(v))
  g.strokeStyle=c;g.lineWidth=w;g.stroke()
}
function ring(g:Brush,x:number,y:number,r:number,c:string,w=1,h=r*TILT,a=0,b=tau){
  g.beginPath();g.ellipse(x,y,max(.1,r),max(.1,h),0,a,b)
  g.lineWidth=w;g.strokeStyle=c;g.stroke()
}
function pool(g:Brush,x:number,y:number,r:number,c:string,h=r*TILT){
  g.beginPath();g.ellipse(x,y,max(.1,r),max(.1,h),0,0,tau)
  g.fillStyle=c;g.fill()
}
function glow(g:Brush,x:number,y:number,r:number,c:string){
  const d=g.createRadialGradient(x,y,0,x,y,r)
  d.addColorStop(0,c+'c4');d.addColorStop(.47,c+'54');d.addColorStop(1,c+'00')
  g.fillStyle=d;g.fillRect(x-r,y-r,2*r,2*r)
}
function star(g:Brush,x:number,y:number,r:number,c:string){
  rect(g,c,x-r,y-1,r*2+1,3);rect(g,c,x-1,y-r-1,3,2*r+3)
  rect(g,white,x-r+1,y,2*r-1,1);rect(g,white,x,y-r,1,2*r+1)
}
function jewel(g:Brush,x:number,y:number,r:number,c:string){
  for(let i=-r;i<=r;i++){
    const d=r-abs(i)
    rect(g,ink,x-d-1,y+i,2*d+3,1)
    rect(g,c,x-d,y+i,2*d+1,1)
    rect(g,i<=0?white:ink+'61',x-d,y+i,d+1,1)
  }
}
function halo(g:Brush,x:number,y:number,r:number,a:number,c:string,n=12){
  ring(g,x,y,r,c+'b0',1,r)
  for(let i=0;i<n;i++){
    const d=i*tau/n+a,s=i%3?3:8
    ray(g,x+(r-3)*cos(d),y+(r-3)*sin(d),x+(r+s)*cos(d),y+(r+s)*sin(d),c,2)
  }
}
function sparks(g:Brush,x:number,y:number,r:number,height:number,t:number,n:number,c:string){
  for(let i=0;i<n;i++){
    const a=i*2.4,s=(t+i*.38)%1,h=height*(s-s*s*.38)
    const u=x+r*(1-s*.5)*cos(a+s),v=y-h+r*.26*sin(a)
    if(i%6===0&&s<.6)star(g,u,v,3,c)
    else rect(g,s<.7?c:c+'72',u,v,2,2+s*3)
  }
}
function burst(g:Brush,x:number,y:number,r:number,t:number,c:string,n=19,rocks=false){
  g.save();g.globalAlpha*=sat(1.7-t*1.9)
  for(let i=0;i<n;i++){
    const a=i*2.4,d=(.56+.44*cos(i*7))*r*t
    const u=x+cos(a)*d,v=y+sin(a)*d*TILT-r*.38*sin(t*PI)*(1+.8*sin(i*5))
    if(rocks){
      const w=i%5+3
      rect(g,ink,u-1,v-1,w+2,w+2);rect(g,i%4?deep:c,u,v,w,w);rect(g,c,u,v,w,2)
    }else if(i%3)ray(g,u,v,u+cos(a)*9,v+sin(a)*10,c,i%3)
    else star(g,u,v,2+i%4,c)
  }
  g.restore()
}
function bolt(g:Brush,x:number,y:number,u:number,v:number,a:number,c:string,thick=4){
  const n=clamp(Math.ceil(Math.hypot(u-x,v-y)/11),3,54),phase=Math.floor(a*1.7)
  const strand=new Path2D()
  strand.moveTo(x,y)
  for(let i=1;i<n;i++){
    const t=i/n,off=sin(t*PI)*thick*2
    const p=round(x+(u-x)*t+off*sin(i*34+phase)),q=round(y+(v-y)*t+off*cos(i*5+phase))
    strand.lineTo(p,q)
    if(thick>5&&i%5===3){
      const s=i%2?1:-1
      ray(g,p,q,p+18*s,q+17,c,2)
      ray(g,p+s*18,q+17,p+13*s,q+32,c,2)
    }
  }
  strand.lineTo(u,v)
  for(const w of [thick+7,thick,thick*.38]){
    g.lineWidth=w;g.strokeStyle=w>thick?c+'36':w===thick?c:white;g.stroke(strand)
  }
  star(g,u,v,thick+2,c)
}

// The five relics have the same silhouette on the altar, in flight and
// orbiting their new owner. The smallest stamp is thirteen pixels wide.
const relics:Record<God,string[]>={
  mirror:[
    '....#####....','...#gwwwg#...','..#cd#g#dc#..','..#wc#g#cc#..','.#wcd#d#dcc#.',
    '.#wcd#d#dcc#.','.#ccd#d#dcc#.','#wccd#d#dddc#','#wcd##d##ddc#','#cd#..#..#dc#','###.......###'],
  architect:[
    '...##...##...','..#cc#.#cc#..','.#wwcc#ccdc#.','#wwcccgccddc#','#wcccgwgcddc#',
    '.#ccggwggdd#.','..#cdgggdd#..','...#cdgdd#...','....#cdd#....','.....#c#.....','......#......'],
  storm:[
    '......#......','.....#w#.....','..###wc####..','.#gg#cc#ggg#.','#gw#ccccc##g#','#g####wc###g#',
    '.#ggg#wc#gg#.','..###wc####..','....#wc#.....','....#c#......','....##.......'],
  sorcerer:[
    '#...........#','#c#..###..#c#','#wc##cgc##cc#','.#wcccgcccc#.','.#wcccdcccc#.','.#d##ccc##d#.',
    '.#cdg#c#gdc#.','..#cdcccdd#..','...#cdgdd#...','....#cdd#....','.....###.....'],
  overlord:[
    '......g......','..g..gwg..g..','..#ggcccgg#..','..gc##g##cg..','.#c#..g..#c#.',
    'gwcg.gwg.gccg','.#c#..g..#c#.','..gc##g##cg..','..#ggcccgg#..','..g..gcg..g..','......g......']
}
function relic(g:Brush,k:God,x:number,y:number,size=1){
  g.save();g.translate(round(x),round(y));g.scale(size,size)
  stamp(g,relics[k],-6,-5,{'#':ink,c:godColor[k],g:gold,d:dark[k],w:white})
  g.restore()
}
function plinth(g:Brush,s:Shrine,t:number,worn:number){
  const x=s.x,y=s.y*TILT,k=s.kind,c=godColor[k],sleep=s.woke===undefined&&s.earned===undefined
  const r=k==='overlord'?104:72
  g.save()
  if(!sleep)g.globalAlpha*=.52
  pool(g,x,y+4,r,ink+'64',r*.56)
  for(let i=0;i<20;i++){
    const d=i*PI/10,u=x+cos(d)*(r-9),v=y+sin(d)*r*.49
    if(!sleep&&i%4===1)continue
    g.save();g.translate(round(u),round(v));g.scale(1,.55);g.rotate(d)
    rect(g,ink,-10,-r*.144+5,20,r*.31)
    rect(g,deep,-9,-r*.144+3,18,r*.31)
    rect(g,i%3?'#757592':'#8f899d',-9,-r*.144,18,r*.31)
    rect(g,'#c8bfd0',-8,-r*.144,15,2)
    rect(g,deep,-3,-4,7,8)
    if(sleep||s.earned!==undefined)rect(g,c,-2,-3,3,6)
    g.restore()
  }
  pool(g,x,y,r-18,ink+'db',r*.39)
  ring(g,x,y,r-22,(sleep?c:dark[k])+'a7',2,r*.36)
  ring(g,x,y,r-27,(sleep?c:dark[k])+'75',1,r*.31)
  if(!sleep){
    if(s.earned!==undefined)relic(g,k,x,y,1.5)
    g.restore()
    return
  }
  for(const i of sides){
    const u=x+i*(r-5),v=y-5
    rect(g,ink,u-8,v-33,17,38)
    rect(g,'#555377',u-6,v-31,13,34)
    rect(g,'#9b9aaa',u-6,v-31,4,34)
    rect(g,ink,u-10,v-36,21,6);rect(g,'#a6a3b3',u-9,v-35,19,2)
    glow(g,u,v-46,19,c)
    jewel(g,u,v-46+3*sin(t+i),5,c)
  }
  if(k==='overlord')for(let i=0;i<4;i++){
    const a=PI*(i+1)/5
    jewel(g,x+cos(a)*r*.74,y+sin(a)*r*.46,6,i<worn?gold:deep)
  }
  sparks(g,x,y,r,148,t*.12,13,c)
  g.restore()
}
function loot(g:Brush,k:God,p:Vec,t:number){
  const x=p.x,y=p.y*TILT,c=godColor[k],v=y-34+sin(t)*4
  pool(g,x,y,23,ink+'83',9)
  ring(g,x,y,27+sin(t)*3,gold,2,11)
  const glowRay=g.createLinearGradient(x,y,x,y-140)
  glowRay.addColorStop(0,c+'9f');glowRay.addColorStop(1,c+'00')
  g.fillStyle=glowRay;g.fillRect(x-9,y-139,18,139)
  sparks(g,x,y,27,174,t*.23,18,c)
  glow(g,x,v,43,c)
  halo(g,x,v,21,t*.26,white)
  relic(g,k,x,v,2)
}

function masonry(g:Brush,x:number,y:number,tower:boolean,phase:number,hp=1){
  const c=tower?ice:godColor.architect,n=tower?5:3
  const h=n*10
  pool(g,x,y,19,ink+'73',8)
  rect(g,ink,x-13,y-h-6,27,h+9)
  for(let i=0;i<n;i++){
    const v=y-i*10-9,d=i%2?4:-6
    rect(g,tower?'#417098':'#706481',x-11,v,23,9)
    rect(g,'#ddd0af',x-11,v,23,2)
    rect(g,'#aea49a',x-11,v+2,3,6)
    rect(g,deep,x+8,v+2,4,7)
    rect(g,ink,x+d,v,2,9)
  }
  rect(g,ink,x-17,y-h-6,35,8);rect(g,tower?'#a6e8ef':'#dfcf9e',x-16,y-h-5,33,3)
  if(tower){
    for(const d of sides){
      rect(g,ink,x+d*13-4,y-h-15,9,11)
      rect(g,'#4880ad',x+d*13-3,y-h-14,7,10)
      rect(g,gold,x+d*13-3,y-h-13,7,2)
      rect(g,'#3487ff',x+d*12-2,y-h+3,5,17)
    }
    const a=sin(phase)*3
    glow(g,x,y-h-18,18,c)
    jewel(g,x,y-h-17+a,7,c)
    ring(g,x,y-h-18+a,13,white,1,4)
  }else{
    jewel(g,x,y-h/2-1,5,c)
    if(hp<.85)ray(g,x-11,y-h-3,x+4,y-2,ink,2)
    rect(g,ink,x-13,y-h-14,27,6)
    rect(g,red,x-11,y-h-12,23*hp,2)
  }
}
function rod(g:Brush,p:Vec,inside:boolean,t:number){
  const x=p.x,y=p.y*TILT,c=inside?ice:gold
  pool(g,x,y,55,c+(inside?'41':'19'))
  ring(g,x,y,55,ink+'a1',4)
  ring(g,x,y,55,c,2)
  for(let i=0;i<6;i++){
    const d=i*PI/3+t*.26
    ring(g,x,y,49,c,2,49*TILT,d,d+.43)
  }
  pool(g,x,y,16,ink,6)
  oval(g,'#ad6728',x,y-3,14,5);oval(g,gold,x,y-5,13,4)
  rect(g,ink,x-5,y-34,11,32)
  rect(g,'#9d502e',x-3,y-33,7,29);rect(g,gold,x-3,y-33,4,29)
  for(let i=0;i<3;i++){
    rect(g,ink,x-7,y-i*8-15,15,6)
    rect(g,c,x-6,y-i*8-14,13,3)
  }
  glow(g,x,y-42,26,c)
  jewel(g,x,y-42,8,gold)
  star(g,x,y-46,3,white)
  if(inside){
    ring(g,x,y-23,34,ice+'99',2,12)
    sparks(g,x,y,38,140,t*.31,14,ice)
  }
}
const sigils={
  thunder:['....kkkkkk','...kwwwwck','..kwwccck.','..kwccck..','.kwcckkkk.',
    'kwwwwwwck.','kkkkwcsk..','..kwcsk...','..kwsk....','.kwsk.....','.kkk......'],
  crack:['..kkk..kkk..','.kwck..kcwk.','kwcckkkkccwk','kcskkcckksck',
    'kskwskkswksk','.kkskkkkskk.','..kskccksk..','...kswwsk...','....kssk....','.....kk.....'],
  meteor:['..........kk','.......kkkwk','.....kkcrck.','...kkcrrwck.','..kwwwcrsk..',
    '.kwcccrrsk..','kwcsrcrsk...','kcsrrcsk....','kcsccssk....','.kssssk.....','..kkkk......'],
  rise:['kkk.kkk.kkk','kwkkkwkkkwk','kwwwwwwwwwk','kssccsccssk','.kcsssscck.',
    '.ksskccssk.','.kccksskck.','..kkkkkkk..'],
}
// Keep the centre open for the fighter. The architect's seven teeth
// stand where it plans to raise pillars, leaving the exit visible.
function omenGround(g:Brush,q:Omen,t:number,quiet:boolean){
  const x=q.to.x,y=q.to.y*TILT,r=q.radius
  const k=q.kind
  if(k!=='thunder'&&k!=='rise'&&k!=='crack'&&k!=='meteor')return
  const glyph=sigils[k],p=quiet ? .5 : t
  const palette={k:ink,w:white,c:k==='rise'?'#dec08e':godColor[q.god],s:deep,r:red}
  g.save()
  g.translate(x,y)
  g.scale(1,TILT)
  dangerRim(g,r,1,t,q.wind*(1-t)*STEP)
  g.restore()
  function icon(dx:number,dy:number){
    g.save()
    g.translate(round(x+dx),round(y+dy))
    const size=clamp(round(r/41),1.5,2)
    g.scale(size,size)
    stamp(g,glyph,-Math.floor(glyph[0].length/2),-Math.floor(glyph.length/2),palette)
    g.restore()
  }
  if(k==='rise'){
    const dir=Math.atan2(q.to.y-q.y,q.to.x-q.x)+PI
    for(let i=-3;i<=3;i++){
      const d=dir+i*.63,dx=cos(d)*r,dy=sin(d)*r*TILT
      rect(g,ink,x+dx-6,y+dy-14*p,12,14*p)
      rect(g,palette.c,x+dx-4,y+dy-14*p,8,14*p)
      icon(dx,dy-14*p)
    }
  }else for(const side of sides)icon(side*r*.9,k==='crack'?0:round((p-.5)*r*.31))
}
function scar(g:Brush,x:number,y:number,r:number,t:number){
  pool(g,x,y,r,'#40162e1c')
  for(let i=0;i<11;i++){
    const d=i*2.4,u=x+cos(d)*r*.45,v=y+sin(d)*r*.36
    const end=x+cos(d-.29)*r,bottom=y+sin(d-.29)*r*TILT
    ray(g,x,y,u,v,ink,4);ray(g,u,v,end,bottom,ink,4)
    const c=i%3===0?gold:'#ff682a'
    ray(g,x,y,u,v,c,2);ray(g,u,v,end,bottom,c,1)
  }
  ring(g,x,y,r,'#ff7a38c1',1.5)
  sparks(g,x,y,r,56,t*.24,12,gold)
}

// Two damaging bands with a safe gold road between them. Mask the
// middle out entirely before colouring it so the red never bleeds in.
let eclipseMap:HTMLCanvasElement|undefined
function eclipseFloor(){
  if(eclipseMap)return eclipseMap
  const g=canvas(205,205)
  g.translate(102,102)
  const disk=(r:number,c:string)=>oval(g,c,0,0,r/3,r/3)
  disk(301,ink)
  disk(298,red)
  disk(293,ink)
  g.globalCompositeOperation='destination-out'
  disk(290,ink)
  g.globalCompositeOperation='source-over'
  disk(290,'#ad102b16')
  disk(198,ink)
  disk(195,gold)
  disk(192,white)
  g.globalCompositeOperation='destination-out'
  disk(189,ink)
  g.globalCompositeOperation='source-over'
  disk(189,'#ffdb6310')
  disk(117,white)
  disk(114,gold)
  disk(111,ink)
  g.globalCompositeOperation='destination-out'
  disk(108,ink)
  g.globalCompositeOperation='source-over'
  disk(108,'#ad102b16')
  return eclipseMap=g.canvas
}
const towardLight=['kck......','kwckk....','kwwwckk..','.kkgwwckk','...kkgwwk','.kkgwwckk','kwwwckk..','kwckk....','kck......']
function eclipse(g:Brush,q:Omen,t:number,a:number,live:boolean){
  const x=q.x,y=q.y*TILT,r=q.radius
  if(live){
    for(const d of [113*t,r-(r-195)*t])ring(g,x,y,d,white,8)
    burst(g,x,y,r,t,gold,56)
    return
  }
  g.save();g.translate(x,y);g.scale(1,TILT)
  g.drawImage(eclipseFloor(),-307.5,-307.5,615,615)
  const hue=q.wind*(1-t)*STEP<.3?white:gold
  for(let i=0;i<48;i++){
    const d=i*tau/48
    const lit=i%12<t*12
    for(const dist of [103,205,287]){
      const u=cos(d)*dist,v=sin(d)*dist
      rect(g,ink,u-4,v-4,9,9)
      rect(g,lit?hue:red,u-2,v-2,5,5)
    }
    if(i%6)continue
    jewel(g,cos(d)*154,sin(d)*154,6,gold)
    for(const side of sides){
      g.save();g.rotate(d);g.translate(side<0?221:87,0);g.scale(side*2,2)
      stamp(g,towardLight,-5,-4,{k:ink,w:white,c:gold,g:red})
      g.restore()
    }
  }
  g.restore()
  for(let i=0;i<24;i++){
    const d=i*2.4,radius=i%2?63:255,h=16+(i%4)*13
    const u=x+cos(d)*radius,v=y+sin(d)*radius*TILT
    ray(g,u,v,u,v-(h+10*sin(a+i))*t,'#ff446793',2)
    rect(g,i%3?red:gold,u-2,v-h*t,4,4)
  }
}

function glassSword(g:Brush,x:number,y:number,a:number,c:string){
  g.save();g.translate(x,y);g.rotate(a)
  stamp(g,[
    '...........###......',
    '...........#g##.....',
    '..###############...',
    '.#cc#ggggggghhhh##..',
    '#wwwwwwwwwwwwwccgg##',
    '.#cc#ggggggghhhh##..',
    '..###############...',
    '...........#g##.....',
    '...........###......'
  ],-8,-4,{'#':ink,g:c,c:white,w:'#fff',h:gold})
  g.restore()
}
function mirrorStrike(g:Brush,q:Omen,t:number,live:boolean,phase:number,quiet:boolean,tilt:number){
  const shape=attackShape({weapon:q.weapon,back:0},q.move??'light',q.style)
  const x=q.x,y=q.y*tilt,d=q.dir??0,c=q.ally?ice:godColor.mirror
  const color=q.ally?ice:red
  const left=q.wind*(1-t)*STEP
  g.save()
  g.translate(x,y);g.scale(1,tilt);g.rotate(d)
  if(!live&&!q.ally){
    swingTell(g,shape,q.move??'light',t,left,quiet,q.weapon,true)
  }else if(shape.lane){
    const l=shape.lane
    rect(g,color+'12',0,-l,shape.reach,l*2)
    for(const s of sides)ray(g,0,l*s,shape.reach,l*s,color,2)
    if(live){
      const p=(1-(1-t)**4)*shape.reach
      ray(g,max(0,p-103),0,p,0,c,8);ray(g,max(0,p-78),0,p,0,white,3)
      jewel(g,p,0,6,c)
    }else ray(g,0,0,shape.reach*t,0,c,2)
  }else{
    const cone=(r:number,half:number)=>{
      g.beginPath();g.moveTo(0,0);g.arc(0,0,r,-half,half);g.closePath()
      g.fillStyle=color+'12';g.fill()
      g.lineWidth=1.5;g.strokeStyle=color;g.stroke()
      if(live){
        ring(g,0,0,r*.91,c,11,r*.91,-half,half)
        ring(g,0,0,r*.95,white,3,r*.95,-half,half)
        const a=-half+2*half*t
        ray(g,0,0,cos(a)*r,sin(a)*r,c,4)
      }else ring(g,0,0,t*r,white+'c3',2,t*r,-half,half)
    }
    cone(shape.reach,shape.arc*.5)
  }
  g.restore()
  // Keep the danger marks, sword tips and parry flash tied to the same
  // locked lanes, including a bow firing under the Crown.
  for(const end of reflectedFan(q)){
    const dx=end.x-x,dy=end.y-q.y,l=Math.hypot(dx,dy),w=echoWidth(q)
    g.save()
    g.translate(x,y);g.scale(1,tilt);g.rotate(Math.atan2(dy,dx))
    if(!live&&!q.ally){
      bladeLane(g,l,w,t,left)
    }else if(!live){
      rect(g,color+'1c',0,-w,l,w*2)
      ray(g,0,0,l,0,color,1.6)
      ray(g,0,0,l*t,0,white,2)
      glassSword(g,38+t*11,0,PI,c)
    }else{
      const p=l*(1-(1-t)**5)
      ray(g,p*t*t,0,p,0,c+'87',16)
      ray(g,p*t*t,0,p,0,white,3)
      glassSword(g,p,0,PI,c)
    }
    g.restore()
  }
  g.save()
  const shift=q.ally?18:0
  g.translate(round(x+sin(d)*shift),round(y-cos(d)*shift*tilt))
  g.scale(cos(d)<0?-1:1,1)
  g.globalAlpha*=.72
  glow(g,0,-17,25,c)
  sprite(g,q.weapon??'sword',0,live?'cut':'lift',true,false,0,undefined,q.worn)
  for(let i=0;i<3;i++)rect(g,c+'ca',-11,-26+i*8+3*sin(phase+i),22,2)
  g.restore()
}

function meteor(g:Brush,x:number,y:number,t:number,c:string,ally:boolean){
  const p=x+166*(1-t),b=y-328*(1-t),flame=ally?ice:'#ff602f'
  // The horn can mark ten targets at once. Small landing runes leave the
  // ground readable. Only hostile comets paint a full danger circle.
  if(ally){
    for(let i=0;i<4;i++){
      const d=PI*.5*i+t
      ring(g,x,y,29,ice,2,21,d,d+.81)
    }
    star(g,x,y,4,gold)
  }
  pool(g,x,y,16,ink+'61',6)
  ray(g,p,b,p+47,b-94,flame+'83',10)
  ray(g,p,b,p+62,b-124,white,2)
  for(let i=0;i<14;i++){
    const d=i/14,w=round((1-d)*6)+1
    const u=p+i*4+sin(i*6.9+t*13)*11,v=b-i*8
    rect(g,i%3?flame+'bf':c,u-w*.5,v,w,w+3)
  }
  glow(g,p,b,38,flame)
  if(ally){
    g.save();g.translate(round(p),round(b));g.rotate(.47)
    for(const s of sides){
      ray(g,0,-27,s*8,0,ink,3);ray(g,0,20,s*8,0,ink,3)
      ray(g,0,-24,s*7,0,gold,3);ray(g,0,17,s*7,0,gold,3)
    }
    jewel(g,0,0,10,ice)
    star(g,0,0,13,white)
    g.restore()
    return
  }
  oval(g,ink,p,b,15,15);oval(g,c,p,b,13,13);oval(g,ally?'#204b81':'#762337',p,b+2,10,10)
  for(let i=0;i<6;i++){
    const d=i*2.4
    ray(g,p,b,p+cos(d)*11,b+sin(d)*11,c,2)
    rect(g,c,p+cos(d)*19,b+sin(d)*19,3,3)
  }
  star(g,p-5,b+4,5,white)
}

// Slice one frozen defeat pose into rows. Mirror glass scatters sideways,
// stone sinks, lightning discharges upwards and the sun folds into a point.
const fallen=new Map<God,HTMLCanvasElement>()
function defeat(g:Brush,k:God,x:number,y:number,t:number,a:number,quiet:boolean){
  const {w,h}=godSize[k],c=godColor[k]
  if(!fallen.has(k)){
    const b=canvas(w+60,h+60)
    b.translate(b.canvas.width/2,b.canvas.height-22)
    drawGod(b,k,0,{stagger:true})
    fallen.set(k,b.canvas)
  }
  const body=fallen.get(k)!,r=body.width/2,d=body.height
  const scale=k==='overlord'?1-t*t:1
  g.save()
  g.translate(round(x),round(y));g.scale(scale,scale);g.globalAlpha*=sat((1-t)*1.45)
  for(let i=0;i<d;i+=8){
    const f=quiet?0:t*t,u=sin(i*1.6)*f
    const offset=k==='mirror'?129*u:k==='sorcerer'?sin(.06*i+a)*t*64:u*13
    const v=k==='architect'?max(i-d+22,(i-d+22)*(1-f)):
      i-d+22-(k==='storm'?190:k==='sorcerer'?91:0)*f
    g.drawImage(body,0,i,r*2,8,round(offset-r),round(v),r*2,8)
  }
  g.restore()
  glow(g,x,y-h*.44,(1-t)*r+3,c)
  if(k==='storm')bolt(g,x,y-h*.48,x+cos(a)*37,y-330,a,c,7)
  if(k==='overlord'){
    halo(g,x,y-h*.4,15+102*(1-t),a,gold,32)
    pool(g,x,y-h*.4,45*(1-t),ink,45*(1-t))
  }
  burst(g,x,y-h*.4,w,t,c,42,k==='architect')
  ring(g,x,y,w*(.21+t),c,max(1,5*(1-t)))
}
function ascend(g:Brush,q:Omen,f:Frame,t:number,a:number){
  const h=f.heroes[0],x=h.x,y=h.y*TILT,c=godColor[q.god]
  const u=x+(q.x-x)*(1-t),v=y+(q.y-h.y)*(1-t)*TILT-31-49*sin(PI*t)
  glow(g,u,v,44,c)
  for(let i=0;i<3;i++){
    const d=a*.44+i*tau/3
    const p=x+cos(d)*49*(1-t),b=y-49*sin(PI*t)+sin(d)*21
    star(g,p,b,4,c)
    ray(g,p,b,u,v,c+'73',1)
  }
  ring(g,x,y,37+t*84,c,2)
  sparks(g,x,y,59,190,t,18,c)
  halo(g,u,v,25,a*.21,gold)
  relic(g,q.god,u,v,2+t)
}
function guide(g:Brush,h:Vec,to:Vec,k:God,a:number){
  const d=Math.atan2(to.y-h.y,to.x-h.x),r=79+sin(a)*5
  const c=godColor[k]
  for(let i=1;i<4;i++){
    const p=i*r/4
    jewel(g,h.x+cos(d)*p,(h.y+sin(d)*p)*TILT,2+i,c)
  }
  const x=h.x+cos(d)*r,y=(h.y+sin(d)*r)*TILT
  glow(g,x,y,23,c)
  pool(g,x,y,13,ink,13)
  ring(g,x,y,13,c,2,13)
  relic(g,k,x,y,1.5)
  for(const s of sides){
    const u=x+cos(d+s*.45)*15,v=y+sin(d+s*.45)*15
    ray(g,u,v,x+cos(d)*23,y+sin(d)*23,ink,6)
    ray(g,u,v,x+cos(d)*23,y+sin(d)*23,c,3)
  }
}

function omen(g:Brush,q:Omen,f:Frame,phase:number,quiet:boolean,towers:ForgottenView['towers'],tilt:number){
  const elapsed=f.tick-q.at,age=elapsed-q.wind
  if(elapsed<0||age>q.live)return
  const live=age>=0,t=live?sat(age/max(1,q.live)):sat(elapsed/q.wind)
  const x=q.x,y=q.y*tilt,u=q.to.x,v=q.to.y*tilt,r=q.radius
  const k=q.god,c=godColor[k],a=phase+q.at%19
  g.save()
  if(live)g.globalAlpha*=min(1,(1-t)*4)
  switch(q.kind){
    case 'guide': guide(g,f.heroes[0],q.to,k,a);break
    case 'echo':
      mirrorStrike(g,q,t,live,a,quiet,tilt)
      break
    case 'eclipse':
      eclipse(g,q,t,a,live)
      break
    case 'veil':
      for(const p of [q,q.to]){
        const w=max(1,13*sin(PI*t))
        pool(g,p.x,p.y*tilt-40,w,'#28154a99',49)
        ring(g,p.x,p.y*tilt-40,w,violet,2,49)
        sparks(g,p.x,p.y*tilt,18,146,t,16,c)
      }
      for(let i=0;i<9;i++){
        const d=(i/9+t)%1
        star(g,x+(u-x)*d,y+(v-y)*d-32-29*sin(PI*d),3,violet)
      }
      break
    case 'decoy':{
      const h=f.heroes[0]
      ring(g,x,y,22,ice,2,8)
      glow(g,x,y-14,27,c)
      g.translate(round(x),round(y))
      g.scale(cos(q.dir??h.dir)<0?-1:1,1)
      g.globalAlpha*=.83
      sprite(g,q.weapon??h.weapon??'sword',0,'guard',true,false,0,f.basin?.teams[0],f.basin?.journey?.hoard.worn)
      for(let i=0;i<5;i++)rect(g,ice+'99',-12,-3-i*5,24,1)
      jewel(g,0,-38+sin(a)*2,4,c)
      break
    }
    case 'bind':
      bolt(g,x,y-62,u,v-20,a,violet,3)
      ring(g,u,v,34*(1-t),violet,2)
      break
    case 'release':
      ring(g,u,v,22+36*t,ice,2)
      burst(g,u,v-12,47,t,ice,12)
      break
    case 'bolt':{
      const tower=k==='architect'&&towers.some(p=>dist2(p,q)<4)
      const height=tower?68:k==='mirror'?29:19
      g.globalAlpha*=1-t*.9
      bolt(g,x,y-height,u,v-13,a,q.ally?ice:c,k==='storm'?6:3)
      break
    }
    case 'rise':
    case 'crack':
    case 'meteor':
    case 'thunder':
      if(!live){
        if(!q.ally)omenGround(g,q,t,quiet)
        if(q.kind==='meteor')meteor(g,u,v,quiet ? .68 : t,q.ally?white:gold,q.ally)
        if(q.kind==='thunder'){
          const h=quiet?120:190-110*t
          glow(g,u,v-h,31+t*17,c)
          halo(g,u,v-h,15+9*t,a,c)
          ray(g,u,v,u,v-h,c+'96',2)
          for(const i of sides)bolt(g,u+i*57,v-h-29,u,v-h,a+i,c,3)
        }else if(q.kind==='crack')ray(g,x,y-61,u,v,red+'ad',3)
        break
      }
      if(q.kind==='thunder'){
        bolt(g,u+23,v-465,u,v,a,c,11)
        glow(g,u,v,65*(1-t)+9,c)
      }
      ring(g,u,v,r*(.4+.6*t),q.ally?ice+'bf':c,(q.ally?2:5)*(1-t)+1,r*(.4+.6*t)*tilt)
      if(q.ally&&q.kind==='meteor')star(g,u,v,5+round(21*(1-t)),gold)
      burst(g,u,v,r*1.28,t,q.ally?ice:c,22,q.kind==='rise'||q.kind==='meteor')
      break
    case 'rebuild':
      if(!live){
        ray(g,x,y-21,u,v-51,ink+'7a',7)
        ray(g,x,y-21,u,v-51,c,1.5)
        for(let i=0;i<6;i++){
          const s=(t*2+i/6)%1
          const p=x+(u-x)*s,b=y-21+(v-y-30)*s-34*sin(s*PI)
          if(q.source==='wall'||q.source==='ruin'){
            g.save();g.translate(p,b);g.rotate(s*PI)
            rect(g,ink,-7,-5,14,10);rect(g,'#c0845b',-6,-4,12,8)
            rect(g,gold,-6,-4,12,2);rect(g,c,-6,-4,2,7)
            g.restore()
          }else jewel(g,p,b,5,c)
        }
        halo(g,x,y-21,27,a*.25,gold)
      }else burst(g,u,v-51,52,t,c)
      break
    case 'wake':{
      const h=godSize[k].h
      glow(g,x,y-h*.5,h*(.32+.4*t),c)
      burst(g,x,y-19,r,t,c,22,true)
      ring(g,x,y,r*(.45+.55*t),c,3)
      break
    }
    case 'ascend':ascend(g,q,f,t,a);break
    case 'fall':defeat(g,k,x,y,t,a,quiet);break
    case 'shatter':
      burst(g,x,y-21,r,t,c,15,k==='architect')
      ring(g,x,y,r*t,white,2)
      break
  }
  g.restore()
}

function threads(g:Brush,f:Frame,v:ForgottenView,a:number){
  for(const prisoner of v.puppets){
    const unit=f.armies[0][prisoner.slot]
    if(!unit?.hp||visibility(f,0,unit)!==2)continue
    const x=unit.x,y=unit.y*TILT,h=y-50+3*sin(a+unit.x)
    ring(g,x,y,19,violet,2,8)
    for(const s of sides){
      ray(g,x+s*10,h,x+s*7,y-14,ink+'9a',3)
      ray(g,x+s*10,h,x+s*7,y-14,violet,1)
    }
    ray(g,x-11,h-2,x+11,h+1,ink,5);ray(g,x-11,h-2,x+11,h+1,violet,2)
    jewel(g,x,h-1,4,red)
  }
}
function gifts(g:Brush,f:Frame,worn:God[],a:number,tilt=TILT){
  const h=f.heroes[0],j=f.basin!.journey!
  if(!h.hp||h.back||j.walking?.aboard||j.dragon.mounted||j.harvest?.flight!==undefined)return
  const x=h.x,y=h.y*tilt
  for(let i=0;i<worn.length;i++){
    const k=worn[i],b=a*.35+i*tau/worn.length
    // Keep the centre of the player sprite clear, even with every relic.
    const u=x+cos(b)*31,p=y+sin(b)*18-6
    glow(g,u,p,11,godColor[k])
    relic(g,k,u,p)
  }
}
type Figure={x:number;y:number;shrine:Shrine;body?:Mob;copy?:boolean}
// A close-up sword fight puts the player behind a much larger silhouette.
// Fade just the pixels touching the player, preserving the rest of the giant.
let windowLayer:Brush|undefined
function foreground(g:Brush,hero:Vec,p:Vec,w:number,h:number,draw:(layer:Brush)=>void,tilt=TILT){
  const dx=hero.x-p.x,dy=(hero.y-p.y)*tilt
  if(abs(dx)>w/2+27||dy>51||dy< -h-12){draw(g);return}
  const b=windowLayer??=canvas(252,260)
  const x=round(p.x)-126,y=round(p.y*tilt)-198
  b.clearRect(0,0,252,260)
  b.save();b.translate(-x,-y)
  draw(b)
  const u=hero.x,v=hero.y*tilt-17
  const mask=b.createRadialGradient(u,v,14,u,v,42)
  mask.addColorStop(0,'#000e');mask.addColorStop(1,'#0000')
  b.globalCompositeOperation='destination-out'
  b.fillStyle=mask;b.fillRect(u-42,v-42,84,84)
  b.restore()
  g.drawImage(b.canvas,x,y)
}
function face(g:Brush,f:Frame,q:Figure,v:ForgottenView,tick:number,a:number,quiet:boolean){
  const {x,y,shrine:s,body:m,copy}=q
  const k=s.kind,c=godColor[k],{w,h}=godSize[k],stagger=(s.stagger??0)>f.tick
  const goldShadow=k==='sorcerer'&&m&&!copy
  const source=v.signs.find(o=>o.god===k&&!o.ally&&o.at+o.wind>f.tick)
  const wind=source?sat((f.tick-source.at)/source.wind):0
  pool(g,x,y,w*.39,ink+'9f',w*.115)
  if(goldShadow){
    pool(g,x,y+4,43,gold+'b1',11)
    ring(g,x,y+3,43,gold,3,12)
    star(g,x-32,y+6,4,white);star(g,x+32,y+6,4,white)
  }
  if(m){
    if(k==='mirror'&&s.blades&&!stagger){
      for(let i=0;i<s.blades;i++){
        const d=a*.28+i*tau/s.blades
        glassSword(g,x+cos(d)*51,y-44+sin(d)*33,PI*.5+cos(d)*.46,c)
      }
    }
    if(!goldShadow)ring(g,x,y,w*.38,c+'cb',1.5,w*.12)
    if(wind){
      glow(g,x,y-h*.48,33+.22*h,c)
      sparks(g,x,y,w*.47,h*1.4,a*.33,11,c)
    }
    if(stagger){
      for(let i=0;i<3;i++){
        const d=a+i*tau/3
        star(g,x+cos(d)*21,y-h+2+sin(d)*6,4,gold)
      }
    }
  }
  foreground(g,f.heroes[0],m??s,w,h,b=>{
    b.save()
    b.translate(round(x+(m&&!quiet&&m.hit>.07?sin(a*4)*4:0)),round(y))
    drawGod(b,k,quiet?0:tick,{dormant:!m,weapon:s.weapon,worn:s.worn,face:m?.dir,wind,stagger,phase:s.phase})
    b.restore()
  })
  if(m&&m.hit>.06&&!quiet){
    star(g,x+w*.26*cos(a),y-h*.4,7,white)
    burst(g,x,y-h*.4,31,1-sat(m.hit/.16),white,7)
  }
}

function badge(g:Brush,x:number,y:number,z:number,name:string,color:string,hp?:number){
  if(z<.43)return
  g.save();g.translate(round(x),round(y))
  const k=clamp(1/z,.74,1.44)
  g.scale(k,k)
  g.font='bold 14px system-ui,"Microsoft YaHei",sans-serif';g.textAlign='center'
  const width=max(hp===undefined?0:48,round(g.measureText(name).width/2)+9)
  rect(g,ink+'f0',-width,-21,width*2,hp===undefined?22:29)
  g.fillStyle=color;g.fillText(name,0,-5)
  if(hp!==undefined){
    const w=width*2-4
    rect(g,'#582c4f',-width+2,1,w,5)
    rect(g,'#fe5d45',-width+2,1,w*hp,5)
    rect(g,'#ffc997',-width+2,1,w*hp,1)
    for(let i=1;i<4;i++)rect(g,ink+'b8',-width+2+w*i/4,1,1,5)
  }
  g.restore()
}

type RelicField=Pick<ForgottenView,'signs'|'towers'>

function signsAndTowers(g:Brush,f:Frame,v:RelicField,a:number,quiet:boolean,tilt:number,visible:(p:Vec,pad?:number)=>boolean){
  const hero=f.heroes[0]
  for(const o of v.signs){
    if(o.kind==='guide'?visible(hero):visible(o,338)||visible(o.to,338))omen(g,o,f,a,quiet,v.towers,tilt)
  }
  for(const p of v.towers)if(visible(p)){
    g.save();g.globalAlpha*=sat((p.until-f.tick)/46)
    foreground(g,hero,p,35,80,b=>masonry(b,p.x,p.y*tilt,true,a),tilt)
    g.restore()
  }
}

// Expedition maps use an untilted floor and the wearer's travelling clock.
export function carriedRelics(g:Brush,f:Frame,v:RelicField & {earned:God[]},quiet:boolean){
  const a=quiet?0:f.tick*.065
  g.save();g.imageSmoothingEnabled=false
  signsAndTowers(g,f,v,a,quiet,1,()=>true)
  gifts(g,f,v.earned,a,1)
  g.restore()
}

export function forgottenPaint(g:Brush,f:Frame,z:number,tick:number,quiet:boolean){
  const v=f.basin?.journey?.forgotten
  if(!v)return
  const tr=g.getTransform()
  const visible=(p:Vec,pad=194)=>{
    const x=p.x*tr.a+tr.e,y=p.y*TILT*tr.d+tr.f
    return x>=-pad*tr.a&&x<g.canvas.width+pad*tr.a&&y>=-pad*tr.d&&y<g.canvas.height+pad*tr.d&&
      visibility(f,0,p)===2
  }
  const a=quiet?0:tick*.065,hero=f.heroes[0]
  if(!v.discovered&&!v.shrines.some(s=>visible(s)))return
  const figures:Figure[]=[],drops:Shrine[]=[]
  const worn=v.shrines.filter(s=>s.earned!==undefined&&!s.partnerOwned).map(s=>s.kind)
  g.save();g.imageSmoothingEnabled=false
  for(const s of v.shrines){
    if(visible(s)){
      foreground(g,hero,s,212,117,b=>plinth(b,s,a,worn.length))
      if(s.woke===undefined&&s.earned===undefined)figures.push({x:s.x,y:s.y*TILT,shrine:s})
    }
    if(s.loot&&!s.partnerOwned&&visible(s.loot))drops.push(s)
  }
  for(const p of v.scars)if(visible(p)){
    g.save();g.globalAlpha*=sat((p.until-f.tick)/35)
    scar(g,p.x,p.y*TILT,p.radius,a)
    g.restore()
  }
  for(const p of v.rods)if(visible(p))foreground(g,hero,p,32,55,b=>rod(b,p,dist2(p,hero)<55**2,a))
  signsAndTowers(g,f,v,a,quiet,TILT,visible)
  for(const m of f.basin!.creatures){
    if(!m.hp||!m.divinity||!visible(m))continue
    const x=m.x,y=m.y*TILT
    if(m.divinity==='pillar'){
      foreground(g,hero,m,35,44,b=>masonry(b,x,y,false,a,m.hp/m.max))
      continue
    }
    const copy=m.divinity==='illusion'
    const s=v.shrines.find(p=>copy?p.kind==='sorcerer':p.id===m.id)
    if(s)figures.push({x,y,shrine:s,body:m,copy})
  }
  figures.sort((x,y)=>x.y-y.y)
  for(const q of figures)face(g,f,q,v,tick,a,quiet)
  if(v.puppets.length)threads(g,f,v,a)
  if(worn.length&&visible(hero))gifts(g,f,worn,a)
  for(const {x,y,shrine:s,body:m} of figures){
    const vulnerable=(s.stagger??0)>f.tick
    const reflecting=m && s.kind==='mirror' && f.basin?.journey?.opening &&
      v.signs.some(o=>o.kind==='echo' && !o.ally && o.at+o.wind>f.tick)
    const name=vulnerable?say('Exposed · Strike!','破防 · 快攻击！'):godName(s.kind)+(reflecting?say(' · Guarding',' · 防御中'):'')
    const margin=s.kind==='mirror'&&s.weapon!=='spear'?(m?98:88):godSize[s.kind].h+13
    const top=y-margin,dy=hero.y*TILT-top
    const overlap=abs(x-hero.x)<88&&dy<63&&dy> -35
    badge(g,x,overlap?hero.y*TILT-67:top,z,name,vulnerable?gold:godColor[s.kind],m?m.hp/m.max:undefined)
  }
  for(const s of drops){
    const p=s.loot!
    loot(g,s.kind,p,a)
    badge(g,p.x,p.y*TILT-70,z,relicName(s.kind)+say(' · Walk in',' · 走近拾取'),gold)
  }
  g.restore()
}
