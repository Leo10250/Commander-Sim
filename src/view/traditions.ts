import type { Frame, Vec } from '../game/model'
import { visibility } from '../game/vision'
import { canvas, oval, rect, stamp, type Brush } from './art'

const ink='#261f37', cream='#fffbd5', sun='#ffc047', glow='#ff7327'
const stone='#48506a', silver='#b3cfe0', green='#247454'
const sides=[-1,1]

// A cast-iron brazier with two flues. Hot iron shines through the grate.
function furnace(g:Brush){
  oval(g,'#29182d6b',0,1,20,5)
  for(const s of sides){
    const x=12*s
    rect(g,ink,x-4,-32,9,32)
    for(let y=-31;y<0;y+=3){
      rect(g,'#853945',x-3,y,7,2)
      rect(g,'#d25d39',x-3,y,y%2?5:3,2)
      rect(g,'#f7933e',x-3,y,1,2)
    }
    for(const y of [-33,-28,-19,-10]){
      rect(g,ink,x-5,y,11,4)
      rect(g,stone,x-4,y+1,9,2)
      rect(g,silver,x-4,y+1,5,1)
      rect(g,sun,x-2,y+2,1,1)
    }
    rect(g,glow,x-3,-33,7,1)
  }
  rect(g,ink,-16,-16,33,18)
  rect(g,stone,-15,-15,31,15)
  for(const y of [-15,-2]){
    rect(g,ink,-18,y,37,5)
    rect(g,'#b55631',-17,y+1,35,3)
    rect(g,sun,-17,y+1,34,1)
    for(let x=-15;x<16;x+=6)rect(g,cream,x,y+2,1,1)
  }
  for(let x=-13;x<=13;x+=26){
    rect(g,silver,x-1,-10,3,8)
    rect(g,'#627686',x,-10,2,8)
  }
  rect(g,ink,-9,-11,19,9)
  // A gilded badge rising between the flues, the twin sword hilts
  // fixed to the same crossbar as the vents.
  for(let j=-10;j<=10;j++){
    const n=11-Math.abs(j)
    rect(g,ink,-n-1,j-20,2*n+3,1)
    rect(g,j<0?cream:sun,-n,j-20,2*n+1,1)
    if(n>1)rect(g,j<0?'#93243b':'#631c3a',1-n,j-20,2*n-1,1)
  }
  for(const s of sides){
    g.save()
    g.scale(s,1)
    for(const border of [true,false]){
      const blade=(x:number,y:number,size:number,c:string)=>{
        if(border)rect(g,ink,x-1,y-1,size+2,size+2)
        else rect(g,c,x,y,size,size)
      }
      for(let j=0;j<18;j++){
        const size=j<3?j+1:j<13?3:2
        blade(8-j,j-30,size,j<13?silver:'#ad592d')
        if(!border && j<13)rect(g,cream,8-j,j-30,1,2)
      }
      for(let j=-3;j<=3;j++)blade(j-5,j-17,2,sun)
      blade(-10,-14,3,sun)
    }
    g.restore()
  }
  oval(g,ink,0,-20,3,3)
  oval(g,glow,0,-20,2,2)
  rect(g,cream,-1,-21,2,2)
}

function kindle(g:Brush,time:number){
  const pulse=Math.sin(time*.144)
  for(const s of sides){
    const x=s*12
    oval(g,'#ff621330',x,-34,11,9)
    for(let i=-3;i<=3;i++){
      const h=Math.round(6+2*Math.cos((i+time*.024)*4.3+s)-Math.abs(i))
      rect(g,'#ff4628',x+i,-33-h,1,h)
      rect(g,'#ffb42c',x+i,-33-h*.7,1,h*.7)
      rect(g,cream,x+i,-33-h*.4,1,h*.4)
    }
    for(let i=0;i<6;i++){
      const age=((time+i*17+(s+1)*19)%82)/82
      rect(g,i%2?sun:cream,x+Math.cos(4*age+i*3)*4+age*6,-36-age*17,1,age<.35?2:1)
    }
  }
  oval(g,'#ff68312a',0,-5,14+pulse,9)
  for(let i=-7;i<=7;i++){
    if(i%4===0)continue
    const h=Math.round(5+Math.sin(time*.21+i*7)*1.3)
    rect(g,'#ff6222',i,-3-h,1,h)
    rect(g,sun,i,-3-h*.72,1,h*.72)
    rect(g,cream,i,-3-h*.4,1,h*.4)
  }
}

