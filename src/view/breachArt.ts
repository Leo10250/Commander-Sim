import { TILT } from '../game/model'
import type { WarCue } from '../game/war'
import { oval, rect, stamp, type Brush } from './art'

const ink='#2b172b', ivory='#fff4be', dust='#ce8744'
const tusks=[
  '#...............#',
  '#w#....###....#w#',
  '#yw#..#yyy#..#wy#',
  '.#yy##mmmym##yy#.',
  '..##mmmmmmmmm##..',
  '.#mmmmmymmmmmm#..',
  '.#dmmymmmymmdm#..',
  '.##dd#mmm#dd###..',
  '.#w#ww###ww##w#..',
  '.#y#dddddddd#y#..',
  '.#yw##mmmm##wy#..',
  '..#yw#d##d#wy#...',
  '...##yyyyyy##....',
  '.....######......',
]

function wave(g:Brush,x:number,y:number,r:number,color:string,weight:number) {
  g.beginPath()
  g.ellipse(x,y,r,r*TILT*.65,0,0,Math.PI*2)
  g.lineWidth=weight
  g.strokeStyle=color
  g.stroke()
}

// Dust bounces, then falls ahead of the cracks in the ground.
function gravel(g:Brush,t:number,r:number,hot:string){
  for (let i=0;i<17;i++){
    const a=i*2.4, u=Math.min(1,t*(1+(i%4)*.09)), f=1-(1-u)**2
    const x=Math.cos(a)*r*f,y=Math.sin(a)*r*f*TILT*.72
    const lift=4*u*(1-u)*(17+(i*7)%26)
    const w=2+(i%4)
    if (u===1) continue
    rect(g,'#2e1b354f',x-w,y,w+3,2)
    rect(g,ink,x-w,y-lift,w+2,w+2)
    rect(g,i%3?dust:hot,x-w+1,y-lift+1,w,w)
    rect(g,i%3?'#ffcb77':ivory,x-w+1,y-lift+1,w,1)
  }
}

export function breachArt(g:Brush,c:WarCue,t:number,quiet:boolean) {
  const x=c.tx-c.x,y=(c.ty-c.y)*TILT
  const hot=c.ally?'#5bfff1':'#ffae30', deep=c.ally?'#0d7198':'#ca3831'
  const ease=1-(1-t)**2
  if(c.kind==='orcDrum'){
    const beat=quiet?0:(t*3)%1
    if(!quiet){
      g.save()
      g.globalAlpha*=.8*(1-beat)
      const r=18+90*beat
      wave(g,0,0,r,ink,5)
      wave(g,0,0,r,hot,3)
      for(let i=0;i<10;i++){
        const a=i*Math.PI/5
        rect(g,ivory,Math.cos(a)*r-2,Math.sin(a)*r*TILT*.65-2,5,4)
      }
      g.restore()
    }
    const size=quiet?2:2.45-.52*Math.min(beat*3,1)
    g.translate(0,c.ally?-55:-50)
    g.scale(size,size)
    stamp(g,tusks,-8,-8,{'#':ink,m:deep,d:'#612339',w:ivory,y:hot})
    for(const side of [-1,1]){
      g.save()
      g.scale(side,1)
      for(let n=0;n<3;n++){
        const d=quiet?11:10+Math.round(beat*6)
        rect(g,ink,d,n*3-5,6-n,3)
        rect(g,n===Math.floor(t*3)?ivory:hot,d+1,n*3-4,4-n,1)
      }
      g.restore()
    }
    return
  }
  if(c.kind==='orcLine'||c.kind==='orcRush'){
    const run=c.kind==='orcRush'
    const d=Math.hypot(x,y)
    g.rotate(Math.atan2(y,x))
    if(run){
      if(quiet)return
      // Two swept tusks cut through the dust. Preserve the body between.
      for(let side=-1;side<=1;side+=2){
        g.save()
        g.scale(1,side)
        g.translate(d*t,0)
        for(let i=1;i<9;i++){
          const lag=i*6
          if(lag>d*t)break
          rect(g,i%3?'#d9a76fd1':'#f6c381cd',-lag,11+Math.sin(i*4+t*7)*7,6,4)
        }
        for(let j=0;j<12;j++){
          const u=15+j-j*j*.105
          rect(g,ink,-17+j*3,u-2,4,7-j*.32)
          rect(g,j>7?ivory:hot,-17+j*3,u,4,4-j*.25)
        }
        g.restore()
      }
    }else{
      // Locked tracks point to the end of the run. A separate pulse of
      // sparks catches up to the arrowhead with the third drumbeat.
      const front=quiet?d:d*t
      for(let i=22;i<d-7;i+=12){
        const lit=i<=front
        for(const side of [-1,1]){
          const y=side*(15+Math.min(8,i*.08))
          rect(g,'#321524ad',i,y-2,8,4)
          rect(g,lit?hot:'#ffdeac',i,y-1,lit?7:4,2)
          if(lit&&front-i<14)rect(g,ivory,i,y-3,7,5)
        }
      }
      for(let j=0;j<8;j++)for(const side of [-1,1]){
        rect(g,ink,d-j*2,side*j*2-2,5,6)
        rect(g,t>.66?ivory:hot,d-j*2+1,side*j*2,3,3)
      }
    }
    return
  }
  if(c.kind==='orcHook'){
    // The chief reaches in. The jaws around the chosen soldier close.
    g.translate(x,y-10)
    for(const side of [-1,1]){
      g.save();g.scale(side,1);g.translate(quiet?16:36-24*ease,0);g.scale(2,2)
      stamp(g,['.###...','#wy##..','.#wym#.','..#ym#.','..#ym#.','.#wym#.','#wy##..','.###...'],0,-4,
        {'#':ink,m:deep,y:hot,w:ivory})
      g.restore()
    }
    return
  }
  if(c.kind==='orcToss'){
    if(quiet)return
    oval(g,'#2e182d60',x*t,y*t,13,4)
    for(let j=0;j<8;j++){
      const u=t-.03*j
      if(u<=0)break
      const v=y*u-7-4*u*(1-u)*51
      rect(g,j<3?ivory:hot,x*u-2,v,5-j*.38,3)
      if(j%2)rect(g,dust,x*u,v+7+(j%4),3,2)
    }
    return
  }
  g.globalAlpha*=Math.min(1,3*(1-t))
  if(c.kind==='orcBrace'){
    const a=quiet?0:t*4
    for(let i=0;i<3;i++){
      const v=a+i*Math.PI*2/3,dx=16*Math.cos(v),dy=-28+5*Math.sin(v)
      rect(g,ink,dx-4,dy-1,9,4);rect(g,ink,dx-1,dy-4,4,9)
      rect(g,hot,dx-3,dy,7,2);rect(g,ivory,dx,dy-3,2,7)
    }
  }else if(c.kind==='orcBreak'){
    const r=(quiet?.85:1-(1-t)**4)*c.size
    wave(g,0,0,r,deep,5)
    wave(g,0,0,r,ivory,2)
    if(!quiet)gravel(g,t,c.size,hot)
  }
}
