import { atlas, stream } from '../game/atlas'
import { FIELD, dist2, type Vec } from '../game/model'

// Scatter six local landscapes across the same world. These are painted
// surfaces. Movement always follows the independent road and brush raster.
const regions = {
  vale:     { name:['Clover Downs','苜蓿原'],   colors:['#78b957','#80c356','#88c858','#86c456','#96d265'], shade:'#589742', flower:'#fffbc0' },
  badlands: { name:['Cinder Bluffs','烬石崖'],  colors:['#ca754a','#db884c','#eb9a53','#e8934e','#f4ac5e'], shade:'#b6543b', flower:'#ffe9a8' },
  taiga:    { name:['Frostfell','霜雪岭'],      colors:['#89afbd','#9cbdc8','#b6d3d9','#c3e2e6','#d9eff1'], shade:'#7293a5', flower:'#f2ffff' },
  orchard:  { name:['Peachwood','桃花坞'],      colors:['#98b660','#adc26b','#bbcd78','#b6c573','#cad482'], shade:'#7e9d4b', flower:'#ffb8bb' },
  fen:      { name:['Glowcap Fen','荧菇泽'],   colors:['#407c77','#48857f','#52978c','#478d87','#63a69a'], shade:'#346268', flower:'#9bffe9' },
  copper:   { name:['Foxfire Hills','狐火丘'], colors:['#c28a44','#d09e4d','#daae5d','#d5a452','#e8bd68'], shade:'#995735', flower:'#ffe191' },
}
export type Region = keyof typeof regions
const kinds=Object.keys(regions) as Region[]
const nodes:(Vec & {kind:Region})[]=[]
let seed=-1
function populate(){
  seed=atlas.seed
  const roll=stream(seed^0x51ea09c2)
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
  if(seed!==atlas.seed)populate()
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
export const locality=(p:Vec,zh:boolean)=>regions[region(p.x,p.y)].name[zh?1:0]
export const palette=(x:number,y:number)=>regions[region(x,y)]
