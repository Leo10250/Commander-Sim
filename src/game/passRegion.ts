import type { Kind } from './content'
import type { Vec } from './model'

export const PASS_WIDTH=8000, PASS_HEIGHT=5200
export const RIVER={x:3300,half:185,bridge:3230,width:105,ford:1580,ice:82}
export const SITES={
  camp:{x:640,y:4450},outpost:{x:1920,y:3400},ruins:{x:1390,y:1880},
  ford:{x:RIVER.x,y:RIVER.ford},bridge:{x:3550,y:RIVER.bridge},
  pen:{x:4830,y:3430},village:{x:5350,y:3140},
  west:{x:5180,y:1180},east:{x:6950,y:2240},boss:{x:7070,y:720},
  mine:{x:4250,y:1840},ridge:{x:7150,y:2980},line:{x:6100,y:1940},gate:{x:6100,y:1110}
}
export type PassSite=keyof typeof SITES
export const INFIRMARY={x:5570,y:3300}
export const WAGON_STOP={x:SITES.village.x-145,y:SITES.village.y+60}
export const PASS_ROAD=[SITES.camp,SITES.outpost,{x:2960,y:RIVER.bridge},SITES.bridge,{x:3910,y:RIVER.bridge},WAGON_STOP]
export type PassEscort=Vec&{dir:number;slot:number;serial:number;kind:Kind}
export type PassSupport=Vec&{
  phase:'march'|'arrived';town:number;teacher?:string;medicine:boolean
  crew:PassEscort[];dir:number;departed:number;eta:number;arrived?:number;speed?:number
  treated?:number;usedAt?:number
}
