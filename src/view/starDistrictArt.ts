import type { NetworkTown } from '../game/starNetwork'
import { TILT } from '../game/model'
import { villageSites } from '../game/starStreet'
import { canvas, oval, random, rect, type Brush } from './art'
import { crop } from './moonArt'
import { line, rock } from './streetLand'
import { caseOfTools, ingot } from './starCargo'

const {abs,sin,cos,floor,round,PI,max,min}=Math
const ink='#251c35',iron='#4e465a',wood='#9e4d29',bronze='#db7932',gold='#f9bd58',light='#fff1ab'

// All offsets below are world x and already-projected y. Leave the old
// highway visible as it enters the east/west lane at both ends of town.
export function localGround(t:NetworkTown,royal:boolean){
  const orchard=t.role==='orchard',rand=random(orchard?474:829)
  const g=canvas(1280,800)
  g.scale(2,2)
  g.translate(320,214)
  const greens=orchard?['#7ea749','#95bc56','#91b355','#729749']:['#919655','#928755','#a9a166','#8c9454']
  for(let y=-180;y<166;y+=3)for(let x=-298;x<299;x+=3){
    const edge=Math.hypot(x/290,(y+5)/162)+sin(x*.077+y*.14)*.026+rand()*.09
    if(edge>=1.08)continue
    g.globalAlpha=min(.96,(1.08-edge)*6)
    const shade=floor(1.5+rand()+cos(x*.041-y*.05)*.66+sin(y*.09)*.66)
    rect(g,greens[shade],x,y,4,4)
  }
  g.globalAlpha=1
  for(let i=0;i<170;i++){
    const x=rand()*554-277,y=rand()*303-165
    if(Math.hypot(x/272,(y+7)/153)>.96)continue
    if(orchard){
      for(let j=0;j<7;j++){
        const q=x+rand()*12,u=y+rand()*7
        rect(g,'#40552a84',q,u,2,3)
        rect(g,j>3?'#afce68':j%2?'#fff7dc':'#ed9cc1',q,u-2,2,2)
      }
    }else if(i%4)rock(g,x,y,2+rand()*2)
    else oval(g,'#39324042',x,y,10,4)
  }
  // Stamp the Moonwell pavers inside curved ruts. The lane itself widens
  // into a forecourt, with short branches to the doors and the loading bay.
  const lane=(x:number)=>orchard?min(24,max(0,x*.118)):0
  const path=new Path2D()
  path.ellipse(0,0,79,53,0,0,PI*2)
  for(let x=-279;x<279;x+=4){
    const y=lane(x),r=(25+sin(x*.08)*2+rand()*4)*min(1,(282-abs(x))/34)
    path.rect(x,y-r,5,2*r)
  }
  for(const p of Object.values(villageSites)){
    if(p===villageSites.workshop&&!t.job&&!t.built.includes('foundry')&&!t.built.includes('clinic'))continue
    path.rect(p.x-23,p.y*TILT,46,85)
  }
  path.rect(-21,0,42,91)
  path.ellipse(0,91,37,18,0,0,PI*2)
  for(let x=-95;x<95;x+=3){
    const y=86+sin(x*.03)*5,r=(14+rand()*5)*min(1,(96-abs(x))/21)
    path.rect(x,y-r,4,2*r)
  }
  g.save()
  g.clip(path)
  const tile=crop('paving',royal?1:0)
  rect(g,orchard?'#d9aa69':'#aa8c76',-270,-72,540,205)
  if(tile){
    g.globalAlpha=royal?.98:orchard?.38:.87
    for(let x=-288;x<260;x+=144)for(let y=-80;y<125;y+=136)
      g.drawImage(tile,x,y,144,136)
  }
  g.restore()
  for(let i=0;i<420;i++){
    const x=rand()*560-280,y=lane(x)+(i%2?1:-1)*(25+rand()*8)
    if(abs(x)<74||x>125&&x<201&&i%2===0||x<-130&&x>-183&&i%2===0)continue
    rect(g,i%3?'#fff4bd96':'#65493781',x,y,1+rand()*5,2)
  }
  const medallion=crop('paving',royal?3:2)
  if(medallion)g.drawImage(medallion,-54,-33,108,66)
  if(!orchard){
    for(let i=0;i<16;i++)rock(g,-196+rand()*94,109-rand()*28,4+rand()*6)
    for(let i=0;i<6;i++)ingot(g,-100-i%3*14,106-floor(i/3)*6)
  }
  if(t.tech.includes('rivets')){
    for(const side of [-1,1])for(let i=0;i<13;i++){
      const x=side*(48+i*14),y=lane(x)+32
      rect(g,ink,x-6,y,13,7)
      rect(g,iron,x-5,y+1,11,5)
      rect(g,'#b5d1df',x-5,y+1,11,1)
      rect(g,gold,x-1,y+2,3,3)
    }
  }
  if(t.tech.includes('flow')){
    for(const side of [-1,1])for(let i=0;i<230;i++){
      const x=side*i,y=133+sin(i*.018)*9
      for(const [k,c] of ['#403852','#c7af8a','#036290','#18bcce'].entries())
        rect(g,c,x,y+k*2,2,15-4*k)
      if(i%14<6)rect(g,'#bcf8ff',x,y+5,2,2)
    }
    const bridge=crop('river',0)
    if(bridge)g.drawImage(bridge,-28,126,56,22)
  }
  for(const p of Object.values(villageSites)){
    if(p===villageSites.workshop&&!t.built.includes('foundry')&&!t.built.includes('clinic')&&
      t.job?.kind!=='foundry'&&t.job?.kind!=='clinic')continue
    const x=p.x,y=p.y*TILT,w=p.w+11
    oval(g,'#29172e4c',x+6,y-2,w+4,16)
    oval(g,'#27173564',x,y-3,w,10)
  }
  return g.canvas
}