function sanctuary(g:Brush){
  oval(g,'#193e3666',0,0,23,7)
  // A flowering bough shelters the garden well.
  for(const s of sides){
    for(let j=0;j<18;j++){
      const x=s*(9+Math.sin(j*.23)*3)
      rect(g,ink,x-3,-7-j,6,2)
      rect(g,'#8d4836',x-2,-7-j,4,2)
      rect(g,'#d58c42',x-1,-7-j,1,2)
    }
    for(let j=-2;j<6;j++){
      const x=s*(13+j),y=-4-Math.round(5*Math.abs(Math.sin(j*1.2)))
      oval(g,'#114435',x,-5,4,5)
      oval(g,'#57b748',x,y,3,2)
      rect(g,'#bde35b',x-1,y-1,2,1)
    }
  }
  for(const [x,y,r] of [[-13,-19,7],[13,-19,7],[-8,-24,9],[8,-24,9],[0,-28,9]]){
    oval(g,'#45283d',x,y,r+1,r)
    oval(g,'#b53c64',x,y,r,r-1)
    oval(g,'#f5829b',x,y-2,r-1,r-2)
    oval(g,'#ffc2b9',x-1,y-4,r-3,3)
    for(let i=0;i<6;i++){
      rect(g,cream,x-5+(i*7)%11,y-5+(i*13)%7,2,1)
      rect(g,'#ffabc4',x-5+(i*3)%11,y+i%3,2,2)
    }
  }
  for(let i=0;i<15;i++){
    const h=14-Math.round(Math.abs(i-7)*.78)
    rect(g,ink,i-7,-27,1,h+2)
    rect(g,i<4||i>10?'#199474':green,i-7,-26,1,h)
    rect(g,sun,i-7,-26+h,1,1)
  }
  rect(g,sun,-9,-28,19,2)
  rect(g,cream,-9,-28,19,1)
  stamp(g,['..www..','..www..','wwwwwww','wwwwwww','wwwwwww','..www..','..www..'],-3,-24,{w:cream})
  for(const y of [1,-2]){
    oval(g,ink,0,y,14,5)
    oval(g,'#849ab0',0,y,13,4)
    oval(g,'#fff5d4',0,y-1,13,3)
  }
  oval(g,'#167879',0,-3,11,3)
  oval(g,'#4be5c9',0,-3,9,2)
  for(const s of sides)for(let i=0;i<4;i++){
    const x=s*(12+i*3),y=-5+Math.round(1.5*Math.sin(i*2))
    oval(g,'#68b340',x,y+2,3,2)
    rect(g,'#ff879d',x-1,y-1,3,3)
    rect(g,cream,x,y-1,1,2)
  }
}

function petals(g:Brush,time:number){
  const pulse=Math.sin(time*.078)
  oval(g,'#99ffca47',0,-7,11+pulse*2,9)
  rect(g,'#b6fff8',-6+pulse*2,-3,6,1)
  stamp(g,[
    '.....w.....','....wpw....','.w..wpw..w.','..wpwpwpw..',
    '..wpppppw..','...wyyyw...','ggggggggggg','.ggggggggg.'
  ],-5,-11+pulse*.6,{p:'#ff9caf',y:sun,w:cream,g:green})
  for(let i=0;i<14;i++){
    const t=(i*47+time)%169/169
    const x=(i%2?15:-15)+Math.sin(i*13+t*6)*7+t*5
    const y=-31+Math.sin(i*4)*7+32*t
    rect(g,i%3?'#ffe1ca':'#ff86a6',x,y,2,t>.55?1:2)
  }
}

