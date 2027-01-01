import { atlas, BANK, stream } from './atlas'
import { FIELD, CAMPS, MID, dist2, type Side, type Vec } from './model'
import type { Basin } from './basin'

export const IGNITE = 115
let key=-1
let points:Vec[]=[]

// Each watchfire is a permanent lookout for every side that visits it.
// An independent stream keeps the relic draw and calamity calendar unchanged.
export function watchfires():readonly Vec[]{
  if(key===atlas.key)return points
  key=atlas.key
  const random=stream(atlas.seed ^ 0x1745aa39)
  points=[]
  for(let y=0;y<3;y++)for(let x=0;x<5;x++){
    for(let j=0;j<70;j++){
      const p={x:Math.round((x+.15+.7*random())*FIELD.width/5),
        y:Math.round((y+.14+.72*random())*FIELD.height/3)}
      if(Math.abs(p.x-MID.x)<BANK+128 || CAMPS.some(c=>dist2(c,p)<830**2) ||
        atlas.sites.some(c=>dist2(c,p)<365**2) || points.some(c=>dist2(c,p)<720**2))continue
      points.push(p)
      break
    }
  }
  return points
}

export function lightWatchfires(b:Basin,s:Side) {
  const h=b.game.heroes[s], t=b.teams[s], army=b.units(s)
  const list=watchfires()
  for(let i=0;i<list.length;i++){
    if((t.fires??0)&(1<<i))continue
    const close=(u:Vec & {hp:number})=>u.hp>0&&dist2(list[i],u)<=IGNITE**2
    if(!close(h)&&!army.some(close))continue
    t.fires=(t.fires??0)|(1<<i)
    b.award(s,'watchfire',i)
  }
}
