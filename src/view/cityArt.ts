import { oval, random, rect, stamp, type Brush } from './art'

// Keep the civic emblem separate from the ruler's cloth. The buildings
// and map silhouettes survive a change of hands, the banners do not.
export const cityStyle={
  harbor:{
    base:'#187d8c',dark:'#203d52',light:'#91fff1',paper:'#fff2cc',
    crest:['....#....','...##....','..###.#..','.####.##.','#####.###','....#....','#########','.#######.'],
    miniature:['..#..','.##..','###.#','.....','.###.'],
  },
  citadel:{
    base:'#aa4934',dark:'#582c33',light:'#ffaf60',paper:'#ffdda2',
    crest:['##..#..##','##.###.##','#########','#########','####.####','###...###','###...###','###...###'],
    miniature:['#.#.#','#####','#####','##.##','##.##'],
  },
} as const
type City=keyof typeof cityStyle
const ink='#241e33',bronze='#a95732',gold='#ffbb44',sun='#fff4c8',shadow='#1d193c72'
const {max,sin,round,abs}=Math
const ends=[-1,1]

function line(g:Brush,c:string,x:number,y:number,u:number,v:number,n=1){
  const l=max(abs(x-u),abs(y-v),1)
  for(let i=0;i<=l;i++)rect(g,c,x+i*(u-x)/l,y+i*(v-y)/l,n,n)
}

// Two yards of painted sailcloth with a reef tucked under each yardarm.
function sail(g:Brush,x:number,y:number,w:number,h:number){
  for(let i=0;i<w;i++){
    const curve=round(3*sin(Math.PI*i/w)),top=y+curve
    rect(g,ink,x+i,top-1,1,h+2)
    if(!i||i===w-1)continue
    rect(g,i%8===0?'#d9ad85':'#fff2cc',x+i,top,1,h)
    rect(g,i%8===0?'#ac8674':'#e9c49b',x+i,top+h-4,1,4)
    if(i<4||i>=w-4)rect(g,'#2995a0',x+i,top,1,h)
    if(i%8===1)rect(g,'#ffffff',x+i,top,1,h-5)
  }
  rect(g,ink,x-3,y-3,w+6,3)
  rect(g,'#c87e42',x-2,y-2,w+4,1)
  rect(g,sun,x-1,y-2,10,1)
}

function flagship(g:Brush){
  const {base,dark,light}=cityStyle.harbor
  g.save();g.translate(16,-46)
  oval(g,'#17304588',3,1,51,6)
  for(const x of [-20,12]){
    const y=x<0?-54:-66
    rect(g,ink,x-1,y,4,-y)
    rect(g,gold,x,y+1,1,-y-2)
    line(g,ink,x,y+5,x<0?-44:52,-12)
    line(g,ink,x,y+5,x<0?6:-13,-14)
    line(g,ink,x,y+10,x<0?-36:40,-11)
    rect(g,ink,x+1,y,14,6);rect(g,base,x+2,y+1,12,4)
    rect(g,light,x+2,y+1,8,1);rect(g,gold,x+5,y+2,3,2)
    sail(g,x-12,y+11,26,13)
    sail(g,x-15,y+29,32,x<0?11:20)
  }
  stamp(g,[...cityStyle.harbor.crest],8,-31,{'#':base})
  line(g,ink,34,-11,58,-23,3);line(g,'#ca8b48',34,-10,58,-22)
  line(g,ink,15,-53,56,-22)
  for(let i=0;i<21;i++){
    rect(g,ink,31+i,-41+i,1,22-i)
    if(i>0)rect(g,i%6?'#fff0c4':'#d6b78a',31+i,-40+i,1,20-i)
  }
  for(let i=0;i<15;i++){
    const left=-45+Math.floor(i/2),right=51-i
    const c=!i||i===14?ink:i===1||i===11?gold:i>11?bronze:i>8?base:dark
    rect(g,ink,left,-14+i,right-left+1,1)
    rect(g,c,left+2,-14+i,right-left-3,1)
  }
  rect(g,ink,-45,-21,18,9);rect(g,base,-44,-20,16,6)
  rect(g,gold,-44,-20,16,1)
  for(let x=-42;x< -27;x+=5)rect(g,sun,x,-18,2,3)
  for(let x=-39;x<39;x+=7){
    rect(g,ink,x,-12,5,5);rect(g,x%2?light:gold,x+1,-11,3,2)
  }
  for(let i=0;i<16;i++)rect(g,light,i*7-50,-1+(i%3)*2,i%4+2,1)
  g.restore()
}

