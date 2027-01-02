import { TILT, type Frame } from '../game/model'
import { canvas, oval, rect, random, type Brush } from './art'

// One art pixel is two projected world units. The council stairs, garden
// landing and ward platform are also the interaction sites on the map.
const ink='#332733', shadow='#21193070', bronze='#85503b', gold='#f4bd51', sun='#fff1a0'
const lapis='#2e3979', azure='#327fc0', cyan='#65e5f8', mist='#e9ffff'
const lilac='#c880ea', violet='#683893', dark='#26253f'
const stone=['#605165','#978a8b','#cfbda6','#ede0b6','#fff4d4']
const marble=['#3b455f','#667692','#aab7c2','#dfeddc','#fffddd']
const reeds=['#683832','#a3572b','#c17a31','#ebac42','#ffde74']
const tile=['#292550','#343990','#3362bb','#44a8dc','#77deec']
const moss=['#244838','#3d6b3e','#709438','#a8bc3e','#d8df5e']
const willow=['#183c3c','#1c604b','#37845b','#6caa5b','#bccc65']
const blossom=['#3e285c','#653f95','#9251bf','#cf75e4','#ffc7f7']
const cream=['#454044','#725338','#bb9664','#e8bc83','#fff0bb']

type Age = NonNullable<NonNullable<Frame['basin']>['starAge']>
function district(v:Age){
  const rising=v.era===2, live=v.live, water=live||v.tech.includes('flow')
  const herb=rising||v.tech.includes('leaf'), sentry=rising||v.tech.includes('seal')
  const wind=rising||v.tech.includes('wind'), light=rising||v.tech.includes('ember')
  const bell=rising||v.tech.includes('bell'), garden=live&&v.plan==='garden', guard=live&&v.plan==='watch'
  const g=canvas(380,268)
  g.translate(190,134)
  const palette=rising?marble:stone
  const [outline,slate,grey,ivory,white]=palette
  const timber=rising?slate:'#66372b', facing=rising?ivory:'#bf7640'
  const dice=random(41523)
  const rnd=(n:number)=>Math.floor(dice()*n)
  const box=(c:string,x:number,y:number,w=1,h=1)=>rect(g,c,x,y,w,h)
  const disc=(c:string,x:number,y:number,w:number,h:number)=>oval(g,c,x,y,w,h)
  function line(c:string,x:number,y:number,a:number,b:number,w=1,h=1){
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(a-x),Math.abs(b-y))))
    for(let i=0;i<=n;i++)box(c,x+(a-x)*i/n,y+(b-y)*i/n,w,h)
  }
  function crystal(x:number,y:number,r:number,bright=true){
    const colors=bright?[lapis,azure,cyan,mist]:[dark,violet,lilac,sun]
    for(let i=-r*2;i<=r*2;i++){
      const d=Math.floor(r-Math.abs(i)/2)
      box(colors[0],x-d-1,y+i,3+d*2)
      box(colors[1],x-d,y+i,1+d*2)
      box(colors[2],x-d,y+i,1+d)
      if(i<=0)box(colors[3],x-d,y+i)
    }
  }
  function tuft(x:number,y:number,r:number,c=moss){
    disc(c[0],x,y,r,.64*r)
    for(let i=0;i<r*2;i++){
      const t=dice()*6.28,dx=Math.round(.72*r*Math.cos(t)),dy=Math.round(.5*r*Math.sin(t))
      const k=1+(dy<=0?1:0)+(dx<0?1:0)
      disc(c[k],x+dx,y+dy-1,Math.ceil(.34*r),Math.ceil(.23*r))
      box(c[k+1],x+dx-1,y+dy-.25*r,2)
      box(c[k+1],x+dx+1,y+dy-.25*r-1)
    }
  }
  function tree(x:number,y:number,r:number,c=willow){
    disc(shadow,x+4,y,r*1.15,r*.36)
    line(ink,x-r*.25,y,x,y-r,6)
    line(bronze,x-r*.25+1,y-1,x,y-r,2)
    for(const d of [-1,1]){
      line(ink,x,y-r*.4,x+r*d*.67,y-r*1.4,3)
      line(ink,x,y-r*.25,x+r*d*.5,y,2)
      line(bronze,x,y-r*.27,x+r*d*.5,y-1)
    }
    disc(c[0],x,y-r*1.6,r,r*.74)
    for(let j=0;j<16;j++){
      const t=j*2.4
      tuft(x+Math.cos(t)*r*.72,y-r*1.5+Math.sin(t)*r*.55,Math.ceil(r*.42),c)
    }
    for(let i=0;i<6;i++)tuft(x+Math.cos(i)*r*.4,y-r*1.91+Math.sin(i)*r*.31,Math.ceil(r*.5),c)
    tuft(x-r*.13,y-r*2.14,r*.47,c)
  }
  function vine(x:number,y:number,n:number){
    for(let i=0;i<n;i+=2){
      const l=2+rnd(9)
      box('#436939',x+i,y,1,l+1)
      box('#8bb346',x+i+1,y,1,l)
      if(rnd(3)){
        box('#683c87',x+i,y+l,2,5)
        box('#a866dc',x+i,y+l,2,3)
        box('#feb5fa',x+i+1,y+l,1,2)
      }
    }
  }
  // A meadow with an irregular perimeter. Keep the centre clear for the
  // party and let the local ground show through the outermost leaf litter.
  disc('#4d753e',0,5,165,91)
  for(let i=0;i<250;i++){
    const t=i*.43,r=.78+dice()*.22,x=Math.cos(t)*163*r,y=Math.sin(t)*89*r+4
    disc(i%3?'#58793c':'#456838',x,y,7+rnd(10),5+rnd(5))
  }
  for(let i=0;i<2000;i++){
    const t=i*.03,r=Math.sqrt(dice()),x=Math.cos(t)*165*r,y=Math.sin(t)*91*r+6
    if(i%24===0)disc('#759340',x,y,rnd(18)+5,rnd(9)+2)
    box(['#7fa539','#86a33c','#466434','#3f633b','#a0af42'][i%5],x,y,rnd(4)+1,1+rnd(2))
    if(i%7===0)box(i%2?'#efdd93':'#f9deff',x,y-1,2)
  }
  for(let i=0;i<110;i++){
    const t=i*2.4,x=168*Math.cos(t),y=92*Math.sin(t)+4
    if(Math.abs(x)<25||Math.abs(y)<19)continue
    tuft(x+rnd(9)-4,y+rnd(9)-4,3+rnd(7),i%11?moss:blossom)
  }
  for(const d of [-1,1]){
    for(let i=0;i<6;i++)tree(d*(42+21*i),-57+i*7,16+rnd(7),i%3?willow:blossom)
    tree(162*d,49,16,willow)
    tree(119*d,79,14,rising?blossom:willow)
  }
  function lane(ax:number,ay:number,bx:number,by:number,r:number){
    const n=Math.ceil(Math.hypot(bx-ax,by-ay))
    for(let i=0;i<=n;i+=2){
      const x=ax+(bx-ax)*i/n,y=ay+(by-ay)*i/n
      disc(rising?'#817985':'#876344',x,y+1,r+2,r*.75+1)
      disc(rising?'#c9bea8':'#c89259',x,y,r+rnd(2),r*.75)
      for(let k=0;k<r;k++){
        const u=dice()*6.28,s=Math.sqrt(dice())
        box(rising?'#e1ddc4':'#ddb06c',x+Math.cos(u)*r*s,y+Math.sin(u)*r*s*.72,rnd(4)+1)
      }
    }
    for(let i=0;i<n*r/(rising?15:24);i++){
      const u=dice(),x=ax+(bx-ax)*u+rnd(2*r)-r,y=ay+(by-ay)*u+rnd(1.3*r)-.65*r
      const w=2+rnd(6)
      box(rising?'#9f9185':'#ab7e53',x,y+1,w,2)
      box(rising?'#f2e9d4':'#edc580',x,y,w,2)
    }
  }
  lane(-165,21,167,10,10)
  lane(-108,-26,-88,68,10)
  lane(119,-36,128,42,10)
  lane(-4,-65,2,101,13)
  lane(-98,64,92,72,9)
  lane(-5,-5,100,-17,9)
  lane(-88,-10,0,-6,8)
  for(const [c,r] of [[slate,54],[ivory,52],[grey,49],[rising?white:'#dcb079',47]] as const)
    disc(c,0,11,r,r*.57)
  for(let i=0;i<42;i++){
    const a=i*Math.PI/21,x=Math.cos(a),y=Math.sin(a)*.57
    line(slate,x*48,y*48+11,x*52,y*52+11)
    if(rising||live)box(rising?azure:gold,x*41,11+y*41,2,2)
  }
  for(let i=0;i<65;i++)box(rising?'#d2d2bf':'#bf945f',rnd(62)-31,rnd(29)-4,rnd(5)+1)
  if(!rising&&!live){
    for(let i=0;i<96;i++){
      const a=i*2.4,r=25+rnd(21),x=Math.cos(a)*r,y=11+Math.sin(a)*r*.56,s=rnd(5)+3
      box('#ad7a48',x,y,s,2)
      box('#edc987',x,y-1,s,2)
      box('#f7da94',x+1,y-1,s-2)
    }
  }
  if(rising||live){
    for(let i=0;i<250;i++){
      const a=i*Math.PI/125,r=39+3*Math.sin(a*8)
      box(gold,Math.cos(a)*r,11+Math.sin(a)*r*.57,2,2)
      box('#4899c9',Math.cos(a)*(r-2),11+Math.sin(a)*(r-2)*.57,2,2)
    }
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4
      line(azure,Math.cos(a)*35,11+Math.sin(a)*19,Math.cos(a+2.36)*35,11+Math.sin(a+2.36)*19,2)
      line(cyan,Math.cos(a)*35,11+Math.sin(a)*19,Math.cos(a+2.36)*35,11+Math.sin(a+2.36)*19)
    }
    disc(lapis,0,11,11,6)
    disc(cyan,0,11,9,5)
    disc(mist,0,10,6,3)
  }
  function slab(x:number,y:number,w:number,h:number,c=palette){
    box(c[0],x-1,y-1,w+2,h+2)
    box(c[1],x,y,w,h)
    for(let j=0;j<h;j+=4)for(let i=-((j/4)%2)*4;i<w;i+=9){
      const a=Math.max(0,i),len=Math.min(i+8,w)-a
      if(len<=0)continue
      box(c[2+rnd(2)],x+a,y+j,len,Math.min(4,h-j))
      box(c[4],x+a,y+j,len)
      if(len>4&&j<h-2)box(c[2],x+a+1,y+j+2,rnd(len-3)+1)
    }
  }
  function arch(x:number,y:number,r:number,h:number,c:string,glass=false){
    for(let i=-r;i<=r;i++){
      const k=Math.floor(Math.sqrt(r*r-i*i))
      box(c,x+i,y-h-k,1,h+k)
    }
    if(glass){
      box(rising?cyan:gold,x-r+1,y-h,2,h-1)
      box(rising?azure:'#bf522d',x+1,y-h,1,h-1)
      box(rising?mist:sun,x-r+1,y-h-1,2,2)
      box(timber,x-r,y-h+2,r*2+1)
    }
  }
  function door(x:number,y:number,r:number,h:number,glass=false){
    arch(x,y,r+3,h,outline)
    arch(x,y,r+2,h,rising?gold:cream[2])
    arch(x,y,r+1,h,rising?white:cream[1])
    arch(x,y,r,h,dark,glass)
    if(!glass){
      for(let i=-r+1;i<r;i++)box(i%3?timber:bronze,x+i,y-h+1,1,h-1)
      box(bronze,x,y-h,1,h)
      for(const d of [-1,1]){
        box(gold,x+d*1.5,y-6,1,2)
        box(ink,x+d*r-2,y-3,4)
      }
      crystal(x,y-h-2,2,rising||water)
    }else{
      box(ink,x-r-3,y,r*2+7,2)
      box(facing,x-r-3,y,r*2+6)
    }
  }
  function column(x:number,y:number,h:number,w=5){
    box(ink,x-w/2,y-h,w+1,h)
    box(timber,x-w/2+1,y-h,w-1,h)
    box(facing,x-w/2+1,y-h,Math.ceil(w/2),h)
    box(rising?white:'#ffd47e',x-w/2+1,y-h,1,h)
    for(const row of [y-h,y-5]){
      box(ink,x-w/2-1,row,w+3,5)
      box(rising?grey:bronze,x-w/2,row,w+1,4)
      box(gold,x-w/2-1,row+1,w+2)
      box(sun,x-w/2,row+1,2)
    }
  }
  function banner(x:number,y:number,w:number){
    box(ink,x-w-4,y-2,2*w+9,3)
    box(gold,x-w-4,y-2,2*w+8)
    for(let i=-w;i<=w;i++){
      const edge=Math.abs(i)===w
      box(edge?bronze:i<0?'#7138aa':'#4c287c',x+i,y,1,18-Math.abs(i))
      box(gold,x+i,y+17-Math.abs(i))
    }
    box(sun,x,y+2,1,11)
    box(gold,x-4,y+7,9)
    for(const d of [-1,1])line(gold,x-2,y+7+2*d,x+2,y+7-2*d)
    box(mist,x-1,y+6,3,3)
  }
  // Raked thatch turns into blue ceramic shingles. Keep the ridge,
  // exposed lintels and steps so the old floor plan survives the rebuild.
  function roof(x:number,y:number,r:number,h:number,hip:number){
    const c=rising?tile:reeds
    box(ink,x-r,y-1,r*2+1,4)
    box(c[1],x-r,y,r*2+1,2)
    for(let j=0;j<=h;j++){
      const a=Math.round(hip*j/h),half=r-hip+a
      box(ink,x-half-1,y-h+j,2*half+3)
      box(c[2],x-half,y-h+j,2*half+1)
      box(c[1],x+r-hip,y-h+j,a+1)
      box(c[3],x-half,y-h+j,half)
    }
    for(let j=0;j<h;j+=rising?4:6){
      const edge=r-hip+Math.floor(hip*j/h)
      for(let i=-edge;i<edge;i+=rising?4:2){
        const py=y-h+j,shade=i>r-hip?1:i<0?3:2
        if(rising){
          box(c[0],x+i,py+3,4)
          box(c[shade-1],x+i,py,1,3)
          box(c[shade+1],x+i+1,py,2)
        }else{
          const d=3+rnd(Math.min(8,h-j+1)),dx=Math.round(i/edge*2)
          line(c[shade-1],x+i,py,x+i+dx,Math.min(y+1,py+d))
          if(rnd(3))line(c[shade+1],x+i+1,py+1,x+i+dx+1,Math.min(y+1,py+d-2))
        }
      }
    }
    for(const d of [-1,1]){
      line(c[0],x+d*(r-hip),y-h,x+d*r,y,2)
      line(rising?gold:c[4],x+d*(r-hip)-1,y-h,x+d*r-1,y)
    }
    box(ink,x-r+hip-2,y-h-3,(r-hip)*2+5,4)
    box(rising?gold:cream[2],x-r+hip-2,y-h-2,(r-hip)*2+4,2)
    box(sun,x-r+hip-1,y-h-2,r-hip+2)
    if(rising)box(gold,x-r,y+1,r*2+1)
  }
  function dome(x:number,y:number,r:number){
    const h=Math.round(r*1.3)
    for(let j=0;j<=h;j++){
      const half=Math.ceil(r*Math.sqrt(1-(1-j/h)**2))
      box(dark,x-half-1,y-h+j,half*2+3)
      for(let i=-half;i<=half;i++){
        const u=i/Math.max(1,half),light=4-Math.floor(Math.abs(u+.4)*3)-Math.floor(j/h*1.5)
        const seam=i===Math.round(half*.45)||i===Math.round(-half*.65)
        const joint=(j+Math.round(1.5*u*u))%5===4
        box(seam?j%4?gold:sun:tile[Math.max(0,light-(joint?1:0))],x+i,y-h+j)
        if(!seam&&Math.abs(u+.4)<.3&&j<h/2&&rnd(10)===0)box(mist,x+i,y-h+j)
      }
    }
    box(ink,x-r-2,y,r*2+5,4)
    box(gold,x-r-1,y,r*2+3,2)
    box(sun,x-r,y,r)
    box(bronze,x-1,y-h-9,3,10)
    box(sun,x-1,y-h-9,1,10)
    crystal(x,y-h-8,r>12?4:2)
  }
  function stairs(x:number,y:number,r:number){
    for(let j=0;j<4;j++){
      box(outline,x-r-j,y+j*2,r*2+j*2+1,3)
      box(grey,x-r-j,y+j*2,r*2+j*2)
      box(white,x-r-j+1,y+j*2,r*2-2+j*2)
    }
  }
  function cottage(x:number,y:number,r:number,h:number){
    disc(shadow,x+4,y+1,r+7,8)
    slab(x-r,y-h,2*r+1,h,rising?marble:cream)
    box('#48203766',x-r,y-h,2*r+1,6)
    for(const d of [-1,1]){
      column(x+d*(r-1),y,h)
      if(r>=22)door(x+d*14,y-5,3,6,true)
    }
    door(x,y,5,10)
    stairs(x,y,7)
    roof(x,y-h,r+6,Math.round(r*.78),13)
    if(!rising&&r>=21){
      const bx=x+r-10,by=y-h-Math.round(r*.78)
      slab(bx,by-12,7,15)
      box(outline,bx-2,by-13,11,4)
      box(grey,bx-2,by-13,11,2)
      box('#42243f79',bx+7,by+2,6,2)
    }
    vine(x-r-2,y-h+2,10)
    tuft(x-r+1,y-h,6)
    vine(x+r-7,y-h+2,8)
    tuft(x+r-4,y-h,5,willow)
    tuft(x+r,y,5)
    tuft(x-r-2,y,5,blossom)
  }
  function spire(x:number,y:number,r:number,h:number){
    disc(shadow,x+2,y,r+3,5)
    slab(x-r,y-h,r*2+1,h)
    column(x-r,y,h)
    column(x+r,y,h)
    door(x,y-7,3,Math.max(5,h-18),true)
    if(rising)dome(x,y-h,r+4)
    else roof(x,y-h,r+5,h*.76,r+3)
  }
  function belfry(){
    spire(-74,-36,10,32)
    arch(-74,-42,6,14,dark)
    box(gold,-75,-61,3,15)
    disc(bronze,-74,-54,4,5)
    disc(gold,-75,-54,3,5)
    box(sun,-77,-55,2,4)
    box(bronze,-79,-51,11,3)
    box(gold,-79,-51,11)
    box(sun,-79,-51,6)
    disc(gold,-74,-47,2,2)
    box(white,-82,-43,17,2)
  }
  // Hall of the Star. The outer turrets flank an illuminated clerestory.
  function council(){
    disc(shadow,5,-22,60,12)
    if(rising){
      for(const d of [-1,1])spire(d*34,-37,10,47)
      slab(-22,-82,45,44)
      for(let i=-1;i<=1;i++)door(i*13,-60,3,12,true)
      dome(0,-83,23)
    }else{
      slab(-21,-81,38,31,cream)
      roof(-2,-81,26,20,19)
      crystal(-2,-110,3,false)
      for(const i of [-14,10])door(i,-64,3,8,true)
    }
    cottage(0,-24,40,26)
    if(!rising)banner(-2,-94,5)
    for(const d of [-1,1]){
      if(rising)spire(d*39,-23,8,24)
      else{
        column(d*32,-24,24,6)
        banner(d*26,-46,6)
      }
      tuft(d*25,-23,6,blossom)
    }
    // Pointed portico with a suspended navigational star.
    const crest=rising?-68:-61
    for(let i=-18;i<=18;i++){
      const y=crest+Math.abs(i)
      box(timber,i,y,1,-27-y)
      box(rising?ivory:'#ac663c',i,y+2,1,-30-y)
    }
    for(const d of [-1,1]){
      column(d*14,-24,21,6)
      line(ink,-1,crest-4,d*20-1,crest+16,4,5)
      line(rising?lapis:bronze,-1,crest-3,d*20-1,crest+17,4,3)
      line(gold,0,crest-3,d*20,crest+17,2)
    }
    door(0,-23,8,13)
    disc(bronze,0,crest+10,6,6)
    disc(gold,0,crest+10,5,5)
    disc(dark,0,crest+10,4,4)
    crystal(0,crest+10,2,water)
    stairs(0,-23,13)
    if(rising)for(const d of [-1,1])banner(d*25,-47,6)
  }
  function brook(){
    const radius=water?9:5
    for(let x=-144;x<=147;x++){
      const y=streamY(x)
      box(outline,x,y-radius-3,1,2*radius+6)
      box(grey,x,y-radius-4,1,2*radius+6)
      box('#26535e',x,y-radius,1,radius*2)
      box(water?'#1679a8':'#2d8585',x,y-radius+2,1,2*radius-3)
      const rip=Math.round(Math.sin(x*.18))
      box(water?'#24bacc':'#3eafaa',x,y-2+rip,1,5)
      if(rnd(3)===0)box(rnd(3)?cyan:mist,x,y-rnd(6)+2,rnd(5)+1)
      if(x%6===0){
        for(const d of [-1,1]){
          const row=y+d*(radius+2)
          box(outline,x,row,4+rnd(3),3)
          box(rnd(2)?slate:grey,x-1,row-2,5,3)
          box(ivory,x,row-2,3)
          if(!rising&&rnd(3)===0)tuft(x,row,4)
        }
      }
    }
    // Arched bridges at the southern gate and the two worksites.
    for(const x of [-110,1,123]){
      const y=streamY(x),r=x===1?14:7
      for(let i=-16;i<=16;i++){
        const k=Math.round((16-Math.abs(i))*.26)
        box(outline,x-r-2,y+i-k,2*r+6,k+2)
        box(i%4?grey:slate,x-r-1,y+i-k,2*r+3)
        box(i%4?ivory:grey,x-r+1,y+i-k,2*r)
        for(const d of [-1,1]){
          box(timber,x+r*d-1,y+i-k-4,4,4)
          box(facing,x+r*d-1,y+i-k-5,3)
          box(rising?gold:cream[4],x+r*d-1,y+i-k-6)
        }
      }
      for(const a of [-r,r])for(const b of [-14,14])column(x+a,y+b,10,4)
    }
  }
  function arcade(){
    // The spring starts in the hillside. Its channel is carried over the
    // road and enclosed in glass when the second age begins.
    if(rising){
      slab(61,-83,78,29)
      for(const x of [69,87,105,123])door(x,-67,3,5,true)
      for(const x of [60,78,96,114,132])column(x,-60,25)
      slab(58,-87,82,5)
      box(gold,59,-82,80)
      spire(78,-85,7,15)
      spire(120,-84,6,12)
      vine(62,-82,14)
      vine(111,-82,19)
    }
    for(let i=0;i<5;i++){
      const x=78+i*13,y=-62-Math.round(Math.sin(i*.76)*17)
      for(let j=0;j<13;j++){
        const h=-22-y-rnd(8)
        box(outline,x+j,y,1,h+2)
        box(j<3?grey:j<8?slate:outline,x+j,y,1,h)
        box(j<5?ivory:grey,x+j,y,1,6+rnd(8))
      }
      tuft(x+6,y,10)
      for(let j=0;j<8;j++){
        const xx=x+rnd(10),yy=y+10+rnd(24)
        line(slate,xx,yy,xx-2,yy+4)
        box(ivory,xx-4,yy+4,5)
      }
      if(i!==2)vine(x+1,y+4,7)
    }
    for(let i=0;i<11;i++){
      const h=43+rnd(5)
      box(i===0||i===10?azure:i===2||i===6?mist:cyan,102+i,-72,1,h)
    }
    for(let i=0;i<5;i++)tuft(81+i*13,-23,7,i%2?blossom:willow)
    disc(lapis,107,-25,15,5)
    disc(azure,107,-26,14,4)
    for(let i=0;i<8;i++)disc(i%2?mist:cyan,100+i*2,-28+rnd(3),4,2)
    if(!water)return
    // Spring-fed spans carry the high channel above the workshop lane.
    const row=live||rising?-46:-35
    for(let i=0;i<3;i++){
      const x=62+i*30
      box(shadow,x+3,row,30,15)
      for(let j=0;j<30;j++){
        const h=24-Math.floor(Math.sqrt(225-(j-15)**2))
        box(outline,x+j,row,1,h+3)
        box(grey,x+j,row,1,h+1)
        box(ivory,x+j,row,1,h-2)
        if(j%5===0)box(slate,x+j,row+6,1,h-5)
      }
    }
    for(const x of [62,92,122,152]){
      column(x,-3,row*-1,8)
      slab(x-6,-7,13,6)
    }
    slab(55,row-4,102,8)
    box(outline,56,row-4,99,5)
    box(azure,57,row-4,98,4)
    box(cyan,57,row-3,98,2)
    box(gold,55,row+3,102)
    for(let i=0;i<31;i++)box(mist,56+rnd(96),row-rnd(3)-1,rnd(4)+1)
    if(rising)for(let i=0;i<100;i++){
      const x=57+i
      box(lapis,x,row-16,1,14)
      box('#1c9bc8',x,row-15,1,12)
      box(cyan,x,row-14,1,4)
      box(mist,x,row-12)
      if(i%11<2){
        line(lapis,x,row-15,x-2,row-3)
        line(cyan,x+1,row-15,x-1,row-3)
      }else if(i%11===5||i%11===7)line('#cafcff',x,row-10,x-3,row-5)
    }
    for(const x of [62,92,122,152]){
      slab(x-4,row-10,9,8)
      if(rising)crystal(x,row-15,3)
      else box(gold,x-3,row-9,6)
      vine(x-7,row+5,10)
    }
    if(live||rising)for(const x of [92,152]){
      for(const [c,w] of [[lapis,12],[azure,10],[cyan,8],[mist,5]] as const)disc(c,x,-2,w,w*.38)
      for(let i=-4;i<=4;i++)box(i===-3?mist:i<2?cyan:azure,x+i,row+4,1,-row-7)
      box(mist,x-5,-4,8)
    }
  }
  function market(x:number,y:number){
    disc(shadow,x+3,y,25,6)
    for(const d of [-1,1])column(x+d*16,y,22,4)
    if(rising){
      slab(x-17,y-35,35,8)
      roof(x,y-35,22,10,9)
      crystal(x,y-49,3)
    }
    for(let i=-19;i<=19;i++){
      const k=Math.floor((i+19)/6)%2
      const drape=Math.round(Math.sin((i+19)%6*.55)*3)
      box(ink,x+i,y-29,1,12+drape)
      box(k?ivory:violet,x+i,y-28,1,10+drape)
      box(k?white:lilac,x+i,y-28,1,7)
      box(k?grey:'#903ac7',x+i,y-21,1,2)
    }
    box(ink,x-19,y-29,39,2)
    box(gold,x-16,y-29,33)
    slab(x-17,y-6,35,6,rising?marble:cream)
    for(let i=-1;i<=1;i++){
      box(bronze,x+i*10-5,y-10,10,5)
      box(cream[3],x+i*10-4,y-9,8,3)
      for(let j=0;j<8;j++){
        const sx=x+i*10+rnd(7)-3,sy=y-10-rnd(3)
        box([lilac,'#42c482',gold][i+1],sx,sy,2,2)
        box(mist,sx,sy)
      }
    }
    vine(x-19,y-17,7)
  }
  function herbs(x:number,y:number){
    disc(shadow,x,y,17,4)
    for(const i of [-13,13])column(x+i,y,22,3)
    for(const j of [-23,-12]){
      box(ink,x-16,y+j,33,3)
      box(cream[3],x-16,y+j,32)
      for(let i=0;i<5;i++){
        const sx=x+i*5-10,sy=y+j+2,c=i%2?blossom:moss
        box(ink,sx,sy-3,1,9)
        for(let k=-2;k<=2;k++)line(c[k+2],sx,sy+1,sx+k,sy+rnd(3)+7)
        box(gold,sx-1,sy+2,3)
      }
    }
    for(let i=0;i<2;i++){
      const a=x+i*9-13,b=y+2
      slab(a,b-5,8,5,cream)
      tuft(a+4,b-6,4,i?moss:blossom)
    }
  }
  function plot(){
    for(const d of [-1,1]){
      const x=-88+23*d
      slab(x-12,58,25,21,rising?marble:cream)
      box('#684435',x-10,60,21,17)
      for(let j=0;j<3;j++){
        box(garden?cyan:'#9b643e',x-10,61+j*6,21)
        for(let i=0;i<4;i++){
          const a=x-8+i*5,b=62+j*6
          tuft(a,b,herb?4:1)
          if(herb||garden){
            box('#436648',a,b-9,1,8)
            box(i%2?lilac:gold,a-1,b-9,3,4)
            box(mist,a,b-9)
          }
        }
      }
    }
    disc(ink,-88,63,11,7)
    disc(grey,-88,62,11,6)
    disc(ivory,-88,61,10,5)
    disc(garden?cyan:slate,-88,61,8,4)
    if(garden){
      crystal(-88,53,4)
      for(const d of [-1,1])tree(-88+d*42,79,13,blossom)
    }
  }
  function lamp(x:number,y:number){
    const lit=rising||light
    disc(shadow,x,y,6,2)
    if(lit){
      disc('#7bf7fd29',x,y-15,10,10)
      disc('#94fff838',x,y-15,7,7)
    }
    column(x,y,15,3)
    box(ink,x-3,y-18,7,7)
    box(lit?cyan:'#ff982d',x-2,y-17,5,5)
    box(lit?mist:sun,x-1,y-17,2,3)
    box(ink,x-4,y-19,9,2)
    box(gold,x-2,y-20,5)
    if(lit)crystal(x,y-22,1)
  }

  brook()
  arcade()
  cottage(-112,-22,25,24)
  if(rising)spire(-141,-14,9,34)
  if(bell)belfry()
  else cottage(-70,-35,15,18)
  council()
  market(-71,12)
  herbs(-132,23)
  cottage(76,12,21,21)
  if(wind){
    // Rune mill on the west gable of the workshop.
    for(let i=0;i<4;i++){
      const a=Math.PI/6+i*Math.PI/2
      const x=60+Math.cos(a)*18,y=-20+Math.sin(a)*18
      line(ink,60,-20,x,y,3,3)
      line(gold,60,-20,x,y,2)
      line(white,60+Math.cos(a)*9,-20+Math.sin(a)*9,x,y,3,3)
    }
    crystal(61,-19,3)
  }
  // The landing stays accessible whether the player invests in wards or crops.
  plot()
  disc(slate,129,27,19,10)
  disc(guard?cyan:ivory,129,26,18,8)
  disc(guard?azure:grey,129,26,15,6)
  for(const d of [-1,1]){
    const x=129+15*d
    if(sentry)spire(x,21,5,19)
    else column(x,21,18)
    if(guard)crystal(x,-25,4)
  }
  if(guard)crystal(129,18,5)
  else banner(129,-2,5)
  for(const d of [-1,1]){
    lamp(d*44,4)
    lamp(d*27,62)
    lamp(d*143,14)
    tuft(d*48,64,8,blossom)
    tuft(d*103,12,7)
    if(live||rising){
      column(d*39,28,28)
      banner(d*39,1,5)
    }
  }
  market(81,78)
  for(const d of [-1,1]){
    for(let i=0;i<28;i++){
      const x=(30+rnd(90))*d,y=88-Math.abs(x)*.08+rnd(8)
      box('#3c592f',x,y-3,1,5)
      box('#c4e15a',x-1,y,3)
      box(i%5===0?lilac:ivory,x-1,y-3,3,2)
      box(i%5===0?mist:gold,x,y-4)
    }
    for(let i=0;i<6;i++){
      const x=d*(4+rnd(15)),y=102+rnd(10),w=2+rnd(4)
      box(slate,x,y,w,2)
      box(ivory,x,y-1,w,2)
    }
  }
  for(const x of [-150,148])tuft(x,45,8,blossom)
  return g.canvas
}

