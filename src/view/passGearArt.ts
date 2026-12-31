import type { PassBattle } from '../game/passBattle'
import type { Brush } from './art'
import { gearFX } from './treasureFX'

export function passGearFX(g:Brush,p:PassBattle,reduced=false){
  const h=p.hero,v=h.gear
  if(!v)return
  g.save()
  g.imageSmoothingEnabled=false
  g.translate(h.x,h.y)
  gearFX(g,v,h,v.tick,reduced,1,h.hp?-37:undefined,()=>true)
  g.restore()
}