function lighthouse(g:Brush,x:number,y:number){
  const {base,dark,light}=cityStyle.harbor
  oval(g,shadow,x+3,y+1,22,5)
  for(let i=0;i<54;i++){
    const r=8+Math.floor(i/8),teal=i%22<7
    rect(g,ink,x-r,y-54+i,2*r+1,1)
    rect(g,teal?dark:'#997581',x-r+1,y-54+i,2*r-1,1)
    rect(g,teal?base:'#dbbc99',x-r+1,y-54+i,r+6,1)
    rect(g,teal?'#51b3bd':sun,x-r+2,y-54+i,r-1,1)
    if(i%6===4)rect(g,teal?light:'#c59072',x-r+2,y-54+i,5,1)
  }
  for(const dy of [-41,-20,-7]){
    rect(g,ink,x-2,y+dy-2,5,9);rect(g,gold,x-1,y+dy,2,4)
  }
  rect(g,ink,x-14,y-58,29,6);rect(g,base,x-13,y-57,27,3);rect(g,light,x-13,y-57,18,1)
  rect(g,ink,x-9,y-72,19,14);rect(g,'#ff9234',x-7,y-70,15,12)
  for(const dx of [-6,0,6])rect(g,sun,x+dx-1,y-69,3,9)
  rect(g,ink,x-1,y-88,3,16);rect(g,gold,x,y-87,1,10)
  for(let i=0;i<10;i++){
    const r=2+i
    rect(g,ink,x-r-2,y+i-81,2*r+5,2)
    rect(g,dark,x-r,y+i-81,r*2+1,1);rect(g,base,x-r,y+i-81,r+2,1)
    rect(g,light,x-r+1,y+i-81,2,1)
  }
}

function harbor(g:Brush){
  const r=random(215),{light}=cityStyle.harbor
  oval(g,'#755240',0,-52,112,32)
  oval(g,'#ffdda2',0,-53,110,30)
  oval(g,'#55c5cb',0,-53,106,28)
  oval(g,'#237d99',0,-55,95,24)
  for(let i=0;i<120;i++){
    const x=r()*190-95,y=(r()-.5)*45*Math.sqrt(1-(x/95)**2)-53
    rect(g,i%4?'#50adb7':light,x,y,2+r()*7,1)
  }
  for(const side of ends){
    for(let j=0;j<7;j++){
      const x=side*(56+j*6)
      rect(g,ink,x-3,-47,7,21);rect(g,bronze,x-2,-46,5,19)
      rect(g,'#eeb174',x-2,-46,4,18);rect(g,sun,x-2,-46,2,18)
      if(j%3===0)for(const y of [-47,-28]){
        rect(g,ink,x-2,y-4,5,8);rect(g,gold,x-1,y-3,3,3)
      }
    }
  }
  lighthouse(g,-65,-34)
  flagship(g)
}

function masonry(g:Brush,x:number,y:number,w:number,h:number){
  rect(g,ink,x,y,w,h)
  for(let i=0;i<h-5;i+=5)for(let j=i%2?-4:1;j<w-2;j+=10){
    const left=max(j,1),n=Math.min(j+9,w-1)-left
    if(n<1)continue
    rect(g,(i+j)%3?'#79616a':'#634c58',x+left,y+i+1,n,4)
    rect(g,'#b99278',x+left,y+i+1,n,1)
  }
}

function gateTower(g:Brush,x:number,y:number){
  const {base,dark,light}=cityStyle.citadel
  oval(g,shadow,x+4,y,28,7)
  masonry(g,x-16,y-59,33,60)
  for(const side of ends){
    const u=x+side*13
    rect(g,dark,u-2,y-60,5,57)
    rect(g,base,u-1,y-60,3,57)
    rect(g,light,u-1,y-60,1,57)
    for(let i=0;i<4;i++){
      rect(g,ink,u-3,y-49+i*12,7,4);rect(g,gold,u-2,y-48+i*12,5,2)
    }
  }
  for(let i=0;i<2;i++)for(const dx of [-5,5]){
    const top=y-45+i*22
    rect(g,ink,x+dx-3,top,7,13);rect(g,'#e3572c',x+dx-1,top+2,3,10)
    rect(g,sun,x+dx-1,top+5,2,6)
  }
  rect(g,ink,x-20,y-59,41,10);rect(g,dark,x-19,y-58,39,7)
  rect(g,light,x-19,y-57,39,2)
  for(let i=0;i<9;i++)rect(g,'#db7741',x-17+i*4,y-54,2,3)
  for(let i=0;i<=17;i++){
    const r=3+i
    rect(g,ink,x-r-1,y-78+i,2*r+3,2)
    rect(g,dark,x-r,y-78+i,2*r+1,1)
    rect(g,i%4===3?bronze:base,x-r,y-78+i,r+7,1)
    rect(g,i%4===3?light:'#f08a48',x-r+1,y-78+i,r-1,1)
    rect(g,sun,x-round(r*.45),y-78+i,2,1)
  }
  rect(g,ink,x-2,y-86,5,9);rect(g,gold,x-1,y-85,3,8)
  rect(g,ink,x-18,y-6,37,6);rect(g,bronze,x-17,y-5,35,3);rect(g,light,x-17,y-5,35,1)
}

