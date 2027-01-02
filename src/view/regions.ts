import type { Vec } from '../game/model'
import { region, type Region } from '../game/regions'
export { region, type Region }

const regions = {
  vale:     { name:['Clover Downs','苜蓿原'],   colors:['#78b957','#80c356','#88c858','#86c456','#96d265'], shade:'#589742', flower:'#fffbc0' },
  badlands: { name:['Cinder Bluffs','烬石崖'],  colors:['#ca754a','#db884c','#eb9a53','#e8934e','#f4ac5e'], shade:'#b6543b', flower:'#ffe9a8' },
  taiga:    { name:['Frostfell','霜雪岭'],      colors:['#89afbd','#9cbdc8','#b6d3d9','#c3e2e6','#d9eff1'], shade:'#7293a5', flower:'#f2ffff' },
  orchard:  { name:['Peachwood','桃花坞'],      colors:['#98b660','#adc26b','#bbcd78','#b6c573','#cad482'], shade:'#7e9d4b', flower:'#ffb8bb' },
  fen:      { name:['Glowcap Fen','荧菇泽'],   colors:['#407c77','#48857f','#52978c','#478d87','#63a69a'], shade:'#346268', flower:'#9bffe9' },
  copper:   { name:['Foxfire Hills','狐火丘'], colors:['#c28a44','#d09e4d','#daae5d','#d5a452','#e8bd68'], shade:'#995735', flower:'#ffe191' },
}
export const regionName=(id:Region,zh:boolean)=>regions[id].name[zh?1:0]
export const locality=(p:Vec,zh:boolean)=>regionName(region(p.x,p.y),zh)
export const palette=(x:number,y:number)=>regions[region(x,y)]
