import type { Zone } from '../game/content'
import { type Brush, rect } from './art'
import { dangerRim } from './groundRing'

// A sprung trap deals its hit on entry. Teeth hug the rim and stay still.
export function trapTell(g:Brush,z:Zone,scale=1){
  const pixel=Math.min(1.8/scale,z.radius/28)
  g.save()
  g.translate(z.tx,z.ty)
  dangerRim(g,z.radius,scale)
  if(pixel>0){
    g.scale(pixel,pixel)
    for(let i=0;i<2;i++){
      g.rotate(Math.PI)
      for(let x=-12;x<=12;x++){
        const y=-Math.round(Math.sqrt((z.radius/pixel)**2-x*x))
        const h=6-Math.abs((x+15)%6-3)
        rect(g,'#312238',x,y,1,h)
        rect(g,h>4?'#fff4ce':'#b5a5ad',x,y+1,1,h-2)
      }
    }
  }
  g.restore()
}