function citadel(g:Brush){
  const {base,dark,light}=cityStyle.citadel
  masonry(g,-92,-57,185,26)
  for(let x=-90;x<=85;x+=9){
    rect(g,ink,x,-64,7,9);rect(g,bronze,x+1,-63,5,7);rect(g,light,x+1,-63,5,2)
  }
  for(const x of [-77,-64,64,77]){
    const y=abs(x)===77?-89:-78
    rect(g,ink,x-5,y,11,-58-y);rect(g,dark,x-4,y+1,9,-60-y)
    rect(g,base,x-4,y+1,4,-60-y)
    rect(g,ink,x-7,y-2,15,6);rect(g,light,x-6,y,13,2)
    rect(g,'#ff5a1d',x-4,y-3,9,2)
  }
  for(const x of [-43,43])gateTower(g,x,-33)
  masonry(g,-29,-85,59,59)
  for(let x=-25;x<=21;x+=8){
    rect(g,ink,x,-93,7,10);rect(g,bronze,x+1,-92,5,7);rect(g,light,x+1,-92,5,2)
  }
  rect(g,ink,-31,-86,63,8);rect(g,base,-30,-85,61,6);rect(g,gold,-30,-85,61,2)
  for(let i=0;i<30;i++){
    const r=round(Math.sqrt(1-(1-i/30)**2)*21)
    rect(g,ink,-r,-74+i,2*r+1,50-i)
    if(r>2)rect(g,bronze,2-r,-72+i,2*r-3,47-i)
    if(r>5)rect(g,light,5-r,-70+i,2*r-9,45-i)
    if(r>8)rect(g,ink,8-r,-68+i,2*r-15,43-i)
  }
  for(let x=-10;x<=10;x+=5){
    const y=-58+round(abs(x)*.75)
    rect(g,dark,x-1,y,3,-30-y);rect(g,'#efa05a',x-1,y,1,-30-y)
  }
  for(const y of [-49,-37])rect(g,bronze,-11,y,23,2)
  for(const side of ends)for(let i=0;i<4;i++)rect(g,dark,side*17-3,-46+i*6,7,1)
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6
    rect(g,ink,round(16*Math.cos(a))-3,round(16*sin(a))-82,7,7)
    rect(g,gold,round(16*Math.cos(a))-2,round(16*sin(a))-81,5,5)
  }
  for(const [i,c] of [ink,light,bronze,ink,base].entries())oval(g,c,0,-79,16-i*2,16-i*2)
  stamp(g,[...cityStyle.citadel.crest],-4,-83,{'#':sun})
}

export function citySkyline(g:Brush,kind:City){
  g.save()
  if(kind==='harbor')harbor(g)
  else citadel(g)
  g.restore()
}

export function cityLights(g:Brush,kind:City,time:number){
  if(kind==='harbor'){
    const radius=round(11+sin(time*2)*4)
    oval(g,'#ffdb755a',-65,-98,radius,radius)
    oval(g,'#fff4c6ae',-65,-98,round(radius*.46),4)
    for(let i=0;i<11;i++){
      const x=-38+i*8+round(sin(time*1.9+i)*3)
      rect(g,i%3?'#adefff':'#fffede',x,-42+i%4,3,1)
    }
  }else for(const x of [-77,-64,64,77]){
    const y=abs(x)===77?-92:-81
    oval(g,'#ff712940',x,y,10,7)
    for(let i=0;i<5;i++){
      const h=3+round(2*sin(time*7+i*5+x))
      rect(g,i%2?'#fb5423':'#ffae40',x-4+2*i,y-h,2,h)
    }
  }
}

export function cityPin(g:Brush,x:number,y:number,r:number,kind:City,rim:string,alert?:'claim'|'war'){
  const c=cityStyle[kind],mini=r<8
  const emblem=mini?c.miniature:c.crest
  const size=mini?1:r>11?2:1
  g.save()
  g.translate(round(x),round(y))
  oval(g,ink,0,0,r+2,r+2)
  oval(g,rim,0,0,r+1,r+1)
  oval(g,c.dark,0,0,r-1,r-1)
  g.save()
  g.scale(size,size)
  stamp(g,[...emblem],mini?-2:-4,mini?-2:-4,{'#':c.paper})
  g.restore()
  if(alert){
    const dx=r,dy=-r
    oval(g,ink,dx,dy,5,5)
    oval(g,alert==='war'?'#e23c39':'#f5a330',dx,dy,4,4)
    if(alert==='war'){
      line(g,sun,dx-2,dy-2,dx+2,dy+2)
      line(g,sun,dx-2,dy+2,dx+2,dy-2)
    }else{
      rect(g,ink,dx-1,dy-3,2,4);rect(g,ink,dx-1,dy+2,2,1)
    }
  }
  g.restore()
}
