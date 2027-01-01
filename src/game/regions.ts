import { atlas, stream } from './atlas'
import { FIELD, dist2, type Vec } from './model'

// Terrain colours, ore veins and buried treasure all consult this same
// seeded boundary. A crooked seam at a forest edge is deliberate.
export const kinds = ['vale','badlands','taiga','orchard','fen','copper'] as const
export type Region = typeof kinds[number]
const nodes:(Vec & {kind:Region})[]=[]
let key=-1
function populate(){
  key=atlas.key
  const roll=stream(atlas.seed^0x51ea09c2)
  nodes.length=0
  const bag:Region[]=[]
  for(let i=0;i<25;i++){
    if(!bag.length)bag.push(...kinds)
    const kind=bag.splice(Math.floor(roll()*bag.length),1)[0]
    nodes.push({
      x:(i%5+.16+roll()*.68)*FIELD.width/5,
      y:(Math.floor(i/5)+.16+roll()*.68)*FIELD.height/5,
      kind:i===12?atlas.biome:kind,
    })
  }
}
export function region(x:number,y:number):Region{
  if(key!==atlas.key)populate()
  const p={
    x:x+135*Math.sin(y/254)+73*Math.sin((y+x)/91)+31*Math.cos(y/33),
    y:y+147*Math.cos(x/366)+80*Math.sin((y-x)/83)+27*Math.cos(x/41),
  }
  let nearest=Infinity, best:Region='vale'
  for(const a of nodes){
    const d=dist2(a,p)
    if(d<nearest){nearest=d;best=a.kind}
  }
  return best
}
