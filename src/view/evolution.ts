import { Container, Sprite, Texture } from 'pixi.js'
import { CAMPS, SIDES, TILT, type Side, type Vec } from '../game/model'
import { keyVillage } from '../game/map'
import type { BasinView } from '../game/content'
import { canvas, oval, random, rect, type Brush } from './art'
import { roads } from './basinTerrain'

const span=325, resolution=1.7
function farm(g:Brush,x:number,y:number,seed:number) {
  const r=random(seed)
  oval(g,'#66934a',x,y,30,18)
  for(let i=-3;i<=3;i++) {
    const w = 23-Math.abs(i)
    for(let j=-w;j<w;j+=3) {
      const px=x+j+i*2,py=y+i*4
      rect(g,'#774c2e',px,py-2,4,5)
      rect(g,'#b87a3c',px,py-2,4,3)
      rect(g,i%2?'#b9b948':'#ddae48',px+1,py-3,2,4)
      if(r()>.25) rect(g,i%2?'#e9e86b':'#ffe080',px+1,py-4,2,2)
    }
  }
  for(const i of [-27,-15,-3,9,21]) {
    rect(g,'#70432a',x+i,y+13,13,2)
    rect(g,'#865735',x+i,y+9,3,9)
    rect(g,'#f4d578',x+i,y+9,2,2)
  }
}

// Static decoration is baked once per occupied patch. Road segments come
// directly from the terrain generator. No new collision or river crossing.
function pave(at:Vec, era:number, home:boolean) {
  const n=Math.ceil(span*2/resolution), g=canvas(n,n)
  g.translate(n/2,n/2)
  const seed=Math.round(at.x+at.y*100), r=random(seed)
  const stone=era>1
  roads((points,radius)=>{
    const lines=stone?Math.max(2,Math.floor(radius/5)):2
    for(let j=1;j<points.length;j++) {
      const [x,y]=points[j-1],dx=points[j][0]-x,dy=points[j][1]-y
      const steps=Math.ceil(Math.hypot(dx,dy)/11)
      for(let i=0;i<steps;i++) {
        const a=x+i*dx/steps-at.x,b=y+i*dy/steps-at.y
        const distance=Math.hypot(a,b)
        if(distance>span||distance<48) continue
        const step=Math.atan2(dy*TILT,dx)
        const nx=-Math.sin(step),ny=Math.cos(step)
        for(let k=0;k<lines;k++){
          if (distance>span-68 && (span-distance)/68<r()) continue
          const across=(k-(lines-1)/2)*(stone?4:11)
          const px=a/resolution+across*nx, py=b*TILT/resolution+across*ny
          const w=4+Math.floor(r()*4), shift=(k%2)*2
          if(!stone){
            rect(g,'#bb9553',px,py,4,2)
            rect(g,'#f1d58c',px,py-2,4,2)
          } else {
            rect(g,'#8a7868',px+shift,py,w,4)
            rect(g,era===3?'#cad1d0':r()>.5?'#c6b599':'#d4c3a5',px+shift,py-1,w-1,4)
            rect(g,'#fff0bf',px+shift,py-1,w-2,1)
          }
        }
      }
    }
  })
  farm(g,-91,home?38:35,seed)
  if(era>1) farm(g,-102,home?66:63,seed+1)
  const texture=Texture.from(g.canvas)
  texture.source.scaleMode='nearest'
  return texture
}

export class Districts extends Container {
  private cache=new Map<string,Texture>()
  update(view:BasinView|undefined, ox:number,oy:number,z:number,w:number,h:number) {
    let count=0
    if(view) {
      const parcel=(p:Vec,s:Side,id:number) => {
        const era=view.teams[s].era
        if(!era) return
        const x=ox+p.x*z, y=oy+p.y*z*TILT, clip=span*z
        if(x < -clip || y < -clip || x>w+clip || y>h+clip) return
        const key=id+'/'+era
        let grounds=this.cache.get(key)
        if(!grounds) { grounds=pave(p,era,id<0); this.cache.set(key,grounds) }
        let sprite=this.children[count++] as Sprite|undefined
        if(!sprite) {sprite=new Sprite(); sprite.anchor.set(.5); this.addChild(sprite)}
        sprite.texture=grounds
        sprite.visible=true
        sprite.scale.set(z*resolution)
        sprite.position.set(Math.round(x),Math.round(y))
      }
      for(const s of SIDES) parcel(CAMPS[s],s,-1-s)
      view.sites.forEach((v,i)=>{ if(v.owner!==-1 && (keyVillage(v) || v.name==='outpost')) parcel(v,v.owner,i) })
    }
    for(let i=count;i<this.children.length;i++) this.children[i].visible=false
  }
}
