import { atlas, BANK, CROSSINGS, crossingWidth } from '../game/atlas'
import { landmarks } from '../game/landscape'
import { MID, TILT } from '../game/model'
import { oval, rect, type FillBrush } from './art'
import { palette, region } from './regions'

type Project=(n:number)=>number
// Paint all shoulders together, then all wheel ruts. A later road should
// never cut a green stripe through a junction or cover another road's edge.
export function roadbed(g:FillBrush,X:Project,Y:Project,r:()=>number){
  const samples:number[][]=[]
  for(const trail of atlas.trails){
    const width=trail.radius*.78
    for(let i=1;i<trail.points.length;i++){
      const a=trail.points[i-1],b=trail.points[i],dx=b.x-a.x,dy=b.y-a.y
      const d=Math.hypot(dx,dy)
      if(d<1)continue
      for(let j=0;j<d;j+=4){
        const x=a.x+j*dx/d,y=a.y+j*dy/d
        samples.push([X(x),Y(y),width,-dy/d,dx/d])
      }
    }
  }
  for(const [x,y,w] of samples)oval(g,'#79502b37',x,y,w+1+r()*3,(w+3)*TILT)
  for(const [x,y,w] of samples)oval(g,'#b38751',x,y,w+r()*2,w*TILT+1)
  for(const [x,y,w] of samples)oval(g,'#d2a765',x,y,w-.3,(w-.4)*TILT)
  for(const [x,y,w] of samples)oval(g,'#e5bd79',x,y,w-2,(w-2)*TILT)
  for(const [x,y,w,dx,dy] of samples){
    if(r()<.28){
      const d=(r()-.5)*1.75*w
      rect(g,r()<.32?'#fbe3a1':'#b1834b88',x+dx*d,y+dy*d*TILT,1+r()*2.9,1)
    }
    for(const s of [-1,1]){
      const d=s*(w*.46)
      if(r()<.73)oval(g,'#b47f4654',x+d*dx,y+d*dy*TILT,1.6,.98)
      if(r()<.18)rect(g,'#ffde9a',x+d*dx,y+d*dy*TILT-1,2,1)
      if(r()<.15)rect(g,'#ffda8a',x+dx*s*w,y+dy*s*w*TILT,2+r()*2,1)
    }
  }
  // Tufts in the verges, with occasional white clover.
  for(const [x,y,w,dx,dy] of samples){
    if(r()>.13)continue
    const k=(r()<.5?-1:1)*(w+3+r()*4),u=x+k*dx,v=y+k*dy*TILT
    rect(g,'#79643266',u-1,v,5,1)
    rect(g,'#7a9538',u,v-1,3,1)
    rect(g,r()<.18?'#fff7cc':'#b6c958',u+1,v-2,1,2)
  }
  // Dressed sandstone on the forge approach, progressively lost to dirt.
  for(const forge of atlas.sites.slice(4,6)){
    const x=X(forge.x),y=Y(forge.y)
    for(const side of [-1,1])for(let j=-3;j<=3;j++){
      for(let i=22;i<122;i+=6){
        if(r()<(i-66)/54)continue
        const px=x+(i+j%2*3)*side,py=y+j*2
        rect(g,'#a8784f',px,py,6,2)
        rect(g,r()<.5?'#c69462':'#d9ad7e',px,py,5,1)
      }
    }
  }
}

// In a living forest the large canopies are depth-aware sprites. Only
// low bracken, leaf litter, mineral seams and saplings are baked into dirt.
export function brush(g:FillBrush,x:number,y:number,r:()=>number,kind:ReturnType<typeof region>){
  const shade=kind==='fen'?'#23465b':kind==='taiga'?'#477682':kind==='badlands'?'#954234':'#366641'
  const mid=kind==='fen'?'#42a794':kind==='taiga'?'#7ab0ae':kind==='badlands'?'#cd7739':'#69993b'
  const light=kind==='orchard'?'#ed9992':kind==='fen'?'#87edc7':kind==='taiga'?'#e3fff5':kind==='badlands'?'#ffa545':'#aed554'
  const size=2+r()*4
  oval(g,'#19393463',x-1,y,size*1.4,size*.54)
  for(let i=0;i<4;i++){
    const px=x+r()*size*2-size,py=y-r()*5
    oval(g,shade,px,py,size*.7,3)
    oval(g,mid,px+1,py-1,size*.6,2)
    rect(g,light,px,py-3,r()*3+1,1)
  }
  if(kind==='fen'||kind==='orchard'){
    rect(g,kind==='fen'?'#55e8f0':'#ffc4c7',x+3,y-3,2,2)
    rect(g,kind==='fen'?'#8a84d7':'#eb719c',x-3,y-5,3,2)
  }
}
export function undergrowth(g:FillBrush,X:Project,Y:Project,r:()=>number){
  for(const o of landmarks()){
    const x=X(o.x),y=Y(o.y),rad=o.r*.41,p=palette(o.x,o.y)
    oval(g,p.shade+'a3',x-3,y,rad*1.5,rad*.86)
    oval(g,'#16253760',x-6,y+1,rad*1.23,rad*.75)
    for(let j=0;j<23;j++){
      const a=r()*Math.PI*2,d=rad*(1+r()*.64)
      const u=x+Math.cos(a)*d,v=y+Math.sin(a)*d*TILT
      const w=r()*3+1
      rect(g,p.shade,u,v,w+1,2)
      rect(g,o.kind==='rock'?'#c4b098':p.colors[3],u+1,v-1,w,1)
    }
  }
}

export function embankments(g:FillBrush,X:Project,Y:Project,r:()=>number){
  const x=X(MID.x),w=X(MID.x+BANK)-x
  for(const cross of CROSSINGS){
    const y=Y(cross),h=Y(cross+crossingWidth(cross))-y
    const stone=crossingWidth(cross)!==64
    for(const side of [-1,1]){
      const start=x+side*(w+10)
      for(let j=0;j<=26;j++){
        const a=j/26,k=Math.round(h*(1-a)**2*.84+9)
        const u=start+side*j
        rect(g,'#c49150',u,y-k,1,k*2)
        rect(g,'#e5bd79',u,y-k+2,1,k*2-4)
        if(j%4===1)rect(g,'#ffdf99',u,y+r()*k-k/2,1,2)
        if(r()>.26)for(const i of [-1,1])rect(g,'#bf9252',u,y+i*5,1,1)
      }
    }
    if(!stone)continue
    // The broad crossings have heavy masonry. Only plank spans can fall.
    for(let j=-h;j<h;j+=5){
      const left=x-w-13
      rect(g,'#695562',left,y+j,2*w+26,5)
      for(let i=left;i<x+w+13;){
        const width=Math.min(i===left&&j%2?5:11,x+w+13-i)
        rect(g,r()<.5?'#ab9391':'#b9a298',i,y+j,width-1,4)
        rect(g,'#d7c1aa',i,y+j,width-1,1)
        i+=width
      }
    }
    for(const s of [-1,1])for(let j=-w-13;j<w+13;j+=9){
      rect(g,'#403e53',x+j,y+s*h-5,9,7)
      rect(g,'#867884',x+j,y+s*h-5,8,5)
      rect(g,'#e0ccae',x+j,y+s*h-6,8,2)
    }
  }
}
