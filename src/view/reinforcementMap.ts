import type { Company } from '../game/bannerRules'
import { FIELD, type Frame, type Vec } from '../game/model'
import { vigilMarks } from './roadVigilArt'

// Use the displayed feet on every render, including between simulation
// updates. A town may send another party before the first one arrives.
export function companyCenter(units:(Vec&{hp:number})[],c:Company){
  let x=0,y=0,n=0
  for(const slot of c.slots){
    const u=units[slot]
    if(u?.hp){x+=u.x;y+=u.y;n++}
  }
  if(n)return {x:x/n,y:y/n}
}

// The overview and the minimap use the same route symbols. Draw before
// the player's pin so a departing group never hides the hero.
export function reinforcementMarks(g:CanvasRenderingContext2D,f:Frame,w:number,h:number){
  vigilMarks(g,f,w,h)
  const a=f.basin?.journey?.banners
  if(!a?.mode||!a.support||f.outcome!==null)return
  g.save()
  const pin=(p:Vec,color:string,alert=false)=>{
    const x=Math.round(p.x*w/FIELD.width),y=Math.round(p.y*h/FIELD.height)
    g.fillStyle='#07152d'
    g.fillRect(x-7,y-8,15,17)
    g.fillStyle=color
    g.fillRect(x-5,y-6,11,13)
    g.fillStyle='#07152d'
    if(alert){
      g.fillRect(x-1,y-4,3,6)
      g.fillRect(x-1,y+3,3,2)
    }else{
      g.fillRect(x-1,y-3,3,8)
      g.fillRect(x-3,y-1,7,3)
    }
  }
  for(const c of a.support.columns){
    const center=companyCenter(f.armies[0],c)
    if(center)pin(center,c.medicine?'#7effd9':'#87ccff')
  }
  for(const block of a.support.blocks)pin(block,block.patrol?'#ffcf6c':'#ff916f',true)
  g.restore()
}