const art=new Map<string,HTMLCanvasElement>()
function asset(key:string,w:number,h:number,draw:(g:Brush)=>void){
  let image=art.get(key)
  if(!image){
    const g=canvas(w,h)
    g.translate(w/2,h-1)
    draw(g)
    image=g.canvas
    art.set(key,image)
  }
  return image
}

// Small groups of leaves make one canopy. The fruit is only grafted onto
// the outer sunlit branches, away from the dark central cleft.
export function appleTree(graft:boolean,seed:number){
  return asset('bough'+graft+seed,82,97,g=>{
    const rand=random(seed*73+222)
    oval(g,'#36213a5c',2,-5,30,5)
    for(const side of [-1,1])for(let i=0;i<3;i++){
      const s=side*(i+1)
      line(g,'#432437',s*3-3,-7,s-3,-37,6)
      line(g,wood,s*3-2,-9,s-2,-38,3)
      line(g,bronze,s-2,-10,s-3,-37)
      line(g,'#542538',-2,-19,s*7-2,-51,5)
    }
    for(const [x,y,r] of [[0,-40,21],[-16,-40,17],[19,-43,15],[3,-57,22],[-19,-56,17],[18,-58,16],[0,-72,19]]){
      oval(g,'#1b3342',x,y,r+2,r-2)
      oval(g,'#235245',x-1,y-3,r+1,r-2)
      for(let i=0;i<85;i++){
        const a=rand()*PI*2,d=Math.sqrt(rand())*(r-1)
        const h=cos(a)*d,v=sin(a)*d*.79,u=x+h,b=y+v-4
        const level=min(4,max(0,floor(2.15-(h+v)*.11+rand()*1.6-.8)))
        oval(g,['#174744','#176553','#338247','#66a83f','#b2d74b'][level],u,b,3,2)
        if(level>2)rect(g,'#deeb82',u-1,b-2,2,1)
      }
      for(let i=0;i<(graft?4:2);i++){
        const u=x+rand()*20-10,b=y+rand()*10-4
        oval(g,'#62323a',u,b,3,3)
        oval(g,graft?'#bd4e94':'#db4226',u,b-1,2,2)
        rect(g,graft?'#ffcbe9':'#ffb33a',u-1,b-3,2,2)
        rect(g,'#f9ffc3',u-1,b-3,1,1)
      }
    }
  })
}

function girder(g:Brush,x:number,y:number,u:number,v:number){
  line(g,ink,x-3,y-3,u-3,v-3,7)
  line(g,wood,x-2,y-2,u-2,v-2,5)
  line(g,bronze,x-2,y-2,u-2,v-2,2)
  for(const [a,b] of [[x,y],[u,v]]){
    rect(g,ink,a-2,b-2,5,5)
    rect(g,gold,a-1,b-1,3,3)
    rect(g,light,a-1,b-1,1,1)
  }
}

