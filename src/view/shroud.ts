import { TILT, type Frame, type Side } from '../game/model'
import { CELL,COLS,ROWS,sight } from '../game/vision'
import { canvas } from './art'

// A low resolution, world-anchored ink wash. Draw it after both the sprites
// and combat paint so names, shadows and selection rings cannot pierce it.
const PAD=24, SCALE=3
export class Shroud {
  private brush!:ReturnType<typeof canvas>
  private previous?:Uint8Array
  private dirty!:Uint8Array
  private ink!:ImageData
  private resize(){
    const W=(COLS+2*PAD)*SCALE, H=(ROWS+2*PAD)*SCALE
    this.brush=canvas(W,H)
    this.dirty=new Uint8Array((COLS+1)*(ROWS+1))
    this.ink=this.brush.createImageData(W,H)
    this.previous=undefined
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
    const STRIDE=COLS+1
    if(this.dirty?.length!==STRIDE*(ROWS+1))this.resize()
    const W=this.ink.width
    const previous=this.previous
    if(grid===previous)return
    this.previous=grid
    // Distant armies can change opposite corners of the map. Mark only
    // the four tiles touching each cell, then upload their bounds once.
    let left=-1, right=COLS, top=-1, bottom=ROWS
    if(previous){
      this.dirty.fill(0)
      left=COLS
      top=ROWS
      right=bottom=-1
      for(let i=0;i<grid.length;i++){
        if(grid[i]===previous[i])continue
        const x=i%COLS,y=Math.floor(i/COLS)
        // Tile (-1,-1) is the first tile, just beyond the northwest edge.
        const tile=y*STRIDE+x
        this.dirty[tile]=this.dirty[tile+1]=this.dirty[tile+STRIDE]=this.dirty[tile+STRIDE+1]=1
        left=Math.min(left,x-1)
        right=Math.max(right,x)
        top=Math.min(top,y-1)
        bottom=Math.max(bottom,y)
      }
      if(right<0)return
    }
    const opacity=(x:number,y:number)=>{
      const state=x<0||x>=COLS||y<0||y>=ROWS?0:grid[y*COLS+x]
      return state===2 ? 0 : state ? 158 : 255
    }
    // Round corners and feather the inner edge, keeping the deep fog opaque.
    for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++){
      if(previous&&!this.dirty[(y+1)*STRIDE+x+1])continue
      const tl=opacity(x,y),tr=opacity(x+1,y),bl=opacity(x,y+1),br=opacity(x+1,y+1)
      for(let j=0;j<SCALE;j++){
        const left=tl+(bl-tl)*j/SCALE, right=tr+(br-tr)*j/SCALE
        let k=(((y+PAD)*SCALE+1+j)*W+(x+PAD)*SCALE+1)*4+3
        for(let i=0;i<SCALE;i++,k+=4)this.ink.data[k]=left+(right-left)*i/SCALE
      }
    }
    if(!previous)this.brush.putImageData(this.ink,0,0)
    else this.brush.putImageData(this.ink,0,0,(left+PAD)*SCALE+1,(top+PAD)*SCALE+1,
      (right-left+1)*SCALE,(bottom-top+1)*SCALE)
  }
  draw(g:CanvasRenderingContext2D,f:Frame,s:Side,ox:number,oy:number,z:number,dpr:number){
    if(!f.basin || f.outcome!==null)return
    this.update(sight(f,s))
    const span=CELL*z
    g.save()
    g.setTransform(dpr,0,0,dpr,0,0)
    g.imageSmoothingEnabled=true
    g.drawImage(this.brush.canvas,ox-PAD*span,oy-PAD*span*TILT,this.ink.width*span/SCALE,this.ink.height*span*TILT/SCALE)
    g.restore()
  }
}