function streamY(x:number){return Math.round(45+Math.sin(x*.043)*5)}
const streets=new Map<string,HTMLCanvasElement>()
export function starTownArt(f:Frame,_still:boolean){
  const v=f.basin!.starAge!
  const key=[v.era,v.live&&v.plan,...v.tech.slice().sort()].join('/')
  let image=streets.get(key)
  if(!image){
    image=district(v)
    streets.set(key,image)
  }
  return image
}

export function paintStarTown(g:Brush,f:Frame,z:number,reduced:boolean){
  const v=f.basin?.starAge
  if(!v||reduced||z<.48)return
  const t=f.tick/60
  g.save()
  g.translate(v.x,v.y*TILT)
  g.scale(2,2)
  const flowing=v.live||v.tech.includes('flow')
  for(let i=0;i<8;i++){
    const row=-71+(i*17+t*30)%(flowing?9:39)
    rect(g,i%2?mist:cyan,103+i,row,1,3)
  }
  for(let i=0;i<28;i++){
    const x=(i*37+t*8)%276-138
    if(Math.abs(x)<20||Math.abs(x+110)<13||Math.abs(x-123)<13)continue
    rect(g,'#e6fff8bc',x,streamY(x)+Math.sin(i*8+t)*2,2+i%3,1)
  }
  if(v.live||v.era===2){
    for(const x of [92,152]){
      for(let i=0;i<10;i++){
        const y=-41+(i*13+t*33)%35
        rect(g,mist,x+i%7-3,y,1,3)
      }
      for(let i=0;i<5;i++)rect(g,mist,x+i*3-7,-3-(i*2+t*7)%5,2,1)
    }
    for(let i=0;i<25;i++){
      const u=(i*.47+t*.25)%1,x=Math.sin(i*4+t*.7)*44,y=-23-(i%3)*15-u*42
      rect(g,i%2?mist:sun,x,y,1,2)
      if(u>.35&&u<.72)rect(g,cyan,x-1,y,3,1)
    }
    // Water arcs from the well over the herb beds, or weaves a ward
    // between the two defence towers. Both effects stay off the plaza.
    if(v.plan==='garden'){
      for(let i=0;i<22;i++){
        const u=(i*.35+t*.9)%1,d=i%2?-1:1
        rect(g,i%3?cyan:mist,-88+d*(3+u*24),53+u*15-17*Math.sin(u*Math.PI),2,2)
      }
    }else{
      for(let i=0;i<23;i++){
        const u=(i/23+t*.35)%1
        rect(g,i%3?cyan:mist,114+30*u,-24-10*Math.sin(u*Math.PI),2,1)
      }
    }
  }
  g.restore()
}
