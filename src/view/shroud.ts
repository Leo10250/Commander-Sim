import { TILT, type Frame, type Side } from '../game/model'
import { CELL,COLS,ROWS,sight } from '../game/vision'
import { canvas } from './art'

// A low resolution, world-anchored ink wash. Draw it after both the sprites
// and combat paint so names, shadows and selection rings cannot pierce it.
const PAD=24, SCALE=3, W=(COLS+2*PAD)*SCALE, H=(ROWS+2*PAD)*SCALE
export class Shroud {
  private brush=canvas(W,H)
  private previous?:Uint8Array
  private ink=this.brush.createImageData(W,H)
  constructor(){
    let seed=3131
    const roll=()=> ((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    for(let y=0,k=0;y<H;y++) for(let x=0;x<W;x++,k+=4){
      const a=x+Math.sin(y/10)*3, b=y+Math.sin(x/15)*3
      const wisps=Math.sin(a/13+b/9)*2+Math.cos(a/6-b/11)*1.7+Math.cos(b/3+a/14)
      const light=wisps+roll()*3
      const data=this.ink.data
      data[k]=14+light*.65
      data[k+1]=26+light
      data[k+2]=47+light*1.45
      data[k+3]=255
    }
  }
  private update(grid:Uint8Array){
    if(this.previous && grid.every((x,i)=>x===this.previous![i]))return
    this.previous=grid
    const opacity=(x:number,y:number)=>{
      const state=x<0||x>=COLS||y<0||y>=ROWS?0:grid[y*COLS+x]
      return state===2 ? 0 : state ? 158 : 255
    }
    // Round corners and feather the inner edge, keeping the deep fog opaque.
    for(let y=-1;y<=ROWS;y++)for(let x=-1;x<=COLS;x++){
      const tl=opacity(x,y),tr=opacity(x+1,y),bl=opacity(x,y+1),br=opacity(x+1,y+1)
      for(let j=0;j<SCALE;j++){
        const left=tl+(bl-tl)*j/SCALE, right=tr+(br-tr)*j/SCALE
        let k=(((y+PAD)*SCALE+1+j)*W+(x+PAD)*SCALE+1)*4+3
        for(let i=0;i<SCALE;i++,k+=4)this.ink.data[k]=left+(right-left)*i/SCALE
      }
    }
    this.brush.putImageData(this.ink,0,0)
  }
  draw(g:CanvasRenderingContext2D,f:Frame,s:Side,ox:number,oy:number,z:number,dpr:number){
    if(!f.basin || f.outcome!==null)return
    this.update(sight(f,s))
    const span=CELL*z
    g.save()
    g.setTransform(dpr,0,0,dpr,0,0)
    g.imageSmoothingEnabled=true
    g.drawImage(this.brush.canvas,ox-PAD*span,oy-PAD*span*TILT,W*span/SCALE,H*span*TILT/SCALE)
    g.restore()
  }
}