export function depot(royal:boolean){
  return asset('depot'+royal,100,76,g=>{
    oval(g,'#281b355c',0,-5,48,5)
    girder(g,17,-9,17,-68)
    girder(g,17,-42,-5,-60)
    girder(g,-33,-60,33,-60)
    for(let j=0;j<6;j++){
      oval(g,ink,22,-41+j*3,6,4)
      oval(g,j%2?bronze:gold,22,-41+j*3,5,3)
    }
    for(const x of [-30,-27])rect(g,ink,x,-57,1,29)
    for(const d of [-1,1])line(g,iron,-28,-31,-28+d*10,-24,2)
    caseOfTools(g,-29,-15)
    caseOfTools(g,-20,-15)
    rect(g,ink,-40,-17,30,3)
    rect(g,bronze,-39,-17,28,1)
    for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)caseOfTools(g,2+i*12+j*6,-6-j*10)
    for(const i of [0,1,2])ingot(g,-4,-5-5*i)
    rect(g,ink,14,-73,4,10)
    for(let i=0;i<19;i++){
      const y=-72+round(sin(i*.45))
      rect(g,ink,17+i,y,1,10)
      rect(g,royal?'#2e6fdf':'#743d9e',17+i,y+1,1,7)
      rect(g,gold,17+i,y+8,1,1)
    }
  })
}

export function foundry(royal:boolean){
  return asset('furnace'+royal,110,101,g=>{
    oval(g,'#2016345e',0,-6,53,6)
    const stone=royal?['#343352','#706a94','#b7bccb','#e9e8df']:['#372235','#784039','#ae5740','#df8551']
    const bricks=(x:number,y:number,w:number,h:number)=>{
      rect(g,ink,x-2,y-2,w+4,h+4)
      for(let j=0;j<h;j+=5)for(let i=0;i<w;i++){
        const k=(i+(j%2)*6)%12
        rect(g,stone[k===0?0:i>w*.72?1:2],x+i,y+j,1,4)
        if(k!==0)rect(g,stone[i>w*.72?2:3],x+i,y+j,1,1)
      }
    }
    for(const [x,y] of [[-28,-93],[8,-78]]){
      bricks(x,y,17,55)
      for(const b of [0,18,33]){
        rect(g,ink,x-4,y+b-2,25,7)
        rect(g,iron,x-3,y+b-1,23,4)
        rect(g,bronze,x-3,y+b-1,23,1)
        rect(g,gold,x-1,y+b,3,2)
      }
    }
    bricks(-42,-43,83,35)
    for(let i=22;i>=0;i--){
      const x=-47+i,y=-45-i
      rect(g,ink,x,y,95-2*i,1)
      rect(g,i%6===0?'#deb56d':i%6===1?'#2a233f':royal?'#28609e':'#594963',x+2,y,91-2*i,1)
      for(let j=0;j<6;j++)rect(g,'#e5ad58',x+2+round(j*(89-2*i)/5),y,2,1)
    }
    for(const x of [-32,0,32]){
      rect(g,ink,x-3,-47,7,41)
      rect(g,wood,x-2,-46,5,39)
      rect(g,gold,x-1,-46,1,38)
    }
    for(let i=-14;i<=14;i++){
      const top=-25-round(Math.sqrt(196-i*i))
      rect(g,ink,i-15,top,1,-5-top)
      rect(g,bronze,i-15,top+1,1,3)
      if(abs(i)>11)continue
      rect(g,'#7b2533',i-15,top+6,1,-13-top)
      rect(g,'#f96324',i-15,-21+round(4*sin(i)),1,9)
      rect(g,'#ffe050',i-15,-14+round(2*cos(i)),1,6)
    }
    for(const x of [9,21])rect(g,ink,x,-34,6,16)
    for(const x of [10,22])rect(g,'#ff9840',x,-33,3,13)
    for(let i=0;i<4;i++)ingot(g,27+(i%2)*8,-5-i*5)
    rect(g,ink,-34,-8,36,6)
    rect(g,bronze,-33,-8,34,2)
  })
}
