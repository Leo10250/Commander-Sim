import type { Pair, Side, Vec } from './model'

export const FORD_ARMY=120
export const FORD_HOLD=35
export const FORD_TIME=150
export const FORD_RETURN=12
export const FORD_GENERAL=5
export const FORD_RADIUS=215
export const FORD_RESERVE=24
export const FORD_DEPART:Pair<number>=[21,16]

export type Reserves={
  town:number
  sent:boolean
  arrived:boolean
  count:number
  center:Vec
}
export type FordView={
  pressure:Pair<number>
  score:Pair<number>
  inside:Pair<number>
  general:Pair<boolean>
  control:Side|-1
  field:Pair<number>
  losses:Pair<number>
  reserves:Pair<Reserves>
  cause?:'hold'|'time'|'rout'
}
