import type { Zone } from '../game/content'
import { type Brush, canvas, oval, rect, stamp } from './art'

// A sprung trap deals its hit on entry. No moving fuse or safe lead-in.
let jaws:HTMLCanvasElement|undefined
function snare(){
  const b=canvas(69,69)
  const ink='#291528', metal='#9698a6', edge='#fff1c8'
  oval(b,'#65132e90',34,34,32,32)
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48,x=34+32*Math.cos(a),y=34+32*Math.sin(a)
    rect(b,ink,x-2,y-2,5,5)
    rect(b,i%4===0?'#ffca67':'#f83a27',x-1,y-1,3,3)
  }
  for(const s of [-1,1]){
    for(let i=-22;i<=22;i++){
      const y=34+s*Math.round(Math.sqrt(27**2-i*i))
      const tooth=7-Math.abs((i+24)%10-5)*1.8
      const n=Math.max(0,Math.round(tooth))
      rect(b,ink,34+i,y+2*s,1,-s*(6+n))
      rect(b,n>3?edge:metal,34+i,y,1,-s*(2+n))
    }
    for(let i=0;i<3;i++)rect(b,ink,31+23*s,24+i*8,7,6)
    for(let i=0;i<3;i++)rect(b,metal,32+23*s,25+i*8,5,4)
  }
  stamp(b,['..kkkkkk..','.kwwwwwwk.','kwrrggrrwk','kwrggggrwk','kwrggggrwk','kwrrggrrwk','.kwwwwwwk.','..kkkkkk..'],29,30,
    {k:ink,w:edge,g:'#ffb42b',r:'#d51e27'})
  return b.canvas
}
export function trapTell(g:Brush,z:Zone){
  const span=z.radius*69/32
  g.imageSmoothingEnabled=false
  g.drawImage(jaws??=snare(),z.tx-span/2,z.ty-span/2,span,span)
}
