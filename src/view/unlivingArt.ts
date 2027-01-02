import { effectColor, localSeat } from './playerColors'
import { graveRole, type Bell, type Grave, type RiteCue, type UnlivingView } from '../game/afterlife'
import { TILT, clamp, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { dangerRim } from './groundRing'
import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { deadFigure, deadLivery, diadem, funeralColors, hollowJaw, stroke } from './unlivingFigures'

const cache=new Map<string,HTMLCanvasElement>()
const ink='#15132d',gold='#ffbc49',white='#fffae1',ice='#75faff',mint='#94ffbd',plum='#574668'
const {sin,cos,PI}=Math,tau=2*PI
type Palette=ReturnType<typeof funeralColors>

export function graveArt(p:Grave,tick:number){
  const hero=p.name!==undefined
  const role=graveRole(p)
  const mode=role==='dragon'?'dragon':role==='giant'?'giant':
    p.kind==='archer'||p.kind==='horseBow'||p.kind==='fireBow'?'bow':'blade'
  const claimed=p.claimed!==undefined
  const dye=p.side===0?p.captain??0:p.side===1?'enemy':'neutral'
  const frame=Math.floor(tick/9)%6,key=['grave',mode,hero,dye,frame,claimed].join('/')
  const old=cache.get(key)
  if(old)return old
  const g=canvas(30,32),c=deadLivery(dye)
  g.translate(15,24)
  oval(g,'#241b386e',0,0,9,3)
  if(mode==='dragon'){
    stamp(g,[
      'i..................i','si#..............#is','..is#..#######..#is.','...is##siiiiss##is..',
      '....#wiiisiiiiis#...','....#si###ii###i#...','.....#i###ii###s....','......#si###sis#....',
      '......#siisisis#....','.......#i#i#i##.....',
    ],-10,-9,c)
  }else if(mode==='giant'){
    for(let i=-1;i<=1;i++){
      stroke(g,ink,4,i*5-2,-1,i*5-4,-7,i*5,-11)
      stroke(g,c.i,2,i*5-2,-1,i*5-4,-7,i*5,-11)
    }
  }else{
    stroke(g,ink,3,-2,-1,2,-11)
    stroke(g,c.m,1,-2,-1,2,-11)
    if(mode==='bow'){
      stroke(g,ink,3,-2,-1,-5,-7,2,-11)
      stroke(g,gold,1,-2,-1,-5,-7,2,-11)
    }else stroke(g,gold,2,-2,-9,5,-7)
    stamp(g,['...#####....','..#iisii#...','.#s####is#..','.#s#i#i##...','..#isssi#...','...#s#s#....'],-6,-5,c)
  }
  if(hero){
    rect(g,ink,-5,-17,2,17)
    stamp(g,['ggggggggg','gbbbbbgg.','gbbgggbb.','gbbgggbb.','gbbbbbggg','ggggggg..'],-5,-16,c)
  }
  const y=-10+sin(frame*PI/3)*2-(hero?8:0)
  rect(g,claimed?'#ff774b':c.t,2,y,3,3)
  rect(g,white,3,y-1,1,3)
  cache.set(key,g.canvas)
  return g.canvas
}

function spire(g:Brush,c:Palette,x:number,y:number,h:number,r:number){
  oval(g,'#110c2988',x,y,r+3,4)
  rect(g,ink,x-r,y-h,r*2+1,h)
  rect(g,c.l,x-r+1,y-h+1,r*2-1,h-2)
  rect(g,c.m,x-r+2,y-h+1,2,h-3)
  rect(g,c.k,x+r-4,y-h+1,4,h-2)
  for(let i=0;i<h-10;i+=8){
    rect(g,ink,x-2,y-h+i+5,5,7)
    rect(g,c.t,x-1,y-h+i+6,3,5)
    rect(g,c.e,x-1,y-h+i+8,1,3)
  }
  for(let i=0;i<r+3;i++){
    const yy=y-h-(r+3-i)*2
    rect(g,ink,x-i-1,yy,i*2+3,3)
    rect(g,c.b,x-i,yy,i*2+1,2)
    rect(g,c.v,x-i,yy,1,2)
    rect(g,c.k,x+Math.round(i*.5),yy,Math.ceil(i*.5),2)
    if(i%4===3)rect(g,c.l,x-i,yy+1,i*2+1,1)
  }
  rect(g,gold,x-r-1,y-h-1,r*2+3,1)
  rect(g,gold,x-1,y-h-r*2-11,3,6)
  rect(g,c.e,x,y-h-r*2-13,1,4)
}
function lamp(g:Brush,c:Palette,x:number,y:number,a:number){
  rect(g,ink,x-2,y-4,5,5)
  oval(g,c.t+'50',x,y-7,6,6)
  rect(g,c.t,x-2,y-9,5,5)
  rect(g,c.e,x-1+sin(a),y-11+cos(a),3,6)
  rect(g,white,x,y-8,1,3)
  rect(g,c.e,x+2*sin(a),y-14+2*cos(a),1,2)
}

// The town square stays walkable. The belfry is planted on the far side
// of the main street so the procession can emerge under the bell.
export function necropolis(b:Bell,tick:number,still:boolean,blood=false){
  const root=b.id===0,rank=Math.min(b.level,3)
  const frame=still?0:Math.floor(tick/7)%8
  const dye=b.state==='bound'||b.state==='free'?b.captain??0:'enemy'
  const key=['bell',b.state,dye,root,rank,frame,blood].join('/')
  const old=cache.get(key)
  if(old)return old
  const g=canvas(236,232),a=frame*PI/4,rng=random(8301),c=deadLivery(dye)
  const free=b.state==='free',blight=b.state==='blight'
  g.translate(118,116)
  if(blood){
    c.e='#ffdb84'
    c.t='#ff5959'
    c.d='#912448'
    oval(g,'#ff385c32',13,-77,34+sin(a)*2,34)
    oval(g,'#a32548',13,-77,26,26)
    oval(g,'#e33346',13,-79,24,23)
    oval(g,'#ff7653',13,-81,21,20)
    for(let i=0;i<12;i++)rect(g,c.e+'7d',5+sin(i+a)*15,-95+i*2,15,1)
  }
  if(root){
    for(let i=11;i>0;i--)oval(g,free?'#8cad5555':'#2c254550',0,0,75+i*2,47+i)
    for(let i=0;i<650;i++){
      const r=Math.sqrt(rng()),t=rng()*tau
      oval(g,free?'#9eb56166':'#16102a4e',cos(t)*r*95,sin(t)*r*56,2+rng()*4,2)
    }
  }
  if(free){
    for(let j=0;j<90;j++){
      const x=rng()*180-90,y=rng()*112-56
      if(Math.abs(y)<15||Math.abs(x)<22)continue
      rect(g,'#517f36',x,y,1,4)
      rect(g,j%2?white:gold,x-1,y,3,2)
    }
    for(const s of [-1,1]){
      spire(g,c,s*17,-19,13,5)
      rect(g,white,s*17-1,-65,2,10)
      rect(g,white,s*17-4,-62,8,2)
    }
  }else{
    // A sick village first cracks open, then grows a second skyline.
    for(let i=0;i<24;i++){
      const v=i*tau/24,r=blight?48:85
      let x=0,y=-11
      for(let j=1;j<8;j++){
        const u=r*j/7*cos(v)+rng()*9-5,w=r*j/11*sin(v)+rng()*8-5
        stroke(g,'#1613308a',4,x,y,u,w)
        stroke(g,j<3?c.t:c.d,1,x,y,u,w)
        x=u;y=w
      }
      rect(g,c.e,x+cos(a+i)*3,y-4+sin(a+i)*4,1,3)
    }
    for(const s of [-1,1]){
      if(!blight){
        if(root||rank>1)spire(g,c,s*47,-21,20+rank*5,8)
        spire(g,c,s*24,-14,32,8)
        if(root){
          spire(g,c,s*65,16,18,6)
          for(let i=0;i<4;i++){
            const x=(25+i*7)*s,y=36+i%2*7
            stamp(g,['..###..','.#mml#.','#mlllk#','#mlklk#','#mlklk#','#mlklk#','#######'],x,y-6,c)
          }
        }
        lamp(g,c,s*31,23,a+s)
        lamp(g,c,s*63,-5,a-s)
        if(rank>2){
          spire(g,c,s*77,-13,21,6)
          stroke(g,gold,1,s*47,-53,s*61,-36,s*77,-42)
          for(let i=0;i<4;i++)lamp(g,c,s*(36+i*9),33+sin(a+i)*3,a+i)
        }
      }
      lamp(g,c,s*18,-9,a+s)
    }
  }
  const y=blight||free?-9:-19
  const h=blight||free?17:42
  for(let i=0;i<4;i++){
    rect(g,ink,-17+i,y-i*3,35-i*2,4)
    rect(g,c.m,-16+i,y-i*3,33-i*2,1)
    rect(g,c.l,-15+i,y-i*3+1,31-i*2,2)
  }
  if(!blight&&!free){
    rect(g,ink,-14,y-h,29,h-8)
    rect(g,c.k,-12,y-h,25,h-9)
    for(const s of [-1,1]){
      rect(g,c.l,s*11-2,y-h,5,h-8)
      rect(g,c.m,s*11-2,y-h,2,h-8)
      rect(g,gold,s*11-2,y-h+7,5,2)
      rect(g,gold,s*11-2,y-14,5,2)
      stroke(g,ink,5,s*13,y-h+3,s*17,y-h-7,s*15,y-h-18)
      stroke(g,c.i,3,s*13,y-h+3,s*17,y-h-7,s*15,y-h-18)
    }
    for(let i=0;i<16;i++){
      const w=18-i
      rect(g,ink,-w-1,y-h-i*2,2*w+3,3)
      rect(g,c.b,-w,y-h-i*2,2*w+1,2)
      rect(g,c.k,4,y-h-i*2,w-4,2)
      rect(g,i%3?c.v:gold,-w,y-h-i*2,2,2)
    }
    diadem(g,c,0,y-h-30)
    stamp(g,['..#######..','.#wwiiiii#.','#wiiiiisii#','#i###i###s#','#i#te##te##','#siis#iiss#','.#s#####s#.','..#i#i#i#..'], -5,y-h-14,c)
  }
  if(blight||free){
    for(const s of [-1,1])rect(g,ink,s*9-1,y-h-12,3,19)
    rect(g,ink,-11,y-h-13,23,3)
  }
  const yy=free?y-15:blight?y-h-10:y-h+3
  const swing=free?0:Math.round(sin(a)*3)
  if(!free){
    stroke(g,gold,1,0,yy,swing,yy+7)
    oval(g,c.t+'2a',swing,yy+16,12,15)
    oval(g,c.e,-swing,yy+23,3,3)
  }
  stamp(g,[
    '......#####......','.....#wgggo#.....','....#wgoggoo#....','...#wgoggggoo#...',
    '...#wggggggoo#...','..#wgoggggggoo#..','..#wgooogoogoo#..','..#wgo#ogo#goo#..',
    '..#wgoggggggoo#..','..#wgogoooggoo#..','.#wgoggggggggoo#.','#wwggggggggggooo#',
    '#oggggooooooooog#','.###############.',
  ],swing-8,free?yy-8:yy+6,c)
  cache.set(key,g.canvas)
  return g.canvas
}

function ring(g:Brush,x:number,y:number,r:number,color:string,w=2,start=0,end=tau,fill?:string){
  g.beginPath()
  if(fill&&end-start<tau)g.moveTo(x,y)
  g.ellipse(x,y,Math.max(1,r),Math.max(1,r*TILT),0,start,end)
  if(fill){
    g.closePath()
    g.fillStyle=fill
    g.fill()
  }
  g.strokeStyle=color
  g.lineWidth=w
  g.stroke()
}
function line(g:Brush,x:number,y:number,u:number,v:number,color:string,w:number){
  g.beginPath()
  g.moveTo(x,y)
  g.lineTo(u,v)
  g.lineWidth=w
  g.strokeStyle=color
  g.stroke()
}
function ghost(g:Brush,x:number,y:number,color:string,glow=true){
  if(glow)rect(g,color+'38',x-6,y-6,12,12)
  rect(g,color,x-2,y-4,5,9)
  rect(g,color,x-4,y-2,9,5)
  rect(g,ink,x-2,y,2,2)
  rect(g,ink,x+1,y,2,2)
  rect(g,white,x,y-4,2,2)
}
const sat=(x:number)=>clamp(x,0,1)
function ritual(g:Brush,q:RiteCue,tick:number,quiet:boolean,multiplayer:boolean,mouth?:Vec){
  const {kind:k,radius:r,ally}=q,t=tick-q.at
  const dx=q.tx-q.x,dy=(q.ty-q.y)*TILT
  const angle=Math.atan2(q.ty-q.y,dx),wind=t<q.wind,p=wind?t/q.wind:sat((t-q.wind)/Math.max(1,q.live))
  const dye=multiplayer&&ally?effectColor(q.captain):undefined
  const strong=ally?dye?.light??ice:mint,deep=ally?dye?.base??'#2695ff':'#14e09b'
  const edge=ally?dye?.light??'#89ccff':'#ff8456'
  const pull=k==='siphon'||k==='bind'||k==='recall'||k==='purify'||k==='return'
  g.save()
  if(ally&&wind&&(k==='sweep'||k==='beam'||k==='grasp'||k==='volley'||k==='crush'))g.globalAlpha=.45
  if(k==='beam'){
    if(!q.wind){
      line(g,0,-25,dx,dy-12,deep+'a0',9*(1-p))
      line(g,0,-25,dx,dy-12,white,3*(1-p))
    }else{
      // Only the moving head is dangerous. Leave room to cut across its wake.
      const s=sin(angle)*r,c=cos(angle)*r*TILT
      if(wind){
        g.beginPath()
        g.moveTo(s,-c)
        g.lineTo(dx+s,dy-c)
        g.lineTo(dx-s,dy+c)
        g.lineTo(-s,c)
        g.closePath()
        g.fillStyle=edge+'0d'
        g.fill()
        g.strokeStyle=edge
        g.lineWidth=2
        g.stroke()
        for(let i=0;i<9;i++){
          const d=(i+(quiet?0:p*3)%1)/9
          line(g,dx*d+s*.28,dy*d-c*.28,dx*d+cos(angle)*17,dy*d+sin(angle)*17*TILT,edge,3)
          line(g,dx*d-s*.28,dy*d+c*.28,dx*d+cos(angle)*17,dy*d+sin(angle)*17*TILT,edge,3)
        }
        ring(g,0,0,r*p,white,3)
        if(mouth){
          const w=3+9*p
          rect(g,deep+'aa',mouth.x-w,mouth.y-w,w*2,w*2)
          rect(g,strong,mouth.x-w*.6,mouth.y-w*.6,w*1.2,w*1.2)
          rect(g,white,mouth.x-3,mouth.y-3,6,6)
        }
      }else{
        ring(g,dx*p,dy*p,r,edge,3,0,tau,deep+'10')
        if(mouth){
          const x=dx*p,y=dy*p
          line(g,mouth.x,mouth.y,x,y,deep+'bd',14)
          line(g,mouth.x,mouth.y,x,y,strong,7)
          line(g,mouth.x,mouth.y,x,y,white,3)
          if(!quiet)for(let i=0;i<14;i++){
            const d=(p*7+i/14)%1,h=d*14*sin(i*3.61)
            rect(g,i%3?strong:deep,mouth.x*(1-d)+x*d+h,mouth.y*(1-d)+y*d+h,5,6)
          }
        }
        if(!quiet)for(let i=0;i<30;i++){
          const d=Math.max(0,p-i*.007)
          g.globalAlpha=1-i/30
          const x=dx*d+s*sin(i*5)*.8,y=dy*d-c*sin(i*5)*.8
          rect(g,i%3?strong:deep,x,y-10-i*.4,5,7+i%9)
        }
      }
    }
  }else if(k==='sweep'){
    const start=angle-1.39,end=angle+1.39
    if(wind){
      ring(g,0,0,r,edge+'c9',1.5,start,end,edge+'0d')
      ring(g,0,0,r*p,edge,2,start,end)
    }else{
      g.globalAlpha=1-p
      const lead=quiet?end:start+Math.min(1,p*1.7)*2.78,tail=Math.max(start,lead-2)
      ring(g,0,-8,r-3,deep,7,tail,lead)
      ring(g,0,-8,r,white,3,tail,lead)
    }
  }else if(pull){
    const color=k==='purify'?gold:strong
    if(p<1&&Math.hypot(dx,dy)<850){
      const h=k==='siphon'?16:54
      line(g,0,-11,dx,dy-12,color+'55',2)
      for(let i=0;i<(quiet?1:5);i++){
        const d=Math.max(0,p-i*.07)
        const x=dx*d,y=dy*d-h*sin(d*PI)-12
        if(i===0)ghost(g,x,y,color)
        else rect(g,color,x-2,y-2,4,4)
      }
    }
    g.globalAlpha=1-p
    ring(g,dx,dy,r*p,color,3)
    if(k==='return')for(let i=0;i<10;i++){
      rect(g,i%2?white:strong,dx+cos(i*1.7)*r*.6,dy-98*(1-p),3,90*(1-p))
    }
  }else{
    if(k==='volley'&&wind){
      const x=dx*p,y=dy*p-18*(1-p)-sin(p*PI)*30
      line(g,x-dx*.12,y-(dy+18-PI*30*cos(p*PI))*.12,x,y,ink,5)
      line(g,x-dx*.12,y-(dy+18-PI*30*cos(p*PI))*.12,x,y,strong,2)
      rect(g,white,x-2,y-2,4,4)
    }
    if(wind&&(k==='raise'||k==='build'||k==='curse'||k==='call')){
      line(g,0,-24,dx,dy-6,deep+'99',3)
      for(let i=1;i<8;i++){
        const d=(i+(quiet?0:p*5)%1)/8
        rect(g,strong,dx*d,dy*d-24+d*18,3,3)
      }
    }
    g.translate(dx,dy)
    const danger=k==='curse'||k==='crush'||k==='shock'||k==='grasp'||k==='volley'||k==='bite'
    const fire=k==='burn'||k==='sever', color=fire?'#ffac4d':k==='crown'?gold:strong
    if(wind){
      const c=danger?edge:color
      if(danger&&!ally){
        g.save()
        g.scale(1,TILT)
        dangerRim(g,r,1,p,(q.wind-t)/60)
        g.restore()
      }else{
        ring(g,0,0,r,c,2)
        ring(g,0,0,r,white,2,-PI/2,tau*p-PI/2)
        if(r>45)for(let i=0;i<8;i++){
          const a=i*PI/4,l=r-6
          rect(g,white,l*cos(a)-2,l*sin(a)*TILT-2,4,4)
        }
      }
      if(k==='build'||k==='raise'||k==='curse'){
        for(let i=0;i<(quiet?1:4);i++){
          const a=i*PI/2+(quiet?0:tau*p),l=r*(1-.12*p)
          ghost(g,l*cos(a),l*sin(a)*TILT-29*p,color)
        }
      }
    }else{
      g.globalAlpha=1-p
      if(k==='grasp'||k==='bite'){
        for(let i=-1;i<=1;i++){
          line(g,-10+i*7,-24,2+i*7,-4,color,3)
          rect(g,white,2+i*7,-4,3,4)
        }
      }else if(k==='fall'||k==='crush'||k==='sever'){
        ring(g,0,0,r*(.5+.5*p),k==='crush'?edge:color,3)
        if(k==='fall'&&r>100&&!quiet){
          // The tyrant hangs in the air for one last moment. The body
          // dissolves into the ground but the crown stays behind.
          const king=deadFigure('king',tick,{rank:3})
          const w=king.width*(1.8-p),h=king.height*1.8*(1-p)
          g.drawImage(king,-w/2,-h*.75-36*sin(PI*p),w,h)
          for(let i=0;i<18;i++){
            const x=sin(i*4.1)*p*r,y=-50+cos(i*4.1)*p*r*.6
            line(g,0,-39,x,y,i%2?mint+'80':white,3)
            if(i%3===0)ghost(g,x,y,mint)
          }
        }
        for(let i=0;i<(quiet?4:14);i++){
          const a=i*2.4,l=r*(i%3+3)*.2*p,x=l*cos(a),y=l*sin(a)*TILT
          if(k==='crush')line(g,x*.23,y*.23,x,y,ink,3)
          const h=quiet?0:sin(p*PI)*(i%4*6+23)
          line(g,x,y-h,x+cos(i+p*8)*7,y-h+sin(i+p*8)*7,i%3?white:plum,3)
        }
      }else{
        ring(g,0,0,r*(.32+.68*p),color,3)
        if(k==='ward')ring(g,0,-12,Math.min(r,48),strong,2,PI,2*PI)
        if(k==='crown'){
          g.save()
          g.translate(0,-62-p*39)
          g.scale(3,3)
          diadem(g,funeralColors(ally),0,0)
          g.restore()
        }
        const n=quiet?3:r>55?19:7
        for(let i=0;i<n;i++){
          const a=i*2.4,l=r*(i%3+3)*.16
          const x=l*cos(a),y=l*sin(a)*TILT-(quiet?0:p)*(n===19?90:35)
          if(i%4===0&&n===19&&!fire)ghost(g,x,y,color)
          else rect(g,i%3?color:white,x,y,3,fire||k==='curse'?16:7)
        }
      }
    }
  }
  g.restore()
}

function vow(g:Brush,view:UnlivingView,hero:Vec,time:number,quiet:boolean,mounted:boolean,tint:string){
  const v=view.crown,keeper=v.freed>v.raised
  const a=quiet?0:time/21
  const color=keeper?gold:tint
  g.save()
  g.translate(hero.x,hero.y*TILT)
  if(v.whisper){
    const x=v.whisper.x-hero.x,y=(v.whisper.y-hero.y)*TILT
    ring(g,x,y,17+2*sin(a),color,1.5)
    if(!quiet)for(let i=0;i<4;i++){
      const d=((time/116+i/4)%1)
      rect(g,color+'bd',x*d,y*d-sin(d*PI)*13,3,3)
    }
  }
  const y=(mounted?-68:-33)+sin(a)*2
  if(v.stage>=3)for(let i=0;i<v.stage-1;i++){
    const t=a+i*tau/(v.stage-1)
    const x=cos(t)*(10+v.stage*2),h=sin(t)*8-7
    if(!quiet)line(g,x,h,x-sin(t)*6,h+cos(t)*4,color+'77',3)
    rect(g,color,x-2,h-2,4,4)
    rect(g,white,x-1,h-1,2,2)
  }
  if(v.stage===1)ghost(g,0,y-4,color)
  else{
    const c=funeralColors(true)
    g.translate(0,Math.round(y))
    if(v.stage>=4){
      for(const s of [-1,1]){
        stroke(g,ink,4,4*s,-1,12*s,-5,17*s,-14)
        stroke(g,color,2,4*s,-1,12*s,-5,17*s,-14)
        if(v.stage===5)for(let i=0;i<3;i++){
          line(g,10*s,-5,(19+i*2)*s,-12+i*5,color,3)
          rect(g,white,(19+i*2)*s-1,-13+i*5,2,2)
        }
      }
    }
    if(v.stage>=3)g.scale(1.34,1.34)
    diadem(g,c,0,0)
  }
  g.restore()
  const w=v.wall
  if(!w)return
  const u=-sin(w.dir)*150,l=cos(w.dir)*150*TILT
  g.save()
  g.translate(w.x,w.y*TILT)
  g.globalAlpha=.82*sat((w.until-time)/21)
  line(g,-u,-l,u,l,ink,8)
  line(g,-u,-l,u,l,tint,4)
  for(let i=-10;i<=10;i++){
    const x=u*i/10,y=l*i/10
    const h=(quiet?1:sat((240-w.until+time-Math.abs(i))/10))*(27+cos(i)*7)
    line(g,x,y,x-4*cos(w.dir),y-h,ink,7)
    line(g,x,y,x-4*cos(w.dir),y-h,white,4)
    if(!(i%2))ghost(g,x-4*cos(w.dir),y-h,tint)
  }
  g.restore()
}

// The overlay is drawn before fog. Require local vision for either end of
// a spell, never advertise a remote battle through an empty patch of fog.
export function unlivingFX(g:Brush,f:Frame,side:Side,hero:Vec,ox:number,oy:number,z:number,time:number,quiet:boolean){
  const b=f.basin,j=b?.journey,v=j?.afterlife
  if(!b||!j||!v)return
  const seen=(p:Vec)=>visibility(f,side,p)===2
  const a=quiet?0:time/15
  g.save()
  g.translate(ox,oy)
  g.scale(z,z)
  g.imageSmoothingEnabled=false
  if(v.crown.stage&&f.heroes[0].hp&&f.heroes[0].slot<0)
    vow(g,v,hero,time,quiet,!!j.dragon.mounted,f.partner?effectColor(localSeat(f)).light:ice)
  if(v.relic&&seen(v.relic)){
    const p=v.relic
    g.save()
    g.translate(p.x,p.y*TILT)
    ring(g,0,0,19+sin(a)*2,gold,2,0,tau,'#ffb43f33')
    for(let i=0;i<7;i++){
      const t=a/4+i*tau/7
      rect(g,white,cos(t)*14,sin(t)*7-6-i*4,2,4)
    }
    g.translate(0,-13+sin(a)*3)
    g.scale(2,2)
    diadem(g,funeralColors(false),0,0)
    g.restore()
  }
  for(const m of b.creatures){
    const d=m.undead
    if(!m.hp||!d||!seen(m))continue
    if(v.blood&&d.role==='wagon'){
      const trail=cos(m.dir)<0?1:-1
      for(let i=0;i<7;i++){
        const t=(a*.3+i/7)%1
        rect(g,i%2?'#ff6c56':'#ffce73',m.x+trail*(35+t*29),m.y*TILT-28-t*24+sin(i*6.8)*7,4,6)
      }
    }
    if(d.role==='standard'||d.role==='anchor'){
      const id=d.role==='standard'?d.leader:v.king
      const k=id!==undefined&&b.creatures.find(p=>p.id===id&&p.hp)
      if(k&&seen(k)&&Math.hypot(k.x-m.x,k.y-m.y)<565){
        const x=k.x-m.x,y=(k.y-m.y)*TILT
        for(let i=0;i<22;i++){
          const t=(i+(a/6)%1)/22
          rect(g,i%3?mint+'99':white,m.x+t*x,m.y*TILT+t*y-19-13*sin(t*PI),3,3)
        }
      }else if(d.role==='anchor'&&v.rebirth!==undefined){
        const t=sat(1-(v.rebirth-time)/(29*60))
        ring(g,m.x,m.y*TILT,42,mint,3,-PI/2,t*tau-PI/2)
        ghost(g,m.x+cos(a)*28,m.y*TILT-29+sin(a)*11,mint)
      }
    }
  }
  for(const q of v.cues){
    if(time<q.at||time>=q.at+q.wind+q.live||(!seen(q)&&!seen({x:q.tx,y:q.ty})))continue
    if(q.kind==='claim'&&q.wind&&!v.bells.some(t=>t.x===q.x&&t.y===q.y&&(t.siege??0)>=f.tick-q.at))continue
    let mouth:Vec|undefined
    if(q.source!==undefined&&q.kind==='beam'){
      const dragon=(q.ally?v.allies:b.creatures).find(m=>m.id===q.source&&m.hp)
      if(dragon&&seen(dragon)){
        const jaw=hollowJaw(dragon,time,quiet)
        mouth={x:dragon.x-q.x+jaw.x,y:(dragon.y-q.y)*TILT+jaw.y}
      }
    }
    g.save()
    g.translate(q.x,q.y*TILT)
    ritual(g,q,time,quiet,!!f.partner,mouth)
    g.restore()
  }
  g.restore()
}
