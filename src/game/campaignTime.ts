import type { TeamView } from './content'
import type { FrontierTown } from './frontier'
import { SETTLEMENTS } from './kingdom'

// Time always comes from the simulation. Pauses stop the sun, the town
// clock and the kingdom together, including in a resumed worker frame.
export const DAY_SECONDS = 8 * 60
// The normal rival commander and the separate invasion orders must agree
// on when the first offensive against the player's capital is possible.
export function warSeason(tick:number,foundedAt:number){
  return tick>=2*DAY_SECONDS*60 && tick-foundedAt>=DAY_SECONDS*60
}
export const PHASE_SECONDS = DAY_SECONDS / 4
export const dayNumber = (tick:number) => 1 + Math.floor(tick / (DAY_SECONDS * 60))
export const dayPhase = (tick:number) => Math.floor(tick / (PHASE_SECONDS * 60)) % 4

// A busy kingdom can meet its point target ahead of time. Surplus points
// still count, but each new era needs its own lifetime before the next.
const eraMinutes = [8, 12, 20]
export function eraSeconds(t:Pick<TeamView,'era'|'advanceAt'>,tick:number){
  return Math.max(0,(eraMinutes[t.era]??0)*60 - Math.floor((tick-t.advanceAt)/60))
}

// Settlements inherit their people and prosperity on capture. Only safe
// seconds count towards a new skyline, and a promotion starts a fresh wait.
const townMinutes = [6, 8, 12, 20]
export function townSeconds(t:FrontierTown){
  return Math.max(0,(townMinutes[t.rank]??0)*60 - (t.safeSeconds??0))
}

// Shared by the walls, the map meter, and the royal works desk. A trade
// windfall stays in the treasury while construction waits for safe days.
export function settledProsperity(t:FrontierTown){
  const base=SETTLEMENTS[t.rank],next=SETTLEMENTS[t.rank+1]
  if(!next)return base
  const span=townMinutes[t.rank]*60
  const built=base+Math.floor((next-base)*Math.min(t.safeSeconds??0,span)/span)
  return Math.min(built,next-1,Math.max(base,t.prosperity))
}

// Called once per in-game second. Daylight brings new households; trade
// and the captain's projects add prosperity even between those arrivals.
export function growSettlement(t:FrontierTown,tick:number,deliveries:number){
  if(t.danger)return false
  // A family moves in on arrival. Its own neighborhood and the extra
  // troop type take two peaceful minutes to establish.
  if(t.settling && ++t.settling.seconds>=120){
    t.quarter=t.settling.culture
    t.origin=t.settling.from
    t.founded=tick
    delete t.settling
  }
  const age=t.safeSeconds=(t.safeSeconds??0)+1
  const daylight=dayPhase(tick)!==3
  if(t.population<14+t.rank*12 && (age%50===0 || daylight && age%50===25))t.population++
  const labor=age%30===0 || daylight && age%30===15
  const gain=Number(labor && (t.rank<2||t.owner!==-1))+deliveries*2
  t.prosperity=Math.min(SETTLEMENTS[4],t.prosperity+gain)
  if(t.rank>=4 || townSeconds(t)>0 || t.prosperity<SETTLEMENTS[t.rank+1])return false
  t.rank++
  t.built=tick
  t.safeSeconds=0
  return true
}