// Place each landmark just outside the north-east roofs as towns grow.
// The banner, the road out of town and the combat lane remain unobstructed.
let iron:HTMLCanvasElement|undefined, garden:HTMLCanvasElement|undefined
function art(forge:boolean){
  const g=canvas(56,56)
  g.translate(28,46)
  if(forge)furnace(g)
  else sanctuary(g)
  return g.canvas
}

export function traditions(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,quiet:boolean){
  if(z<.27)return
  const townships=f.basin?.frontier?.towns
  if(!townships)return
  const hero=screen(f.heroes[0])
  for(const town of townships){
    if(town.salvage && visibility(f,0,town.salvage)===2){
      const p=screen(town.salvage)
      g.save();g.translate(Math.round(p.x),Math.round(p.y));g.scale(z,z)
      oval(g,'#24122a66',1,1,19,6)
      rect(g,ink,-15,-21,30,22);rect(g,'#77413c',-13,-18,26,17)
      rect(g,sun,-13,-19,26,4);rect(g,'#f3854f',-13,-14,26,2)
      for(const i of sides)rect(g,cream,i*10-1,-19,3,17)
      rect(g,'#71ffae',-2,-15,4,12);rect(g,'#71ffae',-6,-11,12,4)
      for(let i=0;i<8;i++){
        const t=quiet?i*6:(f.tick+i*17)%53
        rect(g,'#a2ffda',Math.sin(i*3.82)*19,-6-t*.72,2,3)
      }
      g.restore()
    }
    if(town.sanctuary && !town.orcs && town.owner!==1 && visibility(f,0,town)===2){
      const p=screen(town)
      g.save();g.translate(Math.round(p.x-78*z),Math.round(p.y+58*z));g.scale(z,z)
      oval(g,'#24122a66',0,1,33,7)
      rect(g,ink,-24,-23,48,24);rect(g,'#428462',-21,-23,42,21)
      rect(g,ink,-6,-14,12,14)
      for(let i=0;i<12;i++){
        const w=8+i*2
        rect(g,ink,-w-2,-43+2*i,2*w+4,4)
        rect(g,i%4===0?'#ffe8a3':'#fff9e0',-w,-43+2*i,w*2,2)
      }
      rect(g,'#db3857',-3,-40,6,16);rect(g,'#db3857',-8,-35,16,6)
      for(const i of sides){
        oval(g,green,i*22,-5,13,8)
        for(let n=0;n<9;n++)rect(g,n%2?'#ff94a1':cream,(15+n%4*5)*i,-6-n%3*4,3,3)
      }
      for(let i=0;i<9;i++)rect(g,'#afffa8',Math.sin(4*i)*40,-(quiet?i*5:(f.tick/2+i*21)%66),2,3)
      g.restore()
    }
    const forge=town.culture==='forge'
    if(!forge && town.culture!=='orchard' || town.orcs || town.scorched || visibility(f,0,town)!==2)continue
    const p=screen(town),x=p.x+z*[114,150,176,190,204][town.rank],y=p.y-z*[36,46,54,60,72][town.rank]
    if(x< -55*z || y< -15*z || x>innerWidth+55*z || y>innerHeight+112*z)continue
    const time=quiet ? 8 : Math.floor(f.tick/3)*3+town.id*47
    g.save()
    g.translate(Math.round(x),Math.round(y))
    g.scale(2*z,2*z)
    g.imageSmoothingEnabled=false
    if(Math.abs(hero.x-x)<58*z && hero.y-y<40*z && hero.y-y>-102*z)g.globalAlpha*=.33
    else if(town.danger)g.globalAlpha*=.8
    g.drawImage(forge ? iron??=art(true) : garden??=art(false),-28,-46)
    if(forge)kindle(g,time)
    else petals(g,time)
    g.restore()
  }
}
